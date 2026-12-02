import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { SettingsMenu } from '@/components/settings/SettingsMenu'
import { getSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

/**
 * 설정 화면 — 앱 설정이 한 곳에 쌓이는 자리. 항목은 카드 하나 안의 메뉴 목록이고, 줄을 누르면 하위 화면으로 간다.
 * 서버 조회 없이 세션 확인만 한다(캘린더 문구는 이 기기 저장값이라 목록이 클라이언트에서 읽는다).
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

        <div className="mt-5">
          <SettingsMenu />
        </div>
      </div>
    </main>
  )
}
