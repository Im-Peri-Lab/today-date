import { NextResponse } from 'next/server'
import { getSupabaseClient } from '@/lib/supabase/client'
import type { CoupleRow } from '@/lib/auth/couple'
import { verifyPasscode } from '@/lib/auth/passcode'

const MAX_ATTEMPTS = 5
const LOCK_MINUTES = 10

/**
 * 커플 패스코드 확인 — 잠금해제(/api/auth/unlock)와 AI 연결 토큰 발급(/api/agent-tokens)이 공유한다.
 *
 * 실패 횟수와 잠금은 couples 행 하나에 쌓인다. 두 입구가 카운터를 나눠 가지면 한쪽이 잠겨도
 * 다른 쪽에서 계속 대입할 수 있으므로 규칙도 값도 여기 한 곳에만 둔다.
 */
export async function checkCouplePasscode(
  couple: CoupleRow,
  passcode: string
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  if (!couple.passcode_hash) {
    return {
      ok: false,
      response: NextResponse.json({ error: '앱 설정이 완료되지 않았습니다.' }, { status: 403 }),
    }
  }

  if (couple.locked_until && new Date(couple.locked_until) > new Date()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: '잠시 후 다시 시도하세요.', locked: true, lockedUntil: couple.locked_until },
        { status: 423 }
      ),
    }
  }

  const supabase = getSupabaseClient()

  if (!(await verifyPasscode(passcode, couple.passcode_hash))) {
    const newAttempts = (couple.failed_attempts ?? 0) + 1
    const shouldLock = newAttempts >= MAX_ATTEMPTS
    const lockedUntil = shouldLock
      ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString()
      : null

    await supabase
      .from('couples')
      .update({ failed_attempts: newAttempts, locked_until: lockedUntil })
      .eq('id', couple.id)

    return {
      ok: false,
      response: NextResponse.json(
        {
          error: shouldLock
            ? `${LOCK_MINUTES}분간 잠깁니다.`
            : `패스코드가 틀렸습니다. (${MAX_ATTEMPTS - newAttempts}회 남음)`,
          locked: shouldLock,
          lockedUntil,
          remainingAttempts: Math.max(0, MAX_ATTEMPTS - newAttempts),
        },
        { status: 401 }
      ),
    }
  }

  await supabase
    .from('couples')
    .update({ failed_attempts: 0, locked_until: null })
    .eq('id', couple.id)

  return { ok: true }
}
