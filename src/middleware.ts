import { NextRequest, NextResponse } from 'next/server'
import { unsealData } from 'iron-session'
import { getWorkspaceStatus, WorkspaceState } from '@/lib/auth/couple'
import { checkSessionVersion, type SessionVersionCheck } from '@/lib/auth/sessionVersionCache'
import { isWithinCheckWindow, resealWithCheckedAt } from '@/lib/auth/sessionCheckWindow'
import { sessionOptions, SessionData } from '@/lib/auth/session'
import { APP_READY_COOKIE } from '@/lib/auth/appReady'
import { ServerTiming } from '@/lib/diag/serverTiming'

// /setup, /api/auth/setup/* 는 미설정 상태에서도 접근 가능
const SETUP_PREFIXES = ['/setup', '/api/auth/setup']

// 잠금 화면 관련 경로: 설정 완료 후에도 세션 없이 접근 가능
//
// /invite 는 파트너 초대 링크(/invite?token=...)다. 초대받은 사람은 아직 users 행도
// 세션도 없으므로 반드시 인증 전에 열려야 한다. 토큰 검증과 수락 처리는 그 라우트
// 핸들러가 직접 한다(src/app/invite/route.ts) — 미들웨어는 통과만 시킨다.
const OPEN_PREFIXES = ['/lock', '/forgot', '/reset', '/invite', '/api/auth/']

const SESSION_COOKIE = 'today-date-session'

/**
 * 확인 시각을 갱신(재봉인·Set-Cookie)해도 되는 요청. 세션 쿠키를 스스로 바꾸는 라우트
 * (DELETE /api/account 의 session.destroy 등)는 GET 이 아니므로, 미들웨어의 Set-Cookie 가
 * 그 응답의 쿠키 삭제와 겹쳐 세션을 되살리는 일이 없다.
 */
function canRefreshCheckedAt(method: string) {
  return method === 'GET' || method === 'HEAD'
}

/**
 * 세션을 신뢰할 수 없을 때: API 는 401, 화면은 /lock 으로 보내고 쿠키를 지운다.
 *
 * app-ready 도 함께 지운다. 잠금해제가 이 캐시를 심게 되면서(§ lib/auth/appReady.ts)
 * 한 계정의 여러 기기가 쿠키를 갖는다 — 한 기기에서 계정을 지우면 다른 기기는 커플 행이
 * 사라져 여기로 오는데, 캐시가 남아 있으면 /setup 이 홈으로 되돌려져 그 기기에서는
 * 재가입을 시작할 수 없다. 캐시를 지우는 것은 언제나 안전하다(다음 요청에서 DB 로 재판정,
 * 다시 로그인하면 unlock 이 다시 심는다).
 */
function expireSession(req: NextRequest, pathname: string, message: string) {
  const res = pathname.startsWith('/api/')
    ? NextResponse.json({ error: message }, { status: 401 })
    : NextResponse.redirect(new URL('/lock', req.url))
  res.cookies.delete(SESSION_COOKIE)
  res.cookies.delete(APP_READY_COOKIE)
  return res
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // 정적 파일 통과
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.includes('.')
  ) {
    return NextResponse.next()
  }

  // [진단 전용 — diag/home-coldstart-timing, 머지 금지] 원래 로직(handle)을 그대로 돌리고
  // 응답(통과·리다이렉트·401)에 mw-* 구간 Server-Timing 을 붙인다. 엣지 인스턴스 첫 실행 여부도 남긴다.
  const st = new ServerTiming('mw')
  if (mwFirstRun) {
    st.add('cold', 0)
    mwFirstRun = false
  }
  const res = await handle(req, st)
  st.total()
  return st.apply(res)
}

let mwFirstRun = true

