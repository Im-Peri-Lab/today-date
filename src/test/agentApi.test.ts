// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type FakeDb, type FakeRow } from './fakeSupabase'
import { generateAgentToken, hashAgentToken } from '@/lib/agent/tokens'

/** 에이전트 API — 라우트를 그대로 실행하고 응답과 DB 최종 상태를 함께 본다. */

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const USER_A = '33333333-3333-4333-8333-333333333333'
const USER_B = '44444444-4444-4444-8444-444444444444'
const TOKEN_A_ID = '55555555-5555-4555-8555-555555555551'
const TOKEN_B_ID = '55555555-5555-4555-8555-555555555552'
const id = (n: number) => `66666666-6666-4666-8666-${String(n).padStart(12, '0')}`
const CAT = { act: id(1), actHidden: id(2), actB: id(3), plc: id(4), actNone: id(5), plcNone: id(6) }
const ITEM = { wish: id(11), visited: id(12), ofB: id(13), place: id(14) }

const tokenA = generateAgentToken()
const tokenB = generateAgentToken()

let db: FakeDb
let failTable: string | null = null
vi.mock('@/lib/supabase/client', () => ({
  getSupabaseClient: () => {
    if (failTable) throw new Error('DB 연결 실패')
    return createFakeSupabase(db)
  },
}))

import { GET as listActivities, POST as createActivity } from '@/app/api/agent/activities/route'
import { PATCH as enrichActivity } from '@/app/api/agent/activities/[id]/route'
import { GET as listPlaces, POST as createPlace } from '@/app/api/agent/places/route'
import { PATCH as enrichPlace } from '@/app/api/agent/places/[id]/route'
import { GET as listCategories } from '@/app/api/agent/categories/route'

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

function seed(): FakeDb {
  const category = (cid: string, couple_id: string, name: string, extra: FakeRow = {}) => ({
    id: cid, couple_id, name, sort_order: 1, is_hidden: false, system_key: null, ...extra,
  })
  const item = (iid: string, couple_id: string, title: string, extra: FakeRow = {}) => ({
    id: iid, couple_id, title, status: 'wishlist', location: null, location_type: 'indoor',
    planned_at: null, info_status: 'none', info_source_url: null, info_checked_at: null,
    created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
    rating: 5, review_note: '비밀 후기', ...extra,
  })
  return {
    agent_tokens: [
      {
        id: TOKEN_A_ID, couple_id: A, user_id: USER_A, name: '살뜰이', token_hash: hashAgentToken(tokenA),
        expires_at: day(1), revoked_at: null, last_used_at: null,
      },
      {
        id: TOKEN_B_ID, couple_id: B, user_id: USER_B, name: '남', token_hash: hashAgentToken(tokenB),
        expires_at: day(1), revoked_at: null, last_used_at: null,
      },
    ],
    activity_categories: [
      category(CAT.act, A, '공연'),
      category(CAT.actHidden, A, '숨김', { is_hidden: true }),
      category(CAT.actNone, A, '미분류', { system_key: 'uncategorized', sort_order: 99 }),
      category(CAT.actB, B, '남의 것'),
    ],
    place_categories: [
      category(CAT.plc, A, '한식'),
      category(CAT.plcNone, A, '미분류', { system_key: 'uncategorized', sort_order: 99 }),
    ],
    activities: [
      item(ITEM.wish, A, '미세스 다웃파이어 뮤지컬 관람', { planned_at: '2099-01-10', planned_time: '19:00:00' }),
      item(ITEM.visited, A, '도자기 공방', { status: 'visited' }),
      item(ITEM.ofB, B, 'B의 비밀 캠핑'),
    ],
    places: [item(ITEM.place, A, '성수동 난포', { area: '성수', meal_times: ['lunch'], location: '성수동' })],
  }
}

function req(method: string, path: string, body?: unknown, authorization: string | null = `Bearer ${tokenA}`) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: authorization ? { authorization } : {},
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}
const ctx = (itemId: string) => ({ params: Promise.resolve({ id: itemId }) })

let keySeq = 0
const activity = (extra: FakeRow = {}) => ({
  title: '한강 피크닉', location_type: 'outdoor', duration_bucket: 'half',
  idempotency_key: `test-key-${(keySeq += 1)}`, ...extra,
})
const place = (extra: FakeRow = {}) => ({
  title: '성수동 온량', area: '성수', meal_times: ['dinner'],
  idempotency_key: `test-key-${(keySeq += 1)}`, ...extra,
})
const post = (body: unknown, token = tokenA) =>
  createActivity(req('POST', '/api/agent/activities', body, `Bearer ${token}`), {})
