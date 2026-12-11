# Today Date — Codex 지침

이 리포의 작업 규칙은 루트 `CLAUDE.md`가 단일 출처다. 작업을 시작하기 전에 `CLAUDE.md`를 읽고 그대로 따른다.
이 파일에는 규칙을 다시 적지 않고 Codex 전용 차이만 둔다. 서로 다르게 보이면 `CLAUDE.md`를 따른다.

## Codex 전용 차이
- 스킬: `.claude/skills/<이름>/SKILL.md`를 직접 읽고 따른다. `.agents/` 아래 사본은 `.gitignore` 대상이며 기준이 아니다. 화면 디자인은 `.claude/skills/today-date-design/SKILL.md`가 단일 출처다.
- worktree: Codex는 리포 밖 `$CODEX_HOME/worktrees`(기본 `~/.codex/worktrees`)에서 관리한다. 원래 작업 폴더의 브랜치를 바꾸지 않는다는 원칙과 나머지 브랜치 규칙은 `CLAUDE.md`와 같다. 그래서 `CLAUDE.md`의 리포 안 `.claude/worktrees/<이름>` 경로는 Codex에 해당하지 않는다(푸시 후 원격 SHA 확인, 포트, `.env.local`, 내가 만든 worktree만 제거는 같다).
- 이어받기: Claude Code가 하던 작업은 `CLAUDE.md` "이어받기"대로 같은 브랜치에서 이어간다.
