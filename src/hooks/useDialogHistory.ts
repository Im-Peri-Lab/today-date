'use client'

import { useEffect, useRef, useState } from 'react'
import {
  currentDialogDepth,
  installDialogHistory,
  popDialogEntry,
  pushDialogEntry,
  whenHistorySettled,
} from '@/lib/dialogHistory'

/**
 * 열린 동안 history 항목을 하나 유지해, 뒤로가기(Android 버튼·제스처, iOS 스와이프) 1회에
 * 다이얼로그만 닫히게 한다. 공용 `Dialog`(src/components/ui/dialog.tsx)에서만 호출한다 — 규칙은
 * src/lib/dialogHistory.ts 참고.
 *
 * `requestClose` 가 닫기를 거절하면(저장 중 잠금 등) 항목을 다시 쌓아 다음 뒤로가기도 막는다.
 */
export function useDialogHistory(open: boolean, requestClose: () => void) {
  const closeRef = useRef(requestClose)
  closeRef.current = requestClose
  // 뒤로가기로 항목이 빠질 때마다 증가 → 여전히 열려 있으면 effect 가 항목을 다시 쌓는다.
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    if (!open) return
    installDialogHistory()

    let disposed = false
    let entry: { depth: number; href: string } | null = null

    function onPopState() {
      if (!entry || currentDialogDepth() >= entry.depth) return
      entry = null
      window.removeEventListener('popstate', onPopState)
      closeRef.current()
      setGeneration((g) => g + 1)
    }

    whenHistorySettled(() => {
      if (disposed) return
      const depth = pushDialogEntry()
      entry = { depth, href: window.location.href }
      window.addEventListener('popstate', onPopState)
    })

    return () => {
      disposed = true
      window.removeEventListener('popstate', onPopState)
      if (entry) popDialogEntry(entry.depth, entry.href)
    }
  }, [open, generation])
}
