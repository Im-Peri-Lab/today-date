import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type FakeDb, type FakeRow } from './fakeSupabase'

/**
 * 카테고리 관리 API(추가·이름/아이콘 변경·숨김·삭제·순서) 검증 — 두 트랙 공용 구현이라
 * 액티비티 기준으로 상세히, 다이닝은 같은 구현을 쓴다는 점만 대표 케이스로 본다.
 * 모든 쓰기 테스트는 응답뿐 아니라 커플 B 의 행이 그대로인지도 함께 본다.
 */

const COUPLE_A = '11111111-1111-4111-8111-111111111111'
const COUPLE_B = '22222222-2222-4222-8222-222222222222'
const A_UNC = 'a0000000-0000-4000-8000-000000000001'
const A_LEISURE = 'a0000000-0000-4000-8000-000000000002'
const A_CULTURE = 'a0000000-0000-4000-8000-000000000003'
const A_NATURE = 'a0000000-0000-4000-8000-000000000004'
const B_UNC = 'b0000000-0000-4000-8000-000000000001'
const B_LEISURE = 'b0000000-0000-4000-8000-000000000002'
const P_A_UNC = 'a1000000-0000-4000-8000-000000000001'
const P_A_HAN = 'a1000000-0000-4000-8000-000000000002'
const P_B_UNC = 'b1000000-0000-4000-8000-000000000001'
const P_B_HAN = 'b1000000-0000-4000-8000-000000000002'
const MISSING = 'f0000000-0000-4000-8000-000000000009'

let db: FakeDb
let session: { authenticated: boolean; couple_id?: string }

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseClient: () => createFakeSupabase(db),
}))
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => session,
}))

import { GET as listAct, POST as createAct } from '@/app/api/activity-categories/route'
import { PATCH as patchAct, DELETE as deleteAct } from '@/app/api/activity-categories/[id]/route'
import { PUT as orderAct } from '@/app/api/activity-categories/order/route'
import { GET as listPlc, POST as createPlc } from '@/app/api/place-categories/route'
import { PATCH as patchPlc, DELETE as deletePlc } from '@/app/api/place-categories/[id]/route'
import { PUT as orderPlc } from '@/app/api/place-categories/order/route'

const cat = (id: string, couple_id: string, name: string, sort_order: number, extra: FakeRow = {}): FakeRow => ({
  id, couple_id, name, sort_order, icon_key: 'Tag', system_key: null, is_default: true, is_hidden: false, ...extra,
})

function seed(): FakeDb {
  return {
    activity_categories: [
      cat(A_LEISURE, COUPLE_A, '레저', 1),
      cat(A_CULTURE, COUPLE_A, '문화', 2),
      cat(A_NATURE, COUPLE_A, '자연', 3, { is_hidden: true }),
      cat(A_UNC, COUPLE_A, '미분류', 4, { system_key: 'uncategorized' }),
      cat(B_LEISURE, COUPLE_B, '레저', 1),
      cat(B_UNC, COUPLE_B, '미분류', 2, { system_key: 'uncategorized' }),
    ],
    place_categories: [
      cat(P_A_HAN, COUPLE_A, '한식', 1),
      cat(P_A_UNC, COUPLE_A, '미분류', 2, { system_key: 'uncategorized' }),
      cat(P_B_HAN, COUPLE_B, '한식', 1),
      cat(P_B_UNC, COUPLE_B, '미분류', 2, { system_key: 'uncategorized' }),
    ],
    activities: [
      { id: 'act-a1', couple_id: COUPLE_A, category_id: A_CULTURE, title: 'A 전시' },
      { id: 'act-a2', couple_id: COUPLE_A, category_id: A_CULTURE, title: 'A 공연' },
      { id: 'act-a3', couple_id: COUPLE_A, category_id: A_LEISURE, title: 'A 서핑' },
      { id: 'act-b1', couple_id: COUPLE_B, category_id: B_LEISURE, title: 'B 서핑' },
    ],
    places: [
      { id: 'plc-a1', couple_id: COUPLE_A, category_id: P_A_HAN, title: 'A 한식당' },
      { id: 'plc-b1', couple_id: COUPLE_B, category_id: P_B_HAN, title: 'B 한식당' },
    ],
  }
}

