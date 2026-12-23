const fmt = new Intl.NumberFormat('ko-KR');
const dateTime = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const shortDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
const countries = new Intl.DisplayNames(['ko'], { type: 'region' });
const deviceNames = { desktop: 'PC', mobile: '모바일', tablet: '태블릿', unknown: '알 수 없음' };
const sectionNames = { home: '홈', 'about-me': '소개', skills: '기술', 'ai-workflow': 'AI 활용', projects: '프로젝트', career: '경력', experience: '경험', awards: '수상' };

const styles = `
:root{color-scheme:light;--ink:#17243a;--muted:#65748b;--blue:#2455be;--line:#dce4ef;--surface:#fff;--bg:#f4f7fb;--soft:#eaf1ff;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI","Malgun Gothic",sans-serif}
*{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--ink);font-size:14px;line-height:1.55} a{color:inherit;text-decoration:none} button,input,select{font:inherit} button,a.button,select,input{border-radius:10px} button,a.button{display:inline-flex;justify-content:center;align-items:center;min-height:42px;padding:0 16px;gap:8px;background:white;border:1px solid var(--line);color:var(--ink);cursor:pointer;font-weight:650} button.primary,a.primary{background:var(--blue);border-color:var(--blue);color:white} :focus-visible{outline:3px solid #80aaff;outline-offset:3px} button:hover,a.button:hover{filter:brightness(.97)}
.header{background:white;border-bottom:1px solid var(--line)} .header-inner{max-width:1320px;margin:auto;padding:16px 28px;display:flex;justify-content:space-between;align-items:center;gap:12px}.brand{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:750}.brand-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--blue);color:white;font-size:18px}.header-actions{display:flex;align-items:center;gap:12px}.owner{color:var(--muted);font-size:12px}.owner::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#269663;margin-right:6px}
main{max-width:1320px;margin:auto;padding:32px 28px 48px}.title-row{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:24px} h1,h2,p{margin:0}h1{font-size:32px;letter-spacing:-.04em;line-height:1.2}h2{font-size:18px;letter-spacing:-.025em}.sub{color:var(--muted);margin-top:7px;font-size:14px}.card{background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:0 2px 8px #17355105}.summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:16px}.stat{padding:20px;min-width:0}.stat-label{font-weight:650;color:var(--muted);font-size:13px}.stat strong{display:block;font-size:34px;letter-spacing:-.04em;line-height:1.2;font-variant-numeric:tabular-nums;margin:8px 0 4px}.stat:first-child{background:var(--blue);border-color:var(--blue);color:white}.stat:first-child .stat-label,.stat:first-child .hint{color:#e5eeff}.hint{font-size:12px;color:var(--muted)}
.chart{padding:20px;margin-bottom:16px}.chart-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin-bottom:20px}.bars{display:grid;grid-auto-columns:minmax(26px,1fr);grid-auto-flow:column;gap:7px;align-items:stretch;overflow-x:auto;padding:3px 2px 6px}.bar{display:flex;align-items:center;flex-direction:column;gap:6px;min-width:0}.bar-track{height:84px;background:#f0f3f9;border-radius:7px;width:100%;display:flex;align-items:flex-end;overflow:hidden}.bar-fill{width:100%;background:#7297e7;border-radius:5px 5px 0 0}.bar:last-child .bar-fill{background:var(--blue)}.bar small{font-size:11px;white-space:nowrap;color:var(--muted)}.bar b{font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
.filter{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:16px;padding:16px}.field{display:grid;gap:5px;min-width:136px}.field.search{flex:1;min-width:180px}.field label{font-size:12px;font-weight:650;color:var(--muted)}input,select{height:42px;min-width:0;border:1px solid var(--line);padding:0 12px;background:white;color:var(--ink);width:100%}.filter .actions{display:flex;gap:8px}.table-card{overflow:hidden}.table-top{display:flex;justify-content:space-between;align-items:center;padding:18px 20px;gap:12px}.table-top p{color:var(--muted);font-size:12px}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:13px 16px;border-top:1px solid var(--line);vertical-align:top}th{background:#f8faff;font-size:12px;color:#53667e;font-weight:660;white-space:nowrap}td{font-size:13px}td:first-child,td:nth-child(2),td:nth-child(4){white-space:nowrap}.mono{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#344b70}.secondary{display:block;margin-top:3px;font-size:12px;color:var(--muted);overflow-wrap:anywhere}.tag{display:inline-flex;border-radius:6px;background:var(--soft);color:#244c9a;font-weight:650;padding:2px 7px;font-size:12px}.empty{text-align:center;padding:42px 16px;color:var(--muted)}.pagination{border-top:1px solid var(--line);padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--muted);font-size:12px}.pagination .button{min-height:36px}.privacy{margin:16px 0 0;color:var(--muted);font-size:12px}.login{min-height:100vh;display:grid;place-items:center;padding:24px}.login-card{max-width:420px;width:100%;padding:32px}.login-card .brand-mark{width:44px;height:44px;margin-bottom:18px}.login-card h1{font-size:28px}.login-card .button{width:100%;margin-top:24px}.notice{background:#fff3f1;color:#9b392e;border-radius:10px;padding:12px;margin:16px 0 0;font-size:13px}
@media(max-width:720px){.header-inner{padding:13px 16px}.owner{display:none}main{padding:24px 14px 36px}h1{font-size:27px}.title-row{margin-bottom:16px}.summary{gap:8px}.stat{padding:12px 10px}.stat-label{font-size:11px}.stat strong{font-size:26px}.hint{font-size:10px}.chart{padding:15px}.chart-head{margin-bottom:12px}.filter{padding:12px;gap:8px}.field{flex:1;min-width:110px}.field.search{flex-basis:100%}.filter .actions{width:100%}.filter .actions>*{flex:1}.table-top{padding:16px 14px}table,tbody{display:block}thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}tbody tr{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line);padding:14px;gap:12px}td{display:block;border:0;padding:0;white-space:normal!important;overflow-wrap:anywhere}td::before{content:attr(data-label);display:block;font-size:11px;font-weight:650;color:var(--muted);margin-bottom:2px}td:first-child,td:nth-child(2){grid-column:auto}td.empty{grid-column:1/-1;padding:30px 0}td.empty::before{display:none}.pagination{padding:12px 14px}.privacy{line-height:1.6}}
@media(max-width:360px){.summary{grid-template-columns:1fr}.stat{display:grid;grid-template-columns:1fr auto;align-items:center}.stat strong{margin:0}.hint{grid-column:1/-1}.brand{font-size:13px}.title-row .button{padding:0 10px}}
`;

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function document(title, content) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title}</title><style>${styles}</style></head><body>${content}</body></html>`;
}

export function loginPage(message = '', enabled = true) {
    return document('포트폴리오 관리자 로그인', `<main class="login"><section class="card login-card"><div class="brand-mark" aria-hidden="true">◫</div><h1>방문 기록 관리자</h1><p class="sub">포트폴리오 소유자 전용 페이지입니다.</p>${message ? `<p class="notice" role="alert">${escapeHtml(message)}</p>` : ''}${enabled ? '<a class="button primary" href="/login">GitHub로 로그인</a>' : ''}</section></main>`);
}

function countryName(code) {
    return /^[A-Z]{2}$/.test(code) && code !== 'XX' ? countries.of(code) : '미수집';
}

function rowHTML(row) {
    const location = [...new Set([row.region, row.city].filter(Boolean))].join(' · ');
    const visitor = escapeHtml(row.visitor_id);
    return `<tr><td data-label="방문 시간">${escapeHtml(dateTime.format(row.visited_at))}</td>
    <td data-label="방문 ID"><span class="mono" title="${visitor}">${visitor.slice(0, 8)}</span><span class="secondary">${visitor.slice(9)}</span></td>
    <td data-label="IP (마스킹)"><span class="mono">${escapeHtml(row.ip_prefix || '미수집')}</span></td>
    <td data-label="추정 위치">${escapeHtml(countryName(row.country))}${location ? `<span class="secondary">${escapeHtml(location)}</span>` : ''}</td>
    <td data-label="기기"><span class="tag">${escapeHtml(deviceNames[row.device] || '알 수 없음')}</span></td>
    <td data-label="유입 경로">${escapeHtml(row.referrer_domain === 'direct' ? '직접 접속' : row.referrer_domain)}</td>
    <td data-label="첫 진입">${escapeHtml(sectionNames[row.entry_section] || row.entry_section)}</td></tr>`;
}

function chartHTML(data) {
    const counts = new Map(data.history.map(item => [item.day, Number(item.count)]));
    const maximum = Math.max(1, ...counts.values());
    const bars = Array.from({ length: data.range }, (_, index) => {
        const date = data.today - (data.range - 1 - index) * 86400000;
        const key = new Date(date + 32400000).toISOString().slice(0, 10);
        const count = counts.get(key) || 0;
        return `<div class="bar" title="${key}: ${count}회"><b>${fmt.format(count)}</b><div class="bar-track" aria-hidden="true"><div class="bar-fill" style="height:${Math.round(count / maximum * 100)}%"></div></div><small>${escapeHtml(shortDate.format(date))}</small></div>`;
    }).join('');
    return `<section class="card chart"><div class="chart-head"><h2>일별 방문 추이</h2><span class="hint">한국 시간 기준</span></div><div class="bars">${bars}</div></section>`;
}

function pageLink(data, page) {
    return escapeHtml(`/?${new URLSearchParams({ range: data.range, device: data.device, q: data.query, page })}`);
}

export function dashboardPage(data) {
    const { stats, page, pages, rows } = data;
    const options = Object.entries(deviceNames).map(([value, label]) => `<option value="${value}"${value === data.device ? ' selected' : ''}>${label}</option>`).join('');
    const rowsHtml = rows.map(rowHTML).join('') || '<tr><td colspan="7" class="empty">조건에 해당하는 방문 기록이 없습니다.</td></tr>';
    return document('방문 기록 · 포트폴리오 관리자', `<header class="header"><div class="header-inner"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">◫</span>Portfolio Admin</a><div class="header-actions"><span class="owner">관리자 인증됨</span><form method="post" action="/logout"><button>로그아웃</button></form></div></div></header>
    <main><div class="title-row"><div><h1>방문 기록</h1><p class="sub">포트폴리오 접속 현황 · 최근 30일</p></div><a href="${pageLink(data, page)}" class="button">새로고침</a></div>
    <section class="summary" aria-label="방문 요약"><div class="card stat"><span class="stat-label">전체 방문</span><strong>${fmt.format(stats.total)}</strong><span class="hint">선택 기간의 기록</span></div><div class="card stat"><span class="stat-label">방문 브라우저</span><strong>${fmt.format(stats.visitors)}</strong><span class="hint">익명 방문 ID 기준</span></div><div class="card stat"><span class="stat-label">오늘 방문</span><strong>${fmt.format(stats.today)}</strong><span class="hint">한국 시간 기준</span></div></section>
    ${chartHTML(data)}<form class="card filter" method="get" action="/"><div class="field"><label for="range">기간</label><select id="range" name="range">${[1, 7, 30].map(n => `<option value="${n}"${n === data.range ? ' selected' : ''}>${n === 1 ? '오늘' : `최근 ${n}일`}</option>`).join('')}</select></div><div class="field"><label for="device">기기</label><select id="device" name="device"><option value="">전체 기기</option>${options}</select></div><div class="field search"><label for="q">검색</label><input id="q" name="q" maxlength="100" value="${escapeHtml(data.query)}" placeholder="방문 ID, IP, 위치, 유입 사이트"></div><div class="actions"><button type="submit" class="primary">검색</button><a href="/" class="button">초기화</a></div></form>
    <section class="card table-card"><div class="table-top"><h2>상세 기록 <span class="hint">${fmt.format(stats.total)}건</span></h2><p>최신 방문순</p></div><div class="table-wrap"><table><thead><tr><th>방문 시간</th><th>방문 ID</th><th>IP (마스킹)</th><th>추정 위치</th><th>기기</th><th>유입 경로</th><th>첫 진입</th></tr></thead><tbody>${rowsHtml}</tbody></table></div><nav class="pagination" aria-label="페이지 이동">${page > 1 ? `<a class="button" href="${pageLink(data, page - 1)}">이전</a>` : '<span></span>'}<span>${page} / ${pages} 페이지</span>${page < pages ? `<a class="button" href="${pageLink(data, page + 1)}">다음</a>` : '<span></span>'}</nav></section><p class="privacy">IP는 IPv4 /24, IPv6 /48 수준으로 마스킹합니다. 위치는 IP 기반 추정값이며 기존 기록이나 확인할 수 없는 값은 미수집으로 표시합니다. 기록은 30일 후 자동 삭제됩니다.</p></main>`);
}
