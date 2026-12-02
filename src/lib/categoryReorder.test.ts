import { describe, it, expect } from 'vitest'
import { clampDragOffset, dragTargetIndex, moveId, pruneCategoryIds, rowShift } from './categoryReorder'

describe('dragTargetIndex', () => {
  it('행 높이의 절반을 넘기면 다음 칸으로 간다', () => {
    expect(dragTargetIndex(1, 19, 40, 5)).toBe(1)
    expect(dragTargetIndex(1, 21, 40, 5)).toBe(2)
    expect(dragTargetIndex(2, -61, 40, 5)).toBe(0)
  })
  it('목록 범위 안으로 고정한다', () => {
    expect(dragTargetIndex(1, -999, 40, 5)).toBe(0)
    expect(dragTargetIndex(1, 999, 40, 5)).toBe(4)
  })
  it('비정상 입력은 제자리', () => {
    expect(dragTargetIndex(2, 50, 0, 5)).toBe(2)
    expect(dragTargetIndex(0, 50, 40, 0)).toBe(0)
  })
})

describe('clampDragOffset', () => {
  it('끌리는 행이 목록 위·아래로 나가지 않는다', () => {
    expect(clampDragOffset(1, -500, 40, 5)).toBe(-40)
    expect(clampDragOffset(1, 500, 40, 5)).toBe(120)
    expect(clampDragOffset(1, 10, 40, 5)).toBe(10)
  })
})

describe('rowShift', () => {
  it('아래로 끌면 사이의 행이 위로 비킨다', () => {
    expect([0, 1, 2, 3, 4].map((i) => rowShift(i, 1, 3, 40))).toEqual([0, 0, -40, -40, 0])
  })
  it('위로 끌면 사이의 행이 아래로 비킨다', () => {
    expect([0, 1, 2, 3, 4].map((i) => rowShift(i, 3, 1, 40))).toEqual([0, 40, 40, 0, 0])
  })
  it('제자리면 아무도 비키지 않는다', () => {
    expect([0, 1, 2].map((i) => rowShift(i, 1, 1, 40))).toEqual([0, 0, 0])
  })
})

describe('moveId', () => {
  it('항목을 옮긴 새 배열을 준다', () => {
    expect(moveId(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveId(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
  })
  it('범위 밖·제자리는 같은 참조', () => {
    const ids = ['a', 'b']
    expect(moveId(ids, 0, 5)).toBe(ids)
    expect(moveId(ids, 1, 1)).toBe(ids)
    expect(moveId(ids, -1, 0)).toBe(ids)
  })
})

describe('pruneCategoryIds', () => {
  it('선택할 수 없는 id 를 걸러 낸다(삭제·숨김)', () => {
    expect(pruneCategoryIds(['a', 'gone', 'b'], ['a', 'b', 'c'])).toEqual(['a', 'b'])
    expect(pruneCategoryIds(['gone'], ['a'])).toEqual([])
  })
  it('모두 유효하면 같은 참조(불필요한 상태 갱신 방지)', () => {
    const ids = ['a', 'b']
    expect(pruneCategoryIds(ids, ['a', 'b', 'c'])).toBe(ids)
    expect(pruneCategoryIds([], [])).toEqual([])
  })
})