const patch = (itemId: string, body: unknown) =>
  enrichActivity(req('PATCH', `/api/agent/activities/${itemId}`, body), ctx(itemId))
const row = (itemId: string) => db.activities.find((r) => r.id === itemId)!

beforeEach(() => {
  db = seed()
  failTable = null
  vi.useRealTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('인증', () => {
  const routes: [string, (auth: string | null) => Promise<Response>][] = [
    ['GET categories', (a) => listCategories(req('GET', '/x', undefined, a), {})],
    ['GET activities', (a) => listActivities(req('GET', '/x', undefined, a), {})],
    ['POST activities', (a) => createActivity(req('POST', '/x', activity(), a), {})],
    ['PATCH activities', (a) => enrichActivity(req('PATCH', '/x', { hours_note: 'h' }, a), ctx(ITEM.wish))],
    ['GET places', (a) => listPlaces(req('GET', '/x', undefined, a), {})],
    ['POST places', (a) => createPlace(req('POST', '/x', place(), a), {})],
    ['PATCH places', (a) => enrichPlace(req('PATCH', '/x', { hours_note: 'h' }, a), ctx(ITEM.place))],
  ]

  it.each(routes)('%s: 없음·틀림·만료·폐기는 모두 같은 401 이고 아무것도 바꾸지 않는다', async (_name, call) => {
    const bodies: unknown[] = []
    const expect401 = async (auth: string | null) => {
      const before = JSON.stringify([db.activities, db.places])
      const res = await call(auth)
      expect(res.status).toBe(401)
      expect(res.headers.get('www-authenticate')).toBe('Bearer')
      expect(JSON.stringify([db.activities, db.places])).toBe(before)
      bodies.push(await res.json())
    }
    await expect401(null)
    await expect401(tokenA) // Bearer 없이
    await expect401(`Basic ${tokenA}`)
    await expect401(`Bearer ${generateAgentToken()}`)
    await expect401(`Bearer ${hashAgentToken(tokenA)}`) // DB 에서 샌 해시로는 못 쓴다
    db.agent_tokens[0].expires_at = new Date(Date.now() - 1000).toISOString()
    await expect401(`Bearer ${tokenA}`)
    db.agent_tokens[0].expires_at = day(1)
    db.agent_tokens[0].revoked_at = new Date().toISOString()
    await expect401(`Bearer ${tokenA}`)
    expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1)
  })

  it.each(routes)('%s: 유효한 토큰이면 통과하고 마지막 사용 시각을 남긴다', async (_name, call) => {
    const res = await call(`Bearer ${tokenA}`)
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(db.agent_tokens[0].last_used_at).not.toBeNull()
    expect(db.agent_tokens[1].last_used_at).toBeNull()
  })

  it('DB 오류는 401 이 아니라 500 이고, 응답에 내부 내용이 없다', async () => {
    failTable = 'agent_tokens'
    const res = await listCategories(req('GET', '/x'), {})
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: '서버 오류가 발생했습니다.', code: 'server_error' })
  })
})

describe('카테고리', () => {
  it('이 커플의 숨기지 않은 카테고리만 id·이름으로 준다', async () => {
    const res = await listCategories(req('GET', '/x'), {})
    expect(await res.json()).toEqual({
      data: {
        activity: [{ id: CAT.act, name: '공연' }, { id: CAT.actNone, name: '미분류' }],
        place: [{ id: CAT.plc, name: '한식' }, { id: CAT.plcNone, name: '미분류' }],
      },
    })
  })
})

