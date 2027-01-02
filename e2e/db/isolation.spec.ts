import { test, expect, type Page, type PlaywrightWorkerArgs } from '@playwright/test'
import bcrypt from 'bcryptjs'
import { coupleSessionCookies, legacySessionCookies, readSessionCookie } from '../helpers/auth'
import { typePasscode } from '../helpers/passcode'
import {
  refs,
  resetStub,
  stubInsert,
  stubRawDelete,
  stubRowById,
  stubRows,
} from '../helpers/stub'

/**
 * 커플 데이터 격리 + 인증 회귀 — 실제 브라우저, 실제 HTTP, 실제 라우트.
 *
 * 기존 위저드 스펙과 다른 점: /api/* 를 mocking 하지 않는다. 요청은 브라우저 →
 * Next 서버 → 미들웨어 → 라우트 핸들러 → supabase-js → PostgREST 스텁까지 전 구간을
 * 실제로 흐른다. 그래서 "서버가 남의 커플 행을 실제로 걸러내는가"를 볼 수 있다.
 *
 * 프로덕션에는 커플이 1개뿐이라 침범 테스트가 불가능하다. 스텁 DB 에 커플 A/B 를
 * 심어(e2e/stub/seed.json) A 의 세션으로 B 의 데이터를 노리는 경로를 전부 확인한다.
 *
 * 응답 코드만 보지 않는다 — 404 를 주면서 행을 지웠을 수도, 200 을 주면서 아무것도
 * 안 바꿨을 수도 있다. 침범 시도 뒤에는 항상 스텁 DB 의 최종 상태를 함께 본다.
 */

/** 커플 A 로 "로그인"한다(스텁 DB 에 실제로 존재하는 커플 — 세션 검증도 DB 를 거친다). */
async function loginAsA(page: Page) {
  await page.context().addCookies(
    await coupleSessionCookies({ coupleId: refs.coupleA, userId: refs.userA })
  )
}

async function loginAsB(page: Page) {
  await page.context().addCookies(
    await coupleSessionCookies({ coupleId: refs.coupleB, userId: refs.userB })
  )
}

/** solo/paired 시나리오의 커플로 로그인한다(멤버 1명 → 초대 발송 주체). */
async function loginAsSolo(page: Page) {
  await page.context().addCookies(
    await coupleSessionCookies({ coupleId: refs.soloCouple, userId: refs.soloUser })
  )
}

/** paired 시나리오에서 나중에 합류한 파트너로 로그인한다. */
async function loginAsPartner(page: Page) {
  await page.context().addCookies(
    await coupleSessionCookies({ coupleId: refs.soloCouple, userId: refs.partnerUser })
  )
}

/**
 * 초대 토큰을 원문을 알고 있는 상태로 심는다.
 *
 * 앱이 만든 토큰은 bcrypt 해시로만 저장되어 원문을 DB 에서 꺼낼 수 없다
 * (§ src/lib/auth/tokens.ts). 초대 링크를 실제로 열어보는 스펙은 원문이 필요하므로
 * 발송 API 를 거치지 않고 직접 심는다 — 발송 API 의 동작은 별도 테스트에서 본다.
 *
 * couple_id 는 015 가 추가한 초대 스코프 컬럼이다. 이 값이 없으면 수락 라우트가
 * 어느 커플에 붙일지 알 수 없어 invalid_token 으로 닫힌다.
 */
async function plantInvite(opts: {
  rawToken: string
  email: string
  coupleId: string
  expiresInMinutes?: number
}) {
  await stubInsert('email_tokens', {
    token_hash: await bcrypt.hash(opts.rawToken, 10),
    purpose: 'invite_partner',
    target_email: opts.email,
    couple_id: opts.coupleId,
    expires_at: new Date(
      Date.now() + (opts.expiresInMinutes ?? 24 * 60) * 60 * 1000
    ).toISOString(),
    used_at: null,
  })
}

interface StubUserRow {
  id: string
  couple_id: string
  email: string
  email_verified: boolean
}

interface StubTokenRow {
  id: string
  purpose: string
  target_email: string
  couple_id: string | null
  expires_at: string
  used_at: string | null
}

/**
 * 로그인된 브라우저 안에서 API 를 직접 호출한다.
 *
 * 세션 쿠키가 그대로 실린 실제 요청이다 — 남의 행 id 를 알아낸 사용자가 콘솔에서
 * 할 수 있는 일과 동일하다. UI 를 거치지 않는 이유가 바로 이것으로, 화면에 버튼이
 * 없어도 서버가 막아야 한다.
 */
async function apiCall(
  page: Page,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  return page.evaluate(
    async ([method, path, bodyJson]) => {
      const init: RequestInit = { method, headers: {} }
      if (bodyJson) {
        init.headers = { 'Content-Type': 'application/json' }
        init.body = bodyJson as string
      }
      const res = await fetch(path as string, init)
      let json: Record<string, unknown> | null = null
      try { json = await res.json() } catch { json = null }
      return { status: res.status, json }
    },
    [method, path, body === undefined ? null : JSON.stringify(body)] as const
  )
}

/**
 * 목록이 그려질 때까지 기다린다.
 *
 * react-query 로딩이 끝나면 카드(h3 제목) 또는 빈 상태 문구 중 하나가 나온다
 * (§ ListView 의 EmptyState). 둘 중 무엇이든 나오면 "서버 응답을 받아 렌더를 끝냈다"는
 * 뜻이므로, 이 시점 이후의 "안 보인다" 단정이 로딩 중 스냅샷이 아님을 보장한다.
 */
async function waitForList(page: Page) {
  const rendered = page
    .locator('h3')
    .first()
    .or(page.getByText('찾으시는 항목이 없어요 💜'))
    .or(page.getByText(/추가해 보세요/))
  await expect(rendered.first()).toBeVisible({ timeout: 15_000 })
}

test.beforeEach(async () => {
  await resetStub('twoCouples')
})

// ──────────────────────────────────────────────
// 1. 목록 — 커플 B 데이터가 화면에 없다
// ──────────────────────────────────────────────
test.describe('격리 · 목록 조회', () => {
  test('커플 A 세션의 액티비티 목록에 커플 B 데이터가 보이지 않는다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list')
    await waitForList(page)

    await expect(page.getByText(refs.titleActA1)).toBeVisible()
    await expect(page.getByText(refs.titleActA2)).toBeVisible()
    await expect(page.getByText(refs.titleActB1)).toHaveCount(0)
  })

  test('커플 A 세션의 다이닝 목록에 커플 B 데이터가 보이지 않는다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list?tab=place')
    await waitForList(page)

    await expect(page.getByText(refs.titlePlcA1)).toBeVisible()
    await expect(page.getByText(refs.titlePlcB1)).toHaveCount(0)
  })

  test('검색으로도 커플 B 데이터를 끌어올 수 없다', async ({ page }) => {
    await loginAsA(page)
    // "비밀"은 커플 B 행의 제목·메모에만 있는 단어다(서버의 or(title.ilike, memo.ilike) 경로).
    await page.goto('/list?q=비밀')
    await waitForList(page)

    await expect(page.getByText(refs.titleActB1)).toHaveCount(0)
    await expect(page.getByText(refs.titleActA1)).toHaveCount(0) // 검색 자체는 동작한다(A 것도 안 걸림)
  })

  test('홈 대시보드 집계에 커플 B 의 개수·제목이 섞이지 않는다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/')

    // 커플 A 의 위시리스트는 액티비티 2건 / 다이닝 1건. B 의 2건은 포함되지 않아야 한다.
    const stats = await apiCall(page, 'GET', '/api/dashboard/stats')
    expect(stats.status).toBe(200)
    expect(stats.json).toMatchObject({ wishlistActivities: 2, wishlistPlaces: 1 })
    expect(stats.json?.wishlistActivityTitles).not.toContain(refs.titleActB1)
  })
})

// ──────────────────────────────────────────────
// 2. 상세 URL 직접 접근 — 404
// ──────────────────────────────────────────────
test.describe('격리 · 상세 직접 접근', () => {
  test('커플 B 소유 액티비티 URL 로 직접 들어가면 404 다', async ({ page }) => {
    await loginAsA(page)
    const res = await page.goto(`/activities/${refs.actB1}`)

    expect(res?.status()).toBe(404)
    await expect(page.getByText(refs.titleActB1)).toHaveCount(0)
  })

  test('커플 B 소유 다이닝 URL 로 직접 들어가면 404 다', async ({ page }) => {
    await loginAsA(page)
    const res = await page.goto(`/places/${refs.plcB1}`)

    expect(res?.status()).toBe(404)
    await expect(page.getByText(refs.titlePlcB1)).toHaveCount(0)
  })

  test('본인 커플 상세는 정상적으로 열린다 (회귀)', async ({ page }) => {
    await loginAsA(page)
    const res = await page.goto(`/activities/${refs.actA1}`)

    expect(res?.status()).toBe(200)
    await expect(page.getByText(refs.titleActA1).first()).toBeVisible()
  })

  test('API 상세도 남의 행과 없는 행을 구별하지 않는다 (403 이 아니라 404)', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list')

    const foreign = await apiCall(page, 'GET', `/api/activities/${refs.actB1}`)
    const missing = await apiCall(page, 'GET', '/api/activities/does-not-exist-at-all')

    expect(foreign.status).toBe(404)
    expect(missing.status).toBe(404)
    // 존재 여부가 응답 차이로 새지 않아야 한다 — id 대입으로 열거할 수 없게 만든 지점.
    expect(foreign.json).toEqual(missing.json)
  })
})

// ──────────────────────────────────────────────
// 3. 수정/삭제 침범 — 404 이고 DB 가 실제로 안 바뀐다
// ──────────────────────────────────────────────
test.describe('격리 · 수정/삭제 침범', () => {
  test('커플 B 소유 액티비티 PATCH → 404, 값이 그대로다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list')

    const res = await apiCall(page, 'PATCH', `/api/activities/${refs.actB1}`, { title: '탈취됨' })

    expect(res.status).toBe(404)
    const row = await stubRowById<{ title: string }>('activities', refs.actB1)
    expect(row?.title).toBe(refs.titleActB1)
  })

  test('커플 B 소유 액티비티 DELETE → 404, 행이 남아 있다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list')

    const res = await apiCall(page, 'DELETE', `/api/activities/${refs.actB1}`)

    expect(res.status).toBe(404)
    expect(await stubRowById('activities', refs.actB1)).toBeDefined()
  })

  test('커플 B 소유 다이닝 PATCH → 404, 값이 그대로다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list?tab=place')

    const res = await apiCall(page, 'PATCH', `/api/places/${refs.plcB1}`, { title: '탈취됨' })

    expect(res.status).toBe(404)
    const row = await stubRowById<{ title: string }>('places', refs.plcB1)
    expect(row?.title).toBe(refs.titlePlcB1)
  })

  test('커플 B 소유 다이닝 DELETE → 404, 행이 남아 있다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list?tab=place')

    const res = await apiCall(page, 'DELETE', `/api/places/${refs.plcB1}`)

    expect(res.status).toBe(404)
    expect(await stubRowById('places', refs.plcB1)).toBeDefined()
  })

  test('본인 커플 행의 수정·삭제는 정상 동작한다 (회귀)', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list')

    const patched = await apiCall(page, 'PATCH', `/api/activities/${refs.actA2}`, {
      title: '이름 바꾼 액티비티',
    })
    expect(patched.status).toBe(200)
    const row = await stubRowById<{ title: string }>('activities', refs.actA2)
    expect(row?.title).toBe('이름 바꾼 액티비티')

    const deleted = await apiCall(page, 'DELETE', `/api/activities/${refs.actA2}`)
    expect(deleted.status).toBe(200)
    expect(await stubRowById('activities', refs.actA2)).toBeUndefined()
  })
})

// ──────────────────────────────────────────────
// 4. 생성 — 소유자는 세션이 정하고, 남의 목록에 안 나타난다
// ──────────────────────────────────────────────
test.describe('격리 · 생성', () => {
  test('커플 A 가 만든 데이터가 커플 B 세션에서 보이지 않는다', async ({ page, browser }) => {
    await loginAsA(page)
    await page.goto('/list')

    const created = await apiCall(page, 'POST', '/api/activities', {
      title: 'A커플만 볼 수 있어야 하는 행',
      location_type: 'indoor',
      duration_bucket: 'half',
    })
    expect(created.status).toBe(201)
    const createdId = (created.json?.data as { id: string }).id

    // 소유자가 세션값으로 박혔는지 DB 에서 직접 확인한다.
    const row = await stubRowById<{ couple_id: string }>('activities', createdId)
    expect(row?.couple_id).toBe(refs.coupleA)

    // 커플 B 의 새 브라우저 컨텍스트로 확인 — 쿠키가 섞이지 않게 컨텍스트를 분리한다.
    const contextB = await browser.newContext()
    const pageB = await contextB.newPage()
    await loginAsB(pageB)
    await pageB.goto('/list')
    await waitForList(pageB)

    await expect(pageB.getByText('A커플만 볼 수 있어야 하는 행')).toHaveCount(0)
    await expect(pageB.getByText(refs.titleActB1)).toBeVisible()

    const detail = await apiCall(pageB, 'GET', `/api/activities/${createdId}`)
    expect(detail.status).toBe(404)

    await contextB.close()
  })

  test('클라이언트가 보낸 couple_id 는 무시되고 세션 커플로 생성된다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/list')

    const created = await apiCall(page, 'POST', '/api/activities', {
      title: 'B커플 소유로 심으려는 행',
      location_type: 'indoor',
      duration_bucket: 'half',
      couple_id: refs.coupleB, // 침범 시도
    })
    expect(created.status).toBe(201)

    const createdId = (created.json?.data as { id: string }).id
    const row = await stubRowById<{ couple_id: string }>('activities', createdId)
    expect(row?.couple_id).toBe(refs.coupleA)
  })

  test('UI 로 다이닝을 등록하면 세션 커플 소유로 저장된다 (회귀)', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/places/new')

    await page.getByLabel('제목').fill('E2E 새 다이닝')
    await page.getByLabel('지역').fill('망원동')
    // 식사 시간은 하나 이상 필수(서버 스키마와 동일 제약).
    await page.getByRole('button', { name: '점심', exact: true }).click()
    await page.getByRole('button', { name: '다이닝 등록하기' }).click()

    // 등록 성공 시 상세로 이동한다(§ PlaceForm.onSubmit).
    await page.waitForURL(/\/places\/[0-9a-f-]+/, { timeout: 15_000 })

    const rows = await stubRows<{ title: string; couple_id: string }>('places')
    const created = rows.find((r) => r.title === 'E2E 새 다이닝')
    expect(created).toBeDefined()
    // 014 에서 couple_id 가 NOT NULL 이 됐고 스텁도 그 제약을 재현한다 —
    // 라우트가 세션값을 채우지 않으면 여기서 등록 자체가 실패한다.
    expect(created?.couple_id).toBe(refs.coupleA)
  })
})

