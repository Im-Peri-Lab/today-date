import { beforeEach, describe, expect, it } from 'vitest'
import {
  __resetDialogHistoryForTest,
  currentDialogDepth,
  installDialogHistory,
  popDialogEntry,
  pushDialogEntry,
  whenHistorySettled,
} from './dialogHistory'

function waitPop() {
  return new Promise<void>((resolve) => {
    window.addEventListener('popstate', () => setTimeout(resolve, 0), { once: true })
  })
}

describe('dialogHistory', () => {
  beforeEach(() => {
    __resetDialogHistoryForTest()
    installDialogHistory()
    window.history.replaceState(null, '', '/__reset')
    window.history.replaceState(null, '', '/activities/1')
  })

  it('열면 같은 URL 항목을 쌓고, 닫으면 걷어낸다', async () => {
    const before = window.history.length
    const depth = pushDialogEntry()
    expect(depth).toBe(1)
    expect(window.history.length).toBe(before + 1)
    expect(window.location.pathname).toBe('/activities/1')
    expect(currentDialogDepth()).toBe(1)

    const popped = waitPop()
    popDialogEntry(depth, window.location.href)
    await popped
    expect(currentDialogDepth()).toBe(0)
    expect(window.location.pathname).toBe('/activities/1')
  })

  it('다이얼로그 항목 위의 화면 이동은 replace 로 바뀐다', () => {
    pushDialogEntry()
    const len = window.history.length
    window.history.pushState({ __NA: true }, '', '/list')
    expect(window.history.length).toBe(len)
    expect(window.location.pathname).toBe('/list')
    expect(currentDialogDepth()).toBe(0)
    // 이동으로 대체된 뒤에는 닫기 처리가 back() 하지 않는다
    popDialogEntry(1, 'http://localhost:3000/activities/1')
    expect(window.location.pathname).toBe('/list')
  })

  it('같은 URL 의 replaceState 는 표식을 유지한다', () => {
    pushDialogEntry()
    window.history.replaceState({ __NA: true }, '', window.location.href)
    expect(currentDialogDepth()).toBe(1)
    window.history.replaceState(null, '')
    expect(currentDialogDepth()).toBe(1)
  })

  it('back() 처리 전에 열린 다이얼로그는 popstate 이후에 push 한다', async () => {
    const depth = pushDialogEntry()
    const popped = waitPop()
    popDialogEntry(depth, window.location.href)
    let pushedDepth = 0
    whenHistorySettled(() => {
      pushedDepth = pushDialogEntry()
    })
    expect(pushedDepth).toBe(0)
    await popped
    expect(pushedDepth).toBe(1)
    expect(currentDialogDepth()).toBe(1)
  })

  it('중첩: 안쪽만 깊이가 더 깊다', () => {
    expect(pushDialogEntry()).toBe(1)
    expect(pushDialogEntry()).toBe(2)
  })
})