describe('등록', () => {
  it('커플·넣은 사람·토큰은 토큰에서 정해지고 상태는 pending 으로 시작한다', async () => {
    const res = await post(activity({
      category_id: CAT.act, hours_note: '10:00~18:00', closed_weekdays: [1, 0, 1],
      reservation_url: 'https://example.com/book', ends_on: '2099-03-01',
    }))
    expect(res.status).toBe(201)
    const { data, created } = await res.json()
    expect(created).toBe(true)
    expect(data).toMatchObject({
      type: 'activity', status: 'wishlist', info_status: 'pending', closed_weekdays: [0, 1],
      category_id: CAT.act, time_of_day: 'any',
    })
    expect(row(data.id)).toMatchObject({
      couple_id: A, created_by: USER_A, created_via_token: TOKEN_A_ID, hours_note: '10:00~18:00',
    })
    for (const key of ['couple_id', 'created_by', 'created_via_token', 'idempotency_key', 'rating', 'review_note']) {
      expect(data).not.toHaveProperty(key)
    }
  })

  it('카테고리를 생략하면 미분류, 숨긴 것·남의 것·없는 것은 같은 400 이다', async () => {
    const { data } = await (await post(activity())).json()
    expect(data.category_id).toBe(CAT.actNone)
    for (const category_id of [CAT.actHidden, CAT.actB, CAT.plc, id(999)]) {
      const res = await post(activity({ title: '새 제목', category_id }))
      expect(res.status).toBe(400)
      expect((await res.json()).code).toBe('invalid_category')
    }
    expect(db.activities).toHaveLength(4)
  })

  it('빠진 필수값은 공백·빈 배열까지 포함해 이름을 모두 모아 돌려준다', async () => {
    const res = await post({ title: '   ' })
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({
      code: 'missing_fields',
      missing: ['title', 'location_type', 'duration_bucket', 'idempotency_key'],
      invalid: [],
    })
    const placeRes = await createPlace(req('POST', '/x', { meal_times: [], planned_time: '19:00' }), {})
    expect((await placeRes.json()).missing).toEqual([
      'title', 'area', 'meal_times', 'idempotency_key', 'planned_at',
    ])
  })

  it('빠진 값과 틀린 값을 한 번에 알려 준다', async () => {
    const res = await post(activity({ title: null, location_type: '실내', ends_on: '2026-02-30', closed_weekdays: [7] }))
    const body = await res.json()
    expect(body.missing).toEqual(['title'])
    expect(body.invalid.map((i: { field: string }) => i.field).sort()).toEqual([
      'closed_weekdays', 'ends_on', 'location_type',
    ])
  })

  it('서버가 정하는 값을 본문으로 보내면 거부한다', async () => {
    for (const extra of [
      { couple_id: B }, { created_by: USER_B }, { created_via_token: TOKEN_B_ID },
      { status: 'visited' }, { rating: 5 }, { id: id(77) },
    ]) {
      const res = await post(activity(extra))
      expect(res.status).toBe(400)
      expect((await res.json()).invalid[0].field).toBe(Object.keys(extra)[0])
    }
    expect(db.activities).toHaveLength(3)
  })

  it('링크는 세 칸 모두 http·https 만 받는다', async () => {
    const bad = [
      'javascript:alert(1)', 'JavaScript://example.com/%0aalert(1)', 'data:text/html,x', 'ftp://example.com',
      'example.com', '//example.com', 'https://', 'https://bank.example@evil.example', 'https://a.example/ b', 'mailto:a@b.example',
    ]
    for (const field of ['reference_url', 'reservation_url', 'info_source_url']) {
      for (const url of bad) {
        const res = await post(activity({ [field]: url }))
        expect(res.status, `${field}=${url}`).toBe(400)
        expect((await res.json()).invalid[0].field).toBe(field)
        expect((await patch(ITEM.wish, { [field]: url })).status).toBe(400)
      }
    }
    expect(db.activities).toHaveLength(3)
    expect((await post(activity({ reference_url: 'http://example.com/a?b=1#c' }))).status).toBe(201)
  })

  it('verified 는 출처와 확인 시각이 있어야 하고 미래 시각은 거부한다', async () => {
    const res = await post(activity({ info_status: 'verified' }))
    expect((await res.json()).missing).toEqual(['info_source_url', 'info_checked_at'])
    const verified = { info_status: 'verified', info_source_url: 'https://example.com' }
    expect((await post(activity({ ...verified, info_checked_at: day(1) }))).status).toBe(400)
    expect((await post(activity({ ...verified, info_checked_at: '2026-12-01T10:00:00' }))).status).toBe(400)
    expect((await post(activity({ ...verified, info_checked_at: '2026-12-01T10:00:00+09:00' }))).status).toBe(201)
  })

  it('깨진 JSON 은 400 이다', async () => {
    const res = await post('{')
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('invalid_json')
  })
})