// ──────────────────────────────────────────────
// 5. 인증 회귀
// ──────────────────────────────────────────────
test.describe('인증 회귀', () => {
  test('couple_id 없는 구 세션은 /lock 으로 리다이렉트된다', async ({ page }) => {
    await page.context().addCookies(await legacySessionCookies())
    await page.goto('/')

    await expect(page).toHaveURL(/\/lock$/)
    // 만료 처리이므로 세션 쿠키도 지워져야 한다 — 다음 요청이 같은 쿠키로 재시도되면 안 된다.
    const cookies = await page.context().cookies()
    expect(cookies.find((c) => c.name === 'today-date-session')?.value ?? '').toBe('')
  })

  test('세션 없이 보호 경로에 접근하면 /lock 으로 보낸다', async ({ page }) => {
    await page.goto('/list')

    await expect(page).toHaveURL(/\/lock$/)
  })

  /**
   * 삼선 메뉴의 로그아웃 — 항목이 여러 개가 된 뒤에도 같은 자리에서 같은 일을 하는가.
   *
   * 메뉴가 "로그아웃 하나"에서 "항목 목록"으로 바뀌면서(§ HomeMenu) 액션 항목이
   * 링크 항목과 한 배열에서 렌더된다. 세션을 실제로 끊는 유일한 항목이므로 회귀를 본다.
   */
  test('메뉴에서 로그아웃하면 /lock 으로 나가고 세션 쿠키가 지워진다 (회귀)', async ({
    page,
  }) => {
    await loginAsA(page)
    await page.goto('/')

    await page.getByRole('button', { name: '메뉴' }).click()
    await page.getByRole('menuitem', { name: '로그아웃' }).click()

    await page.waitForURL(/\/lock$/, { timeout: 15_000 })
    expect(await readSessionCookie(page)).toBeNull()
  })

  test('초대 링크 없이 신규 이메일로 가입하면 SOLO 상태로 정상 진입한다', async ({ page }) => {
    // 커플이 0개인 상태에서 시작 — 최초 설정 플로우.
    await resetStub('empty')

    await page.goto('/setup')
    await expect(page).toHaveURL(/\/setup/)

    // 1) 이메일 입력 → 인증 메일 발송 요청.
    //    RESEND_FROM_EMAIL 이 비어 있어 실제 발송은 실패하지만, send-verify 는
    //    사용자 열거 방지를 위해 항상 200 을 준다(§ src/app/api/auth/setup/send-verify).
    await page.getByLabel('이메일 주소').fill(refs.signupEmail)
    await page.getByRole('button', { name: '인증 메일 발송' }).click()

    // 2단계(메일 확인 안내)로 넘어갔는지 = send-verify 가 200 을 준 것.
    await expect(page.getByText('메일을 확인해 주세요')).toBeVisible({ timeout: 15_000 })

    // 커플·사용자 행이 실제로 만들어졌는지 DB 에서 확인한다.
    await expect
      .poll(async () => (await stubRows('users')).length, { timeout: 15_000 })
      .toBe(1)
    const couples = await stubRows<{ id: string }>('couples')
    expect(couples).toHaveLength(1)
    const users = await stubRows<{ email: string; couple_id: string; email_verified: boolean }>('users')
    expect(users[0].email).toBe(refs.signupEmail)
    expect(users[0].couple_id).toBe(couples[0].id)
    expect(users[0].email_verified).toBe(false)

    // 2) 이메일 인증 — 토큰은 bcrypt 해시로만 저장되어 원문을 DB 에서 꺼낼 수 없다
    //    (§ src/lib/auth/tokens.ts). 그래서 원문을 아는 토큰을 직접 심는다.
    const rawToken = 'e2e-verify-token-for-solo-signup'
    await stubInsert('email_tokens', {
      token_hash: await bcrypt.hash(rawToken, 10),
      purpose: 'verify_email',
      target_email: refs.signupEmail,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      used_at: null,
    })

    await page.goto(`/setup/verify?token=${rawToken}`)
    await expect
      .poll(
        async () => (await stubRows<{ email_verified: boolean }>('users'))[0]?.email_verified,
        { timeout: 15_000 }
      )
      .toBe(true)

    // 3) 패스코드 설정. /setup/verify 는 서버 컴포넌트가 검증 후
    //    /setup?verified=true 로 리다이렉트하고, 그 화면이 3단계(패스코드)로 열린다.
    await expect(page).toHaveURL(/\/setup\?verified=true/)
    await expect(page.getByText('패스코드 설정')).toBeVisible()

    // PasscodeInput 은 물리 키보드 입력을 받는다(§ src/components/PasscodeInput.tsx).
    // 6자리를 채우면 확인 단계로 넘어가고, 같은 값을 다시 넣어야 API 가 호출된다.
    await typePasscode(page, '135791')
    await expect(page.getByText('패스코드 확인')).toBeVisible()
    await typePasscode(page, '135791')

    // 설정 완료 → 홈으로 이동(§ onConfirmPasscodeComplete 의 router.push('/')).
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    // 커플에 패스코드가 저장됐는지 = 설정 완료(SOLO) 조건 충족.
    const couplesAfter = await stubRows<{ passcode_hash: string | null }>('couples')
    expect(couplesAfter[0].passcode_hash).toBeTruthy()

    // SOLO 상태(커플 1 + 사용자 1)로 앱을 정상 사용할 수 있어야 한다.
    await expect(page).not.toHaveURL(/\/lock/)
    await expect(page).not.toHaveURL(/\/setup/)

    const stats = await apiCall(page, 'GET', '/api/dashboard/stats')
    expect(stats.status).toBe(200)
    expect(stats.json).toMatchObject({ wishlistActivities: 0, wishlistPlaces: 0 })
  })
})

// ──────────────────────────────────────────────
// 6. 파트너 초대 — SOLO → PAIRED 전환
//
// solo 시나리오(커플 1 + 사용자 1 + 위시리스트 3건)와 paired 시나리오(같은 커플에
// 사용자 2)를 오가며, 발송 가드·수락 처리·전환 후 격리 유지를 전 구간 실제 HTTP 로 본다.
// 응답 코드만 보지 않는다 — 초대 실패는 "토큰이 안 만들어졌는가", 수락 성공은
// "users 행이 그 커플에 붙었는가"까지 스텁 DB 에서 확인한다.
// ──────────────────────────────────────────────
test.describe('파트너 초대 · 발송', () => {
  test('SOLO 상태에서 초대를 보내면 24시간 invite_partner 토큰이 그 커플로 생긴다', async ({
    page,
  }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    const sent = await apiCall(page, 'POST', '/api/auth/invite', {
      email: refs.partnerEmail,
    })
    expect(sent.status).toBe(200)

    const tokens = await stubRows<StubTokenRow>('email_tokens')
    expect(tokens).toHaveLength(1)
    expect(tokens[0].purpose).toBe('invite_partner')
    expect(tokens[0].target_email).toBe(refs.partnerEmail)
    // 015 의 초대 스코프 컬럼 — 수락 시 어느 커플에 붙일지가 여기서만 온다.
    expect(tokens[0].couple_id).toBe(refs.soloCouple)
    expect(tokens[0].used_at).toBeNull()

    // 만료 24시간(±5분 여유 — 서버 시계와 테스트 시계의 차이만 허용).
    const ttlMinutes = (new Date(tokens[0].expires_at).getTime() - Date.now()) / 60_000
    expect(ttlMinutes).toBeGreaterThan(24 * 60 - 5)
    expect(ttlMinutes).toBeLessThan(24 * 60 + 5)

    // 발송은 users 를 만들지 않는다 — 합류는 수락 시점에만 일어난다.
    expect(await stubRows('users')).toHaveLength(1)
  })

  test('이미 가입된 이메일(본인)로는 발송 자체가 막힌다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    const sent = await apiCall(page, 'POST', '/api/auth/invite', {
      email: refs.soloEmail,
    })

    expect(sent.status).toBe(409)
    expect(sent.json?.error).toBe('이미 가입된 이메일입니다.')
    // 토큰이 만들어지지 않았는지까지 본다 — 409 를 주면서 토큰만 남기면
    // 그 링크로 users.email unique 위반을 향해 걸어 들어가게 된다.
    expect(await stubRows('email_tokens')).toHaveLength(0)
  })

  test('다른 커플에 이미 등록된 이메일로도 발송이 막힌다', async ({ page }) => {
    await resetStub('solo')
    // 다른 커플 소속 사용자를 심는다(users.email 은 전역 unique — 이 이메일은 어느 커플에도
    // 새로 붙을 수 없다). 커플 행은 심지 않는다: 미들웨어의 "커플이 1개인가" 판정을
    // 흔들지 않으면서 "이 이메일은 이미 남의 것"이라는 사실만 만들면 충분하다.
    await stubInsert('users', {
      couple_id: refs.coupleB,
      email: refs.outsiderEmail,
      email_verified: true,
    })

    await loginAsSolo(page)
    await page.goto('/')

    const sent = await apiCall(page, 'POST', '/api/auth/invite', {
      email: refs.outsiderEmail,
    })

    expect(sent.status).toBe(409)
    expect(sent.json?.error).toBe('이미 가입된 이메일입니다.')
    expect(await stubRows('email_tokens')).toHaveLength(0)
  })

  test('재초대하면 그 커플의 기존 대기 초대가 무효화된다 (유효한 초대는 항상 한 장)', async ({
    page,
  }) => {
    await resetStub('solo')
    // 먼저 보낸 초대 — 대상 이메일이 다르므로 (purpose, target_email) 기준 정리로는 안 지워진다.
    await plantInvite({
      rawToken: 'e2e-first-invite-token',
      email: 'first-invitee@example.com',
      coupleId: refs.soloCouple,
    })

    await loginAsSolo(page)
    await page.goto('/')

    const sent = await apiCall(page, 'POST', '/api/auth/invite', {
      email: refs.partnerEmail,
    })
    expect(sent.status).toBe(200)

    const tokens = await stubRows<StubTokenRow>('email_tokens')
    expect(tokens).toHaveLength(1)
    expect(tokens[0].target_email).toBe(refs.partnerEmail)

    // 무효화된 링크로는 합류할 수 없어야 한다.
    await page.goto('/invite?token=e2e-first-invite-token')
    await expect(page).toHaveURL(/\/lock\?invite=invalid$/)
    expect(await stubRows('users')).toHaveLength(1)
  })

  test('PAIRED 상태에서는 초대 발송이 차단된다', async ({ page }) => {
    await resetStub('paired')
    await loginAsSolo(page)
    await page.goto('/')

    const sent = await apiCall(page, 'POST', '/api/auth/invite', {
      email: 'third-person@example.com',
    })

    expect(sent.status).toBe(409)
    expect(sent.json?.error).toBe('이미 파트너와 연결되어 있습니다.')
    expect(await stubRows('email_tokens')).toHaveLength(0)
    expect(await stubRows('users')).toHaveLength(2)
  })

  test('세션 없이 초대 API 를 호출하면 401 이다', async ({ page }) => {
    await resetStub('solo')
    await page.goto('/lock')

    const sent = await apiCall(page, 'POST', '/api/auth/invite', {
      email: refs.partnerEmail,
    })

    expect(sent.status).toBe(401)
    expect(await stubRows('email_tokens')).toHaveLength(0)
  })
})

test.describe('파트너 초대 · 화면', () => {
  test('SOLO 홈에 초대 진입점이 있고 화면에서 초대를 보낼 수 있다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    // 홈의 진입점은 "아직 페어링 안 됨"을 알리는 안내 배너다(§ HomeDashboard PartnerInviteNotice).
    await page.getByRole('link', { name: /파트너를 초대해/ }).click()
    await page.waitForURL(/\/partner$/, { timeout: 15_000 })

    await page.getByLabel('파트너 이메일').fill(refs.partnerEmail)
    await page.getByRole('button', { name: '초대 메일 보내기' }).click()

    await expect(page.getByText('초대 메일을 보냈어요').first()).toBeVisible({
      timeout: 15_000,
    })

    const tokens = await stubRows<StubTokenRow>('email_tokens')
    expect(tokens).toHaveLength(1)
    expect(tokens[0].target_email).toBe(refs.partnerEmail)
    expect(tokens[0].couple_id).toBe(refs.soloCouple)
  })

  test('PAIRED 홈에는 초대 진입점이 없고 /partner 는 홈으로 되돌린다', async ({ page }) => {
    await resetStub('paired')
    await loginAsSolo(page)
    await page.goto('/')

    // 통계 섹션이 그려질 때까지 기다린 뒤 "없다"를 단정한다(로딩 중 스냅샷 방지).
    await expect(page.getByText('가보고 싶은 곳').first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('아직 혼자 쓰고 있어요')).toHaveCount(0)
    await expect(page.getByRole('link', { name: /파트너를 초대해/ })).toHaveCount(0)

    await page.goto('/partner')
    await expect(page).toHaveURL(/\/$/)
  })

  test('이미 가입된 이메일로 화면에서 초대하면 오류를 그대로 알려준다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/partner')

    await page.getByLabel('파트너 이메일').fill(refs.soloEmail)
    await page.getByRole('button', { name: '초대 메일 보내기' }).click()

    // 사용자 열거 방지를 적용하지 않는 유일한 인증 경로다 — 초대가 왜 실패했는지
    // 알려주지 않으면 파트너가 메일을 못 받은 이유를 알 방법이 없다.
    await expect(page.getByText('이미 가입된 이메일입니다.')).toBeVisible({ timeout: 15_000 })
    expect(await stubRows('email_tokens')).toHaveLength(0)
  })
})

