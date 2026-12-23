const origin = 'https://kkangji99.github.io';
const maxBodyBytes = 1024;
const retentionMs = 30 * 24 * 60 * 60 * 1000;
const visitorPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sections = new Set(['home', 'about-me', 'skills', 'ai-workflow', 'projects', 'career', 'experience', 'awards']);

function response(status, cors = false) {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (cors) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Vary'] = 'Origin';
    }
    if (status === 204 && cors) {
        headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
        headers['Access-Control-Allow-Headers'] = 'Content-Type';
    }
    return new Response(null, { status, headers });
}

async function readBody(request) {
    const length = request.headers.get('Content-Length');
    if ((length && Number(length) > maxBodyBytes) || !request.body) return null;
    const reader = request.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let text = '';
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > maxBodyBytes) {
                await reader.cancel();
                return null;
            }
            text += decoder.decode(value, { stream: true });
        }
        return JSON.parse(text + decoder.decode());
    } catch {
        return null;
    } finally {
        reader.releaseLock();
    }
}

function referrerDomain(value) {
    if (value === '' || value === 'direct') return 'direct';
    if (typeof value !== 'string' || value.length > 253) return null;
    const domain = value.toLowerCase();
    return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain) ? domain : null;
}

function deviceType(userAgent) {
    if (/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)) return 'tablet';
    if (/Mobile|iPhone|Android|Windows Phone/i.test(userAgent)) return 'mobile';
    return userAgent ? 'desktop' : 'unknown';
}

export function maskedIp(address) {
    const octets = address.split('.');
    if (octets.length === 4 && octets.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
        return `${octets.slice(0, 3).map(Number).join('.')}.0/24`;
    }
    if (!address.includes(':') || !/^[a-f0-9:.]+$/i.test(address)) return null;
    try {
        const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
        const [left, right] = canonical.split('::');
        const head = left ? left.split(':') : [];
        const tail = right ? right.split(':') : [];
        const groups = right === undefined ? head : [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
        return `${groups.slice(0, 3).join(':')}::/48`;
    } catch {
        return null;
    }
}

function geographicName(value) {
    return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 100) || null : null;
}

export async function handleVisit(request, env, now = Date.now()) {
    if (new URL(request.url).pathname !== '/visit') return response(404);
    if (request.headers.get('Origin') !== origin) return response(403);
    if (request.method === 'OPTIONS') return response(204, true);
    if (request.method !== 'POST') return response(405, true);
    if (!/^text\/plain(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return response(415, true);
    if (request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1') return response(204, true);

    const userAgent = request.headers.get('User-Agent') || '';
    if (/bot|crawler|spider|slurp|headlesschrome|facebookexternalhit|preview/i.test(userAgent)) return response(204, true);

    try {
        // Only the masked network prefix is stored; the original address is used for rate limiting.
        const source = request.headers.get('CF-Connecting-IP') || 'unknown';
        if (!(await env.SOURCE_RATE.limit({ key: source })).success) return response(429, true);
        if (!(await env.SITE_RATE.limit({ key: 'portfolio' })).success) return response(429, true);

        const data = await readBody(request);
        const referrer = referrerDomain(data?.referrer);
        if (!data || typeof data.visitor !== 'string' || !visitorPattern.test(data.visitor) ||
            !sections.has(data.section) || referrer === null) return response(400, true);

        const country = /^[A-Z]{2}$/.test(request.cf?.country || '') ? request.cf.country : 'XX';
        const day = new Date(now).toISOString().slice(0, 10);
        await env.DB.prepare(
            'INSERT INTO visits (visited_at, day, visitor_id, visit_slot, entry_section, referrer_domain, device, country, ip_prefix, region, city) ' +
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(visitor_id, visit_slot) DO NOTHING'
        ).bind(now, day, data.visitor.toLowerCase(), Math.floor(now / 60000), data.section, referrer, deviceType(userAgent), country,
            maskedIp(source), geographicName(request.cf?.region), geographicName(request.cf?.city)).run();
        return response(204, true);
    } catch {
        return response(503, true);
    }
}

export async function purgeExpired(env, now = Date.now()) {
    const cutoff = now - retentionMs;
    await env.DB.batch([
        env.DB.prepare('DELETE FROM visits WHERE visited_at < ?').bind(cutoff),
        env.DB.prepare('DELETE FROM daily_counts WHERE day < ?').bind(new Date(cutoff).toISOString().slice(0, 10))
    ]);
}

export default {
    fetch(request, env) {
        return handleVisit(request, env);
    },
    scheduled(controller, env, ctx) {
        ctx.waitUntil(purgeExpired(env, controller.scheduledTime));
    }
};
