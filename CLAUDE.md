# Today Date — Claude Code 지침

## 리포 정보
- 개요: 커플 2인용 데이트 위시리스트 + 추천 PWA(Next.js + Supabase). Capacitor 네이티브 앱은 `main` 미머지·보류.
- 명령: 실행 `npm run dev` / 검증(커밋 전 필수) `npm run ci`(= lint + 단위 테스트 + build, `ci.yml` 의 verify 잡과 같음) + `npm run test:e2e`(Playwright, `ci.yml` 의 e2e 잡과 같음) / 빌드 `npm run build`
- CI: PR 에서 `ci.yml` 의 두 잡(`Lint · Unit Test · Build`, `E2E`) + Vercel Preview 검사. main push 에도 `ci.yml` 이 돈다.
- 확인 방식: Track A 는 로컬 서버(`npm run dev`, `.env.local` 필요 — 견본은 `.env.local.example`)로 확인 / Track B 지원(Vercel Preview, 실기기 확인).
- 문서 체계:
  | 역할 | 파일 |
  |---|---|
  | 규칙 원본 | CLAUDE.md |
  | 현재 상태 | docs/handoff/CURRENT_STATE.md |
  | 원칙·교훈 | docs/handoff/PROJECT_CONTEXT.md |
  | 변경 이력 | docs/handoff/CHANGELOG.md |
  | 스펙·명령 | .claude/skills/today-date-design/SKILL.md (화면 디자인 단일 출처) |
  | 외부 스킬 | 없음 |
- 승인 예외: 없음
- 기기별 환경: 로컬 리포 경로·`.git/info/exclude` 등록 상태는 기기마다 다르다.
  | 기기 | 로컬 리포 경로 | `.git/info/exclude` 에 `/android/`·`/ios/` |
  |---|---|---|
  | 회사 맥북 | `~/workspace/personal/today-date` | 적용됨 |
  | 개인 맥북 | `~/workspace/ai-lab/today-date` | 적용됨 |
  - 작업 시작 전: `git pull --ff-only`
  - `android/`·`ios/` 는 untracked(Capacitor 머지 결정 전) — 어느 기기든 `git add -A` 금지
  - `.claude/settings.local.json` 은 기기별 파일 — 커밋 금지

## 리포 전용 규칙·함정

### 읽는 순서
1. `CLAUDE.md`(이 파일)
2. `docs/handoff/CURRENT_STATE.md`
3. 필요할 때 `docs/handoff/PROJECT_CONTEXT.md`(원칙·교훈)
4. 화면 작업이면 today-date-design 스킬(`.claude/skills/today-date-design/SKILL.md`)
5. 과거 판단 근거가 필요할 때만 `docs/handoff/CHANGELOG.md`

### 화면 작업
- 스타일 값(색·간격·아이콘·타이포)은 today-date-design 스킬에서 읽어 적용한다. 색·간격을 임의로 추가하지 않고 최소 수정한다.
- 모바일/데스크톱 × 라이트/다크를 모두 확인한다. 필요하면 computed value·스크린샷·픽셀 샘플링으로 실측한다.
- 앱 라우트는 backtick 으로 감싼다(예: `` `/list` ``, `` `/activities/new` ``) — 감싸지 않으면 `/list` 가 슬래시 명령으로 오인될 수 있다.

### 문서 작성
- CHANGELOG 항목은 5~8줄로 쓴다: PR 번호·핵심 변경 한 줄·영향받은 화면/기능명(코드 심볼 아님)·검증 결과만. 원인·근거·시행착오 서사는 PROJECT_CONTEXT §20 교훈에만 쓰고, §20 에 실제로 교훈이 있을 때만 항목 끝에 "→ PROJECT_CONTEXT §20 참조"를 단다(빈 포인터 금지). 한 브랜치의 후속 커밋은 최초 항목 하나에 합친다.
- 정확한 값·구조 스펙(컬럼명·enum·props·필드 순서·px·토큰)은 today-date-design 스킬에만 쓰고, CHANGELOG·PROJECT_CONTEXT 에는 "→ SKILL §x" 포인터만 둔다.
- PROJECT_CONTEXT 의 원칙·결정을 바꾸면 CHANGELOG 에 `## YYYY-MM-DD — Context Change Record: <요약>` 항목을 남긴다(변경 내용·변경 이유·영향받는 영역).