test.describe('파트너 초대 · 수락', () => {
  const RAW_INVITE = 'e2e-invite-token-for-partner-join'

  test('초대 링크로 들어오면 이메일 인증 없이 /lock 으로 가고 기존 패스코드로 세션이 발급된다', async ({
    page,
  }) => {
    await resetStub('solo')
    await plantInvite({
      rawToken: RAW_INVITE,
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
    })

    // 세션 쿠키 없이 들어온다 — 초대받은 사람은 아직 계정이 없다.
    // 이 요청이 /setup 이나 /lock 으로 튕기지 않는 것이 미들웨어 OPEN_PREFIXES 에
    // /invite 가 열려 있다는 증거다.
    await page.goto(`/invite?token=${RAW_INVITE}`)

    await expect(page).toHaveURL(/\/lock\?joined=1$/)
    await expect(page.getByText('파트너 연결이 완료됐어요 💜')).toBeVisible()

    // 새 커플이 만들어지지 않고 기존 커플에 users 행이 붙었는지 DB 에서 확인한다.
    expect(await stubRows('couples')).toHaveLength(1)
    const users = await stubRows<StubUserRow>('users')
    expect(users).toHaveLength(2)
    const partner = users.find((u) => u.email === refs.partnerEmail)
    expect(partner?.couple_id).toBe(refs.soloCouple)
    // 토큰 클릭 자체가 메일함 소유 증명 — 별도 인증 메일을 거치지 않는다.
    expect(partner?.email_verified).toBe(true)

    // 인증 메일 토큰이 새로 생기지 않았는지(= 인증 단계를 건너뛰었는지)도 본다.
    const tokens = await stubRows<StubTokenRow>('email_tokens')
    expect(tokens.filter((t) => t.purpose === 'verify_email')).toHaveLength(0)
    expect(tokens.find((t) => t.purpose === 'invite_partner')?.used_at).not.toBeNull()

    // 패스코드는 새로 설정하지 않는다 — 커플의 기존 패스코드를 그대로 입력한다.
    // (PasscodeInput 은 window keydown 을 받는다 — § src/components/PasscodeInput.tsx)
    await typePasscode(page, refs.soloPasscode)
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    // 세션이 "먼저 만들어진 사용자"가 아니라 방금 합류한 파트너로 발급됐는지.
    // 화면으로는 구분할 수 없다(데이터가 같다) — 서버가 심은 쿠키를 직접 열어 본다.
    const session = await readSessionCookie(page)
    expect(session?.authenticated).toBe(true)
    expect(session?.couple_id).toBe(refs.soloCouple)
    expect(session?.user_id).toBe(partner?.id)
    expect(session?.user_id).not.toBe(refs.soloUser)

    // 커플의 기존 데이터가 새 세션에서 그대로 보인다.
    const stats = await apiCall(page, 'GET', '/api/dashboard/stats')
    expect(stats.status).toBe(200)
    expect(stats.json).toMatchObject({ wishlistActivities: 2, wishlistPlaces: 1 })

    // 커플이 PAIRED 가 됐으므로 홈에서 초대 진입점이 사라진다.
    await expect(page.getByRole('link', { name: /파트너 초대/ })).toHaveCount(0)
  })

  test('수락 직후 로그인한 기기는 이후 재로그인에도 그 파트너로 유지된다', async ({ page }) => {
    await resetStub('solo')
    await plantInvite({
      rawToken: RAW_INVITE,
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
    })

    await page.goto(`/invite?token=${RAW_INVITE}`)
    await typePasscode(page, refs.soloPasscode)
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    const joined = (await readSessionCookie(page))?.user_id
    const users = await stubRows<StubUserRow>('users')
    expect(joined).toBe(users.find((u) => u.email === refs.partnerEmail)?.id)

    /*
     * 여기가 이 기능의 핵심이다. pending-user 쪽지는 1회용이라 두 번째 로그인에는
     * 없다. 예전에는 그래서 "먼저 만들어진 사용자"(초대자)로 수렴해, 초대받은 사람이
     * 파트너 화면에서 자기 이메일을 상대로 봤다. 이제는 첫 로그인이 심은 기기 기억이
     * 그 역할을 이어받는다(§ lib/auth/deviceUser.ts).
     */
    await page.context().clearCookies({ name: 'today-date-session' })
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    expect((await readSessionCookie(page))?.user_id).toBe(joined)
    expect((await readSessionCookie(page))?.user_id).not.toBe(refs.soloUser)

    // 그래서 파트너 화면에는 초대자(상대)가 보인다 — 자기 이메일이 아니다.
    await page.goto('/partner/info')
    await expect(page.getByText(refs.soloEmail)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(refs.partnerEmail)).toHaveCount(0)
  })

  test('같은 초대 링크를 두 번 열어도 두 번째는 거부된다 (used_at)', async ({ page }) => {
    await resetStub('solo')
    await plantInvite({
      rawToken: RAW_INVITE,
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
    })

    await page.goto(`/invite?token=${RAW_INVITE}`)
    await expect(page).toHaveURL(/\/lock\?joined=1$/)
    expect(await stubRows('users')).toHaveLength(2)

    await page.goto(`/invite?token=${RAW_INVITE}`)
    await expect(page).toHaveURL(/\/lock\?invite=invalid$/)
    // 사용자 행이 하나 더 붙지 않았는지 — 세 번째 사람이 끼어드는 경로가 없어야 한다.
    expect(await stubRows('users')).toHaveLength(2)
  })

  test('이미 PAIRED 인 커플의 초대 링크는 수락되지 않는다', async ({ page }) => {
    await resetStub('paired')
    await plantInvite({
      rawToken: RAW_INVITE,
      email: 'third-person@example.com',
      coupleId: refs.soloCouple,
    })

    await page.goto(`/invite?token=${RAW_INVITE}`)

    await expect(page).toHaveURL(/\/lock\?invite=paired$/)
    await expect(page.getByText('이미 두 사람이 연결된 커플이에요')).toBeVisible()
    expect(await stubRows('users')).toHaveLength(2)
  })

  /**
   * 이 경로는 두 겹으로 막혀 있다: 수락 직전의 getUserByEmail 재확인과, users.email
   * 전역 unique 위반(23505)을 null 로 받는 addCoupleUser 다. 변이 검증에서 앞의 재확인만
   * 무력화해도 이 스펙은 통과했다 — DB 제약이 같은 결과를 만들기 때문이다. 즉 이
   * 단정은 "재확인 코드가 있다"가 아니라 "이 상태에서 합류가 성립하지 않는다"를 고정한다.
   * 두 겹 중 하나라도 남아 있으면 통과하는 것이 의도다(제약을 지우면 잡힌다).
   */
  test('초대 발송 뒤 그 이메일이 다른 계정에 가입되면 수락이 거부된다 (경쟁 상황)', async ({
    page,
  }) => {
    await resetStub('solo')
    await plantInvite({
      rawToken: RAW_INVITE,
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
    })
    // 초대 발송 이후, 수락 전에 같은 이메일이 다른 커플에 등록된 상태를 만든다.
    await stubInsert('users', {
      couple_id: refs.coupleB,
      email: refs.partnerEmail,
      email_verified: true,
    })

    await page.goto(`/invite?token=${RAW_INVITE}`)

    await expect(page).toHaveURL(/\/lock\?invite=registered$/)
    await expect(page.getByText('이미 가입된 이메일이에요')).toBeVisible()
    // solo 커플에는 사용자가 붙지 않았다(전체 2건 = solo 1 + 다른 커플 1).
    const users = await stubRows<StubUserRow>('users')
    expect(users.filter((u) => u.couple_id === refs.soloCouple)).toHaveLength(1)
  })

  test('만료된 초대 링크는 거부된다', async ({ page }) => {
    await resetStub('solo')
    await plantInvite({
      rawToken: RAW_INVITE,
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
      expiresInMinutes: -1,
    })

    await page.goto(`/invite?token=${RAW_INVITE}`)

    await expect(page).toHaveURL(/\/lock\?invite=invalid$/)
    expect(await stubRows('users')).toHaveLength(1)
  })

  test('토큰 없이 /invite 를 열면 안내와 함께 /lock 으로 보낸다', async ({ page }) => {
    await resetStub('solo')

    await page.goto('/invite')

    await expect(page).toHaveURL(/\/lock\?invite=invalid$/)
    await expect(page.getByText('초대 링크가 유효하지 않아요')).toBeVisible()
    expect(await stubRows('users')).toHaveLength(1)
  })

  test('초대 쪽지가 없는 평소 잠금해제는 기존 사용자로 세션을 발급한다 (회귀)', async ({
    page,
  }) => {
    await resetStub('solo')
    await page.goto('/lock')

    await typePasscode(page, refs.soloPasscode)
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    // pending-user 쿠키가 없으면 pickSessionUser 경로 — 커플의 인증된 첫 사용자.
    const session = await readSessionCookie(page)
    expect(session?.couple_id).toBe(refs.soloCouple)
    expect(session?.user_id).toBe(refs.soloUser)
  })
})

test.describe('파트너 초대 · PAIRED 전환 후 격리', () => {
  test('두 파트너 세션이 같은 activities/places 를 보고, 남의 커플 행은 여전히 안 보인다', async ({
    page,
    browser,
  }) => {
    await resetStub('paired')
    // 다른 커플의 행 — PAIRED 가 됐다고 격리가 느슨해지지 않는지 확인하기 위한 대조군.
    await stubInsert('activities', {
      couple_id: refs.coupleB,
      title: '남의 커플 액티비티',
      category_id: refs.actCategory,
      duration_bucket: 'half',
      time_of_day: 'any',
      location_type: 'indoor',
    })

    await loginAsSolo(page)
    await page.goto('/list')
    await waitForList(page)

    const contextPartner = await browser.newContext()
    const pagePartner = await contextPartner.newPage()
    await loginAsPartner(pagePartner)
    await pagePartner.goto('/list')
    await waitForList(pagePartner)

    // 같은 커플의 위시리스트를 두 사람이 똑같이 본다.
    for (const p of [page, pagePartner]) {
      await expect(p.getByText(refs.titleActSolo1)).toBeVisible()
      await expect(p.getByText(refs.titleActSolo2)).toBeVisible()
      await expect(p.getByText('남의 커플 액티비티')).toHaveCount(0)
    }

    // API 응답의 id 집합이 완전히 같아야 한다 — 화면 문구가 아니라 서버 필터 결과 비교.
    const idsOf = async (p: Page) => {
      const res = await apiCall(p, 'GET', '/api/activities')
      expect(res.status).toBe(200)
      return ((res.json?.data as { id: string }[]) ?? []).map((r) => r.id).sort()
    }
    const soloIds = await idsOf(page)
    const partnerIds = await idsOf(pagePartner)
    expect(soloIds).toEqual([refs.actSolo1, refs.actSolo2].sort())
    expect(partnerIds).toEqual(soloIds)

    // 파트너가 만든 행도 커플 소유로 저장되고 상대에게 즉시 보인다.
    const created = await apiCall(pagePartner, 'POST', '/api/activities', {
      title: '파트너가 등록한 행',
      location_type: 'indoor',
      duration_bucket: 'half',
    })
    expect(created.status).toBe(201)
    const createdId = (created.json?.data as { id: string }).id
    const row = await stubRowById<{ couple_id: string }>('activities', createdId)
    expect(row?.couple_id).toBe(refs.soloCouple)

    const detail = await apiCall(page, 'GET', `/api/activities/${createdId}`)
    expect(detail.status).toBe(200)

    // 다이닝도 같은 커플 범위로 공유된다.
    for (const p of [page, pagePartner]) {
      await p.goto('/list?tab=place')
      await waitForList(p)
      await expect(p.getByText(refs.titlePlcSolo1)).toBeVisible()
    }

    await contextPartner.close()
  })
})

/**
 * 파트너 정보 — "나 아닌 상대"를 각 세션이 정확히 받는가.
 *
 * 커플 격리(다른 커플의 행이 안 보이는가)와는 다른 축이다. 여기서는 **같은 커플
 * 안에서** 세션 user_id 를 기준으로 두 사람이 갈라지는지를 본다. 커플 데이터는
 * 공유되므로 두 세션 모두 users 두 행을 읽을 권한이 있고, "나를 지우고 남은 한 명"을
 * 고르는 판정이 뒤집히면 자기 이메일을 파트너로 보게 된다 — 응답 코드로는 절대
 * 드러나지 않는 종류의 버그다. 그래서 A→B / B→A 를 한 테스트에서 교차로 확인한다.
 */
/**
 * 세션 주체 — "패스코드를 넣은 사람이 두 파트너 중 누구인가".
 *
 * 패스코드는 커플 단위로 하나뿐이라 그 자체로는 사람을 가리키지 않는다. 단서 없이
 * 먼저 만들어진 사용자로 발급하던 예전 동작에서는, 초대받은 사람이 재로그인할 때마다
 * 파트너의 세션을 받아 파트너 화면에서 자기 이메일을 상대로 봤다. 응답 코드로는 전혀
 * 드러나지 않는 종류의 오류이므로, 여기서는 매번 세션 쿠키를 직접 열어 확인한다.
 *
 * 단서의 우선순위 판정 자체는 순수 함수 단위 테스트가 표로 덮는다
 * (§ src/lib/auth/couple.test.ts resolveSessionUser). 이 스펙은 그 판정이 실제 쿠키·
 * 화면·라우트를 타고 끝까지 이어지는지를 본다.
 */
test.describe('세션 주체 · 기기 기억', () => {
  /** 세션 쿠키만 지운다 = 30일 만료 재로그인(기기 기억은 남는다). 로그아웃과 다른 경로다. */
  async function expireSessionOnly(page: Page) {
    await page.context().clearCookies({ name: 'today-date-session' })
  }

  test('PAIRED 새 기기는 누구인지 묻고, 이메일로 각자 자기 세션을 받는다 (교차)', async ({
    page,
    browser,
  }) => {
    await resetStub('paired')

    // ── 기기 1: 나중에 합류한 파트너로 로그인 ──
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)

    // 패스코드는 맞았지만 단서가 없다 → 홈으로 가지 않고 이메일을 묻는다.
    await expect(page.getByText('누구로 로그인하시나요?')).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/lock$/)
    expect(await readSessionCookie(page)).toBeNull()

    await page.getByLabel('내 이메일 주소').fill(refs.partnerEmail)
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    const s1 = await readSessionCookie(page)
    expect(s1?.user_id).toBe(refs.partnerUser)
    expect(s1?.user_id).not.toBe(refs.soloUser)

    /*
     * 이 이메일 단계는 "둘 중 누구인지" 고르는 것뿐이다 — 가입도, 재초대도 아니다.
     * 이미 그 커플의 멤버인 이메일이면 그 자리에서 바로 로그인되고, DB 는 그대로여야
     * 한다: 사용자 행이 늘지 않고(=새로 가입시키지 않음), 초대·인증 토큰도 생기지
     * 않는다(=메일을 보내지 않음). 잠금해제 라우트에는 insert·발송 호출이 아예 없다.
     */
    expect(await stubRows('users')).toHaveLength(2)
    expect(await stubRows('email_tokens')).toHaveLength(0)

    // ── 기기 2: 초대자로 로그인 (같은 패스코드, 다른 이메일) ──
    const context2 = await browser.newContext()
    const page2 = await context2.newPage()
    await page2.goto('/lock')
    await typePasscode(page2, refs.soloPasscode)
    await expect(page2.getByText('누구로 로그인하시나요?')).toBeVisible({ timeout: 15_000 })
    await page2.getByLabel('내 이메일 주소').fill(refs.soloEmail)
    await page2.getByRole('button', { name: '로그인' }).click()
    await page2.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    expect((await readSessionCookie(page2))?.user_id).toBe(refs.soloUser)

    // ── 두 기기의 파트너 화면이 서로 상대를 가리킨다 ──
    await page.goto('/partner/info')
    await expect(page.getByText(refs.soloEmail)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(refs.partnerEmail)).toHaveCount(0)

    await page2.goto('/partner/info')
    await expect(page2.getByText(refs.partnerEmail)).toBeVisible({ timeout: 15_000 })
    await expect(page2.getByText(refs.soloEmail)).toHaveCount(0)

    await context2.close()
  })

  test('한 번 확인한 기기는 세션이 만료돼도 다시 묻지 않는다 (패스코드만)', async ({ page }) => {
    await resetStub('paired')
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)
    await page.getByLabel('내 이메일 주소').fill(refs.partnerEmail)
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    await expireSessionOnly(page)
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)

    // 이메일 단계 없이 바로 홈 — 그리고 같은 사람으로 돌아온다.
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })
    expect((await readSessionCookie(page))?.user_id).toBe(refs.partnerUser)
  })

  test('로그아웃은 기기 기억까지 끊는다 — 다음 로그인 때 다시 묻는다', async ({ page }) => {
    await resetStub('paired')
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)
    await page.getByLabel('내 이메일 주소').fill(refs.partnerEmail)
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    await page.getByRole('button', { name: '메뉴' }).click()
    await page.getByRole('menuitem', { name: '로그아웃' }).click()
    await page.waitForURL(/\/lock$/, { timeout: 15_000 })

    // 기억이 끊겼으므로 다시 묻는다 — 한 기기를 둘이 번갈아 쓸 때의 전환 수단이다.
    await typePasscode(page, refs.soloPasscode)
    await expect(page.getByText('누구로 로그인하시나요?')).toBeVisible({ timeout: 15_000 })

    // 이번에는 반대쪽 사람으로 들어간다.
    await page.getByLabel('내 이메일 주소').fill(refs.soloEmail)
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })
    expect((await readSessionCookie(page))?.user_id).toBe(refs.soloUser)
  })

  test('그 커플의 이메일이 아니면 로그인되지 않는다', async ({ page }) => {
    await resetStub('paired')
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)
    await page.getByLabel('내 이메일 주소').fill(refs.outsiderEmail)
    await page.getByRole('button', { name: '로그인' }).click()

    await expect(page.getByText('이 계정에 등록된 이메일이 아니에요.')).toBeVisible({
      timeout: 15_000,
    })
    await expect(page).toHaveURL(/\/lock$/)
    expect(await readSessionCookie(page)).toBeNull()
  })

  test('SOLO 는 후보가 한 명이라 묻지 않는다 (회귀)', async ({ page }) => {
    await resetStub('solo')
    await page.goto('/lock')
    await typePasscode(page, refs.soloPasscode)

    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })
    expect((await readSessionCookie(page))?.user_id).toBe(refs.soloUser)
  })
})

