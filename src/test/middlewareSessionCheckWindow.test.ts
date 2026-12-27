// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { sealData, unsealData } from 'iron-session'
import {
  SESSION_CHECK_WINDOW_MS,
  isWithinCheckWindow,
  resealWithCheckedAt,
  sealExpiresAt,
} from '@/lib/auth/sessionCheckWindow'
import type { SessionData } from '@/lib/auth/session'

/**
 * session_version 확인 결과를 봉인 쿠키에 기억하는 창(§ lib/auth/sessionCheckWindow.ts).
 *   1. 마지막 DB 확인 후 창(12시간) 안이면 미들웨어는 DB 를 조회하지 않는다.
 *   2. 창이 지나면 DB 로 1회 확인하고, 일치하면 확인 시각만 갱신해 재봉인한다.
 *   3. 불일치면 기존대로 만료, 조회 실패면 기존대로 통과(fail-open)하되 시각은 갱신하지 않는다.
 *   4. 재봉인은 세션 만료(봉인 TTL·쿠키 Max-Age)를 늘리지 않는다.
 */

const checkSessionVersion = vi.fn()

vi.mock('@/lib/auth/couple', () => ({
  getWorkspaceStatus: async () => ({ state: 'PAIRED', setupComplete: true }),
}))
vi.mock('@/lib/auth/sessionVersionCache', () => ({
  checkSessionVersion: (...args: unknown[]) => checkSessionVersion(...args),
}))
const PASSWORD = 'x'.repeat(32)
vi.mock('@/lib/auth/session', () => ({
  sessionOptions: {
    password: 'x'.repeat(32),
    cookieOptions: { httpOnly: true, secure: false, sameSite: 'lax' },
  },
}))

import { middleware } from '@/middleware'

const NOW = Date.UTC(2026, 11, 3, 12, 0, 0)
const SESSION_TTL_SEC = 30 * 24 * 60 * 60

const baseSession: SessionData = {
  authenticated: true,
  lastVerifiedAt: NOW - 60_000,
  sessionVersion: 3,
  user_id: 'u1',
  couple_id: 'c1',
}

async function seal(data: Partial<SessionData>, ttl = SESSION_TTL_SEC) {
  return sealData({ ...baseSession, ...data }, { password: PASSWORD, ttl })
}

function req(path: string, sessionCookie: string, method = 'GET') {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: { cookie: `app-ready=1; today-date-session=${sessionCookie}` },
  })
}

function sessionSetCookie(res: Response): string | undefined {
  return res.headers.getSetCookie().find((c) => c.startsWith('today-date-session='))
}

function cookieValue(setCookie: string) {
  return decodeURIComponent(setCookie.split(';')[0].slice('today-date-session='.length))
}