const asA = () => { session = { authenticated: true, couple_id: COUPLE_A } }
const json = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/x', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const params = (id: string) => ({ params: Promise.resolve({ id }) })
const row = (table: string, id: string) => db[table].find((r) => r.id === id)
const idsOf = (rows: FakeRow[]) => rows.map((r) => r.id)
const snapshotB = () =>
  JSON.stringify([
    db.activity_categories.filter((r) => r.couple_id === COUPLE_B),
    db.place_categories.filter((r) => r.couple_id === COUPLE_B),
    db.activities.filter((r) => r.couple_id === COUPLE_B),
    db.places.filter((r) => r.couple_id === COUPLE_B),
  ])

beforeEach(() => {
  db = seed()
  asA()
})

describe('카테고리 관리 · 조회', () => {
  it('기본 GET 은 숨긴 카테고리를 뺀다(칩·폼·위저드)', async () => {
    const { data } = await (await listAct(new NextRequest('http://localhost/api/activity-categories'))).json()
    expect(idsOf(data)).toEqual([A_LEISURE, A_CULTURE, A_UNC])
  })

  it('scope=manage 는 숨긴 것도 주고 연결 항목 수를 붙인다 — 내 커플 항목만 센다', async () => {
    const res = await listAct(new NextRequest('http://localhost/api/activity-categories?scope=manage'))
    const { data } = await res.json()
    expect(idsOf(data)).toEqual([A_LEISURE, A_CULTURE, A_NATURE, A_UNC])
    const count = (id: string) => data.find((r: FakeRow) => r.id === id).item_count
    expect(count(A_CULTURE)).toBe(2)
    expect(count(A_LEISURE)).toBe(1) // B 의 같은 이름 카테고리 항목이 섞이지 않는다
    expect(count(A_NATURE)).toBe(0)
    expect(JSON.stringify(data)).not.toContain(COUPLE_B)
  })

  it('다이닝 GET(manage)도 내 커플 것만 준다', async () => {
    const res = await listPlc(new NextRequest('http://localhost/api/place-categories?scope=manage'))
    const { data } = await res.json()
    expect(idsOf(data)).toEqual([P_A_HAN, P_A_UNC])
    expect(data.find((r: FakeRow) => r.id === P_A_HAN).item_count).toBe(1)
  })

  it('세션이 없으면 모든 관리 API 가 401 이고 아무것도 바뀌지 않는다', async () => {
    session = { authenticated: false }
    const before = JSON.stringify(db)
    const responses = await Promise.all([
      listAct(new NextRequest('http://localhost/api/activity-categories?scope=manage')),
      createAct(json('POST', { name: '새것' })),
      patchAct(json('PATCH', { name: '바꿈' }), params(A_CULTURE)),
      deleteAct(json('DELETE', {}), params(A_CULTURE)),
      orderAct(json('PUT', { ids: [A_CULTURE, A_LEISURE, A_NATURE] })),
    ])
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401, 401])
    expect(JSON.stringify(db)).toBe(before)
  })
})

describe('카테고리 관리 · 추가', () => {
  it('내 커플 소유로 만들어지고 미분류 바로 앞에 놓인다(미분류는 맨 끝)', async () => {
    const res = await createAct(json('POST', { name: '  오락  ', icon_key: 'Popcorn', couple_id: COUPLE_B }))
    const { data } = await res.json()
    expect(res.status).toBe(201)
    const created = row('activity_categories', data.id)!
    expect(created.couple_id).toBe(COUPLE_A) // 본문의 couple_id 는 무시
    expect(created.name).toBe('오락') // 앞뒤 공백 제거
    expect(created.icon_key).toBe('Popcorn')
    expect(created.is_default).toBe(false)
    expect(created.sort_order).toBe(4) // 마지막 일반(자연=3) + 1
    expect(row('activity_categories', A_UNC)!.sort_order).toBe(5)
  })

  it('아이콘을 생략하면 기본 아이콘(Tag)', async () => {
    const { data } = await (await createAct(json('POST', { name: '새것' }))).json()
    expect(row('activity_categories', data.id)!.icon_key).toBe('Tag')
  })

  it.each([
    ['빈 이름', { name: '' }],
    ['공백뿐인 이름', { name: '   ' }],
    ['너무 긴 이름', { name: '가'.repeat(13) }],
    ['이름 없음', {}],
    ['허용 목록에 없는 아이콘', { name: '새것', icon_key: 'NoSuchIcon' }],
  ])('%s 는 400 이고 만들어지지 않는다', async (_label, body) => {
    const before = db.activity_categories.length
    const res = await createAct(json('POST', body))
    expect(res.status).toBe(400)
    expect(db.activity_categories).toHaveLength(before)
  })

  it('같은 커플 안의 이름 중복은 409 — 숨긴 카테고리 이름도 포함', async () => {
    expect((await createAct(json('POST', { name: '레저' }))).status).toBe(409)
    expect((await createAct(json('POST', { name: '자연' }))).status).toBe(409)
  })

  it('다른 커플에 있는 이름은 중복이 아니다(커플별 독립)', async () => {
    db.activity_categories.push(cat('b0000000-0000-4000-8000-0000000000aa', COUPLE_B, '오락', 3))
    expect((await createAct(json('POST', { name: '오락' }))).status).toBe(201)
  })

  it('다이닝도 같은 구현으로 동작한다', async () => {
    const { data } = await (await createPlc(json('POST', { name: '브런치', icon_key: 'EggFried' }))).json()
    expect(row('place_categories', data.id)!.couple_id).toBe(COUPLE_A)
    expect(row('place_categories', P_A_UNC)!.sort_order).toBe(3)
  })
})