test.describe('파트너 정보 · 나 아닌 상대', () => {
  test('PAIRED 두 세션이 각자 상대의 이메일·가입일을 받는다 (교차 확인)', async ({
    page,
    browser,
  }) => {
    await resetStub('paired')

    const contextPartner = await browser.newContext()
    const pagePartner = await contextPartner.newPage()

    await loginAsSolo(page)
    await loginAsPartner(pagePartner)

    // ── 화면: 각 세션의 /partner/info 에 상대만 보인다 ──
    await page.goto('/partner/info')
    await expect(page.getByText(refs.partnerEmail)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(refs.soloEmail)).toHaveCount(0)
    // paired 시드의 가입일: solo-a 2026-03-01 / partner-b 2026-03-05.
    await expect(page.getByText('2026년 3월 5일')).toBeVisible()

    await pagePartner.goto('/partner/info')
    await expect(pagePartner.getByText(refs.soloEmail)).toBeVisible({ timeout: 15_000 })
    await expect(pagePartner.getByText(refs.partnerEmail)).toHaveCount(0)
    await expect(pagePartner.getByText('2026년 3월 1일')).toBeVisible()

    // ── API: 화면 문구가 아니라 서버가 고른 사용자 자체를 교차 확인 ──
    const partnerOf = async (p: Page) => {
      const res = await apiCall(p, 'GET', '/api/partner')
      expect(res.status).toBe(200)
      return res.json?.partner as { email: string; joinedAt: string } | null
    }

    expect(await partnerOf(page)).toMatchObject({ email: refs.partnerEmail })
    expect(await partnerOf(pagePartner)).toMatchObject({ email: refs.soloEmail })

    await contextPartner.close()
  })

  test('PAIRED 홈 메뉴의 "파트너" 항목으로 상대 정보 화면에 들어간다', async ({ page }) => {
    await resetStub('paired')
    await loginAsSolo(page)
    await page.goto('/')

    await page.getByRole('button', { name: '메뉴' }).click()
    // 메뉴 항목은 `<a>` 로 렌더되지만 base-ui 가 role="menuitem" 을 씌운다(LinkItem).
    await page.getByRole('menuitem', { name: '파트너' }).click()
    await page.waitForURL(/\/partner\/info$/, { timeout: 15_000 })

    await expect(page.getByText(refs.partnerEmail)).toBeVisible({ timeout: 15_000 })
  })

  test('SOLO 에는 메뉴 항목이 없고 /partner/info 는 홈으로 되돌린다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    // 메뉴를 실제로 열어 항목이 없음을 단정한다(닫힌 메뉴는 항목이 DOM 에 없다).
    await page.getByRole('button', { name: '메뉴' }).click()
    await expect(page.getByRole('menuitem', { name: '로그아웃' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('menuitem', { name: '파트너' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await page.goto('/partner/info')
    await expect(page).toHaveURL(/\/$/)

    // API 도 같은 판정 — SOLO 는 오류가 아니라 "상대 없음"이다.
    const res = await apiCall(page, 'GET', '/api/partner')
    expect(res.status).toBe(200)
    expect(res.json?.partner).toBeNull()
  })

  test('세션 없이 파트너 API 를 호출하면 401 이다', async ({ page }) => {
    await resetStub('paired')
    await page.goto('/lock')

    const res = await apiCall(page, 'GET', '/api/partner')
    expect(res.status).toBe(401)
  })
})

test.describe('파트너 초대 · 자가가입 시 대기 초대 확인', () => {
  test('대기 중인 초대가 있는 이메일로 자가가입하면 새 커플이 생기지 않고 기존 커플에 합류한다', async ({
    page,
  }) => {
    await resetStub('solo')
    await plantInvite({
      rawToken: 'e2e-pending-invite-not-in-mailbox',
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
    })

    await page.goto('/lock')

    // 초대 메일을 못 찾은 파트너가 직접 가입을 시도하는 흐름.
    const signup = await apiCall(page, 'POST', '/api/auth/setup/send-verify', {
      email: refs.partnerEmail,
    })
    expect(signup.status).toBe(200)
    // 화면이 "인증 메일" 대신 "초대 메일" 안내를 띄우게 하는 신호.
    expect(signup.json?.invite).toBe(true)

    // 커플도 사용자도 늘지 않았다 — 여기서 새 커플이 생기면 users.email 전역 unique 때문에
    // 나중에 초대 링크를 눌러도 합류가 영구히 막힌다.
    expect(await stubRows('couples')).toHaveLength(1)
    expect(await stubRows('users')).toHaveLength(1)

    // 인증 메일 토큰이 아니라 초대 토큰이 같은 커플로 다시 발급됐다.
    const tokens = await stubRows<StubTokenRow>('email_tokens')
    expect(tokens).toHaveLength(1)
    expect(tokens[0].purpose).toBe('invite_partner')
    expect(tokens[0].couple_id).toBe(refs.soloCouple)
    expect(tokens[0].target_email).toBe(refs.partnerEmail)

    // 재발급된 토큰의 원문은 메일함에만 있으므로, 합류까지 이어지는지는 원문을 아는
    // 토큰을 새로 심어 확인한다(재발급 자체는 위 단정으로 이미 검증됐다).
    await plantInvite({
      rawToken: 'e2e-invite-after-selfsignup',
      email: refs.partnerEmail,
      coupleId: refs.soloCouple,
    })
    await page.goto('/invite?token=e2e-invite-after-selfsignup')

    await expect(page).toHaveURL(/\/lock\?joined=1$/)
    expect(await stubRows('couples')).toHaveLength(1)
    const users = await stubRows<StubUserRow>('users')
    expect(users).toHaveLength(2)
    expect(users.find((u) => u.email === refs.partnerEmail)?.couple_id).toBe(refs.soloCouple)
  })

  test('대기 초대가 없는 이메일의 자가가입은 여전히 차단된다 (회귀)', async ({ page }) => {
    await resetStub('solo')
    await page.goto('/lock')

    const signup = await apiCall(page, 'POST', '/api/auth/setup/send-verify', {
      email: 'stranger@example.com',
    })

    // 초대 확인 분기가 "설정 완료" 게이트를 우회하는 구멍이 되지 않았는지.
    expect(signup.status).toBe(409)
    expect(signup.json?.error).toBe('이미 설정이 완료된 앱입니다.')
    expect(await stubRows('couples')).toHaveLength(1)
    expect(await stubRows('users')).toHaveLength(1)
    expect(await stubRows('email_tokens')).toHaveLength(0)
  })
})

// ──────────────────────────────────────────────
// 9. 계정 삭제 (SOLO 전용)
//
// 이 기능의 위험은 "안 지워지는 것"이 아니라 **너무 많이 지워지는 것**이다. 조건이 하나
// 빠진 DELETE 는 전 커플의 행을 지우고 되돌릴 수 없다. 그래서 twoCouples 시나리오에서
// 커플 A 를 지운 뒤 커플 B 의 행이 한 건도 줄지 않았는지를 매번 함께 단정한다.
//
// 프로덕션 상태(커플 1개)의 목적 검증은 solo 시나리오에서 본다: 전부 지워지고,
// 같은 이메일로 처음부터 다시 가입할 수 있는가 — 이 기능이 존재하는 이유다.
// ──────────────────────────────────────────────

interface StubCoupleRow {
  id: string
}

/** 커플 B 의 행이 전부 그대로인지 — 삭제 범위가 번지지 않았다는 단정. */
async function expectCoupleBIntact() {
  const couples = await stubRows<StubCoupleRow>('couples')
  expect(couples.map((c) => c.id)).toEqual([refs.coupleB])

  const users = await stubRows<StubUserRow>('users')
  expect(users.map((u) => u.email)).toEqual([refs.emailB])

  const activities = await stubRows<{ id: string }>('activities')
  expect(activities.map((a) => a.id)).toEqual([refs.actB1])

  const places = await stubRows<{ id: string }>('places')
  expect(places.map((p) => p.id)).toEqual([refs.plcB1])
}

test.describe('계정 삭제 · 삭제 범위', () => {
  test('커플 A 를 삭제해도 커플 B 의 데이터는 한 건도 줄지 않는다', async ({ page }) => {
    // 두 커플이 각각 도메인 데이터와 email_tokens 두 갈래를 가진 상태를 만든다.
    await stubInsert('email_tokens', {
      token_hash: 'h-a-verify', purpose: 'verify_email',
      target_email: refs.emailA, couple_id: null,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
    await stubInsert('email_tokens', {
      token_hash: 'h-a-invite', purpose: 'invite_partner',
      target_email: refs.outsiderEmail, couple_id: refs.coupleA,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
    await stubInsert('email_tokens', {
      token_hash: 'h-b-verify', purpose: 'verify_email',
      target_email: refs.emailB, couple_id: null,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
    /*
     * 커플 B 가 커플 A 의 이메일로 보낸 초대 — 이 행의 소유자는 B 다(target_email 은
     * "초대받는 사람"일 뿐이다). 목적을 가리지 않고 target_email 로 지우면 우리가 남의
     * 초대장을 대신 폐기하게 되므로, 삭제 후에도 남아 있어야 한다.
     */
    await stubInsert('email_tokens', {
      token_hash: 'h-b-invite-to-a', purpose: 'invite_partner',
      target_email: refs.emailA, couple_id: refs.coupleB,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })

    await loginAsA(page)
    await page.goto('/')

    const res = await apiCall(page, 'DELETE', '/api/account')
    expect(res.status).toBe(200)

    // 커플 A 의 흔적이 전부 사라졌다.
    await expectCoupleBIntact()

    // email_tokens 도 B 의 두 건만 남는다 — B 가 A 의 이메일로 보낸 초대 포함.
    const tokens = await stubRows<StubTokenRow & { token_hash: string }>('email_tokens')
    expect(tokens.map((t) => t.token_hash).sort()).toEqual(
      ['h-b-invite-to-a', 'h-b-verify'].sort()
    )
  })

  test('삭제 후 커플 B 세션은 자기 데이터를 그대로 쓸 수 있다 (회귀)', async ({
    page,
    browser,
  }) => {
    await loginAsA(page)
    await page.goto('/')
    expect((await apiCall(page, 'DELETE', '/api/account')).status).toBe(200)

    // 남의 계정 삭제가 이웃 커플의 앱 사용을 깨뜨리지 않는지 — 새 컨텍스트로 확인한다.
    const ctx = await browser.newContext()
    const bPage = await ctx.newPage()
    await bPage.context().addCookies(
      await coupleSessionCookies({ coupleId: refs.coupleB, userId: refs.userB })
    )
    await bPage.goto('/list?tab=activity&status=wishlist')
    await waitForList(bPage)

    await expect(bPage.getByText(refs.titleActB1)).toBeVisible({ timeout: 15_000 })
    const stats = await apiCall(bPage, 'GET', '/api/dashboard/stats')
    expect(stats.status).toBe(200)
    expect(stats.json).toMatchObject({ wishlistActivities: 1, wishlistPlaces: 1 })

    await ctx.close()
  })

  test('클라이언트가 남의 couple_id 를 실어도 자기 커플만 지워진다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/')

    // 라우트는 본문을 아예 읽지 않는다 — 읽는 순간 남의 계정을 지우는 경로가 생긴다.
    const res = await apiCall(page, 'DELETE', '/api/account', {
      couple_id: refs.coupleB,
    })
    expect(res.status).toBe(200)

    await expectCoupleBIntact()
  })
})

test.describe('계정 삭제 · 삭제 순서(외래키)', () => {
  /**
   * 하네스 자기 점검 — 스텁이 restrict 를 실제로 거부하는가.
   *
   * 이 단정이 없으면 위·아래 삭제 테스트가 "순서가 맞다"를 증명하지 못한다. 스텁이
   * 순서를 따지지 않고 다 지워 주면 잘못된 순서로도 초록이 뜨고, 실제 DB 만
   * 23503 으로 거부한다(로컬 Postgres 가 없어 제약을 직접 실행할 수는 없다).
   */
  test('스텁은 도메인 데이터가 남은 커플의 삭제를 23503 으로 거부한다', async () => {
    await resetStub('solo')

    const blocked = await stubRawDelete('couples', `id=eq.${refs.soloCouple}`)
    expect(blocked.status).toBe(409)
    expect(blocked.code).toBe('23503')

    // 거부된 문장은 아무것도 지우지 않았다.
    expect(await stubRows('couples')).toHaveLength(1)
  })

  test('앱은 도메인 데이터를 먼저 지워 커플 삭제까지 끝낸다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    // 순서가 뒤집혀 있으면 위 테스트가 보여준 23503 에 걸려 500 이 되고 커플이 남는다.
    const res = await apiCall(page, 'DELETE', '/api/account')
    expect(res.status).toBe(200)
    expect(await stubRows('couples')).toHaveLength(0)
  })
})

test.describe('계정 삭제 · SOLO 전체 삭제와 재가입', () => {
  test('SOLO 계정을 삭제하면 모든 데이터와 세션이 사라진다', async ({ page }) => {
    await resetStub('solo')
    await stubInsert('email_tokens', {
      token_hash: 'h-solo-verify', purpose: 'verify_email',
      target_email: refs.soloEmail, couple_id: null,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })

    await loginAsSolo(page)
    await page.goto('/')

    const res = await apiCall(page, 'DELETE', '/api/account')
    expect(res.status).toBe(200)

    // 응답 코드만 보지 않는다 — 스텁 DB 의 최종 상태를 테이블별로 확인한다.
    expect(await stubRows('couples')).toHaveLength(0)
    expect(await stubRows('users')).toHaveLength(0)
    expect(await stubRows('activities')).toHaveLength(0)
    expect(await stubRows('places')).toHaveLength(0)
    expect(await stubRows('recommendations_log')).toHaveLength(0)
    expect(await stubRows('email_tokens')).toHaveLength(0)

    // 카테고리는 커플 소유(023)라 계정과 함께 지워진다.
    expect(await stubRows('activity_categories')).toHaveLength(0)
    expect(await stubRows('place_categories')).toHaveLength(0)

    // 세션이 실제로 파기됐다(로그아웃 상태).
    expect(await readSessionCookie(page)).toBeNull()
  })

  test('삭제 후 같은 이메일로 처음부터 다시 가입할 수 있다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    expect((await apiCall(page, 'DELETE', '/api/account')).status).toBe(200)

    /*
     * /setup 에 들어갈 수 있어야 한다 — app-ready 쿠키가 지워졌다는 뜻이다.
     * 이 쿠키가 남으면 미들웨어가 DB 조회를 건너뛰고 "설정 완료"로 단정해 /setup 을
     * 홈으로 되돌린다(§ src/middleware.ts). 그러면 재가입 자체가 불가능해진다.
     */
    await page.goto('/setup')
    await expect(page).toHaveURL(/\/setup/)

    // 삭제된 그 이메일로 다시 가입한다 — users.email 전역 unique 가 풀렸는지가 핵심이다.
    await page.getByLabel('이메일 주소').fill(refs.soloEmail)
    await page.getByRole('button', { name: '인증 메일 발송' }).click()
    await expect(page.getByText('메일을 확인해 주세요')).toBeVisible({ timeout: 15_000 })

    await expect
      .poll(async () => (await stubRows('users')).length, { timeout: 15_000 })
      .toBe(1)
    const couples = await stubRows<StubCoupleRow>('couples')
    expect(couples).toHaveLength(1)
    // 지워진 커플이 되살아난 게 아니라 새 커플이다.
    expect(couples[0].id).not.toBe(refs.soloCouple)

    const users = await stubRows<StubUserRow>('users')
    expect(users[0].email).toBe(refs.soloEmail)
    expect(users[0].couple_id).toBe(couples[0].id)

    // 이메일 인증 → 패스코드 설정까지 끝내 실제로 앱에 들어간다.
    const rawToken = 'e2e-verify-token-after-account-deletion'
    await stubInsert('email_tokens', {
      token_hash: await bcrypt.hash(rawToken, 10),
      purpose: 'verify_email',
      target_email: refs.soloEmail,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      used_at: null,
    })

    await page.goto(`/setup/verify?token=${rawToken}`)
    await expect
      .poll(
        async () => (await stubRows<{ email_verified: boolean }>('users'))[0]?.email_verified,
        { timeout: 15_000 }
      )
      .toBe(true)

    await expect(page).toHaveURL(/\/setup\?verified=true/)
    await expect(page.getByText('패스코드 설정')).toBeVisible()
    await typePasscode(page, '864202')
    await expect(page.getByText('패스코드 확인')).toBeVisible()
    await typePasscode(page, '864202')

    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    // 새 계정은 데이터가 0건인 깨끗한 상태다 — 지워진 계정의 기록이 되살아나지 않는다.
    const stats = await apiCall(page, 'GET', '/api/dashboard/stats')
    expect(stats.status).toBe(200)
    expect(stats.json).toMatchObject({ wishlistActivities: 0, wishlistPlaces: 0 })
  })
})

test.describe('계정 삭제 · PAIRED 차단', () => {
  test('PAIRED 세션의 삭제 요청은 409 이고 아무것도 지워지지 않는다', async ({ page }) => {
    await resetStub('paired')
    await loginAsSolo(page)
    await page.goto('/')

    const res = await apiCall(page, 'DELETE', '/api/account')
    expect(res.status).toBe(409)

    // 차단은 "한 건도 지우지 않았다"까지가 차단이다.
    expect(await stubRows('couples')).toHaveLength(1)
    expect(await stubRows('users')).toHaveLength(2)
    expect(await stubRows('activities')).toHaveLength(2)
    expect(await stubRows('places')).toHaveLength(1)

    // 차단된 요청은 세션도 건드리지 않는다 — 로그아웃될 이유가 없다.
    expect(await readSessionCookie(page)).not.toBeNull()
  })

  test('나중에 합류한 파트너의 삭제 요청도 같이 차단된다', async ({ page }) => {
    await resetStub('paired')
    await loginAsPartner(page)
    await page.goto('/')

    const res = await apiCall(page, 'DELETE', '/api/account')
    expect(res.status).toBe(409)
    expect(await stubRows('users')).toHaveLength(2)
  })

  test('세션 없이 삭제 API 를 호출하면 401 이다', async ({ page }) => {
    await resetStub('solo')
    await page.goto('/lock')

    const res = await apiCall(page, 'DELETE', '/api/account')
    expect(res.status).toBe(401)
    expect(await stubRows('couples')).toHaveLength(1)
    expect(await stubRows('users')).toHaveLength(1)
  })
})

test.describe('계정 삭제 · 화면', () => {
  test('SOLO 메뉴의 "계정 삭제" 항목으로 들어가 확인 문구를 넣고 삭제한다', async ({
    page,
  }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/')

    await page.getByRole('button', { name: '메뉴' }).click()
    await page.getByRole('menuitem', { name: '계정 삭제' }).click()
    await page.waitForURL(/\/account\/delete$/, { timeout: 15_000 })

    // 지울 계정이 무엇인지 화면이 밝힌다.
    await expect(page.getByText(refs.soloEmail)).toBeVisible({ timeout: 15_000 })

    // 확인 문구가 비어 있으면 삭제 버튼이 잠겨 있다.
    const deleteBtn = page.getByRole('button', { name: '계정 삭제', exact: true })
    await expect(deleteBtn).toBeDisabled()

    await page.getByLabel(/확인 문구/).fill('계정 삭제')
    await expect(deleteBtn).toBeEnabled()
    await deleteBtn.click()

    // 재확인 다이얼로그 — 문구를 채운 뒤의 마지막 정지 지점.
    await expect(page.getByText('계정을 삭제할까요?')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: '삭제', exact: true }).click()

    // 삭제 후에는 재가입 시작점(/setup)으로 나간다.
    await page.waitForURL(/\/setup/, { timeout: 15_000 })

    expect(await stubRows('couples')).toHaveLength(0)
    expect(await stubRows('users')).toHaveLength(0)
    expect(await stubRows('activities')).toHaveLength(0)
    expect(await readSessionCookie(page)).toBeNull()
  })

  test('확인 문구가 틀리면 삭제 버튼이 잠긴 채로 남는다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/account/delete')

    const deleteBtn = page.getByRole('button', { name: '계정 삭제', exact: true })
    await page.getByLabel(/확인 문구/).fill('계정삭제')
    await expect(deleteBtn).toBeDisabled()

    // 데이터는 그대로다.
    expect(await stubRows('couples')).toHaveLength(1)
    expect(await stubRows('activities')).toHaveLength(2)
  })

  test('다이얼로그에서 취소하면 아무것도 지워지지 않는다', async ({ page }) => {
    await resetStub('solo')
    await loginAsSolo(page)
    await page.goto('/account/delete')

    await page.getByLabel(/확인 문구/).fill('계정 삭제')
    await page.getByRole('button', { name: '계정 삭제', exact: true }).click()
    await expect(page.getByText('계정을 삭제할까요?')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: '취소' }).click()

    await expect(page).toHaveURL(/\/account\/delete$/)
    expect(await stubRows('couples')).toHaveLength(1)
    expect(await stubRows('users')).toHaveLength(1)
    expect(await stubRows('activities')).toHaveLength(2)
  })

  test('PAIRED 에는 메뉴 항목이 없고 /account/delete 는 홈으로 되돌린다', async ({ page }) => {
    await resetStub('paired')
    await loginAsSolo(page)
    await page.goto('/')

    await page.getByRole('button', { name: '메뉴' }).click()
    // 메뉴가 열렸음을 먼저 확인한 뒤 "없음"을 단정한다(닫힌 메뉴는 항목이 DOM 에 없다).
    await expect(page.getByRole('menuitem', { name: '로그아웃' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('menuitem', { name: '계정 삭제' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // URL 을 직접 열어도 화면이 되돌린다(서버 판정).
    await page.goto('/account/delete')
    await expect(page).toHaveURL(/\/$/)
  })
})

test.describe('상단 줄 · 좌측 "홈으로" + 우측 홈 아이콘', () => {
  // 좌측 링크의 목적지가 `/`여도 지우지 않는다(SKILL.md §13) — 둘 다 / 로 간다.
  for (const path of ['/account', '/account/delete', '/partner']) {
    test(`${path}: 좌측 링크와 우측 홈 아이콘이 모두 / 로 간다`, async ({ page }) => {
      await loginAsA(page)
      await page.goto(path)

      const links = page.getByRole('link', { name: '홈으로' })
      await expect(links).toHaveCount(2)
      await expect(links.nth(0)).toHaveAttribute('href', '/')
      await expect(links.nth(1)).toHaveAttribute('href', '/')

      const left = (await links.nth(0).boundingBox())!
      const right = (await links.nth(1).boundingBox())!
      expect(left.x).toBeLessThan(right.x)
    })
  }
})

// ──────────────────────────────────────────────
// 방문 예정 시간 입력 — 날짜가 있으면 "시간 (선택)" 칸이 바로 보이고, 비우면 종일(null)
// ──────────────────────────────────────────────
test.describe('방문 예정 시간 입력', () => {
  const PLACE_ID = 'a2222222-2222-4222-8222-2222222222c1'

  async function seedPlace(planned_at: string | null, planned_time: string | null) {
    await stubInsert('places', {
      id: PLACE_ID,
      couple_id: refs.coupleA,
      category_id: refs.plcCategory,
      title: 'E2E 시간 입력 다이닝',
      area: '성수',
      location: null,
      meal_times: ['dinner'],
      memo: null,
      reference_url: null,
      image_urls: [],
      status: 'wishlist',
      visited_at: null,
      rating: null,
      review_note: null,
      planned_at,
      planned_time,
      created_at: '2026-03-01T00:00:00.000Z',
      updated_at: '2026-03-01T00:00:00.000Z',
    })
  }

  async function plannedRow() {
    return stubRowById<{ planned_at: string | null; planned_time: string | null }>('places', PLACE_ID)
  }

  test('기존 값이 있으면 날짜·시간이 채워진 채 열리고, × 로 지운 뒤 저장하면 null', async ({ page }) => {
    await seedPlace('2026-12-19', '19:00:00')
    await loginAsA(page)
    await page.goto(`/places/${PLACE_ID}`)
    await page.getByRole('button', { name: '방문 예정 수정' }).click()

    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '방문 예정', exact: true }) })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(card.locator('#planned_at_edit')).toHaveValue('2026-12-19')
    await expect(card.locator('#planned_time_edit')).toHaveValue('19:00')
    // 화면 라벨은 없고 접근성 이름으로 찾는다
    await expect(card.getByLabel('시간 (선택)')).toHaveValue('19:00')
    await expect(card.getByText('시간 (선택)')).toHaveCount(0)
    await expect(card.getByText('비워두면 종일 일정으로 추가돼요')).toBeVisible()

    await card.getByRole('button', { name: '시간 지우기' }).click()
    await expect(card.locator('#planned_time_edit')).toHaveValue('')
    // 값이 없으면 × 는 숨는다
    await expect(card.getByRole('button', { name: '시간 지우기' })).toHaveCount(0)
    await card.getByRole('button', { name: '저장', exact: true }).click()
    await expect(card.getByRole('button', { name: '방문 예정 수정' })).toBeVisible()

    await expect.poll(async () => (await plannedRow())?.planned_time).toBeNull()
    expect((await plannedRow())?.planned_at).toBe('2026-12-19')
  })

  test('시간 칸을 비운 채 저장하면 planned_time 은 null(종일), 미리 채우기 없음', async ({ page }) => {
    await seedPlace(null, null)
    await loginAsA(page)
    await page.goto(`/places/${PLACE_ID}`)
    await page.getByRole('button', { name: '언제 갈까요?' }).click()

    const dialog = page.getByRole('dialog')
    // 날짜가 없으면 시간 칸은 숨김
    await expect(dialog.locator('#planned_time_dialog')).toHaveCount(0)
    await dialog.locator('#planned_at_dialog').fill('2026-12-24')
    // 날짜를 고르면 바로 보이고, 저녁 다이닝이어도 비어 있다
    await expect(dialog.locator('#planned_time_dialog')).toHaveValue('')
    await dialog.getByRole('button', { name: '저장하기' }).click()
    await expect(dialog).toBeHidden()

    await expect.poll(async () => (await plannedRow())?.planned_at).toBe('2026-12-24')
    expect((await plannedRow())?.planned_time).toBeNull()
  })

  test('/new: 날짜를 고르면 시간 칸이 보이고, 날짜를 지우면 시간도 지워진다 — 비운 채 등록하면 null', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/places/new')
    await page.getByLabel('제목').fill('E2E 시간 비운 다이닝')
    await page.getByLabel('지역').fill('망원동')
    await page.getByRole('button', { name: '저녁', exact: true }).click()

    await expect(page.locator('#planned_time')).toHaveCount(0)
    await page.locator('#planned_at').fill('2026-12-24')
    await expect(page.locator('#planned_time')).toHaveValue('')
    await page.locator('#planned_time').fill('19:30')
    await page.getByRole('button', { name: '날짜 지우기' }).click()
    await expect(page.locator('#planned_time')).toHaveCount(0)
    await page.locator('#planned_at').fill('2026-12-25')
    await expect(page.locator('#planned_time')).toHaveValue('')

    await page.getByRole('button', { name: '다이닝 등록하기' }).click()
    await page.waitForURL(/\/places\/[0-9a-f-]+/, { timeout: 15_000 })
    const created = (await stubRows<{ title: string; planned_at: string | null; planned_time: string | null }>('places'))
      .find((r) => r.title === 'E2E 시간 비운 다이닝')
    expect(created?.planned_at).toBe('2026-12-25')
    expect(created?.planned_time).toBeNull()
  })
})

// ──────────────────────────────────────────────
// 캘린더 머리말 안내 다이얼로그(취소·저장) + 일정 수정 토스트
// 데스크톱 Chrome UA 라 구글 캘린더 새 탭 경로 — URL 의 text 로 실제 제목을 확인한다.
// ──────────────────────────────────────────────
test.describe('캘린더 머리말 안내 · 일정 수정 토스트', () => {
  const ACT_ID = 'b1111111-1111-4111-8111-1111111111c1'
  const ACT_NEW_ID = 'b1111111-1111-4111-8111-1111111111c3'
  const PLC_ID = 'b2222222-2222-4222-8222-2222222222c2'
  const PREFIX_KEY = 'today-date:calendar-title-prefix'
  const SEEN_KEY = 'today-date:calendar-prefix-intro-seen'

  async function seed() {
    await stubInsert('activities', {
      id: ACT_ID, couple_id: refs.coupleA, category_id: refs.actCategory, title: 'E2E 한강 피크닉',
      duration_bucket: 'half', time_of_day: 'any', location_type: 'outdoor', location: null, memo: null,
      reference_url: null, image_urls: [], status: 'wishlist', visited_at: null, visited_end_at: null,
      planned_at: '2026-12-19', planned_time: null, rating: null, review_note: null,
      created_at: '2026-03-01T00:00:00.000Z', updated_at: '2026-03-01T00:00:00.000Z',
    })
    await stubInsert('activities', {
      id: ACT_NEW_ID, couple_id: refs.coupleA, category_id: refs.actCategory, title: 'E2E 날짜 없는 액티비티',
      duration_bucket: 'half', time_of_day: 'any', location_type: 'outdoor', location: null, memo: null,
      reference_url: null, image_urls: [], status: 'wishlist', visited_at: null, visited_end_at: null,
      planned_at: null, planned_time: null, rating: null, review_note: null,
      created_at: '2026-03-01T00:00:00.000Z', updated_at: '2026-03-01T00:00:00.000Z',
    })
    await stubInsert('places', {
      id: PLC_ID, couple_id: refs.coupleA, category_id: refs.plcCategory, title: 'E2E 다녀온 다이닝', area: '성수',
      location: null, meal_times: ['dinner'], memo: null, reference_url: null, image_urls: [], status: 'visited',
      visited_at: '2026-10-01', planned_at: null, planned_time: null, rating: 4, review_note: '좋았다',
      created_at: '2026-03-01T00:00:00.000Z', updated_at: '2026-03-01T00:00:00.000Z',
    })
  }

  /** 구글 캘린더로 나가는 요청을 가로채 text 파라미터(일정 제목)를 모은다 */
  async function captureCalendarTitles(page: Page) {
    const titles: string[] & { dates?: string[]; details?: string[] } = []
    titles.dates = []
    titles.details = []
    await page.context().route('https://calendar.google.com/**', (route) => {
      const url = new URL(route.request().url())
      titles.push(url.searchParams.get('text') ?? '')
      titles.dates!.push(url.searchParams.get('dates') ?? '')
      titles.details!.push(url.searchParams.get('details') ?? '')
      return route.fulfill({ body: 'ok' })
    })
    return titles
  }

  const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key)

  test('저장: 문구를 저장하고 그 문구로 추가 → 두 번째 추가 때는 안내 없이 바로', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    await page.goto(`/activities/${ACT_ID}`)

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('제목 앞에 붙일 문구 (선택)')).toBeVisible()
    await dialog.getByLabel('제목 앞에 붙일 문구 (선택)').fill('[데이트] ')
    // 입력만으로는 저장되지 않는다(자동 저장 없음)
    expect(await stored(page, PREFIX_KEY)).toBeNull()
    await dialog.getByRole('button', { name: '저장', exact: true }).click()

    await expect.poll(() => titles.length).toBe(1)
    expect(titles[0]).toBe('[데이트] E2E 한강 피크닉')
    expect(await stored(page, PREFIX_KEY)).toBe('[데이트] ')
    expect(await stored(page, SEEN_KEY)).toBe('1')

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    await expect.poll(() => titles.length).toBe(2)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(titles[1]).toBe('[데이트] E2E 한강 피크닉')
  })

  test('취소: 문구를 저장하지 않고 문구 없이 추가 → 두 번째 추가 때 안내 없음', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    await page.goto(`/activities/${ACT_ID}`)

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('제목 앞에 붙일 문구 (선택)').fill('[버릴 문구] ')
    await dialog.getByRole('button', { name: '취소' }).click()

    await expect.poll(() => titles.length).toBe(1)
    expect(titles[0]).toBe('E2E 한강 피크닉')
    expect(await stored(page, PREFIX_KEY)).toBeNull()
    expect(await stored(page, SEEN_KEY)).toBe('1')

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    await expect.poll(() => titles.length).toBe(2)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(titles[1]).toBe('E2E 한강 피크닉')
  })

  test('X(Esc 포함)는 취소와 같다: 문구 미저장, 문구 없이 추가', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    await page.goto(`/activities/${ACT_ID}`)

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('제목 앞에 붙일 문구 (선택)').fill('[X로 닫음] ')
    await dialog.getByRole('button', { name: '닫기' }).click()

    await expect.poll(() => titles.length).toBe(1)
    expect(titles[0]).toBe('E2E 한강 피크닉')
    expect(await stored(page, PREFIX_KEY)).toBeNull()
    expect(await stored(page, SEEN_KEY)).toBe('1')

    // Esc 도 같다 — 안내 상태를 처음으로 되돌려 다시 확인
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    await page.getByRole('dialog').getByLabel('제목 앞에 붙일 문구 (선택)').fill('[Esc로 닫음] ')
    await page.keyboard.press('Escape')
    await expect.poll(() => titles.length).toBe(2)
    expect(titles[1]).toBe('E2E 한강 피크닉')
    expect(await stored(page, PREFIX_KEY)).toBeNull()
    expect(await stored(page, SEEN_KEY)).toBe('1')
  })

  // 뒤로가기 닫힘은 버튼 닫힘과 달리 캘린더 추가를 하지 않는다(공용 Dialog 의 onHistoryBack)
  test('뒤로가기 1회: 안내만 닫히고 캘린더 추가 없음 → 다음 추가는 안내 없이 바로', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    await page.goto('/')
    await page.goto(`/activities/${ACT_ID}`)

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('제목 앞에 붙일 문구 (선택)').fill('[뒤로로 닫음] ')
    await page.evaluate(() => window.history.back())
    await expect(dialog).toBeHidden()
    await page.waitForTimeout(800)

    expect(titles.length).toBe(0)
    expect(new URL(page.url()).pathname).toBe(`/activities/${ACT_ID}`)
    expect(await stored(page, PREFIX_KEY)).toBeNull()
    expect(await stored(page, SEEN_KEY)).toBe('1')

    // 다이얼로그가 막힌 상태로 남지 않았다 — 다음 추가는 안내 없이 바로 진행
    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    await expect.poll(() => titles.length).toBe(1)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(titles[0]).toBe('E2E 한강 피크닉')
  })

  test('기록 항목을 건너뛰어 화면을 떠나도(iOS 스와이프 건너뜀 재현) 캘린더 추가 없음', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    // 제스처 없는 새 탭은 브라우저가 막을 수 있어, 요청이 아니라 "새 탭 열기 시도" 자체를 기록한다
    await page.addInitScript(() => {
      const w = window as unknown as { __newTabOpens: string[] }
      w.__newTabOpens = []
      const orig = HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.target === '_blank') {
          w.__newTabOpens.push(this.href)
          return
        }
        return orig.call(this)
      }
    })
    // 실사용처럼 목록 → 카드 클릭(클라이언트 이동)으로 상세에 들어가야 같은 문서 안의 popstate 가 된다
    await page.goto('/list?tab=activity')
    await page.getByRole('link', { name: /E2E 한강 피크닉/ }).click()
    await expect(page).toHaveURL(new RegExp(`/activities/${ACT_ID}(\\?|$)`))

    await page.getByRole('button', { name: '캘린더에 추가' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    // 다이얼로그 항목과 상세 항목을 한 번에 지나 이전 화면(목록)으로
    await page.evaluate(() => window.history.go(-2))
    await expect(page).toHaveURL(/\/list/)
    await page.waitForTimeout(800)

    expect(await page.evaluate(() => (window as unknown as { __newTabOpens: string[] }).__newTabOpens)).toEqual([])
    expect(titles.length).toBe(0)
    expect(await stored(page, PREFIX_KEY)).toBeNull()
  })

  test('방문 예정: 처음 등록은 "추가", 기존 날짜를 바꾸면 "일정이 바뀌었어요" + "다시 추가"', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    await page.goto(`/activities/${ACT_ID}`)
    await page.getByRole('button', { name: '방문 예정 수정' }).click()
    await page.locator('#planned_at_edit').fill('2026-12-20')
    await page.getByRole('button', { name: '저장', exact: true }).click()
    const toastEl = page.locator('[data-sonner-toast]').filter({ hasText: '일정이 바뀌었어요' })
    await expect(toastEl).toContainText('이미 추가한 캘린더 일정은 직접 수정해 주세요')
    await expect(toastEl.getByRole('button', { name: '다시 추가' })).toBeVisible()
    // "다시 추가" 는 바뀐 날짜로 추가한다(첫 추가라 머리말 안내가 먼저 뜨고, 취소해도 추가는 진행)
    await toastEl.getByRole('button', { name: '다시 추가' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '취소' }).click()
    await expect.poll(() => titles.length).toBe(1)
    expect(titles.dates![0]).toBe('20261220/20261221')

    // 처음 등록(이전 날짜 없음)은 기존 토스트 그대로 — "캘린더에도 추가할까요?" + "추가"
    await page.goto(`/activities/${ACT_NEW_ID}`)
    await page.getByRole('button', { name: '언제 갈까요?' }).click()
    await page.getByRole('dialog').locator('#planned_at_dialog').fill('2026-12-24')
    await page.getByRole('dialog').getByRole('button', { name: '저장하기' }).click()
    const created = page.locator('[data-sonner-toast]').filter({ hasText: '캘린더에도 추가할까요?' })
    await expect(created).toContainText('방문 예정일을 저장했어요')
    await expect(created.getByRole('button', { name: '추가', exact: true })).toBeVisible()
  })

  test('방문 기록: 날짜를 바꾸면 수정 토스트 + "다시 추가", 후기만 바꾸면 기존 토스트', async ({ page }) => {
    await seed()
    await loginAsA(page)
    const titles = await captureCalendarTitles(page)
    await page.goto(`/places/${PLC_ID}`)

    await page.getByRole('button', { name: '방문 기록 수정' }).click()
    await page.locator('#visit_date').fill('2026-10-02')
    await page.getByLabel('후기').fill('날짜와 함께 바꾼 후기')
    await page.getByRole('button', { name: '저장', exact: true }).click()
    const changed = page.locator('[data-sonner-toast]').filter({ hasText: '일정이 바뀌었어요' })
    await expect(changed.getByRole('button', { name: '다시 추가' })).toBeVisible()
    // "다시 추가" 는 저장한 값 전체로 — 바뀐 날짜와 함께 바꾼 후기가 메모에 실린다(옛 후기 아님)
    await changed.getByRole('button', { name: '다시 추가' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '취소' }).click()
    await expect.poll(() => titles.length).toBe(1)
    expect(titles.dates![0]).toBe('20261002/20261003')
    expect(titles.details![0]).toContain('후기: 날짜와 함께 바꾼 후기')
    expect(titles.details![0]).not.toContain('좋았다')

    await page.getByRole('button', { name: '방문 기록 수정' }).click()
    await page.getByLabel('후기').fill('또 가고 싶다')
    await page.getByRole('button', { name: '저장', exact: true }).click()
    const plain = page.locator('[data-sonner-toast]').filter({ hasText: '방문 기록을 수정했어요' })
    await expect(plain).toBeVisible()
    await expect(plain.getByRole('button')).toHaveCount(0)
  })
})

