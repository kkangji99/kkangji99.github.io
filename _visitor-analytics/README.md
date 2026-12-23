# 포트폴리오 방문 기록

공개 GitHub Pages는 HTML과 JavaScript를 제공하고, 별도 Cloudflare Worker가 방문 기록을 D1에 저장합니다. `hanko.`의 서비스 데이터베이스와 인증 환경을 공유하지 않습니다.

## 구성

- `worker.mjs`는 `https://kkangji99.github.io` 출처의 POST 요청만 처리합니다. 방문 기록을 읽는 API는 분리된 관리자 Worker에만 있습니다.
- `schema.sql`은 방문 시각, 임의 UUID, 접속 섹션, 유입 도메인, 기기 유형, IP 기반 국가·지역·도시와 마스킹 IP를 저장하고 1분 내 동일 브라우저의 중복 기록을 제한합니다.
- `js/visitor-log.js`는 브라우저에서 30일 동안 유효한 임의 방문 ID를 사용합니다. 브라우저의 추적 거부 설정과 포트폴리오의 방문 통계 설정을 적용합니다.
- 유입 URL의 경로 및 쿼리 문자열과 IP 원문, User-Agent 원문은 저장 항목에 포함되지 않습니다. IP는 IPv4 /24 또는 IPv6 /48로 마스킹하고 위치는 Cloudflare 네트워크 기반 추정값을 사용합니다.
- 하루 최대 3,000건으로 데이터 쓰기를 제한하고, 매일 한국 시간 오전 3시 17분에 30일이 지난 기록을 삭제합니다.

## 관리자 조회

관리자 Worker 주소에서 GitHub 개인 계정으로 로그인하면 기간별 방문 현황과 그래프, 기기 필터, 방문 ID·IP·위치·유입 사이트 검색, 상세 목록을 확인할 수 있습니다. 접근은 설정한 GitHub 숫자 계정 ID로 제한하며, 세션은 최대 12시간 후 만료됩니다.

Cloudflare D1 Console은 유지보수 시 직접 조회할 수 있습니다.

```sql
SELECT visited_at_kst, visitor_id, entry_section, referrer_domain, device, country, ip_prefix, region, city
FROM visit_log
ORDER BY visited_at DESC
LIMIT 100;
```

방문자 ID별 최근 방문 횟수는 다음과 같이 조회합니다.

```sql
SELECT visitor_id, COUNT(*) AS visits, MAX(visited_at_kst) AS last_visit_kst
FROM visit_log
GROUP BY visitor_id
ORDER BY last_visit_kst DESC
LIMIT 100;
```

무료 D1 및 Workers 한도 안에서 이용하며, 한도 초과나 일시적인 오류가 포트폴리오의 로딩을 방해하지 않도록 설계했습니다. `XX`는 국가를 확인할 수 없는 경우를 나타냅니다. 동일한 브라우저에서 ID가 만료되거나 저장 데이터를 삭제하면 새 방문 ID를 사용합니다.

## 검증과 배포

Node.js 24 이상에서 `node --test worker.test.mjs admin.test.mjs`를 실행합니다.

```sh
wrangler d1 execute portfolio-visitor-log --remote --file schema.sql --config wrangler.toml
wrangler deploy --config wrangler.toml
```

기존 D1에 새 컬럼이나 관리자 테이블이 없다면 `migration-001.sql`을 한 번 적용합니다. 이미 생성된 컬럼을 다시 추가하지 않도록 스키마를 먼저 확인합니다. 마이그레이션 이전 방문의 IP·지역·도시는 NULL입니다.

관리자 배포는 `wrangler.admin.toml`의 DB, 관리자 GitHub 숫자 ID 및 관리자 주소를 구성한 뒤 실행합니다. GitHub OAuth 앱에 `/oauth/callback`을 등록하고 `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`을 Worker 비밀 변수로 설정합니다. 재배포 시 설정된 비밀 변수는 유지합니다.

```sh
wrangler deploy --config wrangler.admin.toml
wrangler secret put GITHUB_CLIENT_ID --config wrangler.admin.toml
wrangler secret put GITHUB_CLIENT_SECRET --config wrangler.admin.toml
```

운영용 Worker 주소는 GitHub Pages의 `js/visitor-log.js` 스크립트 태그에 `data-endpoint`로 지정합니다. 토큰, 개인 계정 비밀번호나 API 키는 저장소에 넣지 않습니다.
