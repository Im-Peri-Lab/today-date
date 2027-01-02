// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type FakeDb } from './fakeSupabase'
import { hashAgentToken } from '@/lib/agent/tokens'

/** AI 연결 토큰의 발급·목록·폐기 — 세션 전용, 패스코드 재확인, 잠금해제와 같은 카운터. */

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const USER_A = '33333333-3333-4333-8333-333333333333'
const PARTNER = '33333333-3333-4333-8333-333333333334'
const USER_B = '44444444-4444-4444-8444-444444444444'
const TOKEN_B = '55555555-5555-4555-8555-555555555552'

let db: FakeDb
let session: Record<string, unknown>
vi.mock('@/lib/supabase/client', () => ({ getSupabaseClient: () => createFakeSupabase(db) }))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => session }))
vi.mock('@/lib/auth/passcode', () => ({ verifyPasscode: async (p: string) => p === '123456' }))
vi.mock('@/lib/auth/deviceUser', () => ({
  DEVICE_USER_COOKIE: 'd', DEVICE_USER_MAX_AGE: 1, readDeviceUser: async () => ({ user_id: USER_A, couple_id: A }), sealDeviceUser: async () => 's',
}))
vi.mock('@/lib/auth/pendingUser', () => ({ PENDING_USER_COOKIE: 'p', readPendingUser: async () => null }))

import { GET, POST } from '@/app/api/agent-tokens/route'
import { DELETE } from '@/app/api/agent-tokens/[id]/route'
import { GET as agentList } from '@/app/api/agent/activities/route'
import { POST as unlock } from '@/app/api/auth/unlock/route'
import { POST as createActivity } from '@/app/api/activities/route'
import { POST as createPlace } from '@/app/api/places/route'

const req = (method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost/x', { method, headers, body: body ? JSON.stringify(body) : undefined })
const issue = (body: unknown = { name: '살뜰이', passcode: '123456' }) => POST(req('POST', body))
const revoke = (id: string) => DELETE(req('DELETE'), { params: Promise.resolve({ id }) })
const login = (user_id: string, couple_id = A) => {
  session = { authenticated: true, user_id, couple_id, save: async () => {} }
}

let logged: string
beforeEach(() => {
  const couple = (id: string) => ({
    id, passcode_hash: 'hash', failed_attempts: 0, locked_until: null, session_version: 1, created_at: '2026-01-01',
  })
  const user = (id: string, couple_id: string, email: string, nickname: string | null = null) => ({
    id, couple_id, email, nickname, email_verified: true, created_at: '2026-01-01',
  })
  db = {
    couples: [couple(A), couple(B)],
    users: [user(USER_A, A, 'a@example.com', '민트'), user(PARTNER, A, 'p@example.com'), user(USER_B, B, 'b@example.com')],
    agent_tokens: [{
      id: TOKEN_B, couple_id: B, user_id: USER_B, name: '남의 토큰', token_hash: 'x', revoked_at: null,
      last_used_at: null, created_at: '2026-01-01', expires_at: '2099-01-01',
    }],
    activities: [], places: [], activity_categories: [], place_categories: [],
  }
  login(USER_A)
  logged = ''
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged += JSON.stringify(args) })
  }
})