describe('카테고리 관리 · 이름·아이콘·숨김', () => {
  it('이름과 아이콘을 바꾼다', async () => {
    const res = await patchAct(json('PATCH', { name: '문화생활', icon_key: 'Film' }), params(A_CULTURE))
    expect(res.status).toBe(200)
    expect(row('activity_categories', A_CULTURE)).toMatchObject({ name: '문화생활', icon_key: 'Film' })
  })

  it('숨기고 숨김 해제한다', async () => {
    await patchAct(json('PATCH', { is_hidden: true }), params(A_CULTURE))
    expect(row('activity_categories', A_CULTURE)!.is_hidden).toBe(true)
    await patchAct(json('PATCH', { is_hidden: false }), params(A_NATURE))
    expect(row('activity_categories', A_NATURE)!.is_hidden).toBe(false)
  })

  it('다른 이름과 겹치면 409, 자기 이름 그대로는 통과', async () => {
    expect((await patchAct(json('PATCH', { name: '레저' }), params(A_CULTURE))).status).toBe(409)
    expect((await patchAct(json('PATCH', { name: '문화' }), params(A_CULTURE))).status).toBe(200)
  })

  it.each([
    ['빈 이름', { name: ' ' }],
    ['긴 이름', { name: '가'.repeat(13) }],
    ['없는 아이콘', { icon_key: 'Nope' }],
    ['빈 본문', {}],
  ])('%s 는 400', async (_label, body) => {
    expect((await patchAct(json('PATCH', body), params(A_CULTURE))).status).toBe(400)
    expect(row('activity_categories', A_CULTURE)!.name).toBe('문화')
  })

  it('미분류는 이름 변경·숨김이 400 이다(API 에서도 막는다)', async () => {
    expect((await patchAct(json('PATCH', { name: '기타' }), params(A_UNC))).status).toBe(400)
    expect((await patchAct(json('PATCH', { is_hidden: true }), params(A_UNC))).status).toBe(400)
    expect(row('activity_categories', A_UNC)).toMatchObject({ name: '미분류', is_hidden: false })
  })

  it('다른 커플의 카테고리는 404 이고 값이 그대로다 — 없는 id 와 응답이 같다', async () => {
    const before = snapshotB()
    const other = await patchAct(json('PATCH', { name: '탈취', is_hidden: true }), params(B_LEISURE))
    const missing = await patchAct(json('PATCH', { name: '탈취', is_hidden: true }), params(MISSING))
    expect(other.status).toBe(404)
    expect(missing.status).toBe(404)
    expect(await other.json()).toEqual(await missing.json())
    expect(snapshotB()).toBe(before)
  })

  it('다이닝 — 다른 커플은 404, 미분류는 막힌다', async () => {
    const before = snapshotB()
    expect((await patchPlc(json('PATCH', { name: '탈취' }), params(P_B_HAN))).status).toBe(404)
    expect((await patchPlc(json('PATCH', { name: '기타' }), params(P_A_UNC))).status).toBe(400)
    expect(snapshotB()).toBe(before)
  })
})

