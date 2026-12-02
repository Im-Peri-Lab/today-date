import { describe, it, expect } from 'vitest'
import { Waves, Pin, Tag, Dumbbell } from 'lucide-react'
import { CATEGORY_ICONS, ICON_KEYS, getCategoryIcon } from './categoryIcons'
import { CATEGORY_ICON_KEYS } from './categoryIconKeys'

describe('getCategoryIcon', () => {
  it('icon_key 가 있으면 이름보다 우선한다', () => {
    expect(getCategoryIcon('아무이름', 'Dumbbell')).toBe(Dumbbell)
  })
  it('icon_key 가 없거나 모르는 값이면 이름 매핑으로 폴백한다', () => {
    expect(getCategoryIcon('레저')).toBe(Waves)
    expect(getCategoryIcon('레저', null)).toBe(Waves)
    expect(getCategoryIcon('레저', 'NoSuchIcon')).toBe(Waves)
  })
  it('이름도 모르면 Tag', () => {
    expect(getCategoryIcon('새 카테고리', null)).toBe(Tag)
  })
  it('023 이 저장하는 icon_key 로 고른 아이콘이 기존 이름 매핑과 같다(화면 동일성)', () => {
    const seeded: Record<string, string> = {
      레저: 'Waves', 운동: 'Dumbbell', 쇼핑: 'ShoppingBag', 체험: 'Puzzle', 오락: 'Gamepad2',
      문화: 'Drama', 축제: 'PartyPopper', 자연: 'Leaf', 여행: 'Plane', 미분류: 'Pin',
      한식: 'Soup', 고기: 'Beef', 일식: 'Fish', 중식: 'CookingPot', 양식: 'Utensils',
      아시안: 'Wheat', 뷔페: 'ChefHat', 브런치: 'EggFried', 카페: 'Coffee', 바: 'Martini',
    }
    for (const [name, key] of Object.entries(seeded)) {
      expect(ICON_KEYS[key], key).toBe(CATEGORY_ICONS[name])
    }
    expect(ICON_KEYS.Pin).toBe(Pin)
  })
  it('서버 검증용 키 목록과 화면 매핑이 정확히 같다', () => {
    expect([...CATEGORY_ICON_KEYS].sort()).toEqual(Object.keys(ICON_KEYS).sort())
    expect(new Set(CATEGORY_ICON_KEYS).size).toBe(CATEGORY_ICON_KEYS.length)
  })
})