### 동시 세션 안전(261120 사고, PR #171 → PROJECT_CONTEXT §20)
같은 작업 폴더를 여러 세션이 함께 쓰면 브랜치가 서로 바뀐다.
- 새 브랜치 작업은 전용 worktree(`.claude/worktrees/<이름>`, `git worktree add -b <브랜치> .claude/worktrees/<이름> origin/main`)에서 한다. 원래 작업 폴더의 브랜치는 바꾸지 않는다.
- 푸시 후 `git ls-remote` 로 원격 SHA 가 내 커밋인지 확인한다.
- 로컬 서버 포트(기본 3000)가 사용 중이면 다른 포트를 쓴다(`npm run dev -- -p 3001`). worktree 에는 `.env.local` 이 없으니 필요하면 보고한다(Track A 로컬 확인이 불가하면 공통 규칙대로 Track B 로 전환).
- 작업이 끝나면(머지 후) 내가 만든 worktree 만 제거한다. 다른 worktree·브랜치는 건드리지 않는다.

### 브랜치
- 세션 브랜치가 이미 머지된 작업의 브랜치이면 작업 전 최신 `origin/main` 으로 리셋해 머지된 커밋이 섞이지 않게 한다. 원격에 같은 이름 브랜치가 남아 있으면 force push 하지 않고 보고한다.

### 머지 후 처리
- main 동기화: `git fetch origin main` 후 로컬 `main` 을 `origin/main` 에 맞춘다. 원래 작업 폴더의 브랜치는 바꾸지 않는다(동시 세션 안전 규칙).
- main 머지 후 Vercel Production 배포가 Ready 인지 확인해 보고한다.
- handoff 문서에 검증 결과·남은 확인 사항을 기록한다. 규칙이 바뀌었으면 today-date-design 스킬 문서도 함께 갱신한다.

<!-- BEGIN 공통 작업 규칙 v2026-12-16.2 · 모든 리포와 전역 ~/.claude/CLAUDE.md 에 같은 문구로 둔다. 리포마다 다른 값은 "리포 정보"에 둔다. 이 블록 안은 리포에서 고치지 않는다 -->
## 공통 작업 규칙

이 파일이 작업 규칙의 단일 출처다. 다른 문서(핸드오프 문서 등)의 내용과 다르게 보이면 이 파일을 따르고, 어긋난 곳을 보고에 적는다.

### 작업 흐름 — Track A / Track B
진단(read-only)은 브랜치·Track 없이 한다. 사람이 개입하는 곳은 확인 지점(②) 한 곳뿐이다.
Track 지정이 없으면 화면·UI 변경은 B, 그 외는 A로 판단하고 첫 줄에 밝힌다. "리포 정보"에서 Track B를 지원하지 않는 리포는 A로 진행하고 그 사실을 보고한다.
- **Track A — 로컬 확인**: ① 새 브랜치 → 수정 → "리포 정보"의 검증 명령 → 로컬 실행까지 멈추지 않는다. ② 로컬 확인 방법·확인 항목을 보고하고 멈춘다. 화면 변경이 없으면 로컬 실행 대신 바뀐 파일·핵심 변경 내용·검증 결과를 보고한다. 수정 지시가 오면 반영 후 다시 보고. ③ "확인 완료" → 마무리 체인.
- **Track B — Preview 확인**: ① 새 브랜치 → 수정 → 빌드 → 커밋·푸시 → Preview 배포 완료까지 직접 확인. ② Preview URL·확인 항목을 보고하고 멈춘다. 수정 지시가 오면 커밋·푸시 후 새 Preview URL 보고. ③ "확인 완료" → 마무리 체인.
- Track A인데 로컬 확인이 불가능하면(환경변수 파일 없음 등) Track B를 지원하는 리포는 그 자리에서 B로 전환해 보고한다.
- 프롬프트에 `Hypothesis`·`Branch Instruction`이 있으면 가설과 일치할 때만 ①을 끝까지 진행하고, 불일치·애매하면 구현 없이 진단 결과만 보고한다.

### 브랜치
- 프롬프트의 `Branch:` 이름을 쓴다. 클라우드 세션이 브랜치를 강제 지정하거나 생성이 막히면 멈추지 않고 세션 브랜치로 진행하며, 보고에 지정명과 실제 브랜치명을 함께 적는다.
- 여러 세션이 같은 작업 폴더를 쓸 수 있으면 전용 worktree에서 작업하고 원래 폴더의 브랜치는 바꾸지 않는다. 머지 후 내가 만든 worktree만 제거한다.
- 커밋·푸시 직전에 `git branch --show-current`가 의도한 브랜치인지 확인한다. 다르거나 이번 작업과 무관한 변경이 보이면 멈추고 보고한다.