// ──────────────────────────────────────────────
// 캘린더 제안 — 예정일과 함께 등록한 항목이 상세에 도착하면 "캘린더에도 추가할까요?" 1회 제안
// PR #167 이 별도 파일(e2e/db/calendar-offer.spec.ts)로 만들었지만, 스텁 상태를 한 프로세스가
// 공유하는 DB 스펙은 파일이 갈라지는 순간 워커도 갈라져 서로의 상태를 지운다(CI #217 실패:
// run 43404010794 — isolation.spec.ts 와 동시 실행돼 제안 토스트를 못 찾음). 그래서
// playwright.config.ts 의 chromium-db 주석대로 이 파일 안으로 옮겼다. DB 스펙은 이 파일 하나뿐이다.
// ──────────────────────────────────────────────
test.describe('캘린더 제안 · 등록 직후 상세', () => {
  const OFFER = '캘린더에도 추가할까요?'

  /** 커플 A 로 "로그인"한 새 컨텍스트. 스텁을 먼저 초기화해 앞 테스트의 행을 물려받지 않는다. */
  async function signedIn(browser: import('@playwright/test').Browser) {
    await resetStub('twoCouples')
    const ctx = await browser.newContext()
    await ctx.addCookies(await coupleSessionCookies({ coupleId: refs.coupleA, userId: refs.userA }))
    return ctx
  }

  async function fillActivity(
    page: Page,
    title: string,
    plannedAt?: string,
    { open = true } = {}
  ) {
    if (open) await page.goto('/activities/new')
    await page.locator('#title').fill(title)
    await page.getByRole('button', { name: '실내', exact: true }).click()
    await page.getByRole('button', { name: '반나절', exact: true }).click()
    await page.getByRole('button', { name: '주간', exact: true }).click()
    if (plannedAt) await page.locator('#planned_at').fill(plannedAt)
  }

  async function fillPlace(page: Page, title: string, plannedAt?: string) {
    await page.goto('/places/new')
    await page.locator('#title').fill(title)
    await page.getByRole('button', { name: '점심', exact: true }).click()
    await page.locator('#area').fill('연남동')
    if (plannedAt) await page.locator('#planned_at').fill(plannedAt)
  }

  test('활동: 예정일과 함께 등록하면 상세 도착 시 제안 1회, 새로고침·뒤로가기로는 다시 안 뜬다', async ({ browser }) => {
    const ctx = await signedIn(browser)
    const page = await ctx.newPage()
    await fillActivity(page, '캘린더 제안 테스트', '2026-12-25')
    await page.getByRole('button', { name: '액티비티 등록하기' }).click()
    await expect(page).toHaveURL(/\/activities\/[^/?]+/)
    const offer = page.getByText(OFFER)
    await expect(offer).toBeVisible()
    await expect(page.getByRole('button', { name: '추가', exact: true })).toBeVisible()
    // 성공 문구는 없어야 한다(목적지 자기확인 원칙)
    await expect(page.getByText(/등록했어요/)).toHaveCount(0)

    await page.reload()
    await expect(page.getByRole('heading', { name: '캘린더 제목 문구' })).toHaveCount(0)
    await expect(page.getByText(OFFER)).toHaveCount(0)

    await page.goBack()
    await page.goForward()
    await expect(page.getByText(OFFER)).toHaveCount(0)
    await ctx.close()
  })

  test('활동: 예정일 없이 등록하면 상세에서 제안이 뜨지 않는다', async ({ browser }) => {
    const ctx = await signedIn(browser)
    const page = await ctx.newPage()
    await fillActivity(page, '예정일 없음')
    await page.getByRole('button', { name: '액티비티 등록하기' }).click()
    await expect(page).toHaveURL(/\/activities\/[^/?]+/)
    await expect(page.getByRole('heading', { name: '예정일 없음' })).toBeVisible()
    await expect(page.getByText(OFFER)).toHaveCount(0)
    await ctx.close()
  })

  test('활동: 제안의 [추가]는 머리말 첫 안내 다이얼로그를 거친다', async ({ browser }) => {
    const ctx = await signedIn(browser)
    const page = await ctx.newPage()
    await fillActivity(page, '머리말 확인', '2026-12-25')
    await page.getByRole('button', { name: '액티비티 등록하기' }).click()
    await expect(page.getByText(OFFER)).toBeVisible()
    await page.getByRole('button', { name: '추가', exact: true }).click()
    await expect(page.getByRole('heading', { name: '캘린더 제목 문구' })).toBeVisible()
    await ctx.close()
  })

  test('다이닝: 예정일과 함께 등록하면 상세 도착 시 제안이 뜬다', async ({ browser }) => {
    const ctx = await signedIn(browser)
    const page = await ctx.newPage()
    await fillPlace(page, '다이닝 제안 테스트', '2026-12-25')
    await page.getByRole('button', { name: '다이닝 등록하기' }).click()
    await expect(page).toHaveURL(/\/places\/[^/?]+/)
    await expect(page.getByText(OFFER)).toBeVisible()
    await page.reload()
    await expect(page.getByText(OFFER)).toHaveCount(0)
    await ctx.close()
  })

  test('계속 등록으로 저장한 항목에는 제안이 뜨지 않고, 최종 등록은 목록으로 간다', async ({ browser }) => {
    const ctx = await signedIn(browser)
    const page = await ctx.newPage()
    await fillActivity(page, '계속 1', '2026-12-25')
    await page.getByRole('button', { name: '저장하고 계속 등록하기' }).click()
    await expect(page.getByText(OFFER)).toHaveCount(0)
    // 같은 화면에서 이어서 채운다(다시 열면 연속 등록 상태가 초기화된다)
    await fillActivity(page, '계속 2', '2026-12-26', { open: false })
    await page.getByRole('button', { name: '액티비티 등록하기' }).click()
    await expect(page).toHaveURL(/\/list/)
    await expect(page.getByText(OFFER)).toHaveCount(0)
    await ctx.close()
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`일반 토스트 배경은 불투명하다(${scheme}) — 상단 바 위에서 글자가 비치지 않음`, async ({ browser }) => {
      await resetStub('twoCouples')
      const ctx = await browser.newContext({ colorScheme: scheme })
      await ctx.addCookies(await coupleSessionCookies({ coupleId: refs.coupleA, userId: refs.userA }))
      const page = await ctx.newPage()
      await fillActivity(page, '토스트 배경', '2026-12-25')
      await page.getByRole('button', { name: '액티비티 등록하기' }).click()
      await expect(page.getByText(OFFER)).toBeVisible()
      const bg = await page.locator('[data-sonner-toast]').evaluate((el) => getComputedStyle(el).backgroundColor)
      // rgba(0, 0, 0, 0) 같은 투명값이 아니고 알파가 1인 불투명 색이어야 한다
      expect(bg).toMatch(/^rgb\(/)
      await ctx.close()
    })
  }
})

/**
 * 카드 ⋮ 메뉴 "카테고리 변경" — 정보 수정 화면 없이 바텀시트에서 바로 옮긴다.
 *
 * 실제 PATCH /api/places/[id] 라우트(소유권 확인 포함)를 그대로 탄다. 저장 결과는 화면(토스트·카드 배지·
 * 카테고리 필터)과 스텁 DB 행 양쪽에서 확인하고, 같은 커플의 파트너 세션이 새로 연 목록에도 같은 값이
 * 보이는지 본다(서버 공유 데이터 = 기존 동기화 방식).
 */
test.describe('카드 메뉴 · 카테고리 변경', () => {
  const NEW_CAT = { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc9', name: '체험' }

  test.beforeEach(async () => {
    await resetStub('paired')
    await stubInsert('place_categories', {
      id: NEW_CAT.id,
      couple_id: refs.soloCouple,
      name: NEW_CAT.name,
      icon: 'Utensils',
      color: '#f472b6',
      sort_order: 1,
      is_default: false,
      is_hidden: false,
      created_at: '2026-01-01T00:00:00.000Z',
    })
  })

  test('⋮ 메뉴에서 카테고리를 바로 바꾸고 파트너 화면에도 반영된다', async ({ page, browser }) => {
    await loginAsSolo(page)
    await page.goto('/list?tab=place')

    const card = page.locator('div.group', { hasText: refs.titlePlcSolo1 })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: '더보기' }).click()

    // 메뉴 순서: 정보 수정 바로 아래 카테고리 변경
    const items = page.getByRole('menuitem')
    await expect(items.nth(0)).toHaveText('정보 수정')
    await expect(items.nth(1)).toHaveText('카테고리 변경')
    await items.nth(1).click()

    // 바텀시트: 현재 카테고리 체크
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByText('카테고리 변경')).toBeVisible()
    await expect(sheet.getByRole('radio', { name: '미분류' })).toHaveAttribute('aria-checked', 'true')
    await expect(sheet.getByRole('radio', { name: NEW_CAT.name })).toHaveAttribute('aria-checked', 'false')

    // 선택 즉시 저장(확인 버튼 없음) → 토스트 + 시트 닫힘 + 카드 배지 갱신
    await sheet.getByRole('radio', { name: NEW_CAT.name }).click()
    await expect(page.getByText(`'${NEW_CAT.name}'으로 옮겼어요`)).toBeVisible()
    await expect(sheet).toBeHidden()
    await expect(card.getByText(NEW_CAT.name, { exact: true })).toBeVisible()

    const row = await stubRowById<{ category_id: string }>('places', refs.plcSolo1)
    expect(row?.category_id).toBe(NEW_CAT.id)

    // 카테고리 필터에 즉시 반영 — 새 카테고리로 거르면 보이고, 이전 카테고리로 거르면 빠진다
    await page.goto(`/list?tab=place&category_id=${NEW_CAT.id}`)
    await expect(page.getByText(refs.titlePlcSolo1)).toBeVisible()
    await page.goto(`/list?tab=place&category_id=${refs.plcCategory}`)
    await expect(page.getByText(refs.titlePlcSolo1)).toBeHidden()

    // 파트너 세션
    const partnerCtx = await browser.newContext()
    const partner = await partnerCtx.newPage()
    await loginAsPartner(partner)
    await partner.goto('/list?tab=place')
    const partnerCard = partner.locator('div.group', { hasText: refs.titlePlcSolo1 })
    await expect(partnerCard.getByText(NEW_CAT.name, { exact: true })).toBeVisible()
    await partnerCtx.close()
  })

  test('현재 카테고리를 다시 누르면 저장 없이 닫힌다', async ({ page }) => {
    await loginAsSolo(page)
    await page.goto('/list?tab=place')
    const card = page.locator('div.group', { hasText: refs.titlePlcSolo1 })
    await card.getByRole('button', { name: '더보기' }).click()
    await page.getByRole('menuitem', { name: '카테고리 변경' }).click()

    let patched = false
    page.on('request', (r) => {
      if (r.method() === 'PATCH' && r.url().includes('/api/places/')) patched = true
    })
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('radio', { name: '미분류' }).click()
    await expect(sheet).toBeHidden()
    expect(patched).toBe(false)
  })
})

