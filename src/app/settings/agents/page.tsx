import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { AgentTokenManager } from '@/components/settings/AgentTokenManager'
import { getSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

/** AI 연결 — 외부 AI 에이전트가 쓸 토큰을 발급·폐기한다. 데이터는 클라이언트가 API 로 읽는다. */
export default async function AgentSettingsPage() {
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

        <h1 className={cn('mt-4', styles.pageTitle)}>AI 연결</h1>
        <p className={styles.pageSubtitle}>AI가 데이트 후보를 넣어요 · 파트너와 함께 써요</p>

        <div className="mt-5">
          <AgentTokenManager />
        </div>
      </div>
    </main>
  )
}
