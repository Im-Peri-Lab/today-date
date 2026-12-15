---
name: today-date-design
description: >
  Today Date 앱의 화면 디자인 단일 출처(single source of truth).
  홈(`/`)·목록(`/list`)을 비롯한 모든 메인 화면을 새로 만들거나 수정할 때,
  배경/글씨/카드/컨트롤/활성상태/헤더/아이콘/뱃지/하단여백을 이 문서의 값과 클래스에
  정확히 맞춘다. 색·간격·아이콘을 임의로 정하지 말고 항상 여기서 복붙한다.
---

# Today Date 디자인 통일 기준 (single source of truth)

이 문서는 **추측 금지**. 모든 값은 실제 코드에서 추출했다.

- 용어 매핑: 코드 식별자 `place`(테이블/라우트/타입 등)는 사용자 노출 라벨 "다이닝", `activity`는 "액티비티"(PR #80). 식별자를 리네임하지 않은 이유는 DB 스키마/URL 브레이킹 리스크 때문이며, 필요 시 향후 멀티테넌시 재설계와 함께 검토한다.
- 디자인 토큰 원본: `src/components/screens.module.css` (`.page` 컨테이너 안에서 `--s-*` 변수 정의)
- 전역 배경/세이프영역: `src/app/globals.css`
- shadcn HSL 토큰: `src/app/globals.css` `:root` / `.dark` + `tailwind.config.ts`
- 공용 헤더: `src/components/PageHeader.tsx`, `src/components/BrandMark.tsx`
- 화면 예시: `src/components/HomeDashboard.tsx`, `src/components/track/ListView.tsx`

## 0. 가장 중요한 구조 원칙 (먼저 읽기)

- 메인 화면은 `<main className={styles.page}>`(홈) / `<main className={cn(styles.page, styles.pageStatic)}>`(`/list`)로 감싼다.
- 색은 두 계열이 공존한다:
  1. **`--s-*` 토큰** (`screens.module.css`) — 메인 화면(홈/목록/카드)의 모든 색·표면·활성상태. 라이트 값은 `var(--s-*, 라이트폴백)`로 내장, 다크는 `.page` 안에서 `@media (prefers-color-scheme: dark)`로 오버라이드.
  2. **shadcn HSL 토큰** (`--background` 등) — `ui/*` 컴포넌트(button/input/dialog 등)용.
- 새 화면은 `.page` 안에서 `styles.*` 클래스를 재사용한다. **요소별로 색을 하드코딩하지 말 것.**

---

## 적용 현황 (이 기준이 어디까지 반영됐나)

이 문서의 기준값은 **실제 반영된 화면에서 추출**한 것이다. 새 화면을 추가하거나 기존 화면을 개편할 때 이 문서를 디자인 레퍼런스로 삼아 토큰·클래스를 그대로 복붙한다.

| 화면 | 상태 | 비고 |
|---|---|---|
| `/` (홈) | ✅ 기준 반영 | `styles.page` + `PageHeader` + `--s-*` 토큰 |
| `/list` (목록) | ✅ 기준 반영 | 기준의 레퍼런스 구현 (`ListView`) |
| `/activities/[id]`, `/places/[id]` (상세) | ✅ 기준 반영 | DetailBlock 카드·인라인 편집·버튼 위계·상태 태그·메타 아이콘 확정. § 10 참고 |
| `/activities/new`, `/places/new` (신규 등록) | ✅ 기준 반영 | 상세 `DetailBlock`과 동일한 카드 표면·패딩. § 10-A 참고 |
| `/recommend/activity`, `/recommend/place` (추천) | ✅ 기준 반영 | `styles.page` 래퍼 사용, 옛 보라 그라데이션 제거됨(그라데이션 전역 확장 반영) |

새 화면을 추가할 때는 `<main>` 래퍼를 `styles.page`(또는 `cn(styles.page, styles.pageStatic)`)로 두고, 카드/컨트롤/헤더를 아래 1~9 섹션의 토큰·클래스로 구성한다.

---

## 1. 배경색 (페이지 / 카드 / 컨트롤)

왜: 흰·검은 여백 노출을 막고(전역 배경), 라이트는 보라색기 없는 중성, 다크는 보라/핑크 코너 글로우로 무드를 준다.

| 용도 | 라이트 | 다크 | 출처/클래스 |
|---|---|---|---|
| 전역 html/body | `#ffffff` | `#0a0712` | `globals.css` html,body |
| 페이지 고정 배경 레이어 | `--s-page-gradient-light` = `linear-gradient(#ffffff→#f4f0fa)` — 홈·인증 공유 | radial(보라)+radial(핑크)+linear `#0a0712→#120c1e` | `.pageHome background` (라이트) / `.page::before` (다크) |
| 카드 표면 `--s-card-bg` | `#ffffff` | `#241a36` | `styles.card` |
| 컨트롤 표면(검색/필터/세그먼트) | `#ffffff` | 세그먼트 트랙 `#1b1430`, 검색/필터 `#241a36` | `styles.search*/filterToggle/segment` |
| 소프트 강조 배경 `--s-accent-soft-bg` | `#f6f1ff` | `#573f7f` | `styles.chipActive/optionActive/optionCardActive` |

상세 상태 태그(`styles.visitedTag*`)의 배경은 상태별 modifier가 결정한다. `visitedTagVisited`는 중립 면 `--s-card-border-strong`, `visitedTagWishlist`는 accent 계열을 사용하므로 한 소프트 배경 계열로 묶지 않는다. 정확한 조합은 §10-E를 따른다.

복붙:
- 일반 화면(리스트/상세): `styles.page` — `.page::before`(z-index:-1)가 `#fafafb` 배경 적용.
- **홈**: `cn(styles.page, styles.pageHome)` — `background: var(--s-page-gradient-light)` 요소 직접 적용. `/lock` 화면과 픽셀 단위 동일한 흰→라일락 그라데이션.
- 카드/컨트롤은 `styles.card` 등 클래스가 토큰을 읽으므로 색 지정 불필요.

> ⚠️ **라이트 배경은 `.pageHome`에 직접 적용해야 함**: `body { background-color:#ffffff }`는 CSS painting order 상 `position:fixed; z-index:-1` 요소(step 2)보다 나중에 그려져(step 3) `::before` 색을 완전히 덮는다. `.pageHome background`는 DOM 요소가 body 위에서 렌더링되므로 정상 표시. 다크에서는 `background: transparent`로 무효화(dark `::before` gradient 유지).

**배경 < 카드 계층 관계 (라이트/다크 둘 다 충족):**
- **라이트**: 배경 그라데이션 하단 `#f4f0fa` avg=244.7 ≪ 카드 `#ffffff` avg=255 — RGB avg diff ≈10 (Playwright pixel sample 확인).
- **다크**: 배경 `#0a0712~#120c1e` ≪ 카드 `#241a36` — 이미 충족, 변경 없음.

### 전역 시맨틱 토큰 (`:root` — portal 안전)

`.page` 스코프 밖(portal·body 직접 렌더)에서도 참조 가능한 토큰들. `globals.css` `:root`에 정의 + `@media (prefers-color-scheme: dark)` 오버라이드.

| 토큰 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--s-success` | `#16a34a` | `#1fb877` | 완료·체크 배지 배경 |
| `--s-success-on` | `#ffffff` | `#15121e` | success 면 위 전경(글씨·아이콘·링) |
| `--s-accent-pink` | `#db2777` | `#f18fb5` | 장소(place) 브랜드 핑크 전경 |
| `--s-accent-pink-soft-bg` | `#fbeaf3` | `#492f4d` | 장소 위시리스트 칩 배경 — 다크는 `--s-accent-pink`(`#f18fb5`) 18% over 카드(`#241a36`). 카드 대비 1.41:1, 아이콘 5.2:1 (종전 `#3a2433` 1.16:1) |
| `--s-accent-chip-tint` | `var(--s-accent-soft-bg)` | `#402d5a` | 활동 위시리스트 칩 배경 — 다크는 `--s-accent`(`#c084fc`) 18% over 카드(`#241a36`). 카드 대비 1.36:1, 아이콘 4.6:1 (종전 `#2c2440` 1.12:1). 활성 선택 면 `accent-soft-bg`(`#573f7f`, 1.9:1)보다 어두워 "선택됨"과 구분 |
| `--s-chip-neutral-bg` | `var(--s-card-border-strong)` | `var(--s-card-border-strong)` (`#3a2f4e`) | 다녀온 곳 칩 중성 배경 — 라이트·다크 같은 매핑. 다크는 카드(`#241a36`) 대비 1.33:1(종전 `--s-card-bg` 였을 땐 1.0:1이라 칩 면이 안 보였음) |
| `--s-label-muted` | `#8b8798` | `#908aa0` | 행 미리보기·중성 칩 텍스트 (sub↔faint 중간 톤; 섹션 라벨은 `--s-sub`) |
| `--s-icon-muted` | `#c7c3d2` | `#4f4960` | chevron 등 중성 진입 아이콘 |

**다크 칩 면 규칙(확정)**: 홈 타일 칩 3종(활동 위시·다이닝 위시·다녀온 중성)은 다크에서 카드(`#241a36`) 대비 **1.33:1 이상**을 유지한다. 색은 "전경색(`--s-accent`/`--s-accent-pink`)을 카드 면 위에 알파 18%로 얹은 값"으로 만든다(§5-B 삭제 소프트 배경과 같은 규칙, 다크는 라이트보다 진하게) — 임의 색을 새로 만들지 말고 이 규칙으로 계산한다. 실측: 활동 1.36 / 다이닝 1.41 / 중성 1.33, 칩 위 아이콘 대비는 모두 3.5:1 이상.

---

## 2. 글씨색 (기본 / 흐린 텍스트)

왜: 한 가족의 3단계 톤(기본/보조/더 흐림)으로 위계를 만든다. 강조는 보라 한 색.

| 토큰/클래스 | 라이트 | 다크 |
|---|---|---|
| 기본/제목 `styles.ink` (`--s-ink`) | `#1a1033` | `#f5f3fa` |
| 보조 `styles.sub` (`--s-sub`) | `#6b7280` | `#a8a0b8` |
| 더 흐림 `styles.faint` (`--s-faint`) | `#9ca3af` | `#8c84a0` |
| 강조 `styles.accent` (`--s-accent`) | `#7c3aed` | `#c084fc` |

복붙: `cn('text-...', styles.ink)` / `styles.sub` / `styles.faint`. shadcn 영역은 `text-foreground`(라이트 `0 0% 8%` / 다크 `0 0% 98%`), 보조는 `text-muted-foreground`(라이트 `0 0% 40%` / 다크 `0 0% 60%`).

### 2-A. 섹션/그룹 라벨 표준 (구조 구분 신호)

왜: 화면 안에서 항목들을 묶는 "그룹 헤더 라벨"은 행 제목보다 약하되 미리보기보다 또렷해야 위계가 읽힌다. 화면마다 제각각이었던 값을 아래와 같이 정의한다.

**표준값 (`.sectionLabel` 기준 — /list FilterGroup 등 일반 섹션/그룹 라벨):**
- font-size: **12px**
- font-weight: **600**
- color: **`--s-sub`** (라이트 `#6b7280` / 다크 `#a8a0b8`)

**홈 섹션 제목(`.statSectionHeader`)은 예외 — 독립 클래스, 14px / 600 / `--s-ink` (확정):**
- "가보고 싶은 곳"/"다녀온 곳"은 타일 2열 그리드를 이끄는 **화면 최상위 구획 제목**이라 일반 그룹 라벨(12px/`--s-sub`)보다 한 단계 올렸다. 상태(가보고 싶은/다녀온)를 이 제목이 전담하므로 타일 제목에는 상태 동사를 쓰지 않는다(§ 3-C).
- font-size는 `--type-*` 토큰을 쓰지 않고 `0.875rem`을 직접 선언한다(모바일·PC 동일). `.sectionLabel`·`.fieldLabel`·`--type-section-label`과 **독립**이라 /list 필터 라벨·삭제 화면 등에는 영향이 없다.
- 타일 제목(`.statRowTitle`, 15px→PC 16px/600/`--s-ink`)과 색·굵기가 같고 크기만 1~2px 다르다. 구분은 **위치**(헤더는 카드 밖 좌측 정렬, 제목은 카드 안)와 헤더 아래 8px(PC 10px) 간격에 의존한다. 헤더를 키우거나 타일 제목을 줄여 크기 차를 더 좁히지 말 것.

**위계 3단계 (홈 기준):**

| 요소 | font-size | font-weight | color 토큰 | 라이트 |
|---|---|---|---|---|
| **섹션 제목 (`.statSectionHeader`)** | **14px** | **600** | **`--s-ink`** | **`#1a1033`** |
| 타일 제목 (`.statRowTitle`) | **15px** → PC 16px | **600** | `--s-ink` | `#1a1033` | ← feat/typography-scale 수렴됨 |
| 둘째 줄 (`.statRowPreview`) | 12px (토큰) | 400 | `--s-label-muted` | `#8b8798` |

**현황 및 확장 가이드:**

| 화면 | 구현 | 현재값 | 표준 적용 여부 |
|---|---|---|---|
| 홈 `.statSectionHeader` | `screens.module.css` | 14px / 600 / `--s-ink` (독립 클래스, 위 예외) | ✅ 적용됨 |
| `/list` `FilterGroup` 라벨 | `ListView.tsx` `styles.sectionLabel` | 12px / 600 / `--s-sub` (`#6b7280`) | ✅ 적용됨 |
| 추천 위저드 질문 라벨 | `ActivityRecommendWizard.tsx` `text-sm + styles.sub` | 14px / 400 / `--s-sub` | ⏳ 별도 작업 — 14px가 적합한지 재검토 후 결정 |

통합 시 주의: 추천 위저드 질문 라벨은 "질문 텍스트" 역할상 14px 유지 여부를 먼저 검토한 뒤 통합.

### 2-B. 타이포그래피 스케일 — 7역할 토큰 체계 (feat/typography-scale 완료)

왜: 화면마다 제각각이었던 텍스트 size/weight/color를 7개 역할 토큰으로 수렴해 임의값 지정을 막고 단일 출처를 만든다. `screens.module.css` `.page` 블록에 정의.

| 토큰 | 모바일 | PC(lg) | weight | color 토큰 | 유틸 클래스 | 수렴 대상 |
|---|---|---|---|---|---|---|
| `--type-page-title` | 27px (1.6875rem) | 30px (1.875rem) | 600 | `--s-ink` | `.pageTitle` | 페이지 h1 (상세·폼 제목) |
| `--type-card-title` | 18px (1.125rem) | 18px | 600 | `--s-ink` | `.cardTitle` | 리스트·인증 카드 제목 |
| `--type-card-title-sm` | 15px (0.9375rem) | 16px (1rem) | 600 | `--s-ink` | `.cardTitleSm` | 홈 통계 타일 제목 |
| `--type-section-label` | 12px (0.75rem) | 12px | 600 | `--s-sub` | `.sectionLabel` | 섹션 헤더 (독립 구획 제목) — 홈 `.statSectionHeader`는 제외(14px/`--s-ink`, § 2-A) |
| `--type-body` | 14px (0.875rem) | 14px | 400 | `--s-ink` | `.bodyText` | 본문·값 |
| `--type-preview-meta` | 12px (0.75rem) | 12px | 400 | `--s-label-muted` | `.previewMetaText` | 미리보기·메타 |
| `--type-caption` | 12px (0.75rem) | 12px | 400 | `--s-faint` | `.captionText` | 캡션·약한 라벨 (등록일 등 메타) |

**사용 규칙:**
- 새 화면 텍스트는 위 7역할 중 하나로 분류해 해당 유틸 클래스 사용. 임의 size/weight/color 직접 지정 금지.
- 색 토큰(`--s-sub`·`--s-faint` 포함)은 `:root` 전역 정의라 portal·인증 화면도 상속 가능.
- PC 오버라이드는 토큰 자체 내에 `@media (min-width: 1024px)` 블록으로 정의돼 있어 유틸 클래스에 별도 미디어 쿼리 불필요.

**의도된 예외 (7토큰에 넣지 않음):**
- 추천 위저드 h1 20px: 위저드 전용 사이즈(키우면 레이아웃 흔들림).
- 다이얼로그 제목 20px: 페이지 h1과 분리된 전용 사이즈 (§11-A).
- 빈 상태 14px/`--s-faint` (VisitRecordBlock "아직 방문 기록이 없어요" 등): body도 caption도 아닌 의도된 조합. (리스트 카드 정보 줄은 예전엔 이 조합이었으나, 배지 줄과 톤을 통일해 `text-xs`+`styles.sub`로 이전 — §8-A. 상세 화면 빈값은 §2-C 위계 참조.)
- DetailBlock h2 블록 제목 15px / 600 / `--s-ink`: 아래 날짜·필드 라벨보다 한 단계 높다. 날짜 텍스트(방문 기록·방문 예정)는 예외 없이 표준 `.bodyText` 14px/400 + 아이콘 `h-3.5 w-3.5`.

### 2-C. 라벨 위계

| 역할 | 클래스·컴포넌트 | 크기 / 굵기 / 색 / 자간 | 적용처 |
|---|---|---|---|
| 섹션 제목 | `.sectionLabel` | 12px / 600 / `--s-sub` / 기본 | 목록 필터 그룹, 계정 삭제의 “함께 삭제되는 것” |
| 필드 라벨 | `.fieldLabel`, `Label` | 14px / 500 / `--s-sub` / 기본 | 상세 값 및 등록·편집·다이얼로그의 입력 필드 이름 |
| 상세 카드 제목 | `DetailBlock`의 `h2` | 15px / 600 / `--s-ink` / 기본 | 방문 예정, 방문 기록 |

- 필드 라벨은 값 또는 입력 하나를 설명한다. 읽기·신규 등록·인라인 편집·다이얼로그에서 같은 크기·굵기·색을 사용한다.
- 상세 행은 라벨 줄 높이 20px와 아래 여백 6px를 사용한다. 폼의 `Label`은 기존 줄 높이 1을 사용한다.
- 방문 예정·방문 기록은 상세 카드 제목이다. 방문 예정일·방문 날짜·별점·후기는 편집 시 필드 라벨이다.
- 홈 최상위 구획 제목은 14px / 600 / `--s-ink`다. 추천 위저드 질문은 본문 스타일을 사용한다.

**상세 화면 값 위계 (내림차순 강도):**

실제값(`--s-ink`) > 필드명 라벨(`--s-sub`/500, `.fieldLabel`) > 빈값(`--s-faint`, `.faint`) ≥ 메타 캡션(`--s-faint`, `.captionText`)

- 빈값("아직 메모가 없어요")은 `--s-faint` 유지. 라벨을 sub로 올리면 빈값과 자동 분리됨.
- 등록일 등 메타 캡션은 `.captionText`(`--s-faint`) 유지(가장 약한 보조 정보).

---

## 3. 박스(카드) 스타일: 모서리 · 여백 · 그림자 · 보더

왜: 카드는 그림자로 컨트롤(보더)보다 한 단계 더 떠 보이게 해 위계를 만든다.

`styles.card` 값:
- 모서리: `border-radius: 1rem` (16px)
- 보더: `1px solid var(--s-card-border, rgba(0,0,0,0.06))` (다크 `#2a1f3e`)
- 그림자 `--s-card-shadow`: 라이트 `0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.05)` / 다크 `0 8px 24px -16px rgba(0,0,0,0.6)`
- 컨트롤용 또렷한 보더 `--s-card-border-strong`: 라이트 `#eceaf3` / 다크 `#3a2f4e`

여백(패딩) 관례: 아이템 카드 `p-3.5`, CTA 카드 `p-5`, 통계 카드 `p-4`.

클릭 카드: `cn(styles.card, styles.cardInteractive)` → hover 시 `translateY(-2px)` + 보더/그림자 강조. `/list` 카드는 ⋮ 메뉴 열림 중에도 보더만 같은 톤으로 강조 유지(§5-A).

복붙:
```tsx
<div className={cn(styles.card, styles.cardInteractive, 'p-3.5')}>…</div>
```

### 조연 카드 위계 규칙 (StatSection — 홈 통계 카드)

**카드 그림자 3단계 위계.** 주연(CTA)·리스트·조연(통계)은 동일한 `--s-card-shadow` 계열 토큰 안에서 단계를 나눠 위계를 만든다:

| 단계 | 적용 카드 | `box-shadow` 토큰 | 라이트 값 | 다크 값 |
|---|---|---|---|---|
| 표준 | 리스트 카드 (CTA 배너는 § 3-D 자체 그림자) | `--s-card-shadow` | `0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.05)` | `0 8px 24px -16px rgba(0,0,0,0.6)` |
| 최약 | 통계 카드 (`statSectionCard`) | `--s-card-shadow-xs` | `0 1px 2px rgba(0,0,0,0.05), 0 2px 6px rgba(0,0,0,0.04)` | `none` (다크: 배경<카드 명도 계층이 이미 충분) |

**다크 통계 카드 그림자 = none (현행 유지)**: 다크에서는 배경(`#0a0712~#120c1e`) < 카드(`#241a36`) 명도 계층이 그림자 없이도 카드를 충분히 분리한다. `--s-card-shadow-xs`는 다크에서 `none`으로 재정의돼 있어 다크 시각에 영향이 없다.

| 속성 | CTA 카드 (주연) | 리스트 카드 | 조연 카드 (`statSectionCard`) |
|---|---|---|---|
| `box-shadow` 라이트 | 배너 전용 색 그림자(§ 3-D) | `var(--s-card-shadow)` | `var(--s-card-shadow-xs)` (최약) |
| `box-shadow` 다크 | 라이트와 동일(§ 3-D) | `var(--s-card-shadow)` | `none` |
| `border-radius` | **20px** (`1.25rem`) | **16px** (`1rem`) | **14px** (`0.875rem`) |
| `background` | 이미지 + 스크림(§ 3-D) | `var(--s-card-bg)` | `var(--s-card-bg)` |
| `border` | 없음 | `var(--s-card-border)` | `var(--s-card-border-strong)` |

**radius 통일 이유**: 과거 모바일 `13px` / PC `14px` 분리는 의도 없는 임의값이었다. `0.875rem`(14px)으로 통일. 리스트 카드(16px)보다 한 단계 작아 시각적 위계를 유지한다.

**색은 기존 토큰 흡수.** 조연 카드 안의 색(칩·텍스트·아이콘)은 전용 네임스페이스 토큰 없이 전역 시맨틱 토큰(`--s-accent`, `--s-ink`, `--s-label-muted`, `--s-icon-muted`, `--s-faint` 등)을 직접 참조한다. 전용 토큰은 `--s-row-divider`(카드 내 행 구분선 — `--s-divider`보다 연한 톤이 의도)만 남긴다.

### 3-A. 홈 레이아웃 확정값 (변경 금지)

| 항목 | 값 | 이유 |
|---|---|---|
| 모바일 컨테이너 폭 | `max-w-xl` (576px) | 유지 |
| PC 컨테이너 폭 | `max-w-3xl` (768px) | 더 넓히면 추천 2열·통계 2열 타일이 과하게 벌어짐 — 768px 유지 |
| 추천 CTA 배너 | 높이 ≥104px, padding `20px 22px` | 이미지 배너(§ 3-D). 줄이지 말 것 |
| 홈 배너 ↔ 첫 섹션 제목 (`.statSlack` 스페이서) | 모바일 **16~30px**(남는 높이만큼 늘어남, 아래 "높이 비례 여백") / lg **40px** | 낮은 화면에서 카드 영역을 위로 올리고, 높은 화면은 종전 30px. lg 는 구획을 또렷하게. 솔로의 "안내 카드 ↔ 배너" 간격(`mt-5`)은 별개로 유지 |
| 섹션 사이 (`.statGapSlack` 스페이서) | 모바일 **12~15px**(남는 높이만큼 늘어남) / lg **28px** | "가보고 싶은 곳"과 "다녀온 곳"이 한 덩어리로 보이지 않게 — 최솟값 12px 아래로 내리지 않는다 |
| 섹션 제목 아래 (`.statSectionHeader` margin-bottom) | 모바일 **4~8px**(높이 비례) / lg **10px** | 낮은 화면에서는 제목이 아래 타일 묶음에 붙는다 |
| 홈 하단 padding | 모바일 `pb-20`(80px) / lg `pb-24` | 솔로 모바일에서 맨 아래까지 스크롤했을 때 마지막 타일 하단이 고정 FAB 와 겹치지 않게(실측 타일 하단 756px / FAB 상단 764px, 8px 여유) `pb-16`(64px) 에서 상향 |
| 통계 타일 상하 padding | 모바일 **10~12px**(높이 비례) / lg 16px | 높은 화면 12px는 제목 15px 무게에 맞춘 값 |
| 통계 타일 아이콘↔텍스트 gap | 12px | 동일 |
| 정렬 | 좌측 | 추천·통계 모두. 가운데 정렬 금지 |

**높이 비례 여백 (모바일 <1024px, PR #150)**: 위 표에서 범위로 적은 4개 값(배너 ↔ 첫 섹션 16~30 / 섹션 사이 12~15 / 섹션 제목 아래 4~8 / 타일 상하 padding 10~12)은 화면이 낮을수록 촘촘해진다. 방식은 둘로 나뉜다. ① **배너 ↔ 첫 섹션·섹션 사이**는 `svh` 를 쓰지 않고 **flex 스페이서**(`.statSlack` / `.statGapSlack`)로 정한다 — 기본값(16 / 12)에서 시작해 `.page` 의 남는 높이만큼만 상한(30 / 15)까지 늘어난다(`flex-grow` = 최대 − 최소 → 둘이 동시에 상한). 낮은 화면은 남는 높이 0 이라 최솟값, 높은 화면은 종전 최댓값이고 그 위 잔여는 카드 아래 꼬리로 간다. 브라우저가 알려 주는 `svh` 값은 사파리(≈684)와 iOS 크롬이 달라 구간이 어긋나고 `min-height:100svh` 바닥값과의 차이가 카드 아래 배경 꼬리로 남았기 때문이다(§ 9-A 교훈 2 와 같은 원칙: 뷰포트에 수동으로 맞추지 않는다). ② **섹션 제목 아래·타일 padding** 은 컴포넌트 안쪽이라 스페이서를 못 두어 `clamp()` + `svh` 직선 보간(680svh 이하 최솟값 ~ 874svh 이상 최댓값, 기울기 = (최대 − 최소) / 194)을 유지한다. 목적은 낮은 화면(사파리 상단 주소창 + 하단 메뉴바 ≈ 684pt)에서 다녀온 곳 타일까지 스크롤 없이 보이게 하는 것. lg 는 스페이서를 숨기고 `.statSections` 의 `margin-top: 40px` / `gap: 28px` 를 쓴다. **헤더·제목·서브타이틀·추천 배너(크기·그래픽)는 높이와 무관하게 고정**한다 — `/list`와 맞춘 시작선 기준점이라 배너 아래만 줄인다. 이전 실측(402pt 폭, `svh` 방식): 680 → 마지막 타일 하단 여백 21pt / 775(하단 주소창) → 38pt / 874(앱 모드) → 120pt.

**페이지 상단 여백**: 홈·`/list`(+ 홈 `error.tsx`) 컨테이너는 `pt-4`(16px) / lg `pt-12` — 세 곳을 항상 같은 값으로 둔다(로고·제목 시작선 일치). `.page`의 `padding-top: calc(env(safe-area-inset-top) + 0.5rem)` 위에 더해지는 구조라, 로고 줄은 상태바(또는 사파리 상단 주소창) 아래 8 + 16 = 24pt에 온다(종전 `pt-6`, 32pt).

**위계**: 페이지 h1(주연) ≈ 추천 배너(이미지·채도로 주연, 제목 22px bold 흰색) > 통계 타일(조연, 15px semibold). 배너 제목 크기·스타일은 § 3-D.

홈 컨테이너는 공통 컨테이너가 아닌 `HomeDashboard.tsx` 개별 선언 — 홈만 변경해도 `/list`·상세·추가 화면에 영향 없음.

### 3-C. 홈 바로가기 타일 — 2열 그리드 + 제목 간소화 + 반응형 둘째 줄 (확정)

"가보고 싶은 곳"/"다녀온 곳" 섹션 안의 액티비티·다이닝 바로가기. 예전엔 섹션당 풀폭 행 2개를 한 카드에 쌓았고(제목 "가보고 싶은 액티비티" + 설명 + `>`), 지금은 **개별 카드 2개를 가로 2열로 배치**한다(위 추천 CTA 배너와 같은 lg 2열 리듬).

| 항목 | 값 |
|---|---|
| 그리드 | `.statGrid` — `repeat(2, minmax(0, 1fr))`, gap 12px / lg 16px (`minmax(0,…)`로 긴 항목명이 열 폭을 밀지 못하게 함) |
| 타일 | `<Link class="statSectionCard statRow">` 한 요소(카드 + 행). 조연 카드 표면(§ 3 조연 규칙)·14px radius 그대로 |
| 구조 | **세로 2단.** 1단 = 작은 칩(28px/PC 30px) + 제목, 2단 = 텍스트(카드 전체 폭). `>`(`.statRowChevron`)는 **항상 표시**, **타일 전체 높이의 세로 중앙**(absolute, 오른쪽 12px/PC 16px). 모바일은 1단(제목 줄)이 chevron 자리를 비우지 않고 줄 끝까지 쓰며, 2단만 오른쪽 20px(PC 22px)을 비운다. 모바일 2단은 `min-height:36px`(2줄)로 고정해 chevron 이 제목 줄과 겹치지 않게 한다. 클래스: `.statTile`/`.statTileHead`/`.statTileTitle`/`.statTileBody` |
| 높이 | padding 상하 10~12px(높이 비례, § 3-A) 좌우 14px(PC 16px 18px), 1·2단 gap 8px, `min-height` 없음 — 같은 행 타일은 `justify-content:flex-start`로 제목 높이를 맞춘다 |
| 제목 | **"액티비티" / "다이닝"만**. "가보고 싶은 액티비티" 같은 상태 동사는 쓰지 않는다 — 상태는 섹션 제목(`STATUS_LABELS`)이 전담 |

**둘째 줄 (breakpoint = lg 1024px, /list 탭과 같은 앱 공통 기준):**

| 폭 | 내용 | 클래스 |
|---|---|---|
| 전 폭 공통 | 카드 제목 옆 전체 개수(12px, `--s-sub`), 최근 항목 최대 2개를 구분선 없이 한 줄씩 표시. 모바일(<1024px)은 이름만, lg 이상(1024px부터)은 항목명 옆에 값이 있는 날짜도 표시 | `.statTileCount` / `.statTileDesktopPreviews` |
| 0개 | **폭과 무관하게 기존 빈 상태 문구** — 가보고 싶은 곳 "아직 담은 곳이 없어요" / 다녀온 곳 "아직 다녀온 곳이 없어요". "0개"로 쓰지 않는다 | `.statRowPreviewEmpty` |

- 모바일에서도 항목명(최대 2개)을 보인다: 2단 텍스트는 chevron 자리 20px 만 제외하고 카드 폭을 쓴다. 길면 항목명만 말줄임. "외 N개" 줄은 없다(개수는 제목 옆).
- 넓은 홈 카드의 항목명은 12px(`--type-preview-meta`)과 `color-mix(in srgb, var(--s-sub) 75%, var(--s-ink))`를 사용한다. 날짜는 11px과 `--type-caption-color`를 사용한다. 위시리스트는 방문 예정일 뒤에 "예정", 다녀온 곳은 방문일을 표시한다.
- 빈 상태 문구는 한 줄 말줄임 대신 **최대 2줄**(`line-clamp: 2`)로 접고 `word-break: keep-all`로 어절 단위로 끊는다. 모바일에서는 두 섹션의 줄바꿈 위치를 맞추기 위해 **"아직 담은 / 곳이 없어요"**, **"아직 다녀온 / 곳이 없어요"**로 강제 줄바꿈한다(`<br className="lg:hidden">`, 둘째 줄이 "곳이 없어요"로 같아 위아래가 정렬됨). lg 이상은 한 줄. 모바일에서는 해당 타일이 2줄만큼 커진다(빈 계정에서만 보이는 상태이므로 허용).
- 개수는 있는데 제목을 못 받은 경우(방어 분기)는 폭과 무관하게 개수만 보여준다(`{count}{unit}`).
- 다녀온 곳 타일의 체크 배지(`.statCheckBadge`)는 개수 ≥ 1일 때만 칩 우상단에 붙는다(기존 규칙 유지).
- 다크에서 "다녀온 곳" 중성 칩 면(`--s-chip-neutral-bg`)은 `--s-card-border-strong`(`#3a2f4e`)을 쓴다 — 카드 배경과 같은 값이던 종전 매핑이 칩 면을 지우던 문제를 수정(라이트와 같은 토큰). 아이콘(`--s-label-muted`/`--s-faint`)은 이 면 위에서 3.5~3.7:1.
- **미리보기 정렬 기준**: 위시리스트 타일의 "최근 항목"은 등록(`created_at`) 최신순, **다녀온 곳 타일은 `/list` 와 같은 규칙**(방문일 `visited_at` 최신 → 같으면 `updated_at` 최신, 방문일 없으면 뒤로). 규칙은 `lib/data/listOrder.ts` `orderByListRule` 하나를 `/api/activities`·`/api/places`·`getDashboardStats` 가 공유한다 — 홈의 1번 항목이 `/list` 의 1번 카드와 항상 같다.

---

### 3-D. 홈 추천 CTA 배너 — 이미지 + 스크림 (확정)

"오늘 뭐할까?"(액티비티) / "오늘 뭐먹을까?"(다이닝). 모바일 1열 · lg(≥1024px) 2열(`HomeDashboard` 그리드 `grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4`, 서브타이틀 아래 `mt-5`). 구현은 `CtaCard`(`HomeDashboard.tsx`) + `.ctaCard*`(`screens.module.css`).

| 항목 | 값 |
|---|---|
| 구조 | 왼쪽 글자 블록(`.ctaText`: 영문 라벨 `ACTIVITY`/`DINING` 11px/500/자간 .14em → 제목 22px/700 → 설명 13px) + 오른쪽 아래 흰 원형 버튼(44px, `ArrowRight` 20px **strokeWidth 2.25**, 아이콘색 `#5b34e6`). 작은 뱃지 아이콘(`gradIcon`)은 두지 않는다 |
| 카피 | 제목 "오늘 뭐할까?"/"오늘 뭐먹을까?", 설명 "딱 맞는 데이트 활동 추천 받기"/"딱 좋은 데이트 맛집 추천 받기"(`word-break: keep-all`) |
| 크기·모양 | 최소 높이 104px, padding `20px 22px`, radius 20px, 보더 없음, `overflow:hidden`. 글자 쪽 `padding-right: 72px`(버튼 밑으로 글자가 들어가지 않게) |
| 글자색 | 라벨·제목·설명 모두 **불투명 흰색**(`#fff`, 투명도 금지) + 글자 후광. 작은 글자가 연한 그라데이션에 묻히는 것을 막는다. 라이트: 스크림과 같은 색상각의 진한 색 후광 `0 1px 2px rgba(<스크림색>,.7), 0 0 12px rgba(<스크림색>,.55)`(변수 `--cta-halo-1/2` — 스크림을 낮춘 만큼 대비를 보강, 검정 대신 같은 색계열이라 탁해지지 않음). 다크: 중립 검정 `0 1px 3px rgba(0,0,0,.3)` |
| 배경 | `public/images/cta-banner-{activity,dining}.webp`(+ `.png` 폴백, `image-set`). 구워진 둥근 모서리는 잘라낸 버전 — 모서리는 배너 radius 가 담당. 홈 `(home)/page.tsx` 가 같은 WebP 를 `<link rel="preload" as="image" type="image/webp">` 로 미리 받는다 — `href`·`type` 이 `image-set` 과 달라지면 이중 다운로드(PR #151) |
| 배경 크기·위치 | `background-size: auto <높이%>` (폭은 비율대로 — 늘리지 않는다), `background-position: right <x오프셋> top <y%>`. 값은 `--cta-size-a/d`, `--cta-pos-a/d`, `--cta-x-a/d` 변수. 폭 구간: 기본(≤490px·≥1024px) / 491–1023px(그래픽 한 단계 크게) / ≤22.5em(w320) / ≤16.5em(글자 150% 확대). 음수 오프셋 = 그래픽을 오른쪽으로 밀기(끝은 배너 밖으로 잘림, 한계 = 화살표 버튼과 겹치기 직전) |
| 스크림 | 왼쪽에서 투명까지 `linear-gradient`(폭 62%). **검정 금지** — 검정은 명도와 함께 채도를 깎아 색이 탁해진다(측정: 글자 뒤 채도 31–34% → 55–59%). 배경 가장 진한 지점과 같은 색상각의 어두운 색: 액티비티 `19,8,125`(H246°), 다이닝 `125,7,66`(H330°). **농도는 라이트/다크가 다르다** — 라이트(밝은 톤): 액티비티 **0.15** / 다이닝 **0.18**, 다크: 액티비티 **0.40** / 다이닝 **0.43**(`--cta-scrim`, 다크는 `prefers-color-scheme: dark`에서 복원). 다이닝이 +0.03인 이유 = 색 교체로 w768 제목 대비가 가장 크게 떨어져 보정 |
| 흰 베일(라이트 전용) | 배너 전체를 밝히는 `::before` 흰색 `rgba(255,255,255,var(--cta-veil))`, 라이트 **0.12** / 다크 0. 스크림만 낮추면 오른쪽 그래픽이 그대로라 평균 밝기가 거의 안 올라가서 함께 쓴다(평균 밝기 0.52→0.57). 글자·화살표는 `z-index:1`로 베일 위 |
| 그림자 | 글로우형 색 그림자 `0 12px 28px -14px` — 액티비티 보라(`rgba(122,90,245,.5)`) / 다이닝 핑크(`rgba(255,95,162,.55)`) |
| 다크 모드 | 이미지·그림자·화살표는 라이트와 동일, **스크림 농도·베일·글자 후광만 위 값으로 되돌린다**(다크는 톤을 바꾸지 않음). 어두운 페이지 위에서 배너가 가장 밝은 요소로 뜨고 경계·글자 모두 정상. 그림자는 글로우처럼 보인다 |
| 포커스 | 배너 box-shadow 가 `.cardInteractive` 포커스 링을 덮지 않도록 `.ctaCard.ctaCard:focus-visible`에서 `--s-focus-ring-card`를 다시 적용 |
| 터치 눌림 | hover가 없는 환경에서 검정 16% 오버레이를 배경 위, 글자와 화살표 아래에 즉시 표시한다. 손을 떼면 140ms ease-out으로 복귀한다. 카드 축소는 iPhone에서 떨림이 관찰되어 이 배너에는 적용하지 않는다. |

- **글자 대비는 AA 미달(알려진 한계)**: 라이트 설명(13px)은 대부분 폭에서 4.5:1 미만(후광 포함 근사 중앙값 w390 2.4~3.0, w768 2.9~3.6, w1280 2.4~2.9), 제목은 w390 3.2~3.6·w768 4.0~5.0. 이미지가 밝은 그라데이션이라 흰 글자로는 한계가 있고, 스크림 농도를 올리거나 글자 쪽 이미지를 어둡게 하면 개선된다. 라이트는 "어두운 느낌 없이 밝게"를 우선해 스크림을 낮추고 후광으로 보강하는 쪽을 택했다.
- **그래픽-글자 겹침 허용**: 설명 끝이 그래픽(별·포크)에 살짝 걸리는 폭이 있으나 실제 렌더에서 읽기에 문제없어 그대로 둔다.
- 새 폭 구간을 추가할 때는 위 변수 6개만 덮어쓴다(규칙을 새로 만들지 않는다). 소스 마스터 이미지는 `public/`에 두지 않는다(번들에 실림) — 필요하면 `public/images/`의 최적화본만.
- 아이콘: 배너 안에는 화살표만(`ArrowRight`). `Sparkles`/`UtensilsCrossed`는 홈 타일 칩·FAB 등 타입 상징 자리에서만 쓴다(§ 7).

### 3-B. 카드 그리드 레이아웃 — `/list` vs 추천 결과 (의도된 예외, 확정 260730)

왜: 두 화면 모두 카드를 그리드로 배치하지만 화면 성격이 다르다. `/list`는 필터링된 전체 목록(카드 수 많음·가변)을 보여주는 화면이라 컨테이너 트랙을 끝까지 채우는 게 자연스럽고, 추천 결과는 셔플 알고리즘이 골라준 소수(1~3장)를 큐레이션해 보여주는 갤러리 성격이라 카드 크기를 고정하고 가운데 정렬하는 게 자연스럽다. **구현 방식이 다른 건 리팩터 부채가 아니라 의도된 분리다** — 통합하지 않는다(PROJECT_CONTEXT §19 그룹3 실측·사용자 확정, 260730).

| 화면 | 구현 | 카드 폭 |
|---|---|---|
| `/list` (`ListView.tsx` `GRID`) | CSS Grid: `grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3` | 트랙을 채움 — 뷰포트에 따라 가변(예: 900px 뷰포트에서 418px) |
| `/recommend/activity`, `/recommend/place` 결과 (`ActivityRecommendWizard.tsx`/`PlaceRecommendWizard.tsx`) | flex-wrap: `flex flex-wrap justify-center gap-3 sm:gap-4` + 카드 `w-full sm:w-[calc(50%-0.5rem)] sm:max-w-[280px] lg:w-[calc(33.333%-0.667rem)]` | `sm:max-w-[280px]` 고정 캡 + `justify-center`로 가운데 정렬 |

**실측(Playwright 렌더 측정)**: PC(`lg`, ≥1024px)에서는 두 구현 모두 카드 폭 265px로 완전 동일. 640~900px(2열 구간)에서는 `/list`가 트랙을 채우며 최대 418px까지 넓어지는 반면 추천 결과는 280px에서 고정된다 — 이 차이는 버그가 아니라 위 이유로 의도된 것.

**통합하지 않는 이유**: 트랙을 채우는 구현으로 통일하면 카드 1~2장만 있는 추천 결과에서 카드가 과하게 커지고 빈 트랙이 어색해진다. 반대로 고정폭+가운데 정렬로 통일하면 `/list`는 항목이 많을 때 카드 사이 여백만 늘어나 화면 활용도가 떨어진다. **`sm:max-w-[280px]` 캡은 변경 금지.**

---

## 4. 토글 · 검색 · 필터 컨트롤 스타일

왜: 입력/컨트롤 줄(토글·검색바·필터)은 **바깥 박스 40px로 통일**해 한 줄로 정렬되게 한다. 라이트는 흰 면 + 옅은 보더(`--s-card-border-strong`), 활성만 보라로 구분. 포커스 시 보더는 1px 자리를 항상 차지해 레이아웃 점프가 없다.

- **컨트롤 줄 높이 = 40px 통일 (확정)**: 토글 트랙(`.segment`)·검색바(`.searchInput`)·필터 버튼(`.filterToggle`) **바깥 박스가 모두 40px**. 컨트롤 간 세로 간격은 **12px 균일**(`/list` 필터바: 토글↔검색바·검색바↔필터 모두 `mt-3`).
- **세그먼트 토글** `styles.segment` / `styles.segmentBtn` / `styles.segmentBtnActive`
  - 트랙: padding `0.0625rem`(1px), radius `0.625rem`, 배경 `var(--s-track, --s-card-border-strong)`(라이트 연회색 그루브 `#eceaf3` / 다크 트랙 `#1b1430`), 보더 `1px --s-card-border-strong`(라·다 동일 톤). **안쪽 버튼 36 + padding 2 + border 2 = 바깥 40px.**
  - 버튼(`.segmentBtn`): height `2.25rem`(36px), padding `0 0.75rem`, radius `0.5rem`, `0.8125rem`/weight 500, color `sub`.
  - 선택(`.segmentBtnActive`): **iOS식 흰 면 떠오름 + 보라 테두리** — 칩 틴트와 구분되는 별개 패턴(**§5-A** 참조).
- **검색 입력** `styles.search` + `styles.searchInput`(+`styles.searchIcon` 왼쪽 아이콘)
  - height `2.5rem`(40px), radius `0.75rem`, 보더 `1px var(--s-card-border-strong)`, bg `card-bg`, font `0.875rem`. 포커스 = 보더 `--s-active-line` + 3px 글로우(입력 전용, §5 포커스 역할 분리).
- **필터 토글 버튼** `styles.filterToggle`(+`styles.filterToggleActive`)
  - height `2.5rem`(40px — 토글·검색바와 통일), radius `0.75rem`(검색바 정합), `0.8125rem`/weight 500. **너비는 내용폭(컴팩트) 유지 — 가로로 꽉 채우지 않는다.**
  - 구성(좌→우): `Filter`(h-4 w-4) + "필터" + [접힘 시 개수 뱃지] + **`ChevronDown`(h-4 w-4) 펼침 어포던스**. 셰브런은 **우측 끝 고정**(MapLink/Select 관례대로 **회전 없음**) — 펼침 상태는 `aria-expanded`·`filterToggleActive` 색으로만 표현(§7).
- **필터 칩** `styles.chip`(+`styles.chipActive`)
  - height `2.25rem`(36px), radius `9999px`(pill), padding `0 0.75rem`, font `0.8125rem`, 보더 `1px var(--s-card-border-strong)`. 선택 = 틴트(**§5-A**).
- **초기화 버튼** `styles.resetBtn` (height 36px 작은 pill, `X` 아이콘 + 텍스트)
- **활성 필터 개수 뱃지** `styles.filterCount` (그라데이션 채움)

복붙(필터 칩):
```tsx
<button className={cn(styles.chip, active && styles.chipActive)}>
  <CategoryIcon name={c.name} className="h-3.5 w-3.5" />
  {c.name}
</button>
```

---

## 4-A. 폼 입력/선택 컨트롤 + 액션 버튼 높이 표준 (추가/수정 화면 + 상세 인라인 편집 + 다이얼로그 공통)

왜: `/activities/new`·`/places/new`·상세 인라인 편집·주요 다이얼로그는 같은 프리미티브를 쓴다. 컨트롤·버튼 높이·radius를 아래 표준으로 고정해 한 화면 안에서 정렬되게 한다. (이 값들은 실제 코드에 반영됨 — 임의 변경 금지. Primary/보라 버튼 전수조사·그 외 액션 버튼 전수조사 결과를 반영해 260731 재작성)

**입력/선택 컨트롤 높이** (액션 버튼이 아닌 컨트롤류):
| 컨트롤 | 높이 | radius | 출처 |
|---|---|---|---|
| 텍스트 입력바 (`Input`) | **40px** (`h-10`) | 10px (`rounded-lg`=`var(--radius)`) | `src/components/ui/input.tsx` |
| textarea (`Textarea`) | min **64px** (`min-h-16`) | 10px | `src/components/ui/textarea.tsx` |
| 세그먼트 (`styles.option`) | **40px** (`height:2.5rem`) | 10px (`0.625rem`) | `screens.module.css .option` |
| 카테고리 칩 (`styles.chip`) | **36px** (`height:2.25rem`) | pill (`9999px`) | `screens.module.css .chip` |
| 리스트 필터 토글 (`styles.filterToggle`) | **40px** (`height:2.5rem`) | 12px | `ListView.tsx` — **액션 버튼이 아닌 토글 컨트롤**(펼침/접힘 상태 표시), 이 절의 Tier A/B 범위 밖 |

**액션 버튼 위계 = Tier A(40px) / Tier B(36px) 두 단계.** 색(Primary 단색 채움/outline/ghost/destructive)은 중요도·성격을 구분하는 용도일 뿐 높이에는 관여하지 않는다 — 같은 Tier면 색과 무관하게 같은 높이를 쓴다.

**이 표는 텍스트/풀폭 액션 버튼 전용이다.** 아이콘 버튼(`headerNavBtn`·`iconBtn`·`mapActionBtn`은 §7, FAB는 §9, 다이얼로그 우상단 닫기 X는 §11)은 이 표 범위 밖이며 별도 재검토 대상(백로그)이다. 인증 화면(`/lock`·`/forgot`·`/reset`·`/setup`) 버튼(46px, `src/components/auth/auth.module.css`의 `.btnPrimary`/`.btnSecondary`)도 처음부터 별도 시스템이라 이 표 범위 밖 — 변경 없음.

### Tier A — 화면/다이얼로그 풀폭 핵심 액션: **40px** (`h-10`) · `w-full` · radius 10px

| 버튼 | 화면 | 출처 |
|---|---|---|
| "액티비티 등록하기"/"다이닝 등록하기"(폼 최종 제출, 단색 채움) | `/activities/new`·`/places/new` | `FormLayout.tsx` |
| "저장하고 계속 등록하기"(연속 등록 보조 제출, outline) | `/activities/new`·`/places/new` | `FormLayout.tsx` |
| "검색"(단색 채움) | 홈 검색 다이얼로그 | `HomeSearchButton.tsx` |
| "저장하기"(방문기록, 단색 채움) | "다녀왔어요" 방문기록 다이얼로그 | `VisitedDialog.tsx` |
| "다음"(단색 채움) | 추천 위저드 스텝 진행 | `ActivityRecommendWizard.tsx`/`PlaceRecommendWizard.tsx` |
| "이전"(outline) | 추천 위저드 스텝 진행 | 〃 |
| "추천 받기"(위저드 마지막 스텝 실행, 단색 채움) | 추천 위저드 | 〃 |
| "다른 추천 보기"(결과 재조회, 단색 채움/outline 상태에 따라) | 추천 결과 화면 | 〃 |
| "더 짧은 일정도 볼까요?"(조건 넓히기) | 추천 결과 0건/재조회 상단 | `ActivityRecommendWizard.tsx` |
| "액티비티 추가하기"/"다이닝 추가하기"(빈 결과, outline) | 추천 결과 0건 | 〃 |
| "처음부터"(결과 화면 하단, ghost) | 추천 결과 화면 | `ActivityRecommendWizard.tsx` |

### Tier B — 인라인/컨텍스트 내 보조 액션: **36px** (`h-9`) · `w-auto` · radius 10px

| 버튼 | 화면 | 출처 |
|---|---|---|
| "다녀왔어요"/"가보고 싶은 곳으로"(상태 전환, 단색 채움) | 상세 하단 | `ActivityDetail.tsx`/`PlaceDetail.tsx` |
| "삭제"(ghost + destructive 톤) | 상세 하단 | 〃 |
| "취소"/"저장"(인라인 편집, 우측 정렬 · 취소 → 저장) | 상세 인라인 편집 | `DetailBlock.tsx` |
| "삭제"/"취소"(삭제 확인 다이얼로그) | 삭제 확인 다이얼로그 | `DeleteConfirmDialog.tsx` |
| "되돌리기"/"취소"(되돌리기 확인 다이얼로그) | "가보고 싶은 곳으로 되돌릴까요?" 다이얼로그 (4곳 공유) | `RevertConfirmDialog.tsx` |
| "초기화"(`styles.resetBtn`) | 리스트 필터 | `ListView.tsx` |

**확인 다이얼로그의 취소·확정은 각각 36px**. 좁은 화면에서 풀폭 세로 배치, 넓은 화면에서 내용폭 가로 배치를 사용한다. 삭제·되돌리기·방문 예정 지우기·계정 삭제 확인에 공통 적용한다.

**페이지 높이/하단 여백**: 상세 페이지는 `cn(styles.page, styles.pageStatic)`를 써서 `.page`의 `min-height:100svh`는 유지하고, `.pageStatic`으로 하단 safe-area padding만 제거한다. 짧은 콘텐츠에서도 페이지 자체와 고정 배경(`.page::before`)이 뷰포트를 채우므로 별도 spacer를 두지 않는다.

### 액션 버튼 배치 판단 기준 (거버넌스)

이 앱의 텍스트/풀폭 액션 버튼은 **Tier A(40px) / Tier B(36px) 두 단계**만 쓴다. 새 화면을 추가할 때도 이 범위 밖의 **새 사이즈 도입 금지**.

- **화면 또는 다이얼로그의 "지금 눌러야 하는 핵심 진행/제출 액션"인가?** → **Tier A(40px, `w-full`)**. 신규 생성 완료·연속 등록 보조 제출·위저드 스텝 진행·다이얼로그 안의 유일한 주행동(검색·저장 등) 모두 여기에 속한다. 단색 채움 여부와 무관하게(outline·ghost 포함) 화면/다이얼로그 수준 핵심 액션이면 Tier A.
- **이미 존재하는 항목에 대한 부수 액션(수정·전환·삭제·취소)이거나, 다이얼로그 안에서 Tier A 액션과 짝을 이루는 취소/확정 버튼인가?** → **Tier B(36px, `w-auto`)**.
- 단색 채움(`styles.detailPrimaryBtn`)은 "지금 누를 단 하나의 CTA"에만 쓰고, 같은 Tier 안에 여러 버튼이 있어도 흐름을 끝내는 액션 하나만 단색으로 남긴다(§5-A). 색 위계와 높이 위계는 서로 독립적이다.
- **인라인 액션(Tier B) 안의 세부 규칙**: 글자만인 Save/Cancel·취소/확정은 정사각 옹색함을 피하려 `px-4`로 통통하게, 아이콘+글자인 삭제/전환은 Button 기본 `px-2.5` 유지(이미 폭 있음).

#### 연속 등록 제출 동작 (`FormLayout` 기준)

- 두 버튼은 각각 `react-hook-form`의 `handleSubmit`으로 감싼 별도 콜백을 받되, 실제 생성 요청·오류 처리·쿼리 무효화는 한 제출 함수에서 **한 번만** 실행하고 성공 이후만 분기한다.
- "저장하고 계속 등록하기": 인자 없는 `reset()`으로 폼을 완전 초기화하고 성공 토스트를 표시한다. 화면이 유지되므로 `navigating`·`topLoader`·`router.push`는 실행하지 않는다.
- 연속 등록을 한 번도 쓰지 않은 Primary 제출은 방금 만든 상세로 이동한다. 유효한 `returnTo`가 있으면 상세 URL에 그대로 전달해 상세의 복귀 버튼이 원래 출발 화면(목록 조건·추천 결과·홈·원본 상세)을 복원하고, 없으면 `returnTo` 없는 상세로 이동한다.
- 한 번 이상 연속 등록한 뒤 최종 Primary 제출은 유효한 `returnTo`가 있으면 그 목록 URL로 바로 이동하고, 없으면 해당 목록 탭(`/list?tab=activity` 또는 `/list?tab=place`)으로 이동한다.
- 두 버튼은 `isSubmitting || navigating`을 함께 참조해 동시에 잠근다. 실제로 누른 버튼만 `Loader2` + "저장 중..."을 표시하고, 함께 잠긴 다른 버튼은 원래 라벨을 유지한다(§12-A).
- 복사하기 prefill은 마운트 시 one-shot `reset(values)`이고, 연속 등록의 `reset()`은 이후 사용자 제출 성공 시 실행되므로 서로 충돌하지 않는다.

**폰트:**
- 입력 본문(`Input`/`Textarea`): **16px** (`text-base`, `md:text-sm` 쓰지 않음 → iOS 포커스 자동 줌인 방지).
- 라벨(`Label`): **14px / 500** (`--type-field-label`, `--type-field-label-weight`), 자간 기본.

**색 토큰 (shadcn 의존 금지, `--s-*`만):**
- 이 앱은 `.dark` 클래스를 붙이지 않고 `@media (prefers-color-scheme: dark)` + `--s-*` 토큰으로만 다크를 처리한다. 따라서 폼 컨트롤은 shadcn HSL 토큰(`--foreground`/`--input`/`--muted-foreground`)을 쓰면 다크에서 라이트값에 고정되어 안 보인다(대비 ~1:1).
- 라벨 색: `--s-sub` (`text-[color:var(--s-sub,#6b7280)]`) — `ui/label.tsx`에 적용 → `FormField`·`VisitRecordBlock` 라벨 모두 적용됨.
- 입력/textarea 본문 색: `--s-ink`, placeholder: `--s-faint`.
- **폼 컨트롤 보더는 `--s-input` 전용 토큰**(입력·textarea·세그먼트·칩·날짜 트리거/팝업). 라이트 `#eceaf3`(= `--s-card-border-strong`와 동일), **다크 `#4a3f63`** — 카드면(`#241a36`)·`--s-card-border-strong`(`#3a2f4e`)보다 한 단계 밝아 다크에서 보더가 또렷이 보인다. `--s-card-border-strong`은 뱃지·삭제버튼 등 **채움**으로도 쓰이므로 보더만 분리(채움 면엔 영향 없음). 라이트 값 동일 → 라이트 무변화.
- 활성(칩·세그먼트): **틴트**(`--s-accent-soft-bg` + `--s-active-line` 보더 + `--s-active-text`, §5·§5-A). Primary 버튼: `styles.detailPrimaryBtn`(`--s-active-line` 단색).
- **outline 버튼(`variant="outline"`, 인라인 편집 취소 등)도 `--s-*` 기반**: 보더 `--s-card-border-strong`, 면 `bg-transparent`, 글씨 `--s-ink`, hover 면 `--s-card-border-strong`. shadcn `border-border`/`bg-background`/`text-foreground` 및 `dark:` 프리픽스 사용 금지(`.dark` 미적용 → 다크에서 흰 칩으로 뜸). `src/components/ui/button.tsx` outline variant에 반영.

**인라인 편집 컨텍스트 규칙 (`DetailBlock`):**
- `DetailBlock` 안의 편집 폼(`ActivityFields`/`PlaceFields`/`VisitRecordBlock`)은 추가 화면 `FormLayout`(`space-y-5`)과 동일한 필드 간 리듬을 직접 제공해야 한다 → `DetailBlock`이 editing 모드 children 래퍼에 `space-y-5` 부여(읽기 모드는 영향 없음), `VisitRecordBlock`의 편집 폼 래퍼도 `space-y-5`. `FormField`/필드 묶음 내부 `space-y-1.5`(라벨↔컨트롤)만으로는 필드↔필드 간격이 0이 되어 어긋난다.
- 섹션 라벨(`<h2>`)이 보이는 블록(방문 기록)은 editing 시 헤더↔폼 간격을 `mt-5`(읽기 모드는 `mt-3` 유지)로 둔다. 상세 두 블록 사이 간격도 `space-y-5`(`ActivityDetail`/`PlaceDetail` 래퍼)로 폼 리듬과 통일.
- **인라인 편집 폼 액션(`DetailBlock` 하단 취소/저장, `/account` 닉네임 편집도 동일 규칙)**: 우측 정렬(`flex justify-end gap-2`), **DOM 순서 = 시각 순서 = 취소 → 저장**(Primary가 우측 끝, 취소는 저장 바로 왼쪽에 인접). `flex-row-reverse` 등으로 시각 순서만 뒤집지 않는다. 두 버튼 모두 Tier B(36px, 콘텐츠 폭) — 고정 `width`/`min-width`로 폭을 맞추지 않는다. 로딩은 §12-A 공통 규칙대로 **"저장 중..." 라벨 + 앞에 `Loader2` 스피너 프리펜드**이고, 취소 버튼은 언마운트·key 변경 없이 `disabled`만 적용한다. 두 버튼에는 `transition-colors`만 허용 — 위치·크기·opacity에 걸리는 transition/animation 금지(공용 `Button`의 기본 `transition-all`은 그대로 두고 이 영역에서만 덮어쓴다). 저장 중 전환 때 `transition-all`의 opacity 전환이 레이아웃 이동과 겹쳐 iOS에서 취소 버튼 잔상이 보이던 문제의 재발 방지다(`e2e/inline-edit-actions.spec.ts`가 회귀 검증). **삭제처럼 대상 자체를 지우는 destructive 행동은 이 그룹에 섞지 않고** 상세 하단 액션 줄(§10-F)에 시각적으로 분리해 둔다.
- 인라인 편집과 신규 등록 폼은 모두 페이지 `px-5` + 카드 `px-5`(데스크탑 `px-6`)를 공유한다. 이 이중 패딩은 카드 표면을 분리하는 공통 구조이며 오버플로가 아니다.

**날짜 입력(네이티브 date 입력 — `src/components/forms/DatePickerField.tsx`):**
- **달력 팝업은 OS 네이티브(`<input type="date">`)를 쓴다.** 박스/leading 아이콘/표시 텍스트만 우리 토큰으로 유지하고, 달력 UI 자체는 OS에 위임한다. (과거 base-ui `Popover` + 자체 월 그리드를 썼으나, 다이얼로그 안 portal 잡음·데스크탑 고정폭(`17rem`) 캘린더 폭 초과·다크 토큰 재선언 부담 때문에 네이티브로 전환.)
- **⚠️ 폐기**: 옛 커스텀 picker 규칙(`styles.dpPopup`/`dpHeader`/`dpNav`/`dpGrid`/`dpDay`/`dpToday` 등 `dp*` 클래스, `Popover.Portal` + `@media` 다크 토큰 재선언, 자체 연/월 드롭다운·"오늘" 버튼·빈 행 없는 그리드)은 **모두 폐기**됐다. 관련 CSS·컴포넌트 코드는 제거됨 — 다시 도입하지 말 것.
- 구현: `styles.dateTrigger`(relative 박스) 안에 [leading `Calendar`(accent 톤) + 표시 텍스트] + 그 위를 덮는 `styles.dateInput`(네이티브 `<input type="date">`, `position:absolute; inset:0; opacity:0`). 박스를 누르면 네이티브 input이 클릭/포커스를 받아 OS 달력을 연다(데스크탑은 `showPicker()`로 보강, 모바일은 포커스만으로 열림). `value`/`onChange`는 ISO(`YYYY-MM-DD`) 그대로.
- 트리거 박스(`styles.dateTrigger`)는 다른 입력바와 **동일한 외형**: 40px / radius 10px / `--s-input` 보더 / `px-3` / `box-sizing:border-box`(`w-full`이 부모 폭을 절대 안 넘음, 고정 px width 없음). **"선택 트리거" 성격이라 [leading `Calendar` 아이콘 + 날짜 텍스트]를 한 묶음으로 박스 가운데 정렬**(`justify-content:center`) — 다른 입력바(제목/메모/위치)는 좌측 정렬 유지. 빈 값이면 placeholder "날짜 선택"(`--s-faint`). 박스 아래 별도 캡션 없음.
- **아이콘 색은 `--s-accent`(`styles.accent`)로 통일** — 다녀왔어요 다이얼로그·기록 수정·상세화면 방문일 아이콘이 모두 같은 보라 톤(상세화면 기준). 라이트 `#7c3aed` / 다크 `#c084fc` 자동.
- 표시 포맷은 **`YYYY.MM.DD (요일)`**(예: `2026.05.28 (목)`) — `formatDotDate()`(`lib/date.ts`) 단일 출처. 방문 날짜 표시(날짜 박스·카드 방문일·방문 기록 보기)는 모두 이 함수를 쓴다(한글 없음, 요일은 괄호로). 요일 계산용 Date는 연/월/일 인자로 로컬 생성(타임존 안전). 요일이 무의미한 "등록일" 캡션은 `formatKoreanDate()`(`"2026년 4월 6일"`) 유지.
- 포커스: 네이티브 input 포커스 시 `styles.dateTrigger:focus-within`이 박스 보더를 `--s-active-line`로 — 다른 입력바와 동일한 포커스 언어.
- iOS 줌인 방지: 네이티브 input `font-size:16px`. OS 다크 달력/indicator 대응: input `color-scheme: light dark`.
- **알려진 트레이드오프(수용)**: 달력 팝업 UI는 OS 통제라 앱이 못 바꾼다. ① 선택일 강조색이 OS 기본(예: iOS Safari는 파랑)으로 뜨고 앱 보라(`--s-active-*`)로 못 바꾼다. ② "오늘로 점프" 버튼 유무 등 컨트롤이 플랫폼마다 다르다(맥 Chrome엔 "오늘", iOS엔 없음). → portal 잡음·폭 초과 제거의 대가로 의도적으로 수용. 앱 보라색 선택일/오늘 버튼이 꼭 필요하면 커스텀 picker로 회귀해야 하므로 신규 도입 전 트레이드오프를 재검토할 것.
- 저장값은 ISO(`YYYY-MM-DD`) 그대로. 표시 변환(`formatDotDate`/`formatKoreanDate`)은 문자열 분해로만(`new Date(iso)` 문자열 파싱 금지 — UTC 자정 밀림 방지, `lib/date.ts`와 동일 원칙).

### 4-B. 방문 기간 입력 — 종료일 on/off 스위치 (activities 전용)

**왜:** activities는 여행·축제처럼 하루를 넘는 방문이 있어 "시작~종료" 기간을 받는다. 반면 기본값은 여전히 **하루 방문**이라, 기간 UI를 상시 노출하지 않고 **스위치로 켤 때만 펼치는 점진적 노출(progressive disclosure)**로 둔다. **places는 단일 날짜 그대로** — 기간 UI를 절대 노출하지 않는다.

- **적용 범위 (엄격):** 기간 입력·표시는 **activities 한정**. 공유 컴포넌트(`VisitedDialog`·`VisitRecordBlock`)는 `track` prop으로 분기하며, `track === 'activity'`일 때만 종료일 UI를 렌더하고 `visited_end_at`을 payload에 싣는다. place 경로엔 이 필드가 절대 섞이면 안 된다.
- **데이터:** `visited_at`(시작일, 기존) + `visited_end_at`(종료일, nullable, activities만). `visited_end_at IS NULL`이면 단일 날짜. 종료일은 시작일 이상(클라·서버·DB CHECK 3단 방어).

**① 종료일 스위치 = iOS식 on/off 토글 (신규 컴포넌트 — 세그먼트 토글과 별개)**
- **⚠️ "가보고 싶은 곳/다녀온 곳" 세그먼트 토글(`styles.segment`, §4·§5-A)과 혼동 금지.** 세그먼트 = 두 값 중 **택1**(iOS 흰 면 떠오름 + 보라 테두리). 종료일 스위치 = 단일 기능 **on/off**(트랙 + 원형 손잡이). 시각·의미가 다른 **별개 패턴**이며 전용 컴포넌트 `src/components/forms/VisitPeriodToggle.tsx` + 전용 클래스 `styles.periodSwitch*`로 존재한다.
- **크기·형태:** 트랙 `34×20px`, radius `9999px`, 손잡이 `16×16px`(top/left 2px, on 시 `translateX(14px)`). `role="switch"` + `aria-checked` + `aria-controls`(펼칠 종료일 필드 id).
- **색 (토큰만, 임의 hex 금지):** off 트랙 = `--s-card-border-strong`(중성), on 트랙 = `--s-active-fill`(accent 보라, 라·다 동일 — Primary/세그먼트 채움과 같은 기준), 손잡이 = `--s-active-on`(흰색). 포커스 = `--s-focus-ring`(소형 컨트롤 2px 링, §5). 트랙·손잡이 `160ms` 트랜지션.
- **배치:** "방문 날짜/시작일" **라벨 줄 우측**(`flex justify-between`). 스위치 오른쪽에 12px `--s-sub` "종료일" 텍스트(`styles.periodToggleLabel`).

**② 펼침 애니메이션**
- 종료일 필드는 항상 마운트하고 `styles.periodEnd`(`grid-template-rows: 0fr` → on 시 `periodEndOpen`으로 `1fr`) + 내부 `periodEndInner`(`overflow:hidden`)로 **높이 트랜지션(200ms)**. `prefers-reduced-motion`이면 트랜지션 제거.

**③ 동적 라벨**
- 토글 **off**: 상단 날짜 필드 라벨 = **"방문 날짜"**.
- 토글 **on**: 상단 필드 = **"방문 시작일"**, 펼쳐지는 하단 필드 = **"방문 종료일"**.

**④ 표시 포맷 (상세 vs 카드 분리)**
- **상세 화면**(`VisitRecordBlock`): `formatDotDateRange(start, end)` — 요일 포함 풀 포맷. end 없거나 start와 같으면 단일 날짜(`formatDotDate`), 다르면 `"YYYY.MM.DD (요일) ~ YYYY.MM.DD (요일)"`.
- **리스트 카드**: 단일·기간 **모두 요일 생략·연도 2자리로 통일**(`ActivityCard` 단일 = `formatDotDateCompact`, 기간 = `formatDotDateRangeCompact` → `"26.06.25 ~ 26.06.28"`). 연도는 생략하지 않고 2자리로 표기한다(수년 뒤 올해/작년 구분). 억지로 한 줄에 맞추지 않으며 두 줄로 감기는 것은 허용. **상세 규칙과 실측 근거는 §8-A 참조**(단일 출처).
- place는 상세는 end=null로 항상 단일 날짜, 카드는 `formatDotDateCompact`(§8-A).
- **보존(리셋 아님):** "가보고 싶은 곳으로 되돌리기"(wishlist 전환) 시 `status`만 바뀌고 `visited_at`/`visited_end_at`/`rating`/`review_note`는 지우지 않는다 — 다시 "다녀온 곳"으로 전환하면 `VisitedDialog`가 이 값들로 프리필된다(공유 patch `REVERT_TO_WISHLIST_PATCH`, `src/lib/revertPatch.ts`). 되돌리기 확인 다이얼로그 문구는 §10-H 참고.

---

## 5. 상호작용 표준 (포커스 · 활성 · hover · 눌림)

왜: 활성/선택/포커스 색을 **단일 토큰 세트**로만 참조해, 활성색 변경 시 한 곳(`screens.module.css` `.page`)만 고친다. 요소별 하드코딩 금지.

**활성 토큰** (라이트 / 다크):
| 토큰 | 라이트 | 다크 | 의미 |
|---|---|---|---|
| `--s-active-fill` | `#7c3aed` | `#7c3aed` (재정의 없음) | StepDots 진행점 등 단색 채움 전용 |
| `--s-active-on` | `#ffffff` | `#ffffff` | 채움 위 글씨/아이콘 |
| `--s-active-line` | `#7c3aed` | `#7c3aed` | 활성/포커스 보더·링 |
| `--s-active-text` | `#7c3aed` | `#d8b4fe` | 외곽선형 활성(토글/필터버튼) 글씨·아이콘 |

**포커스 글로우 토큰** (full shadow 값으로 토큰화 — 사용처는 `var()` 참조만):
| 토큰 | 라이트 값 | 다크 값 | tier |
|---|---|---|---|
| `--s-active-glow` | `0 0 0 3px rgba(124,58,237,0.2)` | `0 0 0 3px rgba(192,132,252,0.2)` | 입력 필드 (3px · 알파 0.2 은은) |
| `--s-focus-ring` | `0 0 0 2px rgba(124,58,237,0.5)` | `0 0 0 2px rgba(192,132,252,0.5)` | 소형 컨트롤 (2px · 알파 0.5) |
| `--s-focus-ring-card` | `0 0 0 3px rgba(124,58,237,0.5)` | `0 0 0 3px rgba(192,132,252,0.5)` | 카드·박스형 (3px · 알파 0.5) |

> **선택 컨트롤 활성 = 연한 틴트 (확정).** 칩/세그먼트/옵션카드의 활성은 **단색 채움 금지** → `--s-accent-soft-bg` 틴트 + `--s-active-line` 보더 + `--s-active-text` 글씨. 단색 채움은 **"지금 누를 단 하나의 CTA"에만**. §5-A 참조.

### 포커스 글로우 표준 (확정 — 이 표에 없는 요소에도 이 기준으로 적용)

| tier | 대상 요소 | 표현 | CSS 참조 |
|---|---|---|---|
| **입력 필드** | `.searchInput` / `.plainInput` / auth `.input` / `.dateTrigger` | border + 3px glow 알파 0.2 | `box-shadow: var(--s-active-glow)` |
| **소형 컨트롤** | `.segmentBtn` / `.chip` / `.filterToggle` / `.resetBtn` / `.option` / `.tab` / `.backLink` / `.brandLink` / `.ratingStar` / `.dialogCloseBtn` / FAB / auth 버튼 / shadcn `default`·`secondary`·`ghost`·`link`·`outline`·`destructive` | border(또는 color) + 2px glow 알파 0.5 | `box-shadow: var(--s-focus-ring)` |
| **카드·박스형** | `.cardInteractive` (Link 포함 `:has(a:focus-visible)`) / `.optionCard` | border + 3px glow 알파 0.5 | `box-shadow: var(--s-focus-ring-card)` |
| **인라인 텍스트 링크** | auth `.link` / `.textLink` / 참고 링크 `<a>` | outline none + accent 색 + 2px underline | CSS underline |
| **중성 보조** | `.iconBtn` / `.mapActionBtn` / `HomeMenu` / DropdownMenuItem | hover와 동일 중성 면 (글로우 없음) | §7 그대로 유지 |

**규칙:**
- 모든 `:focus-visible` box-shadow는 `var(--token, fallback)` 참조. 리터럴 `0 0 0 Xpx rgba(...)` 하드코딩 금지.
- 카드 내부 `<a>` 요소는 `outline: none` (`:has(a:focus-visible)` 규칙이 카드 전체에 글로우).
- **portal scope**: `.dialogPopup`(body portal)은 `.page` `--s-*` 상속 불가 → `.dialogPopup` 다크 블록에 `--s-focus-ring` / `--s-focus-ring-card` 재선언(이미 적용). 새 portal 루트 추가 시 동일하게.
- 브라우저 기본 outline 방치 금지. 표시가 없으면 위 tier에서 해당하는 것을 적용한다.
- **shadcn Button 계열은 `globals.css`의 `[data-slot='button']:focus-visible { box-shadow: var(--s-focus-ring) !important; }` 한 규칙이 전 variant(destructive 포함) 공통으로 담당한다** (dark/hover/focus 정합화 패스 신규). `button.tsx` 안의 `focus-visible:ring-ring/50` Tailwind 클래스는 그대로 있지만 이 규칙에 덮어써진다 — 실사용 색은 항상 `--s-focus-ring`. `!important`가 필요한 이유: `[data-slot='button']`은 순수 속성 선택자라 CSS Module의 "pure selector" 제약(로컬 클래스 필수)에 걸려 `screens.module.css` 등에 둘 수 없고, `globals.css`에 두면 이 프로젝트 Tailwind v3(`@layer` 미사용)의 유틸리티 방출 순서가 소스 위치와 무관하게 재배치돼 일반 명시도로는 이기지 못하는 경우가 실측으로 확인됨 — 이 한 규칙만 예외적으로 `!important` 사용.

### 새 인터랙티브 컴포넌트 추가 시 절차

1. **tier 판단**: 위 표에서 해당 tier를 결정.
   - 버튼/탭/링크/날짜 트리거 → 소형 컨트롤 (`var(--s-focus-ring)`)
   - 클릭 가능한 카드/풀폭 옵션 박스 → 카드·박스형 (`var(--s-focus-ring-card)`)
   - 텍스트 입력/textarea → 입력 필드 (`var(--s-active-glow)`)
   - 문장 내 텍스트 링크 → outline none + accent 색 + underline
   - 도구 버튼(아이콘 전용) → 중성 면 (hover 패턴 유지, `.iconBtn` 참조)

2. **CSS 추가** (`screens.module.css`, `var()` 참조 필수):
   ```css
   /* 소형 컨트롤 */
   .myButton:focus-visible {
     outline: none;
     box-shadow: var(--s-focus-ring, 0 0 0 2px rgba(124, 58, 237, 0.5));
   }
   /* 카드·박스형 (내부 Link 포커스도 카드에 글로우) */
   .myCard:focus-visible,
   .myCard:has(a:focus-visible) {
     outline: none;
     border-color: var(--s-card-hover-border, rgba(168, 85, 247, 0.4));
     box-shadow: var(--s-focus-ring-card, 0 0 0 3px rgba(124, 58, 237, 0.5));
   }
   .myCard a:focus-visible { outline: none; }
   ```

3. **portal 체크**: `.page` 밖 렌더 시 → `.dialogPopup` 다크 블록에 `--s-focus-ring` / `--s-focus-ring-card` 재선언 필요 (없으면 다크에서 글로우가 라이트색 fallback으로 뜸).

4. **라이트/다크 확인**: 라이트는 보라(`rgba(124,58,237,...)`), 다크는 라벤더(`rgba(192,132,252,...)`) 톤.

### 카드 내부 행(statRow) 포커스 — inset 링 패턴

카드 안에 행(`<a>`)이 있는 구조(홈 타일은 `statSectionCard`와 `statRow`가 같은 `<a>` 요소 — § 3-C)는 **overflow가 잘려 외부 글로우가 안 보인다**. 이 경우 `inset` 그림자로 카드 안쪽에서 링을 그린다:

```css
.statRow:focus-visible {
  outline: none;
  box-shadow: inset var(--s-focus-ring, inset 0 0 0 2px rgba(124, 58, 237, 0.5));
}
```

- `inset` 키워드로 링이 요소 **내부**에 그려져 overflow:hidden 컨테이너 클리핑 문제를 우회한다.
- 카드 자체 `:has(a:focus-visible)` 규칙(카드·박스형 tier)과 **충돌 없음** — `statSectionCard`는 `cardInteractive`가 아니라 조연 컨테이너라 `:has` 규칙 미적용.
- 적용처: `statRow`처럼 **카드 내부에서 overflow 밖으로 글로우가 나갈 수 없는 `<a>`/`<button>` 행**. 컨테이너가 `overflow:visible`이면 일반 외부 글로우 패턴(카드·박스형 tier) 사용.

**활성 칩/세그먼트 규칙:** `styles.chipActive` / `styles.optionActive` / `styles.optionCardActive`는 **틴트**(`--s-accent-soft-bg` 배경 + `--s-active-line` 보더 + `--s-active-text` 글씨, weight 500). `/list` 상태 토글(`styles.segmentBtnActive`)은 별개 패턴 — iOS식 "흰 면 떠오름 + 보라 테두리"(§5-A 참조).

**`:active`(눌림) 표준:**

| 요소 군 | 표현 |
|---|---|
| 채움형 CTA · 패스코드 키 | `scale(0.96)` + inset 눌림 그림자 |
| 선택·컨트롤 버튼(칩·세그먼트·필터 등) | `scale(0.97)` — 칩·폼 선택 옵션·목록 탭·필터 토글/초기화·날짜/시간 지우기 |
| 탭 카드(`.cardInteractive`) | `scale(0.98)` — hover 부상 취소 겸 터치 눌림. 보더·그림자 변화 없음(스크롤 스침 깜빡임 방지). 내부 ⋮(button) 누르는 동안엔 미적용(`:not(:has(button:active))`) |
| 홈 추천 CTA 배너(`.ctaCard`, 터치) | 배경 오버레이 16% · 즉시 표시 · 140ms 복귀 (§3-D) |
| 옵션 카드(`.optionCard`, 추천 위저드) | `scale(0.98)` — 탭 카드와 같은 값(전체 폭 카드에서 0.97 은 과함). hover 부상 취소 겸. 색·보더 불변 |
| 유틸 아이콘 버튼(`.headerNavBtn`·`.iconBtn`·`.mapActionBtn`·`.dialogCloseBtn`) | hover 와 같은 면(라이트 `--s-card-border-strong`+`--s-ink` / 다크 `--s-accent-soft-bg`+`--s-accent`) + scale(박스별 수축 ≈3px: 40px `0.92` / 36px `0.91` / 28px `0.90`). 타이밍은 아래 공통 규칙. `@media(hover)` 밖 — 터치에서도 발동 |
| 링크 안내 배너(`a.notice`) | `scale(0.98)` — 정적 안내 배너에는 미적용 |
| 입력 필드 · 텍스트 링크 | active 없음 |

원칙: focus(글로우/보더/면)는 정적 표시, active(눌림)는 순간 물리 변형(scale) → 동시에 같은 모습이 되지 않는다.

**공통 눌림 타이밍 (탭 카드 · 옵션 카드 · 선택 컨트롤 · 안내 배너 링크 · 유틸 아이콘 버튼):**
- 누를 때: `:active` 에 `transition-duration: 0ms` — 즉시 눌림 상태.
- 뗄 때: 기본 규칙의 `200ms ease-out` 으로 복귀(카드·옵션 카드·칩은 transform, 나머지 선택 컨트롤·안내 배너 링크는 scale, 아이콘 버튼은 background·color·transform).
- hover 진입 속도는 hover 규칙에 기존 값(카드 160ms ease / 옵션 카드 150ms / 아이콘 140ms, X 150ms)을 다시 선언해 유지(칩은 hover 가 transform 을 안 바꿔 불필요). hover 이탈은 기본 규칙을 따르므로 200ms ease-out.
- 이유: iOS 짧은 탭은 `:active` 가 아주 잠깐만 유지돼, 진입 트랜지션이 있으면 끝값에 닿기 전에 풀려 눌림이 거의 안 보였다(사용자 실기기 관찰, 261121).

**선택 후 자동 전환 (추천 위저드 `.optionCard` 단일 선택 단계):**
- 선택값(선택됨 틴트+보라 보더)은 즉시 반영하고, 단계 전환·히스토리 기록은 `SELECTION_ADVANCE_DELAY_MS`(150ms) 뒤에 한다 — `useDelayedAdvance`(`src/hooks/useDelayedAdvance.ts`).
- 이유: 선택 즉시 전환하면 누른 카드가 손을 떼자마자 사라져 눌림·선택 표시가 보일 틈이 없다(사용자 실기기 관찰, 261121).
- 대기 중 다시 누르면 무시(연타·다른 카드 중복 선택으로 두 번 넘어가지 않음, 첫 선택 유지). 다른 경로의 단계 변경(이전·다음 버튼, 처음부터, 브라우저 뒤로가기)은 대기 전환을 취소한다.
- 전환 뒤 새는 탭 차단: 선택 카드는 `onPointerDown` 시각을 기록하고, 포인터 탭은 그 pointerdown 이 **직전 자동 전환 + `ADVANCE_TAP_GUARD_MS`(300ms) 이후**일 때만 받는다. ① 이전 단계에서 시작된 탭 ② 전환 직후 시작된 더블탭의 두 번째 탭이 같은 자리에 렌더된 다음 단계 카드를 고르지 않게(사용자 실기기 관찰, 261122). 300ms 는 iOS 더블탭 간격 수준이고, 새 질문을 보고 고르는 의도적 탭은 이보다 빠르기 어렵다. 키보드 선택(click detail 0)·첫 단계는 영향 없음.
- 적용 대상: 활동 위저드 1~3단계(기간·시간대·장소 유형), 다이닝 위저드 1단계(식사). 복수 선택(카테고리 칩)·"다음" 버튼으로 넘어가는 단계는 해당 없음.

iOS Safari 의 `:active` 는 조상에 touchstart 리스너가 있어야 발동한다 — React 가 루트(`document`)에 passive touchstart 를 등록하므로 앱 전역에서 별도 조치(`ontouchstart=""` 등) 없이 발동한다.

---

## 5-A. 상태 표현 위계 + hover 언어 (이번 세션 확정)

왜: hover와 "선택됨"을 요소마다 다르게 칠하지 않도록 **두 축**(① 채움 위계 ② hover 언어)을 한 원칙으로 고정한다. 추천 화면·`/list`·추가/수정 폼이 모두 같은 결로 읽혀야 한다.

### 채움 위계 (단색은 CTA 하나에만)

- 공용 `Button`의 채움 배경은 `background-clip: border-box`로 투명 보더 아래까지 칠한다. 채움 면과 outline 테두리의 외곽 높이는 같은 버튼 박스 높이에 맞춘다. 포커스 링과 그림자는 면 높이에서 제외한다.
- **단색 채움**(`--s-active-fill`/`--s-active-line` 솔리드 + 흰 글씨): **"지금 누를 단 하나의 CTA"에만.** 등록(`/activities/new`·`/places/new`의 흐름을 끝내는 Primary)·저장(인라인/상세 Primary)·추천 "다른 추천 보기" — `styles.detailPrimaryBtn`(`--s-active-line`). 같은 생성 폼의 "저장하고 계속 등록하기"는 흐름을 유지하는 보조 액션이므로 outline(§4-A).
- **그라데이션 채움**(`styles.gradIcon`, `--s-grad`): **단독 진입 버튼에만** — 빈상태 "첫 활동/장소 추가하기"(`EmptyState`)·추천0개 "활동/장소 추가하기"(추천 위저드, **버튼이 1개일 때만**). 버튼이 2개인 박스(예: 활동 추천0개 "더 짧은 일정도 볼까요?" + "추가하기")는 **둘 다 그라데이션 금지** — Primary는 `detailPrimaryBtn` 단색, 보조는 outline.
- **선택됨/활성**(옵션 카드·칩·세그먼트·필터 칩): **단색 채움 금지** → `--s-accent-soft-bg` 틴트 + `--s-active-line` accent 보더 + `--s-active-text` accent 글씨/체크 + **weight 500**. (`styles.chipActive`/`styles.optionActive`/`styles.optionCardActive`)
  - **다크 틴트 밝기 규칙(확정)**: 다크 `--s-accent-soft-bg`는 카드면(`--s-card-bg` `#241a36`)보다 **분명히 밝아야** 한다(현재 `#573f7f`) — 보라 테두리에만 의존하지 않고 **면 색만으로도 선택이 구분**되도록. 라이트는 비선택 흰 배경과 또렷이 구분되는 연보라(fallback `#f6f1ff`). 비선택과 위계가 깨질 만큼 과하게 올리지는 않는다.
- **예외(단색 유지)**: **StepDots 진행 점** — "선택 상태"가 아니라 위치 표시라 `--s-active-fill` 단색 유지. (날짜 선택은 네이티브 `<input type="date">`로 전환되어 캘린더 선택일 렌더는 OS가 담당 — 우리 토큰 예외 대상 아님, §4-A.)

### 앱 전역 선택/활성 공통 언어 = 보라 테두리 (`--s-active-line`)
- 탭 밑줄, 검색바 포커스 보더, 필터 펼침 보더(`filterToggleActive`), 칩/옵션 선택 보더, 토글 선택 링이 **모두 `--s-active-line`(`#7c3aed`, 라·다 동일) 1px**을 공유한다. **새 선택 UI도 이 보라 테두리를 따른다.**
- 칩·옵션은 "틴트 + 보라 테두리", 토글은 "흰 면 떠오름 + 보라 테두리"로 면 처리는 다르되, **테두리 언어는 공통**. 검색바 포커스만 추가로 3px 글로우(입력 전용, §5).

### 토글(세그먼트) 선택 = iOS식 "흰 면 떠오름 + 보라 테두리" (확정)
- `/list` 상태 토글(`.segment`/`.segmentBtnActive`)은 칩의 **틴트 채움과 구분되는 별개 패턴**.
- **트랙**: 카드면보다 한 단계 어두운 중성 그루브(`var(--s-track, --s-card-border-strong)` — 라이트 `#eceaf3` / 다크 `#1b1430`).
- **선택칸**: 트랙 위로 **밝은 면이 떠오름** — 라이트 흰 면(`--s-card-bg` `#ffffff`) / 다크 한 단계 밝은 raised 면(`--s-raised` `#2f2647`). + `--s-active-line` 보라 1px 링(`box-shadow 0 0 0 1px`) + `--s-active-text` 보라 글자 + **weight 600**. 중성 그림자는 약하게(`0 1px 2px rgba(0,0,0,.06)`)만 — 떠오름은 트랙↔선택칸 면 명도차가 담당.
- 비선택칸은 `transparent`(트랙 그루브가 비침).

### hover 언어 — "콘텐츠 vs 유틸리티" (의도된 구분)
- **콘텐츠 요소**(카드·칩·옵션 카드 — 사용자가 *고르는* 대상): hover = **accent 보더**. 카드 `--s-card-hover-border`(라벤더 알파), 칩·옵션 비활성 `--s-active-line` 보더. **추천 위저드 옵션 카드(`.optionCard`)는 hover 시 리스트 카드(`.cardInteractive`)와 동일한 부상**(`translateY(-2px)` + `--s-card-shadow-hover`, `@media(hover)` 한정·`:active`에서 `translateY(0)`).
- **유틸리티 아이콘 버튼**(도구 — `.headerNavBtn` 검색/홈/메뉴, `.iconBtn` 카드 ⋮케밥(로그아웃은 햄버거 메뉴 항목), ghost `X` 닫기): hover = **중성 회색**(라이트 `#eceaf3`=`--s-card-border-strong`, 다크 보라 소프트 `--s-accent-soft-bg`). §7·§10-B·금지규칙 4 그대로 유지 — accent로 **바꾸지 않는다**.
- **모바일 sticky hover 방어**: `.headerNavBtn:hover`는 반드시 `@media (hover: hover)` 안에서만 적용한다. iOS WebKit에서 터치 후 클라이언트 라우팅으로 같은 좌표의 헤더 버튼이 재사용될 때 hover 시각 상태가 남는 것을 막기 위한 공용 규칙이며, 검색·홈·메뉴에 모두 적용된다. `:focus-visible`은 키보드 접근성 상태이므로 hover 미디어쿼리와 합치지 않고 항상 별도로 유지한다. **다크 오버라이드도 같은 규칙**: `@media (prefers-color-scheme: dark)` 블록에서 `:hover`를 `:active`·`:focus-visible`과 한 셀렉터로 묶지 않는다 — 다크 hover는 `@media (hover: hover) and (prefers-color-scheme: dark)`로 분리한다. 라이트만 가드하고 다크 블록에 `:hover`를 섞으면 다크모드 iPhone에서만 sticky hover가 재발한다(설정 메뉴 첫 줄, 261202). 적용처: `.headerNavBtn`·`.statRow`·`.menuRow`.
- **둘이 다른 건 버그가 아니라 의도**다: 고르는 콘텐츠는 accent로 "선택 가능"을 암시, 도구 버튼은 중성으로 차분하게. (하단 삭제 `styles.detailDeleteBtn`만 destructive 틴트 — 별도 예외.)

### 카드 ⋮ 메뉴 열림 강조
- `/list` 카드(`ActivityCard`/`PlaceCard`)는 ⋮ 메뉴가 열린 동안 카드 보더를 **hover와 동일 톤**(`--s-card-hover-border`)으로 유지한다. 트리거의 `aria-expanded="true"`를 카드가 `:has([aria-expanded='true'])`로 반영(`screens.module.css` `.cardInteractive`). **보더만** — 그림자·`translateY` 없음(메뉴 조작 중 카드 들썩임 방지). `@media(hover)` 밖이라 **마우스·터치 모두** 강조. `hideMenu` 결과 카드(추천)는 트리거가 없어 미적용.

### 카드 ⋮ 메뉴 항목 (ItemMenu)

`ActivityCard`/`PlaceCard`의 ⋮ 메뉴(`ItemMenu`) 항목 구성. 문구는 `STATUS_MENU_LABELS`(`src/lib/labels.ts`) 참조.

- **미방문(wishlist)**: 정보 수정 → **카테고리 변경** → 복사하기 → **언제 갈까요?**(값 없을 때, `PlannedAtDialog` 오픈) / **방문예정일 지우기**(값 있을 때, `PlannedAtClearDialog` 확인 후 바로 지움(확인 버튼 "지우기") — 날짜 수정은 카드 메뉴에서 제외, 상세 연필로만; `Calendar` 아이콘) → 다녀온 곳으로 → (구분선) 삭제
- **방문완료(visited)**: 정보 수정 → **카테고리 변경** → 기록 수정 → 복사하기 → 가보고 싶은 곳으로 → (구분선) 삭제
- **카테고리 변경**(`FolderInput` 아이콘): **정보 수정 바로 아래**, 두 상태 모두 노출. `CategoryChangeSheet` 를 연다 — 모바일은 하단 고정 바텀시트(위 모서리만 둥글게, 아래에서 슬라이드), `sm` 이상은 기존 다이얼로그 중앙 배치. 목록은 2열 그리드의 `.option`/`.optionActive`(40px, 폼 선택형 옵션과 같은 활성 언어) + `CategoryIcon` + 현재 값 `Check`. **행을 누르면 즉시 저장**(확인 버튼 없음 → §11 입력 다이얼로그지만 CTA 없이 상단 `X` 만), 저장 중엔 누른 행의 체크 자리를 `Loader2` 로 스왑하고 나머지 행은 잠근다. 현재 값을 다시 누르면 저장 없이 닫는다. 저장은 정보 수정과 같은 `useUpdatePlace`/`useUpdateActivity` PATCH(`category_id` 만), 성공 토스트 `'{카테고리}'로/으로 옮겼어요`(조사는 `roParticle`, `lib/josa.ts`).
- **캘린더에 추가**(`CalendarPlus` 아이콘, §10-L): **복사하기 바로 아래**, 날짜가 있을 때만 노출(`onAddToCalendar` prop 이 있을 때만 그린다 — 위시리스트는 예정일, 다녀온 곳은 방문일 기준)

**순서 근거**: 정보 수정·기록 수정·복사하기·방문 예정일 등록/지우기는 편집·생성 계열 일반 액션(상태 변경보다 위), 상태 변경(다녀온 곳으로/가보고 싶은 곳으로)은 그 아래, 삭제는 파괴적 액션이라 맨 끝. **구분선은 삭제 앞 하나만** 둔다(중간 구분선 없음). 복사하기는 상세 등록 정보 블록의 단독 복사 버튼(§10-B, `DetailBlock` `onCopy`)과 동일 액션이며 `stashActivityDuplicate`/`stashPlaceDuplicate`(`src/lib/duplicatePrefill.ts`) 공용 헬퍼로 DB 즉시 생성 없이 신규 폼 prefill 로 이동한다.

### 토큰 공유 주의
- `--s-active-fill`/`--s-active-line`은 `/list` 필터 칩·세그먼트·상태 토글과 **공유**된다. 상태 색을 바꿀 땐 토큰 정의값을 건드리지 말고 **사용처 클래스**(`.chipActive` 등)에서만 조정한다 — 토큰값을 바꾸면 StepDots·CTA까지 휩쓸려 회귀한다.

---

## 5-B. destructive(삭제) 소프트 배경 — 공통 토큰 + 표면별 분리 (확정)

왜: 삭제 hover/채움의 빨강 틴트가 화면마다 다른 불투명도로 흩어져 있었다. **표면색이 같은 곳은 공통 토큰으로 묶고, 표면이 다르면 같은 불투명도를 강요하지 않는다** — 불투명도 틴트는 표면이 어두울수록 perceptually 묽게(빨강이 아니라 면색처럼) 읽히기 때문이다.

### 공통 토큰 (표면 `#241a36` 전용) — `globals.css`
`--destructive`(`0 84% 60%`) 위에 알파를 얹은 소프트 배경. 라이트보다 다크를 한 단계 진하게(다크면에선 같은 알파가 묽게 읽힘 → 드롭다운 hover 기준 CR≈1.23로 맞춤):

| 토큰 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--s-destructive-soft-bg` | `hsl(var(--destructive) / 0.1)` | `hsl(var(--destructive) / 0.18)` | 삭제 hover·소프트 채움 기본 |
| `--s-destructive-soft-bg-strong` | `hsl(var(--destructive) / 0.2)` | `hsl(var(--destructive) / 0.3)` | hover 강조·active 단계 |

- **portal 상속**: 드롭다운·다이얼로그는 body로 portal돼 `.page`의 `--s-*`를 못 받는다 → 이 토큰은 **`:root` 전역 정의 + `@media (prefers-color-scheme: dark)`로 다크 오버라이드**해 portal에서도 상속되게 한다.
- 적용처(둘 다 표면 `#241a36`):
  - **드롭다운 삭제 항목 hover**: `[data-slot='dropdown-menu-item'][data-variant='destructive'][data-highlighted]` → `background: var(--s-destructive-soft-bg)`. 단일 규칙(specificity `0,3,0`)이 다크 일반항목 규칙(`0,2,0`)을 이겨 모드 분기 없이 적용.
  - **삭제 확인 다이얼로그 버튼**(`Button variant="destructive"`, `DeleteConfirmDialog`): rest `bg-[var(--s-destructive-soft-bg)]` / hover `bg-[var(--s-destructive-soft-bg-strong)]`. (옛 `dark:bg-destructive/*`는 `.dark` 미적용이라 죽어 다크에서 라이트값으로 묽게 떴음 → 토큰으로 교체해 다크에서 의도대로 진해짐.)

### 표면이 다르면 같은 불투명도를 강요하지 말 것
상세 하단 삭제 버튼(`.detailDeleteBtn`)은 드롭다운/다이얼로그(`#241a36`)보다 **더 어두운 페이지 배경(`#0a0712~#120c1e`)** 위에 있다. 공통 토큰의 다크값(`0.18`)은 이 표면에서 미달(CR≈1.20)이라 **공통 토큰을 쓰지 않고** 이 표면에 맞춘 값을 `@media`로 직접 적용한다:

| 상태 | 라이트 | 다크(이 표면 전용) |
|---|---|---|
| hover | `var(--s-destructive-soft-bg)` = `/0.1` (공용 토큰 재사용, 舊 `/0.15`에서 정정·PR #93) | `/0.20` (CR≈1.23 — 드롭다운 기준과 동급) |
| active | `/0.2` (불변) | `/0.26` (CR≈1.36) |

→ **원칙: 빨강 틴트의 불투명도는 "표면색"에 종속된다.** 새 destructive 면을 추가할 때 표면이 `#241a36`면 공통 토큰을, 더 어둡거나 밝은 표면이면 그 표면에서 기준 대비(hover CR≈1.23)를 맞춘 값을 별도로 정한다.

### 소프트 배경과 섞지 않는 것 (분리 유지)
- **삭제 글자·아이콘 색(`text-destructive`)**: 전경색이라 솔리드 `hsl(var(--destructive))` 단일 출처. 소프트 배경 토큰에 섞지 않는다.
- **폼 오류 표시(`aria-invalid` border/ring)**: "삭제"가 아니라 "검증 오류" 의미축 — 빨강을 공유하지만 역할이 달라 별도 유지.

---

## 5-C. 상태 안내 배너 (Notice) — 카드와 분리된 계위 (신규, 260909·260911, PR #124·#126)

왜: 콘텐츠를 반복해서 열어보는 "카드"(흰 면 + 그림자 + hover 부상)와, 계정이 아직 갖춰지지 않은 상태를 알리는 **한시적 통보**(페어링되면 사라짐)는 계위가 다르다. 같은 카드 표면을 쓰면 추천 CTA·통계 행과 대등한 "기능 버튼 중 하나"로 읽혀 "아직 상태가 안 갖춰졌다"는 신호가 사라진다.

- **첫 사용처**: 홈의 "아직 혼자 쓰고 있어요"(SOLO 상태 파트너 초대 유도, `HomeDashboard.tsx` `PartnerInviteNotice`). 인증 화면의 초대 안내 배너(`auth.module.css` `.inviteNotice`)와 같은 시각 언어 — 새 색을 따로 만들지 않고 그 값을 `.page` 스코프 토큰으로 가져왔다.
- **클래스**: `styles.notice`(+ `styles.noticeIcon`/`noticeTitle`/`noticeDesc`/`noticeChevron`), `screens.module.css`.
- **표면**: 그림자·`translateY` 부상 **없음**. accent 틴트 면 + 틴트 보더만으로 분리.
  - `padding: 0.875rem 1rem`, `border-radius: 0.875rem`(14px)
  - 배경 `var(--s-notice-bg)` / 보더 `1px solid var(--s-notice-line)`
  - hover(`@media (hover:hover)`만, 모바일 sticky hover 방지): 면은 그대로 두고 보더만 `--s-active-line`로 또렷하게
  - focus-visible: `--s-focus-ring-card`
- **토큰값**:

| 토큰 | 라이트 | 다크 |
|---|---|---|
| `--s-notice-bg` | `#f6f1ff` | `#37265e` |
| `--s-notice-line` | `#ddd0fb` | `#57389f` |

  ⚠️ **다크값은 260911(PR #126)에 정정된 최신값이다.** 최초 도입값(`#2c2440`/`#4a3f63`, PR #124)은 카드 배경(`#241a36`, S35%)보다 오히려 채도가 낮아(S28%/22%) 다크모드에서 카드와 거의 구분되지 않는 회귀가 있었다 — 라이트가 카드(무채색)보다 채도 100%로 튀는 것과 같은 논리로, 다크도 카드보다 명도·채도 모두 또렷이 높여야 한다. **`--s-accent-soft-bg`를 그대로 재사용하지 않는 이유**: 그 다크값(`#573f7f`)은 칩 크기 기준으로 튜닝돼 있어 배너 면적에서는 과하게 뜬다.
- **배너 안 텍스트·아이콘은 전부 accent 톤**(`--s-active-text`) — 틴트 면 위 "외곽선형 활성" 톤(§5)과 같은 언어. 제목은 `--type-card-title-sm`, 설명은 `--type-preview-meta` + `opacity:0.85`.
- **배치**: 카드 계열(추천 CTA·통계 행)보다 먼저 읽히도록 **제목/서브카피 바로 아래, CTA 카드 위**. 그라데이션 배지(`.gradIcon`)는 CTA 전용이라 쓰지 않는다(🚫 금지 규칙 9).
- **문구 원칙**: 선택지가 아니라 상태를 먼저 말한다 — "아직 혼자 쓰고 있어요"(상태) / "파트너를 초대해 함께 위시리스트를 쌓아보세요"(다음 행동). 페어링 완료 시 조건부로 렌더 자체를 하지 않는다(누를 수 있는 버튼을 남겨두면 서버가 409로 막아도 "눌러야 아는 실패"가 된다).
- **새 상태 배너를 추가할 때**: 이 클래스·토큰을 그대로 재사용한다. 카드(`styles.card`)로 감싸거나 그라데이션 배지를 붙이면 이 계위 분리가 무너진다.

---

## 6. 헤더(PageHeader) 통일 기준

왜: 홈과 `/list`의 로고~제목~서브카피 세로 간격을 픽셀 단위로 동일하게 유지하려고 **공용 `PageHeader`** 하나만 쓴다. 절대 화면마다 직접 헤더를 짜지 않는다.

복붙:
```tsx
<PageHeader title="우리의 위시리스트" homeNav />
// 홈에서는 homeNav 생략(로고가 링크 아님), 하위 화면은 homeNav={true}
// subtitle은 선택(optional). 홈만 재설계된 서브타이틀을 쓰고(아래 "홈 서브타이틀 재설계"), /list는 서브카피를 두지 않는다
```

- **홈 아이콘 표준 (필수)**: 홈(`/`)을 제외한 **모든 화면**의 우측 상단에 `.headerNavBtn`(40px 박스/22px `Home` 글리프) 홈 아이콘을 둔다. 위치는 **헤더 우측 고정**. `/list`는 `PageHeader`의 `homeNav`로 로고와 함께 두 곳 모두 홈을 가리키는 것이 의도된 예외(중복 유지). 그 외 하위 화면(상세·신규 등록·추천 위저드 전 단계·`/account`·`/account/delete`·`/partner`·`/partner/info`)은 `PageHeader`가 없는 "뒤로가기 줄 + 제목" 구조라 공용 **`TopBar`**(`src/components/TopBar.tsx`)를 쓴다: `<TopBar>{좌측 뒤로가기}</TopBar>`(좌측 링크는 항상 둔다 — §13) — 우측 홈 아이콘은 TopBar가 렌더하고 줄 높이(20px)는 기존 텍스트 링크와 동일하게 유지(`-my-3`). 위저드처럼 아래 간격이 필요하면 `className="mb-3"`. 새 버튼 스타일·클래스를 만들지 말 것.
- **브랜드 줄**: `MiniHeart`(보라→핑크 그라데이션 하트, `h-6 w-6` / lg `h-7 w-7`) + `Today Date` 텍스트(`styles.brand`: `1rem`/weight 500/letter-spacing `-0.01em`, lg `text-lg`), 둘 사이 `gap-2.5`. 우측 아이콘 그룹(`flex items-center gap-0`)은 **검색 버튼(`HomeSearchButton`, 홈 전용 = `homeNav=false`)** + 홈 버튼(하위 화면 = `homeNav=true`) + 햄버거 메뉴(`HomeMenu`), 모두 `.headerNavBtn`(40px 박스 + 22px 글리프, §7 참고). **아이콘 간 gap은 0px** — 각 아이콘의 40px 박스 자체는 그대로 두고 사이 간격만 붙여 시각적으로 조밀하게 한다. 검색과 홈 버튼은 상호 배타(검색=홈, 홈 버튼=하위 화면). 검색 버튼은 클릭 시 검색어 입력 오버레이(§11 입력 폼 다이얼로그)를 띄운다.
- **홈 브랜드 버튼**: 홈에서 하트와 Today Date 글자를 누르면 당겨서 새로고침과 같은 조회로 카드의 목록 건수와 미리보기를 갱신한다. 기존 브랜드 배치와 `.brandLink` 포커스 링을 사용한다. `/list`의 브랜드는 홈으로 이동하는 링크다.
- **제목 블록 간격**: 헤더 → 제목 블록 `mt-6 lg:mt-8`(24/32px, 공용 `PageHeader`).
- **타이틀 아래 간격(다음 요소에 맞춰 조정)**: `/list`는 서브카피가 없어 타이틀 바로 아래 요소와의 간격이다(홈은 서브타이틀이 있어 서브타이틀 아래 간격 — 홈 CTA `mt-5`, 아래 "홈 서브타이틀 재설계"). 다음 요소의 **자체 패딩까지 고려**해 두 화면이 비슷한 시각적 공백으로 읽히게 한다.
  - 서브카피가 **없는** 화면에서 타이틀 바로 아래 **카드**(탭 같은 별도 상하 패딩 없음)가 오면 `mt-6`(24px). (홈은 서브타이틀 복귀로 CTA 그리드가 `mt-5`(20px) — 서브타이틀 줄이 이미 호흡을 만든다.)
  - 리스트(`/list`)처럼 **자체 상하 패딩(~10px)이 있는 탭**이 오면 `mt-4`(16px) — `ListView` `tabBar`. 탭 글자 박스 상단까지가 타이틀 박스 하단에서 16+10=26px로, 홈 카드 상단 24px과 같은 리듬이다. (margin만 홈과 같은 24px로 맞추면 탭 패딩이 더해져 리스트가 더 넓어 보인다 — 그래서 margin 숫자는 홈보다 작게 둔다.)
  - 원칙: 균등한 마진 숫자 맞추기가 아니라 **눈에 보이는 공백**을 두 화면에서 맞춘다.
- **제목** `styles.pageTitle`: `font-size 1.7rem`(~27px), lg `1.875rem`(30px) / **weight 600 (semibold)** / letter-spacing `-0.01em` / line-height `1.2`. (bold 700 아님 — 중간 톤)
- **서브카피** `styles.pageSubtitle`: `margin-top 0.25rem`(lg `0.375rem`), `font 0.875rem`(lg `1.125rem`), color `sub`. `subtitle` prop을 넘길 때만 렌더. **홈은 "우리 둘의 데이트를 채워가는 공간"을 쓰고, `/list`는 쓰지 않는다**(타이틀 한 줄 유지).
- **홈 서브타이틀 재설계 (단순 복원이 아님)**: PR #145에서 홈 서브카피 "위시리스트에서 골라드릴게요 💜"를 삭제했다 — ① 바로 아래 CTA 카드 레이블("액티비티/다이닝 추천 받기")과 의미가 겹쳤고 ② 문구에 장식 이모지가 있었다. 이번에 같은 자리(타이틀 바로 아래, `PageHeader` `subtitle`)에 다시 들이는 서브타이틀은 **목적이 다르다**: 기능을 설명하지 않고 서비스의 성격·톤(두 사람이 함께 채워가는 공간)을 한 줄로 전한다. 규칙: ① 아래 카드·버튼 문구와 같은 말을 되풀이하지 않는다 ② 이모지·장식 기호 금지 ③ 한 줄(모바일 390px에서 줄바꿈 없음) ④ 스타일은 `pageSubtitle` 그대로(14px/PC 18px, `--s-sub`). 이 규칙을 어기는 문구로 바꾸면 PR #145가 지운 것과 같은 문제가 되살아난다. `/list`는 타이틀("우리의 위시리스트")이 이미 역할을 다하므로 서브타이틀을 두지 않는다.

---

## 7. 아이콘 규칙

왜: 아이콘은 `lucide-react` 단색 선으로 통일해 톤을 맞춘다. DB에 저장된 카테고리 이모지는 화면 아이콘으로 쓰지 않는다.

- 라이브러리: **`lucide-react`만** 사용. 기능 아이콘으로 **이모지 사용 금지**.
- 카테고리 아이콘은 이름→lucide 매핑(`src/lib/categoryIcons.ts`, `CategoryIcon` 컴포넌트로 렌더 — `src/components/track/categoryIcon.tsx`)으로만 고른다. DB `category.icon`(이모지)은 렌더하지 않는다. 장소 카테고리 "아시안"은 `Wheat`(곡물·쌀·면), "뷔페"는 `ChefHat`, "브런치"는 `EggFried`(모두 기존 카테고리 아이콘과 겹치지 않음). "디저트"는 018에서 제거됨(카페로 흡수). 액티비티 카테고리 "운동"은 `Dumbbell`, "쇼핑"은 `ShoppingBag`(019), "오락"은 `Gamepad2`(022). 순서는 DB `sort_order`: 레저·운동·쇼핑·체험·오락·문화·축제·자연·여행·미분류.
- **타입(액티비티/다이닝) 상징 아이콘 (신규 확정)**: 액티비티 = **`Sparkles`**, 다이닝 = **`UtensilsCrossed`**. "이 항목/진입점이 어느 타입인가"를 나타내는 자리에만 쓴다 — 홈 FAB 메뉴("액티비티 추가"/"다이닝 추가", `HomeFab`), 홈 바로가기 타일 칩(`HomeDashboard` `StatTile`), 추천 위저드 질문·결과 화면 상단 그라데이션 아이콘(`ActivityRecommendWizard`/`PlaceRecommendWizard`). 이 매핑을 한곳에 모은 파일은 없다(`categoryIcons.ts`는 카테고리명→아이콘, `labels.ts`는 시간대·장소유형 아이콘뿐) — (홈 추천 CTA 배너는 이미지 배너로 바뀌며 타입 아이콘을 두지 않는다 — § 3-D.) 각 사용처에 인라인으로 박혀 있으므로 바꿀 때 위 사용처를 함께 고친다. 예전 다이닝 상징은 `MapPin`이었으나 `MapPin`이 위치·지역 필드 아이콘과 겹쳐 `UtensilsCrossed`로 교체했다(다른 곳에 쓰이지 않던 아이콘이라 새로 충돌하지 않음).
  - **혼동 금지(같은 글리프 겹침 방지)**: `MapPin` = **위치(`location`) 데이터 필드**(`ActivityCard`·`PlaceCard` 정보 줄, `MapLink` 위치 라벨)만. `Compass` = **다이닝 지역(`area`)**(`PlaceCard` 배지 줄, `PlaceDetail` 지역 행) — 지역·위치가 같은 글리프로 겹치지 않게 분리. `Map` = 지도 앱 열기(`MapLink`). `Utensils` = **식사 시간대·"양식" 카테고리**(`PlaceCard`·`PlaceDetail` 식사시간, 위저드 점심 옵션, `categoryIcons`). 다이닝 **타입** 상징으로 `MapPin`/`Utensils`를 쓰지 않는다. 위저드 질문 화면처럼 `UtensilsCrossed`(타입)와 `Utensils`(점심 옵션)가 한 화면에 함께 나오는 곳은 크기·배경으로 구분된다(타입 = 그라데이션 면 `h-8 w-8` 배지 안 `h-5 w-5`, 점심 옵션 = 옵션 카드 안 작은 글리프).
- **아이콘 색 기준**:
  - 카테고리 아이콘 `styles.catIcon`: `--s-accent`(라이트 `#7c3aed` / 다크 `#c084fc`). 활성 칩 안에서는 `--s-active-on`(흰)으로 전환.
  - 메타 줄 아이콘(Clock/Sun/Moon/MapPin/Utensils 등):
    - **리스트 카드(ActivityCard/PlaceCard)**: 아이콘 색 지정 없이 부모 div(`styles.sub`) 상속.
    - **상세 화면(DetailRow 안)**: `styles.faint`(`--s-faint`) 명시 → 카테고리 아이콘(`styles.accent`)보다 한 단계 약한 위계. `className={cn('h-3.5 w-3.5 shrink-0', styles.faint)}` 패턴 사용.
  - **유틸리티 아이콘 버튼 기본 색·stroke (확정, 단일 출처 = `screens.module.css` 맨 아래 공통 블록)**: `.headerNavBtn`(검색·홈·메뉴, 40px/22px) · `.mapActionBtn`(연필·복사하기·지도·▾, 28px/16px) · `.iconBtn`(카드 ⋮ 36px/20px · 카테고리 관리 줄 36px/18px) · `.dialogCloseBtn`(다이얼로그 X, 28px/16px) 네 계열이 **같은 색·같은 stroke**를 쓴다. 색 = **라이트 `color-mix(in srgb, var(--s-ink) 50%, var(--s-sub))`**(≈ `rgb(66,65,90)`, 흰 배경 대비 ≈ 9.8:1) / **다크 `ink 30% + sub 70%`**(≈ `rgb(191,185,204)`, 카드면 대비 ≈ 8.6:1). **stroke 1.25**(lucide 기본 2 를 CSS 로 덮어씀). 새 토큰 없이 기존 `--s-ink`/`--s-sub` 혼합만 쓰고, `color-mix` 미지원 엔진용 폴백 줄(`--s-sub`)을 바로 위에 둔다. hover/focus 색·크기는 변경 없음(각 클래스의 상태 규칙이 더 높은 specificity 로 덮는다). `.dialogCloseBtn` 의 기본 색은 `dialog.tsx` Tailwind 유틸이 아니라 이 공통 블록이 정한다(유틸에는 hover 색만 남김). **다크가 라이트와 비율이 다른 이유**: 어두운 면 위의 가는 밝은 선은 같은 비율에서 더 밝고 굵게 번져 보여, 라이트와 같은 50% 로는 제목(ink)과 같은 "텍스트"로 읽혔다. 다크 렌더 비교(50/30/15%) 후 30% 로 확정. 배경: 헤더/카드 아이콘 이질감 해소(상세·계정 화면에서 두 계열이 처음 함께 보임), 색이 연하고 두께만 어중간히 줄어 투박해 보이던 문제 → 선은 더 가늘게, 색은 더 선명하게. 새 유틸 아이콘 버튼은 이 공통 블록의 선택자 목록에 클래스를 추가한다(색·stroke 를 개별 클래스에서 따로 선언하지 않는다). 후보 비교 기록: ink 100% 는 아이콘이 제목·본문 텍스트와 같은 진하기로 "텍스트"처럼 읽혀 기각, stroke 1.5 는 선이 굵어 기각, 현 색 유지+1.25 는 작은 아이콘이 거의 안 보여 기각.
  - 유틸리티 아이콘 버튼(`styles.headerNavBtn` / `styles.iconBtn`): 기본 색은 위 공통 혼합색, hover 시 라이트는 중성 면 `#eceaf3`+`ink`, 다크는 보라 소프트. `.headerNavBtn`은 검색·홈·메뉴 헤더 내비게이션 전용이고, `.iconBtn`은 카드 ⋮케밥과 카테고리 관리 줄 버튼(§10-L) 전용이다(로그아웃은 햄버거 메뉴 항목). (유틸리티 도구라 **중성 hover** 유지 — 콘텐츠 요소의 accent hover와 의도적으로 구분, §5-A.)
  - **키보드 포커스(`:focus-visible`) = hover와 동일한 중성 면** (`headerNavBtn`·`iconBtn`): 브라우저 기본 outline을 끄고(`outline:none`) 중성 회색 면으로 표시. **입력 글로우(box-shadow 링) 쓰지 않는다**(글로우는 입력 필드 전용, §5). `.headerNavBtn:hover`만 `@media (hover: hover)`로 제한하며 `:focus-visible`은 그 밖에 유지한다.
- **유틸 아이콘 글리프 크기 (탭타깃별 통일, 확정)**: **40px 박스(`.headerNavBtn` 검색·홈·메뉴) → 글리프 22px(`h-[22px] w-[22px]`)** / **36px 박스(`.iconBtn` 카드 ⋮케밥) → 글리프 20px(`h-5 w-5`, 아래 의도된 예외)** / **28px 버튼(`.mapActionBtn` — 위치 행 지도열기/▾ 인라인 액션 쌍 §10-I, 상세 블록 복사하기+연필 쌍 §10-B) → 글리프 16px(`h-4 w-4`)**. 박스 크기(40/36/28)는 아래 여백 비율 규칙으로 정한다(글리프 대비 한쪽 여백 0.375~0.41, 박스÷글리프 1.75~1.82배). `.mapActionBtn`(28px)은 **한 행에 두 버튼이 인접하는 인라인 액션 쌍 전용**의 컴팩트 예외 — 글리프 좌우 여백을 6px로 좁혀 두 버튼이 한 세트로 읽히게 한다. 단독 유틸 버튼에는 쓰지 않는다(40/36 유지).
  - **28px 사용처(`.mapActionBtn`) 전수 (261013)**: ① 위치 행 지도 열기·▾(`MapLink`, 행 flex 흐름, 쌍 gap 2px — 연필·복사하기 쌍과 같은 인접 쌍 규칙) ② 상세 카드 모서리 연필·복사하기(`DetailBlock`, absolute, 쌍 gap 2px, §10-B) ③ 닉네임 연필(`AccountInfoBlock`, 행 안 absolute 세로 중앙). 오른쪽 끝 기준은 **카드 콘텐츠 패딩 + 3px(글리프 기준)** — ①②가 한 열(§10-B·§10-I).
  - **탭 영역 트레이드오프(수용)**: 28px(그리고 헤더 40px·카드 ⋮ 36px도)는 44px 권장보다 작다. 44px는 플랫폼 가이드·WCAG 2.5.5(AAA)의 권장일 뿐 의무가 아니며 WCAG 2.2 AA(2.5.8) 하한은 24px이다. 28px는 글리프 간격을 좁히려고 박스를 줄인 의도된 선택이라 **투명 패딩 등 탭 영역 보완은 하지 않는다.** 사용자가 "누르기 불편하다"는 신호를 줄 때만 위 3곳(+상세 복사하기)을 **일괄** 재검토한다(일부만 고치면 다시 어긋남, PROJECT_CONTEXT §20).
  - **박스 크기 = 글리프 대비 여백 비율 (261013, 확정)**: 28/16 = 한쪽 여백 6px(0.375, 박스÷글리프 1.75) 를 기준으로, **헤더 `.headerNavBtn` 40/22**(여백 9px, 0.41, 1.82배)와 **카드 ⋮ `.iconBtn` 36/20**(여백 8px, 0.40, 1.80배)를 같은 비율대로 맞췄다. 종전 44/22(0.50)·44/20(0.60)는 28/16 쌍 옆에서 hover 면(보이는 박스)이 과하게 커 보여 줄였다. 44px는 Apple HIG·WCAG 2.5.5(AAA)의 권장일 뿐 의무가 아니고(WCAG 2.2 AA 2.5.8 하한은 24px) 이 앱은 28px를 이미 수용했으므로 근거로 삼지 않는다. 탭 영역은 헤더 한 변 91%(면적 83%), 카드 ⋮ 82%(면적 67%) — 보완 패딩은 넣지 않고 "누르기 불편하다"는 신호가 오면 28px 사용처와 함께 일괄 재검토한다(PROJECT_CONTEXT §20).
  - **카드 ⋮ `.iconBtn`만 글리프 20px (의도된 예외, 261013)**: 헤더 `.headerNavBtn` 글리프는 22px로 통일하는 것이 규칙이고 규칙 자체는 유지한다. 단 카드 ⋮(`ItemMenu`, `h-5 w-5`)만 20px을 유지한다. 근거: 22px로 올려 같은 조건(라이트/다크 × 390/1280)에서 20px과 나란히 캡처 비교한 결과, 카드 안에서는 ⋮ 세 점이 22px일 때 과하게 도드라져 제목·메타보다 시선을 끌었다(사용자 시각 판단). 헤더 아이콘은 카드 밖 독립 클러스터라 22px이 어울리지만, 카드 ⋮는 제목·메타 줄과 같은 면 안에 있어 한 단계 작아야 위계가 맞다. 색·stroke는 공통 블록(§7)을 그대로 따른다. 새 아이콘 버튼이 카드 내부에 들어가면 이 예외(20px)를 따르고, 헤더·화면 상단 클러스터면 22px을 쓴다.
  - **박스를 줄일 때 헤더와 카드 ⋮의 위치 처리가 다른 건 의도다**: 헤더는 줄 높이가 버튼 높이를 따라가므로 박스가 44→40px로 줄면 줄 전체와 제목 이하가 4px 위로 올라오고 맨 오른쪽 글리프가 화면 가장자리 쪽으로 2px 붙는다 — 헤더는 줄 전체가 같이 움직여도 되는 요소라 보정하지 않는다(헤더→제목 간격 `mt-6 lg:mt-8`은 불변). 반면 카드 ⋮는 카드 모서리와 제목 줄에 정렬된 기준점이라 글리프가 움직이면 안 되므로, 박스를 44→36px로 줄이는 만큼 `ActivityCard`·`PlaceCard`의 ⋮ 래퍼 오프셋을 `top-1.5 right-1.5`(6px)에서 `top-2.5 right-2.5`(10px)로 올려 글리프 중심(카드 모서리 기준 29px)을 그대로 둔다. 다이얼로그 X(`.dialogCloseBtn`, 28px/16px)는 포커스에 글로우 링을 써 다른 아이콘 버튼(중성 면)과 다르다(보류).
- **`.headerNavBtn` (헤더 내비게이션 클러스터 전용, 신설 260714)**: 홈 화면 헤더(검색+메뉴), 그 외 화면 헤더(홈+메뉴) 2종 조합 전용. 박스는 당초 `.iconBtn`과 동일한 44px에 **글리프만 22px(`h-[22px] w-[22px]`)로 확대**했고(260714), 이후 여백 비율 기준으로 박스를 **40px**로 줄였다(261013, 위 "박스 크기 = 글리프 대비 여백 비율"). 버튼 간 `gap`도 4px→0px로 좁힌다. 도입 배경: 헤더 아이콘 간격이 헐렁해 보인다는 관찰을 진단한 결과, **탭타깃이 헐거운 게 아니라 44px 박스 안 20px 글리프의 여백 비율이 커 보이는 것**으로 판정 — 탭타깃을 줄이는 대신 글리프 비율을 키워 해소. 카드 ⋮ 메뉴·로그아웃(`.iconBtn`, 20px 글리프)은 헤더와 별개 컨텍스트라 이 변경의 영향을 받지 않는다. `.headerNavBtn:hover`는 모바일 sticky hover 방지를 위해 `@media (hover: hover)` 안에 두고, `:focus-visible`은 별도 규칙으로 미디어쿼리 밖에 유지한다(§5-A).
- **펼침/드롭다운 셰브런**: 접었다 펴는 UI(지도앱 선택 `MapLink`, `ui/select`, **리스트 필터 토글**)는 `ChevronDown`(`h-4 w-4`, 16px)을 **우측 끝에 고정**으로 둔다. **열림 시 180° 회전 등 회전 애니메이션은 넣지 않는다** — 펼침 상태는 색/`aria-expanded`로만 표현(앱 공용 관례, 신규 회전 언어 도입 금지).
- strokeWidth: 카테고리 `2`, CTA 그라데이션 배지 내부 아이콘 `1.75`, 홈 추천 배너 화살표(`ArrowRight`) `2.25`, **유틸리티 아이콘 버튼 4계열 `1.25`**(공통 블록, 위 "유틸리티 아이콘 버튼 기본 색·stroke"). 크기가 다른 아이콘의 굵기는 stroke 숫자가 아니라 환산 px(글리프 px × stroke / 24)로 비교한다 — 22px/2 ≈ 1.83px, 16px/2 ≈ 1.33px.
- 크기 관례: 리스트 카드 메타 `h-3 w-3`, 상세 화면 DetailRow 메타 `h-3.5 w-3.5`, 헤더 내비게이션(`.headerNavBtn`) `h-[22px] w-[22px]`, 카드 ⋮ 메뉴(`.iconBtn`, 의도된 예외) `h-5 w-5`.
- 참고: 장식용 하트/💜는 카피(서브카피·빈 상태 문구)에만 등장 — 기능 아이콘 자리에는 절대 넣지 않는다.

---

## 8. 카테고리 뱃지 · 메타 줄 규칙 (배경 없이 아이콘 + 텍스트)

왜: 카드가 색 pill로 시끄러워지지 않게, 분류는 **아이콘 색**으로만 구분하고 텍스트는 차분한 톤으로 둔다.

- **카테고리 뱃지** `CategoryBadge` → `styles.labelBadge`: **배경 pill 없음**. 인라인 `아이콘 + 텍스트`, gap `0.3rem`, font `0.8125rem`/weight 500, color `sub`. 아이콘만 보라(`catIcon`).
- **메타 줄**(소요시간/시간대/위치/식사시간): `flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs` + `styles.sub`, 각 항목 `inline-flex items-center gap-1` 아이콘(`h-3 w-3`)+텍스트.
- 식사시간 등 보조 pill이 꼭 필요할 때만 `styles.mealBadge`(`--s-card-border-strong` 배경, radius full).

**`.mealBadge` 의도된 예외** (`/places/[id]` `PlaceDetail.tsx` 전용):
- `font-size: var(--type-caption)` (12px 토큰 참조, `.captionText` 유틸 통째 적용 금지)
- `font-weight: 400` — `DetailRow`의 `.bodyText`에서 상속하며 별도 굵기를 덮어쓰지 않음
- `padding: var(--s-badge-padding-y-info, 0.25rem) var(--s-badge-padding-x-info, 0.625rem)` (4px 상하 / 10px 좌우, 260730 토큰화 — 값 변경 없음)
- `line-height: 1.4` 명시, `border-radius: 9999px` pill 유지, `height` 고정 없음
- `background: var(--s-card-border-strong)`, `color: var(--s-ink)`(260731 — `--s-sub`에서 승격. 같은 화면 `DetailRow` 값(지역·위치, `--s-ink`)보다 흐리게 보인다는 진단 결과 대비 위계를 맞춤), border 없음
- **카테고리 칩(`.chip`, height 36px / 컨트롤)과 달리 정보 표시 전용 뱃지**라 height 고정 패턴 미적용

**spacing 토큰 표준화 — 정보 뱃지 padding 부분 완료 (260730)**:
- 이 프로젝트는 여전히 `--s-space-*` 같은 범용 spacing 토큰 체계가 없다. Tailwind 유틸리티 클래스(`p-*`/`gap-*` 등)는 Tailwind 자체 스케일이 이미 일관된 값 체계라 이번 토큰화 대상이 아니다.
- 신호 기준이던 "정보 뱃지 크기 케이스 2~3개 누적"이 실측 결과 충족되어(`.mealBadge`/`.visitedTag`/`.filterCount`), `.mealBadge`·`.visitedTag`의 padding만 이름 있는 토큰(`--s-badge-padding-y-info`/`-x-info`, `--s-badge-padding-y-status`/`-x-status`, `.page` 블록 정의)으로 승격했다. 두 값은 PR #71에서 "복수 정보값 나열(mealBadge) vs 단일 상태 강조(visitedTag)"로 역할이 이미 갈려 있어 **합치지 않고 각자 고유 토큰 유지** — 병합 재검토 없음.
- `.filterCount`(카운터 성격, 정보 나열이 아님)는 이번 범위 제외. 값 자체는 변경하지 않아 라이트/다크 렌더 무변화.

복붙:
```tsx
<span className={styles.labelBadge}>
  <CategoryIcon name={category.name} className="h-3.5 w-3.5" />
  {category.name}
</span>
```

### 8-A. 카드 내부 수직 간격 + 정보 줄 규칙 (헤더 덩어리 / 정보 덩어리)

왜: 카드는 **두 덩어리**로 읽혀야 한다 — "헤더 덩어리(카테고리 + 제목)"와 "정보 덩어리(메타 + 정보 줄)". 간격을 균등하게 주면 모든 요소가 비슷하게 떠 위계가 사라진다. **원칙: "붙을 덴 확 붙이고, 덩어리 사이는 확 띄운다"(균등 간격 금지).** 상세 화면에서 카테고리+제목이 한 헤더로 묶이는 결과 카드도 동일하게 맞춘다.

| 구간 | 값(Tailwind) | 의미 |
|---|---|---|
| 카테고리 → 제목 | `mb-0.5` (2px) | 헤더 덩어리 **내부** — 밀착 |
| 제목 → 메타 | `mb-3` (12px) | 헤더 덩어리 ↔ 정보 덩어리 **경계** — 확실히 벌림 |
| 메타 → 정보 줄 | `mb-1` (4px, 메타 줄에 부여) | 정보 덩어리 **내부** — 밀착 |
| 정보 줄 → 별점/날짜(구분선 포함) | 기존 유지 (`mt-2.5 pt-2.5` + `styles.divider`) | `isVisited` 시에만, 구분선으로 분리된 별개 푸터 |

- 출처: `ActivityCard.tsx` / `PlaceCard.tsx`의 인라인 Tailwind 클래스(간격 전용 `--s-*` 토큰은 없음). 카드 Link 패딩은 `p-3.5`(14px) 유지.
- **⋮ 메뉴 자리 비우기 = 헤더 덩어리에만 (PR #149, 261019)**: 카드 Link는 `p-3.5`(사방 14px, 메뉴 유무와 무관)이고, ⋮(`absolute top-2.5 right-2.5`, 36px 박스 → 카드 오른쪽 끝에서 46px·위에서 46px까지 점유)와 실제로 겹치는 **카테고리 줄·제목 줄에만 `pr-8`**(`!hideMenu && 'pr-8'`)을 준다(14+32=46px → 박스와 정확히 맞닿고 겹침 없음). 메타 줄·정보 줄·별점/후기 푸터(구분선 포함)는 카드 오른쪽 패딩까지 전체 폭을 쓴다. **Link 전체에 `pr-11`을 주던 방식으로 되돌리지 말 것** — 메뉴와 무관한 아래 줄까지 오른쪽이 잘려 구분선이 끝까지 이어지지 않고 메모·후기 말줄임이 일찍 끊겼다(사용자 실기기 관찰). 카드 상단에 새 줄을 넣거나 카테고리 줄을 없애 제목이 46px 위로 올라가는 등 ⋮ 높이 안에 들어오는 요소가 바뀌면 그 요소에도 같은 `pr-8`을 준다.
- **ActivityCard / PlaceCard 두 카드는 항상 정확히 같은 값**으로 동기화한다(한쪽만 바꾸지 말 것).
- 이 간격 클래스에는 `dark:`·`sm:`·`lg:` 프리픽스를 붙이지 않는다 → 라이트/다크·모바일/데스크탑 동일.

#### 정보 줄(메타 아래 한 줄) 내용·구조 (확정)

왜: 예전엔 정보 줄이 `{memo && (...)}` 조건부 렌더라, 메모가 없으면 줄 자체가 사라져 **카드 전체 높이·별점/날짜 줄 위치가 항목마다 들쭉날쭉**했다. 정보 줄을 **항상 렌더되는 고정 높이 슬롯**으로 두어, 내용 유무와 무관하게 카드 높이를 통일한다(별도 앵커 불필요).

- **컨테이너(두 카드 공통, 정확히 동일 클래스)**:
  ```tsx
  <div className={cn('flex min-h-5 items-center gap-1 text-xs', styles.sub)}>
    {InfoIcon && <InfoIcon className="h-3 w-3 shrink-0" />}
    {infoText && <span className="line-clamp-1">{infoText}</span>}
  </div>
  ```
  - **항상 렌더**(조건부 렌더 금지). `min-h-5`(20px)로 내용이 없어도 20px 자리를 유지 → 뒤따르는 별점/날짜 푸터 위치가 고정된다.
  - 텍스트 `text-xs` + `styles.sub` — **배지(메타) 줄과 완전히 동일한 크기·색**. 카드 정보 밀도가 낮아 위계 구분(예전 `text-sm`+`styles.faint` "흐린 미리보기")이 이질감만 줘, 배지 줄과 톤을 통일한다. 1줄 말줄임은 `<span className="line-clamp-1">`.
  - 아이콘 `h-3 w-3 shrink-0`, **색 지정 없이 부모(`styles.sub`) 상속**(리스트 카드 메타 아이콘 규칙, §7).
- **ActivityCard — 우선순위 fallback**: 메모 있으면 메모, 없고 위치(`location`)가 있으면 위치, 둘 다 없으면 빈 슬롯. 종류는 아이콘으로 구분.
  ```tsx
  const infoText = activity.memo || activity.location
  const InfoIcon = activity.memo ? StickyNote : activity.location ? MapPin : null
  ```
- **PlaceCard — ActivityCard와 동일 fallback**: 메모 우선, 메모 없으면 위치, 둘 다 없으면 빈 슬롯(위시리스트는 아래 플레이스홀더). 아이콘은 메모=`StickyNote`, 위치=`MapPin`.
  ```tsx
  const infoText = place.memo || place.location
  const InfoIcon = place.memo ? StickyNote : place.location ? MapPin : null
  ```
- **아이콘 의미 매핑(`lucide-react`)**: 메모 = `StickyNote` / 활동 위치(`location`) = `MapPin`.
- **`area`(장소 지역)와 혼동 금지**: PlaceCard의 `area`는 정보 줄이 아니라 **배지(메타) 줄**에서 `Compass`로 별도 노출한다(위치 `MapPin`과 글리프 분리). 정보 줄 위시리스트 빈 상태·후기 미리보기는 아래 참조.
- **위시리스트 빈 정보 줄**: 메모·위치 모두 없으면 같은 슬롯에 `styles.emptyHint` 안내 "위치 또는 메모가 없습니다"(`line-clamp-1`, 높이 `min-h-5` 그대로). 다녀온 카드는 기존대로 빈 슬롯.
- **다녀온 카드 후기 미리보기**: 별점·날짜 줄 아래 `review_note`를 `<p className="mt-1.5 min-h-4 line-clamp-1">`(푸터 `text-xs`+`styles.sub` 상속)로 한 줄 표시. `min-h-4`(16px) 슬롯을 항상 유지해 후기 유무와 무관하게 카드 높이를 고정하고, 후기가 없으면 `styles.emptyHint`로 "후기가 없습니다"를 표시한다(`ActivityCard`·`PlaceCard` 공통). `.emptyHint`는 라이트 `--s-faint` 그대로, 다크는 faint를 카드 면과 72% 혼합(≈`#6f6682`, 카드 대비 3:1)해 sub와 구분한다. 푸터 구분선 `.divider`는 다크에서 `--s-card-border-strong`(`#3a2f4e`)을 쓴다(`--s-divider` `#2c2442`는 카드 대비 ≈1.1:1이라 안 보였음).
- **위시리스트 카드 방문 예정일 footer**: 정보 줄 아래에 다녀온 카드와 **같은 footer 문법**(`mt-2.5 pt-2.5 text-xs` + `.divider` + `styles.sub`)을 둔다. 한 줄 슬롯 `<p className="flex min-h-4 items-center gap-1 overflow-hidden whitespace-nowrap">`. 값이 있으면 `Calendar`(`h-3 w-3`) + `formatDotDateCompact`(`26.07.09`, 요일 없음·연도 2자리) + "방문 예정" — **날짜가 먼저, 레이블이 뒤**(상세 하단 "2026년 10월 25일에 등록"과 같은 관례), 없으면 `styles.emptyHint` "방문 예정일이 없습니다". `status === 'wishlist'`에서만 렌더하고 다녀온 footer와 **배타**. 새 토큰·색 없음. `ActivityCard`·`PlaceCard` 공통(공용 `PlannedFooterLabel`).
- **다크 안내 문구·푸터 구분선**: `styles.emptyHint` 는 라이트 `--s-faint`, 다크 `color-mix(in srgb, var(--s-faint) 72%, var(--s-card-bg))`(sub 와 구분). 푸터 `.divider` 는 라이트 `--s-divider`, 다크 `--s-card-border-strong`(`--s-divider` 는 다크 카드 대비 ≈1.1:1 이라 구분선이 사라진다).
  - **D-day(PR #177)**: 값이 있으면 "방문 예정" 뒤에 `ml-0.5 shrink-0`으로 `D-n`/`D-DAY`/`D+n`(`daysUntil` + `formatDday`, `lib/date.ts`). "오늘"은 정렬(`sortWishlistRows`)과 같은 `todayKstIso`(KST)이고, `useTodayKst`가 마운트 후에 채워 첫 렌더에는 그리지 않는다(서버·브라우저 날짜 차이로 hydration mismatch 방지). 폭이 모자라면 지금처럼 시간 조각만 말줄임하고 D-day는 줄이지 않는다. 클래스 `.ddayUpcoming`/`.ddayToday`/`.ddayPast`(`screens.module.css`).
  - **날짜 상태 색 규칙(확정)**: 다가옴·오늘 = `--s-accent`(오늘 `D-DAY`만 굵게 700, 나머지 500) / 지남·수정 필요 = `--destructive`(`hsl(var(--destructive))`, 삭제 글자와 같은 빨강 — **새 빨강 토큰을 만들지 않는다**). **색만으로 의미를 전달하지 않는다** — 항상 텍스트(`D-3`·`D-DAY`·`D+2`)를 함께 쓴다. 날짜의 "다가옴/지남"을 색으로 표시하는 새 자리도 이 규칙을 따른다.
  - **알려진 한계**: 12px 글씨에서 `--destructive` 대비는 라이트 카드 3.78:1 / 다크 카드 4.35:1로 AA(4.5:1)에 조금 못 미친다(accent는 5.7 / 6.23:1로 통과). 앱 전체 빨강(삭제 글자)과 같은 수준이라 수용했다(사용자 결정 261121). 개선이 필요하면 빨강을 쓰는 모든 글자 자리와 함께 재검토한다.
- **상세 "방문 예정" 블록 (`PlannedAtBlock`) — 방문 기록 블록과 같은 생명주기·계위**: 값이 있는 위시리스트에서만 렌더(등록 정보 블록 아래, 다녀온 곳이 되면 숨김·DB 값 보존 → 되돌리면 같은 값으로 재노출). **값이 없으면 블록 자체를 그리지 않는다.** 등록 정보 블록 인라인 편집에서 `planned_at`은 제외.
  - 생명주기(방문 기록과 대칭): 값 없음 = 하단 액션 줄 보조 버튼 **"언제 갈까요?"**만(방문 기록의 "다녀왔어요"에 해당) → `PlannedAtDialog` 저장 → 블록 등장 + 버튼 사라짐 → 블록 휴지통 → `PlannedAtClearDialog`(제목 "방문예정일을 지울까요?" / 설명 "입력한 방문예정일이 지워집니다." / 확인 버튼 **"지우기"** — 상세 휴지통·카드 ⋮ 메뉴 공용 단일 컴포넌트, `RevertConfirmDialog`의 문구 오버라이드 래퍼) 확인. "삭제"는 항목 영구 삭제 빨간 버튼 전용이라 쓰지 않고, "가보고 싶은 곳으로" 되돌리기 4곳(기본 문구 "되돌리기")은 별개 → 블록 사라짐 + 버튼 복귀(방문 기록의 "되돌리기"에 해당). 즉시 실행 금지.
  - 블록 우상단: **연필(왼쪽, `PlannedAtDialog` 재오픈·날짜 수정) – 휴지통(오른쪽, 모서리 앵커, `DetailBlock onClear`)** 순서. 모서리 absolute 앵커를 휴지통이 맡고 연필이 그 왼쪽(+28px)에 붙는다. 등록 정보 블록의 복사하기–연필 쌍(연필이 모서리 앵커)과는 별개 블록이라 순서가 반대다. 같은 `mapActionBtn` 28px·간격 규칙. 큰 "방문예정일 지우기" 버튼은 없다.
  - 하단 액션 줄 우측: `[언제 갈까요?(outline, h-9, Calendar 아이콘)] [다녀왔어요(단색 Primary)]` 가로 나란히 — 모바일 390px에서 삭제 버튼과 함께 한 줄에 들어간다(실측). **이 화면의 단색 채움 CTA는 "다녀왔어요" 하나** — "언제 갈까요?"는 항상 outline.
- **`PlannedAtDialog`** (상세 블록·카드 ⋮ 메뉴 공용): `VisitedDialog`와 같은 박스 호흡(`px-5 pt-6 pb-5`)·헤더 위계, 제목 "언제 갈까요?". 날짜 입력(`DatePickerField`, 플레이스홀더 "날짜 선택" — `/new` 폼 필드와 동일) + 풀폭 Primary 40px **"저장하기"**만. 닫기는 상단 X뿐(취소 버튼 없음). **지우기/비우기 기능 없음** — 값 전체 삭제는 블록 휴지통·카드 메뉴의 "방문예정일 지우기"가 전담하며, 값이 비면 저장 버튼 비활성.
- **방문 예정일 폼 필드 (`PlannedAtField`, `showPlannedAt`)**: 신규 등록과 예정일이 없는 위시리스트 상세 정보 수정(다이닝·액티비티)에 표시한다. 상세 정보와 일정은 함께 저장하고, 기존 예정일은 방문 예정 카드의 연필을 눌러 그 자리에서 수정한다. 저장된 날짜와 선택 시간을 채우고, 방문 기록과 같은 우측 정렬 취소·저장을 사용한다. 날짜 전체를 지우는 동작은 보기 모드의 휴지통과 확인 다이얼로그가 담당한다. **배치**: 폼 **맨 아래, 참고 URL 다음·저장 버튼 바로 위**에 둔다(필드 순서: …위치 → 메모 → 참고 URL → 방문 예정일). 등록정보와 성격이 다르다는 걸 위치로 전달하도록 `pt-5` + `styles.divider` 구분선으로 분리. 입력은 네이티브 date(`DatePickerField`, 플레이스홀더 "날짜 선택"). 지우기는 별도 버튼이 아니라 **박스 내부 우측 끝 X 아이콘**(`DatePickerField onClear`, `.dateClear`, 값 있을 때만, `aria-label="날짜 지우기"`) — 네이티브 input(박스 전체 덮개)보다 위 `z-index`에 두고 `stopPropagation`으로 박스 `onClick(showPicker)`이 함께 실행돼 달력이 열리지 않게 한다. 이 X는 두 폼에서 작성 중인 날짜와 시간을 비우며, 상세 일정 다이얼로그에는 없다.
- **`/list` "방문예정" 필터**: 위시리스트에서만 `FilterGroup label="방문 예정"` + 기존 `Chip` 하나(토글, 재클릭 해제). URL `planned_only=true`로 동기화(`buildListReturnTo`), API는 예정일 있는 행만 — 순서는 위시리스트 3그룹 정렬(아래 §10-L "정렬")에서 "예정 없음" 그룹만 빠진 것. 초기화 버튼·필터 개수에 포함.

#### 방문일/기간 표시 포맷 — 카드 레이어는 "요일 생략 · 연도 2자리"로 통일 (확정)

왜: 카드 방문일 푸터는 별점과 한 줄을 나눠 쓰는 좁은 폭이다. 요일+4자리 연도 풀 포맷은 폭을 많이 먹고, 특히 activity 기간 표시(`~`)가 줄바꿈된다. **카드 레이어(ActivityCard·PlaceCard)는 단일 날짜든 기간이든 모두 요일을 생략하고 연도를 2자리로 줄인 문법으로 통일**해, 한 리스트 안에서 날짜 문법이 섞여 보이지 않게 한다.

- **문법(카드 전용):** `YY.MM.DD` (요일 없음, 연도 2자리). 기간은 `YY.MM.DD ~ YY.MM.DD`. **연도는 생략하지 않는다**(수년 뒤 올해/작년 구분 필요 → 2자리로 유지하되 표기).
- **단일 출처(`lib/date.ts`):** 단일 = `formatDotDateCompact(iso)`, 기간(activity 전용) = `formatDotDateRangeCompact(start, end)`(단일/동일일이면 내부적으로 `formatDotDateCompact`로 축약). 두 카드 모두 이 함수만 쓴다(하드코딩·`formatDotDate` 직접 호출 금지).
- **ActivityCard:** `visited_end_at` 있으면 `formatDotDateRangeCompact`, 없으면 `formatDotDateCompact`. **PlaceCard:** 기간 기능 없음 → 항상 `formatDotDateCompact`(포맷 통일만, 로직 변경 없음).
- **상세 화면은 이 규칙에서 제외:** `ActivityDetail`·`PlaceDetail`·`VisitRecordBlock`은 **요일 포함 풀 포맷**(`formatDotDate`/`formatDotDateRange`, `YYYY.MM.DD (요일)`) 그대로 유지한다(§4-B ④). 카드=축약, 상세=풀 — 의도된 레이어 차이.
- **기간 한 줄 표시 — 별점 sm 폭 축소로 확보(실측):** 날짜 자리 = `행 폭 − 별점 − gap 8px`. 데스크탑 3열(≥1024px, 카드 266.66px)에서 당시 행 폭 206.66px(Link `pr-11` 기준)이라 별점 sm을 **16px→14px(폭 88→78px, §10-H)** 로 줄여 날짜 자리를 **120.66px** 확보 → range 최장 케이스(`YY.MM.DD ~ YY.MM.DD`, 자연폭 **112.20px**)가 **1줄**(여유 ≈8.5px). 축소 전엔 자리 110.66px로 **1.55px 부족 → 2줄** 감김이었다. PR #149로 푸터가 오른쪽 패딩(14px)까지 쓰게 되어 행 폭 236.66px·날짜 자리 150.66px로 여유가 더 커졌다(별점 14px는 그대로 유지). 모바일 1·2열은 원래 여유. **`whitespace-nowrap` 강제 금지** — nowrap이면 좁은 폭에서 별점+날짜가 카드 패딩을 넘어 잘림. 별점 축약으로 해소했으므로 nowrap은 불필요하며, 회귀시키지 말 것.

### 8-B. 시간대(time_of_day) 표시 규칙

왜: 시간대(`day`/`night`/`any`)는 항상 값이 있는(널 불가, DB `not null default 'any'`) 사용자 선택값이다. 셋 다 표시해 정보 손실을 막되, 라벨·아이콘 출처를 한 곳으로 모아 카드·상세가 갈라지지 않게 한다.

- **세 값 모두 표시**: `day`·`night`·`any` 전부 카드(`/list`)·상세(`/activities/[id]`)에 렌더한다. **`any`를 숨기지 않는다**(`=== 'any'`로 거르는 옛 분기 금지).
- **라벨 단일 출처**: `TIME_OF_DAY_LABELS`(`src/lib/labels.ts`) — `day:'주간'` / `night:'야간'` / `any:'아무때나'`. 카드·상세·추가/수정 세그먼트·추천 위저드 모두 이 라벨을 쓴다(하드코딩 금지). `any`는 "상관없음"이 아니라 **"아무때나"**(시간대 축의 값으로 자족적으로 읽히게).
- **아이콘 매핑 단일 출처**: `TIME_OF_DAY_ICONS`(`src/lib/labels.ts`) `Record<TimeOfDay, LucideIcon | null>` — `day: Sun` / `night: Moon` / **`any: null`(아이콘 없음)**. 카드·상세는 이 매핑을 공유한다. **파일별 인라인 삼항식(`day ? Sun : Moon`) 금지.**
- **렌더 패턴**: 아이콘이 있으면 "아이콘 + 라벨", `null`(=`any`)이면 "라벨만". `{TimeOfDayIcon && <TimeOfDayIcon … />}` 가드로 처리 → `any`는 라벨만, 단일 자식이라 `gap` 선행 여백 없이 주간/야간과 정렬이 자연스럽다.
- **아이콘 톤·크기**(§7 메타 규칙 준수, 임의 변경 금지): 카드 = 색 지정 없이 부모(`styles.sub`) 상속 + `h-3 w-3 shrink-0` / 상세 DetailRow = `styles.faint` + `h-3.5 w-3.5 shrink-0`.
- **저장값 불변**: 표시 문구·아이콘만의 규칙이다. 저장값 `'any'`·스키마(`z.enum(['day','night','any'])`)·DB enum·필터 로직은 건드리지 않는다.

---

## 9. 화면 하단 여백 제거 방법 (html / body / main / FAB)

왜: iOS 주소창 토글·오버스크롤·콘텐츠 길이에 따라 흰/검은 여백이나 FAB 출렁임이 생기지 않게 한다.

- **html/body** (`globals.css`): `min-height: 100svh` + 배경색을 html/body 레벨에 직접 지정(라이트 `#fff`/다크 `#0a0712`) + `overscroll-behavior: none`. → SSR 시점부터 여백 없음.
- **`.page`** (`screens.module.css`, 일반 화면): `min-height: 100svh`, `display:flex; flex-direction:column`, 세이프영역 `padding`(상단 `env(safe-area-inset-top)+0.5rem` 등). (단위 근거는 §9-A)
- **`.page::before`**: `position: fixed; inset: 0; z-index: -1` 배경 레이어 → 콘텐츠 길이가 변해도 배경이 움직이지 않음.
- **`/list`**: `.pageStatic` 추가 → `min-height: auto` + `padding-bottom: 0` (dvh/env 의존 제거, 스크롤 출렁임 방지). 콘텐츠 끝은 `styles.listBottom`(`padding-bottom: 5rem`)으로 마지막 카드와 FAB 사이 간격 확보.
- **FAB** `styles.fab`: `position: fixed; right: 1.25rem; bottom: 1.5rem`(**고정 rem — `env()` 쓰지 않음**: 주소창 토글 시 세로 출렁임 방지), `3.5rem` 원형, 그라데이션. `listBottom`의 5rem = FAB footprint(bottom 1.5 + height 3.5).

복붙(래퍼):
```tsx
// 홈
<main className={styles.page}><HomeDashboard /></main>
// /list (콘텐츠 주도)
<main className={cn(styles.page, styles.pageStatic)}><ListView /></main>
```

### 9-A. 페이지 높이 정책 (svh / dvh 분리 — 중요)

왜: 뷰포트 높이 단위는 두 종류가 공존한다. `svh`(주소창 보이는 **최소·정적** 높이)와 `dvh`(현재 가시영역을 추종하는 **동적** 높이). 화면 성격에 따라 **의도적으로 다른 단위**를 쓴다. 섞어 쓰거나 한쪽으로 통일하면 회귀가 난다(아래 교훈).

- **일반 화면(홈 `/`·리스트 `/list`·상세 `/activities/[id]`·추가 `/activities/new` 등) + 전역 `html/body`**: **`min-height: 100svh`로 통일**.
  - 근거: `svh`는 정적이라 **주소창 토글에도 문서 높이가 안 변해 스크롤 출렁임이 없다**. 콘텐츠가 짧으면 주소창 숨김 상태에서 하단에 약간의 흰 여백이 남을 수 있으나(svh 특성), 일반 화면은 `.page::before`(fixed 배경)가 덮어 대부분 가려지고, **출렁임 제거 이득이 더 커서 이 방식을 채택**한다.
  - 위치: `screens.module.css` `.page`(`min-height:100svh`), `globals.css` html/body(`100svh`), 추천 페이지 `min-h-svh`.
  - **웹 영역 밖은 못 칠한다(261020 실기기)**: 주소창이 떠 있는 사파리의 상태바 뒤·하단 바 뒤는 웹 영역(예: 714pt/화면 874pt) 밖이라 `body` 배경색으로 칠해진다 — 위·아래를 따로 칠할 수 없고 `html`·`.page::before`·`body`·`box-shadow` 로도 해결되지 않았다(전부 걷어냄, CHANGELOG 2026-10-20·PR #150). 하단 흰 띠는 내용이 한 화면에 들어오는 화면의 기존 현상으로 감수한다. 인증 화면(`dvh`)도 마찬가지로 웹 영역 밖은 흰색이다.
- **인증 화면(`/lock`·`/forgot`·`/reset`·`/setup`·`/setup/verify`)**: `AuthLayout` → `auth.module.css`의 **`.page`는 `100dvh`(동적)** 사용. **전역 `.page`(`screens.module.css`)와 이름만 같은 별개 클래스라 독립적.**
  - 근거: 인증 `.page`는 배경 그라데이션을 **요소 자체에** 얹으므로, `dvh`로 가시영역을 추종해야 ① 콘텐츠가 한 화면에 들어오고(주소창 접히면 lvh까지 확장) ② 배경이 항상 뷰포트를 채워 **흰 여백이 없다**.
  - 콘텐츠 정렬은 `.group`의 **`margin-block: auto`**: 여유가 있으면 세로 중앙, 넘치면 마진이 0이 되어 **상단부터 + 자연 스크롤** → 어떤 기기·글꼴에서도 **잘리지 않는다**(footer도 `.bodyGroup` 안 in-flow로 일원화, 하단 고정 모드 없음).

**교훈 (반드시 지킬 것):**
1. **전역 높이 단위를 바꿀 때 인증 `.page`까지 휩쓸지 말 것.** 인증은 `dvh`, 일반은 `svh`로 **분리 유지**. 과거 전역을 `svh`로 통일하며 인증 `.page`까지 `svh`로 바꿨다가 **패스코드 콘텐츠가 잘리는 회귀**가 발생했다(주소창 접힘 여유가 사라져 floor가 콘텐츠보다 작아짐).
2. **높이 맞춤은 "요소 깎기"가 아니라 "정렬(`margin:auto`) + 자연 스크롤"로 해결.** 고정 크기 합(키패드·헤더·간격)을 가변 뷰포트(svh)에 수동으로 맞추면 기기·폰트 편차에 취약하다. 잘림은 `justify-content:center`가 오버플로를 상단으로 밀어 닿지 못하게 만들기 때문 → `margin-block:auto`로 대체하면 넘침 시 상단정렬+스크롤로 graceful degrade.



---

## 10. 상세 화면 (`/activities/[id]`, `/places/[id]`)

### 10-A. 카드 블록 구조

상세 화면은 **두 개의 카드 블록**으로 구성된다. 공용 셸: `DetailBlock` (`src/components/track/DetailBlock.tsx`).

| 블록 | 섹션 라벨 | 근거 |
|---|---|---|
| 등록 정보 | 숨김(`blockTitle` 있으면 렌더 안 함) | 제목·카테고리·상태 태그가 자체 식별. 우상단에 복사하기(`onCopy`)+연필 버튼 (§10-B) |
| 방문 기록 | `<h2>` 유지 ("방문 기록"), 톤은 필드 라벨과 동일 | 스크린리더 섹션 탐색 보장 |

블록 제목은 `DetailBlock`의 `<h2>`이며 15px / 600 / `--s-ink`로 표시한다. 아래 필드 라벨은 14px / 500 / `--s-sub`를 사용한다.

카드 클래스: `styles.card` + `styles.detailCard`
- `styles.card`: `border-radius: 1rem`, 보더, 그림자 (공용)
- `styles.detailCard`: `border-radius: 1.5rem` (24px) — `.card` 위에 덮어씀, 상세 블록·신규 등록 폼 공용
- 패딩: `px-5 pt-5 pb-4` / lg `px-6 pt-6 pb-5`

신규 등록 폼(`/activities/new`·`/places/new`)은 페이지 제목·설명·상단 복귀 링크를 카드 밖에 두고, `ActivityForm`/`PlaceForm`만 위 카드 클래스·패딩으로 감싼다. 유효한 `returnTo`가 있으면 복귀 링크는 그 경로와 `getReturnLabel`이 정한 라벨(§13: "목록으로"/"추천 결과로"/"상세로"/"홈으로")을 사용하고, 없으면 "홈으로"와 `/`를 사용한다. `FormLayout` 자체는 카드화하지 않으며 내부 `space-y-5`와 버튼 위계를 그대로 유지한다(§4-A).

편집 모드 진입 시: `blockTitle` 있는 블록(등록 정보)은 헤더 전체 숨김 → 폼이 카드 최상단에서 즉시 시작.

페이지 높이: 상세 페이지(`/activities/[id]`·`/places/[id]`)의 `<main>`은 `cn(styles.page, styles.pageStatic)`를 쓴다(`/list`와 동일). `styles.page`의 `min-height:100svh`는 유지하고, `pageStatic`은 하단 safe-area padding만 제거한다. 콘텐츠가 짧아도 페이지와 `.page::before`(fixed)가 뷰포트를 채우므로 별도 spacer는 두지 않는다.

복붙(등록 정보 블록):
```tsx
<DetailBlock
  title="등록 정보"
  blockTitle={item.title}
  blockCategory={item.category ? <CategoryBadge category={item.category} /> : undefined}
  headerExtra={
    <span className={cn(styles.visitedTag,
      item.status === 'visited' ? styles.visitedTagVisited : styles.visitedTagWishlist)}>
      {STATUS_LABELS[item.status]}
    </span>
  }
  editing={editingInfo}
  onCopy={handleDuplicate}
  onEdit={startEditInfo} onCancel={exitEditInfo} onSave={onSaveInfo} saving={isSubmitting}
>
  {/* 필드 그리드 */}
</DetailBlock>
```

---

### 10-B. 연필(고스트) 편집 버튼

카드 우상단 절대 위치. 카드 `<section>`에 `relative` 필수. 편집 중에는 렌더 안 함.

```tsx
<button
  type="button"
  className={cn(styles.mapActionBtn, 'absolute top-[1.0625rem] right-[1.0625rem] lg:top-[1.3125rem] lg:right-[1.3125rem]')}
  onClick={onEdit}
  aria-label={`${title} 수정`}
>
  <Pencil className="h-4 w-4" />
</button>
```

`styles.mapActionBtn`(28px, 글리프 16px) 상태별 색 — 복사하기 버튼과 인접 쌍이라 28px 컴팩트 버튼을 쓴다. **위치는 카드 패딩 − 3px에 연동**: `top/right = 1.0625rem`(lg `1.3125rem`) = 17/21px. 글리프(박스 안 6px) 기준 카드 모서리와의 간격이 **위·오른쪽 모두 23px(lg 27px)로 같아** 모서리 비율이 정사각으로 보이고, 뱃지 줄(약 22px, 세로 중심 = 패딩+11px)의 세로 중심에도 놓인다. 같은 카드 안 `MapLink` 지도·▾ 쌍은 `-mr-[3px]`로 글리프 오른쪽 끝을 같은 열에 맞춘다(§10-I). 고정 px 금지 — lg에서 패딩이 늘면 어긋난다. 등록 정보·방문 기록 두 블록 모두 `DetailBlock` 공용 처리.:

| 상태 | 배경 | 색상 |
|---|---|---|
| 기본 | 투명 | 공통 아이콘 버튼 색(§7): 라이트 `--s-ink` 50% + `--s-sub` 50% ≈ `rgb(66,65,90)` / 다크 `--s-ink` 30% + `--s-sub` 70% ≈ `rgb(191,185,204)`, stroke 1.25 — 종전 `--s-faint`에서 상향 |
| hover 라이트 | `--s-card-border-strong` (`#eceaf3`) | `--s-ink` (`#1a1033`) |
| hover 다크 | `--s-accent-soft-bg` (`#573f7f`) | `--s-accent` (`#c084fc`) |

헤더 콘텐츠 영역에 `pr-10` 추가해 버튼과 텍스트 겹침 방지.

**복사하기 버튼 (등록 정보 블록 전용, `onCopy`)**: 상단 ⋮ 메뉴는 항목이 복사하기 하나뿐이라 "선택지가 여러 개"라는 메뉴 신호가 거짓이어서 제거했고, 연필 **바로 왼쪽**에 단독 버튼으로 둔다. 연필과 같은 `styles.mapActionBtn`(28px·글리프 `h-4 w-4`, §10-I 인접 액션 쌍 예외 재사용) + `absolute top-[1.0625rem] right-[2.9375rem] lg:top-[1.3125rem] lg:right-[3.1875rem]`(연필 right + 28px 박스 + gap 2px = 47px/51px; 글리프 프레임 간격 14px, 잉크 간 15.5px) — 텍스트 행 flex 흐름에 끼우지 않고 absolute로 빼서 고정크기 버튼이 한 줄 행 높이를 늘리지 않게 한다(연필과 같은 top → 세로 중심선 일치). 아이콘은 카드 ⋮ 메뉴 복사하기와 같은 lucide `Copy`. 편집 모드에선 연필과 함께 숨김. `onCopy`가 있으면 헤더 영역 `pr-10` 대신 `pr-16`으로 버튼 2개 몫을 비운다. 동작은 `stashActivityDuplicate`/`stashPlaceDuplicate` + `returnTo` 전달(§13) 그대로. `DuplicateMenu` 컴포넌트는 삭제됨. 고정 홈 아이콘(모든 화면 우상단, `.headerNavBtn` 40px/22px)이 이어서 들어올 자리라 상세 우상단 ⋮ 메뉴는 부활시키지 않는다(PROJECT_CONTEXT §19 그룹 7).

---

### 10-C. 필드 레이아웃 (DetailRow)

```tsx
// 부모 그리드
<div className="grid grid-cols-1 sm:grid-cols-2">
  <DetailRow label="소요시간">…</DetailRow>          {/* 짧은 값: 1열 */}
  <DetailRow label="시간대">…</DetailRow>
  <DetailRow label="메모" wide>…</DetailRow>          {/* 긴 값: wide → sm:col-span-2 */}
  <DetailRow label="참고 링크" wide>…</DetailRow>
</div>
```

`styles.sheetRow`: `padding-top: 0.875rem` — 구분선(border-top) 없이 여백만으로 행 구분.  
라벨: `.fieldLabel` — 14px / **500** / `--s-sub` / 기본 (값보다 약하되 빈값보다 또렷한 필드명, §2-C)  
값: `.bodyText` — 14px / 400 / `--s-ink`  
빈값: `.faint` — `--s-faint` (라벨보다 약함)

등록 메타(추가자·등록일) 캡션: `styles.sheetRow` 제외, `mt-3.5` + `sm:col-span-2`, `text-xs` + `styles.faint`.

---

### 10-D. 메타 값 아이콘 (상세 화면 DetailRow)

모두 `lucide-react`. 카테고리 아이콘(`styles.accent`) 보다 한 단계 약한 `styles.faint` 색.

| 필드 | 아이콘 | 색 | 크기 | 비고 |
|---|---|---|---|---|
| 소요시간 | `Clock` | `styles.faint` | `h-3.5 w-3.5 shrink-0` | |
| 시간대 주간 | `Sun` | `styles.faint` | `h-3.5 w-3.5 shrink-0` | |
| 시간대 야간 | `Moon` | `styles.faint` | `h-3.5 w-3.5 shrink-0` | |
| 위치 | `MapPin` | `styles.faint` | `h-3.5 w-3.5 shrink-0` | 텍스트 앞 leading 아이콘. 값·지도 열기는 `MapLink`(§10-I) |
| 식사시간 | `Utensils` | `styles.faint` | `h-3.5 w-3.5 shrink-0` | 뱃지 그룹 앞. 부모 span `items-center`로 뱃지(pill ~25px) 세로 중심에 정렬(`mt-*` 보정 쓰지 않음) |

복붙:
```tsx
<span className="inline-flex items-center gap-1.5">
  <Clock className={cn('h-3.5 w-3.5 shrink-0', styles.faint)} />
  {DURATION_LABELS[item.duration_bucket]}
</span>
```

---

### 10-E. 상태 라벨·태그

**문구 단일 출처**: `src/lib/labels.ts`의 `STATUS_LABELS`. 문구 직접 기재 금지.

```ts
export const STATUS_LABELS: Record<Status, string> = {
  wishlist: '가보고 싶은 곳',
  visited:  '다녀온 곳',
  archived: '보관됨',
}
```

상태 토글 라벨(`ListView`), 상세 태그(`headerExtra`), 홈 통계 헤더(`HomeDashboard`) 모두 이 상수 참조.

**태그 클래스 조합** (크기·패딩·radius 동일, 색만 다름):
```tsx
<span className={cn(
  styles.visitedTag,        // 공용 레이아웃: radius 9999px / padding 0.125rem 0.5rem / 0.75rem/500
  item.status === 'visited'
    ? styles.visitedTagVisited    // 다녀온 곳
    : styles.visitedTagWishlist,  // 가보고 싶은 곳
)}>
  {STATUS_LABELS[item.status]}
</span>
```

| 클래스 | 배경 | 텍스트 | 다크 배경 | 다크 텍스트 |
|---|---|---|---|---|
| `visitedTagVisited` | `--s-card-border-strong` (`#eceaf3`) | `--s-sub` (`#6b7280`) | `#3a2f4e` (cascade) | `#a8a0b8` (cascade) |
| `visitedTagWishlist` | `rgba(124,58,237,0.08)` (`--s-accent` 8%) | `--s-accent` (`#7c3aed`) | `--s-accent-soft-bg` (`#573f7f`) | `#c084fc` (cascade) |

#### 역할별 배지 변형 (`.mealBadge` vs `.visitedTagVisited`)

두 요소는 배경(`--s-card-border-strong`)과 pill 형태를 공유하지만, **복수 정보값과 단일 상태 강조라는 역할 차이에 따라 텍스트 색·padding·font-weight를 의도적으로 분리**한다. 크기를 서로 맞추지 않는다.

| 요소 | 역할·노출 위치 | font-size / weight | padding | 텍스트 색 | 공통 시각 속성 |
|---|---|---|---|---|---|
| `.mealBadge` | 정보값 badge — 장소 상세 등록정보의 "식사 시간" 행에서 복수 노출 가능 | 12px / 400 (`DetailRow` `.bodyText` 상속) | 4px 10px | `--s-ink`(260731 승격 — 같은 화면 `DetailRow` 값(지역·위치)과 대비 위계 맞춤) | `--s-card-border-strong` 배경, pill, border 없음 |
| `.visitedTag` + `.visitedTagVisited` | 상태 tag — 활동·장소 상세 카드 헤더에서 단독 노출 | 12px / 500 | 2px 8px | `--s-sub` | `--s-card-border-strong` 배경, pill, border 없음 |

배경 토큰은 두 요소가 같은 중립 배지 계열임을 나타내고, 서로 다른 density·weight·텍스트 색은 각 정보 역할을 나타내는 의도된 변형이다. `.mealBadge`의 상세값은 §8, 상태별 `.visitedTag*` 색 조합은 위 표를 따른다. padding은 각각 `--s-badge-padding-*-info`/`--s-badge-padding-*-status` 토큰(260730, `.page` 블록 정의)으로 이름이 붙었을 뿐 값은 그대로다 — 두 토큰을 병합하지 않는다.

---

### 10-F. 하단 액션 버튼 위계

```tsx
<div className="mt-6 flex items-center justify-between gap-3">
  {/* 좌: 삭제 — 약한 중립 면 */}
  <Button variant="ghost" className={cn(styles.detailDeleteBtn, 'gap-1.5')}
    onClick={() => setDeleteOpen(true)}>
    <Trash2 className="h-4 w-4" />삭제
  </Button>

  {/* 우: Primary — 단색 보라 채움 */}
  <Button className={cn(styles.detailPrimaryBtn, 'gap-1.5 text-white hover:brightness-105')}
    onClick={…}>
    <CheckCircle2 className="h-4 w-4" />다녀왔어요   {/* 역방향: 가보고 싶은 곳으로 */}
  </Button>
</div>
```

**Primary 버튼** (`styles.detailPrimaryBtn`):
- 배경: `var(--s-active-line, #7c3aed)` — 라이트·다크 동일 (`--s-active-line` 다크 블록에서 재정의 없음)
- ⚠️ `--s-accent` 사용 금지: 다크에서 `#c084fc` (L=65%)로 오버라이드 → 카드면 위 부상 현상
- ⚠️ `inline style={{ background: ... }}` 사용 금지: CSS 클래스를 항상 이겨 다크 보정 불가
- 텍스트: `text-white` (대비 ~5.4:1, WCAG AA ✓)
- 그라데이션(`--s-active-fill`, `--s-grad`) 사용 금지 — FAB·로고 등 소형 액센트 전용
- 라벨: 미방문 `"다녀왔어요"` / 방문완료 `"가보고 싶은 곳으로"`

**삭제 버튼** (`styles.detailDeleteBtn`):
- 기본: `--s-card-border-strong` 배경 + `--s-faint` 텍스트 (중립 면, 빨강 배경 금지)
- hover: 배경 라이트 `hsl(var(--destructive) / 0.15)` / **다크 `/0.20`** + destructive 텍스트
- active: 배경 라이트 `hsl(var(--destructive) / 0.2)` / **다크 `/0.26`**
- 다크값이 더 진한 이유: 이 버튼은 페이지 배경(`#0a0712~#120c1e`)이라 드롭다운/다이얼로그(`#241a36`)보다 어두워, 공통 토큰(`--s-destructive-soft-bg`) 대신 이 표면 전용값을 `@media`로 직접 적용한다(§5-B 표면별 분리). 라이트는 불변.
- 위치: 좌측 끝(오삭제 방지). Primary와 최대한 분리.

**처리 중 상태 표현**(되돌리기 아이콘 숨김·삭제 확인 스피너 병기·`navigating` 잠금 등)은 여기서 다루지 않는다 → **§12-A(액션 피드백 위계) 참조.**

---

### 10-G. 인라인 편집 라디오 옵션

```tsx
<label className={cn(styles.editRadioOption, isActive && styles.editRadioOptionActive)}>
```

- `editRadioOption`: `--s-card-bg` 배경, `--s-card-border-strong` 보더, `--s-sub` 색
- `editRadioOptionActive`: `--s-active-line` 보더, `--s-active-text` 색, `font-weight: 500`

---

### 10-H. 날짜 표시·별점·토스트

**날짜**: 저장은 ISO(`YYYY-MM-DD`). 방문 날짜 표시는 `formatDotDate()`(`lib/date.ts`, 타임존 안전) → `"2026.05.28 (목)"`(YYYY.MM.DD (요일)). 방문 기록 편집의 날짜 입력은 네이티브 `<input type="date">`(박스/아이콘은 우리 토큰, 달력 팝업만 OS) 사용 — §4-A. "등록일" 캡션은 `formatKoreanDate()`(`"2026년 4월 6일"`).

**방문일 아이콘**: `Calendar` (`lucide-react`) + `styles.accent` 색 — 완료 이벤트 강조.

**별점 사이즈 위계**: 표시(읽기)는 **`size="sm"`(14px, `h-3.5` + `gap-0.5`, 폭 78px)** — 카드·상세 뷰의 `<RatingStars value={...} size="sm" />`. 편집(인터랙티브, `onChange` 있음)은 **`size="lg"`(32px)** + 넓은 간격(`gap-2`) — `VisitRecordBlock` 편집·`VisitedDialog`. 근거: 손가락 터치 타깃 확보(별 32px + 간격으로 인접 별 오터치 방지, HIG 44pt에 근사). **sm이 16px→14px인 이유**: 리스트 카드 3열에서 별점+방문기간 range가 한 줄에 들어가도록 별점 폭을 줄여 날짜 자리를 확보(§8-A). md(28px, 기본 표시)는 불변. 색은 채움 `--s-accent` / 빈 별 `--s-faint` 동일.

**토스트 문구**:
```
되돌리기 성공:     "가보고 싶은 곳으로 옮겼어요"
삭제 성공:         "삭제했어요"
저장 성공:         "수정되었습니다!"
일반 신규 등록:    성공 토스트 없음 (상세 화면 전환이 성공 신호)
활동 연속 등록:    "활동이 등록됐어요! 계속 등록해보세요 🎉"
장소 연속 등록:    "장소가 등록됐어요! 계속 등록해보세요 🎉"
되돌리기 확인 다이얼로그(4곳 공유, `RevertConfirmDialog.tsx`) 제목: "가보고 싶은 곳으로 되돌릴까요?"
되돌리기 확인 다이얼로그 설명:      "방문기록(방문일, 별점, 후기)이 모두 삭제됩니다."
```

---

### 10-I. 위치 행 (`MapLink`) — 지도 열기

왜: `location`(위치, 지도 검색용 실제 위치)은 값을 보여주기만 하는 게 아니라 지도 앱으로 여는 액션을 갖는다. 한 행 안에서 "값(텍스트)"과 "액션(버튼)"의 역할을 좌우로 분리해 읽기 쉽게 한다. 구현: `src/components/track/MapLink.tsx` (활동·장소 상세의 "위치" `DetailRow` 안에서 사용). `location` 값이 없으면 위치 행 자체를 렌더하지 않는다.

**레이아웃 (좌우 분리):**
- 루트 `flex w-full items-start` — `items-start`로 왼쪽 텍스트를 상단 정렬해 **라벨↔내용 여백을 다른 DetailRow(소요시간·지역 등)와 동일하게 맞춘다**(28px 버튼이 행을 키우고 center 정렬로 텍스트가 밀리던 문제 방지).
- **왼쪽(값)**: `inline-flex min-w-0 flex-1 items-center gap-1.5` — `MapPin`(faint) + 위치 텍스트. **순수 텍스트(비링크, 클릭 동작 없음)**, `min-w-0 truncate`로 긴 값 잘림.
- **오른쪽(액션)**: `flex shrink-0 items-center gap-0.5` + **`-mt-1`** — 지도 열기 아이콘(`Map`) + `▾`(`ChevronDown`) 앱 선택. 두 버튼 모두 `.mapActionBtn`(28px, §7). **28/16 인접 쌍은 박스 gap 2px로 통일**(261013: gap 0일 땐 연필·복사하기 글리프 간격 13.5px가 헤더 40/22 쌍(23.0px) 옆에서 너무 빡빡해 보인다는 시각 피드백으로 2px 복원 — 연필·복사하기는 처음부터 gap 0이었으나 같은 규칙으로 맞춤). 두 박스는 비겹침으로 인접해 한 세트로 읽힌다. 글리프 잉크 간 실제 거리는 연필·복사하기 15.5px / 지도·▾ 19.0px — 3.5px 차이는 ▾ 그림이 작아(9×5px) 생기는 아이콘 모양 차이라 의도된 것이며 조정하지 않는다(261013 실측: 네 아이콘 모두 박스 28×28·글리프 프레임 16×16·잉크 정중앙). **`-mt-1`은 28px 버튼의 시각 중심을 ~21px 텍스트 줄 중심에 맞추는 보정**(상단 정렬로 버튼이 텍스트보다 처지는 것 방지). **`-mr-[3px]`는 카드 모서리 연필(`DetailBlock`, §10-B)과 글리프 오른쪽 끝을 한 열로 맞추는 보정**(글리프 간격 카드 패딩+3px).
- 접근성: 지도 열기 `aria-label="지도에서 열기"`, `▾` `aria-label="지도 앱 선택"`, 시트 항목별 `${label}에서 열기`.

**지도 앱 config (`src/lib/map.ts`):**
- `MAP_APPS` 배열로 관리(네이버지도·카카오맵·구글지도·티맵). **새 앱은 배열에 항목만 추가**하면 폼·시트·열기가 자동 반영된다.
- 열기 방식은 링크 성격으로 분기(`anchorProps`): **웹 URL(http/https)은 새 탭**(`target="_blank"` + `rel="noopener noreferrer"` — 참고 링크와 동일 패턴), **앱 스킴(`tmap://` 등, `requiresApp: true`)은 같은 탭**(OS가 가로채 앱 실행 → 빈 탭 방지). 단, iOS Safari의 `requiresApp` 앱은 `buildIosSafari`에 등록된 공식 HTTPS 브리지로 같은 탭 이동한다.
- **환경 분기**(`useIsMobile`): `requiresApp` 앱(티맵)은 **데스크탑 시트에서 숨김**(웹에서 안 열림). 기억된 기본 앱이 현재 환경에서 숨겨졌으면 첫 노출 앱으로 대체.
- **`requiresApp` 앱 미설치 UX — 브라우저별 한계(감지는 best-effort, `MapLink`)**: 커스텀 스킴(`tmap://`)은 미설치 여부를 표준적으로 감지할 방법이 없어 브라우저마다 동작이 갈린다.
  - 안내 문구는 requiresApp 앱 공통(`installPrompt`, `MapLink`): **"{앱명} 앱을 설치해 주세요."** — 티맵 하드코딩이 아니라 향후 추가되는 앱 스킴 전용 지도앱도 같은 패턴을 탄다.
  - **Chrome iOS·Android**: 스킴 이동 후 `pagehide`/`blur`가 2초 내 미발생하면(미설치 추정) 위 문구를 **timeout 토스트**로 안내(`openAppScheme`).
  - **iOS Safari**(`useIsIosSafari`): 미설치 커스텀 스킴의 네이티브 오류와 설치 오탐을 피하기 위해 **`buildIosSafari`의 공식 HTTPS 브리지로 즉시 이동**한다. TMAP 브리지가 iOS 전용 검색 스킴(`tmap://?search=...`)으로 앱 실행을 시도하고, 앱이 없으면 공식 다운로드 안내를 제공한다. 사전 설치 토스트와 추가 [열기] 클릭은 사용하지 않는다.
  - **완벽 감지가 아니라 UX 완화가 목표**다. 웹 지도(네이버·카카오·구글, `anchor` 새 탭)는 이 경로와 무관 — 회귀 없음. Galaxy(Android Chrome/삼성인터넷)는 timeout 토스트 경로이나 실기기 미검증.
- **마지막 선택 기억**(`useMapAppPreference`): 선택한 앱 id를 localStorage에 저장(기본 `naver`), SSR·차단 환경 안전(try/catch, 첫 렌더는 기본값 → 마운트 후 갱신).

**시트**: 기존 `DropdownMenu`(base-ui, body portal) 재사용 — `globals.css`에서 `--s-card-bg`/`--s-ink`/`--s-accent-soft-bg`로 다크·portal 대응이 이미 처리됨(별도 토큰 재선언 불필요).

---

### 10-J. 폼·상세 필드 순서 (정본)

입력(추가/편집) 화면과 상세 화면의 필드 순서를 **동일하게** 유지한다(불일치는 인지 부하).

- **다이닝**: 제목 → 카테고리 → 식사시간 → 지역(`area`) → 위치(`location`) → 메모 → 참고링크. 지역·위치는 같은 "어디" 성격이라 인접 배치(식사시간을 위로 올려 분리).
- **액티비티**: 제목 → 카테고리 → 실내/실외(`location_type`) → 소요시간 → 시간대 → 위치(`location`) → 메모 → 참고링크. 실내/실외는 카테고리에서 분리해 나온 별도 속성이라 카테고리 바로 다음, 소요시간 앞에 배치(§10-K).
- 폼 라벨은 "참고 URL", 상세 라벨은 "참고 링크"(폼/상세 라벨 차이는 의도).

---

### 10-K. 실내/실외(`location_type`) — 액티비티 전용 필드 스펙

왜: 카테고리에 섞여 있던 "실내" 성격을 분리해 별도 속성으로 옮김. 카테고리별로 애매해 보였던 케이스도 개별 액티비티 단위로는 명확히 판단 가능하다는 게 확인돼, **필수(NOT NULL) 2-value 필드**로 확정(무관 값 없음).

- **DB**: `activities.location_type` — 네이티브 pg enum(`location_type` 타입, `'indoor'|'outdoor'`), **NOT NULL**. 기존 47건 전체를 title 기준 실측 재분류(마이그레이션 011)한 뒤에만 NOT NULL 제약을 걸었다 — 검증 없이 제약부터 걸지 않는 순서(재분류 UPDATE → 건수/매칭 검증 DO 블록 → 검증 통과 후 `alter column ... set not null`). `time_of_day`(NOT NULL + 기본값 `'any'`)와 같은 "항상 값이 있는" 계열로 재분류됨(초안의 `duration_bucket`류 nullable 설계에서 변경). places는 대상 아님(액티비티 전용).
- **폼 위치**: 카테고리 다음, 소요시간 앞(§10-J). 카테고리에서 분리해 나온 속성이라는 취지를 살려 카테고리 바로 다음에 배치. 시간대와 동일한 `SegmentedControl mode="single"` 컴포넌트 재사용, **필수**(미선택 시 "실내/실외를 선택해 주세요." 검증 에러).
- **상세 표시**: `DetailRow`에 아이콘+텍스트(`inline-flex items-center gap-1.5` + `h-3.5 w-3.5 shrink-0 faint` 아이콘). 필수 필드라 `duration_bucket`처럼 조건부로 행을 숨기지 않고 **항상 렌더**(`time_of_day`와 동일한 always-render 방식). 2열 그리드에서 **`wide`로 단독 줄**을 차지한다 — 그래야 바로 다음 줄에서 소요시간+시간대가 짝지어져 보인다("얼마나"+"언제" 같은 시간 성격끼리 인접, "어디 성격"인 실내/실외는 분리). `wide` 없이 순서대로만 두면 실내/실외+소요시간이 우연히 한 줄에 묶여버려 의도한 그룹핑이 아니게 된다.
- **라벨/아이콘**(`src/lib/labels.ts`): `LOCATION_TYPE_LABELS`(실내/실외), `LOCATION_TYPE_ICONS`(실내=`Home`, 실외=`Trees`), `LOCATION_TYPE_OPTIONS`(SegmentedControl·필터 Chip 공용).
- **`/list` 필터**: 소요시간·시간대와 동일한 단일 선택 토글 Chip(`FilterGroup label="실내/실외"`). 필드 자체는 필수지만 **필터는 여전히 선택적** — 같은 값 재클릭 시 해제(`''`) = 필터 미적용(전체 노출), area 필터와 동일한 "미선택 시 전체 노출" 관례. 데이터 필수 여부와 필터 선택 여부는 무관한 별개 관심사.
- **추천 위저드**(`ActivityRecommendWizard.tsx`): Step 3(시간대 다음, 카테고리 앞)에 독립 단계로 배치 — 카테고리("무엇을 하는가")와 실내/실외("조건")는 서로 다른 축이라 한 화면에 섞지 않는다(카테고리 개편 때 확립한 "축 분리" 원칙과 일관, §10-J 폼 순서와는 별개로 위저드는 자체 단계 순서를 가짐: 소요시간→시간대→실내/실외→카테고리). UI는 `optionCard` 카드 2개(Step1/2와 동일하게 **선택 시 자동 다음 단계 진행**) + "다음" 버튼(`detailPrimaryBtn` 보라색 CTA, 명시적 스킵 — 장소 위저드의 지역(area) 스킵 버튼과 동일 스타일·문구로 통일, `LOCATION_TYPE_ICONS`/`LOCATION_TYPE_OPTIONS` 재사용). `duration==='overnight'` 시 시간대 단계를 건너뛰는 기존 로직은 유지되며 건너뛴 뒤 도착지가 실내/실외 단계(Step 3)로 바뀐다. **필터는 area와 동일하게 선택적**(`recommendActivities`의 `location_type` truthy 체크 — 미선택 시 필터 미적용) — 저장값(NOT NULL)과 무관한 별개 관심사라는 원칙은 `/list` 필터와 동일.
- **카드 배지**: `ActivityCard`의 기존 메타 줄(소요시간·시간대 표시 줄)에 인라인 항목으로 추가, **줄 맨 앞**에 배치(`소요시간` 앞). 필수 필드라 조건부 렌더 없이 항상 표시, 아이콘 크기는 카드 메타 줄 관례대로 `h-3 w-3`(상세의 `h-3.5`보다 한 단계 작음).
- ~~알려진 제약: SegmentedControl 선택 해제 불가~~ — 필수 필드로 확정되며 해소됨. 애초에 "미선택 상태로 되돌릴 UI"가 필요 없어졌으므로(값이 항상 있어야 함) 별도 해제 기능은 구현하지 않는다.

---

### 10-L. 캘린더 추가 버튼 · 설정 화면 · 방문 예정 시간 (PR #159, 021)

**`CalendarAddButton`** (`src/components/track/CalendarAddButton.tsx`): 상세 "방문 예정"·"방문 기록" 블록의 **날짜 값 바로 옆**(보기 모드)에 두는 아이콘 버튼 하나. `ExternalLink`(`h-4 w-4`) + `.mapActionBtn`(28px, §7), `aria-label="캘린더에 추가"`. **캘린더 모양 아이콘은 쓰지 않는다** — 날짜 앞 고정 `Calendar`(`h-3.5 w-3.5`, accent) 와 겹쳐 보인다. 날짜 행은 `flex items-center gap-1`(날짜 span + 버튼), 버튼 래퍼에 **`-my-1`** 로 28px 가 날짜 줄(~21px) 높이를 키우지 않게 상쇄(`MapLink` 의 `-mt-1` 과 같은 이유). 연필·휴지통(모서리 absolute 앵커)과는 별개 위치. `▾` 없음 — 앱 선택 UI 를 두지 않는다(기기 감지로 바로 실행).
- 날짜가 없으면(`getCalendarDates` null) 렌더하지 않는다. 같은 판정을 카드 ⋮ 메뉴 항목(§카드 ⋮ 메뉴)·저장 직후 토스트도 쓴다.
- 캘린더 선택(`detectDefaultCalendarAppId`): 애플 기기 UA(iPhone·iPad·iPod·Macintosh)=`.ics` 다운로드 / Android 카카오톡 인앱(UA `KAKAOTALK`)=intent(앱 선택 + 등록 화면) / 그 외 Android(크롬·삼성 인터넷·PWA)=`.ics` 다운로드 + 안내 토스트 / 그 외(PC)=구글 캘린더 새 탭. 크롬 계열은 INSERT intent 가 열리지 않는다(PROJECT_CONTEXT §20). 새 캘린더는 `CALENDAR_APPS`(`lib/calendar/apps.ts`)에 항목 추가 + 감지 규칙 확장.
- **Android `.ics` 안내 토스트**: 다운로드 직후 `"다운로드된 파일을 열면 캘린더에 추가돼요"` 한 줄(기본 `toast`, 액션 없음, 기본 시간). 다음 행동(파일 열기)이 화면 밖이라 Android `.ics` 경로에만 띄운다 — 애플은 다운로드가 곧바로 캘린더 시트로 이어져 띄우지 않는다. 문구는 `CalendarApp.hint`(`ANDROID_ICS_HINT`) 하나에서 오고, `useCalendarAdd` 가 `id: 'calendar-open-hint'` 로 띄워 연속 추가에도 쌓이지 않는다. 일정 수정 토스트의 "다시 추가"를 누르면 그 토스트는 액션 클릭으로 닫힌 뒤 이 안내가 뜨므로 두 토스트가 겹치지 않는다.

**저장 직후 토스트**(`PlannedAtDialog`·`PlannedAtBlock`·`VisitRecordBlock` 공용 `showScheduleSavedToast`, 판정 `classifyScheduleSave` — `lib/calendar/scheduleToast.ts`·`scheduleChange.ts`): ① **처음 등록**(이전 날짜 없음) — 방문 예정은 기존 그대로 `"방문 예정일을 저장했어요"` + description `"캘린더에도 추가할까요?"` + 액션 **"추가"**(8초), 방문 기록은 기존 `"방문 기록을 수정했어요"`(액션 없음). ② **수정**(이전 날짜가 있었고 날짜·종료일·시간 중 하나라도 실제로 바뀜) — `"일정이 바뀌었어요. 이미 추가한 캘린더 일정은 직접 수정해 주세요"` + 액션 **"다시 추가"**(8초, 저장한 값으로 추가). ③ 그대로 재저장·별점/후기만 수정 — 기존 문구만(액션 없음). 캘린더 일정이 따라 바뀌지 않는다는 안내는 이 수정 토스트가 전담한다(설정 화면 안내 줄은 없음).

**등록 직후 상세 도착 제안**(`useCalendarOfferOnArrival` · `lib/calendar/createOffer.ts`): 예정일과 함께 등록(`/new`)하고 **상세로 이동하는** 경우에만, 상세 도착 시 토스트 **"캘린더에도 추가할까요?"** + 액션 **"추가"**(8초)를 1회 띄운다. 성공 문구("등록했어요")는 넣지 않는다(목적지 자기확인 원칙, PR #51) — 다음 행동 제안만. 예약은 등록 폼이 `sessionStorage`(`track:id`)에 stash 하고, 상세가 항목을 읽은 뒤 take(읽기 후 즉시 삭제)해서 새로고침·뒤로가기 재진입에는 다시 뜨지 않는다. "저장하고 계속 등록하기"로 저장한 항목은 예약하지 않으며, 연속 등록 뒤 최종 등록은 목록으로 가므로 제안하지 않는다. [추가]는 상세에 마운트한 `CalendarTitlePrefixDialog` 를 거쳐 머리말 첫 안내(PR #165)가 뜬다.

**토스트 표면**(`components/ui/sonner.tsx`): 일반(normal) 토스트 배경·글자·테두리는 다이얼로그와 같은 **카드 토큰**(`--s-card-bg`·`--s-ink`·`--s-card-border-strong`, 라이트는 `var()` 폴백)으로 맞춘다. 토스트는 body 직속 포털이라 `.page` 의 `--s-*` 다크 값을 못 받으므로 `.toaster`(`screens.module.css`)에 `.dialogPopup` 과 같은 방식으로 다크 값을 재선언한다. 이 앱은 `.dark` 클래스를 쓰지 않아 shadcn 색 토큰(`--popover` 등, HSL 채널 값·다크는 `.dark` 아래만)은 여기서 쓰지 않는다 — 맨 `var(--popover)` 는 무효라 토스트가 투명해졌다(수정 전 실측). success·error 는 `richColors` 자체 색이라 무관.

**방문 예정 시간(021)** — 방문예정(위시리스트)에만. 다녀온 곳(방문 기록)은 시간 없이 종일 그대로.
- **입력 `PlannedTimeField`**(`components/forms/PlannedTimeField.tsx`, PR #163 에서 단순화): `PlannedAtDialog`·방문 예정 카드 편집·신규 등록 및 상세 정보 수정의 방문 예정일 필드 **바로 아래**. **날짜가 있으면 항상 보이고**(별도 "+ 시간 추가" 버튼 없음), 날짜가 없으면 렌더하지 않는다. 날짜를 지우면 시간 값도 함께 지운다(`PlannedAtField` 의 `changeDate`). 구성: **화면 라벨 없음** — "방문 예정일" 라벨 아래 날짜 박스와 **8px 간격 한 묶음**(래퍼 `pt-0.5` + 부모 `space-y-1.5` 6px), 네이티브 입력에 `aria-label="시간 (선택)"`(박스 div 는 역할이 없어 aria-label 이 읽히지 않으므로 포커스를 받는 입력에 둔다) + 날짜 박스와 같은 `.dateTrigger`(높이 40px 고정 — 빈 `type="time"` 이 iOS 에서 납작해져도 박스는 그대로, 네이티브 입력은 `.dateInput` 으로 박스 전체를 덮음) + leading `Clock`(`h-4 w-4` accent) + 표시 텍스트(`formatKoreanTime`, 비면 faint "시간 선택") + 네이티브 `<input type="time" step="600">` + 우측 `×`(`.dateClear`, `aria-label="시간 지우기"`, **값이 있을 때만**) + 보조 문구 `비워두면 종일 일정으로 추가돼요`(`text-xs` + `styles.sub`, 설정 카드 보조 문구와 같은 스타일). **비어 있으면 종일, 값이 있으면 시간 지정 일정** — 저장값은 `plannedTimePayload(date, time)`(`lib/plannedTime.ts`) 단일 규칙(빈 값·날짜 없음 → null). 토글 스위치·타입별 별도 UI 없음, 새 CSS 없음.
- **미리 채우기 없음**: 칸이 상시 노출되므로 다이닝 식사 시간 기준 미리 채우기(12:00/18:30, PR #161)는 제거했다 — 빈 값이 종일을 뜻해서, 미리 채우면 종일로 두려던 사용자의 저장에 시간이 들어간다. iOS 는 `step` 을 무시해 1분 단위 휠 — 수용.
- **표시**: 상세 "방문 예정" 블록 `2026.12.19 (토) 오후 7:00`(`formatDotDateTime`), 카드 footer `26.12.19 오후 7:00 방문 예정`(`PlannedFooterLabel`, `formatDotDateCompact` + `formatKoreanTime`). 시간 포맷은 `formatKoreanTime` 단일 출처(오전/오후 12시간제, 시 앞자리 0 없음, `00:00`=오전 12:00, `12:00`=오후 12:00). 카드 footer 는 기존 한 줄 슬롯(`min-h-4` nowrap) 그대로 — 카드 높이 불변, 폭이 모자라면 **시간 조각만** `min-w-0 truncate`(날짜·"방문 예정"은 `shrink-0`).
- **정렬**(`/list` 위시리스트, PR #171): ① 오늘(KST) 이후 예정 — `planned_at` ASC → 같은 날 종일(`planned_time` NULL) 먼저 → `planned_time` ASC ② 지난 예정 — `planned_at` DESC ③ 예정 없음 — `created_at` DESC. 마지막 동률은 `created_at` DESC. 방문예정 필터는 ③만 뺀다. API 응답 직전 `sortWishlistRows`(`lib/data/listOrder.ts`)가 재정렬한다.
- **캘린더**: 시간이 있으면 시간 지정 일정(종료 = 시작 + 60분 — `.ics` 는 `TZID=Asia/Seoul` 로컬 시각 + VTIMEZONE(+0900 고정), 구글 URL·Android intent 는 UTC `Z`), 없으면 기존 종일 출력과 바이트까지 동일.

**`/settings` 설정 화면 — 메뉴 목록 + 하위 화면 (PR #201)**: 홈 삼선 메뉴(`HomeMenu` `items` 배열) 이동형(`kind: 'link'`) 항목 "설정"(`Settings` 아이콘) — 내 정보·파트너 정보 다음, 로그아웃 앞. 레이아웃은 `/account` 와 동일(`TopBar` 홈으로, `pageTitle` h1, `pageSubtitle`, `max-w-lg`).
- **설정 항목은 한 가지 방식 — "줄을 누르면 하위 화면"**. 인라인 편집 카드를 만들지 않는다. 항목은 **카드 하나(`card detailCard overflow-hidden`) 안의 메뉴 목록**(`SettingsMenu`, `ul > li`)이고, 줄 사이는 `.divider`(첫 줄 제외). 새 설정은 `SettingsMenu` 의 `items` 에 한 줄(href·아이콘·제목·설명) 추가 + 하위 라우트 `app/settings/<이름>/page.tsx` 추가.
- **메뉴 줄**(`.menuRow` 링크, `flex items-center gap-3 px-5 py-4 lg:px-6`): 왼쪽 아이콘(`h-5 w-5` accent) · 가운데 제목(`cardTitleSm`) + 설명 한 줄(`previewMetaText`, `truncate`) · 오른쪽 `ChevronRight`(`h-4 w-4` faint). 설명 자리에는 **현재 값**을 보인다(값이 없으면 faint "설정 안 함", 값 없는 항목은 기능 요약). 호버·눌림은 줄 배경만 반응(카드는 그대로): 라이트 `--s-card-border-strong`, 다크 `--s-accent-soft-bg`(§5-A 유틸 hover 언어와 동일), 포커스(`:focus-visible`만, `:focus` 금지)는 hover 와 동일 면. hover 는 라이트·다크 모두 `@media (hover: hover)` 안에서만 — 터치 기기는 진입 시 기본 면, 탭하는 순간(`:active`, 0ms)에만 면이 칠해진다(§5-A sticky hover 방어).
- **하위 화면 공통 구성**(`/settings/categories`·`/settings/calendar-title`): `TopBar` 안 `backLink` "설정으로"(저장 없이 돌아감) + `pageTitle` h1 + `pageSubtitle`. 부제에 **적용 범위를 짧게 표시**한다 — 이 기기에만 저장되는 값은 "이 기기에만 적용돼요"(캘린더 문구), 커플 단위로 서버에 저장되는 값은 "파트너와 함께 써요"(카테고리).
- **캘린더 제목 문구 하위 화면**(`CalendarTitleEditor`): 카드 한 장 — 라벨 + `Input`(최대 20자) + 도움말(`text-xs sub`, "이 기기에만 저장돼요") + 우측 정렬 **저장** 버튼(`h-9`, Tier B). 취소 버튼은 두지 않는다(뒤로 가기 링크가 취소). 저장 → `markIntroSeen()` → 토스트 "수정되었습니다!" → `router.replace('/settings')`(뒤로 가기가 편집 화면으로 되돌아오지 않게). 값이 `localStorage` 동기 저장이라 "저장 중..." 상태는 없다.
- **첫 캘린더 추가 직전 안내**(`CalendarTitlePrefixDialog`, §11 입력 폼 다이얼로그): 입력 하나(`제목 앞에 붙일 문구 (선택)`, 최대 20자) + 하단 **우측 정렬 "취소 → 저장"**(저장 버튼은 설정 하위 화면과 같은 높이 `h-9`, 기기 저장이라 **"저장 중..." 없음**). 입력 중인 값은 다이얼로그가 따로 들고 있다가 **저장할 때만** 반영한다(자동 저장 없음). 버튼은 **문구에만** 적용되고 캘린더 추가는 항상 이어서 진행한다 — 저장: 문구 저장 → 그 문구로 추가 / 취소: 문구 미저장 → 문구 없이 추가 / **X·Esc·바깥 탭 = 취소**. 어느 경우든 "봤음"을 남겨 1회만 뜬다. 방금 저장한 문구는 훅 상태에 반영되기 전이라 `onResolve(titlePrefix)` 로 추가 함수에 직접 넘긴다(`useCalendarAdd`). 문구 저장은 `/settings` 와 같은 `useCalendarTitlePrefix` 훅.

**카테고리 관리 줄 패턴 (`/settings/categories`, PR #200)** — 줄에서 바로 편집하는 목록의 기준:
- **줄 구성**(`CategoryRow`, 한 줄 ≈ 40px): 손잡이 · 카테고리 아이콘 · 이름 + 건수(한 줄) · 눈 · 휴지통. 모든 버튼은 `.iconBtn` **36px 터치 영역**, 글리프는 **18px**(손잡이·눈·휴지통·카테고리 아이콘 모두 `h-[18px] w-[18px]`). ⋮ 메뉴는 없다.
- **손잡이**: `GripVertical`(홈 햄버거 `AlignJustify` 와 혼동 방지). `.dragHandle`(`touch-action:none`은 **손잡이에만**) + Pointer Events. 아이콘이 카드 안쪽 시작선에 맞도록 버튼을 `-ml-[9px]`(= (36−18)/2)로 당긴다(터치 영역 유지). 놓는 순간 저장·실패 시 롤백, 방향키 대체. 놓을 때: 옮긴 줄만 `hold`(1프레임, 놓은 자리 유지) → `land`(150ms 내려앉기, z-index 2 유지, 그림자 소멸), 다른 줄은 `catRowStill`(transition 없음) — layout 변경과 transform 트랜지션이 겹쳐 줄이 튀던 문제의 해법.
- **숨김 줄**: 줄 내용(아이콘·이름·건수)만 **투명도 40%**, 눈 아이콘은 `EyeOff` + 색 `--s-faint`. **손잡이·휴지통은 흐리게 하지 않는다**(항상 조작 가능).
- **휴지통**: 평소 중립색(다른 `.iconBtn` 과 동일). **누름(active)·hover·포커스 때만** 배경 `--s-destructive-soft-bg`(글자색은 중립 유지, 다크도 동일) — `.iconBtnDanger`. 삭제는 건수와 무관하게 확인창.
- **인라인 이름 편집**(`.catNameInput`): 박스 테두리·좌우 패딩·포커스 글로우 **없음**. 글자 시작 위치·줄 높이는 평소 상태와 동일하고, **얇은 accent 밑줄**(inset box-shadow 1px — 레이아웃 불변, 오류 시 destructive 색)로만 편집 중을 표시한다. 글자 크기 **16px**(iOS 포커스 자동 확대 방지). Enter·바깥 탭=저장, Esc=원복, 오류는 줄 아래 `text-xs`.
- **미분류 줄**: 손잡이·아이콘 버튼·이름 편집·숨김·삭제 없이 맨 아래 고정(이름·건수·`Lock`만).

---

## 11. 다이얼로그(Dialog) 닫기 수단 표준

왜: 닫기 수단(상단 `X` + 하단 "취소")이 한 다이얼로그에 둘 다 있으면 중복이라 시선이 분산된다. **닫기 수단은 다이얼로그 종류에 따라 하나만** 둔다.

- **입력 폼 다이얼로그** (`VisitedDialog`(저장)·`HomeSearchButton`(검색 후 이동) 등 — 값을 입력해 하나의 주행동을 실행): **상단 `X`만** 유지(`DialogContent`의 기본 `showCloseButton={true}`). 하단엔 "취소" 버튼을 두지 않고 **CTA(저장하기/검색) 하나만** 남겨 유일한 주행동으로 또렷하게 한다. → 닫기는 도구(`X`)로, 풋터는 주행동 전용. CTA는 데이터 생성이 아니어도(예: 검색→이동) 이 "입력 다이얼로그의 단 하나의 주행동" 자리이므로 `styles.detailPrimaryBtn` 풀폭 40px(`VisitedDialog` 패턴)을 공유한다.
- **결정 다이얼로그** (`DeleteConfirmDialog` 등 — 확인/취소 두 결정 중 택1): **하단 "취소" 버튼만** 유지. 상단 `X`는 제거(`DialogContent`에 `showCloseButton={false}`). iOS Action Sheet 표준대로 **확인(삭제 등)·취소 두 결정을 풋터에 명시**(배치와 높이는 §4-A)해 동등한 선택지로 읽히게 한다.
- 판단 기준: **"이 다이얼로그가 입력을 받는가, 결정을 묻는가?"** 입력 폼 → `X`만(CTA 명시) / 결정 다이얼로그 → 취소 버튼만(확인/취소 두 결정 명시).
- **의도된 예외 — 머리말 안내 다이얼로그(`CalendarTitlePrefixDialog`)**: 상단 `X` + 하단 **"취소 · 저장"**(우측 정렬, `/settings` 인라인 편집과 같은 버튼). 이 다이얼로그는 "추가"를 이미 누른 흐름 사이에 끼어드는 **문구 저장 여부 결정**이라, 입력 폼처럼 CTA 하나로 두면 "저장 안 함"을 고를 길이 X 뿐이고 X 의 의미(저장? 취소?)가 모호했다. 그래서 두 결정(저장/취소)을 버튼으로 명시하고 **X·Esc·바깥 탭은 취소와 같게** 맞췄다. 닫기 수단이 둘(X·취소)이지만 둘의 결과가 같아 혼동은 없다(PR #165). 단 **뒤로가기·스와이프로 닫히면 취소와 달리 캘린더 추가를 하지 않는다**(§11-C, PR #211).

### 11-A. 제목 스케일 (다이얼로그 전용 위계)

왜: 다이얼로그는 좁은 박스라 페이지 h1(`styles.pageTitle` ~27px, §6)을 그대로 쓰면 과하게 크다. **페이지 제목과 통일하지 않고 다이얼로그 전용으로 한 단계 작게** 둔다.

- 베이스 `DialogTitle`(`ui/dialog.tsx`): **`text-xl`(20px) / `font-semibold`(600) / `leading-snug` / `tracking-[-0.01em]`**. `VisitedDialog`·`DeleteConfirmDialog` 모두 이 베이스를 쓴다(개별 다이얼로그에서 `styles.pageTitle`로 덮어쓰지 않는다).
- 설명(`DialogDescription`)은 `--s-sub` 톤. `VisitedDialog`는 `styles.pageSubtitle`(margin-top 0.25rem)로 제목↔설명 간격을 담당.

### 11-B. 다크모드 식별성 (오버레이 · 팝업 분리)

왜: 다크에서 페이지(`#0a0712`)가 이미 어두워, 라이트용 오버레이(검정 10%)로는 거의 안 눌려 팝업 경계가 안 보인다. 다크는 55%로 강화한다. 라이트도 기존 10%는 배경-다이얼로그 분리가 약해 실기기 확인 후 35%로 상향 조정(260714).

- **오버레이**(`styles.dialogOverlay`, `screens.module.css`): 라이트 `rgba(0,0,0,0.35)` / 다크 `rgba(0,0,0,0.55)`. `@media (prefers-color-scheme: dark)`로 직접 분기(backdrop은 portal로 나가 `--s-*` 상속 불가). CSS module 클래스라 Tailwind utilities 레이어를 이긴다.
- **팝업 가장자리**(`styles.dialogPopup` 다크 블록): ring 색 토큰 `--s-card-border`를 다크에서 `#3a2f4e`(= border-strong)로 끌어올려 카드면(`#241a36`)과 분리 + `box-shadow: 0 16px 48px -12px rgba(0,0,0,0.7)`로 깊이를 준다. **라이트는 box-shadow를 두지 않아 기존 ring-only 외형 그대로**(무변화).

### 11-C. 뒤로가기 닫힘 (history 연동)

왜: 다이얼로그가 열려도 history 항목이 없으면 Android 뒤로가기·iOS 뒤로 스와이프가 곧바로 이전 화면으로 넘어간다.

- **모든 다이얼로그·바텀시트**(공용 `Dialog`, `ui/dialog.tsx`)는 열린 동안 같은 URL 의 history 항목을 하나 유지한다 → 뒤로가기 1회에 **창만 닫히고 화면은 그대로**, 한 번 더 뒤로가기 → 이전 화면. 규칙 원본은 `src/lib/dialogHistory.ts` 주석.
- X·취소·바깥 탭으로 닫으면 그 항목을 걷어낸다(닫은 뒤 뒤로가기 1회 = 바로 이전 화면). 창 위에서 다른 화면으로 이동하면(삭제 후 목록 등) 그 항목을 대체해 기록이 늘지 않는다.
- 뒤로가기 닫힘은 기본적으로 소비처의 `onOpenChange(false)` 로 전달된다 — 저장 중 잠금 등 기존 가드가 그대로 적용.
- **`onHistoryBack`(선택 prop)**: 주면 뒤로가기 닫힘(기록 항목이 건너뛰어져 화면을 떠나는 경우 포함)에 `onOpenChange` 대신 이것만 부른다. **닫기 버튼이 다음 동작을 이어서 진행하는 다이얼로그**만 쓴다 — 현재 `CalendarTitlePrefixDialog` 하나(뒤로가기 = 문구 미저장·캘린더 추가 없음·"봤음"은 기록).
- 스와이프 전환 표시(뒤 화면이 같이 밀려 보임)는 브라우저가 그리므로 손대지 않는다(수용 한계).

---

## 12. 로딩·액션 피드백

왜: 로딩 방식은 "앱 전반 일관성"이 아니라 **레이아웃 예측 가능성**으로 정한다. 화면마다 레이아웃 특성이 다르므로 같은 패턴을 강제하면 오히려 레이아웃 점프가 생긴다.

이 섹션은 두 층위를 다룬다 — **화면 전환 로딩**(아래 12 본문: 도착 화면을 무엇으로 채울지)과 **액션 피드백 위계**(§12-A: 사용자가 버튼을 눌렀을 때 "지금 처리 중"을 어디에 표시할지).

### 패턴 선택 기준

**스켈레톤**: 개별 요소(카드 한 장)의 모양·크기가 예측 가능한 경우.
- 카드 개수가 가변이어도 **모양이 고정**이면 스켈레톤이 위에서부터 차곡차곡 정렬돼 점프 없이 자연스럽게 늘고 줄어든다(`/list` 카드 그리드, `CardGridSkeleton`).
- 반면 개별 요소의 크기 자체가 가변이면(상세 페이지 텍스트·태그 수) 스켈레톤이 실제 콘텐츠 크기를 예측 못 해 레이아웃 점프 발생 → 서버 prefetch로 해결.

**서버 prefetch** (`page.tsx`에서 조회 → `initialData`): 개별 요소 크기가 가변인 상세 페이지에 적용.
- `page.tsx` 서버 컴포넌트에서 DB 조회(e.g. `getActivityById(id)`) → 클라이언트 컴포넌트에 `initialData`로 전달 → React Query `isLoading=false` → 스켈레톤 없이 즉시 렌더.
- 데이터가 없으면 서버에서 `notFound()` 처리 → 클라이언트 로딩 후 에러 표시 대신 즉시 404.

**프로그래매틱 `router.push` + API 대기**: `useTopLoader()`로 수동 제어.
```tsx
topLoader.start()              // API 호출 직전
try {
  const res = await fetch(...)
  if (!res.ok) {
    topLoader.done()           // 에러 경로: 명시 done
    return
  }
  router.push('/destination')  // 성공 경로: done() 호출 안 함
} catch {
  topLoader.done()             // 네트워크 오류: 명시 done
} finally {
  setIsLoading(false)
  // ⚠️ finally에 done()을 두면 router.push 직후 동기 실행되어 RSC 도착 전에 막대가
  //    조기 종료 → 막대 끝 후 공백. 성공 경로는 pushState 패치가 RSC 완료 시 자동 done.
}
```

**막대 스타일(PR #155)**: 막대 색·두께 오버라이드는 `globals.css` 에서 `#nprogress .bar`/`.peg` 에 `!important` 로 건다(라이브러리가 인라인 스타일을 늦게 주입). iOS PWA 상태바 블러 대응이므로 **`display-mode: standalone` 조건 안에서만** — 두께 3px(라이트·다크 공통), 색 `#c084fc` 는 standalone+다크에서만. 브라우저 탭은 기본 `#7c3aed`/2px 유지. `top`(safe-area 오프셋)은 별도 규칙이라 건드리지 않는다. 색을 더 올릴 땐 채도가 아니라 명도 기준(과하면 보라 정체성 상실).

**`<Link>` 전환**: `nextjs-toploader` 자동.
- 앵커 클릭 → `start()` → RSC 완료 후 `pushState` 패치 → `done()`. 추가 코드 불필요.
- `<DropdownMenuItem onClick={() => router.push(...)}>`처럼 앵커 클릭이 아닌 프로그래매틱 이동은 자동 적용 안 됨 → 아래 "프로그래매틱 이동엔 항상 topLoader" 참조.

### 프로그래매틱 이동엔 항상 topLoader (막대 생략하지 말 것)

옛 지침은 "API 대기 없는 즉시 이동이면 막대 없어도 무방"이었으나, 실사용에서 **즉시 이동도 체감 지연이 있어** 카드 ⋮ 메뉴 이동(복사하기/수정)·상세 복사하기·상세 삭제 확인 후 목록 전환 등 **프로그래매틱 `router.push`에는 모두 topLoader를 적용**하는 것으로 정정한다. `<Link>`가 아닌 이동은 자동 막대가 없으므로 직접 `topLoader.start()`를 호출한다.

**적용 대상 체크(PR #154)**: 카드 ⋮ 메뉴 이동(`ActivityCard`·`PlaceCard` 의 공용 `navigate()` — 정보 수정·기록 수정·복사하기)과 홈 FAB 메뉴 항목(`HomeFab` 의 `navigate()`)도 아래 `start()` → `requestAnimationFrame` → `router.push` 순서를 따른다. `<DropdownMenuItem onClick>` 에서 `router.push` 만 단독 호출하거나 `start()` 직후 동기 push 하는 코드를 새로 만들지 말 것. 새 수동 이동 컴포넌트를 추가하면 이 목록에 더한다.

**캐시 warm 라우트의 조기 붕괴 + `requestAnimationFrame` 해법**: `nextjs-toploader`는 `history.pushState` 시점에 `done()`한다. 이동 대상이 App Router 캐시에 **warm**하면(이미 방문한 목록 등) `router.push`가 **동기적으로 즉시 커밋**되어, `start()`→`done()`이 브라우저 페인트 한 번 사이에 붕괴한다 → 막대가 아예 안 보인다. 캐시 온도와 무관하게 노출을 보장하려면 `start()` 직후 **한 프레임 뒤에** push 한다:

```tsx
const href = stashActivityDuplicate(activity)  // href 먼저 확정
topLoader.start()
requestAnimationFrame(() => router.push(href)) // 막대가 먼저 페인트된 뒤 push
```

**`navigating` 상태 (push 후 전환 완료까지 컨트롤 잠금)**: `router.push`는 **비동기이며 즉시 반환**된다. 성공 처리에서 로딩 상태(`isSubmitting`/`isPending`)를 곧바로 해제하면, 실제 화면 전환이 끝나기 전까지 버튼/다이얼로그가 재활성화된 채로 깜빡인다. push 호출 시점부터 전환 완료(=컴포넌트 언마운트)까지 계속 비활성으로 잡아둘 별도 상태를 둔다:

```tsx
const [navigating, setNavigating] = useState(false)
// 삭제 성공 콜백에서
setNavigating(true)
topLoader.start()
requestAnimationFrame(() => router.push(listHref))
// 다이얼로그: open={deleteOpen || navigating}, loading={del.isPending || navigating}
// 상세가 언마운트되며 자연 정리되므로 navigating 을 다시 false 로 되돌릴 필요 없음
```

### 의도된 차이

| 라우트 | 로딩 패턴 | 이유 |
|---|---|---|
| `/list` | `CardGridSkeleton` | 카드 모양 고정, 개수만 가변 → 스켈레톤이 점프 없이 자연스럽게 늘고 줄어듦 |
| `/activities/[id]`, `/places/[id]` | 서버 prefetch + `initialData` | 텍스트·태그 길이 가변 → 스켈레톤이 크기 예측 못 해 점프. prefetch로 즉시 렌더 |

둘 다 위 기준을 따른 결과이며, 패턴이 달라도 불일치가 아니다.

### 새 라우트 추가 시 판단 흐름

```
도착 화면의 개별 요소 크기가 예측 가능한가?
  YES (카드 그리드 등) → 스켈레톤
  NO  (상세 페이지, 가변 텍스트) → 서버 prefetch (page.tsx + initialData)

전환 방식이 <Link>인가?
  YES → toploader 자동, 추가 코드 없음
  NO  (router.push, API 대기·즉시 이동 무관) → topLoader.start() 수동 호출
       + 캐시 warm 가능성 있으면 requestAnimationFrame 으로 push 한 프레임 지연
       + 전환 후에도 원래 화면 컨트롤이 남으면 navigating 상태로 잠금
```

### 당겨서 새로고침 (홈·`/list`)

- 컴포넌트: `PullToRefresh`(`src/components/PullToRefresh.tsx`). 화면 전체가 손가락을 따라 내려가고(저항 0.5, 최대 96px) 비워진 자리(콘텐츠 바로 위)에 `RefreshCw` 원형 인디케이터 — 카드 토큰(`--s-card-bg`·`--s-card-border-strong`·`--s-card-shadow`)과 `--s-active-text`. 64px 이상 당겨 놓으면 그 자리에서 회전하고 끝나면 올라온다. 인디케이터만 떠 있는 방식은 쓰지 않는다.
- 감싸는 콘텐츠에 `position: fixed` 요소(FAB)를 넣지 않는다 — 래퍼의 `transform` 이 fixed 의 기준을 바꾼다. 비활성일 땐 `transform` 속성을 두지 않는다.
- 터치 기기 전용. 스크롤이 최상단이 아니거나 가로 제스처·다이얼로그/메뉴 위 터치는 무시.

---

## 12-A. 액션 피드백 위계

왜: "처리 중"을 어디에 표시할지는 **액션 후 화면이 얼마나 바뀌는가**로 정한다. 화면 전체가 바뀌면 화면 레벨 신호(topLoader), 화면은 그대로고 액션 하나만 도는 거면 그 버튼 자체가 신호를 낸다. 잘못 고르면 신호가 안 보이거나(화면이 사라져 버림) 과하다(멀쩡한 화면에 오버레이).

### 일반 규칙 (먼저 이 표로 분류)

| 상황 | 피드백 |
|---|---|
| 화면 **전체 전환**(라우트 이동), 전환 후 조작 UI가 사라짐 | **topLoader만** (§12 프로그래매틱 이동 패턴) |
| 화면 전환 + 전환 전까지 **만질 수 있는 입력/폼이 남음** | **topLoader + 로컬 disable** (`navigating` 상태로 폼/버튼 잠금 — §12) |
| 화면 **그대로**, 액션 하나만 처리, 나머지 화면은 계속 유효 | **버튼 자체 상태** (`disabled` + 텍스트 "처리 중..." + **텍스트 앞 `Loader2` 스피너 병기**) |
| 화면 그대로, **콘텐츠 영역 전체가 재생성** | **오버레이 스피너** (추천 위저드의 `Loader2` 오버레이 등) |

**스피너 병기(모든 로딩 버튼 공통 규칙):** 로딩(`disabled`) 상태가 되는 **모든 버튼**은 예외 없이 텍스트 **왼쪽에 작은 스피너를 병기**한다 — `lucide-react`의 `Loader2` + `animate-spin`(`h-4 w-4`, 앱 공용 스피너, 신규 도입 금지·재사용). 되돌릴 수 없음/소요시간 길이와 **무관하게** 인라인 저장·로그아웃 등 제자리 액션도 동일하게 병기한다(옛 "제자리 액션은 텍스트만/아이콘 숨김" 예외는 **폐지**). 리딩 아이콘이 이미 있는 버튼(`LogOut` 로그아웃, `Mail` 메일, `Sparkles` 추천 받기)은 그 아이콘 슬롯을 동일 size의 `Loader2`로 **스왑**하고, 리딩 아이콘이 없는 버튼(폼 제출·인라인 저장·방문기록 저장·홈 검색·삭제 확인·되돌리기 확인 등)은 텍스트 앞에 **프리펜드**한다. 마크업은 `DeleteConfirmDialog`(`{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? '…중...' : '…'}`)를 복제하고 새 스타일을 발명하지 않는다.

**복수 제출 버튼의 공통 잠금 vs 개별 로딩 표시:** 같은 요청의 중복 실행을 막으려고 여러 버튼이 함께 `disabled`되어도, 스피너·"처리 중..." 라벨은 **실제로 요청을 시작한 버튼 하나에만** 표시한다. `FormLayout`처럼 제출 의도(`submit`/`continue`)를 로컬 상태로 기록하고, `isSubmitting || navigating`은 두 버튼의 잠금에 공통 적용한다. 함께 잠겼지만 요청을 시작하지 않은 버튼은 원래 라벨을 유지한다.

### 사례

**되돌리기 (activity/place, 상세+카드 4곳 — "가보고 싶은 곳으로"):** 트리거 버튼(`Undo2` 아이콘, 상세 하단/카드 ⋮ 메뉴)은 클릭 시 `RevertConfirmDialog`(§11)를 열기만 할 뿐 자체 로딩 상태를 갖지 않는다 — `update.isPending`의 스피너는 다이얼로그의 "되돌리기" 확정 버튼에 **프리펜드**한다(`DeleteConfirmDialog`와 동일 마크업).

```tsx
<Button className="h-9" onClick={onConfirm} disabled={loading}>
  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
  {loading ? '처리 중...' : '되돌리기'}
</Button>
```

**삭제 확인 / 되돌리기 확인 / setup·forgot 메일 발송:** 삭제·되돌리기 확인 다이얼로그는 둘 다 텍스트 앞에 스피너를 얹고(`{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? '…중...' : '…'}`), 메일 발송 버튼은 선두 `Mail` 아이콘을 **동일 size의 `Loader2`로 스왑**해 레이아웃 시프트를 없앤다. (같은 병기 규칙의 프리펜드/스왑 두 배치.)

> ⚠️ **카드 삭제(ActivityCard/PlaceCard 경유)는 스피너가 보이지 않는다 — 버그가 아니다.** 카드 삭제는 낙관적 캐시 제거(`onMutate`에서 `setQueriesData`로 항목 즉시 제거)로 카드가 언마운트되고, 호출부도 `mutate` 직전 `setDeleteOpen(false)`로 다이얼로그를 먼저 닫는다. `del.isPending=true`와 다이얼로그 언마운트가 **같은 커밋에 반영**되어 스피너가 그려질 프레임이 존재하지 않는다(**dead state**). 낙관적 UX상 의도된 결과다. 반면 **상세 화면 삭제**(ActivityDetail/PlaceDetail)는 다이얼로그를 닫지 않고 `navigating`으로 전환 완료까지 열어두므로 스피너가 정상 노출된다.

### 프리펜드 vs 스왑 — 같은 규칙의 두 배치

모든 로딩 버튼은 스피너를 병기하되 배치만 두 가지다: 리딩 아이콘이 **없는** 버튼은 텍스트 앞에 **프리펜드**(폼 제출·인라인 저장·방문기록 저장·홈 검색·삭제 확인·되돌리기 확인), 리딩 아이콘이 **있는** 버튼은 그 아이콘 슬롯을 `Loader2`로 **스왑**(로그아웃 `LogOut`·메일 `Mail`·추천 `Sparkles`). 스왑은 추가 폭이 없고, 프리펜드는 폭 미고정 버튼에서 폭이 약간 늘 수 있으나 허용한다(별도 폭 고정 불필요). 크기는 항상 `h-4 w-4`.

---

## 13. 네비게이션 버튼 라벨 규칙

왜: "뒤로 가는 듯한" 버튼이 화면마다 "목록으로"·"홈으로"·"처음부터"·"취소" 등으로 흩어져 있으면, 같은 위치(좌상단 `ArrowLeft` + 텍스트)에 있어도 실제로는 서로 다른 세 가지 동작(다른 화면으로 이동 / 현재 화면을 초기 상태로 리셋 / 오버레이 닫기)이 섞여 사용자가 결과를 예측하기 어렵다. 버튼의 **동작 종류**로 라벨 패턴을 고정한다.

**판단 기준 — "이 버튼을 누르면 실제로 무슨 일이 일어나는가?"**

| 동작 종류 | 라벨 패턴 | 아이콘 | 트리거 | 적용처 |
|---|---|---|---|---|
| **목적지 이동형**: 다른(이미 존재하는) 화면으로 이동 | **"OO로"** (목적지 명사 + "로") | `ArrowLeft` (`h-4 w-4`) | `<Link href={...}>` | 상세·신규 등록 화면 상단 복귀(`getReturnLabel`, `listReturn.ts` 단일 출처) — `returnTo`가 목록이면 **"목록으로"**, 추천위저드 결과 화면이면 **"추천 결과로"**, 상세 화면이면 **"상세로"**(복사하기 출발), 홈(`/`)이면 **"홈으로"**(홈 FAB 출발). `returnTo`가 없을 때만 화면별 기본값이 갈린다(상세="목록으로"→`/list`, 신규="홈으로"→`/`). 적용처: `ActivityDetail.tsx`/`PlaceDetail.tsx`/`activities/new`·`places/new`. 추천위저드 마법사 **1단계**(진입 직후, 아직 아무 선택도 하지 않은 상태) 상단 버튼도 **"홈으로"**+`<Link href="/">` — 되돌릴 선택값이 없어 리셋이 무의미하고, 실제 유일한 동작이 홈 이탈 자체이기 때문 |
| **상태 리셋형**: 화면 이동 없이 현재 폼/위저드를 초기 상태로 되돌림 | **"처음부터"** | `ArrowLeft` (`h-4 w-4`) | `onClick={reset}` (로컬 함수, URL도 초기값으로 함께 되돌림) | 추천위저드 결과 화면 상단·하단 + 마법사 **2단계 이상**(이미 선택값이 있어 되돌릴 대상이 존재하는 단계) 상단 버튼(`ActivityRecommendWizard.tsx`/`PlaceRecommendWizard.tsx`) |
| **다이얼로그 닫기**: 오버레이를 닫음(화면 이동 없음) | **텍스트 버튼 = "취소"** / **아이콘 전용 X = sr-only "닫기"** | 텍스트는 아이콘 없음, 아이콘 버튼은 `XIcon` | `<DialogClose>` | 결정 다이얼로그(`DeleteConfirmDialog` 등, §11) 하단 = "취소" 텍스트 버튼. 입력 폼 다이얼로그(`VisitedDialog` 등) 상단 X = `<span className="sr-only">닫기</span>`(`ui/dialog.tsx`) — 시각적으로는 안 보이고 스크린리더에서만 읽힌다 |

**규칙:**
- 같은 좌상단 위치·같은 `ArrowLeft` 아이콘이라도 **동작이 다르면 라벨도 달라야 한다.** 목적지 이동형과 상태 리셋형을 같은 라벨("홈으로" 등)로 뭉치지 않는다 — 과거 위저드 마법사 화면 상단 버튼이 모든 단계에서 `<Link href="/">홈으로</Link>`였던 것을 2단계 이상에서 "처음부터"(`reset()`)로 교체한 것이 이 판단 기준의 적용 사례다.
- **좌측·우측은 각자 위치 기준으로 항상 존재하고, 목적지 중복을 허용한다.** 좌측 = "이전 화면으로"(뒤로가기/리셋), 우측(§6 `TopBar`) = 항상 홈. 위치별 의미의 일관성("좌측을 누르면 항상 이전 화면, 우측을 누르면 항상 홈")이 기능적 중복 제거보다 중요하다. 그래서 좌측 링크의 목적지가 `/`여도(`/account`·`/account/delete`·`/partner`·`/partner/info`·위저드 1단계·`returnTo`가 없거나 `/`인 신규 등록·`returnTo=/`인 상세) 좌측 "홈으로" 링크를 지우지 않고 우측 홈 아이콘과 공존시킨다(둘 다 `/`). 좌측 링크는 기존 `styles.backLink` 스타일 그대로.
- **위저드 마법사 화면 상단 버튼은 단계(step)에 따라 동작 자체가 다르다.** (좌측 버튼은 항상 존재하고 우측에는 항상 홈 아이콘이 함께 있다.) 1단계는 되돌릴 선택값이 없는 목적지 이동형("홈으로"), 2단계 이상은 이미 선택값이 쌓여 있어 초기화가 의미 있는 상태 리셋형("처음부터")이다. "위치가 같으니 라벨도 통일" 식으로 뭉치지 말 것 — 단계별로 실제 일어나는 동작이 다르면 라벨도 그 동작을 그대로 따라간다. 결과 화면(`showResult`) 상단·하단 버튼은 이 분기 대상이 아니며 항상 "처음부터"로 고정.
- `returnTo`처럼 목적지가 여러 개로 분기될 수 있는 목적지 이동형은, 그 목적지에 맞는 명사를 라벨에 그대로 반영한다(목록="목록으로", 추천 결과="추천 결과로", 상세="상세로", 홈="홈으로") — 목적지와 무관하게 라벨을 고정하지 않는다. 라벨 판별은 화면마다 따로 쓰지 말고 `getReturnLabel`을 호출한다.
- **`returnTo` 허용 목적지**는 `getSafeListReturnTo` 한 곳에서만 늘린다(홈·목록·추천 결과·상세). 상세 경로 패턴은 `/activities/new`·`/places/new`를 상세로 취급하지 않는다. 복사하기·추천 0건 "추가하기"·홈 FAB 같은 신규 등록 진입 지점을 새로 만들 땐 반드시 `returnTo`를 넘긴다 — 빠지면 상단 버튼이 실제로 온 화면이 아니라 기본값("홈으로")을 가리킨다.
- 다이얼로그 닫기는 §11의 "입력 폼 vs 결정 다이얼로그" 판단을 먼저 따르고, 그 결과로 남는 닫기 수단(텍스트 "취소" 또는 아이콘 X)에만 이 표의 텍스트를 적용한다. 두 수단을 한 다이얼로그에 동시에 노출하지 않는다(§11 그대로).
- "이전"(스텝 하단, 직전 단계로 이동)과 다이얼로그 안 개별 액션 버튼(예: DetailBlock 인라인 편집 "취소")은 이 표의 범위 밖 — 별도 규칙 없이 현행 유지.

---

## 🚫 금지 규칙 (별도 섹션)

라이트모드에서 절대 하지 말 것:
1. **라이트모드 페이지/카드/컨트롤 배경에 채도 있는 보라·핑크 사용 금지.** 라이트 페이지 배경은 `--s-page-gradient-light`(`#ffffff→#f4f0fa`, 홈·인증 공유) — 옅은 중성 그라데이션. 카드/컨트롤은 `#ffffff`. (옛 `bg-gradient-to-br from-violet-50 to-purple-100` 같은 채도 있는 보라 그라데이션 배경 금지)
2. 보라는 **강조에만**: 활성 칩/옵션 틴트(`--s-accent-soft-bg`+`--s-active-line` 보더, §5-A), 카테고리 아이콘(`catIcon`), 포커스 보더/링(`--s-active-line/glow`), CTA 단색 채움(`--s-active-line`), FAB·`gradIcon`·`filterCount`. 중성 표면(면)에는 쓰지 않는다.
3. 통계 숫자(`styles.statNum`)는 라이트에서 **중성 `ink`**. (보라는 다크에서만 `@media`로 적용)
4. 아이콘 버튼 hover 라이트는 **중성 면 `#eceaf3`** — 보라 소프트 금지.
5. 활성/포커스 색을 요소마다 **하드코딩 금지** — 반드시 `--s-active-*` 토큰 참조.
6. 기능 아이콘에 **이모지 금지** — `lucide-react` 단색 선만.
7. 화면마다 헤더 직접 작성 금지 — 로고 헤더는 **`PageHeader`**, 하위 화면 상단 줄은 **`TopBar`** 공용 컴포넌트만 사용(홈 아이콘 표준은 §6).
8. FAB/하단 여백에 `env(safe-area-inset-bottom)` 의존 금지 — 고정 rem 사용.
9. **하단 액션 버튼(Primary/삭제)에 그라데이션 금지** — `--s-active-fill`, `--s-grad`는 FAB·`gradIcon`·`filterCount` 등 소형 액센트 전용. 버튼 채움은 `--s-active-line` 단색.
10. **Primary 버튼에 `--s-accent` 사용 금지** — 다크에서 `#c084fc` (L=65%)로 오버라이드되어 카드면 위에서 부상. `--s-active-line` (`#7c3aed`, 다크 재정의 없음) 사용.
11. **Primary 버튼 배경에 inline `style={}` 사용 금지** — CSS 클래스를 항상 이겨 다크 모드 보정 불가. `styles.detailPrimaryBtn` CSS module 클래스로 제어.
12. **폼 컨트롤(라벨·입력 텍스트·보더·placeholder)에 shadcn `--foreground`/`--input`/`--muted-foreground` 의존 금지** — 이 앱은 `.dark` 클래스를 안 붙이고 `@media (prefers-color-scheme: dark)` + `--s-*`로만 다크를 처리하므로, shadcn HSL 토큰은 다크에서 라이트값에 고정되어 안 보인다(대비 ~1:1). 라벨/본문 `--s-ink`, placeholder `--s-faint`, 보더 `--s-card-border-strong` 사용(§4-A). `.dark` 클래스 신규 도입도 금지.
13. **입력바/textarea 본문 폰트에 `md:text-sm`(14px↓) 금지** — `text-base`(16px) 고정. 모바일 14px 이하면 iOS 포커스 시 자동 줌인 발생.

---

## 백로그 (별도 작업 필요 — 미해결)

- **`.detailDeleteBtn` 라이트 hover 불투명도 불일치** → **해결 (dark/hover/focus 정합화 패스)**: 라이트 hover를 공통 토큰(`var(--s-destructive-soft-bg)`, `/0.1`)으로 교체해 `/0.15`와의 불일치를 해소. 라이트 시각이 `0.15→0.1`로 옅어지는 변경이라 사용자 사인오프 받아 적용. (다크는 §5-B대로 이 표면 전용값 `/0.20`·`/0.26` 그대로 유지.)
- **다크 hover "2계열 분리" 의심 (PROJECT_CONTEXT §19 그룹 1)** → **기각/종결 (260730, PR #101)**: 전수 재진단 결과 실제로 통일이 필요한 항목은 없었음. `.iconBtn`/`.headerNavBtn`/`.dialogCloseBtn`/`.mapActionBtn`(및 당시 존재하던 `.editGhostBtn`)의 다크 hover가 라이트와 다른 토큰(중성→accent)을 쓰는 건 §5-A가 이미 확정한 "콘텐츠 vs 유틸리티" 의도된 구분이었고, `.detailDeleteBtn` hover/active 텍스트색이 다크에서도 고정인 것도 §5-B가 이미 명시한 설계(전경색은 솔리드 단일 출처, 소프트 배경과 안 섞음)였다. 실측(Playwright 실제 렌더 픽셀 샘플링)으로 `.detailDeleteBtn` hover 텍스트 대비도 확인: 라이트 CR≈3.18 / 다크 CR≈4.37 — 다크가 오히려 더 또렷해 "다크만 무대응이라 깨진다"는 가설도 기각. 유일한 실제 조치는 코드베이스에 남아있던 마지막 dead Tailwind `dark:` 클래스(미사용 컴포넌트 `select.tsx`/`tabs.tsx`) 삭제.
- **카드 그리드 구현 방식 통합 검토 (PROJECT_CONTEXT §19 그룹 3)** → **기각/종결 (260730)**: `/list`(CSS Grid)와 추천 결과(flex-wrap)의 렌더 폭을 Playwright로 실측한 결과 PC(≥1024px)는 완전 동일(265px)했지만 640~900px 2열 구간에서 최대 140px 차이가 있었다. 사용자 확인 결과 이 차이는 버그가 아니라 "`/list`=전체 목록이라 트랙을 채우는 게 자연스럽고, 추천 결과=소수 큐레이션 갤러리라 고정폭+가운데 정렬이 자연스럽다"는 의도된 디자인 판단으로 확정됨 — 코드 변경 없이 §3-B에 의도된 예외로 문서화. `sm:max-w-[280px]` 캡은 변경 금지.
- **spacing 토큰 표준화 (PROJECT_CONTEXT §19 그룹 3)** → **부분 완료 (260730)**: §8의 수렴 트리거("정보 뱃지 케이스 2~3개 누적")가 `.mealBadge`/`.visitedTag`/`.filterCount`로 충족되어, `.mealBadge`·`.visitedTag`의 padding만 `--s-badge-padding-*-info`/`--s-badge-padding-*-status` 토큰으로 승격(값 변경 없음, PR #71 역할 분리에 따라 병합하지 않음). `--s-space-*` 범용 체계 도입은 계속 보류 — Tailwind 유틸리티 spacing은 이미 일관된 스케일이라 대상이 아니었고, `.filterCount`(카운터 성격)는 이번 범위 제외.

---

## 부록: shadcn HSL 토큰 (ui/* 컴포넌트용)

`src/app/globals.css` / `tailwind.config.ts` 기준. `--radius: 0.625rem`.

| 토큰 | 라이트(HSL) | 다크(HSL) |
|---|---|---|
| `--background` | `0 0% 100%` | `0 0% 8%` |
| `--foreground` | `0 0% 8%` | `0 0% 98%` |
| `--card` | `0 0% 100%` | `0 0% 12%` |
| `--primary` | `0 0% 12%` | `0 0% 90%` |
| `--muted` | `0 0% 96%` | `0 0% 16%` |
| `--muted-foreground` | `0 0% 40%` | `0 0% 60%` |
| `--border` / `--input` | `0 0% 90%` | `0 0% 20%` |
| `--ring` | `262 83% 58%` | `262 83% 58%` |
| `--destructive` | `0 84% 60%` | `0 72% 51%` |