/**
 * 카테고리 관리(설정 > 카테고리 관리) — 실제 라우트·스텁 DB.
 *
 * 화면 동작(추가·중복 거부·순서·숨김·삭제 시 미분류 이동)과, 화면에 버튼이 없어도 서버가 막아야 하는
 * 경로(미분류 변경/삭제, 다른 커플 카테고리)를 함께 본다. 응답 코드만 보지 않고 스텁 DB 최종 상태를 확인한다.
 */
test.describe('카테고리 관리', () => {
  const CAFE = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccca1', name: '카페' }
  const BAR = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccca2', name: '바' }
  const CAFE_PLACE = 'd2222222-2222-4222-8222-2222222222a1'

  interface StubCategory {
    id: string
    couple_id: string
    name: string
    sort_order: number
    is_hidden: boolean
    icon_key: string | null
    system_key: string | null
  }

  test.beforeEach(async () => {
    await resetStub('paired')
    for (const [i, c] of [CAFE, BAR].entries()) {
      await stubInsert('place_categories', {
        id: c.id, couple_id: refs.soloCouple, name: c.name, icon_key: 'Coffee',
        system_key: null, sort_order: i + 1, is_default: true, is_hidden: false,
        created_at: '2026-01-01T00:00:00.000Z',
      })
    }
    // 카페에 연결된 다이닝 1건(삭제 시 미분류로 옮겨지는지 확인용)
    await stubInsert('places', {
      id: CAFE_PLACE, couple_id: refs.soloCouple, category_id: CAFE.id, title: 'E2E 카페 항목',
      area: '성수', status: 'wishlist',
    })
  })

  async function openManager(page: Page) {
    await loginAsSolo(page)
    await page.goto('/settings')
    await page.getByRole('link', { name: /카테고리 관리/ }).click()
    await expect(page.getByRole('heading', { name: '카테고리 관리' })).toBeVisible()
    await page.getByRole('tab', { name: '다이닝' }).click()
    await expect(page.getByRole('button', { name: `${CAFE.name} 이름 수정` })).toBeVisible()
  }

  async function placeCategories() {
    return (await stubRows<StubCategory>('place_categories')).filter((c) => c.couple_id === refs.soloCouple)
  }

  /** 화면에 보이는 줄 순서(카테고리 id) */
  async function rowOrder(page: Page) {
    return page.locator('li[data-category-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-category-id')))
  }

  test('설정에서 들어가 탭별 목록이 보이고 미분류 줄에는 편집 컨트롤이 없다', async ({ page }) => {
    await openManager(page)
    await expect(page.getByRole('button', { name: `${CAFE.name} 순서 변경`, exact: false })).toBeVisible()
    // 한 줄: 이름 옆에 건수
    await expect(page.getByRole('button', { name: `${CAFE.name} 이름 수정` })).toContainText('1건')

    const unc = page.locator('li', { hasText: '미분류' })
    await expect(unc).toContainText('1건')
    await expect(unc.getByRole('button')).toHaveCount(0) // 손잡이·아이콘·이름·숨김·삭제 모두 없음
    // 맨 아래 고정
    const order = await rowOrder(page)
    expect(order[order.length - 1]).toBe((await placeCategories()).find((c) => c.system_key === 'uncategorized')!.id)

    // 액티비티 탭은 별개 목록
    await page.getByRole('tab', { name: '액티비티' }).click()
    await expect(page.getByRole('button', { name: `${CAFE.name} 이름 수정` })).toBeHidden()
  })

  test('버튼은 36px 이상 터치 영역이고 손잡이만 touch-action 이 막혀 있다', async ({ page }) => {
    await openManager(page)
    for (const name of [`${CAFE.name} 아이콘 변경`, `${CAFE.name} 숨기기`, `${CAFE.name} 삭제`]) {
      const box = await page.getByRole('button', { name }).boundingBox()
      expect(box!.width).toBeGreaterThanOrEqual(36)
      expect(box!.height).toBeGreaterThanOrEqual(36)
    }
    const handle = page.getByRole('button', { name: new RegExp(`^${CAFE.name} 순서 변경`) })
    expect(await handle.evaluate((el) => getComputedStyle(el).touchAction)).toBe('none')
    const nameBtn = page.getByRole('button', { name: `${CAFE.name} 이름 수정` })
    expect(await nameBtn.evaluate((el) => getComputedStyle(el).touchAction)).not.toBe('none') // 스크롤 가능
  })

  test('추가: 내 커플 소유로 미분류 앞에 생기고, 같은 이름·빈 이름은 거부된다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: '카테고리 추가' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: '저장하기' })).toBeDisabled() // 빈 이름

    await dialog.getByLabel('이름').fill(CAFE.name)
    await dialog.getByRole('radio', { name: 'Popcorn' }).click()
    await dialog.getByRole('button', { name: '저장하기' }).click()
    await expect(dialog.getByText('이미 있는 이름이에요.')).toBeVisible() // 중복
    expect((await placeCategories()).filter((c) => c.name === CAFE.name)).toHaveLength(1)

    await dialog.getByLabel('이름').fill('브런치')
    await dialog.getByRole('button', { name: '저장하기' }).click()
    await expect(page.getByText('카테고리를 추가했어요')).toBeVisible()
    await expect(dialog).toBeHidden()

    const rows = await placeCategories()
    const created = rows.find((c) => c.name === '브런치')!
    expect(created.icon_key).toBe('Popcorn')
    const unc = rows.find((c) => c.system_key === 'uncategorized')!
    expect(created.sort_order).toBeLessThan(unc.sort_order) // 미분류는 맨 끝
  })

  test('이름: 눌러서 그 자리에서 고치고 Enter 로 저장한다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${CAFE.name} 이름 수정` }).click()
    const input = page.getByRole('textbox', { name: `${CAFE.name} 이름` })
    await input.fill('커피')
    await input.press('Enter')
    await expect(page.getByText('수정되었습니다!')).toBeVisible()
    await expect(page.getByRole('button', { name: '커피 이름 수정' })).toBeVisible()
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.name).toBe('커피')
  })

  test('이름: 바깥을 누르면(blur) 저장되고, Esc 는 원복한다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${CAFE.name} 이름 수정` }).click()
    await page.getByRole('textbox', { name: `${CAFE.name} 이름` }).fill('커피')
    await page.getByRole('heading', { name: '카테고리 관리' }).click() // 바깥 탭
    await expect(page.getByRole('button', { name: '커피 이름 수정' })).toBeVisible()
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.name).toBe('커피')

    await page.getByRole('button', { name: '커피 이름 수정' }).click()
    const input = page.getByRole('textbox', { name: '커피 이름' })
    await input.fill('취소할이름')
    await input.press('Escape')
    await expect(page.getByRole('button', { name: '커피 이름 수정' })).toBeVisible()
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.name).toBe('커피')
  })

  test('이름: 중복·빈 이름은 그 자리에 오류를 보이고 편집을 유지한다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${CAFE.name} 이름 수정` }).click()
    const input = page.getByRole('textbox', { name: `${CAFE.name} 이름` })

    await input.fill(BAR.name) // 같은 커플의 다른 카테고리와 중복
    await input.press('Enter')
    await expect(page.getByText('이미 있는 이름이에요.')).toBeVisible()
    await expect(input).toBeVisible() // 편집 유지

    await input.fill('   ') // 빈 이름
    await input.press('Enter')
    await expect(page.getByText('이름을 입력해 주세요.')).toBeVisible()
    await expect(input).toBeVisible()

    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.name).toBe(CAFE.name)
  })

  test('아이콘: 아이콘 버튼 → 시트에서 고르면 바로 저장된다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${CAFE.name} 아이콘 변경` }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('radio', { name: 'Coffee' })).toHaveAttribute('aria-checked', 'true')
    await sheet.getByRole('radio', { name: 'Cake' }).click()
    await expect(sheet).toBeHidden()
    await expect(page.getByText('수정되었습니다!')).toBeVisible()
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.icon_key).toBe('Cake')
  })

  test('순서: 손잡이를 끌어 옮기면 놓는 순간 저장된다', async ({ page }) => {
    await openManager(page)
    expect((await rowOrder(page)).slice(0, 2)).toEqual([CAFE.id, BAR.id])

    const handle = page.getByRole('button', { name: new RegExp(`^${BAR.name} 순서 변경`) })
    const box = (await handle.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 20, { steps: 4 })
    await page.mouse.move(x, y - 60, { steps: 6 }) // 한 줄 이상 위로
    await page.mouse.up()

    await expect.poll(async () => (await stubRowById<StubCategory>('place_categories', BAR.id))?.sort_order).toBe(1)
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.sort_order).toBe(2)
    expect((await rowOrder(page)).slice(0, 2)).toEqual([BAR.id, CAFE.id])
    const unc = (await placeCategories()).find((c) => c.system_key === 'uncategorized')!
    expect(unc.sort_order).toBe(3) // 미분류는 계속 맨 끝
  })

  test('순서: 손잡이에서 방향키로도 옮길 수 있다', async ({ page }) => {
    await openManager(page)
    const handle = page.getByRole('button', { name: new RegExp(`^${CAFE.name} 순서 변경`) })
    await handle.focus()
    await handle.press('ArrowDown')
    await expect.poll(async () => (await stubRowById<StubCategory>('place_categories', CAFE.id))?.sort_order).toBe(2)
    expect((await stubRowById<StubCategory>('place_categories', BAR.id))?.sort_order).toBe(1)
  })

  for (const dir of ['위', '아래'] as const) {
    test(`순서: ${dir}로 옮겨 놓으면 옮긴 줄만 놓은 자리에서 새 자리로 내려앉고 다른 줄은 움직이지 않는다`, async ({ page }) => {
      await openManager(page)
      const moving = dir === '위' ? BAR : CAFE
      const handle = page.getByRole('button', { name: new RegExp(`^${moving.name} 순서 변경`) })
      const box = (await handle.boundingBox())!
      const rowH = (await page.locator(`li[data-category-id="${moving.id}"]`).boundingBox())!.height
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      const dy = dir === '위' ? -rowH : rowH
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + dy / 2, { steps: 4 })
      await page.mouse.move(x, y + dy * 1.1, { steps: 4 }) // 한 칸 조금 넘게 — 놓는 순간 잔여 거리가 남는다

      await page.waitForTimeout(300) // 비켜 서는 줄의 150ms 이동이 끝난 뒤부터 기록한다
      // 놓기 직전부터 매 프레임 각 줄의 화면 위치·z-index 를 기록한다.
      await page.evaluate(() => {
        const w = window as unknown as { __frames: { tops: Record<string, number>; z: Record<string, string> }[]; __stop: boolean }
        w.__frames = []
        w.__stop = false
        const tick = () => {
          const tops: Record<string, number> = {}
          const z: Record<string, string> = {}
          document.querySelectorAll('li[data-category-id]').forEach((el) => {
            const id = el.getAttribute('data-category-id')!
            tops[id] = el.getBoundingClientRect().top
            z[id] = getComputedStyle(el).zIndex
          })
          w.__frames.push({ tops, z })
          if (!w.__stop) requestAnimationFrame(tick)
        }
        tick()
      })
      await page.mouse.up()
      await page.waitForTimeout(600)
      const frames = await page.evaluate(() => {
        const w = window as unknown as { __frames: { tops: Record<string, number>; z: Record<string, string> }[]; __stop: boolean }
        w.__stop = true
        return w.__frames
      })

      const final = frames[frames.length - 1].tops
      // 다른 줄: 드롭 직전 위치가 곧 드롭 후 위치 — 모든 프레임에서 최종 위치와의 차이가 없어야 한다(끌리는 중 비켜 선 위치 포함).
      for (const id of Object.keys(final).filter((id) => id !== moving.id)) {
        const maxDev = Math.max(...frames.map((f) => Math.abs(f.tops[id] - final[id])))
        expect(maxDev, `${id} 가 움직였다`).toBeLessThan(1.5)
      }
      // 옮긴 줄: 어떤 프레임에서도 최종 위치에서 1.2줄 이상 벗어나지 않고(튀지 않음), 최종 위치로 수렴한다.
      const devs = frames.map((f) => Math.abs(f.tops[moving.id] - final[moving.id]))
      expect(Math.max(...devs)).toBeLessThan(rowH * 0.6)
      expect(devs[devs.length - 1]).toBeLessThan(1)
      // 내려앉는 동안(최종 위치와 떨어진 프레임) 옮긴 줄이 다른 줄 위(z-index 2)에 있다.
      for (const f of frames) {
        if (Math.abs(f.tops[moving.id] - final[moving.id]) > 1) expect(f.z[moving.id]).toBe('2')
      }
      expect((await rowOrder(page)).slice(0, 2)).toEqual(dir === '위' ? [BAR.id, CAFE.id] : [BAR.id, CAFE.id])
    })
  }

  test('순서: 저장에 실패하면 원래 순서로 되돌아간다', async ({ page }) => {
    await openManager(page)
    await page.route('**/api/place-categories/order', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: '서버 오류가 발생했습니다.' }) })
    )
    const handle = page.getByRole('button', { name: new RegExp(`^${CAFE.name} 순서 변경`) })
    await handle.focus()
    await handle.press('ArrowDown')
    await expect(page.getByText('서버 오류가 발생했습니다.')).toBeVisible()
    await expect.poll(() => rowOrder(page).then((o) => o.slice(0, 2))).toEqual([CAFE.id, BAR.id])
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.sort_order).toBe(1)
  })

  test('숨김: 눈 토글로 숨기면 등록 폼 선택지에서 빠지고 기존 항목 뱃지는 그대로, 해제하면 돌아온다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${CAFE.name} 숨기기` }).click()
    await expect(page.getByText('숨겼어요')).toBeVisible()
    // 관리 화면에는 그대로 보이고(흐리게), 토글은 해제 상태가 된다
    await expect(page.getByRole('button', { name: `${CAFE.name} 숨김 해제` })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: `${CAFE.name} 이름 수정` })).toBeVisible()
    expect((await stubRowById<StubCategory>('place_categories', CAFE.id))?.is_hidden).toBe(true)

    await page.goto('/places/new')
    await expect(page.getByRole('button', { name: BAR.name })).toBeVisible()
    await expect(page.getByRole('button', { name: CAFE.name, exact: true })).toHaveCount(0)

    await page.goto('/list?tab=place')
    const card = page.locator('div.group', { hasText: 'E2E 카페 항목' })
    await expect(card.getByText(CAFE.name, { exact: true })).toBeVisible()

    await page.goto('/settings/categories')
    await page.getByRole('tab', { name: '다이닝' }).click()
    await page.getByRole('button', { name: `${CAFE.name} 숨김 해제` }).click()
    await expect(page.getByText('숨김을 해제했어요')).toBeVisible()
    await page.goto('/places/new')
    await expect(page.getByRole('button', { name: CAFE.name, exact: true })).toBeVisible()
  })

  test('삭제: 건수가 있으면 "N건은 미분류로 옮겨집니다", 항목은 미분류로 옮겨진 뒤 카테고리가 지워진다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${CAFE.name} 삭제` }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('1건은 미분류로 옮겨집니다.')).toBeVisible()
    await dialog.getByRole('button', { name: '삭제' }).click()
    await expect(page.getByText('삭제했어요. 1건은 미분류로 옮겼어요')).toBeVisible()

    expect(await stubRowById('place_categories', CAFE.id)).toBeFalsy()
    const unc = (await placeCategories()).find((c) => c.system_key === 'uncategorized')!
    const place = await stubRowById<{ category_id: string }>('places', CAFE_PLACE)
    expect(place?.category_id).toBe(unc.id) // 항목은 유실되지 않았다
    await expect(page.getByRole('button', { name: `${CAFE.name} 이름 수정` })).toBeHidden()
  })

  test('삭제: 0건이어도 확인창이 뜬다', async ({ page }) => {
    await openManager(page)
    await page.getByRole('button', { name: `${BAR.name} 삭제` }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('연결된 항목이 없어요.')).toBeVisible()
    expect(await stubRowById('place_categories', BAR.id)).toBeTruthy() // 확인 전에는 지워지지 않는다
    await dialog.getByRole('button', { name: '삭제' }).click()
    await expect(page.getByText('삭제했어요', { exact: true })).toBeVisible()
    expect(await stubRowById('place_categories', BAR.id)).toBeFalsy()
  })

  test('/list URL 의 category_id 가 삭제·숨김된 카테고리면 무시하고 URL 에서도 지운다', async ({ page }) => {
    await loginAsSolo(page)
    // 숨김 카테고리 하나를 심는다(삭제된 id 는 DB 에 없는 id 로 대신한다)
    await stubInsert('place_categories', {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccca3', couple_id: refs.soloCouple, name: '숨김카테고리',
      icon_key: 'Tag', system_key: null, sort_order: 9, is_default: false, is_hidden: true,
      created_at: '2026-01-01T00:00:00.000Z',
    })
    const hiddenId = 'cccccccc-cccc-4ccc-8ccc-cccccccccca3'
    const deletedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccca4' // 존재하지 않는(삭제된) id

    await page.goto(`/list?tab=place&category_id=${hiddenId},${deletedId}`)
    await waitForList(page)
    await expect(page.getByText(refs.titlePlcSolo1)).toBeVisible() // 전체 목록
    await expect.poll(() => new URL(page.url()).searchParams.get('category_id')).toBeNull()

    // 유효한 id 는 그대로 유지된다
    await page.goto(`/list?tab=place&category_id=${CAFE.id},${deletedId}`)
    await waitForList(page)
    await expect.poll(() => new URL(page.url()).searchParams.get('category_id')).toBe(CAFE.id)
  })

  test('서버가 미분류 이름 변경·숨김·삭제를 거부한다(UI 를 거치지 않아도)', async ({ page }) => {
    await loginAsSolo(page)
    await page.goto('/settings')
    const unc = (await placeCategories()).find((c) => c.system_key === 'uncategorized')!
    const url = `/api/place-categories/${unc.id}`

    expect((await apiCall(page, 'PATCH', url, { name: '기타' })).status).toBe(400)
    expect((await apiCall(page, 'PATCH', url, { is_hidden: true })).status).toBe(400)
    expect((await apiCall(page, 'DELETE', url)).status).toBe(400)
    const after = await stubRowById<StubCategory>('place_categories', unc.id)
    expect(after).toMatchObject({ name: '미분류', is_hidden: false })
  })
})

