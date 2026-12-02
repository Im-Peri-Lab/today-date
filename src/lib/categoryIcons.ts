import {
  Waves,
  Dumbbell,
  ShoppingBag,
  Puzzle,
  Gamepad2,
  Drama,
  PartyPopper,
  Leaf,
  Plane,
  Utensils,
  Fish,
  Soup,
  Beef,
  CookingPot,
  Coffee,
  Martini,
  Wheat,
  ChefHat,
  EggFried,
  Pin,
  Tag,
  Popcorn,
  Film,
  Music,
  Camera,
  Bike,
  Mountain,
  Tent,
  Ticket,
  Palette,
  BookOpen,
  Beer,
  Wine,
  IceCream,
  Cake,
  Pizza,
  Sandwich,
  Salad,
  Cookie,
  Croissant,
  Cherry,
  Heart,
  Star,
  Sparkles,
  Gift,
  Home,
  TreePine,
  Trophy,
  Hotel,
  Car,
  type LucideIcon,
} from 'lucide-react'

/**
 * 카테고리명(한글) → lucide 아이콘 단일 매핑.
 * 이전에는 forms/categoryIcons.ts와 track/categoryIcon.tsx에 동일 목적의 맵이
 * 중복 유지되며 서로 값이 어긋나 있었다(예: 축제 Sparkles vs PartyPopper).
 * 통합 시 두 맵이 갈린 항목은 화면 사용처가 더 넓고 SKILL.md가 기준으로 지목하던
 * track/categoryIcon.tsx 쪽 값을 채택했다: 축제=PartyPopper, 양식=Utensils,
 * 중식=CookingPot, 바=Martini, 미분류=Pin.
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  // 액티비티
  레저: Waves,
  운동: Dumbbell,
  쇼핑: ShoppingBag,
  체험: Puzzle,
  오락: Gamepad2,
  문화: Drama,
  축제: PartyPopper,
  자연: Leaf,
  여행: Plane,
  // 다이닝
  양식: Utensils,
  일식: Fish,
  한식: Soup,
  고기: Beef,
  중식: CookingPot,
  카페: Coffee,
  바: Martini,
  아시안: Wheat,
  뷔페: ChefHat,
  브런치: EggFried,
  // 공통
  미분류: Pin,
}

/**
 * DB 에 저장되는 아이콘 키(category.icon_key, 023) → lucide 아이콘.
 * 키는 lucide 컴포넌트 이름 그대로다. 카테고리를 만드는 UI 가 생기면 이 목록이 선택지가 된다.
 */
export const ICON_KEYS: Record<string, LucideIcon> = {
  Waves,
  Dumbbell,
  ShoppingBag,
  Puzzle,
  Gamepad2,
  Drama,
  PartyPopper,
  Leaf,
  Plane,
  Utensils,
  Fish,
  Soup,
  Beef,
  CookingPot,
  Coffee,
  Martini,
  Wheat,
  ChefHat,
  EggFried,
  Pin,
  Tag,
  Popcorn,
  Film,
  Music,
  Camera,
  Bike,
  Mountain,
  Tent,
  Ticket,
  Palette,
  BookOpen,
  Beer,
  Wine,
  IceCream,
  Cake,
  Pizza,
  Sandwich,
  Salad,
  Cookie,
  Croissant,
  Cherry,
  Heart,
  Star,
  Sparkles,
  Gift,
  Home,
  TreePine,
  Trophy,
  Hotel,
  Car,
}

/**
 * 화면용 아이콘 선택: icon_key(DB) → 카테고리명 매핑 → Tag 순으로 폴백한다.
 * icon_key 가 NULL 이거나 알 수 없는 값이어도 깨지지 않는다.
 */
export function getCategoryIcon(name: string, iconKey?: string | null): LucideIcon {
  if (iconKey && ICON_KEYS[iconKey]) return ICON_KEYS[iconKey]
  return CATEGORY_ICONS[name] ?? Tag
}
