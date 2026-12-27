import { sealData } from 'iron-session'
import type { SessionData } from '@/lib/auth/session'

/**
 * session_version 확인 결과를 세션 쿠키(봉인) 안에 기억하는 창.
 *
 * 미들웨어는 엣지에서 돌고(Next 14 의 미들웨어는 항상 Edge — node 런타임 지정 불가),
 * 엣지 인스턴스는 자주 새로 뜨므로 인스턴스 메모리 캐시(§ sessionVersionCache.ts, 15초)만으로는
 * 한동안 쉬었다 연 첫 이동이 거의 매번 서울 Supabase 왕복(해외 경유 0.1~1초)을 탔다.
 * 그래서 "마지막으로 DB 에서 일치를 확인한 시각"을 봉인 쿠키에 넣고, 이 창 안이면 DB 를 건너뛴다.
 *
 * 의도된 트레이드오프: 패스코드 재설정·계정 삭제 후 다른 기기의 옛 세션이 최대 12시간
 * 유효하게 남는다(이전 창은 5분, 그 전에는 인스턴스당 최대 15초).
 *
 * 12시간인 이유: 2인 앱이라 재접속 간격이 대개 15분을 넘고, 5분 창에서는 쉬었다 연 첫 이동이
 * 거의 매번 엣지 → Supabase 콜드 조회(실측 0.77~0.84초, 보류 28)를 탔다. 하루 안 재접속 대부분을
 * 덮으면서, 재설정 후 옛 세션이 남는 시간은 반나절 안으로 둔다.
 *
 * 위변조: 확인 시각은 iron-session 봉인 안에만 있다 — 별도의 비서명 쿠키를 두지 않는다.
 */
export const SESSION_CHECK_WINDOW_MS = 12 * 60 * 60 * 1000

/** iron-session 이 쿠키 Max-Age 를 봉인 TTL 보다 짧게 잡는 여유(iron-session computeCookieMaxAge). */
const COOKIE_MAX_AGE_SKEW_SEC = 60

/**
 * 마지막 DB 확인 시각이 창 안인가. 숫자가 아니거나 미래 시각(시계 어긋남)이면 창 밖으로 본다 —
 * 애매하면 DB 로 확인하는 쪽(기존 동작)으로 떨어진다.
 */
export function isWithinCheckWindow(checkedAt: unknown, now: number): boolean {
  if (typeof checkedAt !== 'number' || !Number.isFinite(checkedAt)) return false
  if (checkedAt > now) return false
  return now - checkedAt < SESSION_CHECK_WINDOW_MS
}

/**
 * 봉인 문자열에 박힌 만료 시각(ms). Iron 토큰 형식
 * `Fe26.2*<passwordId>*<salt>*<iv>*<encrypted>*<expiration>*<hmacSalt>*<hmac>` 뒤에
 * iron-session 의 `~<버전>` 이 붙는다. expiration 은 HMAC 대상이므로, unseal 에 성공한
 * 봉인에서 읽은 값은 위조되지 않았다. 형식이 다르거나 만료가 없으면 null.
 */
export function sealExpiresAt(seal: string): number | null {
  const token = seal.split('~')[0]
  const parts = token.split('*')
  if (parts.length !== 8 || parts[0] !== 'Fe26.2') return null
  const expiration = parts[5]
  if (!/^\d+$/.test(expiration)) return null
  return Number.parseInt(expiration, 10)
}

export type ResealedSessionCookie = {
  value: string
  /** 쿠키 Max-Age(초). 원래 쿠키의 만료 시각을 넘지 않는다. */
  maxAge: number
}

/**
 * 확인 시각만 바꿔 다시 봉인한다. 세션 수명은 늘리지 않는다:
 *   - 새 봉인의 TTL = 원래 봉인의 남은 시간(초, 내림) − 1초 → 새 봉인 만료 ≤ 원래 봉인 만료
 *   - 쿠키 Max-Age = 그 TTL − 60초(iron-session 과 같은 여유) → 쿠키 만료 ≤ 원래 쿠키 만료
 * 원래 만료를 읽을 수 없거나 남은 시간이 여유보다 짧으면 null(재봉인하지 않음 — 기존 동작 유지).
 */
export async function resealWithCheckedAt(
  session: SessionData,
  originalSeal: string,
  checkedAt: number,
  password: string,
  now: number
): Promise<ResealedSessionCookie | null> {
  const expiresAt = sealExpiresAt(originalSeal)
  if (expiresAt === null) return null

  // 1초를 더 뺀다 — sealData 는 자기 호출 시각(now 이후)에 TTL 을 더하므로, 그 사이 경과분이
  // 원래 만료를 넘기지 않게 한다.
  const ttl = Math.floor((expiresAt - now) / 1000) - 1
  const maxAge = ttl - COOKIE_MAX_AGE_SKEW_SEC
  if (maxAge <= 0) return null

  const value = await sealData({ ...session, sessionCheckedAt: checkedAt }, { password, ttl })
  return { value, maxAge }
}
