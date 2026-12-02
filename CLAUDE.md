# Today Date — Claude Code 지침

프로젝트 컨텍스트는 `docs/handoff/`(PROJECT_CONTEXT·CURRENT_STATE·CHANGELOG), 화면 디자인은 `.claude/skills/today-date-design/SKILL.md` 가 단일 출처다.

## 동시 세션 안전 규칙
같은 작업 폴더를 여러 세션이 함께 쓰면 브랜치가 서로 바뀐다(261120 사고, PR #171 → PROJECT_CONTEXT §20).
- 새 브랜치 작업은 전용 worktree(`.claude/worktrees/<이름>`, `git worktree add -b <브랜치> .claude/worktrees/<이름> origin/main`)에서 한다. 원래 작업 폴더의 브랜치는 바꾸지 않는다.
- 커밋·푸시 직전에 `git branch --show-current` 가 의도한 브랜치인지 확인한다. 다르거나 내가 수정하지 않은 변경이 보이면 멈추고 보고한다. 푸시 후 `git ls-remote` 로 원격 SHA 가 내 커밋인지 확인한다.
- 로컬 서버 포트(기본 3000)가 사용 중이면 다른 포트를 쓴다(`npm run dev -- -p 3001`). worktree 에는 `.env.local` 이 없으니 필요하면 보고한다.
- 작업이 끝나면(머지 후) 내가 만든 worktree 만 제거한다. 다른 worktree·브랜치는 건드리지 않는다.

## 작업 흐름 — Track A / Track B
전역 `~/.claude/CLAUDE.md` 가 적용되지 않는 환경(클라우드·모바일 앱 세션, 다른 컴퓨터)에서도 이 절을 따른다. 진단(read-only)은 브랜치·Track 없이 한다. 사람이 개입하는 곳은 확인 지점(②) 한 곳뿐이다.
- **Track A — 로컬 확인**: ① 브랜치 생성 → 수정 → 로컬 lint·테스트·빌드 → 로컬 서버 실행까지 멈추지 않는다. ② 로컬 URL·확인 항목을 보고하고 멈춘다. 수정 지시가 오면 반영 후 다시 보고. ③ "확인 완료" → 마무리 체인.
- **Track B — Preview(실기기) 확인**: ① 브랜치 생성 → 수정 → 빌드 → 커밋·푸시 → Vercel Preview 배포 완료까지 직접 확인. ② **Preview URL**·확인 항목을 보고하고 멈춘다. 수정 지시가 오면 커밋·푸시 후 새 Preview URL 보고. ③ "확인 완료" → 마무리 체인.
- Track A 인데 `.env.local` 이 없어 로컬 화면 확인이 불가하면(worktree·클라우드) 그 자리에서 Track B 로 전환해 Preview URL 을 보고한다.
- 프롬프트에 `Hypothesis`·`Branch Instruction` 이 있으면 가설과 일치할 때만 ①을 끝까지 진행하고, 불일치·애매하면 구현 없이 진단 결과만 보고한다.

### 브랜치명
- 프롬프트의 `Branch:` 이름을 쓴다. 단, 클라우드 세션이 개발 브랜치를 강제 지정하거나 지정명 브랜치 생성이 권한 정책에 막히면 **멈추지 않고** 세션 브랜치로 계속 진행하며, 보고에 지정명과 실제 브랜치명을 함께 적는다.
- 세션 브랜치가 이미 머지된 작업의 브랜치이면 작업 전 최신 `origin/main` 으로 리셋해 머지된 커밋이 섞이지 않게 한다. 원격에 같은 이름 브랜치가 남아 있으면 force push 하지 않고 보고한다.

### 마무리 체인 — "확인 완료" 한 마디가 아래 전체의 승인이다(단계별 재승인 없음)
1. 커밋·푸시
2. PR 생성 → CI(`ci.yml` 잡 + Vercel) 완료까지 대기
3. 통과 시 스쿼시 머지(로컬 `git merge` 금지) → 원격·로컬 작업 브랜치 삭제 → main 동기화(`git fetch origin main` 후 로컬 `main` 을 `origin/main` 에 맞춘다. 원래 작업 폴더의 브랜치는 바꾸지 않는다 — 동시 세션 안전 규칙)
4. 머지 커밋의 main push CI 결과 확인 — 실패하면 자동 수정 없이 실패 테스트·로그를 보고하고 멈춘다
5. 아래 "머지 후 문서 정리"대로 handoff 문서(규칙이 바뀌었으면 today-date-design 스킬 문서도)를 `main` 에 직접 커밋·푸시하고 원격 SHA 확인
6. 내가 만든 worktree 만 제거 → PR 링크·머지 커밋·문서 커밋 SHA 를 한 번에 보고
- **멈추는 경우(이때만)**: PR CI 또는 머지 후 main CI 실패(자동 수정하지 않고 실패 로그를 그대로 보고), 권한 정책에 막혀 대체 수단이 없는 단계(막힌 지점과 이유 보고). 브랜치명 강제 지정은 멈춤 사유가 아니다(위 "브랜치명").

## 머지 후 문서 정리
- PR 머지와 작업 브랜치 삭제를 확인한 뒤, 같은 작업에서 `docs/handoff/`의 관련 문서에 머지 PR·커밋, 검증 결과, 남은 확인 사항을 기록한다.
- 문서만 수정하는 후속 커밋은 최신 `main`에 바로 반영한다. 문서용 브랜치나 PR을 만들지 않는다. 원격 `main`의 SHA를 확인한 뒤 작업 완료를 보고한다.
