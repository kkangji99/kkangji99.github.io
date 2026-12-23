import { dashboardPage, loginPage } from './admin-ui.mjs';

const stateCookie = '__Host-portfolio-oauth';
const sessionCookie = '__Host-portfolio-admin';
const stateMs = 10 * 60 * 1000;
const sessionMs = 12 * 60 * 60 * 1000;
const dayMs = 24 * 60 * 60 * 1000;
const pageSize = 30;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const devices = new Set(['desktop', 'mobile', 'tablet', 'unknown']);

function base64url(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomToken() {
    return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function hash(value) {
    return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

function cookie(request, name) {
    const value = (request.headers.get('Cookie') || '').split(';').map(part => part.trim())
        .find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
    return tokenPattern.test(value || '') ? value : null;
}

function cookieHeader(name, value, lifetime) {
    return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${lifetime / 1000}`;
}

function reply(body, status = 200, extra = {}, cookies = []) {
    const headers = new Headers({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
        ...extra
    });
    for (const value of cookies) headers.append('Set-Cookie', value);
    return new Response(body, { status, headers });
}

function redirect(location, cookies = []) {
    return reply(null, 303, { Location: location }, cookies);
}

async function startLogin(request, env, now) {
    if (!(await env.ADMIN_AUTH_RATE.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' })).success) {
        return reply(loginPage('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'), 429);
    }
    const state = randomToken();
    const verifier = randomToken();
    await env.DB.prepare('INSERT INTO admin_oauth_states (state_hash, verifier, expires_at) VALUES (?, ?, ?)')
        .bind(await hash(state), verifier, now + stateMs).run();
    const url = new URL('https://github.com/login/oauth/authorize');
    url.search = new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${env.ADMIN_ORIGIN}/oauth/callback`,
        state, code_challenge: await hash(verifier), code_challenge_method: 'S256',
        scope: '', allow_signup: 'false', login: 'kkangji99'
    });
    return redirect(url.href, [cookieHeader(stateCookie, state, stateMs)]);
}

async function finishLogin(request, env, now, fetcher) {
    const url = new URL(request.url);
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const cleared = [cookieHeader(stateCookie, '', 0)];
    const fail = () => reply(loginPage('로그인할 수 없습니다. 다시 시도해 주세요.'), 403, {}, cleared);
    if (!(await env.ADMIN_AUTH_RATE.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' })).success) return fail();
    if (!state || state !== cookie(request, stateCookie) || !code || code.length > 512) return fail();
    const saved = await env.DB.prepare('DELETE FROM admin_oauth_states WHERE state_hash = ? AND expires_at > ? RETURNING verifier')
        .bind(await hash(state), now).first();
    if (!saved) return fail();

    const tokenResponse = await fetcher('https://github.com/login/oauth/access_token', {
        method: 'POST', redirect: 'error', headers: { Accept: 'application/json' },
        body: new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET,
            code, redirect_uri: `${env.ADMIN_ORIGIN}/oauth/callback`, code_verifier: saved.verifier })
    });
    if (!tokenResponse.ok) return fail();
    const token = await tokenResponse.json();
    if (typeof token.access_token !== 'string' || !token.access_token) return fail();
    const userResponse = await fetcher('https://api.github.com/user', {
        redirect: 'error', headers: { Authorization: `Bearer ${token.access_token}`, Accept: 'application/vnd.github+json',
            'User-Agent': 'Portfolio-Visitor-Admin' }
    });
    if (!userResponse.ok) return fail();
    const user = await userResponse.json();
    if (String(user.id) !== env.OWNER_GITHUB_ID) return reply(loginPage('관리자 계정만 접근할 수 있습니다.'), 403, {}, cleared);

    const session = randomToken();
    await env.DB.prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)')
        .bind(await hash(session), now + sessionMs).run();
    return redirect('/', [...cleared, cookieHeader(sessionCookie, session, sessionMs)]);
}

async function authenticated(request, env, now) {
    const session = cookie(request, sessionCookie);
    if (!session) return false;
    return Boolean(await env.DB.prepare('SELECT 1 FROM admin_sessions WHERE token_hash = ? AND expires_at > ?')
        .bind(await hash(session), now).first());
}

