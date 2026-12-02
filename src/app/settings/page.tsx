import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ChevronRight, Tags } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { CalendarTitlePrefixBlock } from '@/components/settings/CalendarTitlePrefixBlock'
import { getSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

/**
 * 설정 화면 — 앱 설정이 한 곳에 쌓이는 자리. 항목은 카드 하나씩 위에서 아래로 추가한다.
 * 캘린더 문구는 이 기기(브라우저)에 저장되는 값이라 서버 조회가 없고, 세션 확인만 한다. 카테고리는 하위 화면에서 API 로 다룬다.
 */
export default async function SettingsPage() {
  const session = await getSession()
  if (!session.authenticated || !session.couple_id) redirect('/lock')

  return (
    <main className={styles.page}>
      <div className="mx-auto w-full max-w-lg px-5 pb-16 pt-6 lg:pt-10">
        <TopBar>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft className="h-4 w-4" />
            홈으로
          </Link>
        </TopBar>

        <h1 className={cn('mt-4', styles.pageTitle)}>설정</h1>
        <p className={styles.pageSubtitle}>앱 설정을 한 곳에서 관리해요</p>

        <div className="mt-5 space-y-4">
          <CalendarTitlePrefixBlock />
          <Link
            href="/settings/categories"
            className={cn(
              styles.card,
              styles.detailCard,
              styles.cardInteractive,
              'flex items-center gap-3 px-5 py-4 lg:px-6 lg:py-5'
            )}
          >
            <Tags className={cn('h-5 w-5 shrink-0', styles.accent)} />
            <div className="min-w-0 flex-1">
              <p className={styles.cardTitleSm}>카테고리 관리</p>
              <p className={styles.previewMetaText}>추가·이름·아이콘·순서·숨김·삭제</p>
            </div>
            <ChevronRight className={cn('h-4 w-4 shrink-0', styles.faint)} />
          </Link>
        </div>
      </div>
    </main>
  )
}
