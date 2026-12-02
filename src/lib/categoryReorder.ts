/**
 * 카테고리 드래그 정렬의 계산 부분 — 화면(포인터 이벤트)과 분리해 단위 테스트한다.
 * 행 높이가 모두 같다고 보고(한 줄 행) 끌린 거리로 놓일 위치를 정한다.
 */

/** 끌린 거리(dy, px)로 놓일 인덱스. 목록 범위 안으로 고정한다. */
export function dragTargetIndex(fromIndex: number, dy: number, rowHeight: number, count: number): number {
  if (count <= 0 || rowHeight <= 0) return fromIndex
  const target = fromIndex + Math.round(dy / rowHeight)
  return Math.min(Math.max(target, 0), count - 1)
}

/** 끌리는 행이 목록 밖으로 나가지 않도록 dy 를 제한한다. */
export function clampDragOffset(fromIndex: number, dy: number, rowHeight: number, count: number): number {
  const min = -fromIndex * rowHeight
  const max = (count - 1 - fromIndex) * rowHeight
  return Math.min(Math.max(dy, min), max)
}

/** 끌리는 동안 다른 행이 비켜 서는 거리(px). 끌린 행 자신은 0 — 별도로 dy 를 적용한다. */
export function rowShift(index: number, fromIndex: number, targetIndex: number, rowHeight: number): number {
  if (index === fromIndex) return 0
  if (fromIndex < targetIndex && index > fromIndex && index <= targetIndex) return -rowHeight
  if (fromIndex > targetIndex && index >= targetIndex && index < fromIndex) return rowHeight
  return 0
}

/** ids 에서 from 번째를 to 번째로 옮긴 새 배열. 범위를 벗어나면 원본 그대로(같은 참조). */
export function moveId(ids: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return ids
  const next = [...ids]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

/** URL 필터의 category_id 중 지금 고를 수 있는 카테고리(삭제·숨김 제외)만 남긴다. 바뀐 게 없으면 같은 참조. */
export function pruneCategoryIds(ids: string[], selectableIds: Iterable<string>): string[] {
  const valid = new Set(selectableIds)
  return ids.every((id) => valid.has(id)) ? ids : ids.filter((id) => valid.has(id))
}
