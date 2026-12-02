import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { CalendarTitleEditor } from '@/components/settings/CalendarTitleEditor'
import { getSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

/** 캘린더 제목 문구 — 이 기기(브라우저)에 저장되는 값이라 서버 조회 없이 세션 확인만 한다. */
export default async function CalendarTitleSettingsPage() {
  const session = await getSession()
  if (!session.authenticated || !session.couple_id) redirect('/lock')

  return (
    <main className={styles.page}>
      <div className="mx-auto w-full max-w-lg px-5 pb-16 pt-6 lg:pt-10">
        <TopBar>
          <Link href="/settings" className={styles.backLink}>
            <ArrowLeft className="h-4 w-4" />
            설정으로
          </Link>
        </TopBar>

        <h1 className={cn('mt-4', styles.pageTitle)}>캘린더 제목 문구</h1>
        <p className={styles.pageSubtitle}>일정 제목 앞에 붙일 문구예요 · 이 기기에만 적용돼요</p>

        <div className="mt-5">
          <CalendarTitleEditor />
        </div>
      </div>
    </main>
  )
}