### 이어받기 — Claude Code ↔ Codex 교대
- 다른 에이전트가 하던 작업을 이어받으면 새 브랜치를 만들지 않는다. 그 브랜치에서 `git status`·`git log`·`gh pr status`로 어디까지 됐는지 확인하고, 확인한 지점과 남은 단계를 첫 보고에 적은 뒤 같은 Track으로 이어간다.
- 커밋되지 않은 변경은 이어받은 작업의 일부로 보고 이어서 쓴다. 이번 작업과 무관해 보이는 변경이 섞여 있으면 멈추고 보고한다.

### 마무리 체인 — "확인 완료" 한 마디가 아래 전체의 승인이다(단계별 재승인 없음)
1. 커밋·푸시
2. PR 생성 → "리포 정보"의 CI 완료까지 대기. PR 직후에는 검사가 늦게 등록될 수 있으니 잠시 기다려 다시 확인하고, 그래도 검사가 하나도 잡히지 않으면 통과로 보지 않고 멈춰 보고한다. CI가 없는 리포는 로컬 검증 명령 통과를 기준으로 한다.
3. 통과 시 스쿼시 머지(로컬 `git merge` 금지) → 원격·로컬 작업 브랜치 삭제 → main 동기화. main push에 CI가 돌면 그 결과까지 확인한다.
4. "리포 정보"의 문서 체계대로 이번 작업을 기록해 main에 문서 전용 커밋으로 직접 푸시하고 원격 SHA를 확인한다.
5. PR 링크·결과·문서 커밋 여부를 한 번에 보고한다. 문서 반영 전에 멈췄으면 그 사실도 적는다.

### 문서
- 문서 = `*.md` 파일과 `.claude/skills/**/SKILL.md`. 문서만 바뀌면 브랜치·PR 없이 main에 직접 커밋·푸시한다. 코드·설정(`.gitignore` 포함)이 한 줄이라도 섞이면 브랜치 → PR → 스쿼시 머지.
- 작업 결과의 기록(현재 상태·이력·교훈·스펙 반영)은 머지 뒤 main에 한다. 코드·설정이 함께 바뀌는 브랜치 작업에서 문서 변경 자체가 목표의 일부(규칙 파일 정비, 새 문서 작성)이면 그 문서 변경은 그 브랜치에 함께 둔다. 문서만 바뀌는 작업은 규칙 파일 정비여도 위 규칙대로 main에 직접 한다.
- 한 내용은 한 문서에만 쓴다. 다른 문서에는 "→ 파일명 참조" 포인터만 둔다.
- 현재 상태 문서는 매번 덮어쓰고 짧게 유지한다. 리스크·미확인을 맨 위에, 완료 항목은 한 줄 사실로만 쓴다.
- 교훈은 사건으로 끝내지 않고 "→ 그래서 앞으로 ~한다"는 규칙으로 끝맺는다. 기존 결정과 상충하면 왜 이번에는 다른지 적는다.
- 문서 맨 위에 `마지막 업데이트: YYYY-MM-DD`를 둔다(frontmatter로 시작하는 `SKILL.md`는 예외). 작업 기록은 PR 번호로 남기고 커밋 해시는 적지 않는다.
- 비밀값·내부 ID(API 키, 시트 ID, 계정·팀 식별자가 들어간 URL 등)는 이름이나 형태만 쓰고 값은 쓰지 않는다(예: `<프로젝트>-<팀>.vercel.app`).
- "리포 정보"의 문서 체계에 없는 새 문서는 만들지 않는다. 필요하면 보고에 제안한다.
- 외부 스킬(claude.ai)은 리포에서 고칠 수 없다. 바꿔야 하면 바꿀 내용을 보고에 적는다.

### 커밋 메시지
- 형식: `종류: 한국어 요약` (예: `fix: 태그 매칭이 끊기는 문제 수정`). 종류는 feat / fix / design / refactor / docs / chore / ci / test / revert.
- PR 제목도 같은 형식으로 쓴다(스쿼시 머지 커밋 메시지가 된다).

### 멈추는 경우(이때만)
- CI 실패(PR 또는 머지 후 main): 고치지 말고 실패 로그를 그대로 보고
- 파일 삭제: 대상 목록을 먼저 보고하고 확인받는다. 프롬프트에 삭제 대상이 파일명으로 적혀 있으면 그것이 확인이다.
- 지시에 없던 인증·결제·시크릿 변경이나 지시 범위 밖 변경이 필요할 때
- "리포 정보"의 승인 예외에 해당하는 작업
- 권한 정책에 막혀 대체 수단이 없을 때: 우회하지 않고, 막힌 지점·이유와 사용자가 터미널에서 그대로 실행할 명령(현재 브랜치 확인 포함)을 보고한다
<!-- END 공통 작업 규칙 v2026-12-16.2 -->