test.describe('카테고리 관리 · 커플 분리', () => {
  test('A 세션은 B 의 카테고리를 읽지도 바꾸지도 지우지도 못한다', async ({ page }) => {
    await loginAsA(page)
    await page.goto('/settings')

    const list = await apiCall(page, 'GET', '/api/activity-categories?scope=manage')
    const ids = ((list.json?.data ?? []) as { id: string }[]).map((c) => c.id)
    expect(ids).toContain(refs.actCategory)
    expect(ids).not.toContain(refs.actCategoryB)

    const url = `/api/activity-categories/${refs.actCategoryB}`
    expect((await apiCall(page, 'PATCH', url, { name: '탈취' })).status).toBe(404)
    expect((await apiCall(page, 'DELETE', url)).status).toBe(404)
    expect(
      (await apiCall(page, 'PUT', '/api/activity-categories/order', { ids: [refs.actCategoryB] })).status
    ).toBe(400)
    // A 가 B 의 카테고리로 항목을 만들거나 옮기려 해도 거부된다
    expect(
      (await apiCall(page, 'PATCH', `/api/activities/${refs.actA1}`, { category_id: refs.actCategoryB })).status
    ).toBe(400)

    const b = await stubRowById<{ name: string; couple_id: string }>('activity_categories', refs.actCategoryB)
    expect(b).toMatchObject({ name: '미분류', couple_id: refs.coupleB })
    const actB1 = await stubRowById<{ category_id: string }>('activities', refs.actB1)
    expect(actB1?.category_id).toBe(refs.actCategoryB)
  })
})

