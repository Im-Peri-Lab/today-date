/**
 * 다이얼로그·바텀시트 ↔ 브라우저 history 연동(공용 `Dialog` 계층 전용).
 *
 * 왜: 다이얼로그가 열려도 history 항목이 없으면 Android 뒤로가기·iOS 스와이프가 곧바로 이전 화면으로
 * 이동한다. 열릴 때 같은 URL의 항목을 하나 쌓고(`pushState`, URL 인자 없음 → Next 라우터 재조회 없음),
 * 뒤로가기(popstate)로 그 항목이 빠지면 다이얼로그만 닫는다.
 *
 * 규칙
 * - 항목 표식: `history.state[DIALOG_KEY] = 깊이(1부터)`. 중첩 다이얼로그는 깊이로 구분한다.
 * - X·취소·바깥 탭 등 다른 경로로 닫히면, 내 항목이 맨 위일 때만 `history.back()` 으로 걷어낸다
 *   (빈 기록이 남아 뒤로가기를 두 번 눌러야 하는 현상 방지).
 * - 다이얼로그 항목 위에서 다른 URL 로 push(삭제 후 목록 이동 등) → replace 로 바꿔 다이얼로그 항목을
 *   대체한다. 이동 후 뒤로가기 1회에 원래 화면으로 돌아간다.
 * - 같은 URL 의 replaceState(Next 내부 트리 갱신, 목록 필터 URL 동기화 등)는 표식을 유지한다.
 * - back() 이 아직 처리되지 않은 사이 새 다이얼로그가 열리면, popstate 를 기다렸다가 push 한다
 *   (먼저 push 하면 늦게 도착한 back 이 새 항목을 빼버린다).
 */

export const DIALOG_KEY = '__tdDialog'

type HistoryState = Record<string, unknown> | null | undefined

export function dialogDepthOf(state: HistoryState): number {
  const v = state?.[DIALOG_KEY]
  return typeof v === 'number' ? v : 0
}

export function currentDialogDepth(): number {
  return dialogDepthOf(window.history.state as HistoryState)
}

function sameHref(url: string | URL | null | undefined): boolean {
  if (url == null) return true
  try {
    return new URL(url, window.location.href).href === window.location.href
  } catch {
    return false
  }
}

/* ── 대기 중인 back() 추적 ── */

let pendingBacks = 0
let settleQueue: Array<() => void> = []
let settleTimer: ReturnType<typeof setTimeout> | null = null
let installed = false

function flushSettled() {
  pendingBacks = 0
  if (settleTimer) {
    clearTimeout(settleTimer)
    settleTimer = null
  }
  const queue = settleQueue
  settleQueue = []
  queue.forEach((fn) => fn())
}

function onGlobalPopState() {
  if (pendingBacks > 0) {
    pendingBacks -= 1
    if (pendingBacks === 0) flushSettled()
  }
}

/** pushState/replaceState 패치 + 전역 popstate 리스너. 처음 다이얼로그가 열릴 때 1회 설치. */
export function installDialogHistory() {
  if (installed || typeof window === 'undefined') return
  installed = true

  const h = window.history
  const origPush = h.pushState
  const origReplace = h.replaceState

  h.pushState = function pushState(data: unknown, unused: string, url?: string | URL | null) {
    const top = currentDialogDepth()
    const isDialogPush = dialogDepthOf(data as HistoryState) > 0
    // 다이얼로그 항목 위에서의 화면 이동 → 다이얼로그 항목을 대체(replace)
    if (top > 0 && !isDialogPush && !sameHref(url)) {
      return window.history.replaceState(data, unused, url)
    }
    return origPush.call(h, data, unused, url)
  }

  h.replaceState = function replaceState(data: unknown, unused: string, url?: string | URL | null) {
    const top = currentDialogDepth()
    if (top > 0 && dialogDepthOf(data as HistoryState) === 0 && sameHref(url)) {
      // 같은 URL 갱신이면 다이얼로그 표식 유지
      data = { ...((data as Record<string, unknown> | null) ?? {}), [DIALOG_KEY]: top }
    }
    return origReplace.call(h, data, unused, url)
  }

  window.addEventListener('popstate', onGlobalPopState)
}

/** 대기 중인 back() 이 모두 처리된 뒤 실행(없으면 즉시). */
export function whenHistorySettled(fn: () => void) {
  if (pendingBacks === 0) {
    fn()
    return
  }
  settleQueue.push(fn)
}

/** 다이얼로그 항목을 쌓고 그 깊이를 돌려준다. */
export function pushDialogEntry(): number {
  const depth = currentDialogDepth() + 1
  window.history.pushState({ [DIALOG_KEY]: depth }, '')
  return depth
}

/** 내 항목이 아직 맨 위면 back() 으로 걷어낸다. 화면 이동으로 이미 대체됐으면 아무것도 하지 않는다. */
export function popDialogEntry(depth: number, href: string) {
  if (currentDialogDepth() !== depth || window.location.href !== href) return
  pendingBacks += 1
  // popstate 가 오지 않는 예외 상황(브라우저 제약 등)에서도 대기열이 막히지 않게 한다.
  if (!settleTimer) settleTimer = setTimeout(flushSettled, 600)
  window.history.back()
}

/** 테스트 전용: 모듈 상태 초기화 */
export function __resetDialogHistoryForTest() {
  pendingBacks = 0
  settleQueue = []
  if (settleTimer) clearTimeout(settleTimer)
  settleTimer = null
}
