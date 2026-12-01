import { test, expect, type Page } from '@playwright/test'
import { coupleSessionCookies } from '../helpers/auth'
import { refs, resetStub, stubInsert, stubRowById } from '../helpers/stub'

/**
 * 카드 ⋮ 메뉴 "카테고리 변경" — 정보 수정 화면 없이 바텀시트에서 바로 옮긴다.
 *
 * 실제 PATCH /api/places/[id] 라우트(소유권 확인 포함)를 그대로 타므로 /api 를 mocking 하지 않는다.
 * 저장 결과는 화면(토스트·카드 배지·카테고리 필터)과 스텁 DB 행 양쪽에서 확인하고,
 * 같은 커플의 파트너 세션이 새로 연 목록에도 같은 값이 보이는지 본다(서버 공유 데이터 = 기존 동기화 방식).
 */

const NEW_CAT = { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc9', name: '체험' }

async function login(page: Page, userId: string) {
  await page.context().addCookies(
    await coupleSessionCookies({ coupleId: refs.soloCouple, userId })
  )
}

test.beforeEach(async () => {
  await resetStub('paired')
  await stubInsert('place_categories', {
    id: NEW_CAT.id,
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
  await login(page, refs.soloUser)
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

  // 카테고리 필터 탭에 즉시 반영 — 새 카테고리로 거르면 보이고, 이전 카테고리로 거르면 빠진다
  await page.goto(`/list?tab=place&category_id=${NEW_CAT.id}`)
  await expect(page.getByText(refs.titlePlcSolo1)).toBeVisible()
  await page.goto(`/list?tab=place&category_id=${refs.plcCategory}`)
  await expect(page.getByText(refs.titlePlcSolo1)).toBeHidden()

  // 파트너 세션
  const partnerCtx = await browser.newContext()
  const partner = await partnerCtx.newPage()
  await login(partner, refs.partnerUser)
  await partner.goto('/list?tab=place')
  const partnerCard = partner.locator('div.group', { hasText: refs.titlePlcSolo1 })
  await expect(partnerCard.getByText(NEW_CAT.name, { exact: true })).toBeVisible()
  await partnerCtx.close()
})

test('현재 카테고리를 다시 누르면 저장 없이 닫힌다', async ({ page }) => {
  await login(page, refs.soloUser)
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
