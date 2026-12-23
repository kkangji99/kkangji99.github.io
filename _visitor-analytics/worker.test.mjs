import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { handleVisit, maskedIp, purgeExpired } from './worker.mjs';

const origin = 'https://kkangji99.github.io';
const day = '2026-12-22';
const now = Date.parse(day + 'T03:00:00Z');
const visitor = '2a481be5-f971-4bc3-9ba2-10292083756e';
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

function makeEnvironment() {
    const database = new DatabaseSync(':memory:');
    database.exec(schema);
    const rate = { async limit() { return { success: true }; } };
    const DB = {
        prepare(sql) {
            return {
                bind(...values) { return { async run() { return database.prepare(sql).run(...values); } }; }
            };
        },
        async batch(statements) {
            database.exec('BEGIN');
            try {
                const results = await Promise.all(statements.map(s => s.run()));
                database.exec('COMMIT');
                return results;
            } catch (error) { database.exec('ROLLBACK'); throw error; }
        }
    };
    return { database, DB, SOURCE_RATE: rate, SITE_RATE: rate };
}

function request(body = { visitor, section: 'projects', referrer: 'www.google.com' }, changes = {}) {
    const req = new Request(changes.url || 'https://example.workers.dev/visit', {
        method: changes.method || 'POST',
        headers: { Origin: origin, 'Content-Type': 'text/plain;charset=UTF-8', 'User-Agent': 'Mozilla/5.0 Android Mobile',
            'CF-Connecting-IP': '192.0.2.42', ...changes.headers },
        ...(changes.method === 'GET' || changes.method === 'OPTIONS' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) })
    });
    Object.defineProperty(req, 'cf', { value: { country: 'KR', region: 'Seoul', city: 'Seoul' } });
    return req;
}

test('records a visit with coarse fields and deduplicates within a minute', async () => {
    const env = makeEnvironment();
    const result = await handleVisit(request(), env, now);
    assert.equal(result.status, 204);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'), origin);
    await handleVisit(request(), env, now + 2000);
    const rows = env.database.prepare('SELECT * FROM visits').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].visited_at, now);
    assert.equal(rows[0].visitor_id, visitor);
    assert.equal(rows[0].referrer_domain, 'www.google.com');
    assert.equal(rows[0].device, 'mobile');
    assert.equal(rows[0].country, 'KR');
    assert.equal(rows[0].ip_prefix, '192.0.2.0/24');
    assert.equal(rows[0].region, 'Seoul');
    assert.equal(rows[0].city, 'Seoul');
    assert.equal(Object.keys(rows[0]).some(k => /agent|email/i.test(k)), false);
    assert.equal(env.database.prepare('SELECT count FROM daily_counts').get().count, 1);
});

test('masks IPv4 and IPv6 without retaining host bits', () => {
    assert.equal(maskedIp('192.0.2.42'), '192.0.2.0/24');
    assert.equal(maskedIp('2001:db8:abcd:1234:abcd::ef'), '2001:db8:abcd::/48');
    assert.equal(maskedIp('2001:db8::1'), '2001:db8:0::/48');
    assert.equal(maskedIp('unknown'), null);
    assert.equal(maskedIp('999.0.0.1'), null);
});

test('rejects other origins, read endpoints, and invalid media types', async () => {
    const env = makeEnvironment();
    assert.equal((await handleVisit(request(undefined, { headers: { Origin: 'https://other.example' } }), env, now)).status, 403);
    assert.equal((await handleVisit(request(undefined, { method: 'GET' }), env, now)).status, 405);
    assert.equal((await handleVisit(request(undefined, { url: 'https://example.workers.dev/admin' }), env, now)).status, 404);
    assert.equal((await handleVisit(request(undefined, { headers: { 'Content-Type': 'application/json' } }), env, now)).status, 415);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 0);
});

test('rejects malformed identifiers, page names, referrer URLs and large bodies', async () => {
    const env = makeEnvironment();
    for (const body of [
        { visitor: 'x', section: 'projects', referrer: 'direct' },
        { visitor, section: '<script>', referrer: 'direct' },
        { visitor, section: 'projects', referrer: 'https://example.com/path?private=1' },
        { visitor, section: 'projects', referrer: 'x'.repeat(1200) },
        'not-json'
    ]) assert.equal((await handleVisit(request(body), env, now)).status, 400);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 0);
});

test('honors privacy headers, ignores known bots and rate limits abuse', async () => {
    const env = makeEnvironment();
    for (const headers of [{ DNT: '1' }, { 'Sec-GPC': '1' }, { 'User-Agent': 'Googlebot' }]) {
        assert.equal((await handleVisit(request(undefined, { headers }), env, now)).status, 204);
    }
    env.SOURCE_RATE = { async limit() { return { success: false }; } };
    assert.equal((await handleVisit(request(), env, now)).status, 429);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 0);
});

test('caps daily writes and automatically purges records past retention', async () => {
    const env = makeEnvironment();
    const old = now - 31 * 24 * 60 * 60 * 1000;
    await handleVisit(request(), env, old);
    await handleVisit(request(), env, now);
    env.database.prepare('UPDATE daily_counts SET count = 3000 WHERE day = ?').run(day);
    await handleVisit(request(), env, now + 120000);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 2);
    await purgeExpired(env, now);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 1);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM daily_counts').get().n, 1);
});

test('Worker entry point accepts a runtime context without treating it as a timestamp', async () => {
    const env = makeEnvironment();
    assert.equal((await worker.fetch(request(), env, {})).status, 204);
    assert.equal(env.database.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 1);
});
