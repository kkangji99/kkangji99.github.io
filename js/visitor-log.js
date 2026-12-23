(() => {
    'use strict';

    const endpoint = document.currentScript?.dataset.endpoint;
    const preferenceKey = 'portfolio.visits.preference.v1';
    const visitorKey = 'portfolio.visits.id.v1';
    const retentionMs = 30 * 24 * 60 * 60 * 1000;
    const sections = new Set(['about-me', 'skills', 'ai-workflow', 'projects', 'career', 'experience', 'awards']);
    const controls = document.querySelector('#portfolio-visit-preference');
    const status = document.querySelector('#portfolio-visit-status');
    const blockedByBrowser = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
    let sent = false;

    function enabled() {
        return !blockedByBrowser && localStorage.getItem(preferenceKey) !== 'disabled';
    }

    function visitorId() {
        let stored;
        try { stored = JSON.parse(localStorage.getItem(visitorKey)); } catch { stored = null; }
        const now = Date.now();
        if (stored && typeof stored.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored.id) && stored.expires > now) return stored.id;
        const id = crypto.randomUUID();
        localStorage.setItem(visitorKey, JSON.stringify({ id, expires: now + retentionMs }));
        return id;
    }

    function domain() {
        if (!document.referrer) return 'direct';
        try {
            const url = new URL(document.referrer);
            const host = url.hostname;
            return ['https:', 'http:'].includes(url.protocol) && url.origin !== location.origin &&
                /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(host) ? host : 'direct';
        } catch { return 'direct'; }
    }

    function showPreference() {
        if (!controls || !status) return;
        controls.checked = enabled();
        controls.disabled = blockedByBrowser;
        status.textContent = blockedByBrowser ? '브라우저의 추적 방지 설정을 따릅니다.' :
            controls.checked ? '이 브라우저의 방문 통계를 기록합니다.' : '이 브라우저의 방문 통계를 기록하지 않습니다.';
    }

    function record() {
        if (sent || !endpoint || !enabled()) return;
        const hash = location.hash.slice(1);
        const body = JSON.stringify({ visitor: visitorId(), section: sections.has(hash) ? hash : 'home', referrer: domain() });
        sent = true;
        fetch(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body,
            credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer'
        }).catch(() => {});
    }

    try {
        showPreference();
        controls?.addEventListener('change', () => {
            try {
                localStorage.setItem(preferenceKey, controls.checked ? 'enabled' : 'disabled');
                if (!controls.checked) localStorage.removeItem(visitorKey);
                showPreference();
                if (controls.checked) record();
            } catch { if (status) status.textContent = '브라우저 저장소를 사용할 수 없습니다.'; }
        });
        record();
    } catch {
        if (controls) controls.disabled = true;
        if (status) status.textContent = '브라우저 저장소를 사용할 수 없어 방문 통계를 기록하지 않습니다.';
    }
})();