describe('비슷한 항목', () => {
  it('어순·띄어쓰기가 달라도 잡아 id·제목·상태만 돌려주고 저장하지 않는다', async () => {
    const res = await post(activity({ title: '뮤지컬 미세스다웃파이어 관람' }))
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({
      code: 'similar_items',
      similar: [{ id: ITEM.wish, title: '미세스 다웃파이어 뮤지컬 관람', status: 'wishlist' }],
    })
    expect(db.activities).toHaveLength(3)
  })

  it('다녀온 곳과 겹쳐도 사용자 확인 표시를 붙이면 저장한다', async () => {
    const body = activity({ title: '도자기 공방 체험' })
    const first = await post(body)
    expect((await first.json()).similar).toEqual([{ id: ITEM.visited, title: '도자기 공방', status: 'visited' }])
    expect((await post({ ...body, user_confirmed_similar: false })).status).toBe(409)
    expect((await post({ ...body, user_confirmed_similar: true })).status).toBe(201)
    expect(db.activities.at(-1)).not.toHaveProperty('user_confirmed_similar')
  })

  it('위치만 같고 이름이 다른 가게, 다른 커플의 같은 제목은 잡지 않는다', async () => {
    expect((await createPlace(req('POST', '/x', place({ location: '성수동' })), {})).status).toBe(201)
    expect((await post(activity({ title: 'B의 비밀 캠핑' }))).status).toBe(201)
  })
})

describe('멱등 키', () => {
  it('같은 키로 다시 오면 새로 만들지 않고 기존 항목을 200 으로 돌려준다', async () => {
    const body = activity()
    const first = await (await post(body)).json()
    const again = await post(body)
    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ data: first.data, created: false })
    expect(db.activities).toHaveLength(4)
  })

  it('동시에 여러 번 와도 항목은 하나이고 모두 그 항목을 받는다', async () => {
    for (const extra of [{}, { title: '동시 확인', user_confirmed_similar: true }]) {
      const before = db.activities.length
      const body = activity(extra)
      const results = await Promise.all(Array.from({ length: 5 }, () => post(body)))
      const ids = await Promise.all(results.map(async (r) => (await r.json()).data.id))
      expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201])
      expect(new Set(ids).size).toBe(1)
      expect(db.activities).toHaveLength(before + 1)
    }
  })

  it('키는 두 종류를 통틀어 하나이고, 커플이 다르면 서로 무관하다', async () => {
    const key = 'shared-key-1'
    const { data } = await (await post(activity({ idempotency_key: key }))).json()
    const asPlace = await createPlace(req('POST', '/x', place({ idempotency_key: key })), {})
    expect(asPlace.status).toBe(200)
    expect((await asPlace.json()).data).toMatchObject({ type: 'activity', id: data.id })
    expect((await post(activity({ idempotency_key: key }), tokenB)).status).toBe(201)
  })
})

describe('하루 한도', () => {
  const fill = (n: number, created_at: string) => {
    for (let i = 0; i < n; i += 1) {
      const table = i % 2 ? db.places : db.activities
      table.push({ id: id(1000 + table.length), couple_id: A, title: `채움 ${i}`, status: 'archived', created_via_token: TOKEN_A_ID, created_at })
    }
  }

  it('두 종류를 합쳐 30건을 넘기면 429, KST 자정이 지나면 다시 된다', async () => {
    vi.useFakeTimers({ now: new Date('2027-01-02T14:59:00Z'), toFake: ['Date'] }) // KST 23:59
    db.agent_tokens[0].expires_at = '2027-06-01T00:00:00Z'
    fill(29, '2027-01-01T15:00:00.000Z') // KST 1/2 00:00
    const last = activity()
    expect((await post(last)).status).toBe(201)

    const over = await post(activity({ title: '서른한 번째' }))
    expect(over.status).toBe(429)
    expect(over.headers.get('retry-after')).toBe('60')
    expect((await over.json()).code).toBe('daily_limit')
    // 한도에 걸려도 이미 저장한 요청의 재시도는 기존 항목을 받는다.
    expect((await post(last)).status).toBe(200)

    vi.setSystemTime(new Date('2027-01-02T15:00:00Z'))
    expect((await post(activity({ title: '서른한 번째' }))).status).toBe(201)
  })

  it('동시에 몰려도 30건을 넘지 않는다', async () => {
    fill(28, new Date().toISOString())
    const results = await Promise.all(
      ['하나', '둘둘', '셋셋셋', '넷넷넷넷'].map((title) => post(activity({ title })))
    )
    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 429, 429])
  })
})

