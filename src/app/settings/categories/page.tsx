import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { CategoryManager } from '@/components/settings/CategoryManager'
import { getSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

/** 카테고리 관리 — 우리 커플의 액티비티·다이닝 카테고리를 직접 바꾼다. 데이터는 클라이언트가 API 로 읽는다. */
export default async function CategorySettingsPage() {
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

        <h1 className={cn('mt-4', styles.pageTitle)}>카테고리 관리</h1>
        <p className={styles.pageSubtitle}>우리 커플에 맞게 카테고리를 바꿔요 · 파트너와 함께 써요</p>

        <div className="mt-5">
          <CategoryManager />
        </div>
      </div>
    </main>
  )
}