function cookieMaxAge(setCookie: string) {
  const m = /Max-Age=(\d+)/i.exec(setCookie)
  return m ? Number(m[1]) : null
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  checkSessionVersion.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('isWithinCheckWindow', () => {
  it('창 안·경계·창 밖·미래·비정상 값', () => {
    expect(isWithinCheckWindow(NOW - SESSION_CHECK_WINDOW_MS + 1, NOW)).toBe(true)
    expect(isWithinCheckWindow(NOW, NOW)).toBe(true)
    expect(isWithinCheckWindow(NOW - SESSION_CHECK_WINDOW_MS, NOW)).toBe(false)
    expect(isWithinCheckWindow(NOW + 1, NOW)).toBe(false)
    expect(isWithinCheckWindow(undefined, NOW)).toBe(false)
    expect(isWithinCheckWindow('123', NOW)).toBe(false)
    expect(isWithinCheckWindow(Number.NaN, NOW)).toBe(false)
  })
})

describe('sealExpiresAt', () => {
  it('iron-session 봉인에서 만료 시각을 읽는다', async () => {
    const sealed = await seal({}, 1000)
    expect(sealExpiresAt(sealed)).toBe(NOW + 1000 * 1000)
  })

  it('형식이 다르면 null', () => {
    expect(sealExpiresAt('garbage')).toBeNull()
    expect(sealExpiresAt('Fe26.2*1*a*b*c**d*e~2')).toBeNull()
  })
})

describe('resealWithCheckedAt', () => {
  it('확인 시각만 바꾸고 나머지 세션 필드는 그대로 둔다', async () => {
    const original = await seal({})
    vi.setSystemTime(NOW + 1000)
    const resealed = await resealWithCheckedAt(baseSession, original, NOW + 500, PASSWORD, NOW + 1000)
    expect(resealed).not.toBeNull()
    const data = await unsealData<SessionData>(resealed!.value, { password: PASSWORD })
    expect(data).toEqual({ ...baseSession, sessionCheckedAt: NOW + 500 })
  })

  it('봉인 만료·쿠키 만료가 원래보다 늦어지지 않는다(10일 경과 후 재봉인)', async () => {
    const original = await seal({})
    const originalExpiry = sealExpiresAt(original)!
    const originalCookieExpiry = NOW + (SESSION_TTL_SEC - 60) * 1000

    const later = NOW + 10 * 24 * 60 * 60 * 1000
    vi.setSystemTime(later)
    const resealed = await resealWithCheckedAt(baseSession, original, later, PASSWORD, later)
    expect(sealExpiresAt(resealed!.value)!).toBeLessThanOrEqual(originalExpiry)
    expect(later + resealed!.maxAge * 1000).toBeLessThanOrEqual(originalCookieExpiry)
    // 남은 수명은 거의 그대로(2초 이내 차이) — 줄이지도 늘리지도 않는다
    expect(originalExpiry - sealExpiresAt(resealed!.value)!).toBeLessThanOrEqual(2000)
  })

  it('남은 수명이 쿠키 여유(60초)보다 짧거나 만료를 읽을 수 없으면 재봉인하지 않는다', async () => {
    const shortLived = await seal({}, 60)
    expect(await resealWithCheckedAt(baseSession, shortLived, NOW, PASSWORD, NOW)).toBeNull()
    expect(await resealWithCheckedAt(baseSession, 'garbage', NOW, PASSWORD, NOW)).toBeNull()
  })
})

describe('middleware session_version 확인 창', () => {
  it('마지막 확인 후 창 이내(창 - 1초)면 DB 를 조회하지 않고 쿠키도 다시 쓰지 않는다', async () => {
    const cookie = await seal({ sessionCheckedAt: NOW - SESSION_CHECK_WINDOW_MS + 1000 })
    const res = await middleware(req('/', cookie))
    expect(checkSessionVersion).not.toHaveBeenCalled()
    expect(res.headers.get('location')).toBeNull()
    expect(sessionSetCookie(res)).toBeUndefined()
  })

  it('정확히 창(12시간)이 지나면 DB 로 1회 확인하고 확인 시각을 갱신한다', async () => {
    checkSessionVersion.mockResolvedValue({ current: true, checkedAt: NOW })
    const cookie = await seal({ sessionCheckedAt: NOW - SESSION_CHECK_WINDOW_MS })
    const res = await middleware(req('/', cookie))
    expect(checkSessionVersion).toHaveBeenCalledTimes(1)
    expect(checkSessionVersion).toHaveBeenCalledWith('c1', 3)
    const set = sessionSetCookie(res)!
    const data = await unsealData<SessionData>(cookieValue(set), { password: PASSWORD })
    expect(data.sessionCheckedAt).toBe(NOW)
    expect(set).toMatch(/HttpOnly/i)
    expect(set).toMatch(/SameSite=lax/i)
    expect(set).toMatch(/Path=\//i)
    // 쿠키 Max-Age 는 원래 쿠키(발급 시 30일 − 60초)의 남은 시간을 넘지 않는다
    expect(cookieMaxAge(set)!).toBeLessThanOrEqual(SESSION_TTL_SEC - 60)
    expect(cookieMaxAge(set)!).toBeGreaterThan(SESSION_TTL_SEC - 60 - 5)
  })

  it('갱신된 쿠키로 이어지는 창 동안은 다시 0회, 그 뒤 첫 요청에서 1회', async () => {
    checkSessionVersion.mockResolvedValue({ current: true, checkedAt: NOW })
    const first = await middleware(req('/', await seal({})))
    expect(checkSessionVersion).toHaveBeenCalledTimes(1)
    const refreshed = cookieValue(sessionSetCookie(first)!)

    for (const offset of [1000, 60_000, SESSION_CHECK_WINDOW_MS - 1]) {
      vi.setSystemTime(NOW + offset)
      const res = await middleware(req('/list', refreshed))
      expect(res.headers.get('location')).toBeNull()
    }
    expect(checkSessionVersion).toHaveBeenCalledTimes(1)

    vi.setSystemTime(NOW + SESSION_CHECK_WINDOW_MS)
    checkSessionVersion.mockResolvedValue({ current: true, checkedAt: NOW + SESSION_CHECK_WINDOW_MS })
    const after = await middleware(req('/list', refreshed))
    expect(checkSessionVersion).toHaveBeenCalledTimes(2)
    const data = await unsealData<SessionData>(cookieValue(sessionSetCookie(after)!), { password: PASSWORD })
    expect(data.sessionCheckedAt).toBe(NOW + SESSION_CHECK_WINDOW_MS)
  })

  it('확인 시각은 DB 조회 시각(캐시 적중이면 그 조회 당시)을 그대로 쓴다', async () => {
    checkSessionVersion.mockResolvedValue({ current: true, checkedAt: NOW - 10_000 })
    const res = await middleware(req('/', await seal({})))
    const data = await unsealData<SessionData>(cookieValue(sessionSetCookie(res)!), { password: PASSWORD })
    expect(data.sessionCheckedAt).toBe(NOW - 10_000)
  })

  it('버전 불일치면 기존대로 만료 처리한다', async () => {
    checkSessionVersion.mockResolvedValue({ current: false, checkedAt: NOW })
    const res = await middleware(req('/', await seal({ sessionCheckedAt: NOW - SESSION_CHECK_WINDOW_MS - 1 })))
    expect(res.headers.get('location')).toBe('http://localhost/lock')
    expect(sessionSetCookie(res)).toMatch(/^today-date-session=;/)
  })

  it('API 요청의 불일치는 401', async () => {
    checkSessionVersion.mockResolvedValue({ current: false, checkedAt: NOW })
    const res = await middleware(req('/api/places', await seal({})))
    expect(res.status).toBe(401)
  })

  it('DB 조회 실패면 통과(fail-open)하고 확인 시각은 갱신하지 않는다', async () => {
    checkSessionVersion.mockRejectedValue(new Error('db down'))
    const res = await middleware(req('/', await seal({})))
    expect(res.headers.get('location')).toBeNull()
    expect(res.status).toBe(200)
    expect(sessionSetCookie(res)).toBeUndefined()
  })

  it('GET 이 아닌 요청은 DB 확인은 하되 쿠키를 다시 쓰지 않는다(라우트의 세션 쿠키 변경과 겹치지 않게)', async () => {
    checkSessionVersion.mockResolvedValue({ current: true, checkedAt: NOW })
    const res = await middleware(req('/api/account', await seal({}), 'DELETE'))
    expect(checkSessionVersion).toHaveBeenCalledTimes(1)
    expect(sessionSetCookie(res)).toBeUndefined()
  })

  it('미래 시각이 박힌 쿠키(시계 어긋남)는 창 안으로 보지 않고 DB 로 확인한다', async () => {
    checkSessionVersion.mockResolvedValue({ current: true, checkedAt: NOW })
    await middleware(req('/', await seal({ sessionCheckedAt: NOW + 60_000 })))
    expect(checkSessionVersion).toHaveBeenCalledTimes(1)
  })

  it('다른 비밀값으로 봉인된(위조) 쿠키는 확인 시각과 무관하게 만료 처리된다', async () => {
    const forged = await sealData(
      { ...baseSession, sessionCheckedAt: NOW },
      { password: 'y'.repeat(32), ttl: SESSION_TTL_SEC }
    )
    const res = await middleware(req('/', forged))
    expect(checkSessionVersion).not.toHaveBeenCalled()
    expect(res.headers.get('location')).toBe('http://localhost/lock')
  })

  it('sessionVersion 이 없는 세션은 기존대로 확인 없이 통과하고 쿠키를 쓰지 않는다', async () => {
    const cookie = await sealData(
      { authenticated: true, user_id: 'u1', couple_id: 'c1' },
      { password: PASSWORD, ttl: SESSION_TTL_SEC }
    )
    const res = await middleware(req('/', cookie))
    expect(checkSessionVersion).not.toHaveBeenCalled()
    expect(sessionSetCookie(res)).toBeUndefined()
  })
})

describe('SESSION_CHECK_WINDOW_MS', () => {
  it('창은 12시간이다(보류 28 — 쉬었다 연 첫 이동의 DB 조회를 줄이기 위한 결정)', () => {
    expect(SESSION_CHECK_WINDOW_MS).toBe(12 * 60 * 60 * 1000)
  })
})
