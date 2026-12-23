# 포트폴리오 방문 기록

공개 GitHub Pages는 HTML과 JavaScript를 제공하고, 별도 Cloudflare Worker가 방문 기록을 D1에 저장합니다. `hanko.`의 서비스 데이터베이스와 인증 환경을 공유하지 않습니다.

## 구성

- `worker.mjs`는 `https://kkangji99.github.io` 출처의 POST 요청만 처리합니다. 읽기 API가 없으며 D1은 Cloudflare 계정에서만 조회합니다.
- `schema.sql`은 방문 시각, 임의 UUID, 접속 섹션, 유입 도메인, 기기 유형, 국가 코드를 저장하고 1분 내 동일 브라우저의 중복 기록을 제한합니다.
- `js/visitor-log.js`는 브라우저에서 30일 동안 유효한 임의 방문 ID를 사용합니다. 브라우저의 추적 거부 설정과 포트폴리오의 방문 통계 설정을 적용합니다.
- 유입 URL의 경로 및 쿼리 문자열과 IP 원문, User-Agent 원문은 저장 항목에 포함되지 않습니다. 네트워크 주소는 일시적인 요청 제한에 활용됩니다.
- 하루 최대 3,000건으로 데이터 쓰기를 제한하고, 매일 한국 시간 오전 3시 17분에 30일이 지난 기록을 삭제합니다.

## 관리자 조회

Cloudflare 대시보드에서 **Storage & databases → D1 SQL Database → portfolio-visitor-log → Console**을 엽니다.

```sql
SELECT visited_at_kst, visitor_id, entry_section, referrer_domain, device, country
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

Node.js 24 이상에서 `node --test worker.test.mjs`를 실행합니다.

```sh
wrangler d1 execute portfolio-visitor-log --remote --file schema.sql --config wrangler.toml
wrangler deploy --config wrangler.toml
```

배포 전 `wrangler.example.toml`을 `wrangler.toml`로 복사하고 Cloudflare 계정 ID와 전용 D1 데이터베이스 ID를 지정합니다.

운영용 Worker 주소는 GitHub Pages의 `js/visitor-log.js` 스크립트 태그에 `data-endpoint`로 지정합니다. 토큰, 개인 계정 비밀번호나 API 키는 저장소에 넣지 않습니다.
