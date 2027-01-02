'use client'

import Link from 'next/link'
import { Bot, CalendarDays, ChevronRight, Tags, type LucideIcon } from 'lucide-react'
import { useCalendarTitlePrefix } from '@/hooks/useCalendarTitlePrefix'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

interface MenuItem {
  href: string
  icon: LucideIcon
  title: string
  description: string
  /** 설명이 "없음" 표시(옅은 색)인지 */
  muted?: boolean
}

/**
 * 설정 메뉴 — 항목은 모두 "줄을 누르면 하위 화면" 한 가지 방식. 카드 하나 안에 줄 구분선으로 묶는다.
 * 항목을 늘릴 땐 아래 items 에 한 줄 추가한다. 캘린더 제목 문구는 이 기기 localStorage 값이라 설명 자리에 현재 값을 보인다.
 */
export function SettingsMenu() {
  const { prefix } = useCalendarTitlePrefix()
  const hasPrefix = prefix.trim() !== ''

  const items: MenuItem[] = [
    {
      href: '/settings/calendar-title',
      icon: CalendarDays,
      title: '캘린더 제목 문구',
      description: hasPrefix ? prefix : '설정 안 함',
      muted: !hasPrefix,
    },
    {
      href: '/settings/categories',
      icon: Tags,
      title: '카테고리 관리',
      description: '추가·이름·아이콘·순서·숨김·삭제',
    },
    {
      href: '/settings/agents',
      icon: Bot,
      title: 'AI 연결',
      description: 'AI 에이전트 토큰 발급·폐기',
    },
  ]

  return (
    <section className={cn(styles.card, styles.detailCard, 'overflow-hidden')}>
      <ul>
        {items.map((item, i) => (
          <li key={item.href} className={i > 0 ? styles.divider : undefined}>
            <Link href={item.href} className={cn(styles.menuRow, 'flex items-center gap-3 px-5 py-4 lg:px-6')}>
              <item.icon className={cn('h-5 w-5 shrink-0', styles.accent)} />
              <div className="min-w-0 flex-1">
                <p className={styles.cardTitleSm}>{item.title}</p>
                <p className={cn('truncate whitespace-pre', styles.previewMetaText, item.muted && styles.faint)}>
                  {item.description}
                </p>
              </div>
              <ChevronRight className={cn('h-4 w-4 shrink-0', styles.faint)} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