describe('카테고리 관리 · 삭제', () => {
  it('연결된 항목을 미분류로 옮긴 뒤 카테고리를 지운다 — 항목은 유실되지 않는다', async () => {
    const res = await deleteAct(json('DELETE', {}), params(A_CULTURE))
    const { data } = await res.json()
    expect(res.status).toBe(200)
    expect(data.moved).toBe(2)
    expect(row('activity_categories', A_CULTURE)).toBeUndefined()
    expect(row('activities', 'act-a1')!.category_id).toBe(A_UNC)
    expect(row('activities', 'act-a2')!.category_id).toBe(A_UNC)
    expect(row('activities', 'act-a3')!.category_id).toBe(A_LEISURE) // 다른 카테고리 항목은 그대로
    expect(db.activities.filter((a) => a.couple_id === COUPLE_A)).toHaveLength(3)
  })

  it('연결된 항목이 없으면 moved 0', async () => {
    const { data } = await (await deleteAct(json('DELETE', {}), params(A_NATURE))).json()
    expect(data.moved).toBe(0)
    expect(row('activity_categories', A_NATURE)).toBeUndefined()
  })

  it('미분류는 삭제할 수 없다(400)', async () => {
    const res = await deleteAct(json('DELETE', {}), params(A_UNC))
    expect(res.status).toBe(400)
    expect(row('activity_categories', A_UNC)).toBeDefined()
  })

  it('미분류가 없는 비정상 상태에서는 항목을 옮길 곳이 없어 삭제를 거부한다(409)', async () => {
    db.activity_categories = db.activity_categories.filter((r) => r.id !== A_UNC)
    const res = await deleteAct(json('DELETE', {}), params(A_CULTURE))
    expect(res.status).toBe(409)
    expect(row('activity_categories', A_CULTURE)).toBeDefined()
    expect(row('activities', 'act-a1')!.category_id).toBe(A_CULTURE)
  })

  it('다른 커플의 카테고리는 404 — 카테고리와 B 의 항목이 그대로다', async () => {
    const before = snapshotB()
    expect((await deleteAct(json('DELETE', {}), params(B_LEISURE))).status).toBe(404)
    expect((await deleteAct(json('DELETE', {}), params(MISSING))).status).toBe(404)
    expect(snapshotB()).toBe(before)
  })

  it('다이닝도 항목을 미분류로 옮기고 지운다', async () => {
    const { data } = await (await deletePlc(json('DELETE', {}), params(P_A_HAN))).json()
    expect(data.moved).toBe(1)
    expect(row('places', 'plc-a1')!.category_id).toBe(P_A_UNC)
    expect(row('place_categories', P_A_HAN)).toBeUndefined()
    expect(row('places', 'plc-b1')!.category_id).toBe(P_B_HAN)
  })
})

describe('카테고리 관리 · 순서', () => {
  it('보낸 순서대로 정렬되고 미분류는 항상 맨 끝이다(숨긴 것도 포함)', async () => {
    const res = await orderAct(json('PUT', { ids: [A_NATURE, A_CULTURE, A_LEISURE] }))
    expect(res.status).toBe(200)
    expect(row('activity_categories', A_NATURE)!.sort_order).toBe(1)
    expect(row('activity_categories', A_CULTURE)!.sort_order).toBe(2)
    expect(row('activity_categories', A_LEISURE)!.sort_order).toBe(3)
    expect(row('activity_categories', A_UNC)!.sort_order).toBe(4)
  })

  it.each([
    ['다른 커플의 id 가 섞임', () => [A_LEISURE, A_CULTURE, B_LEISURE]],
    ['id 누락', () => [A_LEISURE, A_CULTURE]],
    ['중복', () => [A_LEISURE, A_LEISURE, A_CULTURE]],
    ['미분류 포함', () => [A_LEISURE, A_CULTURE, A_NATURE, A_UNC]],
    ['없는 id', () => [A_LEISURE, A_CULTURE, MISSING]],
  ])('%s 는 400 이고 아무것도 바뀌지 않는다', async (_label, make) => {
    const before = JSON.stringify(db)
    const res = await orderAct(json('PUT', { ids: make() }))
    expect(res.status).toBe(400)
    expect(JSON.stringify(db)).toBe(before)
  })

  it('다이닝 — 다른 커플 id 는 400, B 의 순서는 그대로', async () => {
    const before = snapshotB()
    expect((await orderPlc(json('PUT', { ids: [P_B_HAN] }))).status).toBe(400)
    expect(snapshotB()).toBe(before)
  })
})
