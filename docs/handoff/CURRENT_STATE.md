# CURRENT_STATE.md

마지막 업데이트: 2026-12-14 (PR #210 반영)

## 리스크·미확인
- E2E 2001행 "캘린더 제안 · 등록 직후 상세 › 계속 등록으로 저장한 항목…" 간헐 실패 1회(261202) — 재발하면 CI artifact 의 trace 로 진단 → CHANGELOG 2026-12-07(PR #209)
- `e2e/inline-edit-actions.spec.ts` 가 자체 `resetStub` 없이 db 스펙과 스텁을 공유 — 동시 리셋 시 coupleA 가 사라질 수 있는 구조, 실패 이력 없음(관찰만)
- 로컬 `.env.local`(회사 노트북)과 Vercel Preview 는 운영 Supabase 를 그대로 쓴다 — 로컬·Preview 에서 등록·삭제하면 실제 데이터가 바뀐다
- 카테고리 관리 드래그 정렬: Android 실기기 터치 미확인(PC·iOS 확인)
- 카드 ⋮ "카테고리 변경": 실기기 확인 대기
- 넓은 화면 홈 카드 미리보기: iPad 실기기 미확인
- 첫 캘린더 추가 직전 머리말 안내 다이얼로그: 실화면(시크릿 모드) 1회 확인 남음 → CHANGELOG 2026-11-03(PR #159)
- 세션 확인 5분 창 반영 후 서울 Supabase 로그의 엣지 couples 조회 감소 미확인 → CHANGELOG 2026-12-03(PR #206)
- PWA 상단 로딩바 흐림(iOS standalone, 상태바 아래 약 20pt) — 두께 3px·다크 색으로 완화만, 근본 해결 없음 → CHANGELOG 2026-10-26
- 갤럭시 시간 지정 일정 시각·1시간 길이 미확인(보류 29), 유휴 후 첫 요청 약 2.6초(보류 28)

## 현재 단계
커플 계정·카테고리 커플 소유·설정 화면까지 기능이 갖춰진 유지보수·점진 UX 개선 단계.
최근 작업은 리포 표준 v2026-12-11.2 적용과 핸드오프 문서 정리. 다음 마이그레이션 번호 024.
Capacitor 네이티브 앱은 출시 계획이 없어 보류(`main` 미머지).

## 현재 기능
- 인증·계정: 이메일 인증 가입 + 6자리 패스코드 잠금(5회 실패 시 10분 잠금)·재설정, SOLO/PAIRED 커플 계정(파트너 초대·파트너 정보·닉네임), SOLO 계정 삭제·재가입, 기기별 세션 주체 기억, 세션 확인 5분 쿠키 창
- 데이터 격리: 활동·장소·추천 로그·카테고리 모두 커플 단위(소유권 불일치는 404), 앱 테이블은 RLS 활성·정책 없음(서비스 롤 전용)
- 등록·상세: 액티비티·다이닝 등록(연속 등록, 복사하기 prefill), 상세 인라인 편집, 방문 기록·되돌리기 확인, 방문 예정일 + 선택 시작 시간, 액티비티 실내/실외 필수
- 목록 `/list`: 탭·위시/다녀온 곳 토글·검색·필터(URL 동기화·`returnTo`), 위시리스트 3그룹 정렬(KST), 다녀온 곳 방문일순, 카드 D-day·후기 미리보기, 카드 ⋮ 메뉴(정보 수정·복사·카테고리 변경·캘린더 추가·예정일 지우기)
- 카테고리: 커플별 기본 세트(액티비티 10종·다이닝 11종, 미분류 보호), 설정 → 카테고리 관리(추가·이름·아이콘·드래그 순서·숨김·삭제)
- 추천: 액티비티·다이닝 위저드(단계별 URL 히스토리, 결과 캐시 복원), 점수 상위 5개 중 셔플 3개
- 홈: 추천 CTA 이미지 배너, 바로가기 타일(개수·대표 항목), 검색 진입, 당겨서·타이틀 탭 새로고침, FAB
- 캘린더: 방문 예정·기록 추가(iOS·Android `.ics` — 시간 지정은 Asia/Seoul·60분, 카카오톡 인앱 intent, PC 구글 URL), 등록 직후 제안, 캘린더 제목 머리말 설정
- 설정: 메뉴 목록(캘린더 제목 문구·카테고리 관리 하위 화면)
- PWA: iOS 시작 이미지·`apple-touch-icon`, Android 로딩 화면 제목 숨김·하트 축소, standalone 상단 로딩바 3px
- 품질·관측성: CI(lint·단위·build + E2E, PostgREST 스텁 실 라우트 e2e, 실패 trace artifact), Sentry(개인정보 제거, production 샘플 0.1)
- 시드: 초기 데이터는 일회성 삽입, seed 스크립트 없음

## 열린 브랜치
- `chore/capacitor-init` — Capacitor 네이티브 셸, 보류. 출시를 정하면 최신 `main` 에서 새로 설정하고 필요한 커밋·에셋만 이 브랜치에서 가져온다(보류 1번)
- `wip/capacitor-app-id-change` — 보존용, 머지 대상 아님(`project.pbxproj` `DEVELOPMENT_TEAM` 2줄)
- `diag/loading-server-timing` — 머지 금지·재측정용 Server-Timing 계측. 재측정 시 `main` 위로 rebase 후 Preview
- `claude/nice-shannon-pxpyek` — 뒤로가기 1회에 열린 다이얼로그·시트만 닫기(12-02, PR 없음, main에 없는 고유 변경, 충돌 없음) — 진행 여부 미결정

## 배포 상태
- 플랫폼: Vercel, Production `https://today-date-seven.vercel.app`, 함수 리전 `icn1`(`vercel.json`, 미들웨어는 엣지)
- DB: Supabase 서울 `ap-northeast-2`(프로젝트 ref `<20자 ref>`, 값은 Vercel 환경변수 `SUPABASE_URL`), Production·Preview 같은 프로젝트
- 마이그레이션: 023 까지 원격 적용, 다음 번호 024
- `main`: PR #210 까지 반영

## 남은 작업
보류 번호는 다른 문서가 참조하므로 바꾸지 않는다(종결 번호는 비워 둔다).
1. `chore/capacitor-init` 보류 유지(261123 결정) — `android/`·`ios/` 소스는 커밋하지 않음, 출시 작업을 시작하면 기기별 `.git/info/exclude` 두 줄 제거
4. 다이얼로그 X 포커스 글로우 링 — 다른 아이콘 버튼(중성 면 포커스)과 다름, 별도 이슈
5. 폼 요소 안 아이콘 톤(필터 셰브런·돋보기·달력 트리거) — 미판단, 손대려면 범위부터
7. 아이콘 버튼 박스(28/36/40px) 탭 영역 — 의도된 트레이드오프, "누르기 불편" 신호가 올 때만 재검토 → PROJECT_CONTEXT §20
8. 복귀 흐름 E2E 없음(단위 테스트만) → PROJECT_CONTEXT §19 그룹 7
9. 추천 결과에서 온 상세 삭제 후 결과 캐시 잔존 여부 미확인 → PROJECT_CONTEXT §19 그룹 7
10. 복사하기 연속 사용 시 `returnTo` 중첩 — 저빈도, 방치
11. 사파리 하단 바 뒤 흰 띠 + 홈 약 34pt 스크롤 — 수용한 한계 → CHANGELOG 2026-10-20("재시도 금지" 목록)
13. 탭 직후 시각 반응 — `:active` 분은 해소, route-level `loading.tsx` 는 신호가 오면 진행 → CHANGELOG 2026-11-22
18. Sentry 후속 후보: npm `allowScripts` 허용 목록 검토(낮음), `instrumentation-client.ts` 이름 변경은 Next 15.3+ 업그레이드 때 → CHANGELOG 2026-11-23
20. Android PWA 로딩 화면 제목 숨김 — 남은 확인: 갤럭시 기존 설치 기기 이름 변경 창·최근 앱 목록 이름, iPhone 새로 추가 시 이름 → CHANGELOG 2026-11-20(PR #173)
22. 상세 "추천 결과로"는 Link push 라 브라우저 뒤로가기와 히스토리 동작이 다름 — 문제 여부 미판단
24. 선택·컨트롤 눌림 피드백 — SOLO 홈 파트너 안내 링크(0.98)만 실기기 미확인 → CHANGELOG 2026-11-22 v4
25. 버튼·컨트롤 높이 — 채움 면 보정 완료, 액션 크기 프리셋·Tier 문구 정리는 후속 → CHANGELOG 2026-11-22 v3
28. 유휴 후 첫 요청 콜드스타트 약 2.6초(서버 함수 + Supabase Free 연결) — 대응 미결정 → CHANGELOG 2026-12-03
29. 갤럭시에서 시간 지정 일정 시각·1시간 길이 확인(iPhone·PC 구글·카카오톡 인앱은 확인) → CHANGELOG 2026-12-07

그 외
- 파트너 계정 실 로그인 교차 확인 미실시(코드 리뷰로 대체) — 필요하면 상대 이메일을 받아 진행
- PAIRED 상태 계정 삭제 — 상대 동의·데이터 승계 정책 결정 필요 → PROJECT_CONTEXT §19
- 패스코드 공유는 수동 안내뿐(초대 메일에 미포함) — 의도인지 개선 대상인지 미판단 → PROJECT_CONTEXT §19
- iOS 앱 실행 시 아이콘-줌 전환 중 라이트 톤 노출 — 플랫폼 원인 추정, 해결책 없음 → CHANGELOG 2026-08-11
- iOS 홈 화면 아이콘 다크모드는 사용자 설정("홈 화면 아이콘 모양")에 의존 — 문의 시 안내용
- 위저드 "처음부터"/"홈으로" 구현 방식 불일치(ghost 버튼 vs 텍스트 링크) — 미판단 → PROJECT_CONTEXT §19 그룹 5
- 다이닝 위저드 "상세 → 추천 결과로" 실제 왕복 E2E — DB 없이는 자동화 불가, returnTo·캐시 복원 검증으로 대체
- Android 스플래시 홈 화면(다크 포함)·Galaxy 실기기 QA — 하드웨어 미확보로 보류
- `ActivityDetail`/`PlaceDetail` `onSaveInfo` 정규화 정리(`emptyToNull` 재사용 여지) — 의도적 보류

## 기기별 환경
→ `CLAUDE.md` "리포 정보"의 기기별 환경 참조.