describe('발급', () => {
  it('원문은 응답에 한 번만 있고 DB 에는 해시만, 만료는 180일, 주인은 세션 사용자다', async () => {
    const res = await issue({ name: '  살뜰이 ', passcode: '123456', user_id: PARTNER, couple_id: B })
    expect(res.status).toBe(201)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const { token, data } = await res.json()
    expect(token).toMatch(/^tdagent_[A-Za-z0-9_-]{43}$/) // base64url 43자 = 32바이트
    expect(data).toMatchObject({ name: '살뜰이', owner: '민트', last_used_at: null })

    const row = db.agent_tokens.at(-1)!
    expect(row).toMatchObject({ couple_id: A, user_id: USER_A, token_hash: hashAgentToken(token) })
    const days = (new Date(row.expires_at).getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(179.9)
    expect(days).toBeLessThanOrEqual(180)

    const list = await (await GET()).json()
    for (const text of [JSON.stringify(db), JSON.stringify(list), logged]) expect(text).not.toContain(token)
    expect(JSON.stringify(list)).not.toContain(row.token_hash)
    expect((await (await issue()).json()).token).not.toBe(token)
  })

  it('이름이 비었거나 길거나 패스코드가 없으면 400 이고 실패 횟수를 쓰지 않는다', async () => {
    for (const body of [{ passcode: '1' }, { name: ' ', passcode: '1' }, { name: 'x'.repeat(31), passcode: '1' }, { name: 'a' }]) {
      expect((await issue(body)).status).toBe(400)
    }
    expect(db.couples[0].failed_attempts).toBe(0)
  })

  it('패스코드 실패·잠금을 잠금해제와 한 카운터로 공유한다', async () => {
    const tryUnlock = (passcode: string) => unlock(req('POST', { passcode }))
    for (let i = 0; i < 2; i += 1) expect((await tryUnlock('000000')).status).toBe(401)
    for (let left = 2; left >= 1; left -= 1) {
      const res = await issue({ name: 'a', passcode: '000000' })
      expect(res.status).toBe(401)
      expect((await res.json()).remainingAttempts).toBe(left)
    }
    const fifth = await issue({ name: 'a', passcode: '000000' })
    expect(await fifth.json()).toMatchObject({ locked: true, error: '10분간 잠깁니다.' })

    // 어느 쪽에서 잠겼든 양쪽 모두, 맞는 패스코드도 막힌다.
    expect((await issue()).status).toBe(423)
    expect((await tryUnlock('123456')).status).toBe(423)
    expect(db.agent_tokens).toHaveLength(1)
    expect(db.couples[1].failed_attempts).toBe(0)

    db.couples[0].locked_until = new Date(Date.now() - 1000).toISOString()
    expect((await issue()).status).toBe(201)
    expect(db.couples[0]).toMatchObject({ failed_attempts: 0, locked_until: null })
  })

  it('세션 사용자가 커플에서 사라졌으면 발급하지 않는다', async () => {
    db.users = db.users.filter((u) => u.id !== USER_A)
    expect((await issue()).status).toBe(401)
  })
})

describe('목록·폐기', () => {
  it('커플의 토큰만 보이고, 파트너도 폐기할 수 있으며 바로 적용된다', async () => {
    const { token, data } = await (await issue()).json()
    const useToken = () => agentList(req('GET', undefined, { authorization: `Bearer ${token}` }), {})
    expect((await useToken()).status).toBe(200)

    login(PARTNER)
    const list = (await (await GET()).json()).data
    expect(list).toHaveLength(1)
    expect(Object.keys(list[0]).sort()).toEqual(['created_at', 'expires_at', 'id', 'last_used_at', 'name', 'owner'])
    expect(list[0]).toMatchObject({ name: '살뜰이', owner: '민트', last_used_at: expect.any(String) })

    expect((await revoke(data.id)).status).toBe(200)
    expect((await useToken()).status).toBe(401)
    expect((await (await GET()).json()).data).toEqual([])

    const at = db.agent_tokens.at(-1)!.revoked_at
    expect((await revoke(data.id)).status).toBe(200)
    expect(db.agent_tokens.at(-1)!.revoked_at).toBe(at)
  })

  it('다른 커플의 토큰과 없는 토큰은 똑같은 404 다', async () => {
    const bodies = new Set<string>()
    for (const id of [TOKEN_B, '99999999-9999-4999-8999-999999999999', 'x.y']) {
      const res = await revoke(id)
      expect(res.status).toBe(404)
      bodies.add(JSON.stringify(await res.json()))
    }
    expect(bodies.size).toBe(1)
    expect(db.agent_tokens[0].revoked_at).toBeNull()
  })
})

describe('세션 전용', () => {
  it('유효한 에이전트 토큰만으로는 발급·목록·폐기도, 기존 등록 API 도 쓸 수 없다', async () => {
    const { token, data } = await (await issue()).json()
    session = { authenticated: false }
    const auth = { authorization: `Bearer ${token}` }
    expect((await POST(req('POST', { name: 'a', passcode: '123456' }, auth))).status).toBe(401)
    expect((await GET()).status).toBe(401)
    expect((await DELETE(req('DELETE', undefined, auth), { params: Promise.resolve({ id: data.id }) })).status).toBe(401)
    const body = { title: 'x', location_type: 'indoor', duration_bucket: 'half' }
    expect((await createActivity(req('POST', body, auth))).status).toBe(401)
    expect(db.agent_tokens).toHaveLength(2)
    expect(db.agent_tokens.at(-1)!.revoked_at).toBeNull()
    expect(db.activities).toHaveLength(0)
  })
})

describe('앱 등록', () => {
  it('넣은 사람은 세션 사용자, 정보 상태는 pending 이고 본문 값은 무시한다', async () => {
    login(PARTNER)
    const spoof = { created_by: USER_B, info_status: 'verified', idempotency_key: 'k', created_via_token: TOKEN_B }
    await createActivity(req('POST', { title: '산책', location_type: 'outdoor', duration_bucket: 'half', ...spoof }))
    await createPlace(req('POST', { title: '파스타', area: '성수', meal_times: ['lunch'], ...spoof }))
    for (const row of [db.activities[0], db.places[0]]) {
      expect(row).toMatchObject({
        created_by: PARTNER, info_status: 'pending', idempotency_key: null, created_via_token: null,
      })
    }
  })
})