async function handle(req: NextRequest, st: ServerTiming) {
  const { pathname } = req.nextUrl

  // 워크스페이스 상태 확인 (app-ready 쿠키 캐싱 — 있으면 DB 조회를 건너뛴다)
  const appReadyCookie = req.cookies.get(APP_READY_COOKIE)?.value
  let isSetupComplete = appReadyCookie === '1'
  let state: WorkspaceState | null = null

  if (!isSetupComplete) {
    // couples/users 에서 직접 확인 (app_config 는 더 이상 읽지 않는다)
    try {
      const status = await st.time('workspace', () => getWorkspaceStatus())
      state = status.state
      isSetupComplete = status.setupComplete
    } catch {
      // DB 접근 실패 시 setup 화면으로
      state = null
      isSetupComplete = false
    }
  }

  // ── setup 미완료 ──
  if (!isSetupComplete) {
    // 여기서 관측되는 상태는 NONE(커플 자체가 없음) 또는
    // SOLO(커플과 본인 행은 있으나 이메일 미인증 또는 패스코드 미설정)뿐이다.
    // PAIRED 는 초대가 성립한 뒤에만 도달하므로 설정 미완료로 관측될 수 없다 —
    // 관측됐다면 couples/users 데이터가 어긋난 것이므로 흔적을 남긴다.
    if (state === 'PAIRED') {
      console.warn('[middleware] PAIRED 상태인데 설정이 미완료입니다 — couples/users 데이터 점검 필요')
    }

    const isAllowed = SETUP_PREFIXES.some((p) => pathname.startsWith(p))
    if (!isAllowed) {
      return NextResponse.redirect(new URL('/setup', req.url))
    }
    return NextResponse.next()
  }

  // ── setup 완료 ──

  // /setup 접근 차단 → 홈으로
  if (pathname.startsWith('/setup')) {
    return NextResponse.redirect(new URL('/', req.url))
  }

  // 잠금/인증 관련 경로는 세션 없이도 통과
  if (OPEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next()
  }

  // 보호 경로: 세션 검증
  //
  // SOLO 와 PAIRED 를 여기서 구분하지 않는다 — 인증 상태(패스코드·잠금·session_version)는
  // 커플 단위이고 데이터도 커플 단위로 공유되므로, 세션이 유효하면 두 파트너는 완전히
  // 동등하다. 파트너를 구분해야 하는 유일한 지점은 초대 수락 직후의 첫 세션 발급이며,
  // 그건 미들웨어가 아니라 /api/auth/unlock 이 pending-user 쿠키로 처리한다.
  const rawCookie = req.cookies.get(SESSION_COOKIE)?.value

  if (!rawCookie) {
    return pathname.startsWith('/api/')
      ? NextResponse.json({ error: '인증이 필요합니다.' }, { status: 401 })
      : NextResponse.redirect(new URL('/lock', req.url))
  }

  try {
    const session = await st.time('unseal', () =>
      unsealData<SessionData>(rawCookie, {
        password: sessionOptions.password as string,
      })
    )

    if (!session.authenticated) {
      return pathname.startsWith('/api/')
        ? NextResponse.json({ error: '인증이 필요합니다.' }, { status: 401 })
        : NextResponse.redirect(new URL('/lock', req.url))
    }

    // couple_id 없는 세션은 app_config 시절에 발급된 쿠키다. 어느 커플의 인증 상태로
    // 검증해야 할지 알 수 없으므로 통과시키지 않고 만료로 처리한다(재로그인 1회 필요).
    if (!session.couple_id) {
      return expireSession(req, pathname, '세션이 만료되었습니다.')
    }

    // session_version 검증 (패스코드 리셋 후 세션 무효화)
    if (session.sessionVersion !== undefined) {
      // 마지막 DB 확인 후 창(5분) 안이면 DB 를 건너뛴다(§ lib/auth/sessionCheckWindow.ts).
      // 확인 시각은 봉인 쿠키 안에 있으므로 위조할 수 없다.
      if (isWithinCheckWindow(session.sessionCheckedAt, Date.now())) {
        st.add('sv-window', 0)
        return NextResponse.next()
      }

      let check: SessionVersionCheck | null = null
      try {
        // 15초 TTL 인메모리 캐시를 거친다(§ lib/auth/sessionVersionCache.ts).
        // 커플 행이 사라졌거나 버전이 다르면 false — 그 세션은 무효다.
        const coupleId = session.couple_id
        const version = session.sessionVersion
        check = await st.time('sv-check', () => checkSessionVersion(coupleId, version), { counted: true })
      } catch {
        // 조회 자체가 실패한 것은 세션이 무효라는 근거가 아니다 —
        // 일시적 DB 장애로 로그인된 기기가 전부 튕기지 않도록 통과시킨다(전환 이전과 동일).
        // 확인 시각은 갱신하지 않는다 — 다음 요청에서 다시 DB 로 확인한다.
      }
      if (check && !check.current) {
        return expireSession(req, pathname, '세션이 만료되었습니다.')
      }

      const res = NextResponse.next()
      if (check && canRefreshCheckedAt(req.method)) {
        try {
          const resealed = await resealWithCheckedAt(
            session,
            rawCookie,
            check.checkedAt,
            sessionOptions.password as string,
            Date.now()
          )
          if (resealed) {
            res.cookies.set(SESSION_COOKIE, resealed.value, {
              httpOnly: true,
              secure: true,
              sameSite: 'lax',
              path: '/',
              ...sessionOptions.cookieOptions,
              maxAge: resealed.maxAge,
            })
          }
        } catch {
          // 재봉인 실패는 이번 요청의 인증 판정과 무관하다 — 쿠키를 그대로 두고 통과(다음 요청에서 DB 확인).
        }
      }
      return res
    }

    return NextResponse.next()
  } catch {
    // 쿠키 복호화 실패 → 세션 만료 처리
    return expireSession(req, pathname, '세션이 만료되었습니다.')
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
