/**
 * 카테고리에 쓸 수 있는 아이콘 키(lucide 컴포넌트 이름) — 서버 검증과 화면 선택지의 단일 출처.
 *
 * lucide 를 import 하지 않는 순수 문자열 목록이라 API 라우트가 번들 부담 없이 쓸 수 있다.
 * 키 → 컴포넌트 매핑(ICON_KEYS)은 categoryIcons.ts 에 있고, 두 목록이 어긋나지 않는지는
 * categoryIcons.test.ts 가 확인한다. 선택지 순서가 곧 화면의 아이콘 선택 그리드 순서다.
 * 023 이 기본 세트에 채운 키 20종이 앞에 오고, 직접 만드는 카테고리용 키가 뒤따른다.
 */
export const CATEGORY_ICON_KEYS = [
  // 기본 세트(023)
  'Waves', 'Dumbbell', 'ShoppingBag', 'Puzzle', 'Gamepad2', 'Drama', 'PartyPopper', 'Leaf', 'Plane',
  'Utensils', 'Fish', 'Soup', 'Beef', 'CookingPot', 'Coffee', 'Martini', 'Wheat', 'ChefHat', 'EggFried',
  'Pin',
  // 직접 만드는 카테고리용
  'Popcorn', 'Film', 'Music', 'Camera', 'Bike', 'Mountain', 'Tent', 'Ticket', 'Palette', 'BookOpen',
  'Beer', 'Wine', 'IceCream', 'Cake', 'Pizza', 'Sandwich', 'Salad', 'Cookie', 'Croissant', 'Cherry',
  'Heart', 'Star', 'Sparkles', 'Gift', 'Home', 'TreePine', 'Trophy', 'Hotel', 'Car', 'Tag',
] as const

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number]

export function isCategoryIconKey(value: unknown): value is CategoryIconKey {
  return typeof value === 'string' && (CATEGORY_ICON_KEYS as readonly string[]).includes(value)
}

/** 새 카테고리의 기본 아이콘 */
export const DEFAULT_CATEGORY_ICON_KEY: CategoryIconKey = 'Tag'

/** 카테고리 이름 길이 상한(칩이 한 줄에 여러 개 들어가야 해서 짧게 둔다). */
export const CATEGORY_NAME_MAX = 12