describe('조회', () => {
  const list = async (query = '') => {
    const res = await listActivities(req('GET', `/api/agent/activities${query}`), {})
    return { status: res.status, body: await res.json() }
  }
  const titlesOf = async (query: string) => (await list(query)).body.data.map((d: FakeRow) => d.title)

  it('이 커플의 위시 항목만, 별점·후기 없이 준다', async () => {
    const { body } = await list()
    expect(body.data.map((d: FakeRow) => d.id)).toEqual([ITEM.wish])
    expect(body.data[0].planned_time).toBe('19:00')
    expect(JSON.stringify(body)).not.toMatch(/rating|review|비밀|couple_id|token|idempotency/)
  })

  it('정보 상태와 예정일로 거른다', async () => {
    db.activities.push(
      { ...row(ITEM.wish), id: id(21), title: '대기', info_status: 'pending', planned_at: null },
      { ...row(ITEM.wish), id: id(22), title: '확인됨', info_status: 'verified', planned_at: '2099-02-01' }
    )
    expect(await titlesOf('?info_status=pending')).toEqual(['대기'])
    expect(await titlesOf('?info_status=pending,verified')).toEqual(['확인됨', '대기'])
    expect(await titlesOf('?planned=false')).toEqual(['대기'])
    expect(await titlesOf('?planned=true')).toHaveLength(2)
    expect(await titlesOf('?planned_from=2099-01-11&planned_to=2099-02-01')).toEqual(['확인됨'])
  })

  it('모르는 조건·값은 조용히 무시하지 않고 400 이다', async () => {
    for (const q of ['?status=visited', '?info_status=done', '?planned=yes', '?planned_from=2026-13-01']) {
      expect((await list(q)).status, q).toBe(400)
    }
  })
})

describe('보강', () => {
  it('보낸 보강 칸만 바꾼다', async () => {
    const before = { ...row(ITEM.wish) }
    const res = await patch(ITEM.wish, { parking_note: '2시간 무료', info_status: 'not_applicable' })
    expect(res.status).toBe(200)
    expect((await res.json()).data.parking_note).toBe('2시간 무료')
    expect(row(ITEM.wish)).toEqual({
      ...before, parking_note: '2시간 무료', info_status: 'not_applicable', updated_at: expect.any(String),
    })
  })

  it('제목·메모·상태·예정일 등 다른 칸이 섞이면 통째로 거부한다', async () => {
    const before = JSON.stringify(db.activities)
    for (const extra of [
      { title: 'x' }, { memo: 'x' }, { status: 'visited' }, { planned_at: '2099-01-01' }, { planned_time: '10:00' },
      { reference_url: 'https://example.com' }, { category_id: CAT.act }, { location: 'x' }, { couple_id: B },
      { rating: 1 }, { idempotency_key: 'new-key-1' },
    ]) {
      expect((await patch(ITEM.wish, { hours_note: 'h', ...extra })).status).toBe(400)
    }
    for (const body of [{}, [], null, { info_status: 'none' }]) {
      expect((await patch(ITEM.wish, body)).status).toBe(400)
    }
    expect(JSON.stringify(db.activities)).toBe(before)
  })

  it('남의 커플·없는 것·다녀온 것·형식이 틀린 id 는 똑같은 404 다', async () => {
    const before = JSON.stringify(db.activities)
    const bodies = new Set<string>()
    for (const target of [ITEM.ofB, id(999), ITEM.visited, ITEM.place, 'not-a-uuid']) {
      const res = await patch(target, { hours_note: '침범' })
      expect(res.status).toBe(404)
      bodies.add(JSON.stringify(await res.json()))
    }
    expect(bodies.size).toBe(1)
    expect(JSON.stringify(db.activities)).toBe(before)
  })

  it('verified 는 저장된 값과 합쳐 판단하고, 확인된 항목의 출처만 지울 수 없다', async () => {
    expect((await patch(ITEM.wish, { info_status: 'verified' })).status).toBe(400)
    await patch(ITEM.wish, { info_source_url: 'https://example.com', info_checked_at: '2026-12-01T00:00:00Z' })
    expect((await patch(ITEM.wish, { info_status: 'verified' })).status).toBe(200)

    const res = await patch(ITEM.wish, { info_source_url: null })
    expect(res.status).toBe(400)
    expect((await res.json()).missing).toEqual(['info_source_url'])
    expect((await patch(ITEM.wish, { info_source_url: null, info_status: 'pending' })).status).toBe(200)
  })
})
