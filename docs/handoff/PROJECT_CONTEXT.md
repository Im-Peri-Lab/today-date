# PROJECT_CONTEXT.md

> **마지막 업데이트: 2026-11-22**

> 이 문서는 Today Date 프로젝트의 장기 컨텍스트입니다. 260531~261022 전체 핸드오프를 다시 읽고, 초기 컨텍스트에서 이후 작업으로 변경·확정된 내용을 반영한 최신본입니다. 새 AI에게는 이 파일과 `CURRENT_STATE.md`를 먼저 전달하고, 과거 의사결정 확인이 필요할 때만 `CHANGELOG.md`를 참고하게 하세요.
>
> **260904~260922 커플 계정 전환(PR #118~127)으로 §1의 "구조"가 더 이상 맞지 않는다** — 계정 없는 단일 워크스페이스에서 이메일 기반 SOLO(1인)/PAIRED(2인) 모델로 전환됐다. §1·§2·§5·§19·§20이 이 전환을 반영해 갱신됨.

---

## 1. 프로젝트 개요

- **제품명**: Today Date
- **한 줄 요약**: 커플 2인용 데이트 위시리스트 + 추천 PWA
- **구조**: 이메일 계정 기반 커플 워크스페이스 (**260904~260922 커플 계정 전환, PR #118~127로 확정** — 과거 "계정 없는 단일 공유 워크스페이스"는 더 이상 맞지 않음)
  - `couples`(1 커플=1 패스코드 단위) : `users`(1인당 1 이메일) = 1 : N(1~2). `users.email`은 전역 unique
  - 워크스페이스 상태: **SOLO**(멤버 1명) → **PAIRED**(멤버 2명). NONE(설정 전) 포함 세 상태를 미들웨어가 판별
  - 최초 설정: 이메일 인증 + **6자리 패스코드** 생성 → 커플·첫 사용자 생성(SOLO)
  - PAIRED 전환: SOLO 사용자가 `/partner`에서 파트너 이메일로 초대 발송 → 초대받은 사람이 메일 링크로 수락(24시간 유효) → 같은 커플의 두 번째 `users` 행 생성, 패스코드는 커플 것을 그대로 공유(신규 발급 안 함)
  - 이후 접근: **6자리 패스코드** 잠금 해제(커플 단위로 하나) — 세션 주체(어느 `user_id`로 로그인할지)는 별도 판정(§20 "세션 주체 판정" 참고, `resolveSessionUser`)
  - 이메일은 인증·복구·파트너 식별(파트너 정보 화면) 용도
  - PAIRED 계정 삭제는 범위 밖 — SOLO 상태에서만 자기 계정 삭제 가능(§19)
- **핵심 가치**: 둘만의 데이트 후보를 쌓고, 상황에 맞게 활동/장소를 추천받는 모바일 중심 앱
- **현재 제품 단계**: 시제품/MVP에 가까운 개인 프로젝트. 기능 확장보다 일관된 UX·디자인 시스템 정립을 우선해 왔으나, 260904~260922에는 계정/보안 기반(커플 데이터 격리·계정 전환)에 우선 투자.

---

## 2. 기술 스택과 주요 위치

### 기술 스택

- Next.js 14 App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase DB
  - Service-Role-only 접근
  - public 앱 테이블 RLS 활성화, 정책 없음 — anon/authenticated 행 접근 차단, service_role 우회 유지(260724 확정). `couples`/`users` 신규 테이블도 같은 원칙으로 RLS 활성화·정책 0개(012, PR #118)
  - 새 public 앱 테이블은 생성 마이그레이션에서 RLS를 함께 활성화하고, public 함수는 search_path를 명시한 뒤 Security Advisor를 재확인
  - **커플 단위 데이터 격리 (260907, PR #120)**: `activities`/`places`/`recommendations_log`는 RLS 정책이 아니라 **애플리케이션 레이어**(`requireCoupleScope()` + 각 라우트의 `.eq('couple_id', session.couple_id)`/사전 소유권 확인)에서 격리한다. `couple_id`는 014(260908)에서 NOT NULL로 승격돼 DB가 한 겹 더 받침 — couple_id 없는 INSERT는 이후 DB가 거부. 소유권 미일치는 403이 아니라 **404**(id 열거로 존재 여부를 알려주지 않기 위해)
- Resend 이메일 인증
- iron-session 세션
- React Query
- lucide-react 아이콘
- nextjs-toploader
- 날짜 입력: **네이티브 `<input type="date">`** — 커스텀 date picker 재도입 금지
- Zod — API 요청 검증. 생성/수정 스키마는 도메인(activities/places)별로 정의하되, 공통 필드
  (title/category_id/location/memo/reference_url 등)는 `src/lib/schemas/apiFields.ts`
  공유 스키마로 통일(260729)
- Vitest(+jsdom) — 단위 테스트. `npm run test`
- Playwright — E2E 테스트, 두 계층으로 분리(260908, PR #121):
  - `chromium` 프로젝트 — 기존 방식. 인증은 `iron-session` 쿠키 직접 발급, API는 브라우저 레벨
    `page.route()` mocking으로 DB 미의존(요청이 라우트 핸들러·미들웨어까지 도달하지 않음)
  - `chromium-db` 프로젝트(`fullyParallel: false`) — `e2e/db/isolation.spec.ts`. `e2e/stub/server.mjs`
    PostgREST HTTP 스텁을 세우고 `SUPABASE_URL`을 그쪽으로 돌려, 브라우저→Next 서버→미들웨어→
    라우트→supabase-js→스텁까지 실제 HTTP로 흐르게 해 커플 데이터 격리·인증 상태 판정처럼
    "서버가 실제로 걸러내는가"가 핵심인 시나리오를 검증. 실 Supabase 접속 없이 CI에서 시크릿
    없이 상시 실행. 상태가 스텁 프로세스 하나에 공유되므로 순차 실행 필수
  - `npm run test:e2e`
- GitHub Actions(`.github/workflows/ci.yml`) — PR/main push마다 lint→단위 테스트→build
  (verify job) + 별도 e2e job(260729)
- **Capacitor 8.x** — iOS + Android 네이티브 앱 셸(`chore/capacitor-init` 브랜치, 미머지). App ID `com.perilab.todaydate`.
  - `@capacitor/assets` v3.0.5 Custom Mode — `assets/` 소스 SVG(`_icon-only.svg`, `_icon-background.svg`, `_splash.svg`)로 아이콘·스플래시 일괄 생성
  - iOS 아이콘 재생성 시 반드시 `--iconBackgroundColor '#f5f3ff'` 플래그 포함 필수(`icon-background.png`는 iOS에서 무시됨, Android는 정상 반영)

### 주요 위치

- 로컬 경로: `~/Claude_Project/today-date`
- 실제 로컬 루트 표기: `/Users/sehee/Claude_Project`
- GitHub: `https://github.com/Im-Peri-Lab/today-date`
- Production: `https://today-date-seven.vercel.app`
- Supabase 프로젝트 ID: `zptouznrtacmjbcoikxw` Seoul `ap-northeast-2` (261122 리전 이전, PR #184)
  - 이전 프로젝트 `xxqfiipzljkjstkgtawj` Sydney `ap-southeast-2` — 261202 삭제 완료(로컬 dump·`.env.migration` 261203 삭제, keep-alive 서울 전환, CURRENT_STATE 보류 26번)
- 함수 리전: `icn1`(`vercel.json` `regions`, 261122 PR #184 — 이전 `syd1`). DB 와 같은 권역에 둔다

### 환경변수 이름

실제 값은 핸드오프 문서에 쓰지 않는다.

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `SESSION_SECRET`
- `NEXT_PUBLIC_APP_URL`

---

## 3. 역할 분담과 작업 방식

이 프로젝트에서 **Vibe Coding Director**는 아이디어·요구사항을 Claude Code로 구현해내도록 설계·검토·작업 분해와 프롬프트를 지휘하는 역할이다. 코드를 직접 작성하지 않고, 사용자가 Claude Code CLI에 붙여넣을 **한국어 자연어 프롬프트**를 만든다.

### 역할 분담

- 사용자: 제품/디자인 의사결정자
  - 시안과 스크린샷을 보고 최종 판단
  - 이상한 점을 짚고 기존 토큰 재사용을 강제
  - 점진 적용·브랜치 분리를 요구
- Vibe Coding Director: 디자인·제품 판단 + Claude Code 프롬프트 작성
  - 추측 대신 진단 프롬프트 제시
  - 화면/상태/토큰 기준을 구조화
  - 핸드오프 문서 작성·갱신 (docs/handoff/ 저장소 보관). 작성 주체는 고정돼 있지 않다 — Vibe Coding Director가 전문을 작성해 사용자가 덮어쓸 수도, Claude Code가 작업 내용을 바탕으로 직접 작성·판단·커밋할 수도, 사용자가 직접 파일을 수정할 수도 있다. 각 문서 상단에 "마지막 업데이트 일시" + 범위/기준일을 최신으로 유지.
- Claude Code: 실제 구현·검증·git 작업

### 사용자 상황과 응답 톤

- 사용자는 비개발자에 가깝고 MacBook/PC를 사용한다.
- Claude Code 결과를 스크린샷으로 보고한다.
- 설명은 짧고 명확해야 한다.
- 빈말, 과한 칭찬, 추측성 단정은 금지한다.
- 디자인 판단은 솔직하게 말하되, 사용자 관찰을 우선 신뢰한다.
- 사용자가 “쪼개서 주지 마”라고 하면 관련 작업은 가능한 한 한 프롬프트로 묶는다. 단, 진단 결과 없이는 방향을 정할 수 없는 경우만 분리한다.

### 프롬프트 작성 규칙

- 모든 프롬프트, 명령어, 코드는 마크다운 코드블록으로 감싼다.
- 앱 라우트는 반드시 backtick으로 감싼다.
  - 예: `` `/list` ``, `` `/activities/new` ``
  - 이유: Claude Code가 `/list`를 슬래시 명령어로 오인할 수 있음
- 작업 프롬프트에는 항상 다음을 포함한다.
  - 작업 목적
  - 변경 범위
  - 기능/데이터 변경 금지 여부
  - 디자인 토큰 참조 방식
  - 검증 기준
  - commit + push 지시
- 디자인 갈림길에서는 선택지를 제시하고, 필요하면 디자이너 관점의 최적안을 분명히 권고한다.

### 표준 프롬프트 형식

```md
[작업 제목]. 스타일만, 기능/데이터/레이아웃 변경 금지(해당 시). 앱 라우트는 backtick 표기.
스타일 토큰은 `.claude/skills/today-date-design/SKILL.md`에서 읽어 적용. 최소 수정.

[배경]
...

[작업]
...

[중요]
...

[검증]
- `npx next build` 또는 `npm run build` 통과
- 모바일/데스크탑 확인
- 라이트/다크 확인
- 필요한 경우 computed value·스크린샷·픽셀 샘플링 확인

작업 후 `[브랜치명]` 브랜치에 commit + push.
커밋: "design: ..."
```

### 새 브랜치 시작 표준 프롬프트

```md
새 브랜치 `[브랜치명]`를 main에서 생성·체크아웃.
`.claude/skills/today-date-design/SKILL.md`가 보이는지 확인하고, 없으면 main을 merge해 끌어올 것.
준비되면 한 줄 보고.
```

### 머지 표준 프롬프트 (CLI squash 풀 플로우)

Claude Code가 PR 생성 → squash 머지 → 원격·로컬 정리를 한 번에 처리한다. squash 명시로 배포 목록 통제 의도는 유지한다(fast-forward·일반 merge 금지).

```md
`[브랜치명]` 브랜치를 main에 머지하고 정리까지 한 번에 처리해줘.

1. 브랜치가 모두 commit·push 됐는지 확인
2. main 대상으로 PR 생성 (gh pr create)
   - PR 제목: "[타입]: [요약]"
   - PR 본문에 변경 요약 간단히
3. 반드시 squash 방식으로 머지 (gh pr merge --squash --delete-branch)
   - 일반 merge·fast-forward 금지, squash만
4. 머지 후 로컬 main checkout → pull → 로컬 브랜치 삭제

보고: PR URL / 머지 방식(squash 확인) / 최종 main 반영 여부
```

---

## 4. Git / 배포 운영 원칙

- 작업 단위별로 브랜치를 만든다.
- 미세조정 중간본은 main에 올리지 않는다.
- 브랜치 preview로 확인한다.
- 한 화면/기능/리팩토링 덩어리가 승인되면 main에 머지한다.
- main push 후 Vercel production 반영을 확인한다.
- 함수 실행 리전은 `vercel.json` 의 `regions: ["icn1"]`(Supabase ap-northeast-2 서울 권역, PR #184 — 이전 `syd1`/PR #152)로 고정돼 있다. **DB 리전과 함수 리전은 함께 옮긴다** — 한쪽만 옮기면 함수↔DB 왕복이 대륙 간이 돼 오히려 느려진다(261122 실측 → CHANGELOG 2026-11-22 v2). 확인은 함수가 실행되는 요청의 `X-Vercel-Id` 가 `icn1::icn1::…` 인지로 한다(미들웨어에서 401 로 막히는 요청은 함수 리전이 헤더에 붙지 않는다). 미들웨어는 엣지 실행이라 이 설정과 무관하다. Hobby 플랜은 리전 1개만 가능.
- 브랜치 성격이 다르면 분리한다.
  - 예: 통계 카드 리팩토링과 앱 전체 타이포 표준화는 분리
- 커밋 컨벤션:
  - `feat:` 기능
  - `fix:` 버그 수정
  - `design:` 화면/스타일
  - `refactor:` 구조 개선
  - `docs:` 문서
  - `chore:` 정리
  - `revert:` 되돌리기

### 진단 우선 원칙

원인이 명확하지 않으면 바로 수정 프롬프트를 주지 않는다.

먼저 다음 중 하나를 시킨다.

- 코드로 진단만, 수정 금지
- 정상 케이스 vs 문제 케이스 비교
- git diff로 회귀 추적
- computed value 실측
- 실제 스크린샷 확인
- 같은 역할 요소의 기존 표준·토큰 감사

특히 픽셀, hover, focus, 색상, 높이, 토큰 문제는 눈대중으로 단정하지 않는다.

### 코드-문서 동시 갱신 검증 원칙 (신규, 260707 v2)

디자인 코드 변경과 SKILL.md 갱신을 같은 브랜치에서 지시했더라도, 완료 보고만으로 검증이 끝난 것이 아니다. squash 머지 전 반드시 `git show --stat <커밋해시>`로 실제 머지될 파일 목록에 SKILL.md 변경분이 포함됐는지 재확인한다. (배경: PR #52에서 이 검증 단계 부재로 SoT가 하루 가량 stale 상태로 머지된 사례 발생 → PR #53으로 사후 정정)

### 문서 전용 변경의 main 직접 커밋 (신규, 261012)

`docs/*.md`(CHANGELOG/CURRENT_STATE/PROJECT_CONTEXT 등)와 디자인 스펙 문서 `.claude/skills/today-date-design/SKILL.md`(261013 사용자 확정 — 문서이지 코드가 아니다) 변경만 있고 코드·스키마·설정 파일 변경이 전혀 섞이지 않은 경우, 브랜치 생성·PR 없이 main에 직접 commit+push해도 된다. 배포 결과물에 영향이 없어 squash 머지 원칙(배포 히스토리 통제)이 보호하는 리스크가 적용되지 않기 때문이다. 코드 변경이 단 한 줄이라도 같은 커밋에 포함되면 이 예외는 적용되지 않고 기존 브랜치→PR→squash 머지 원칙을 따른다.

### 핸드오프 문서 갱신 시 기간·기준일 점검 (신규, 261013)

문서 서두의 "기간·기준일" 문구는 본문과 달리 눈에 띄지 않아 갱신에서 반복적으로 빠졌다(CHANGELOG 서두가 260811, PROJECT_CONTEXT 서두가 260922, §5 커버리지 기준이 하루 전에 멈춰 있던 것을 261013에 발견). 핸드오프를 갱신할 때는 본문 반영 뒤 아래 네 곳을 한 번에 확인한다. 날짜는 실제 작업 발생일 기준이다.

1. 세 문서 맨 위 `마지막 업데이트` (CURRENT_STATE에는 반영한 PR 범위도 적는다)
2. `CHANGELOG.md` 서두의 "260531~○○○○○○ 핸드오프 전체를 …" — ○○○○○○ 는 마지막 항목의 날짜
3. `PROJECT_CONTEXT.md` 서두의 "260531~○○○○○○ 전체 핸드오프를 다시 읽고 …"
4. `PROJECT_CONTEXT.md` §5 `커버리지 기준` (§5 구현 완료 범위를 건드렸을 때만)

점검은 `grep -nE "26[0-9]{4}~26[0-9]{4}|커버리지 기준|마지막 업데이트" docs/handoff/*.md`로 한다. 특정 사건의 기간(예: 커플 계정 전환 260904~260922)은 그 사건의 범위라 갱신 대상이 아니다.

### 문서 4종 역할 분리 원칙 (신규, 260727)

핸드오프 문서를 갱신할 때 아래 판단 기준으로 내용을 배치한다. 같은 내용을 두 문서에 중복 서술하지 않는다 — 한쪽엔 로그(사실)나 스펙(값), 다른 쪽엔 포인터만 남긴다.

- **"무엇이 언제 일어났는가"** → `CHANGELOG.md`. PR 제목/번호/커밋 해시·핵심 변경 한 줄·영향받은 화면/기능명(코드 심볼 아님)·검증 PASS 여부만. 함수명·props·파일 경로 같은 구현 세부, "왜 이렇게 설계했는지"의 근거, 시행착오 서사는 넣지 않는다. **작성 시 상한: 항목당 5~8줄**(신규, 260729) — PR 제목/번호/커밋 해시 + 변경 한 줄 + 검증 PASS 여부만 담는다. "왜 이렇게 고쳤는지"·"어떤 원인이 있었는지"·"후속 수정에서 발견한 문제"는 CHANGELOG에 서술하지 않는다 — 근거·서사는 PROJECT_CONTEXT §20 교훈 항목에만 적고, 해당 교훈이 §20에 실제로 존재할 때만 항목 끝에 "→ PROJECT_CONTEXT §20 참조" 포인터 한 줄을 남긴다(§20에 실을 내용이 없으면 포인터도 달지 않는다 — 형식적 빈 포인터 금지). 한 브랜치에 후속 커밋이 여러 번 붙어도(원인 발견→재수정) CHANGELOG는 최초 항목 하나에 통합하고 늘어난 줄 수만큼 쪼개지 않는다. 날짜는 실제 작업 발생일 기준으로 정확히 분리한다.
- **"지금 이 순간 상태"** → `CURRENT_STATE.md`. "구현 완료" 목록은 무엇이 되어 있는지 한 줄 사실 위주로, PR 번호·커밋 해시·수정 방법의 코드 레벨 서술은 CHANGELOG와 중복시키지 않고 "→ CHANGELOG 참조"로 위임한다. "진행 중 작업"은 다음 세션이 놓치면 안 되는 리스크(검증 안 된 채 머지된 기능, 실브라우저 미확인 항목 등)를 최상단에 배치한다.
- **"왜, 어떤 원칙으로"** → `PROJECT_CONTEXT.md`(이 문서). 설계 판단·교훈·원칙만. §20에 교훈을 추가할 때는 (1) 사건 서술로 끝내지 않고 "그래서 앞으로 이렇게 판단한다"는 일반화된 규칙으로 마무리하고, (2) 기존 교훈과 상충되어 보이면 왜 이번엔 다르게 갔는지 관계를 명시한다(예: PR #82 항목 — "통일이 항상 정답은 아니다"(PR #54)와 모순돼 보이지만, 그때는 우선순위 로직이 타입별로 달라도 되는 이유가 있었고 이번엔 빈 슬롯 방치가 실제 결함이었다는 차이를 밝힘).
- **"정확한 값/구조 스펙"** → `SKILL.md`. 컬럼명·enum 값·컴포넌트 props·필드 순서 등. CHANGELOG나 PROJECT_CONTEXT에서 스펙을 다시 서술하지 말고 "→ SKILL §x 참조"로만 가리킨다.
- 헷갈리면 "이 문장이 나중에 재사용될 원칙/교훈인가(PROJECT_CONTEXT) / 정확한 값·구조 스펙인가(SKILL) / 단지 무엇이 언제 일어났다는 기록인가(CHANGELOG) / 지금 이 순간 상태를 요약하는가(CURRENT_STATE)"를 자문한다. (배경: PR #78~84 문서 갱신에서 CHANGELOG가 코드 심볼·설계 근거까지 담아 역할을 벗어났던 사례를 사용자가 지적 → 같은 세션에서 재작성)

---

## 5. 구현 완료 범위

> 커버리지 기준: 2026-10-13

### 인증 F-01

- `/setup` 이메일 → 인증메일 → 6자리 패스코드 설정
- `/setup/verify?token=...`
- `/lock` 6자리 패스코드 키패드
- 5회 실패 시 10분 잠금
- `/forgot`
- `/reset?token=...`
- `/api/auth/*`
- 미들웨어:
  - 미설정 → `/setup`
  - 미인증 → `/lock`
  - `session_version` 검증(패스코드 재설정 후 다른 기기 세션 무효화): 쿠키의 `sessionVersion` 과 `couples.session_version` 을 비교한다. 값이 바뀌는 곳은 `/api/auth/reset`(+1) 하나뿐이다. 서버 세션 저장소가 없어 DB 비교가 유일한 무효화 수단이다. **15초 TTL 인메모리 캐시(`src/lib/auth/sessionVersionCache.ts`, PR #153)** 를 거친다 — 재설정 후 다른 기기의 옛 세션은 인스턴스당 최대 15초 유효하고, 캐시와 쿠키 값이 다르면 DB 로 재확인(새로 발급된 쿠키가 튕기지 않게), DB 조회 실패는 fail-open 그대로. **그 앞에 5분 쿠키 창(`src/lib/auth/sessionCheckWindow.ts`, PR #206)** 이 있다 — 봉인 쿠키의 `sessionCheckedAt`(마지막 DB 확인 시각)이 5분 안이면 DB·캐시 모두 건너뛰므로, 재설정·계정 삭제 후 다른 기기의 옛 세션은 이제 최대 5분 유효하다(의도된 트레이드오프). 재봉인은 원래 봉인 만료를 넘기지 않고 GET·HEAD 에서만 한다. 이 검증을 더 느슨하게 하거나 없애기 전에 위 무효화 보장 범위를 먼저 볼 것 → CHANGELOG 2026-10-22, 2026-12-03
  - `app-ready` 쿠키(설정 완료 캐시, 30일, 값 `'1'` 문자열 비교만)는 패스코드 최초 설정(`setup/passcode`)과 **잠금해제 성공(`unlock`, PR #180)** 때 발급한다 — 이름·속성은 `src/lib/auth/appReady.ts` 단일 출처. 지우는 곳은 계정 삭제(`DELETE /api/account`, 재가입 성립 조건)와 미들웨어 `expireSession`(다른 기기에서 계정이 지워진 기기가 낡은 캐시로 `/setup` 에 못 들어가는 것 방지). 없으면 미들웨어가 요청마다 couples→users 순차 조회로 설정 완료 여부를 확인한다(실측 60~100ms/요청 → CHANGELOG 2026-11-21 v4). 캐시라 지우는 것은 항상 안전하고, 심는 것은 설정 완료가 확정된 성공 응답에서만 한다
- **인증 단일 출처를 `app_config`에서 `couples`/`users`로 전환 (신규, 260907, PR #119)**: 미들웨어 게이트가 NONE/SOLO/PAIRED 상태 판별로 확장. `app_config`는 동결 백업으로만 남고 앱 코드는 더 이상 읽지도 쓰지도 않음 → 배경 → CHANGELOG 2026-09-07
- **파트너 초대로 SOLO → PAIRED 전환 (신규, 260908, 015, PR #123)**: `POST /api/auth/invite`(SOLO 전용, 24시간 토큰) 발송 → `/invite?token=...`(인증 전 개방) 수락 → 패스코드는 커플 기존 값 그대로 공유, 신규 발급 없음 → `send-verify`가 자가가입 시 대기 초대를 먼저 확인해 같은 커플로 합류. `/lock`이 초대 결과 배너(성공/만료/중복/이미 PAIRED) 표시 → 구체 스펙·스키마 근거 → 아래 "새 커플 계정 전환" 절, 배경 → CHANGELOG 2026-09-08 v3
- **파트너 정보 화면 + 초대 진입점 계위 분리 (신규, 260909, PR #124)**: PAIRED 전용 `/partner/info`(상대 이메일·가입일), 초대 진입점을 통계 리스트에서 분리해 상태 안내 배너(`styles.notice`)로 표면화 → 구체 스펙 SKILL §5-C, 배경 → CHANGELOG 2026-09-09
- **SOLO 상태 계정 삭제 (신규, 260911, PR #125)**: `/account/delete` — 외래키 순서(activities/places/recommendations_log → email_tokens → users → couples)로 삭제해 같은 이메일 재가입 가능. PAIRED 삭제는 범위 밖(§19) → 배경 → CHANGELOG 2026-09-11
- **세션 주체를 기기별로 기억 (신규, 260922, PR #127)**: PAIRED에서 "이 기기는 두 파트너 중 누구인가"를 서명된 1년 쿠키(`deviceUser.ts`)로 기억, 판정 우선순위는 `resolveSessionUser`(쪽지 > 이메일 > 기기 기억 > 후보 하나 > 묻기) 한 곳에 고정. 로그아웃·계정 삭제 시 기기 기억도 함께 삭제 → 배경 → CHANGELOG 2026-09-22
- **파트너 표시용 닉네임 설정 (신규, 261012, PR #128)**: `users.nickname` nullable 컬럼(016, additive) — 이메일은 계속 인증 식별자로 유지. `/account`("내 정보")에서 설정/재수정(`PATCH /api/account`, 본인만), `/partner/info`("파트너 정보")에서 닉네임+이메일 함께 표시(미설정 시 "설정 안 함"). 두 화면은 헤더 없는 동일 카드·동일 필드 순서(닉네임→이메일→가입일)로 완전히 통일돼 있다 → 배경·반복 수정 과정 → CHANGELOG 2026-10-12, 교훈 → §20

### 커플 계정 전환 — 스키마·데이터 격리 (신규, 260904~260908, PR #118~122)

> 사용자에게 보이는 화면 변화는 위 "파트너 초대"·"파트너 정보 화면" 항목이고, 여기는 그 아래를 받치는 스키마/보안/인프라 변경이다.

- **`couples`/`users` additive 스키마 + 단일 워크스페이스 백필 (012/013, PR #118)**: `couples`(패스코드·잠금 상태)·`users`(`couple_id` FK·`email` unique)를 순수 추가로 도입하고 기존 `app_config` 1행을 그대로 복제 백필. `activities`/`places`/`recommendations_log`에 `couple_id` nullable FK(on delete **restrict** — 커플 삭제 시 도메인 데이터를 먼저 명시적으로 처리하도록 강제하는 설계) 추가. `activity_categories`/`place_categories`(전역 참조 데이터)·`email_tokens`(이메일로만 대상 식별)는 대상에서 의도적으로 제외 — 단, 카테고리는 이후 023(PR #199)에서 커플 소유로 전환됨(아래 카테고리 체계 항목 참조)
- **커플 데이터 격리 (PR #120)**: activities/places/recommendations_log의 모든 CRUD 경로를 세션의 `couple_id`로 좁힘. 소유권 미일치는 403이 아니라 404(§2)
- **`couple_id` NOT NULL 승격 (014, PR #121)**: 모든 쓰기 경로가 couple_id를 채우는 것이 PR #120에서 확인된 뒤 승격. 대시보드 DB 오류도 이 배치에서 "200+전부 0"으로 삼키지 않고 throw하도록 함께 수정, 홈 화면 `error.tsx` 경계는 다음날 별도 PR(#122)로 분리
- **PostgREST 스텁 실 라우트 e2e 하네스 (PR #121)**: §2 "Playwright" 참고
- 구체 근거·설계 판단 → CHANGELOG 2026-09-04~2026-09-08 v2, §20

### CRUD / 리스트 F-02~F-04

- `/api/activities`, `/api/activities/[id]`
- `/api/places`, `/api/places/[id]`
- `/api/activity-categories`
- `/api/place-categories`
- `/activities/new`
- `/places/new`
- `/list`
  - 활동/장소 탭
  - 위시리스트/다녀온 곳 토글
  - 검색
  - 필터
  - 카드
  - FAB
  - 카드 ⋮ 메뉴 복사하기
- 상세 복사하기 단독 버튼(등록 정보 블록 안 연필 왼쪽, 261013, PR #133 — 상단 ⋮ 메뉴는 제거됨)
- 하위 화면 상단 줄: 좌측 뒤로가기 + 우측 고정 홈 아이콘(`TopBar`, 261013, PR #134·#136) → SKILL §6·§13
- 복사하기 흐름
  - 원본 등록 정보를 신규 등록 화면에 prefill
  - 저장 전 DB 생성 없음
  - 사용자가 확인·수정 후 저장하면 새 항목 생성
  - 방문 기록성 데이터는 복사하지 않음
  - 원본이 visited여도 새 항목은 wishlist 기본값
- **리스트 카드 정보 줄 통일 (신규, 260707 v2)**: ActivityCard(memo 우선·location fallback)/PlaceCard(memo 고정), 아이콘 구분(StickyNote/MapPin), 고정 높이(min-h-5) → 구체 스펙 SKILL §8-A, 배경 → CHANGELOG 2026-07-07 v2
- **홈 상단바 검색 진입 (신규, 260713)**: 홈 검색 아이콘 → 오버레이 입력 → `/list` 진입(검색어 prefill·매치 탭 자동 선택) → 판정 규칙·스펙은 아래 "홈 검색 진입점" 절 + SKILL §6·§7·§11
- **연속 등록 (신규, 260721)**: 신규 등록 폼에 "저장하고 계속 등록하기" 보조 버튼 추가, 최종 등록 시 사용 여부에 따라 상세/리스트로 분기 이동 → 구체 스펙 SKILL §4-A·§5-A·§12-A, 배경 → CHANGELOG 2026-07-21
- **리스트 검색·필터 URL 동기화 + 신규 등록 returnTo 연계 (신규, 260722)**: `/list` 검색어·세부 필터가 URL에 실시간 반영되고, 리스트↔상세 왕복뿐 아니라 신규 등록(FAB·빈 목록 CTA·저장 후 이동)에도 원래 목록 조건이 `returnTo`로 연결됨 → 구체 설계 규칙은 아래 "12. 리스트/카드 규칙 > 리스트 상태 유지" 절, 배경 → CHANGELOG 2026-07-22
- **카테고리 체계 개편 (신규, 260724)**: 활동 카테고리를 레저(舊 액티비티 rename)·체험(신규)·문화·축제·자연·여행·미분류 7종으로(마이그레이션 009, 이후 261015 운동·쇼핑 추가로 9종 — 마이그레이션 019, 261201 오락 추가로 현재 10종 — 레저·운동·쇼핑·체험·오락·문화·축제·자연·여행·미분류, 마이그레이션 022), 장소 카테고리를 한식·고기(신규)·일식·중식·양식·카페·디저트·바·미분류 9종으로(마이그레이션 010) 재편. 이원화돼 있던 카테고리 아이콘 맵을 `src/lib/categoryIcons.ts` 단일 출처로 통합. 마이그레이션 직후 카테고리 API가 stale 응답을 계속 반환하는 캐시 버그를 2단계로 발견·수정(라우트 `dynamic='force-dynamic'`만으론 부족 → `src/lib/supabase/client.ts`에서 모든 Supabase 요청에 `cache:'no-store'`를 강제하는 fetch 오버라이드로 근본 해결). 둘 다 원격 적용·재분류 건수 검증 완료 → 배경·검증 → CHANGELOG 2026-07-24 v2
  - **활동 카테고리 경계 정의 (261201, PR #197)**: 분류가 애매할 때 아래 기준으로 고른다. 기존 항목 재분류는 사용자가 앱에서 직접 한다(마이그레이션은 `category_id` 를 바꾸지 않음).
    - 레저: 타거나 즐기는 시설·야외 놀이(놀이기구·수상·유람선·골프·스키)
    - 운동: 운동 자체가 목적(러닝·헬스·대회)
    - 쇼핑: 쇼핑 목적
    - 체험: 배우거나 만들거나 색다른 경험(공방·클래스·팜투어·마사지·이색 체험)
    - 오락: 가볍게 노는 실내 놀거리(방탈출·보드게임·인생네컷·노래방·오락실)
    - 문화: 보고 듣는 관람·감상
    - 축제: 기간 한정 행사
    - 자연: 경치 목적의 걷기·트래킹·등산·피크닉
    - 여행: 숙박·원거리 일정
- **최상위 타입 표시 라벨 rename (신규, 260724)**: 사용자 노출 텍스트 기준 활동→액티비티, 장소→다이닝으로 전면 변경(FAB·홈 검색·추천 위저드·리스트 탭/빈 상태·등록/수정 폼·상세 not-found·API 404 메시지 등). **DB 스키마·URL 라우트·변수/타입명·API 엔드포인트는 무변경** — `activities`/`places` 테이블과 라우트, 코드 내부 변수명은 계속 활동/장소를 쓰며, 이 문서를 포함한 기술 문서 전반의 "활동"/"장소" 표기도 내부 기술 용어로 유지한다(사용자가 실제로 보는 라벨과 문서·코드의 내부 용어가 의도적으로 분리됨). 카테고리 rename(액티비티→레저, PR #78)과의 이름 충돌을 피하려 그 이후로 순서를 맞춰 진행. 이 용어 매핑(코드 식별자 `place`/`activity` ↔ 노출 라벨 "다이닝"/"액티비티")은 SKILL.md 상단에도 짧은 pointer 주석으로 추가(260730, PR #100) → 배경 → CHANGELOG 2026-07-24 v2
- **카테고리 커플 소유 (신규, 261202, PR #199, 마이그레이션 023)**: 두 카테고리 테이블은 더 이상 전역 공유가 아니다. 커플마다 기본 세트(액티비티 10종·다이닝 11종)를 복제해 각자 소유(`couple_id` NOT NULL), 새 커플은 `couples` AFTER INSERT 트리거가 기본 세트를 만든다. '미분류'는 이름이 아니라 `system_key='uncategorized'` 로 찾는다(이름 변경·삭제 보호의 토대). 아이콘은 DB `icon_key`(lucide 이름)를 우선하고 없으면 `categoryIcons.ts` 이름 매핑으로 폴백. 항목의 `category_id` 는 같은 커플의 카테고리만 가능(API 400 + DB 트리거). 기본 세트를 바꾸려면 `seed_default_categories()` 함수와 기존 커플 행을 함께 손봐야 한다. 후속은 커플별 관리 UI → CHANGELOG 2026-12-02
- **활동 실내/실외 필수 속성(location_type) (신규, 260725)**: `activities.location_type` 네이티브 pg enum(`'indoor'|'outdoor'`), 기존 47건 title 기준 실측 재분류(22실내/25실외) 후 NOT NULL 승격(마이그레이션 011, 재분류→검증→제약 순서, 원격 적용·검증 완료). places는 대상 아님(활동 전용). 폼 필드 순서 카테고리→실내/실외→소요시간→시간대, 상세는 항상 렌더+wide 단독 줄(소요시간+시간대가 다음 줄에서 짝지어지도록), `/list` 단일 선택 토글 필터(필드는 필수·필터는 계속 선택적), 카드 메타 줄 맨 앞 배지까지 end-to-end 반영 → 구체 스펙 SKILL §10-J·§10-K, 배경 → CHANGELOG 2026-07-25
- **다이닝 카드 정보 줄 위치 폴백 (신규, 260725)**: `PlaceCard` 정보 줄이 메모만 표시하던 것을 `ActivityCard`와 동일한 규칙(메모 있으면 메모, 없으면 `location`, 아이콘도 StickyNote/MapPin 동일 전환)으로 대칭화 → 아래 "11. area/location 필드 구분"·"12. 카드 정보 줄 표시 규칙" 절 갱신 참조, 배경 → CHANGELOG 2026-07-25
- **활동/다이닝 폼-API 입력 검증 공유 (신규, 260729)**: activities/places의 create/patch API 검증(title·category_id·location·memo·reference_url 등)이 `src/lib/schemas/apiFields.ts` 공유 Zod 스키마를 쓴다. GET 목록 API도 쿼리 파라미터를 Zod로 검증해 잘못된 값은 400(이전엔 무검증으로 조용히 빈 결과가 나갔음). POST/PATCH의 손상된 JSON 본문도 500이 아닌 400. 폼(`ActivityForm`/`PlaceForm`)의 submit은 `fetchJson`+try/catch로 네트워크 실패·JSON 파싱 실패·비정상 응답을 안전 처리(다른 화면과 동일 관용구) → 배경 → CHANGELOG 2026-07-29 v2
- **`/list` 다녀온 곳 정렬 보정 (신규, 260729)**: `status=visited` 목록은 방문일(`visited_at`) 최신순, 방문일이 같으면 마지막 수정(`updated_at`) 최신순으로 정렬. 위시리스트(`status=wishlist`)는 기존대로 등록(`created_at`) 최신순 유지 → 구체 스펙 아래 "12. 리스트/카드 규칙" 절, 배경 → CHANGELOG 2026-07-30
- **되돌리기 확인 다이얼로그 4곳 통일 (신규, 260801, PR #108)**: "가보고 싶은 곳으로 되돌리기"가 `ActivityDetail`에만 확인 다이얼로그를 갖고 `ActivityCard`/`PlaceDetail`/`PlaceCard` ⋮ 메뉴 3곳은 즉시 실행되던 불일치를 사용자 관찰로 진단·수정. `RevertConfirmDialog` 공유 컴포넌트로 4곳 모두 다이얼로그를 거치게 통일했고, patch는 4곳 모두 `{ status: 'wishlist' }`만 전송해 별점/후기/방문일을 보존한다(다시 "다녀온 곳"으로 전환하면 `VisitedDialog`가 기존 값으로 프리필) → 구체 스펙 SKILL §4-A·§4-B·§10-H·§12-A, 배경 → CHANGELOG 2026-08-01

### 추천 F-05~F-06

- `/api/recommend/activity`
- `/api/recommend/place`
- `/recommend/activity`
- `/recommend/place`
- 추천 로그: `recommendations_log`
- 추천 알고리즘:
  - 필터 + 점수 + top-shuffle
  - `pickTopWithShuffle(scored, 5, 3)`: 점수순 정렬 → 상위 5 → Fisher-Yates 셔플 → 3개 반환
  - 결과는 동등 순위이며 1/2/3 랭킹처럼 보이면 안 됨
  - 후보 풀이 3개보다 많을 때만 “다른 추천 보기” 노출
  - API 응답에 `poolSize` 포함
- **활동 추천 위저드 실내/실외 단계 (신규, 260727)**: 위저드 스텝 1(소요시간)→2(시간대)→3(실내/실외)→4(카테고리). 저장값(NOT NULL)과 무관하게 필터는 area와 동일하게 선택적 → 구체 스펙은 아래 "13. 추천 화면 규칙" 절, 배경 → CHANGELOG 2026-07-27
- **추천위저드 뒤로가기 정합성 확보 (신규, 260728)**: 단계별 URL 히스토리 도입으로 브라우저/OS 뒤로가기 시 직전 단계·직전 결과 화면으로 정확히 복귀. `returnTo` 화이트리스트를 위저드 결과 경로까지 확장해 추천 결과→상세→복귀 시 목록이 아닌 원래 결과 화면으로 이동(라벨 "추천 결과로"). 결과 데이터는 셔플 알고리즘 특성상 재조회 대신 `resultCache`로 캐싱·복원. 위저드 1단계=목적지 이동형("홈으로")/2단계 이상=상태 리셋형("처음부터") 분기 → 구체 스펙 SKILL §13(네비게이션 버튼 라벨 규칙), 배경 → CHANGELOG 2026-07-28
- **추천위저드 History/URL 동기화 공통 훅 (신규, 260729)**: 활동/다이닝 위저드의 마운트+popstate URL↔state 동기화가 `useWizardUrlSync` 훅(`src/hooks/`)으로 통일돼 있다. push/replace History API 배선은 `src/lib/recommend/wizardUrl.ts`의 `pushWizardUrl`/`replaceWizardUrl`/`currentWizardUrl` 공유. URL 파라미터·캐시 정책·사용자 동작은 이전과 동일, 활동·다이닝 도메인 고유 로직(필드 구성·overnight 스킵 등)은 각 컴포넌트에 그대로 유지 → 배경 → CHANGELOG 2026-07-29 v2

### 품질 · 인프라

- **자동화 테스트·CI (신규, 260729)**: Vitest 단위 테스트(위저드 URL 파싱/직렬화, 결과 캐시, `returnTo` 화이트리스트, 공유 API 스키마, API 라우트 400 검증 등) + Playwright E2E 2건(활동 위저드 뒤로가기, 다이닝 위저드 결과 캐시 복원). `.github/workflows/ci.yml`이 PR/main push마다 lint→단위 테스트→build(verify job)와 별도 e2e job을 실행 → 배경 → CHANGELOG 2026-07-29
- **dark/hover/focus 상태 정합화 (신규, 260729 착수 → 260730 종결, PR #93·#101)**: shadcn Button 전 variant(default·secondary·outline·ghost·link·destructive)의 focus-visible 링이 `--s-focus-ring` 토큰(다크 대응) 기반으로 앱 전역과 통일돼 있다(이전엔 정적 `--ring`이라 다크에서 Primary처럼 보라 계열 채움색 버튼은 링이 겹쳐 안 보이는 문제가 있었음). `.detailDeleteBtn` 라이트 hover는 공용 destructive 토큰과 일치. 죽은 Tailwind `dark:` 클래스는 실사용 컴포넌트에서 제거된 데 이어, 마지막으로 남아있던 미사용 컴포넌트(`select.tsx`/`tabs.tsx`)까지 삭제해 코드베이스 전역에서 완전히 제거됐다(260730). 이어서 진행한 기술 백로그 그룹 1("다크 hover 2계열 분리 검토") 전수 재진단은 실제 통일 대상이 없었음으로 종결 — `--s-*` 토큰의 "자동전환 vs 재선언" 혼용처럼 보였던 것도, `.detailDeleteBtn` 텍스트색이 다크에서 안 바뀌는 것도 SKILL §5-A·§5-B가 이미 확정한 의도된 설계였고, 실측(대비 라이트 CR≈3.18/다크 CR≈4.37)으로 접근성 문제도 아님을 확인했다 → 구체 메커니즘 SKILL §5, 배경 → CHANGELOG 2026-07-30

### 시드 데이터

- 활동 12개
- 장소 14개
- 일회성 삽입 후 seed 스크립트 삭제됨

### 네이티브 앱 (Capacitor) — `chore/capacitor-init` 브랜치, 미머지

- Capacitor 8.x iOS + Android 네이티브 셸, App ID `com.perilab.todaydate`
- 브랜드 하트 아이콘(라벤더 `#f5f3ff` 배경)·스플래시 적용 완료
- 소스 파일: `assets/_icon-only.svg`(하트 전경), `assets/_icon-background.svg`(라벤더 배경), `assets/_splash.svg`
- 아이콘 하트 여백: 좌우 ~24%, 상단 ~26.6%, 하단 ~25.8% (PWA `icon-512.png`와 일치)
- iOS 재생성 명령: `npx capacitor-assets generate --ios --iconBackgroundColor '#f5f3ff'`(플래그 생략 시 배경 흰색 됨)
- 실기기 확인 후 main 머지 예정 → 배경 CHANGELOG 2026-08-05, 설계 교훈 §20

---

## 6. 디자인 시스템의 단일 출처

모든 화면 디자인의 단일 출처는 Claude Code 스킬이다.

- 위치: `.claude/skills/today-date-design/SKILL.md`
- 역할:
  - 색상
  - 간격
  - 아이콘
  - 블록 구조
  - 버튼/상태 위계
  - 로딩 패턴
  - 포커스 정책
  - 타이포 스케일

### 중요 원칙

- 새 화면 작업 전 반드시 스킬 문서를 읽게 한다.
- 색상이나 간격을 임의로 추가하지 않는다.
- 새 규칙은 먼저 실제 코드로 검증한 뒤 SKILL.md에 문서화한다.
- 디자인/메뉴 패턴을 바꾸는 코드 변경은 같은 브랜치에서 SKILL.md를 함께 갱신한다. **(v2 추가) 갱신을 지시했다는 사실만으로 안심하지 말고, 머지 전 `git show --stat`으로 실제 반영 여부를 재확인한다.**
- 새 브랜치가 오래된 main에서 갈라졌다면 SKILL.md가 없을 수 있으므로 main을 먼저 merge한다.
- 문서가 권위가 아니라 **실제 코드와 실측값이 권위**다. 문서와 코드가 충돌하면 코드 실측 후 문서를 갱신한다.
- `docs/design-token-audit.md`는 스냅샷이지 권위 스펙이 아니다.
- 신규 등록 폼(`/new`)은 상세 화면(DetailBlock)과 동일한 카드 표면(`.card`/`.detailCard`)을 공유한다(260721 통일). 두 화면이 동일한 필드 컴포넌트를 쓰는 이상, 표면(카드 유무)도 대칭을 유지해야 한다는 원칙.

---

## 7. 핵심 디자인 철학

### 전체 컨셉

- 미니멀 럭셔리
- 로맨틱 한 스푼
- 모바일 중심
- 귀엽지만 유치하지 않게
- 시스템 이모지 남발 금지
- lucide-react 단색 아이콘 중심

### 색상·토큰·위계 (→ SKILL.md 참조)

구체 hex·토큰값·클래스·표는 SKILL.md가 단일 출처다. 여기서는 어디를 볼지만 안내한다.

- 배경색(페이지/카드/컨트롤)·라이트 라벤더 그라데이션(`--s-page-gradient-light`, 일반 화면 전역 적용)·전역 시맨틱 토큰(`:root`) → **SKILL §1**
- 글씨색 3단 위계(`--s-ink` > `--s-sub` > `--s-faint`)·sub/faint 분리 원칙 → **SKILL §2·§2-C**
- 라이트/다크 처리(`@media` + `--s-*`, shadcn `.dark` 미사용, portal은 `:root` 상속) → **SKILL §0·§2·금지규칙 12**
- 라이트 카드 원칙(흰 면 + 연한 보더)·카드 그림자 3단 위계(추천>리스트>통계 `--s-card-shadow-xs`) → **SKILL §1·§3**
- 카드/아이콘 원칙(`rounded` 좌측정렬·카테고리 뱃지 배경 없음·이모지 금지·표시용 매핑) → **SKILL §3·§7·§8**
- 정보 성격의 배지형 요소(mealBadge·visitedTag 등)는 색상 토큰이 같아도 역할(복수 정보값 나열 vs 단일 상태 강조)에 따라 padding·font-weight가 달라지는 변형을 가질 수 있다 → **SKILL §8·§10-E**

---

## 8. 상호작용 / 포커스 / 상태 시스템

선택/활성 공통 언어(보라 테두리)·포커스 글로우 4-tier(`--s-focus-ring` 2px / `--s-focus-ring-card` 3px / `--s-active-glow` 입력 전용 / 인라인 링크는 밑줄)·적용 판정 기준·중성 보조 버튼(iconBtn·editGhostBtn 등 중성 hover)의 구체 스펙은 SKILL.md가 단일 출처.

- 포커스·활성·hover·눌림 표준 → **SKILL §5**
- 상태 표현 위계(단색=CTA 하나 / 선택=틴트) + hover 언어(콘텐츠=accent, 유틸=중성) → **SKILL §5-A**
- 공용 클래스에 새 hover 요소를 추가할 때는 `@media (hover: hover)` 방어가 함께 적용됐는지 확인한다(모바일 sticky hover 방지 표준, 260722 `.headerNavBtn` 사례로 확립) → **SKILL §5**

---

## 9. 버튼 / 컨트롤 원칙

컨트롤 높이(40/36/48px)·액션 버튼 2종 패턴(새 데이터=풀폭 Primary 48px / 그 외=콘텐츠폭)·위시·다녀온 토글·칩 선택·입력 텍스트(16px, 폼 라벨 14px)·`mapActionBtn`(28px)의 구체 스펙은 SKILL.md가 단일 출처.

- 컨트롤 높이·폼 입력/선택·날짜 → **SKILL §4·§4-A**
- 액션 버튼 2종 패턴·토글·칩 선택·상태 채움 위계 → **SKILL §4-A·§5-A**
- 유틸 아이콘 글리프 크기·`mapActionBtn` 28px → **SKILL §7**
- 헤더 내비게이션 전용 `.headerNavBtn` 티어(카드 ⋮·로그아웃용 `.iconBtn`과 분리) → **SKILL §7** (신규, 260721)

---

## 10. 인증 화면 규칙

### 패스코드

- PasscodeInput은 setup/reset/lock 모두 6자리 고정
- 6자리 입력 전 `onComplete`가 발화하지 않음
- API 검증도 `min(6).max(6)`으로 정합화됨
- reset/setup 안내 문구도 “6자리”로 통일
- 더 이상 “4~6자리”라고 쓰면 안 됨

### 로딩 / fallback

- `setup`·`reset`은 `useSearchParams()` 때문에 Suspense가 필요하다.
- `fallback={null}` 금지. fresh load에서 흰 화면이 생긴다.
- fallback은 `AuthLayout subtitle="..."` 껍데기를 사용한다.
- setup fallback subtitle: “둘만의 공간을 만들어요”
- reset fallback subtitle: “새로운 6자리 패스코드를 설정하세요”

### 높이 정책

인증 화면은 `100dvh`(일반 화면 `svh`와 분리 유지). 구체 스펙·회귀 교훈 → **SKILL §9-A**.

---

## 11. 상세 화면 규칙

대상:

- `/activities/[id]`
- `/places/[id]`

### 상세 화면 디자인 (→ SKILL.md 참조)

2블록 구조·상태 라벨/태그·상태 전환 버튼 문구·인라인 편집·카드 ⋮ 메뉴 항목·별점·날짜·시간대·식사시간 칩의 구체 스펙은 SKILL.md가 단일 출처.

- 2블록(등록 정보/방문 기록) 구조·인라인 편집·연필 버튼·필드 레이아웃 → **SKILL §10-A~§10-C**
- 상태 라벨/태그(`STATUS_LABELS`)·상태 전환 버튼 문구(정방향 "다녀왔어요" / 역방향 "가보고 싶은 곳으로") → **SKILL §10-E·§10-F**
- 카드 ⋮ 메뉴 항목(미방문/방문완료별) → **SKILL §5-A**
- 별점 sm/lg·날짜(네이티브 `<input type="date">`, 표시 `YYYY.MM.DD (요일)`) → **SKILL §10-H·§4-A**
- 시간대(`day`/`night`/`any` 표시·`src/lib/labels.ts` 아이콘 매핑) → **SKILL §8-B**
- 식사시간 칩(`.mealBadge` 정보 뱃지, `--type-caption`·`--s-card-border-strong`, `--s-track` 금지) → **SKILL §8**

### 참고 링크

- 저장값은 사용자 입력 원본 유지(마이그레이션 없음), 표시 텍스트도 입력 원본.
- 여는 href만 `src/lib/url.ts`의 `resolveHref(url)`로 스킴 보정: 스킴 없으면 https:// 부착, http(s)/ftp/mailto/tel은 유지, host:8080 포트 오인 방지.
- 스킴 없는 URL(`naver.com`) 입력 허용. 이를 위해 폼 refine·API 4개 라우트의 `z.string().url()` 검증을 완화하고 `isValidReferenceUrl(url)`(폼·API 공용)로 대체.
- 표시: "참고 링크 열기" 고정 텍스트가 아니라 실제 URL + 한 줄 말줄임(`min-w-0 truncate`). 아이콘 external-link(새 탭 열림 의미).
- 링크 열기 동작 `target="_blank" rel="noopener noreferrer"` 유지.

### area / location 필드 구분

- `area` = 추천 범위용 지역 태그(성수/홍대). places만 보유. 화면 라벨 "지역". 추천 필터에 사용.
- `location` = 지도 검색용 실제 위치(상호명·관광지명·주소 모두 허용). activities·places 둘 다. 화면 라벨 "위치". optional. 추천엔 미사용(표시·지도 열기 전용, **v2 추가**: activity 리스트 카드 정보 줄 fallback에도 사용 시작, **260725 추가**: place 리스트 카드 정보 줄도 동일 fallback으로 대칭화 — 아래 §12 참조).
- 두 필드는 성격이 다르므로 절대 합치지 않는다. **재정의 배경**: 추천용 지역 태그와 지도 검색용 실제 위치는 성격이 완전히 다른 두 정보인데 하나의 `location` 필드에 섞여 있었다. 지도 연동을 추가하며 분리 필요성이 표면화 → 260702에 기존 `location`을 `area`(넓은 분류=어느 동네)로 rename하고, `location`(콕 집은 목적지=지도로 열 실제 위치)을 새 의미로 재도입. 마이그레이션 004(rename)·005(신규 컬럼).

### 복사하기 흐름

- 복사하기는 즉시 DB에 새 레코드를 만들지 않고, 신규 등록 화면에 원본 등록 정보를 prefill한다.
- 사용자는 신규 등록 화면에서 값을 확인·수정한 뒤 저장한다. 저장 후 이동 경로는 일반 신규 등록과 동일한 규칙(연속 등록 사용 여부에 따른 상세/리스트 분기, 아래 "연속 등록" 절 참조)을 따른다.
- 신규 등록 화면 상단 복귀 버튼은 "실제로 온 화면"을 가리켜야 하므로 복사하기도 `returnTo`를 넘긴다(261013, PR #132): 리스트 카드 ⋮ → 그 카드의 리스트 URL, 상세 복사 버튼 → 그 상세 URL(상세가 받은 `returnTo`는 상세 URL 안에 중첩). 이 배선이 없던 시절의 "복사하기는 `returnTo` 배선에서 제외"는 범위 제외 메모였지 설계 결정이 아니었다.
- prefill 임시 저장은 `sessionStorage` one-shot 방식이며, URL에는 긴 메모·링크·위치 값을 직렬화하지 않는다.
- 복사 대상은 등록 정보성 필드만이다. 방문일·별점·감상·상태·id·생성/수정일 같은 방문 기록성/시스템 필드는 복사하지 않는다.
- 원본이 visited여도 새 항목은 기존 신규 등록과 동일하게 wishlist 기본값으로 생성한다.
- 복사본 제목은 `{원본 제목} 복사본` 형식을 유지하되, 생성 검증 상한을 넘지 않게 원본 제목 부분만 줄인다.
- 상세 화면 상단 ⋮와 리스트 카드 ⋮는 같은 duplicate prefill 헬퍼를 사용해 필드 매핑·제목 처리·경로를 단일 출처로 유지한다.
- 복사하기의 `returnTo` 배선은 260722 작업 범위에서 제외됐다가 261013(PR #132)에 추가됐다 — 아래 "복사하기 흐름"·§12 참조.

### 연속 등록 — activity/place 신규 등록 공통 (신규, 260721)

- 신규 등록 폼에 "저장하고 계속 등록하기" 보조 버튼 존재. 기존 단건 생성 로직을 그대로 재사용하며, 별도 배치(batch) API나 클라이언트 큐잉은 두지 않는다 — 클릭 시 즉시 DB에 저장되고 폼만 초기화된다(데이터 유실 위험 없음).
- 최종 "등록하기"의 이동 목적지는 세션 내 연속 등록 사용 여부로 분기한다. 연속 등록을 사용하지 않았으면 상세로 이동하되 유효한 `returnTo`를 상세 URL에 전달하고, 한 번 이상 사용했으면 유효한 `returnTo` 목록으로 바로 이동한다. `returnTo`가 없는 연속 등록 경로만 해당 목록 탭으로 폴백한다(§12 참조).
- 구체 스펙(버튼 배치·리셋 규칙·토스트 조건) → **SKILL §4-A·§5-A·§12-A**

### 지도 앱 연동 · 필드 순서 (→ SKILL.md 참조)

- 지도 앱 연동(`lib/map.ts` `MAP_APPS`·`requiresApp`·`useMapAppPreference` 훅·`MapLink` 컴포넌트·위치 미입력 빈 상태·앱 설치 안내 문구) → **SKILL §10-I**
- 장소·활동 폼/상세 필드 순서(장소: 식사시간→지역→위치 / 활동: 시간대→위치) → **SKILL §10-J**

### 캘린더 추가 · 설정 화면 (신규, 261103, PR #159)

- 캘린더 추가(`lib/calendar/` `event.ts`·`ics.ts`·`apps.ts`·`download.ts`·`time.ts`, 훅 `useCalendarAdd`·`useCalendarTitlePrefix`·`useStoredString`, `CalendarAddButton`·`CalendarTitlePrefixDialog`) — **다녀온 곳**(`visited_at`~`visited_end_at`)과 **시간 없는 방문예정**(`planned_at`)은 종일 일정으로. 방문예정에 시작 시간(`planned_time`, 021)이 있으면 시간 지정 일정(Asia/Seoul→UTC `Z`, 시작+60분(PR #207), 아래 "방문 예정 시간")으로. iOS 계열은 클라이언트 `Blob` `.ics`, 그 외는 구글 캘린더 URL. **서버 라우트·서명 토큰 없음**(PR #159 시점 DB 변경 없음, 이후 021 `planned_time` 한 컬럼만 추가), 앱 선택 UI 없음 → **SKILL §10-L**
- **방문 예정 시간(신규, 261103, PR #161, 021)** — `activities`·`places.planned_time time null`(+CHECK `planned_time is null or planned_at is not null`). API 는 `'HH:mm'` 또는 null(`'HH:mm:ss'` 는 `'HH:mm'` 으로 정규화, `apiPlannedTimeSchema`), 날짜와의 짝 규칙은 `applyPlannedTimeRule`(같은 요청 안에서만 판정). 입력은 `PlannedTimeField`(날짜가 있으면 방문 예정일 필드 아래 "시간 (선택)" 칸이 바로 보임, 비우면 종일, 저장값 규칙 `plannedTimePayload`), 표시는 `formatKoreanTime`/`formatDotDateTime`(`lib/date.ts`) 단일 출처, `/list` 위시리스트 정렬은 같은 날 종일 먼저 → 시간 오름차순(3그룹 규칙은 아래 "목록 정렬 규칙") → **SKILL §10-L**
- 설정 화면(`/settings`) — 홈 삼선 메뉴 이동형 항목 "설정". 설정은 카드 한 장씩 쌓는다. 지금은 이 기기 `localStorage` 값(캘린더 제목 문구)뿐이라 서버 조회 없이 세션만 확인 → **SKILL §10-L**

### 방문 기간(시작~종료) — activity 전용 (신규, 260710)

- places는 식음료 단일 방문 컨셉이라 기간 기능 대상에서 제외 — 두 폼 "거울 구조 대칭" 원칙에 대한 의도된 예외.
- 추천·통계 로직은 `visited_at` 계열 필드를 쓰지 않으므로 이번 기능과 무관(진단으로 확인됨).
- 데이터 모델·입력 UI(스위치 컴포넌트)·표시 포맷 구체 스펙 → **SKILL §4-B**
- 카드 레이어 날짜 포맷(요일 생략·연도 2자리 통일) 구체 스펙 → **SKILL §8-A**

---

## 12. 리스트 / 카드 규칙

카드 내부 수직 간격, 시간대 표시, 카드 ⋮ 메뉴 항목 순서, 리스트 로딩(CardGridSkeleton)의 구체 스펙은 SKILL.md가 단일 출처.

- 카드 내부 수직 간격 → **SKILL §8-A**
- 시간대(`time_of_day`) 표시 규칙 → **SKILL §8-B**
- 카드 ⋮ 메뉴 항목 순서와 복사하기 위치 → **SKILL §5-A**
- `/list` 로딩 패턴(CardGridSkeleton) → **SKILL §12**

### 카드 정보 줄 표시 규칙 (→ SKILL.md 참조, 신규 260707 v2 / 260725 대칭화)

ActivityCard·PlaceCard 모두 동일한 정보 줄 우선순위(memo→location fallback)·아이콘 매핑(location=MapPin/memo=StickyNote)·고정 높이(min-h-5) 원칙을 쓴다. 최초엔 PlaceCard가 memo 고정 표시였으나(260707 v2), 260725에 ActivityCard와 동일한 fallback으로 대칭화(PR #82) — 메모 없는 다이닝 카드가 정보 줄이 항상 비어있던 문제를 해소. 구체 스펙은 SKILL.md가 단일 출처.
→ **SKILL §8-A**

**빈 값 처리(PR #148, 261019)**: 위시리스트(`!isVisited`)는 메모·위치가 모두 없으면 정보 줄 슬롯에 "위치 또는 메모가 없습니다"(`styles.emptyHint`). 다녀온 카드는 별점·날짜 줄 아래 후기 한 줄(`min-h-4` 슬롯 상시 유지, 없으면 "후기가 없습니다")로 줄 간 카드 높이를 고정한다(후기 없을 때 렌더 생략하던 첫 안은 3열에서 높이가 들쭉날쭉해 폐기). 다이닝 `area` 아이콘은 `Compass`, `location`은 `MapPin`. 다크에서 안내 문구는 `emptyHint`(faint+카드 혼합)로 sub와 구분, 푸터 `.divider`는 `--s-card-border-strong`.

**⋮ 메뉴 자리 비우기(PR #149, 261019)**: 카드 Link는 `p-3.5`이고 ⋮와 겹치는 카테고리·제목 줄에만 `pr-8`. 메타·정보 줄·별점/후기 푸터는 전체 폭(Link 전체 `pr-11`은 구분선·말줄임을 잘라 폐기).

### 목록 정렬 규칙 (신규, 260729, PR #99)

- 위시리스트(`status=wishlist`, PR #171로 변경): 3그룹 — ① 오늘(KST) 이후 예정: 예정일 가까운 순 → 종일 먼저 → 시작 시간 빠른 순 ② 지난 예정: 예정일 최근 순 ③ 예정 없음: 등록(`created_at`) 최신순. 마지막 동률은 등록 최신순. "방문예정만"(`planned_only`)도 같은 규칙에서 ③만 뺀다. 그룹 경계가 "오늘"에 따라 달라 `.order()` 로는 표현할 수 없어, DB 는 등록 최신순으로 받고 API 가 응답 직전에 `sortWishlistRows(rows, todayKstIso())` 로 재정렬한다(목록에 페이지 나눔이 없어서 가능 — 나중에 페이지 나눔을 넣으면 이 규칙을 DB 로 옮겨야 한다).
- 다녀온 곳(`status=visited`): 방문일(`visited_at`) 최신순 우선, 방문일이 같으면 마지막 수정(`updated_at`) 최신순. 방문일이 없는 레코드는 뒤로(`nullsFirst: false`).
- 두 정렬 모두 `/api/activities`, `/api/places` GET에서 `status` 파라미터로 분기해 서버가 결정한다(클라이언트 재정렬 없음).
- **규칙의 단일 출처(PR #146)**: `src/lib/data/listOrder.ts` `orderByListRule(query, status)`. 두 API 라우트와 홈 대시보드(`getDashboardStats`)의 "다녀온 곳" 미리보기 제목 쿼리가 같은 함수를 쓴다 — 홈 타일의 최근 항목이 `/list` 의 1번 카드와 항상 일치한다. 홈 위시리스트 미리보기는 등록(`created_at`) 최신순 그대로.

### 홈 검색 진입점 (신규)

홈 상단바 검색 아이콘 → 오버레이 입력 → `/list`로 이동하며 매치 탭 자동 선택. 판정 규칙·오버레이 UI 스펙 → **SKILL §6·§7·§11**. 크로스세션 "마지막 탭" 저장소는 현재 존재하지 않아(지도앱 선호값만 localStorage 지속), 애매한 경우(둘 다 매치/둘 다 없음)는 activity 기본값으로 fallback한다.

### 리스트 상태 유지 (URL 동기화·returnTo, 신규 260722)

- 검색어(`q`)는 activity/place 두 탭이 공유하는 상태로 유지한다(홈 검색 매치 로직과 일관된 설계 의도).
- 세부 필터(활동: 카테고리·소요시간·시간대 / 장소: 카테고리·식사시간)는 탭별로 분리되며, URL에는 **현재 보고 있는 탭의 필터만** 반영한다. 탭 전환 시 URL의 필터는 새 탭 기준으로 교체되고, 반대쪽 탭 필터는 메모리 상태로만 유지된다(URL에는 안 실림). 이유: 소요시간·식사시간처럼 탭 전용 개념은 공유할 이유가 없고, `category_id`처럼 이름이 같아도 의미가 다른 값이라 URL에 동시 저장 시 이름 충돌·스키마 복잡도만 늘어남.
- tab/status/q/필터 변경은 기존 `window.history.replaceState()` 패턴으로 URL에 반영(히스토리 미적재).
- 리스트↔상세 왕복, 신규 등록↔목록 왕복 모두 `returnTo` 메커니즘(`listReturn.ts`)을 공유해 재사용한다. `returnTo`는 항상 최초 진입 시점이 아니라 **현재 화면의 라이브 상태**를 기준으로 생성된다.
- 새 항목은 항상 wishlist 기본값으로 생성되므로, 원래 목록이 visited 필터였다면 복귀 시 방금 만든 항목이 안 보일 수 있다(기존에 이미 확립된 "신규는 wishlist 기본값" 설계의 자연스러운 결과, 별도 처리하지 않음).
- **`returnTo` 허용 목적지는 `getSafeListReturnTo` 한 곳에서만 늘린다**(PR #132 기준): 홈(`/`), 목록(`/list`), 추천위저드 결과(`/recommend/activity`·`/recommend/place`), 상세(`/activities/[id]`·`/places/[id]`). 상세는 그 상세의 `returnTo`를 재귀 검증해 안전한 값만 남기고 `edit` 등 다른 파라미터는 버린다. 동적 세그먼트 패턴은 같은 레벨 정적 라우트(`/activities/new`·`/places/new`)와 겹치지 않게 제외한다.
- **`returnTo` 출처별 값**: 리스트 카드·리스트 FAB·빈 목록 CTA·카드 ⋮ 복사하기 = 현재 리스트 URL / 홈 FAB = `/` / 추천 결과 카드·추천 0건 "추가하기" = `currentWizardUrl()` / 상세 복사하기 버튼 = 그 상세 URL. 저장 후 새 상세는 신규 화면이 받은 `returnTo`를 그대로 이어받는다(복사 출발이 상세면 새 상세의 상단 버튼도 "상세로" → 원본 상세).
- 라벨 판별은 `getReturnLabel`(`listReturn.ts`) 단일 출처 — 상세와 신규 등록이 공유한다. 구체 규칙 → SKILL §13

---

## 13. 추천 화면 규칙

### 추천 알고리즘

- 활동 추천과 장소 추천은 분리된 API를 사용한다.
- 방식: 필터 + 점수 + top-shuffle
- 결과는 랭킹이 아니라 동등 추천 묶음이다.
- “다른 추천 보기”는 후보 풀이 반환 개수보다 많을 때만 노출한다.

### 활동 추천

- 소요시간
- 시간대
- 실내/실외(`location_type`, 신규 260727)
- 카테고리
- 시간대 매칭:
  - 주간(day)=day+any
  - 야간(night)=night+any
  - 아무때나(any)=전부
- duration:
  - 기본 strict 필터
  - “더 짧은 일정 포함” 옵션
  - “1박 이상” 선택 시 time_of_day 단계 skip
- 실내/실외 매칭(신규 260727): 저장값은 필수(NOT NULL)지만 필터는 area와 동일한 관례 — 값이 있을 때만 정확히 일치하는 항목으로 좁히고, 미선택이면 필터 자체를 걸지 않는다(`recommendActivities`의 truthy 체크). 저장이 필수라는 사실과 추천 단계의 필터 선택 여부는 무관한 별개 관심사.

### 장소 추천
- 지역(area)
- 식사 타이밍
- 카테고리
- area는 자유 입력 텍스트 + 부분포함 필터 (추천 범위용 지역 태그)
- 미입력 시 area 필터는 꺼짐
- 참고: location(지도 검색용 실제 위치)은 추천에 사용하지 않는다(표시·지도 열기 전용)

### 입력 단계

- 단일 선택 단계(소요시간·시간대): 선택 즉시 자동 진행
- 단일 선택이나 결과에 선택적으로 반영되는 단계(실내/실외, 신규 260727): 소요시간·시간대와 동일하게 칩 선택 시 자동 진행하되, 저장값이 필수라 "미선택" 상태를 표현할 칩이 없으므로 별도의 명시적 스킵 버튼("다음", 장소 위저드 지역 스킵 버튼과 동일 스타일)을 병행 제공. 스킵을 누르면 해당 축 필터 없이 다음 단계로 진행.
- 카테고리 다중 선택 단계: “추천 받기” 버튼 유지
- 활동 위저드 스텝 순서(신규 260727): 1(소요시간)→2(시간대)→3(실내/실외)→4(카테고리). 카테고리("무엇을 하는가")와 실내/실외("조건")는 서로 다른 축이라 한 화면에 섞지 않는다는 원칙(카테고리 체계 개편 때 확립)에 따라 독립 단계로 분리했다. "1박 이상"(overnight) 선택 시 시간대 단계를 건너뛰는 기존 로직은 유지되며, 건너뛴 뒤 도착지가 실내/실외 단계로 조정된다.

### 결과 화면 색 위계 (→ SKILL.md 참조)

단색 채움=지금 누를 CTA 하나 / 선택됨=틴트+accent 보더 / 0개 상태 추가 버튼=단독 진입이라 그라데이션 허용. 구체 스펙 → **SKILL §5-A**.

### 결과 하단 버튼

결과가 1개 이상일 때:

1. 더 짧은 일정 토글
2. 다른 추천 보기
3. 처음부터

0개 상태:

- 박스 아래 “다른 추천 보기” 없음
- “처음부터”만 유지

### 결과 화면 뒤로가기·복귀 (신규, 260728)

- 위저드 단계·결과 전환은 URL 히스토리 기반(`pushState`/`replaceState`)이며, 브라우저 뒤로가기 시 직전 단계로 정확히 복귀한다. 구체 구현 → CHANGELOG 2026-07-28(PR #88)
- 결과 화면 재진입(뒤로가기로 인한 재마운트) 시에는 추천 API를 재조회하지 않고 `resultCache`(트랙당 슬롯, `conditionsKey` 기반)로 원래 보던 결과를 그대로 복원한다. "다른 추천 보기"처럼 사용자가 능동적으로 새 결과를 요청하는 경로는 기존대로 재조회한다. → CHANGELOG 2026-07-28(PR #89)
- 상세 화면 진입 시 `returnTo`로 위저드 결과 경로를 전달하며, 상세 화면 복귀 버튼 라벨은 "추천 결과로"로 분기 표시된다. 결과 0건 빈 상태의 "추가하기"도 현재 결과 URL을 `returnTo`로 넘겨 신규 등록 화면 상단 버튼이 "추천 결과로"가 된다(PR #132). 구체 규칙 → SKILL §13(네비게이션 버튼 라벨 규칙)

---

## 14. 다이얼로그 규칙

닫기 수단(입력 폼=X만 / 결정=취소만)·제목 위계(전용 20px)·다크 대응(portal 오버레이·팝업 분리)의 구체 스펙은 SKILL.md가 단일 출처.

- 닫기 수단 → **SKILL §11**
- 제목 스케일 → **SKILL §11-A**
- 다크 식별성(오버레이·팝업) → **SKILL §11-B**

---

## 15. 로딩 전략

화면 전환 로딩 패턴(스켈레톤/서버 prefetch/프로그래매틱 전환)·액션 피드백 위계(화면전환=topLoader / 제자리=버튼상태 — 로딩 중인 **모든** 버튼은 텍스트 앞 `Loader2` 스피너 병기, 되돌릴 수 없음·소요시간과 무관)의 구체 스펙은 SKILL.md가 단일 출처. ※ 옛 "제자리 액션은 텍스트만/아이콘 숨김" 예외는 260713 v2에 폐지됨.

- 로딩 패턴 선택 기준·프로그레스 바·서버 prefetch·프로그래매틱 전환(rAF 트릭·navigating 상태) → **SKILL §12**
- 홈·`/list` 는 `PullToRefresh`(화면 전체가 내려갔다 올라오는 당겨서 새로고침, PR #156)로 수동 재조회할 수 있다. 홈은 통계, 목록은 현재 탭 쿼리만 재조회한다.
- 상단 로딩바 색·두께 오버라이드는 `globals.css` 의 `@media (display-mode: standalone)`(두께 3px) / `(display-mode: standalone) and (prefers-color-scheme: dark)`(색 `#c084fc`)로만 한정한다 — 브라우저 탭은 영향 없음(PR #155). `top` 오프셋은 별개 규칙.
- 프로그래매틱 `router.push`(카드 ⋮ 메뉴 이동·홈 FAB 메뉴 포함)는 전부 `topLoader.start()` → `requestAnimationFrame` → push 순서(PR #154). `<Link>` 는 nextjs-toploader 가 자동 처리하지만 캐시 warm 이면 막대가 안 보일 수 있음 — 개선은 별도 작업
- 액션 피드백 위계·사례(되돌리기/삭제/메일 발송)·카드 삭제 dead state → **SKILL §12-A**
- 서버 prefetch 공용 함수(코드 위치): `src/lib/data/activities.ts`·`places.ts`·`dashboard.ts`

---

## 16. 홈 통계 카드 규칙

홈 통계 카드 4개는 다음 필터 진입점이다.

- 활동 / 가보고 싶은 곳
- 활동 / 다녀온 곳
- 장소 / 가보고 싶은 곳
- 장소 / 다녀온 곳

각 카드 클릭 시 `/list?tab=activity|place&status=wishlist|visited`로 연결된다.

### 채택한 레이아웃 (PR #146 개편 → PR #147에서 세로 2단으로 재개편)

- **섹션당 가로 2열 타일**(액티비티·다이닝 개별 카드). 종전 풀폭 행 리스트(한 카드에 행 2개)에서 변경. 타일 안은 **세로 2단**(PR #147): 1단 = 작은 칩+제목, 2단 = 텍스트(전체 폭). `>` 화살표는 항상 표시, 타일 전체 세로 중앙(모바일·PC 공통).
- 타일 제목은 **"액티비티"/"다이닝"만**(상태 동사 제거 — 상태는 섹션 제목 "가보고 싶은 곳"/"다녀온 곳"이 전담). 섹션 제목은 14px/600/`--s-ink`로 강조.
- 둘째 줄은 폭에 따라 다름(breakpoint = lg 1024px):
  - 모바일·PC 공통: 제목 옆 전체 개수 + 대표 항목 이름 최대 2개(한 줄에 하나, 말줄임). 모바일은 날짜 없이 이름만, 대표 항목 영역을 항상 2줄 높이로 고정(`>` 가 카드 세로 중앙에서 제목 줄과 겹치지 않게). lg 이상은 항목명 옆에 날짜 표시. "외 N개" 줄은 제거됨(2026-11-24).
- 빈 상태는 폭과 무관하게 자연어 문구: "아직 담은 곳이 없어요"/"아직 다녀온 곳이 없어요"("0개"로 쓰지 않음). 모바일은 최대 2줄로 접고 "아직 담은 / 곳이 없어요"로 줄바꿈 위치를 두 섹션에서 통일.
- 다녀온 곳이고 count > 0일 때만 초록 체크 배지
- 타입 상징 아이콘: 액티비티 `Sparkles` / 다이닝 `UtensilsCrossed`(종전 `MapPin` 교체, `MapPin`은 위치·지역 필드 전용). 칩 다크 면은 카드 대비 1.33:1 이상 → SKILL §3-C·§7
- 간격(PR #147): 배너↔첫 섹션 제목 모바일 30px / lg 40px, 섹션 사이 15/28px, 섹션 제목 아래 8/10px, 홈 하단 `pb-20`(솔로 모바일에서 마지막 타일이 FAB 와 겹치지 않게) → SKILL §3-A

### 홈 추천 CTA 배너 (PR #147)

- "오늘 뭐할까?"/"오늘 뭐먹을까?"는 정사각 카드가 아니라 **이미지 배너**(모바일 1열 / lg 2열, 영문 라벨 ACTIVITY·DINING, 오른쪽 아래 흰 원형 `ArrowRight`). 배경은 `public/images/cta-banner-*`(WebP+PNG) + 왼쪽 스크림 — 스크림은 **검정 금지(채도 저하)**, 배경 색상각의 어두운 색을 쓴다. 라이트는 스크림 낮춤 + 흰 베일 + 색 후광으로 밝게, 다크는 스크림 0.40/0.43으로 복원. 배너 WebP 는 홈(`(home)/page.tsx`)에서 `<link rel="preload">` 로 미리 받는다 — 파일명·형식을 바꾸면 `image-set` 과 함께 고칠 것(PR #151).
- 홈 타이틀 아래 서브타이틀은 "우리 둘의 데이트를 채워가는 공간"(PR #145 가 지운 문구와 목적이 달라 재도입, `/list` 는 없음).
- 알려진 한계: 설명 글자(13px) 대비 AA 미달, 그래픽-글자 겹침 허용. 상세 규칙·수치 → **SKILL §3-D**·§6

### 토큰·크기·레이아웃 확정값 (→ SKILL.md 참조)

통계 카드 토큰 정리(전용 토큰 제거→전역 시맨틱 수렴)·제목 크기(모바일 15/PC 16, `.cardTitleSm`)·배경 그라데이션·홈 레이아웃 확정값(모바일 `max-w-xl`/PC `max-w-3xl`·패딩·정렬, 폭 확장 역효과로 768px 유지)의 구체 스펙은 SKILL.md가 단일 출처.

- 토큰 정리·배경 → **SKILL §1·§3**
- 통계 타일 제목 크기·섹션 제목 타이포 → **SKILL §2-A·§2-B**
- 홈 레이아웃 확정값·폭 정책(변경 금지) → **SKILL §3-A**
- 홈 바로가기 타일(2열 그리드·세로 2단·반응형 둘째 줄·빈 상태·다크 칩 면) → **SKILL §3-C**
- 홈 추천 CTA 이미지 배너(스크림·베일·후광·폭별 배경 값) → **SKILL §3-D**
- 타입(액티비티/다이닝) 상징 아이콘 매핑·혼동 금지 → **SKILL §7**

---

## 17. 타이포그래피 표준

타이포 7토큰 표준화 완료 → 상세는 SKILL §2-B 참조.

### 7토큰 타이포 스케일·라벨 위계 (→ SKILL.md 참조)

7개 역할 타이포 토큰 표(`--type-*`)·유틸 클래스·사용 규칙·라벨 위계(sectionLabel 600 / fieldLabel 500)·상세 값 위계·의도된 예외·토큰만 빌려 쓰는 패턴의 구체 스펙은 SKILL.md가 단일 출처.

- 7토큰 표·유틸 클래스·사용 규칙·의도된 예외 → **SKILL §2-B**
- 라벨 위계(sectionLabel/fieldLabel)·상세 화면 값 위계 → **SKILL §2-C**
- `--type-caption` 토큰만 빌려 쓰기(`.mealBadge`) → **SKILL §8**

### 작업 교훈

타이포 표준화 작업에서 도출된 교훈(토큰 의도 역해석 금지, :root 승격 픽셀 검증, 공용 클래스 용처 감사, 토큰 통합/분리 판단, 진단 수치 재검증, 사용자 관찰 vs 추정 구분)은 앱 전역 원칙으로 일반화되어 §20 알려진 교훈에 통합됨. → §20 참조.

---

## 18. 페이지 높이 정책

일반 화면 `min-height:100svh`(주소창 출렁임 방지) / 인증 화면 `100dvh`(`auth.module.css` 별도 스코프). 전역 높이 단위를 바꿀 때 인증까지 휩쓸지 말 것, 높이는 요소 깎기가 아니라 정렬(`margin:auto`)로 해결. 구체 스펙·회귀 교훈 → **SKILL §9-A**.
**웹 영역 밖은 CSS 로 못 칠한다(261020 실기기 확인)**: iOS 사파리에서 주소창이 떠 있으면 상태바 뒤(위)·하단 바 뒤(아래)는 웹 영역(`svh`/`dvh`) 밖이라 `body` 배경색으로 칠해지고, 위·아래를 따로 칠할 방법이 없다. 하단 띠를 없애려고 `html`·`.page::before`·`body`·`box-shadow` 를 건드리지 말 것(시도·실패 목록은 CHANGELOG 2026-10-20, PR #150). 여백은 `svh` 숫자에 맞추지 말고 남는 높이(flex 스페이서)로 정한다.

---

## 19. Phase 2 / 장기 백로그

> 여기는 "언젠가 할 수 있는 방향"만 담는다. 현재 우선순위·다음 작업·진행 중 백로그는 CURRENT_STATE.md, 완료 이력은 CHANGELOG.md를 본다. 날짜·PR·완료표시는 이 섹션에 남기지 않는다.

### Phase 2 기능 후보

- F-07 사진 업로드 (skip 또는 낮은 우선순위)
- F-08 CSV
- F-09 통계 대시보드
- F-10 카테고리 관리
- F-11 설정 페이지 (이메일/패스코드/커플 정보 변경)
- ~~F-12 PWA 설치~~ → **Capacitor 네이티브 앱으로 대체 진행 중** (`chore/capacitor-init`)
- F-13 Gemini AI 추천
- F-14 데이트 코스 번들
- 다크모드 토글
- 다중 삭제/완료

### 타임리스 기술 백로그 (방향만, 착수 전 실측 필요)

성격별로 그룹핑해 관리한다. 그룹 내 항목은 진단을 함께 진행할 수 있으나, 실제 수정 필요 여부는 항목별로 별도 판단한다.

**그룹 3 — 레이아웃 구조** (우선순위 낮음)
- ~~위저드 h1 수렴 검토~~ → **종결(260730)**: 실측 결과 애초에 단계별 h1이 존재하지 않음(질문 구간 전체가 h1 하나 공유, 활동·다이닝 위저드 모두 동일 클래스) — stale 항목으로 판정, 수정 대상 없음
- ~~카드 그리드 구현 방식 통합 검토~~ → **종결(260730, PR #103)**: Playwright 렌더 측정 결과 PC(≥1024px)는 265px로 완전 동일, 640~900px 2열 구간은 최대 140px 차이(`/list`는 트랙을 채우고 추천 결과는 `sm:max-w-[280px]`로 고정). 사용자 확인 결과 버그가 아니라 "전체 목록(`/list`) vs 소수 큐레이션 갤러리(추천 결과)"라는 의도된 디자인 차이로 확정 — 통합하지 않음, SKILL §3-B에 의도된 예외로 문서화
- spacing 토큰 표준화 — 정보 뱃지(`.mealBadge`/`.visitedTag`) padding은 SKILL §8의 수렴 트리거("정보 뱃지 케이스 2~3개 누적")가 충족돼 `--s-badge-padding-*-info`/`-status` 토큰으로 승격 완료(260730, PR #103). `--s-space-*` 범용 체계는 여전히 부재 — 새 "정보 뱃지" 유사 케이스가 또 누적되면 그때 재검토
- `/list` 서버 prefetch (현재 스켈레톤 유지) — 260730 재확인: SKILL §12·PROJECT_CONTEXT §18/§20이 `/list`=스켈레톤(카드 모양 고정, 개수만 가변)을 이미 확정 규칙으로 명시해 prefetch 전환은 이 규칙과 정면 충돌. 실사용 체감 지연 관찰 등 규칙을 뒤집을 근거 없이는 보류

**그룹 5 — 액션 버튼 체계** (신규, 260731, 261013 갱신)
- 아이콘 버튼 크기 통일 — 텍스트/풀폭 액션 버튼은 Tier A(40px)/Tier B(36px)로 정리됐고(PR #106) 아이콘 버튼은 별도 계열. 261013 기준 현황: 28px(`mapActionBtn`)은 정렬 완료(PR #133), **4계열(`headerNavBtn`·`mapActionBtn`·`iconBtn`·`dialogCloseBtn`)의 기본 색·stroke는 통일 완료(PR #135, SKILL §7 공통 블록)**, `editGhostBtn`은 PR #138로 삭제, `MapLink` 쌍 gap 0 적용(PR #138) 후 시각 피드백으로 28/16 인접 쌍(연필·복사하기, 지도·▾)을 gap 2px로 통일(261013), 카드 ⋮ 글리프는 20px 유지(22px는 카드 안에서 과해 예외로 확정), `.iconBtn:hover` sticky hover 가드는 PR #137로 반영. **박스 크기는 글리프 대비 여백 비율로 재정의(261013): 헤더 `headerNavBtn` 40/22(0.41), 카드 ⋮ `iconBtn` 36/20(0.40), `mapActionBtn` 28/16(0.375) 유지 — 44px 권장은 의무가 아니라(WCAG 2.2 AA 하한 24px) 근거로 삼지 않음.** 남은 후속: ④ 다이얼로그 X 포커스 글로우 링(다른 아이콘 버튼은 중성 면 — 별도 이슈, 보류) ⑤ 폼 요소 안 아이콘(필터 셰브런·입력창 돋보기·달력 트리거)은 통일 대상이 아니라 옅게 남음 — 손댈지 미판단
- 아이콘 버튼 박스(`mapActionBtn` 28px, `iconBtn` 36px, `headerNavBtn` 40px)는 탭 영역이 44px 권장보다 작다. 의도된 트레이드오프라 보완 없이 유지하고, 사용자가 "누르기 불편하다"는 신호를 줄 때 전체 사용처를 일괄 재검토한다(§20)
- 위저드 "처음부터"/"홈으로" 리셋 액션의 구현 방식 불일치(결과 화면 ghost 버튼 40px vs 상단 텍스트 링크, 고정 height 없음) — 260731 전수조사에서 발견, 이번 범위 밖으로 분리. 통일 여부 미판단

**그룹 7 — 복귀 버튼·홈 진입 (신규, 261013, PR #132 파생)**
- **홈 버튼 통일 — 완료(261013, PR #134·#136)** — 홈(`/`)·`/list`를 뺀 모든 화면 우측 상단에 `.headerNavBtn` 홈 아이콘(`TopBar`). 처음엔 목적지가 `/`인 좌측 "홈으로" 링크를 지웠으나(#134) 좌/우 위치 일관성을 우선해 복원했다(#136, §20). `/list`의 로고+홈 아이콘 중복은 의도된 예외. 위저드 2단계 이후·결과 화면에도 홈으로 가는 길이 생겼다.
- **복귀 흐름 E2E 부재** — 복사하기·추천 0건 "추가하기"·홈 FAB → 신규 저장 → 새 상세의 상단 버튼은 단위 테스트(`listReturn.test.ts`)와 코드 추적으로만 검증됐고 E2E가 없다. 상세는 서버 컴포넌트가 DB를 직접 조회해 자동화가 어렵다는 기존 제약(CURRENT_STATE)과 같은 이유
- **추천 결과에서 온 상세 삭제 후 이동** — `router.push(listHref)`로 위저드 결과 URL로 가는데, 결과 캐시에 삭제된 항목이 남는지는 확인하지 않았다
- 상세 "추천 결과로"는 Link라 결과 화면을 새로 push한다(브라우저 뒤로가기와 히스토리 동작이 다름). 문제인지는 미판단
- 복사하기를 연속으로 쓰면 `returnTo`가 중첩돼 URL이 길어진다 — 저빈도 엣지케이스라 방치 중

**그룹 6 — 커플 계정 정책** (신규, 260911~260922, 커플 계정 전환 파생 백로그)
- **PAIRED 상태 계정 삭제 정책** — SOLO 삭제(PR #125)는 구현 완료, PAIRED는 명시적으로 범위 밖. 한 사람의 탈퇴가 상대의 위시리스트까지 지우는 문제라, 착수 전 "상대 동의를 어떻게 받을지"·"데이터를 상대에게 승계할지 삭제할지"부터 제품 판단이 필요. 현재는 차단만 되어 있어 사용자가 직접 부딪히기 전엔 체감 안 됨
- **패스코드 전달 채널 부재** — 초대 메일에 패스코드가 담기지 않는 게 보안상 의도된 설계(PR #123)라, 초대자가 배너 안내를 보고 구두/메시지로 직접 전달해야만 파트너가 로그인 가능하다. 자동 전달 채널(예: 문자·별도 안내 화면 공유 링크)을 만들지는 미판단 — 현재 UX 마찰이 실제 문제로 보고되면 재검토
- **PAIRED 세션 주체 판정의 근본 제약** — 패스코드가 커플 단위로 하나뿐이라 `/api/auth/unlock`은 원칙적으로 "누가 입력했는지" 알 수 없다. PR #127의 `resolveSessionUser`(쪽지>이메일>기기 기억>후보 하나>묻기)는 이 제약 위에서 현실적인 최선을 만든 것이지, 제약 자체를 없앤 것은 아니다 — 두 사람이 동시에 같은 기기 기억을 공유하는 극단적 케이스(중고 기기 양도 등)는 로그아웃으로 기기 기억을 지우는 것 외 별도 방어 없음


**그룹 8 — 필드 라벨 위계 (완료, PR #189, `bac84a8`, 261122)**
- 필드 라벨은 값 또는 입력 한 개의 이름이다. 상세·신규 등록·편집·다이얼로그에서 14px/500/`--s-sub`/기본 자간을 사용한다. 폼 줄 높이와 필드 간격은 유지한다.
- 방문 예정·방문 기록은 상세 카드 제목으로 15px/600/`--s-ink`를 사용한다. 방문 예정일·방문 날짜·별점·후기는 필드 라벨이다. 목록 필터와 계정 삭제 같은 일반 그룹 제목은 12px/600/`--s-sub`/기본 자간이다.
- 근거: 모바일 라이트·다크 전후 비교에서 같은 역할의 라벨을 통일하고, 15px 제목으로 카드와 필드의 위계를 구분했다. 상세 규격은 디자인 기준 §2-C·§10 참조.
---

## 20. 알려진 교훈 / 금지 사항

- 추측으로 픽셀·색·높이를 단정하지 않는다.
- computed value만 보고 끝내지 않는다. 실제 스크린샷과 사람 눈 검증이 필요하다.
- 필요하면 실제 렌더 픽셀 색을 샘플링해 명도차를 본다.
- 사용자 관찰은 높은 신뢰도로 재검토한다.
- 확정 규칙처럼 보이는 것도 사용자 합의 없이 문서에 박힌 경우가 있을 수 있다.
- 여러 번 수정해도 안 잡히면 즉시 진단 모드로 전환한다.
- 라이트 렌더를 바꾸는 토큰 정리는 픽셀 불변 여부를 반드시 확인한다.
- portal 요소는 `.page` 토큰 상속을 받지 못한다.
- 스켈레톤은 모든 로딩의 정답이 아니다.
- 새 규칙은 문서부터 박지 말고 실물 코드로 확인 후 문서화한다.
- “기존 표준부터 검증”이 즉흥 hex와 임의 위계를 막는 핵심 안전장치다.
- 위계는 없음/있음이 아니라 강도 단계로 표현한다.
- 라이트/다크가 같은 셀렉터에서 서로 다른 토큰·규칙을 쓴다고 곧바로 "불일치·버그"로 단정하지 않는다. SKILL.md에 "의도된 구분"으로 이미 확정된 패턴일 수 있다(예: 유틸리티 아이콘 버튼 hover는 다크에서만 accent 강조, §5-A) — 정리·통일 전에 SKILL.md 해당 섹션부터 대조한다.
- 다크모드는 명도 방향이 라이트와 반대다. 다크에서 강조/약화가 역전되지 않는지 별도 확인한다.
- 표준 수립은 전면 재설계가 아니라 기존 값의 역할별 수렴으로 접근한다.
- UI가 막아준다고 구조적으로 안전한 것은 아니다. API 검증도 함께 맞춰야 한다.
- **토큰의 목표값과 현재값이 다른 건 정상이다.** 그 차이를 없애는 게 토큰의 존재 이유이므로, "값이 달라서 수렴 제외"로 역해석하지 않는다.
- **같은 역할로 보여도 계위가 다르면 분리한다.** "라벨" 하나로 묶지 말고 독립 구획 헤더(sectionLabel)와 값에 종속된 필드명(fieldLabel)을 구분한다. 표준화는 무조건 한 클래스로 합치는 게 아니라 역할을 정확히 가르는 것이다.
- **공용 클래스를 통째로 바꾸기 전에 모든 용처를 감사한다.** 한 클래스에 다른 역할이 섞여 있으면 일부만 분리해야 한다.
- **레이아웃 재배분은 한 화면만 보고 결정하지 않는다.** 폭·여백은 다른 화면 영향과 전체 비율을 함께 본다. 한쪽을 살리려 다른 쪽을 깎는 트레이드는 대개 역효과다(추천 축소로 통계 살리기 실패 사례).
- **멀쩡한 것을 더 건드리면 깨진다.** 만족스러운 상태에 도달하면 멈춘다(PC 폭 768px 등).
- **머지는 CLI squash 풀 플로우다.** Claude Code가 PR 생성 → `gh pr merge --squash --delete-branch` → 로컬 main pull·브랜치 삭제를 한 번에 처리한다. squash 명시로 배포 목록 통제(fast-forward·일반 merge 금지).
- **백로그 항목은 실측 전까지 "진짜 빚"으로 단정하지 않는다.** 이전 어시스턴트가 텍스트로만 남긴 stale 항목이 섞여 있다(이전 stale 항목 중 실제 수정 대상이 아니었던 사례가 있음). 작업 진입 전 진단 프롬프트로 실측 확인 먼저.
- **진단 시 컴포넌트의 렌더 분기를 혼동하지 않는다.** 한 컴포넌트가 조건부로 다른 컨테이너를 쓰면(마법사 화면 512px vs 결과 화면 896px) 어느 분기의 값인지 확인해야 엉뚱한 후보를 잡지 않는다(렌더 분기 오독 사례).
- **`--s-track`은 세그먼트 "눌린 홈" 전용 색이다.** 카드 위에 얹히는 뱃지/요소 배경에 재사용하면 다크에서 카드면보다 어두워 가라앉는다. 카드 위 정보 뱃지 면색은 `--s-card-border-strong`. 라이트에서 두 토큰 값이 같아도 다크에서 갈라지므로 다크 별도 확인 필수.
- **화면 성격이 다르면 같은 요소라도 폭/크기가 달라도 된다.** 버튼 폭이 질문 512px / 결과 320px / 갤러리 896px로 다른 건 불일치가 아니라 각 화면에 최적화된 의도. 통일이 항상 정답은 아니다.
- **진단이 내놓은 수치도 결론을 뒤집을 만하면 재검증한다.** `--s-sub` 대비를 4.35:1(AA 미달)로 보고했던 게 계산 오류였고 실제 4.83:1(통과)이었다. 접근성·대비처럼 수치가 결론을 좌우하면 계산 과정을 다시 확인한다. "백로그는 실측 전까지 진짜 빚으로 단정 말 것"에 더해, 그 실측 수치 자체도 의심 대상이다.
- **사용자 관찰 ≠ 어시스턴트 추정.** "약하다/흐리다"가 사용자 신호인지 이전 어시스턴트가 추정해 남긴 것인지 출처를 확인한다. 추정을 사용자 신호로 잘못 귀속하면 의도된 위계를 깨는 불필요한 전역 작업으로 번진다. 추정이면 객관 기준으로만 평가하고, 의도된 설계면 근거 기록 후 닫는다.
- **토큰 통합은 사용처 성격이 겹칠 때만.** `--s-hint`(죽은 토큰)는 통합, `--s-sub`/`--s-faint`(성격이 갈리는 살아있는 토큰)는 분리 유지. 합치면 위계가 소멸하는 토큰은 절대 통합하지 않는다.
- **요소에 직접 background를 칠하는 패턴은 `min-height: 100svh`를 동반해야 한다.** 없으면 짧은 콘텐츠에서 배경이 콘텐츠 높이까지만 칠해지고 그 아래가 노출된다(그라데이션 전역 확장 시 `.pageStatic min-height: auto` 버그).
- **회귀 여부는 "언제 보였나"가 아니라 "어디서 비롯됐나"로 판단한다.** 표면화 시점으로 회귀를 오판하지 말고, 진단으로 뿌리(기존 동작인지 신규 유발인지)를 확인한다. (완료 이력은 CHANGELOG 참조)
- **입력을 막는 검증을 먼저 본다.** 링크 스킴 보정은 표시(href)만 고쳐선 안 되고, 애초에 스킴 없는 입력을 차단하던 폼·API zod 검증을 함께 완화해야 실제 동작한다. 표시만 보지 말고 입력 파이프라인 전체를 확인한다.
- **스코프 경계는 진단으로 긋는다.** 무엇이 스코프 안/밖인지 진단으로 확인해 별도 백로그로 분리하고, 한 브랜치에 무리하게 끼우지 않는다. (완료 이력은 CHANGELOG 참조)
- **문구 통일 ≠ 무조건 동일화.** 상세 하단 버튼과 카드 메뉴는 맥락이 달라 정방향 문구가 달라도 된다("다녀왔어요" 유지). 통일의 실제 목적은 역방향 "되돌리기"의 어색함 제거였다. 통일 대상을 정확히 특정한다.
- **미구현 필드는 매핑보다 제거한다.** UI가 끝내 안 붙은 유령 필드(added_by)에 labels.ts 표시 매핑을 넣는 건 없는 계약을 하드코딩하는 것. 필드 자체를 걷어낸다.
- **rename은 전제부터 진단한다.** "activities·places 둘 다"라는 요청 전제가 grep 전수 결과 틀렸다(location은 places만). 착수 전 실제 범위를 코드로 확정한다.
- **같은 이름의 의미가 뒤바뀌면 시간차로 분리한다.** location→area rename을 먼저 완료·배포한 뒤 location을 새 의미로 재도입했다. 한 브랜치에 섞으면 의미 충돌·데이터 사고 위험.
- **확장은 지금 다 만들지 말고 구조만 잡는다.** 지도 앱을 config 배열(`MAP_APPS`)로 빼서 카카오·티맵은 항목 추가만으로 확장. "확장 대비"는 전부 구현이 아니라 싸게 붙일 구조를 만드는 것.
- **아이콘 간격은 박스가 아니라 내부 여백이 지배한다.** 탭타깃(36/44px)을 유지하면 글리프 간격을 CSS gap으로 못 좁힌다. 인라인 액션 쌍 전용 `mapActionBtn`(28px)으로 박스를 줄여 해소.
- **작은 UI 조정도 PR 경유가 원칙이다.** Vercel 배포 목록 관리를 위해 작은 변경도 main 직접 푸시를 지양하고 PR을 경유한다. (완료 이력은 CHANGELOG 참조)
- **브라우저별 앱스킴 실패 UX는 완벽 감지가 아니라 혼란 완화가 목표다.** Safari처럼 브라우저가 시스템 오류를 먼저 띄우는 경우가 있으므로, 앱 설치가 필요한 지도앱은 `requiresApp` 기준으로 짧고 일관된 안내 문구를 사용한다. 웹 fallback이 자연스럽게 열리는 지도앱은 설치 안내 대상이 아니다.
- **복사 기능은 즉시 생성보다 prefill 후 저장이 안전하다.** 사용자가 확인·수정하기 전에 DB에 중복 레코드를 만들지 않는다. 특히 데이트 후보처럼 큐레이션 성격이 강한 데이터는 "복사→신규 폼 prefill→사용자 저장" 흐름이 더 자연스럽다.
- **URL에 긴 prefill 데이터를 직렬화하지 않는다.** 메모·링크·위치처럼 길거나 노출이 불필요한 값은 one-shot 임시 저장소로 넘기고, 새로고침·뒤로가기에서 stale prefill이 남지 않게 소비 즉시 삭제한다.
- **메뉴는 위험도가 아니라 사용자 사고 흐름도 함께 본다.** 작은 메뉴에서는 구분선을 과하게 늘리지 말고, 편집/생성 계열 → 상태 변경 → 삭제 순서로 읽히게 한다. 삭제만 마지막에 분리해도 충분한 경우가 많다.
- **코드와 SKILL.md는 같은 브랜치에서 같이 움직인다.** 메뉴 순서·상호작용·디자인 패턴이 바뀌었는데 문서를 나중으로 미루면 stale 스펙이 누적된다.
- **리스트와 상세는 캐시 처방이 다르다.** 상세는 단일 키(`['activity'|'place', id]`)라 PATCH 응답을 `setQueryData`로 즉시 덮으면 끝나지만, 리스트는 필터 변형별로 캐시가 여러 개 존재하고 정렬은 서버가 결정하므로 `setQueryData` 직접 삽입은 fragile하다. 생성·수정 후 리스트 반영 지연은 `invalidateQueries`에 `refetchType:'all'`을 적용해 미마운트 상태에서도 능동 재조회가 걸리게 하고, 삭제는 낙관적 제거(`onMutate` + `setQueriesData` 복수형)로 처리한다. 같은 "캐시 지연" 증상이라도 원인(재조회 자체가 안 걸림 vs 재조회 왕복 대기)이 다르면 처방도 다르다.
- **같은 종류의 "있으면 블록, 없으면 하단 버튼" 흐름은 한 생명주기로 통일한다.** 방문 기록(다녀왔어요→다이얼로그→블록→되돌리기)과 방문 예정(언제 갈까요?→다이얼로그→블록→휴지통 확인)은 구조가 대칭이다. 값이 없을 때 빈 블록을 상시 노출하지 않고, 지우기는 큰 버튼이 아니라 블록 모서리 아이콘(연필 옆 휴지통)으로 둔다. 확인 다이얼로그 버튼은 되돌리기 계열 공통 문구 "되돌리기"(PR #157).
- **동사 구분: 삭제 / 지우기 / 되돌리기.** "삭제"=항목 자체 영구 삭제(빨간 버튼 전용), "지우기"=값만 비움(방문예정일, `PlannedAtClearDialog`), "되돌리기"="가보고 싶은 곳으로" 상태 복귀(4곳 다이얼로그). 새 확인 다이얼로그를 만들 때 이 구분을 따른다(PR #160).
- **`planned_at` 은 위시리스트 전용 값이지만 상태 전환으로 지우지 않는다.** 다녀온 곳이 되면 화면에서만 숨기고 DB 값은 보존, 되돌리면 복원(PR #157). 날짜 수정 진입점은 상세 연필 하나이며 카드 ⋮ 메뉴는 등록/지우기만 한다.
- **한 데이터를 보여주는 캐시 키가 여러 개면 mutation 이 전부 무효화해야 한다.** 홈 통계(`['dashboard-stats']`)는 목록(`['places']`·`['activities']`)과 같은 데이터를 다른 키로 들고 있어, 목록만 무효화하면 홈이 staleTime(30초) 동안 이전 값을 보여준다(PR #156). 등록·수정·삭제·되돌리기 훅에서 `invalidateDashboardStats(qc)` 를 함께 호출한다.
- **`transform` 이 걸린 조상 안의 `position: fixed` 는 뷰포트 기준이 아니다.** 당겨서 새로고침(`PullToRefresh`)처럼 화면을 translate 하는 래퍼는 FAB 같은 fixed 요소를 밖에 둔다(PR #156).
- **캘린더 이벤트의 "종일 일정 종료일"은 배타(마지막 날 +1일)이고 그 계산은 Date 객체 없이 문자열로 한다.** (적용 범위: 다녀온 곳 + 시간 없는 방문예정 — 시간 있는 방문예정은 아래 "방문예정 시간" 항목, 021) `.ics` `DTEND;VALUE=DATE` 와 구글 `dates=START/END` 모두 배타 종료일이라 `nextDayIso`(`lib/date.ts`)로 올린다(월말·연말·윤년 단위 테스트 고정). `new Date()` 는 `DTSTAMP`(현재 시각) 한 곳뿐이며 `buildIcs` 는 `stamp` 를 인자로 받아 시계를 읽지 않는 순수 함수로 둔다(PR #159).
- **캘린더 "시간 없이 종일" 결정은 다녀온 곳(과거 기록) 한정이다 — 방문예정은 시작 시간을 선택 입력으로 받는다(021).** 다녀온 곳은 "언제 다녀왔는지" 기록이라 시간이 의미가 적지만, 방문예정은 미래 일정이고 다이닝은 예약 시간이 있는 경우가 많아 캘린더에 시간 지정 일정으로 넣어야 쓸모가 있다. 그래서 `planned_time` 만 추가했고 `visited_at` 시간·종료 시간 입력·알림(VALARM)·캘린더 동기화는 범위 밖으로 남겼다. 시간이 없으면 기존 종일 출력과 바이트까지 같아야 한다(단위 테스트 스냅샷 + main 빌더와 비교로 확인).
- **시간 지정 일정은 Asia/Seoul 고정 — `.ics` 는 `TZID=Asia/Seoul` 로컬 시각 + VTIMEZONE, 구글 URL·Android intent 는 UTC 로 내보낸다(PR #208 개정).** 앱이 한국어 단일 로케일이고 한국은 DST 가 없어 UTC+9 고정 오프셋으로 충분하다. 시각 계산은 `lib/calendar/time.ts` 가 문자열·정수 연산(분 합산 → `prevDayIso`/`nextDayIso` 로 하루씩 이동)으로 하며 Date 객체를 쓰지 않는다(자정·월말·연말·윤년 테스트 고정). 종료는 시작 + `PLANNED_EVENT_DURATION_MINUTES`(60, PR #207 에서 120→60) 상수 하나. `.ics`(`ics.ts`)는 `DTSTART;TZID=Asia/Seoul:YYYYMMDDTHHmmss`/`DTEND;TZID=…`(`timedEventLocalStamps`)이고, 시간 지정 일정이 하나라도 있을 때만 VCALENDAR 안에 VTIMEZONE(`TZID:Asia/Seoul`, STANDARD `+0900`→`+0900`, `TZNAME:KST`)을 넣는다. 종일 일정 출력은 바이트 동일. 구글 `dates=YYYYMMDDTHHmmssZ/…`·Android intent epoch ms 는 UTC 그대로(실기기에서 문제 없음 확인). ~~이전 결정: UTC `Z` 로 내보내고 VTIMEZONE 을 쓰지 않는다~~ → iPhone 캘린더가 원래 시간대 GMT 를 옅게 함께 표시해 개정.
- **날짜·시간 짝 규칙은 같은 요청 안에서만 판정한다(PATCH 는 DB 값을 보지 않는다).** ① `planned_time` 키가 없으면 변경 없음(undefined) ② `planned_at: null`(날짜 지우기)이면 `planned_time` 도 null 로 강제 ③ `planned_time` 이 값인데 같은 요청의 `planned_at` 이 없거나 null 이면 400 — ③을 ②보다 먼저 본다(모순 요청을 조용히 고치지 않음). 클라이언트는 날짜·시간을 항상 함께 보내고, DB CHECK 가 마지막 방어선(`applyPlannedTimeRule`, 단위 테스트 고정).
- **칸이 상시 노출되면 미리 채우기는 하지 않는다(빈 값 = 종일 원칙과 충돌).** PR #161 은 "+ 시간 추가" 버튼 뒤에 칸을 숨기고, 탭할 때 다이닝 식사 시간 기준(점심만 12:00, 저녁 포함 18:30)으로 값을 채웠다(iOS 빈 `type="time"` 은 휠 위치만 정할 수 없어서). 버튼을 없애고 날짜가 있으면 칸을 바로 보이게 바꾸면서(PR #163) 미리 채우기를 제거했다 — 칸이 늘 보이는데 값이 채워져 있으면 종일로 두려던 사용자도 그대로 저장해 시간이 들어가기 때문이다. 빈 칸 = 종일을 보조 문구("비워두면 종일 일정으로 추가돼요")로 알린다.
- **"지났어요"(예정일 경과) 판정은 아직 없다 — 나중에 도입하면 시간이 아니라 날짜(`planned_at`) 기준으로 판정한다.**
- **e2e PostgREST 스텁은 앱이 쓰는 연산자만 지원한다 — 새 필터를 쓰면 스텁도 같이 늘린다.** `planned_only` 의 `not.is.null` 이 미지원이라 `/list` 방문예정 필터 렌더를 스텁으로 볼 수 없었다(021 작업에서 `not` 연산자 추가, 키가 없는 시드 행은 NULL 로 취급).
- **`.ics` 줄 접기는 바이트가 아니라 코드포인트로 끊되 한도는 바이트로 센다.** 75옥텟 한도에 이어지는 줄의 선행 공백도 포함돼(내용 74바이트) 한글(3바이트)·이모지(4바이트)가 한가운데서 잘리지 않게 코드포인트 단위로 자른다. 사용자 입력(제목·메모·후기)의 `\`·`;`·`,`·줄바꿈은 반드시 이스케이프(역슬래시 먼저)(PR #159).
- **`.ics` 이스케이프 치환 문자열과 테스트 기대값은 `String.raw` 로 쓴다 — 테스트 기대값은 String.raw로 써서 이스케이프 누락을 고정하지 않는다.** 일반 문자열 `'\;'` 는 JS 에서 `';'` 라 백슬래시가 조용히 사라지고, 같은 방식으로 쓴 기대값은 그 누락을 정답으로 고정한다(PR #159 → PR #162 에서 발견·수정). `no-useless-escape` 가 현재 ESLint 설정(`next/core-web-vitals`·`next/typescript`)에 없어 린트로 걸리지 않는다. 에이전트 편집 도구 입력에서 `\\;` 가 디스크에 `\;` 로 쓰인 사례가 있어, 백슬래시가 든 리터럴을 고친 뒤에는 `od -c` 등으로 디스크 바이트를 확인한다.
  - **lint 규칙으로 강제함**: `.eslintrc.json` 에 `no-useless-escape: error`(PR #164). 일반 문자열 속 불필요한 `\` 이스케이프(예: `'\;'`)는 `npm run lint`·CI 에서 에러로 막힌다. **검사 범위**: `src/`·`e2e/` 전체 + 루트 설정 파일(`next.config.mjs`·`playwright.config.ts`·`postcss.config.mjs`·`tailwind.config.ts`·`vitest.config.ts`) — `next lint` 기본값은 `src` 등 Next 폴더만 보므로 `--dir`/`--file` 로 넓혔다(`chore/lint-scope-e2e`). 생성 파일 `next-env.d.ts`·`supabase/`(SQL)·`docs/` 는 범위 밖. 새 루트 설정 파일을 추가하면 `package.json` `lint` 스크립트의 `--file` 에도 추가할 것. 켤 당시·범위 확장 당시 새 위반 0건.
- **선택지를 고르게 할 이유가 없으면 선택 UI를 두지 않는다 — 기기별 기본값으로 바로 실행.** 캘린더는 지도 앱과 달리 iOS=애플 `.ics`, 그 외=구글로 정답이 있어 선택 시트·선택 기억을 제거했다(처음엔 만들었다가 번복). 지도 앱(`MapLink`)은 사용자마다 선호가 갈려 선택 UI가 맞다 — 둘을 같은 구조로 억지로 맞추지 않는다(PR #159).
- **웹에서 Android 캘린더 앱의 "새 일정"(ACTION_INSERT) intent 는 크롬 계열에서 열 수 없다 — 웹에서는 `.ics` 다운로드가 최선이다(261120, PR #170).** 크롬은 `intent://` 를 실행하기 전에 `sanitizeQueryIntentActivitiesIntent` 로 `CATEGORY_BROWSABLE` 을 붙이고 component·selector 를 지운다(Chromium `ExternalNavigationHandler.java` 원문 확인, 크롬 공식 문서 "Only activities with the category filter BROWSABLE can be invoked"). 캘린더 앱의 INSERT 필터(`vnd.android.cursor.item/event`)는 `DEFAULT` 만 있고 `BROWSABLE` 이 없어(AOSP Calendar manifest 확인) 해석되지 않고 `S.browser_fallback_url` 로 간다. 갤럭시 실기기 진단(`diag/android-calendar-intent-compare`, `/diag/calendar`): 크롬·삼성 인터넷·PWA 에서 INSERT+fallback 실패, 구글 캘린더 앱 지정 VIEW intent(`package=com.google.android.calendar`, https render) 실패, eventedit 는 웹 화면, **`.ics` 다운로드 → 파일 열기 → 앱 선택 → 앱 등록 화면 성공**. 카카오톡 인앱 브라우저만 자체 WebView 가 BROWSABLE 없이 intent 를 실행해 INSERT 가 열린다(삼성 인터넷·카카오의 처리 방식은 코드로는 확인하지 않은 추정, 결과는 실기기 관찰). 그래서 분기는 애플 기기=`.ics` / Android 카카오톡 인앱(UA `KAKAOTALK`)=intent / 그 외 Android=`.ics` + 안내 토스트("다운로드된 파일을 열면 캘린더에 추가돼요") / PC=구글 웹. 앱 쪽 intent 필터를 바꿀 수 없는 한 이 제약은 웹 코드로 풀 수 없으니, 크롬 계열에서 intent 방식을 다시 시도하지 않는다.
- **Android PWA 로딩 화면의 앱 이름 문구는 manifest `name` 을 `"\u200B"`(폭 없는 공백)로 두어 숨긴다 — 빈 이름이 아니라 의도된 값이니 "Today Date" 로 되돌리거나 지우지 말 것(261120, `fix/pwa-splash-hide-title`).** 하트–이름 간격 문제는 아이콘 확대로 풀려다(any 85%·maskable 64%, 이후 60%) 하트가 너무 커서 원복했고(PR #170), 대신 문구 자체를 없앴다. 근거(Chromium 원문): WebAPK 로딩 화면은 `SplashUtils.createSplashView` 가 `R.string.name`(manifest `name`)을 그리고, 홈 아이콘 아래 이름은 `@string/short_name` 이다. `name` 이 비면 `ShortcutInfo.UpdateFromManifest` 가 `short_name` 으로 채우고, `manifest_parser.cc` 는 `name` 을 `StripWhiteSpace` 하므로 `name` 삭제(V1)·`" "`(V2)는 "Today Date" 가 그대로 나온다. U+200B 는 공백(WS)이 아니라 지워지지 않아 보이지 않는 이름으로 남는다(V3). 설치 가능 조건은 `name`·`short_name` 중 하나만 있으면 돼 `short_name: "Today Date"` 는 반드시 유지한다. 갤럭시 실기기(`diag/pwa-splash-no-title` V3)에서 문구가 사라지고 하트만 보이는 것을 확인(261207 갤럭시 재설치 확인: 로딩 화면 하트 약 12.5%·홈 아이콘 유지, PR #181). JSON 에는 실제 문자가 아니라 이스케이프 `"\u200B"` 로 적는다 — 실제 문자는 편집기·diff 에서 `""` 처럼 보여 실수로 지워지기 쉽다(파서 결과는 같다). 부작용: 설치 팝업·최근 앱 목록 등 `name` 을 쓰는 곳은 빈칸으로 보일 수 있고, 기존 설치자에게는 크롬의 앱 이름 변경 확인 창이 한 번 뜬다(`WebApkUpdateManager`, `NAME_DIFFERS`). 홈 화면 아이콘 아래 이름은 `short_name` 이라 그대로다. iOS "홈 화면에 추가" 기본 이름이 이 보이지 않는 `name` 을 쓰지 않도록 `layout.tsx` `metadata.appleWebApp.title = 'Today Date'`(`apple-mobile-web-app-title`)로 고정한다(Next 가 `apple-mobile-web-app-capable="yes"`·`status-bar-style="default"` 도 함께 출력 — manifest `display: standalone` 과 같은 동작이라 변화 없음).
- **iOS 홈 화면 아이콘은 `apple-touch-icon` 이 필수다 — manifest `icons` 만 믿지 않는다(261120, `fix/ios-apple-touch-icon`).** PR #173 머지 후 iPhone Safari "홈 화면에 추가"에서 이름은 "Today Date"(`apple-mobile-web-app-title`)로 정상이었지만 아이콘이 하트가 아니라 이름 첫 글자 "T" 로 나왔다(아이콘을 못 찾았을 때의 iOS 기본 글자 아이콘). 그래서 기존 `icon-512` 와 같은 모양(하트 약 52%, 배경 `#f5f3ff`)의 180px `public/apple-touch-icon.png` 를 두고 `layout.tsx` `metadata.icons.apple` 로 `<link rel="apple-touch-icon">` 를 명시한다. 원인(추정, 미확인): PR #173 에서 `appleWebApp` 을 지정하며 Next 가 `apple-mobile-web-app-capable="yes"` 를 함께 출력해 Safari 가 manifest 아이콘 대신 레거시 웹 클립 규칙(apple-touch-icon 만 봄)을 탔을 가능성, 또는 원래부터 iOS 가 이 사이트의 manifest 아이콘을 쓰지 않았을 가능성. PR #173 이전에 새로 추가했을 때의 아이콘 기록은 없다. 어느 쪽이든 apple-touch-icon 을 두면 해결되므로 iOS 아이콘은 항상 이 파일로 관리한다. 메타·아이콘을 바꿀 땐 iPhone "홈 화면에 추가"까지 실기기로 확인한다. 함께 배운 것: 편집 도구에 `\u200B` 를 쓰면 실제 보이지 않는 문자로 저장될 수 있다(PR #173 의 `layout.tsx` 주석이 그랬다) — 보이지 않는 문자가 든 줄을 고친 뒤에는 파일에 U+200B 가 남았는지 검사한다.
- **여러 컴포넌트가 같은 `localStorage` 값을 읽으면 저장 시 같은 창의 다른 인스턴스에 알려야 한다.** `useMapAppPreference` 식 "마운트 때 한 번 읽기"는 한 화면에 인스턴스가 하나일 때만 안전하다. 캘린더는 블록·카드·다이얼로그가 각자 훅을 가져 `useStoredString` 이 커스텀 이벤트(같은 창)+`storage`(다른 탭)로 동기화한다. 초기 렌더는 항상 기본값 → 마운트 후 저장값(hydration mismatch 방지)(PR #159).
- **"닫을 때 이어서 실행"하는 다이얼로그에서 어떤 방식으로 닫든 "봤음" 표시는 다이얼로그 자신이 남긴다.** 표시를 호출부(훅)에 두면 다른 진입점(설정 등)에서 열고 닫을 때 빠져 안내가 다시 뜬다. 다운로드·새 탭은 닫기 클릭과 같은 틱에서 실행해야 사용자 제스처로 인정된다(PR #159).
- **머리말 안내 다이얼로그의 저장/취소는 문구에만 적용되고 캘린더 추가는 항상 진행된다.** 사용자는 이미 "캘린더에 추가"를 눌렀으므로 안내 다이얼로그가 그 의도를 막지 않는다 — 저장이면 그 문구로, 취소(X·Esc·바깥 탭 포함)면 문구 없이 추가한다. 버튼은 `/settings` 인라인 편집과 같은 "취소 · 저장"(우측 정렬, "저장 중..." 없음)이고 입력은 저장할 때만 반영한다(예전 "입력하면 자동 저장 + X 로 닫기"는 X 가 사실상 "저장 + 계속"이라 예측하기 어려웠다). 저장 직후 같은 틱의 추가에는 훅 상태가 아직 옛 값이라 저장한 문구를 직접 넘긴다(PR #165).
- **캘린더 일정이 바뀌지 않는다는 안내는 결과가 생기는 시점(수정 직후)에 보여준다.** `/settings` 에 상시 안내 줄로 두면 정작 날짜를 바꾸는 순간에는 보이지 않는다. 그래서 이전 날짜가 있었고 날짜·종료일·시간이 실제로 바뀐 저장 직후에만 "일정이 바뀌었어요. 이미 추가한 캘린더 일정은 직접 수정해 주세요" + "다시 추가" 토스트를 띄운다(방문 예정·방문 기록 공용, 판정은 `classifyScheduleSave` 하나). 처음 등록·별점/후기만 수정은 기존 토스트 그대로(PR #165).
- **상세 블록의 날짜 텍스트는 표준 `.bodyText`(14px/400) + 아이콘 `h-3.5 w-3.5`, 블록 제목 `<h2>` 는 14px/600.** 방문 기록·방문 예정·등록 정보 값이 같은 크기이고, 제목은 굵기로만 구분한다(홈 `.statSectionHeader` 와 같은 패턴). 날짜만 `text-base font-medium` 으로 키우는 식의 개별 오버라이드는 두지 않는다(PR #158).
- **낙관적 업데이트로 컴포넌트가 언마운트될 수 있으면 콜백은 훅 레벨에 둔다.** `.mutate(id, { onSuccess })`처럼 호출부에 넘긴 콜백은 그 시점에 카드가 이미 언마운트되면 실행되지 않는다(React Query 특성). 롤백·토스트는 `onMutate`/`onError`/`onSuccess`/`onSettled`로 훅에 결합해야 유실되지 않는다.
- **`router.push`는 비동기이며 즉시 반환된다.** 성공 처리에서 로딩 상태(`isSubmitting`/`isPending`)를 곧바로 해제하면, 실제 화면 전환이 완료되기 전까지 버튼/다이얼로그가 재활성화된 채로 노출되는 갭이 생긴다. 별도 `navigating` 상태를 두어 push 호출 시점부터 전환 완료까지 계속 비활성 유지해야 한다.
- **토스트는 "화면 전환 여부"가 아니라 "목적지가 결과를 자기확인해주는가"로 판단한다.** 신규 등록→상세처럼 목적지가 결과를 그대로 보여주면 토스트가 중복 신호다. 반면 삭제→목록처럼 부재(不在)만 보여주는 소극적 확인이거나, 패스코드 변경처럼 보안상 확인이 중요한 경우는 전환형이어도 토스트를 유지한다. "전환형=무조건 생략"으로 단순화하면 안 된다.
- **등록 직후 다음 행동 제안은 목적지(상세)에서 띄운다.** 폼은 저장 직후 언마운트되므로 폼에서 띄운 토스트는 머리말 다이얼로그 같은 후속 UI를 렌더할 곳이 없다. 폼은 `sessionStorage` 에 예약만 하고 도착한 화면이 읽어서 1회 소비하면 새로고침·뒤로가기에도 다시 뜨지 않는다(PR #167). 연속 등록 뒤 목록으로 가는 최종 저장은 상세에 도착하지 않으므로 제안하지 않는다.
- **제안 토스트는 일반(normal) 타입이다.** success 로 만들면 체크 아이콘이 붙어 "저장 완료"로 읽히므로, 다음 행동 제안은 normal + 액션 버튼으로 둔다.
- **포털 표면(토스트·다이얼로그)은 `.page` 밖이라 `--s-*` 다크 값을 못 받는다.** 루트 클래스에 다크 값을 재선언하는 패턴을 쓰고, 이 앱은 `.dark` 클래스를 쓰지 않으므로 shadcn 색 토큰(HSL 채널 값, `.dark` 전용 다크 값)을 토스트에 쓰지 않는다. 맨 `var(--popover)` 는 무효라 투명해진다(PR #167).
- **버그 수정과 구조 통일은 별개로 판단한다.** 같은 기능(생성)이 두 파일(활동 raw fetch/장소 폼 인라인)에 비대칭 구조로 있어도, 버그 자체는 최소 diff로 고치고 구조 통일은 별도 기술 부채로 분리한다. 통일이 "이왕이면 좋은 것"이어도 스코프를 넓히면 리뷰 범위와 리스크가 함께 커진다.
- **정보 줄에 성격이 다른 두 필드를 병행하려 할 때는 "배지 vs 정보 줄"의 데이터 성격 차이부터 본다.** (신규, 260707 v2) area처럼 짧고 고정된 태그는 배지 줄에, location처럼 길이가 가변적인 자유 텍스트는 ellipsis 처리되는 정보 줄에 배치해야 레이아웃이 안정적이다. 또한 activity/place처럼 제목이 담는 정보가 다른 카드 타입은 정보 줄 우선순위도 타입별로 달라도 된다(activity=memo 우선·location 보조, place=memo 고정) — 통일해야 할 건 "카드 리듬(높이·앵커)"이지 "슬롯 내용의 우선순위"가 아니다.
- **"코드+SKILL.md 동시 갱신" 지시는 완료 보고만으로 검증 끝난 게 아니다.** (신규, 260707 v2) 브랜치 squash 머지 전, 실제 머지될 커밋에 SKILL.md 변경분이 포함됐는지 `git show --stat`으로 반드시 재확인한다. 지시했다는 사실과 실행됐다는 사실은 다르다. (PR #52에서 이 검증 부재로 SoT가 stale 상태로 머지됐다가 PR #53으로 사후 정정된 사례 있음)
- **스타일 위계와 콘텐츠 라우팅은 별개 판단이다.** 배지 줄/정보 줄을 분리하는 구조 원칙(area→배지, location→정보 줄)과, 그 안의 폰트 크기·색을 다르게 할지는 독립적으로 재검토 가능하다. 문서에 "의도된 예외"로 박혀 있어도 정보 밀도가 낮은 화면에서는 위계 구분이 이질감만 줄 수 있어, 사용자 관찰 근거로 통일함(260708, PR #54). 예외 규칙도 절대적 진리가 아니라 재검토 대상이다.
- **공유 컴포넌트의 로딩 상태가 모든 사용처에서 보이는 건 아니다.** 같은 컴포넌트라도 언마운트 타이밍이 다르면 pending 상태가 렌더될 프레임 자체가 없을 수 있다. 한 지점에서 인디케이터가 안 보인다고 바로 버그로 판단하지 말고 사용처별 언마운트 시점부터 확인한다(구체 사례 → SKILL §12-A).
- **nextjs-toploader는 route가 warm하면 pushState 커밋이 즉시 일어나 진행바가 페인트 전에 붕괴할 수 있다.** 프로그래매틱 전환에서 "가끔 안 보인다"는 코드 누락이 아니라 캐시 온도에 따른 비결정적 현상일 수 있다(해법 → SKILL §12).
- **비슷한 액션군은 주기적으로 전수 진단해 누락을 잡는다.** 신규 등록엔 있던 인디케이터가 삭제엔 빠져있던 것처럼, 유사 계열 안에서도 개별 구현 시점 차로 비일관이 누적될 수 있다(260709, 19개 지점 진단 사례).
- **기능 추가 전 "왜 필요한가"부터 확인하면 스코프가 좁아진다.** 방문 기간 요청이 재방문 이력 관리(1:N, 큰 작업)가 아니라 단일 방문의 기간 표현(컬럼 하나 추가, 작은 작업)이라는 걸 먼저 확인해 불필요한 설계를 피함(260710).
- **제품 컨셉이 필드 적용 범위를 결정한다.** place가 명백히 식음료 단일 방문 컨셉이라는 걸 상기하면서 기간 기능을 activity로만 좁힘 — 두 폼의 "거울 구조 대칭" 원칙보다 컨셉이 우선하는 의도된 예외 사례(260710).
- **새 UI 컴포넌트는 "기존 재사용"이라 안내하기 전에 실제로 존재를 확인한다.** 목업 설계 중 "기존 위시리스트/다녀온 곳 토글 재사용"이라고 안내했다가, 실제로는 세그먼트 탭 컴포넌트로 이번 스위치와 다르다는 걸 사용자 스크린샷으로 뒤늦게 확인·정정한 사례(260710). 컴포넌트 재사용을 전제로 지시하기 전에 코드로 실재를 확인해야 한다.
- **카드 정보 줄 축약은 상세화면과 다른 문법을 써도 된다.** 카드=요약/상세=전체 정보 위계를 근거로, 카드 레이어에서는 요일 생략·연도 2자리로 상세화면과 다른 날짜 문법을 사용(260710). 단, 연도 자체를 생략하는 건 안 됨 — 수년 뒤 사용 시점에 올해/작년 구분이 안 되는 문제를 사용자가 지적해 정정.
- **`getClientRects().length`만으로 줄바꿈 여부를 판단하지 않는다.** flex 아이템은 텍스트가 내부에서 줄바꿈돼도 박스 자체는 1개로 반환될 수 있어, 실제 스크린샷 확인이 필요했던 사례(260710).
- **레이아웃 폭 이슈는 뷰포트별로 실측을 분리한다.** "두 줄로 감김"을 뭉뚱그려 보고했다가, 실제로는 3열 데스크탑(≥1024px)에서만 발생하고 모바일·2열은 한 줄이라는 걸 후속 실측으로 정정. 뷰포트 조건 없이 렌더 결과를 단정하면 오판 소지가 있음(260710).
- **레이아웃 "들쭉날쭉해 보임"은 실측 전엔 폭 문제로 단정하지 않는다.** PC 화면 폭이 화면마다 달라 보인다고 느꼈던 사례가, 실측 결과 세 화면(리스트/추천 결과 2종) 모두 컨테이너 896px·카드 267px로 완전히 동일했고, 실제 원인은 정렬 방식(justify-center)·메뉴 버튼 유무 같은 시각적 요인이었다. 폭 자체를 조정하는 대신 실측으로 원인을 좁히면 과잉 대응(그리드 구조 전체 변경)을 피할 수 있다(260710).
- **감김 같은 레이아웃 문제는 "무엇 때문에 몇 px 부족한가"까지 좁힌 뒤 최소 범위로 고친다.** 방문 기간 range 2줄 감김의 원인이 열 개수가 아니라 특정 카드 조합(메뉴 거터+별점)에서만 발생하는 1.55px 경계 초과였음. 그리드 열 개수를 바꾸는 대신 별점 크기(16→14px)만 축소해 해소 — 문제 범위보다 큰 구조 변경을 피한 사례(260710).
- **공용 컴포넌트의 문구를 바꾸기 전 진짜 용처를 grep으로 전수 확인한다.** `EmptyState`의 `hint` prop이 컴포넌트 내부가 아니라 사용처(`ListView.tsx`)에서 주입되는 구조였다 — 컴포넌트 파일만 보고 고쳤으면 잘못된 위치를 건드릴 뻔했다.
- **작은 스타일 변경이라도 브랜치 생성 지시를 프롬프트에서 빠뜨리면 main 직접 커밋으로 이어진다.** 리스크가 낮았던 케이스(필터 셰브런)라 문제는 없었지만, 지시 프롬프트 작성 시 브랜치 생성 단계를 항상 명시적으로 포함해야 한다.
- **"답답해 보인다/헐렁해 보인다"는 인상은 원인 후보가 여러 개일 수 있다.** 다이얼로그가 "꽉 차 보임"의 진짜 원인이 폭이 아니라 오버레이 대비였고, 헤더가 "헐렁해 보임"의 진짜 원인이 gap이 아니라 글리프-탭타깃 비율이었다. 패딩·폭·오버레이·비율처럼 후보가 여러 개인 시각적 인상은 변수를 하나씩 분리해 실측해야 하며, 첫 가설이 틀릴 수 있다는 전제로 접근한다(260721).
- **모달 오버레이 같은 "배경 처리" 값은 문서화돼 있어도 실측 검증됐다는 보장이 없다.** 다크 모드 문제를 고치며 라이트 값은 기존 그대로 둔 경우, SKILL.md에 적혀 있어도 그 값 자체가 검증된 적 없을 수 있다(260721).
- **다이얼로그 폭은 콘텐츠 밀도가 아니라 다이얼로그 성격(입력 폼/결정)으로 결정한다.** 필드 1개짜리 입력 폼(검색)도 다필드 입력 폼과 같은 폭을 쓴다 — "필드 개수" 기준의 제3의 규칙을 만들면 경계가 애매해진다(260721).
- **공유 클래스에 예외 티어를 만들 때는 "인접 컨텍스트 격리"까지 확인해야 안전 범위가 정해진다.** 헤더 아이콘을 기존 공용 유틸 클래스에서 분리할 수 있었던 건 로그아웃(별도 드롭다운)·카드 메뉴(별도 카드)가 헤더와 렌더링 컨텍스트 자체가 분리돼 있음을 확인했기 때문. "의미가 비슷해 보인다"만으로는 분리 안전성이 보장되지 않는다(260721).
- **같은 필드 컴포넌트를 재사용하는 화면들은 표면(카드 여부)도 대칭인지 함께 확인한다.** 신규 등록과 상세 편집이 완전히 같은 필드 컴포넌트를 쓰면서도, 한쪽만 카드로 감싸져 있고 다른 쪽은 페이지에 맨몸으로 놓인 비대칭이 문서화 없이 방치돼 있었다. 버튼 등 하위 요소 스타일도 검증된 배경 컨텍스트(예: 흰 카드 위)를 벗어나면 대비가 깨질 수 있다 — 옅은 outline 테두리(대비 1.19:1)는 카드 경계가 시각적 힌트를 대신 줘서 통했던 것이지, 페이지 배경 위에 그대로 재사용하면 가시성이 크게 떨어진다(260721).
- **git 머지 검증은 로컬 로그 한 줄이 아니라 커밋 메타데이터로 확정한다.** `gh pr merge --squash` 실행 후 로컬에 "Fast-forward"가 찍혀도 서버에서 이미 끝난 squash 결과를 로컬이 뒤따라가는 정상 동작일 수 있다. 실제 squash 여부는 `git show -s --format='%cn %s' <main-tip>`으로 committer가 GitHub인지, 커밋 메시지에 `(#숫자)` 접미사가 있는지로 확정한다(260721, PR #67 오판 정정 사례).
- **모바일 sticky hover 방지는 새 요소 추가 시마다 개별 점검이 필요하다.** 카드·칩·통계 행처럼 이미 `@media (hover: hover)`로 방어된 기존 패턴이 있어도, 새로 추가되는 공용 클래스(`.headerNavBtn`)에 그 방어가 자동으로 따라오지 않는다. 유사 계열 요소를 새로 만들 때는 기존에 이미 확립된 안전장치가 빠짐없이 적용됐는지 확인한다(260722).
- **화면 전환 시 같은 좌표에 다른 클릭 요소가 새로 렌더되면, 모바일 WebKit이 이전 요소의 sticky hover/터치 상태를 새 요소가 이어받는 것처럼 보일 수 있다.** 증상이 특정 요소(검색 버튼)에서만 두드러져도, 원인이 그 요소 고유의 문제가 아니라 좌표 재사용 + 공용 클래스의 방어 누락 조합일 수 있으므로 같은 클래스를 쓰는 다른 요소도 함께 확인한다(260722, 헤더 아이콘 sticky hover 사례).
- **색상 토큰이 같아 "같은 계열"로 보이는 요소도, padding·font-weight 차이가 항상 불일치는 아니다.** 역할이 다르면(복수 정보값 나열 vs 단일 상태 강조) 크기 변형이 의도된 설계일 수 있으므로, 통일 여부를 판단하기 전에 각 요소가 실제로 어떤 정보를 어떻게 노출하는지부터 확인한다(260722, mealBadge/visitedTag 사례).
- **DB 레벨 보안 설정은 "서버 코드가 안전하다"와 별개로 점검한다.** service-role-only 아키텍처라 클라이언트 유출 정황이 없어도, Supabase Security Advisor의 RLS 미설정 경고는 무시하면 안 됐다 — 프로젝트 생성 시점의 레거시 기본값으로 anon/authenticated에 CRUD grant가 남아있을 수 있고, 이 경우 앱 코드를 거치지 않고 Data API에 직접 접근하는 경로가 열린다. 현재 public 앱 테이블 7개는 RLS를 켜고 정책을 0개로 두어(service_role은 자동 우회) 서버 코드 변경 없이 이 경로를 차단했다(260724, PR #76).
- **Security Advisor는 일회성 점검이 아니라 주기적으로 다시 확인한다.** RLS 조치 후 남아있던 함수 search_path 미고정(Warning)처럼, 하나를 고치면 다음 항목이 드러나는 경우가 있다. Errors와 Warnings를 각각 검토·분류하고, 이번 보안 점검에서는 모두 0건임을 확인해 완료 기준으로 삼았다(260724, PR #77).
- **`dynamic = 'force-dynamic'`만으로는 Next.js Data Cache를 완전히 우회하지 못할 수 있다.** 카테고리 마이그레이션 직후 API 라우트에 이 설정을 추가했는데도 Supabase API Gateway 로그엔 요청 자체가 안 찍히는 현상이 있었다 — supabase-js의 내부 fetch가 라우트 세그먼트 설정보다 앞단에서 Next의 fetch 캐시에 가로채이고 있었기 때문. 근본 해결은 라우트 단이 아니라 `src/lib/supabase/client.ts`에서 fetch 자체에 `cache: 'no-store'`를 강제하는 것이었다. "캐시 무효화가 안 먹힌다"는 증상은 캐시 레이어가 하나가 아닐 수 있다는 신호로 보고, 실제 네트워크 요청 도달 여부(API Gateway 로그 등)까지 확인한다(260724, PR #79).
- **중복 소스 통합 시 채택 기준은 "사용처가 넓은 쪽 + 기존 SoT 문서가 이미 지목한 쪽"이다.** 두 카테고리 아이콘 맵이 갈려 있던 항목(축제·양식·중식·바·미분류)에서, 임의로 하나를 고르지 않고 호출부가 더 넓고 SKILL.md가 기존에 정답으로 지목하던 파일의 값을 채택했다. 통합 자체보다 "어느 쪽이 이긴다"의 근거를 남기는 게 중요하다(260724, PR #78).
- **표시 라벨과 코드/문서의 내부 기술 용어는 의도적으로 분리해도 된다.** 사용자 노출 텍스트를 활동→액티비티, 장소→다이닝으로 바꾸면서도 DB 테이블·라우트·변수명·이 핸드오프 문서의 서술 용어는 전부 기존 활동/장소를 유지했다. 표시와 구현이 다른 이름을 쓰는 게 불일치가 아니라, 리네임 범위를 표시 레이어로 정확히 좁힌 결과다(260724, PR #80).
- **카드 정보 줄처럼 "타입별로 다른 규칙"이 처음엔 의도였어도, 실사용에서 한쪽만 빈 슬롯이 반복되면 재검토 대상이다.** 다이닝 카드가 memo 고정 표시였던 건 260707 v2 당시 "place는 제목에 장소명이 들어가 위치가 중복 정보"라는 근거가 있었지만, 메모 없는 다이닝 카드는 정보 줄이 항상 비어 있는 실사용 문제가 남아 있었다. 활동 카드와 동일한 fallback으로 대칭화해 해소했다 — "통일이 항상 정답은 아니다"(PR #54 교훈)와 모순되지 않는다. 그때는 우선순위 로직 자체가 타입별로 달라도 되는 이유가 있었고, 이번엔 "빈 슬롯 방치"가 실제 결함이었다는 차이다(260725, PR #82).
- **폼·상세의 필드 순서 원칙(§10-J)과 위저드의 단계 순서는 서로 다른 자유도를 가진다.** 실내/실외를 폼에서는 "카테고리 바로 다음"에 두었지만(카테고리에서 분리된 속성이라는 계보), 추천 위저드에서는 카테고리보다 뒤(시간대 다음)에 배치했다 — 폼은 등록 정보의 논리적 계보를, 위저드는 사용자가 조건을 좁혀가는 흐름과 "무엇을 할지(카테고리)"·"조건(실내/실외)" 축 분리를 우선한다. 같은 필드라도 화면 성격이 다르면 순서 원칙도 따로 정할 수 있다(260727, PR #83).
- **어드바이저가 만든 목업의 임의 비율을 "실측 기준"처럼 서술하지 않는다.** 목업 위젯에서 눈대중으로 잡은 크기(26px/150px)를 "패스코드 화면과 동일 비율"이라고 라벨링했다가, 사용자가 "그 기준이 뭐냐"고 되물어 재검토한 사례. 목업은 방향 확인용 스케치이지 실측값의 근거가 될 수 없다 — 실제 코드 값(고정 px)과 목업 비율을 섞어서 마치 하나의 계산된 기준처럼 제시하면 안 된다(260727, PR #87).
- **"화면 폭 대비 비율"과 "고정 픽셀값"은 다른 종류의 기준이며, 임의로 섞어 쓰면 안된다.** 패스코드 화면 하트는 유동폭 레이아웃 위의 고정 48px이지, 화면 폭 대비 %가 아니다. 반면 앱 아이콘은 고정 정사각 캔버스(192/512px)라 "박스가 캔버스의 몇 %를 차지하는가"라는, 원본에는 없던 새로운 기준을 별도로 정해야 한다. 재사용 가능한 건 "하트 모양이 자기 박스 안에서 채우는 비율"(고정값, 그대로 이식 가능)이지, "박스가 전체 화면에서 차지하는 비율"(원본엔 존재하지 않는 개념)이 아니다(260727, PR #87).
- **PWA 스플래시는 플랫폼별로 완전히 다른 메커니즘이다.** Android/Chrome은 manifest.json 기반 자동 생성, iOS(Safari 포함 전 브라우저, WebKit 엔진 공유 의무)는 별도 정적 이미지 세트가 필요해 manifest만으로는 반영되지 않는다. "스플래시에 OO을 추가해달라"는 요청은 반드시 대상 플랫폼부터 확인한다(260727, PR #87).
- **위저드 결과처럼 셔플/난수가 섞인 데이터는 "조건 재조회"로 되돌리기(복원)를 대체할 수 없다.** URL에 조건만 저장하고 뒤로가기 시 같은 조건으로 재조회하면, 조회 로직 자체가 결정적(deterministic)이지 않은 한(`pickTopWithShuffle`처럼 매번 셔플) 사용자가 보던 것과 다른 결과가 나올 수 있다. "뒤로가기=복귀"가 성립하려면 조건이 아니라 실제 결과 데이터(응답 payload)를 캐싱해 그대로 복원해야 하며, 사용자가 능동적으로 요청하는 재조회("다른 추천 보기")와는 구분해서 처리한다(260728, PR #89).
- **뒤로가기 경로와 버튼 클릭 경로는 같은 상태 전이를 만들어야 한다.** 위저드 "이전" 버튼은 최신 React state를 읽어 push하는 반면, 브라우저 popstate는 그 단계에 처음 진입했을 때 고정된(선택 전) 히스토리 엔트리를 읽어 서로 다른 화면이 나타났다. 단계형 UI에서 히스토리를 URL에 반영할 때는, 값이 바뀔 때마다 "현재 머무르고 있는" 엔트리를 `replaceState`로 갱신해둬야 어느 경로로 돌아와도 동일한 상태가 보장된다(260728, PR #88).
- **네비게이션 라벨 규칙(§13)을 세운 뒤에는, 규칙 확정 이전부터 있던 유사 버튼들도 한 번은 대조해야 규칙의 완결성이 확인된다.** 다만 대조 결과가 전부 "이미 부합" 또는 "성격이 달라 범위 밖"으로 나오는 것도 정상적인 결과다 — 규칙에 없는 케이스를 찾지 못했다고 진단이 실패한 게 아니라, 오히려 규칙 설계 시점에 이미 예외 케이스를 잘 갈라놨다는 확인이다. 백로그 항목은 "코드를 고쳐야 완료"가 아니라 "실측/대조로 판정이 나면 완료"다(260728, 그룹4 종결 사례).
- **레이아웃 폭 차이는 뷰포트를 하나만 확인하면 숨은 divergence를 놓친다.** 그룹3 카드 그리드 백로그가 "PC 렌더 폭 267px로 완전 동일"이라고만 적어뒀던 건 260710 진단이 데스크탑만 봤기 때문 — 260730 재실측(Playwright)에서 640~900px 2열 구간에 최대 140px 차이가 있음을 추가로 확인했다. 다만 이 차이 자체가 곧 버그는 아니다: `/list`(전체 목록, 트랙을 채움)와 추천 결과(소수 큐레이션 갤러리, 고정폭+가운데 정렬)는 화면 성격이 달라 폭 로직이 갈려도 되는 사례였고, 사용자 확인으로 의도된 예외 확정. "차이를 더 넓게 실측하는 것"과 "차이가 나면 무조건 통합한다"는 별개 판단이다(260730).
- **백로그가 스스로 정해둔 수렴 트리거는 실측으로 재확인해야 발동 여부를 알 수 있다.** SKILL §8이 "정보 뱃지 케이스 2~3개 누적 시 검토"라고 못박아 놨어도, 그 사이 `.visitedTag`가 추가돼 트리거를 충족했는지는 문서만 봐서는 알 수 없었다 — 코드를 grep해 실제 후보 수(`mealBadge`/`visitedTag`/`filterCount`)를 세어야 판단 가능했다. 트리거가 충족돼도 무조건 전면 토큰화(`--s-space-*`)로 가지 않고, 트리거가 가리키는 좁은 범위(정보 뱃지 padding)만 토큰화하는 것으로 스코프를 지켰다(260730).
- **색 위계와 높이 위계는 서로 독립적인 축이다.** 액션 버튼을 "Primary(단색)만 특별하다"는 전제로 진단하면 outline·ghost 버튼의 높이 불일치를 놓친다. 색(중요도·성격 구분)과 높이(Tier A 40px/Tier B 36px, 화면 수준 핵심 액션 vs 인라인 보조 액션)를 별개 질문으로 분리해 전수조사해야, 같은 Tier인데 색만 다른 버튼들이 실제로는 이미 정렬돼 있다는 것도, 진짜 예외(48px 4곳)도 정확히 갈린다(260731, Primary·그 외 액션 버튼 전수조사 2회·PR #106).
- **`@capacitor/assets`는 플랫폼별로 아이콘 배경 처리 경로가 다르다.** iOS는 `icon-background.png`를 무시하고 `--iconBackgroundColor` CLI 플래그에서만 배경색을 받는 반면, Android는 `icon-background.png`를 `generateAdaptiveIconBackground()`로 직접 처리해 정상 반영된다. iOS 아이콘을 재생성할 때는 반드시 `--iconBackgroundColor '#f5f3ff'`를 플래그에 명시한다(260805, `chore/capacitor-init`).
- **네이티브 앱 아이콘의 여백 기준은 원본 에셋("하트가 자기 박스 안에서 채우는 비율")을 이식한다.** 원본이 없는 개념("박스가 화면에서 차지하는 비율")을 새로 만들지 않는다. PWA 아이콘(`public/icon-512.png`)의 픽셀 바운딩박스로 측정한 실제 여백 비율을 SVG viewBox에 역산 반영하면 시각 일관성을 유지할 수 있다(260805).
- **`main`으로의 머지는 squash 전용이지만, `chore/capacitor-init`처럼 오래 사는 스테이징 브랜치로의 머지는 ff-only를 우선한다.** §3 "머지 표준 프롬프트"의 squash-only 규칙은 `main` 대상 머지 얘기다. 이번 세션에서 `chore/capacitor-init`에 여러 하위 브랜치(PR #112·#113·#115·#116)를 합칠 때는 사용자가 매번 "fast-forward 가능하면 --ff-only로, 안 되면 squash로"를 명시했고, 실제로 로컬 워킹트리에 다른 미커밋 변경사항이 있으면 `git merge --ff-only`가 그 파일과 충돌해 실패할 수 있으므로(같은 파일을 건드리는 경우) 머지 전 `git status`로 워킹트리 상태부터 확인해야 한다(260811).
- **로컬 소스를 고쳤어도 실기기가 그 브랜치의 배포본을 가리키지 않으면 수정이 반영되지 않는다.** `capacitor.config.ts`의 `server.url`이 프로덕션(Vercel `main` 배포)을 가리키는 구조에서는, `chore/capacitor-init`에만 존재하고 `main`에 아직 없는 웹 CSS 수정은 실기기 테스트에 전혀 반영되지 않는다. "고쳤는데 실기기에서 여전히 재현된다"는 증상이 나오면, 코드 수정 자체보다 그 수정이 실제로 도달하는 배포 소스가 맞는지부터 확인한다(260810, `d3f6be9`→PR #117 사례).
- **네이티브 레벨 방어적 수정을 미리 준비해뒀더라도, 실측으로 더 단순한 원인(배포 갭)이 확인되면 적용하지 않고 폐기하는 게 맞다.** WKWebView 배경색을 다크모드 대응으로 바꾸는 `BootBridgeViewController`를 미리 구현해뒀지만, 그 수정을 뺀 채로도 문제가 재현되지 않는 걸 150프레임 실측으로 확인한 뒤 커밋하지 않고 버렸다. "혹시 몰라 넣어둔다"보다 실측 결과를 따르는 게 코드베이스를 더 단순하게 유지한다(260811).
- **이미지 픽셀 스캔과 라이브 CSS 박스값(`gap`/`width`)을 직접 비교하면 존재하지 않는 불일치를 버그로 오판할 수 있다.** 스플래시 이미지의 하트-타이틀 간격을 픽셀로 측정해 CSS `gap:8px`/`heart:48px`로 계산한 "라이브 비율"과 비교했더니 크게 어긋나 보였지만, 실제로는 SVG 뷰박스 여백(하트가 48px 박스를 안 채움)과 `line-height`의 글자 위 여백(ascent) 때문에 라이브 페이지 자체도 픽셀로 재보면 이미지와 비슷한 비율이 나왔다. **같은 측정 방식(둘 다 픽셀 스캔, 또는 둘 다 박스값)으로 비교해야** 진짜 차이인지 측정 기준 차이인지 가릴 수 있다(260812).
- **iOS AppIcon의 다크/틴트 어피어런스 variant는 `Contents.json` 선언만으로는 최종 빌드에 남지 않는다.** `ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS` 빌드 세팅이 없으면 Xcode가 컴파일된 `Assets.car`에서 조용히 제거한다(`xcrun assetutil --info`로 rendition 존재 확인 가능). 게다가 이 세팅을 넣어도 **홈 화면에 실제로 다크 아이콘이 뜨는지는 별도로 iOS 18+ "홈 화면 아이콘 모양" 사용자 Settings 토글에 달려 있다** — 시스템 다크모드와 독립적이라 앱 코드로 강제할 수 없다(260811, PR #116).
- **스키마 전환기에는 옛 단일 출처를 지우지 말고 동결 백업으로 남긴다.** `app_config`(옛 단일 워크스페이스 설정)를 `couples`/`users`로 전환하면서 테이블 자체를 삭제하지 않았다 — 앱 코드가 더는 읽지도 쓰지도 않지만, 전환에 문제가 생겼을 때 되돌아볼 수 있는 스냅샷이 DB에 그대로 남는다. "이제 안 쓰니 지운다"보다 "당분간은 동결해 둔다"가 되돌릴 수 없는 전환의 안전판이다(260907, PR #119).
- **FK 제약(`on delete restrict`)은 미래 기능에게 명시적 처리를 강제하는 장치로 미리 걸어둘 수 있다.** 012에서 `activities`/`places`/`recommendations_log`에 `couple_id`를 restrict로 건 이유가 주석에 "커플 삭제 기능을 만들 때 명시적으로 데이터를 먼저 처리하도록 강제"였고, 실제로 두 달 뒤 계정 삭제 PR(#125)이 그 강제를 그대로 따라 삭제 순서를 결정했다. 제약을 지금 안 쓰는 기능을 위해 미리 걸어두는 것과, 그 근거를 주석으로 남겨 미래의 구현자가 "왜 restrict인가"를 다시 추론하지 않게 하는 것은 같은 값어치다(260904→260911, PR #118→#125).
- **소유권 미일치 응답은 403이 아니라 404여야 존재 열거를 막는다.** "그 id는 있지만 네 것이 아니다"(403)는 id를 무작위 대입해 다른 커플 데이터의 존재 자체를 확인하는 통로가 된다. 없는 행과 남의 행을 호출자 입장에서 구별 불가능하게 만들어야 진짜 격리다 — 상태 코드 하나가 격리 로직의 은닉성을 좌우할 수 있다(260907, PR #120).
- **테이블 설계 시점의 "이 필드는 대상에서 뺀다"는 판단도 나중에 예외가 하나 생길 수 있다.** 012에서 `email_tokens`를 `couple_id` 격리 대상에서 뺀 이유("이메일로만 대상을 식별")는 `verify_email`/`reset_passcode`/`change_email` 세 목적에는 지금도 맞지만, `invite_partner`는 발송 시점에 `target_email`이 아직 `users`에 없어(있으면 초대를 막음) 그 경로로 커플을 유도할 수 없는 유일한 예외였다(015, PR #123). 전역 규칙을 세울 때 "왜 이 규칙이 맞는가"의 근거를 적어두면, 나중에 그 근거가 깨지는 특정 사례 하나만 정확히 골라 예외를 둘 수 있다.
- **세션이 "인증됐는가"와 "누구로 인증됐는가"는 서로 다른 질문이고, 후자가 비어 있으면 표시 계층에서는 절대 못 고친다.** 파트너 화면이 초대받은 사람에게 자기 이메일을 "파트너"로 보여준 버그의 원인은 화면 코드가 아니라 `pickSessionUser`가 애초에 "패스코드를 누가 입력했는지" 판정할 근거가 없었던 것 — 커플 공유 패스코드 구조상 세션 발급 시점에 이미 주체가 불확실했다. 증상이 특정 화면에서만 보여도, 근본 원인이 그 화면보다 앞단(세션 발급)에 있을 가능성을 먼저 배제해야 한다(260922, PR #127).
- **세션 TTL과 별개의 장기 기억이 필요하면 세션 쿠키를 늘리지 말고 독립된 서명 쿠키를 추가한다.** "이 기기는 두 파트너 중 누구인가"를 세션(30일) 안에 넣으면 세션 만료마다 판정이 사라진다. `deviceUser.ts`처럼 1년짜리 별도 쿠키로 분리하면 세션이 갈아치워져도 기기 수준의 기억은 유지되면서, 로그아웃·계정 삭제처럼 "이 기기의 기억 자체를 끊어야 하는" 이벤트에서는 독립적으로 삭제할 수 있다(260922, PR #127).
- **다크모드에서 낮은 채도가 항상 "차분함"으로 읽히지 않는다 — 라이트와 정반대로 카드보다 튀어야 하는 요소는 채도를 카드보다 낮추면 안 된다.** 파트너 초대 배너를 라이트에선 카드(무채색)보다 채도 100%로 튀게 만들고, 다크에서도 같은 논리(카드보다 튀어야 함)를 적용해야 했는데 실제 값은 카드(S35%)보다 낮은 S28%/22%였다 — 명도 방향이 반대라는 일반 원칙(§20 기존 항목)을 실제 값에 적용하지 않고 다크값을 라이트와 별개로 눈대중 지정하면 이런 역전이 생긴다(260911, PR #126).
- **Supabase SQL Editor의 검증 블록은 `VALUES`+집계 서브쿼리 조합을 릴레이션으로 잘못 해석할 수 있다.** `select string_agg(t,', ') into missing from (values (...)) as v(t) where not exists(...)` 패턴이 `missing`을 존재하지 않는 릴레이션으로 읽어 `42P01`로 실패했다(012 첫 적용). 여러 대상을 한 번에 모아 보고하려는 검증 SQL은 변수 없는 개별 `if not exists (...) then raise exception` 검사로 쪼개는 편이 SQL Editor 호환성이 높다. 로컬 Postgres가 없어 사전 검증이 불가능한 이 프로젝트에서는 이런 구문 함정이 라이브 DB에서 처음 드러나므로, 실패해도 트랜잭션 전체가 롤백되는지(부분 적용 없음)를 항상 먼저 확인한다(260904, PR #118).
- **메뉴 항목 라벨은 "지금 이 항목이 가리키는 대상의 식별자 표시 자리"가 아니라 "눌렀을 때 가는 화면의 이름"일 수 있다.** 홈 메뉴의 "파트너" 항목을 닉네임/이메일 폴백(좁은 공간 표시 정책)으로 바꿨다가, 사용자 피드백으로 그게 상세 화면(`/partner/info`) 진입 버튼명이었을 뿐 식별자를 보여주는 자리가 아니었다는 걸 확인하고 되돌렸다. "이 텍스트가 무엇을 표시하는가"를 코드만 보고 판단하지 말고, 그 UI 요소의 원래 역할(내비게이션 라벨 vs 데이터 표시)을 먼저 확인해야 한다(261012, PR #128).
- **고정 크기 아이콘 버튼을 텍스트 한 줄 옆에 flex 형제로 두면, 그 행 전체가 버튼 높이로 늘어난다.** 36px `editGhostBtn`을 닉네임 값 옆에 나란히 두자 텍스트 한 줄(~20px)보다 큰 버튼 높이 때문에 그 행이 늘어나 다음 행과의 간격이 "유독 넓어" 보이는 문제가 생겼다. `DetailBlock`의 카드 모서리 펜슬이 애초에 absolute인 이유도 같다 — 버튼을 행의 레이아웃 흐름에서 완전히 빼면(absolute + 세로 중앙 정렬) 행 높이는 텍스트에만 좌우되고, 아이콘 크기도 더 작은 티어(`mapActionBtn` 28px)로 낮춰 과한 느낌을 줄일 수 있다(261012, PR #128).
- **헤더 없는 카드에서는 각 행의 자체 padding-top이 카드 padding과 중첩돼 첫 행 위쪽만 유독 넓어 보인다.** `DetailRow`/`sheetRow` 패턴은 헤더가 있는 카드(상세 화면 등)를 전제로 모든 행에 동일한 padding-top을 주는데, 헤더가 없는 카드(`/account`·`/partner/info`)에서는 카드의 `py` padding과 첫 행의 padding-top이 겹쳐 상단 여백만 하단보다 눈에 띄게 넓어진다. 공유 컴포넌트의 padding을 건드리지 않고, 래퍼에 `[&>*:first-child]:!pt-0`로 첫 자식만 되돌리는 쪽이 다른 사용처에 영향을 주지 않는 안전한 국소 수정이다(261012, PR #128).
- **텍스트 주변의 이상한 시각 효과가 항상 우리 CSS 때문은 아니다 — OS/브라우저가 그리는 경우가 있다.** 이메일 텍스트의 밑줄이 줄바꿈 경계에서 끊겨 보이는 문제의 원인은 우리 스타일시트가 아니라 iOS Safari의 자동 데이터 감지(이메일을 인식해 자동으로 밑줄+링크화)였다. Next.js의 `metadata.formatDetection: { email: false }`로 그 감지 자체를 끄는 게 해법이었다 — CSS를 뒤지기 전에 "이 효과가 우리가 그린 것인가"부터 확인한다(261012, PR #128).
- **실 데이터가 있는 계정으로 테스트할 때는, 이전 라운드의 상태를 기억이 아니라 현재 값 조회로 확인한다.** 테스트 스크립트의 정리(닉네임 초기화) 단계가 "지난 라운드에 null로 리셋했으니 지금도 비어있을 것"이라고 가정했다가, 그 사이 사용자가 실제로 설정해둔 닉네임을 덮어썼다. 같은 실 계정을 여러 세션·여러 라운드에 걸쳐 반복 테스트할 때는 매번 쓰기 전에 현재 값을 읽어 확인해야 한다(261012, PR #128).
- **민감한 자동화(세션 토큰 직접 발급 등)는 안전장치가 막아줄 수 있고, 그건 우회할 대상이 아니라 정상 경로로 돌아가라는 신호다.** 로그인 테스트를 빠르게 하려고 `iron-session`으로 세션 쿠키를 직접 생성해 로그인을 우회하려 했으나 Claude Code의 credential-materialization 차단에 막혔다. 이런 차단은 의도된 가드레일이므로 우회 방법을 찾지 않고, 패스코드를 물어 정상 로그인 플로우로 테스트를 진행했다(261012, PR #128).
- **머지 커맨드의 플래그는 실행 직전에 다시 확인한다.** squash-only 규칙이 이미 §20에 명문화돼 있었는데도 `gh pr merge --merge`를 실행해 `main`에 머지 커밋 + 개별 커밋 6개가 그대로 들어갔다(PR #128, `238d3de`). 규칙이 문서에 있다는 사실이 실행 시점의 실수를 막아주지 않으므로, 머지류 명령은 실행 전 플래그를 한 번 더 눈으로 확인한다. 사후 발견 시에도 이미 배포된 `main`을 force-push로 되돌리는 것이 원래 실수보다 더 위험할 수 있으므로, 고치는 것 자체가 항상 정답은 아니다(261012, PR #128).
- **로딩 버튼의 흐림은 문서화된 원칙이 아니라 shadcn 기본값이 퍼진 관례였다.** 저장 중 버튼이 흐려지는 동작은 공용 `Button`의 disabled 스타일이 그대로 번진 결과였고, 어디에도 규칙으로 적혀 있지 않았다. 이 버튼 하나만 따로 바꾸면 다른 로딩 버튼과 통일성이 깨지므로, 고치기 전에 전수 조사로 현황부터 확인한다(비슷한 액션군 전수 진단 항목과 같은 방법, PR #129·#130).
- **Chromium 지표는 iOS 잔상 판정을 대체하지 못한다.** Playwright 프레임 샘플링에서 취소 버튼 이동은 첫 프레임에 끝났고 애니메이션 수도 0이었지만, 그 수치만으로 iOS 합성 잔상이 사라졌다고 말할 수는 없다. e2e는 회귀를 막는 장치이고 판정 기준은 실기기 확인이다. 같은 규칙을 다른 화면에 옮길 때도 실기기 확인 여부를 기록해 둔다(PR #129~#131).
- **"뒤로가기가 엉뚱한 곳을 가리킨다"는 증상은 화면이 아니라 진입 지점 전수 조사로 푼다.** 복사하기 한 곳의 문제로 보였지만 "진입 지점 × returnTo 전달 여부 × 도착 화면 상단 버튼" 표를 만들자 같은 누락이 추천 0건 "추가하기"와 홈 FAB에도 있었다. 한 지점을 고치기 전에 같은 목적지로 들어오는 지점을 전부 나열한다(PR #132).
- **문서의 "범위 제외"는 설계 결정이 아니다.** "복사하기는 `returnTo` 배선에서 제외, 기존 동작 유지"라고 적혀 있었는데, 이는 그 PR의 범위 메모였을 뿐 "홈으로가 맞다"는 결정이 아니었다. 의도 여부를 물을 때는 커밋·문서에 결정 근거가 있는지부터 보고, 없으면 의도가 아니라 미해결로 취급한다. 범위 제외를 적을 때도 "의도"인지 "이번엔 안 함"인지 구분해 쓴다(PR #132).
- **허용 목록에 동적 경로 패턴을 넣을 땐 같은 레벨의 정적 라우트부터 확인한다.** 상세 패턴 `/activities/[id]`가 `/activities/new`도 id처럼 매칭했다(실제 호출 지점에선 발생하지 않았지만 의미가 틀림). 정적 라우트가 id가 될 수 없다는 점을 근거로 `(?!new$)`로 제외하고 단위 테스트로 고정했다(PR #132).
- **`tsc --noEmit`과 vitest 통과는 `npm run lint` 통과가 아니다.** 쓰지 않는 import를 남긴 채 푸시해 CI Lint가 실패했고(Vercel 빌드도 같이 실패) 로컬에선 잡히지 않았다. 푸시 전에 `npm run lint`까지 돌린다(PR #132).
- **하나의 검증 함수를 화면별로 쪼개지 말고 확장한다.** 신규 등록 전용 검증(`getSafeNewReturnTo`)을 먼저 만들었다가, 상세도 같은 값을 받아야 해서 `getSafeListReturnTo` 하나로 합쳤다. 라벨 판별도 `getReturnLabel` 하나로 모았다. 목적지를 하나 늘릴 때 고칠 곳이 한 군데여야 화면 간 불일치가 다시 생기지 않는다(PR #132).
- **메뉴 형태는 "선택지가 여러 개"라는 신호다 — 항목이 하나뿐이면 메뉴를 두지 말고 단독 버튼으로 꺼낸다.** 상세 우상단 ⋮ 메뉴가 복사하기 하나뿐이어서 신호가 거짓이었고, 그 자리가 필요해진 시점(고정 홈 버튼)에야 드러났다. 항목이 하나로 줄어든 메뉴는 그때 바로 정리한다(261013, PR #133).
- **같은 CSS 클래스를 쓴다고 "통일됐다"고 보고하지 않는다 — 배치 방식·간격·끝 기준까지 표로 비교한다.** 연필·복사하기(카드 모서리 absolute, 고정 right)와 지도·▾(행 flex 흐름, 카드 패딩 기준)는 둘 다 `mapActionBtn`이지만 오른쪽 끝이 모바일 2px, 데스크탑 6px 어긋났다. 아이콘 버튼 정합성은 "클래스·크기·배치 방식·간격·오른쪽/위쪽 끝 기준" 열로 사용처 전부를 나란히 놓고 판단한다(261013, PR #133).
- **카드 모서리 아이콘은 박스 좌표가 아니라 글리프 기준으로 대칭을 맞춘다.** 28px 박스 안 글리프는 6px 안쪽에 있어, 박스를 카드 패딩에 맞추면 글리프 간격은 위쪽 24px·오른쪽 26~30px로 어긋나 "모서리에서 상하는 좁고 좌우는 넓어" 보인다. 위·오른쪽 글리프 간격을 같게 하되, 인접 텍스트 줄(뱃지 줄 약 22px)의 세로 중심에도 놓이도록 박스 위치를 정하고(`카드 패딩 − 3px`), 위치는 고정 px가 아니라 카드 패딩(`px-5 lg:px-6`)에 연동한다. 세 목표(모서리 대칭·줄 중심·같은 열)가 충돌하면 수치 표로 trade-off를 보여 주고 고른다. 같은 열이어야 하는 이웃(`MapLink`)은 작은 음수 마진으로 맞춰도 된다 — "건드리지 말 것"은 그 작업의 범위 제약이지 설계 원칙이 아니다(261013, PR #133).
- **`mapActionBtn`(28px)은 탭 영역이 44px 권장보다 작은 걸 알고 수용한 트레이드오프다(261013: 헤더 40px·카드 ⋮ 36px도 같은 논리로 여백 비율에 맞춰 줄임 — 44px는 권장일 뿐 의무가 아님).** 글리프 간격을 좁히려고 박스를 줄이는 대신 탭 영역을 포기한 것이므로(위 "아이콘 간격은 박스가 아니라 내부 여백이 지배한다"), 보이지 않는 패딩 등 보완은 미리 넣지 않는다. 사용자가 실제로 누르기 불편하다는 신호를 줄 때 전체 사용처(`MapLink`·닉네임 연필·상세 연필·복사하기)를 한꺼번에 재검토한다. 일부만 고치면 다시 어긋난다(261013, PR #133).
- **"목적지가 같으면 중복이니 지운다"는 기능 기준이고, 좌/우 위치가 사용자에게 주는 약속은 다른 기준이다.** PR #134에서 좌측 뒤로가기의 목적지가 `/`면 우측 홈 아이콘과 중복이라며 좌측 "홈으로" 링크를 지웠지만, 이는 화면마다 좌측 링크가 있다·없다로 갈려 "좌측을 누르면 항상 이전 화면, 우측을 누르면 항상 홈"이라는 위치 의미를 깼다. PR #136에서 복원하고 SKILL §13을 "각자 위치 기준으로 항상 존재, 목적지 중복 허용"으로 바꿨다. 중복 제거 규칙을 세울 땐 제거 후 화면마다 슬롯이 비는지(위치 일관성)를 같이 본다. 원칙을 번복하면 이전 서술(SKILL·CHANGELOG)이 stale로 남지 않도록 같은 PR에서 고치고 번복 근거를 남긴다. 처음부터 PR을 나눠 둔 덕에 되돌리기가 PR 하나로 끝났다(261013, PR #134→#136).
- **조건부 렌더 슬롯에 `??` 폴백을 걸지 않는다 — `cond && <X/>`는 `false`를 낳아 `??`가 동작하지 않는다.** `TopBar`가 `children ?? <span />`로 빈 슬롯을 채워 `justify-between`으로 홈 아이콘을 우측에 두었는데, 위저드 1단계는 자식이 `false`라 폴백이 안 돼 홈 아이콘이 좌측으로 쏠렸다. "항상 우측 고정"은 빈 슬롯 채우기가 아니라 위치 속성(`ml-auto`)으로 구조적으로 보장한다. 고정 위치 요소가 주변 슬롯 상태에 의존하면 안 된다는 점은, 슬롯 상태별(1단계·2단계) 화면을 직접 열어 본 뒤에야 드러났다(261013, PR #134 후속).
- **새 요소를 기존 화면에 추가하면, 이전엔 한 화면에 같이 보이지 않던 두 계열이 처음 나란히 놓여 기존 토큰 차이가 이질감으로 드러난다.** 홈 아이콘(`headerNavBtn`, `--s-sub`)이 상세·계정에 들어오자 연필·복사하기(`mapActionBtn`, `--s-faint`)와 색·굵기 차이가 처음 보였다. 진단은 세 가지만 물으면 된다: ① 두 클래스의 실제 computed 색·stroke ② SKILL이 그 차이를 원칙으로 문서화했는가(없었다) ③ 이전에도 한 화면에 함께 보인 적이 있는가(없었다 → 이번 PR이 만든 신규 이질감). 비교·적용은 두 계열을 항상 같이 한다(261013, PR #135).
- **같은 `stroke-width`여도 글리프 크기가 다르면 실제 선 굵기가 다르다.** lucide는 24px viewBox 기준이라 선 굵기 ≈ 글리프 px × stroke / 24다. 22px/stroke 2 = 약 1.83px, 16px/stroke 2 = 약 1.33px로 헤더 아이콘이 카드 아이콘보다 1.4배 굵게 그려져, 색을 맞춰도 투박하게 읽혔다. 크기가 다른 아이콘 계열의 굵기는 stroke 숫자가 아니라 환산한 px로 비교한다. 색을 연하게 하고 두께만 어중간히 줄이는 것보다 "선은 가늘게, 색은 선명하게"가 깔끔했다(후보 중 ink 100%는 제목과 같은 진하기라 "텍스트"처럼 읽혀 기각, 그 사이 ink 50%+sub 50%·stroke 1.25 확정)(261013, PR #135).
- **다크 모드는 라이트와 같은 비율을 그대로 쓰지 말고 렌더로 비교해 정한다 — 대비 수치가 같아도 인상이 같지 않다.** 어두운 면 위의 가는 밝은 선은 같은 색이라도 밝고 굵게 번져 보인다. 라이트 ink50/sub50(대비 약 9.8:1)과 다크 같은 비율(약 10.2:1)은 대비가 거의 같았지만 다크는 제목과 같은 "텍스트"처럼 읽혔고, 렌더 비교(50/30/15%)로 ink30/sub70(약 8.6:1)을 골랐다. 대비 수치는 필요조건일 뿐 확정 근거가 아니다. "다크값을 라이트와 별개로 눈대중 지정하면 역전이 생긴다"(PR #126)의 반대편 사례이기도 하다 — 기계적으로 같은 비율도 정답이 아니므로 비교 캡처로 확정한다(261013, PR #135).
- **한 계열이 공통 속성을 클래스마다 따로 선언하고 Tailwind 유틸까지 섞여 있으면 통일은 단일 공통 블록으로 한다.** 네 클래스의 색이 각자의 규칙과 `dialog.tsx`의 Tailwind 유틸(`text-[color:var(--s-faint)]`)에 흩어져 있었고, module 클래스와 유틸은 specificity가 같아 순서 의존이다. 기본 색·stroke는 `screens.module.css` 맨 아래 공통 블록(선택자 목록) 한 곳에서만 선언하고 각 클래스는 hover/focus 같은 더 높은 specificity 상태 규칙만 갖는다. 새 유틸 아이콘 버튼은 그 선택자 목록에 추가한다.
- **통일 대상은 문서에 적힌 사용처가 아니라 코드를 grep해 전수 확인한다.** SKILL에는 `.iconBtn` 사용처가 "⋮케밥·로그아웃"으로 적혀 있었지만 코드에는 카드 ⋮ 하나뿐이었고(로그아웃은 햄버거 메뉴 항목), 반대로 문서의 통일 목록에 없던 다이얼로그 X(`.dialogCloseBtn`)가 빠져 있었다. 클래스별 사용처를 코드에서 세어 "이번 범위에 들어오는 것·밖인 것(폼 요소 안 아이콘 등)"을 구분해 사용자에게 보여 주고 확정받는다(261013, PR #135).
- **디자인 후보 비교는 코드 변경 없이 CSS만 덮어써 캡처한다.** Playwright `addStyleTag`로 후보 CSS를 얹어 라이트/다크·화면별 캡처를 만들고, 합의된 안만 반영한다. 한 번에 한 변수(색 또는 두께)만 바꾸고 함께 가야 하는 계열(헤더+카드)은 항상 같이 바꾼다. 비교 환경에 필요한 변경이 아직 머지되지 않은 PR에 있으면 임시 worktree로 그 브랜치를 빌드해 쓴다. 눈으로 본 인상은 "관찰"로만 적고 선택은 사용자에게 맡긴다(261013, PR #135).
- **DB를 읽는 서버 컴포넌트 화면의 E2E는 mocked 프로젝트가 아니라 DB 스펙(`e2e/db/`)에 둔다.** `/account`·`/account/delete`·`/partner`는 더미 커플 세션으로는 스텁에 행이 없어 리다이렉트돼 테스트가 실패했고, 스텁 상태가 프로세스 하나에 공유되므로 DB 스펙은 한 파일에 모은다는 `playwright.config.ts`의 규칙을 따라 `isolation.spec.ts`에 넣었다(261013, PR #136).
- **검증 명령은 `&&`로 이어 실패하면 커밋이 막히게 한다.** `lint; test; playwright; ... ; git commit`으로 `;`를 쓰는 바람에 E2E 2건이 실패한 채 커밋했다(푸시 전이라 amend로 수습). "tsc/vitest 통과는 lint 통과가 아니다"(PR #132)처럼 일부 검증 통과가 전체 통과가 아니며, 출력의 실패 표시(✘)를 확인한 뒤에야 커밋한다(261013, PR #136).
- **같은 규칙을 모든 맥락에 일괄 적용하지 말고, 적용해 나란히 캡처로 본 뒤 예외를 문서화한다.** 44px 박스 글리프를 22px로 통일하자 카드 ⋮가 제목·메타 옆에서 과하게 도드라졌다. 20px/22px를 같은 조건(라이트/다크×390/1280)으로 나란히 캡처해 사용자가 직접 20px를 골랐고, 규칙(44px=22px)은 유지한 채 카드 ⋮만 의도된 예외로 SKILL §7에 이유와 함께 남겼다. 숫자의 통일이 시각의 통일은 아니다 — "통일이 항상 정답은 아니다"(PR #54)와 같은 결이며, 이번엔 예외를 없애는 대신 규칙 옆에 근거를 붙였다(261013, PR #138).
- **아이콘 버튼의 "크게 느껴짐"은 평소 글리프가 아니라 hover/포커스 때 보이는 박스 면이 정한다.** 박스는 평소엔 보이지 않고 hover 면(박스 크기와 동일)이 가장 큰 덩어리다. 박스 크기는 글리프 대비 한쪽 여백 비율(28/16=0.375, 36/20=0.40, 40/22=0.41)로 정해 한 체계로 읽히게 하고, 크기별 경험적 값으로 흩어 두지 않는다(261013, PR #139).
- **44px 탭 타깃은 플랫폼 권장일 뿐 의무가 아니다 — 근거를 확인하고 정한다.** Apple HIG 44pt·Material 48dp·WCAG 2.5.5(AAA) 44px는 권장이고, 의무 수준인 WCAG 2.2 AA(2.5.8)의 하한은 24px이다. 이 앱은 사용자가 두 명이고 오탭 비용이 낮으며(카드 ⋮를 놓치면 상세로 이동, 삭제는 확인 다이얼로그) 28px를 이미 수용했다. 그래서 헤더 40px·카드 ⋮ 36px로 줄였다. 탭 영역 보완 패딩은 미리 넣지 않고 "누르기 불편하다"는 신호가 오면 일괄 재검토한다. 처음에 "접근성 근거가 있어 헤더는 예외"로 너무 무겁게 본 것은 과했다는 정정도 기록한다(261013, PR #139).
- **같은 크기의 박스를 줄일 때 "줄 전체가 같이 움직여도 되는 요소"와 "정렬 기준점인 요소"를 구분해 보정한다.** 헤더는 줄 높이가 버튼 높이를 따라가므로 40px가 되면 제목 이하가 4px 위로 올라오고 오른쪽 글리프가 2px 붙는데, 간격 규칙(`mt-6 lg:mt-8`)은 그대로라 보정하지 않았다. 카드 ⋮는 모서리·제목 줄에 정렬된 기준점이라 박스를 줄인 만큼 래퍼 오프셋(6→10px)을 올려 글리프 중심(29px)을 고정했다. 이 비대칭은 일관성 결함이 아니라 의도다(261013, PR #139).
- **인접 아이콘 쌍의 간격은 박스 gap이 아니라 글리프 "잉크" 간 거리로 비교한다.** 박스 gap이 같아도 아이콘 모양이 다르면 거리가 달라진다(박스 gap 0에서 연필·복사하기 13.5px / 지도·▾ 17.0px, ▾ 그림이 9×5px로 작아 여백이 크다). 네 아이콘 모두 박스 안 정중앙이라 한쪽으로 쏠린 것이 아니다. 측정은 4배율 캡처의 픽셀 열 분석(Playwright)으로 한다. 사용자 시각 피드백(연필·복사하기가 헤더 23.0px 옆에서 빡빡함)으로 28/16 인접 쌍은 gap 2px(15.5/19.0px)로 통일했고, `MapLink` gap 2px→0px 변경(PR #138)을 이력(#37, 36px 박스 기준의 의도된 값) 확인 뒤 되돌린 셈이다 — 의도된 값은 이력을 보고 바꾸고, 바꾸면 근거를 문서에 남긴다(261013, PR #138·#139).
- **상태 확인 출력은 `head`로 자르지 않는다.** `git status -sb | head -2`가 셋째 줄 `?? ios/`를 잘라 "ios/가 사라졌다"고 잘못 보고했다(실제로는 그대로 untracked). 일부만 본 출력으로 "없어졌다/사라졌다"를 단정하지 않고, 부재를 말하기 전에 전체 출력으로 재확인한다(261013).
- **`sed` 같은 텍스트 치환은 구문 오류로 조용히 실패할 수 있고, 실패해도 명령 체인이 이어지면 커밋까지 그대로 통과한다.** "현재 브랜치" 줄을 최신 PR/커밋으로 갱신하려던 `sed`가 실패했는데 확인 없이 커밋·머지돼, 문서에 옛 값이 남은 채 PR #142가 나갔다(PR #143으로 사후 정정, 261013). "검증 명령은 `&&`로 이어 실패하면 커밋이 막히게 한다"(PR #132·#136)와 같은 결이다 — 문서 치환도 실행 성공 여부가 아니라 치환 **결과**(`git diff` 또는 `grep`)를 직접 보고 커밋한다.

- **같은 작업 폴더를 여러 세션이 함께 쓰면 브랜치가 몰래 바뀐다 — 커밋 직전에 현재 브랜치를 확인하고, 동시 작업이 있으면 worktree 를 쓴다.** 정렬 작업 중 다른 세션이 `diag/pwa-splash-no-title` 로 checkout 해, 정렬 커밋이 진단 브랜치(머지 금지) 위에 만들어지고 `git push origin feat/...` 는 main 과 같은 빈 브랜치를 올렸다. Vercel 대기도 커밋에 상태가 없어 10분을 허비했다. 커밋 전 `git branch --show-current` 확인, 푸시 후 `git ls-remote` 로 원격 SHA 가 내 커밋인지 확인한다. 복구는 별도 worktree 에서 cherry-pick 후 일반 푸시(261120, PR #171). 이 규칙은 리포 루트 `CLAUDE.md` "동시 세션 안전 규칙"으로 승격(PR #172).

- **iOS PWA 스플래시는 시작 이미지(`apple-touch-startup-image`)만 쓴다 — 앱 안에 HTML 스플래시 레이어를 다시 넣지 말 것(261121, PR #176).** ① iOS 는 시작 이미지를 "홈 화면에 추가" 시점의 라이트/다크 모드로 고정한다 — `prefers-color-scheme` 로 두 벌을 나눠도 실행 시점 모드를 따르지 않으므로 기기당 한 장, 단일 색으로 만든다. ② HTML 스플래시를 시작 이미지와 같은 자리에 맞추는 것은 실패했다 — 다이내믹 아일랜드 실기기에서 `fixed; inset:0` 가운데 정렬은 약 30pt 아래, `(screen.height − innerHeight)/2` 보정을 넣으면 약 60pt 어긋났고 데스크톱 에뮬레이션에선 재현되지 않는다(원인 미측정). ③ 시작 이미지는 `node scripts/generate-pwa-splash.mjs` 로 `src/components/boot/pwaSplash.mjs` 의 마크업을 캡처해 만든다 — 색·기기를 바꾸면 재생성하고, 실기기 확인 전엔 기존 홈 화면 아이콘을 지우고 다시 추가해야 새 이미지가 보인다(iOS 가 추가 시점에 저장). 하트는 앱 아이콘 원본 그라데이션(`#a855f7→#ec4899`)이고 색값을 추정해 바꾸지 않는다.

- **worktree 를 리포 폴더 안(`.claude/worktrees/`)에 두면 `npm run lint` 가 상위 폴더의 `.eslintrc.json` 까지 읽어 `@next/next` 플러그인 충돌로 실행되지 않는다.** 코드 문제가 아니다. worktree 안에서는 `npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx,.js,.mjs src e2e <루트 설정 파일들>` 로 같은 범위를 돌리고, 최종 판정은 CI 린트로 한다. worktree 에는 `node_modules` 도 없어 `npm ci` 가 먼저 필요하다(261121, PR #177).

- **Android PWA 로딩 화면은 icon-512 하트(폭 20%)만 보여주는 것이 최종안이다 — Android 웹 스플래시 레이어는 검토 후 미채택(261121, PR #181 후속).** 하트+"Today Date" 가 함께 나오는 로딩 화면은 네이티브 앱(Capacitor) 단계에서 해결한다. ① 검토한 안: icon-512 를 하트 없는 단색(`#f5f3ff`)으로 바꿔 크롬 로딩 화면을 비우고, 바로 이어서 iPhone 시작 이미지와 같은 가운데 하트+"Today Date" 웹 레이어를 띄운다. ② 미채택 이유: 실행 대기 시간 대부분이 크롬 로딩 화면 구간이라, 웹 레이어는 찰나만 보이고 빈 화면만 길어진다. ③ 진단 근거(Chromium 소스, CHANGELOG 2026-11-21 v5): Android 12+ WebAPK 로딩 화면은 셸 `SplashUtilsForS` 가 제목 없이 아이콘만 240dp 로 그리고, manifest 아이콘은 크기로 나뉜다 — 홈 아이콘(목표 48dp)=icon-192, 로딩 화면(목표 128dp)=icon-512. 그래서 로딩 화면 하트 크기는 icon-512 안의 하트 비율로만 조정한다(20% → 화면 폭 약 12.5%). ④ icon-512 를 단색으로 바꾸면 PC 크롬 설치 아이콘이 빈 칸이 된다(256px 아이콘을 512 에서 줄여 만들고, 맥은 512 원본도 앱 아이콘에 씀). 384px 하트 아이콘을 더하면 갤럭시(밀도 2.6~3.0) 로딩 화면이 그것을 골라 하트가 다시 커지고, maskable 은 홈 아이콘·맥 아이콘까지 바꾼다 — 같은 시도를 반복하지 말 것. iPhone 의 하트+"Today Date" 화면은 웹 화면이 아니라 iOS 정적 시작 이미지다(위 PR #176 항목).

- **터치 눌림(`:active`)은 진입 트랜지션을 두지 않는다 — 누를 땐 즉시, 뗄 때만 천천히(261122, PR #183).** iOS 짧은 탭은 `:active` 가 수십~100ms 만 유지돼 140ms 트랜지션 + 작은 scale(0.96)로는 눈에 거의 안 보였다. 또 누른 요소가 곧바로 사라지는 화면(위저드 자동 전환)은 눌림 자체가 보일 틈이 없으므로 전환을 잠깐(150ms) 늦추고, 늦춘 만큼 생기는 연타·더블탭 누수(같은 자리에 렌더된 다음 단계 카드 선택)를 pointerdown 시각으로 함께 막아야 한다. 고정 대기 시간만 늘리는 방식은 피한다.

- **Sentry 이벤트가 0건이면 코드보다 먼저 Vercel 환경변수 등록을 본다 — `NEXT_PUBLIC_*` 는 빌드 시점에 주입되므로 변수를 추가한 뒤에는 캐시 없이 재배포해야 한다(261123, PR #192).** 첫 Preview 에서 이벤트가 0건이었던 원인은 `NEXT_PUBLIC_SENTRY_DSN`·`SENTRY_*` 미등록이었다(진단 응답의 `hasEnvDsn`·`initialized` 로 확인). ① Next 14 에는 `onRequestError` 가 없고 API 라우트는 catch 에서 오류를 삼키므로 `reportError`(`src/lib/observability.ts`)로 직접 보낸다. 의도한 409 는 `logError`(로그만). ② flush 없이 응답해도 Vercel 에서 이벤트가 도착함을 실측했다(Sentry 가 라우트 핸들러를 감싸 `waitUntil` 로 flush) — 추가 `waitUntil` 불필요. ③ withSentryConfig 는 Next 14 에서 `instrumentationHook` 을 자동으로 켠다. ④ 프로덕션 서버 컴포넌트 오류의 자동 수집은 미검증.

- **`reportError` 안에서 만든 Error 는 스택이 모두 같아 Sentry 가 서로 다른 지점의 오류를 한 이슈로 묶는다 — fingerprint 에 tag 를 넣는다(261123, PR #193).** 미리보기 쿼리 실패 4건이 개수 실패(서버 자동 수집) 이슈 TODAY-DATE-4 에 합쳐지고 제목이 마지막 이벤트로 바뀌었다. `reportError` 는 `fingerprint: ['{{ default }}', tag]` 를 지정한다(tag 는 `[GET /api/x]`·쿼리 이름). 또 서버 컴포넌트가 던진 오류는 서버에서 원래 메시지로 자동 수집되므로, 오류 경계의 클라이언트 `captureException` 은 `error.digest` 가 있으면 건너뛴다(`reportBoundaryError`) — 안 그러면 메시지가 가려진 중복 이슈가 생긴다. 의도한 거절(409·unique 23505)은 `logError`(로그만).

---

## 21. 새 AI가 처음 해야 할 일

1. `PROJECT_CONTEXT.md`를 읽는다.
2. `CURRENT_STATE.md`를 읽는다.
3. 현재 git 상태를 확인한다.
4. `.claude/skills/today-date-design/SKILL.md`를 확인한다.
5. `CURRENT_STATE.md`의 다음 작업을 기준으로 프롬프트를 작성한다.
6. 과거 의사결정이 필요할 때만 `CHANGELOG.md`를 본다.
