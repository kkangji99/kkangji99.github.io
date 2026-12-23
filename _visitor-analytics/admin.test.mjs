import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAdmin, purgeAdmin } from './admin.mjs';

const origin = 'https://admin.example.test';
const now = Date.parse('2026-12-23T06:30:00Z');
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const rate = { async limit() { return { success: true }; } };

function environment() {
    const db = new DatabaseSync(':memory:');
    db.exec(schema);
    db.prepare(`INSERT INTO visits (visited_at,day,visitor_id,visit_slot,entry_section,referrer_domain,device,country,ip_prefix,region,city)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(now, '2026-12-23', 'a1b2c3d4-1111-4123-8123-111111111111', 123, 'projects', 'example.org', 'mobile', 'KR', '192.0.2.0/24', 'Seoul', '<script>alert(1)</script>');
    const DB = {
        prepare(sql) {
            return { bind(...values) {
                return { async run() { return db.prepare(sql).run(...values); }, async first() { return db.prepare(sql).get(...values); },
                    async all() { return { results: db.prepare(sql).all(...values) }; } };
            } };
        },
        async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
    };
    return { db, DB, ADMIN_ORIGIN: origin, OWNER_GITHUB_ID: '81802175', GITHUB_CLIENT_ID: 'test-id', GITHUB_CLIENT_SECRET: 'test-secret', ADMIN_AUTH_RATE: rate };
}

function request(path = '/', cookie = '', options = {}) {
    return new Request(origin + path, { ...options, headers: { Cookie: cookie, ...options.headers } });
}

function extractCookie(response, name) {
    return response.headers.getSetCookie().find(value => value.startsWith(name + '=')).split(';')[0];
}

async function login(env, userId = 81802175) {
    const enabled = await handleAdmin(request('/login'), env, now);
    assert.equal(enabled.status, 303);
    const authorization = new URL(enabled.headers.get('Location'));
    assert.equal(authorization.hostname, 'github.com');
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');
    const state = authorization.searchParams.get('state');
    const oauthCookie = extractCookie(enabled, '__Host-portfolio-oauth');
    const callback = request(`/oauth/callback?code=test-code&state=${state}`, oauthCookie);
    let called = 0;
    const fetcher = async (url, options) => {
        called++;
        if (url.endsWith('/access_token')) {
            assert.equal(options.body.get('client_secret'), 'test-secret');
            assert.ok(options.body.get('code_verifier'));
            return Response.json({ access_token: 'test-token' });
        }
        assert.equal(url, 'https://api.github.com/user');
        assert.equal(options.headers.Authorization, 'Bearer test-token');
        return Response.json({ id: userId });
    };
    const result = await handleAdmin(callback, env, now, fetcher);
    assert.equal(called, 2);
    return { result, callback, fetcher };
}

test('anonymous and forged session requests cannot read visits', async () => {
    const env = environment();
    for (const value of ['', '__Host-portfolio-admin=' + 'a'.repeat(43)]) {
        const response = await handleAdmin(request('/', value), env, now);
        assert.equal(response.status, 401);
        assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
        assert.doesNotMatch(await response.text(), /example\.org|192\.0\.2/);
    }
    assert.equal((await handleAdmin(new Request('https://other.example/'), env, now)).status, 404);
    assert.equal((await handleAdmin(request(), { ...env, GITHUB_CLIENT_SECRET: '' }, now)).status, 503);
});

test('OAuth only accepts administrator ID and consumes state once', async () => {
    const env = environment();
    const wrong = await login(env, 123);
    assert.equal(wrong.result.status, 403);
    assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM admin_sessions').get().n, 0);
    const valid = await login(env);
    assert.equal(valid.result.status, 303);
    assert.ok(extractCookie(valid.result, '__Host-portfolio-admin'));
    assert.equal((await handleAdmin(valid.callback, env, now, valid.fetcher)).status, 403);
    assert.equal((await handleAdmin(request('/oauth/callback?code=bad&state=bad'), env, now, () => { throw Error('must not fetch'); })).status, 403);
});

test('administrator sees escaped records and working filters, then loses access on logout', async () => {
    const env = environment();
    const { result } = await login(env);
    const session = extractCookie(result, '__Host-portfolio-admin');
    const dashboard = await handleAdmin(request('/?range=1&device=mobile&q=192.0.2', session), env, now);
    assert.equal(dashboard.status, 200);
    const html = await dashboard.text();
    assert.match(html, /192\.0\.2\.0\/24/);
    assert.match(html, /example\.org/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/);
    for (const q of ['%','_','\' OR 1=1 --']) {
        const filtered = await handleAdmin(request(`/?q=${encodeURIComponent(q)}`, session), env, now);
        assert.equal(filtered.status, 200);
        assert.doesNotMatch(await filtered.text(), /example\.org/);
    }
    assert.equal((await handleAdmin(request('/logout', session, { method: 'POST', headers: { Origin: 'https://other.example' } }), env, now)).status, 403);
    assert.equal((await handleAdmin(request('/logout', session, { method: 'POST', headers: { Origin: origin } }), env, now)).status, 303);
    assert.equal((await handleAdmin(request('/', session), env, now)).status, 401);
});

test('expired sessions and OAuth state are removed', async () => {
    const env = environment();
    const { result } = await login(env);
    const session = extractCookie(result, '__Host-portfolio-admin');
    const future = now + 13 * 60 * 60 * 1000;
    await handleAdmin(request('/login'), env, now);
    assert.equal((await handleAdmin(request('/', session), env, future)).status, 401);
    await purgeAdmin(env, future);
    assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM admin_sessions').get().n, 0);
    assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM admin_oauth_states').get().n, 0);
});