test.describe('설정 메뉴 목록', () => {
  const PREFIX_KEY = 'today-date:calendar-title-prefix'
  const SEEN_KEY = 'today-date:calendar-prefix-intro-seen'
  const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key)

  // 파일 공통 시나리오(twoCouples)에는 solo 커플이 없다. 직전 묶음이 남긴 미들웨어
  // session_version 캐시(15초)에 기대지 않도록, loginAsSolo 가 가리키는 커플을 직접 준비한다.
  test.beforeEach(async () => {
    await resetStub('solo')
  })

  test('한 카드 안 메뉴 줄 — 캘린더 제목 문구는 현재 값(없으면 "설정 안 함")을 보이고 하위 화면으로 간다', async ({ page }) => {
    await loginAsSolo(page)
    await page.goto('/settings')
    const calRow = page.getByRole('link', { name: /캘린더 제목 문구/ })
    await expect(calRow).toContainText('설정 안 함')
    await expect(page.getByRole('link', { name: /카테고리 관리/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /AI 연결/ })).toBeVisible()
    // 세 줄이 같은 카드(li 세 개) 안에 있다
    await expect(page.locator('main ul > li')).toHaveCount(3)

    await calRow.click()
    await expect(page).toHaveURL(/\/settings\/calendar-title$/)
    await expect(page.getByRole('heading', { name: '캘린더 제목 문구' })).toBeVisible()
    await expect(page.getByText('이 기기에만').first()).toBeVisible()
  })

  test('저장하면 토스트 후 설정으로 돌아가 목록 값이 바뀌고, 첫 안내는 다시 뜨지 않는 상태가 된다', async ({ page }) => {
    await loginAsSolo(page)
    await page.goto('/settings/calendar-title')
    await page.getByRole('textbox', { name: '캘린더 제목 문구' }).fill('[데이트] ')
    await page.getByRole('button', { name: '저장' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByText('수정되었습니다!')).toBeVisible()
    await expect(page.getByRole('link', { name: /캘린더 제목 문구/ })).toContainText('[데이트]')
    expect(await stored(page, PREFIX_KEY)).toBe('[데이트] ')
    expect(await stored(page, SEEN_KEY)).toBe('1')
    // 다시 들어오면 저장값이 입력에 채워져 있다
    await page.getByRole('link', { name: /캘린더 제목 문구/ }).click()
    await expect(page.getByRole('textbox', { name: '캘린더 제목 문구' })).toHaveValue('[데이트] ')
  })

  test('뒤로 가기(설정으로)는 저장 없이 돌아간다', async ({ page }) => {
    await loginAsSolo(page)
    await page.goto('/settings/calendar-title')
    await page.getByRole('textbox', { name: '캘린더 제목 문구' }).fill('저장 안 함')
    await page.getByRole('link', { name: '설정으로' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByRole('link', { name: /캘린더 제목 문구/ })).toContainText('설정 안 함')
    expect(await stored(page, PREFIX_KEY)).toBeNull()
  })

  test('카테고리 하위 화면 안내에 적용 범위가 보인다', async ({ page }) => {
    await loginAsSolo(page)
    await page.goto('/settings/categories')
    await expect(page.getByText('파트너와 함께')).toBeVisible()
  })
})

/**
 * AI 연결 — 토큰 발급·복사·폐기 화면과 에이전트 API 를 실제 미들웨어·라우트로 확인한다.
 * 에이전트 요청은 쿠키가 없는 별도 요청 컨텍스트로 보낸다(외부 프로그램이 부르는 것과 같다).
 */
test.describe('AI 연결', () => {
  interface StubToken {
    id: string; couple_id: string; user_id: string; name: string
    token_hash: string; last_used_at: string | null; revoked_at: string | null
  }
  interface StubItem {
    id: string; title: string; couple_id: string; info_status: string
    created_by: string | null; created_via_token: string | null; parking_note: string | null
  }

  test.beforeEach(async () => {
    await resetStub('paired')
  })

  async function openAgents(page: Page) {
    await loginAsSolo(page)
    await page.goto('/settings')
    await page.getByRole('link', { name: /AI 연결/ }).click()
    await expect(page.getByRole('heading', { name: 'AI 연결' })).toBeVisible()
  }

  async function fillIssue(page: Page, name: string, passcode: string) {
    await page.getByRole('button', { name: '토큰 발급' }).click()
    await page.getByLabel('이름').fill(name)
    await page.getByLabel('패스코드 확인').fill(passcode)
    await page.getByRole('button', { name: '발급하기' }).click()
  }

  /** 쿠키 없이 토큰만으로 부르는 외부 에이전트. */
  function agent(playwright: PlaywrightWorkerArgs['playwright'], baseURL: string, token?: string) {
    return playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      maxRedirects: 0,
    })
  }

  for (const [device, viewport] of [
    ['모바일', { width: 390, height: 844 }],
    ['데스크톱', { width: 1280, height: 900 }],
  ] as const) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`발급 → 복사 → 사용 → 폐기 (${device} · ${scheme})`, async ({ browser, playwright, baseURL }) => {
        const ctx = await browser.newContext({
          viewport, colorScheme: scheme, permissions: ['clipboard-read', 'clipboard-write'],
        })
        const page = await ctx.newPage()
        await openAgents(page)
        await expect(page.getByText('아직 연결한 AI가 없어요.')).toBeVisible()

        await fillIssue(page, '살뜰이', refs.soloPasscode)
        const field = page.getByLabel('발급된 토큰')
        const token = await field.inputValue()
        expect(token).toMatch(/^tdagent_[A-Za-z0-9_-]{43}$/)

        await page.getByRole('button', { name: '복사하기' }).click()
        await expect(page.getByRole('button', { name: '복사했어요' })).toBeVisible()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(token)

        // 다시 볼 수 없는 값이라 바깥을 눌러도 닫히지 않는다. 닫으면 화면 어디에도 남지 않는다.
        await page.mouse.click(5, 5)
        await expect(field).toBeVisible()
        await page.getByRole('button', { name: '닫기' }).click()
        await expect(field).toHaveCount(0)
        expect(await page.content()).not.toContain(token)
        await expect(page.getByText('마지막 사용 없음')).toBeVisible()
        expect(JSON.stringify(await stubRows('agent_tokens'))).not.toContain(token)

        const api = await agent(playwright, baseURL!, token)
        expect((await api.get('/api/agent/categories')).status()).toBe(200)
        await page.reload()
        await expect(page.getByText(/마지막 사용 \d{4}년/)).toBeVisible()
        // 가로로 넘치지 않는다
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
        ).toBe(true)

        await page.getByRole('button', { name: '살뜰이 폐기' }).click()
        await page.getByRole('button', { name: '취소' }).click()
        expect((await api.get('/api/agent/categories')).status()).toBe(200)
        await page.getByRole('button', { name: '살뜰이 폐기' }).click()
        await page.getByRole('button', { name: '폐기', exact: true }).click()
        await expect(page.getByText('아직 연결한 AI가 없어요.')).toBeVisible()
        expect((await api.get('/api/agent/categories')).status()).toBe(401)

        await api.dispose()
        await ctx.close()
      })
    }
  }

  test('패스코드가 틀리면 발급되지 않고 남은 횟수를 보인다', async ({ page }) => {
    await openAgents(page)
    await fillIssue(page, '살뜰이', '000000')
    await expect(page.getByText('패스코드가 틀렸습니다. (4회 남음)')).toBeVisible()
    await expect(page.getByLabel('패스코드 확인')).toHaveValue('')
    expect(await stubRows('agent_tokens')).toHaveLength(0)
  })

  test('복사가 막힌 브라우저에서는 토큰을 선택해 두고 직접 복사하라고 알린다', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('denied')) },
      })
    })
    await openAgents(page)
    await fillIssue(page, '살뜰이', refs.soloPasscode)
    const field = page.getByLabel('발급된 토큰')
    await page.getByRole('button', { name: '복사하기' }).click()
    await expect(page.getByText(/직접 복사해 주세요/)).toBeVisible()
    expect(
      await field.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)
    ).toBe((await field.inputValue()).length)
  })

  test('파트너도 상대가 만든 토큰을 보고 폐기할 수 있다', async ({ page, browser }) => {
    await openAgents(page)
    await fillIssue(page, '꼼꼼이', refs.soloPasscode)
    await expect(page.getByLabel('발급된 토큰')).toBeVisible()

    const ctx = await browser.newContext()
    const partner = await ctx.newPage()
    await loginAsPartner(partner)
    await partner.goto('/settings/agents')
    await expect(partner.getByText(refs.soloEmail)).toBeVisible()
    await partner.getByRole('button', { name: '꼼꼼이 폐기' }).click()
    await partner.getByRole('button', { name: '폐기', exact: true }).click()
    await expect(partner.getByText('아직 연결한 AI가 없어요.')).toBeVisible()
    const [row] = await stubRows<StubToken>('agent_tokens')
    expect(row.user_id).toBe(refs.soloUser)
    expect(row.revoked_at).not.toBeNull()
    await ctx.close()
  })

  test('에이전트 흐름: 카테고리 → 등록 → 재전송 → 비슷한 항목 → 보강 → 조회', async ({
    page, playwright, baseURL,
  }) => {
    await loginAsSolo(page)
    await page.goto('/settings')
    const issued = await apiCall(page, 'POST', '/api/agent-tokens', {
      name: '살뜰이', passcode: refs.soloPasscode,
    })
    expect(issued.status).toBe(201)
    const api = await agent(playwright, baseURL!, issued.json!.token as string)
    const post = (data: unknown) => api.post('/api/agent/activities', { data })
    const before = (await stubRows('activities')).length

    const missing = await post({ title: '뮤지컬 위키드' })
    expect(missing.status()).toBe(400)
    expect((await missing.json()).missing).toEqual(['location_type', 'duration_bucket', 'idempotency_key'])

    // 같은 키의 동시 요청 — 항목은 하나, 모두 같은 항목을 받는다.
    const body = {
      title: '미세스 다웃파이어 뮤지컬 관람', location_type: 'indoor', duration_bucket: 'half',
      idempotency_key: 'e2e-doubtfire-1', ends_on: '2099-03-01',
    }
    const burst = await Promise.all(Array.from({ length: 4 }, () => post(body)))
    const ids = await Promise.all(burst.map(async (r) => (await r.json()).data.id as string))
    expect(new Set(ids).size).toBe(1)
    expect(burst.filter((r) => r.status() === 201)).toHaveLength(1)
    expect(await stubRows('activities')).toHaveLength(before + 1)
    const [token] = await stubRows<StubToken>('agent_tokens')
    expect(await stubRowById<StubItem>('activities', ids[0])).toMatchObject({
      couple_id: refs.soloCouple, created_by: refs.soloUser, created_via_token: token.id, info_status: 'pending',
    })

    const twin = { ...body, title: '뮤지컬 미세스다웃파이어 관람', idempotency_key: 'e2e-doubtfire-2' }
    const similar = await post(twin)
    expect(similar.status()).toBe(409)
    expect((await similar.json()).similar).toEqual([{ id: ids[0], title: body.title, status: 'wishlist' }])
    expect((await post({ ...twin, user_confirmed_similar: true })).status()).toBe(201)

    const patched = await api.patch(`/api/agent/activities/${ids[0]}`, {
      data: {
        parking_note: '2시간 무료', info_status: 'verified',
        info_source_url: 'https://example.com/show', info_checked_at: '2026-12-31T10:00:00+09:00',
      },
    })
    expect(patched.status()).toBe(200)
    const list = await (await api.get('/api/agent/activities?info_status=verified')).json()
    expect(list.data.map((d: StubItem) => [d.id, d.parking_note])).toEqual([[ids[0], '2시간 무료']])

    // 등록된 항목은 앱 목록에도 그대로 보인다.
    await page.goto('/list')
    await expect(page.getByText(body.title)).toBeVisible()
    await api.dispose()
  })

  test('토큰으로는 에이전트 API 만 열리고, 다른 커플 항목은 없는 항목과 같은 404 다', async ({
    page, playwright, baseURL,
  }) => {
    await loginAsSolo(page)
    await page.goto('/settings')
    const issued = await apiCall(page, 'POST', '/api/agent-tokens', {
      name: '살뜰이', passcode: refs.soloPasscode,
    })
    const token = issued.json!.token as string
    await stubInsert('activities', {
      id: refs.actB1, couple_id: refs.coupleB, title: refs.titleActB1, location_type: 'outdoor',
    })

    const api = await agent(playwright, baseURL!, token)
    for (const id of [refs.actB1, '99999999-9999-4999-8999-999999999999']) {
      const res = await api.patch(`/api/agent/activities/${id}`, { data: { hours_note: '침범' } })
      expect(res.status()).toBe(404)
      expect((await res.json()).code).toBe('not_found')
    }
    expect((await stubRowById<{ hours_note: unknown }>('activities', refs.actB1))!.hours_note).toBeNull()

    for (const path of ['/api/activities', '/api/places', '/api/dashboard/stats', '/api/agent-tokens']) {
      expect((await api.get(path)).status(), path).toBe(401)
    }
    const again = await api.post('/api/agent-tokens', { data: { name: 'x', passcode: refs.soloPasscode } })
    expect(again.status()).toBe(401)
    const [row] = await stubRows<StubToken>('agent_tokens')
    expect((await api.delete(`/api/agent-tokens/${row.id}`)).status()).toBe(401)
    expect((await api.delete(`/api/agent/activities/${refs.actSolo1}`)).status()).toBe(405)
    expect(await stubRows('agent_tokens')).toHaveLength(1)
    await api.dispose()

    for (const bad of [undefined, 'tdagent_' + 'x'.repeat(43)]) {
      const anon = await agent(playwright, baseURL!, bad)
      for (const path of ['/api/agent/categories', '/api/agent/activities', '/api/agent/places']) {
        expect((await anon.get(path)).status(), path).toBe(401)
      }
      await anon.dispose()
    }
  })
})