function kstDayStart(now) {
    const offset = 9 * 60 * 60 * 1000;
    return Math.floor((now + offset) / dayMs) * dayMs - offset;
}

export async function visitData(url, env, now) {
    const range = ['1', '7', '30'].includes(url.searchParams.get('range')) ? Number(url.searchParams.get('range')) : 7;
    const device = devices.has(url.searchParams.get('device')) ? url.searchParams.get('device') : '';
    const query = (url.searchParams.get('q') || '').trim().slice(0, 100);
    const requestedPage = Number(url.searchParams.get('page'));
    const today = kstDayStart(now);
    const start = Math.max(today - (range - 1) * dayMs, now - 30 * dayMs);
    const conditions = ['visited_at >= ?', 'visited_at <= ?'];
    const values = [start, now];
    if (device) {
        conditions.push('device = ?');
        values.push(device);
    }
    if (query) {
        const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
        conditions.push("(visitor_id LIKE ? ESCAPE '\\' OR ip_prefix LIKE ? ESCAPE '\\' OR country LIKE ? ESCAPE '\\' OR region LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\' OR referrer_domain LIKE ? ESCAPE '\\')");
        values.push(...Array(6).fill(pattern));
    }
    const where = conditions.join(' AND ');
    const stats = await env.DB.prepare(`SELECT COUNT(*) AS total, COUNT(DISTINCT visitor_id) AS visitors,
        COUNT(CASE WHEN visited_at >= ? THEN 1 END) AS today FROM visits WHERE ${where}`).bind(today, ...values).first();
    const pages = Math.max(1, Math.ceil(stats.total / pageSize));
    const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, pages)) : 1;
    const result = await env.DB.prepare(`SELECT visited_at, visitor_id, entry_section, referrer_domain, device, country, ip_prefix, region, city
        FROM visits WHERE ${where} ORDER BY visited_at DESC, id DESC LIMIT ? OFFSET ?`)
        .bind(...values, pageSize, (page - 1) * pageSize).all();
    const history = await env.DB.prepare(`SELECT date(visited_at / 1000, 'unixepoch', '+9 hours') AS day, COUNT(*) AS count
        FROM visits WHERE ${where} GROUP BY day ORDER BY day`).bind(...values).all();
    return { range, device, query, stats, page, pages, rows: result.results, history: history.results, today, start };
}

export async function handleAdmin(request, env, now = Date.now(), fetcher = fetch) {
    const url = new URL(request.url);
    if (url.origin !== env.ADMIN_ORIGIN) return reply('Not found', 404);
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !/^\d+$/.test(env.OWNER_GITHUB_ID || '')) {
        return reply(loginPage('관리자 로그인이 준비 중입니다.', false), 503);
    }
    try {
        if (url.pathname === '/login' && request.method === 'GET') return await startLogin(request, env, now);
        if (url.pathname === '/oauth/callback' && request.method === 'GET') return await finishLogin(request, env, now, fetcher);
        if (url.pathname === '/logout' && request.method === 'POST') {
            if (request.headers.get('Origin') !== env.ADMIN_ORIGIN) return reply('Forbidden', 403);
            const session = cookie(request, sessionCookie);
            if (session) await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(await hash(session)).run();
            return redirect('/', [cookieHeader(sessionCookie, '', 0)]);
        }
        if (url.pathname !== '/' || request.method !== 'GET') return reply('Not found', 404);
        if (!(await authenticated(request, env, now))) return reply(loginPage(), 401);
        return reply(dashboardPage(await visitData(url, env, now)));
    } catch {
        return reply(loginPage('일시적인 오류입니다. 잠시 후 다시 시도해 주세요.'), 503);
    }
}

export async function purgeAdmin(env, now = Date.now()) {
    await env.DB.batch([
        env.DB.prepare('DELETE FROM admin_oauth_states WHERE expires_at <= ?').bind(now),
        env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').bind(now)
    ]);
}

export default {
    fetch(request, env) { return handleAdmin(request, env); },
    scheduled(controller, env, ctx) { ctx.waitUntil(purgeAdmin(env, controller.scheduledTime)); }
};
