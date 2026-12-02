'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCalendarTitlePrefix } from '@/hooks/useCalendarTitlePrefix'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

const PREFIX_MAX_LENGTH = 20

/**
 * 캘린더 제목 문구 편집 하위 화면. 값은 이 기기 localStorage 에 동기로 저장돼 기다릴 것이 없다.
 * 저장 → 토스트 → 설정으로 이동(replace — 뒤로 가기가 편집 화면으로 되돌아오지 않게). 뒤로 가기(링크)는 저장 없이 돌아간다.
 * 여기서 정했다면 첫 캘린더 추가 때 안내 다이얼로그를 또 보여 줄 이유가 없어 markIntroSeen 도 부른다.
 */
export function CalendarTitleEditor() {
  const router = useRouter()
  const { prefix, setPrefix, markIntroSeen } = useCalendarTitlePrefix()
  // 저장값은 마운트 후 localStorage 에서 읽히므로(초기 빈 값) 사용자가 아직 입력하지 않았으면 저장값을 보여 준다.
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? prefix

  function save() {
    setPrefix(value)
    markIntroSeen()
    toast.success('수정되었습니다!')
    router.replace('/settings')
  }

  return (
    <section className={cn(styles.card, styles.detailCard, 'px-5 py-4 lg:px-6 lg:py-5')}>
      <label htmlFor="calendar-title-prefix" className={styles.fieldLabel}>
        캘린더 제목 문구
      </label>
      <Input
        id="calendar-title-prefix"
        type="text"
        autoComplete="off"
        maxLength={PREFIX_MAX_LENGTH}
        placeholder="예: [데이트] "
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            save()
          }
        }}
        className="mt-1.5"
      />
      <p className={cn('mt-1.5 text-xs', styles.sub)}>
        캘린더에 추가하는 일정 제목 앞에 붙어요. 최대 {PREFIX_MAX_LENGTH}자. 이 기기에만 저장돼요.
      </p>
      <div className="mt-3 flex justify-end">
        <Button
          type="button"
          onClick={save}
          className={cn(styles.detailPrimaryBtn, 'h-9 gap-1.5 px-4 text-white transition-colors hover:brightness-105')}
        >
          저장
        </Button>
      </div>
    </section>
  )
}
