import { test, expect, type Page } from '@playwright/test'
import { coupleSessionCookies } from './helpers/auth'
import { refs } from './helpers/stub'

/**
 * 다이얼로그·바텀시트 뒤로가기(공용 Dialog 의 history 연동, src/lib/dialogHistory.ts).
 *  - 열린 상태에서 뒤로가기 1회 → 다이얼로그만 닫히고 화면은 그대로.
 *  - X·취소로 닫은 뒤 뒤로가기 → 바로 이전 화면(빈 기록 없음).
 *  - 확인 후 화면 이동(삭제 → 목록) → 다이얼로그 항목이 대체돼 기록이 늘지 않는다.
 * 변경 요청(DELETE)은 브라우저에서 가로채 스텁 DB 를 바꾸지 않는다.
 */

const DETAIL = `/activities/${refs.actA1}`

/** 안드로이드 뒤로가기·iOS 스와이프와 같은 history traversal */
async function pressBack(page: Page) {
  await page.evaluate(() => window.history.back())
}

test.describe('다이얼로그 뒤로가기', () => {
  test.beforeEach(async ({ context, page }) => {
    await context.addCookies(
      await coupleSessionCookies({ coupleId: refs.coupleA, userId: refs.userA })
    )
    // 이전 화면 = 홈. 상세는 클라이언트 이동이 아니어도 history 항목이 하나 쌓인다.
    await page.goto('/')
    await page.goto(DETAIL)
    await expect(page.getByRole('button', { name: '삭제' })).toBeVisible()
  })

  test('열린 삭제 확인 → 뒤로가기 1회에 닫힘만, 다시 뒤로가기 → 이전 화면', async ({ page }) => {
    await page.getByRole('button', { name: '삭제' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    await pressBack(page)
    await expect(dialog).toBeHidden()
    await page.waitForTimeout(300)
    expect(new URL(page.url()).pathname).toBe(DETAIL)
    await expect(page.getByRole('button', { name: '삭제' })).toBeVisible()

    await pressBack(page)
    await expect(page).toHaveURL(/\/$/)
  })

  test('취소로 닫은 뒤 뒤로가기 1회 → 바로 이전 화면', async ({ page }) => {
    const before = await page.evaluate(() => window.history.length)
    await page.getByRole('button', { name: '삭제' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: '취소' }).click()
    await expect(dialog).toBeHidden()
    await page.waitForTimeout(300)

    // 다이얼로그 항목은 forward 쪽으로 밀려났고 현재 위치는 원래 상세 항목
    expect(new URL(page.url()).pathname).toBe(DETAIL)
    expect(await page.evaluate(() => (window.history.state ?? {}).__tdDialog ?? 0)).toBe(0)
    expect(await page.evaluate(() => window.history.length)).toBe(before + 1)

    await pressBack(page)
    await expect(page).toHaveURL(/\/$/)
  })

  test('바깥 탭으로 닫고 곧바로 다시 열어도 뒤로가기 1회에 닫힘만', async ({ page }) => {
    await page.getByRole('button', { name: '삭제' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.mouse.click(8, 8) // 바깥(오버레이) 탭
    await expect(dialog).toBeHidden()
    // back() 처리 직후 곧바로 다시 열기
    await page.getByRole('button', { name: '삭제' }).click()
    await expect(dialog).toBeVisible()

    await pressBack(page)
    await expect(dialog).toBeHidden()
    await page.waitForTimeout(300)
    expect(new URL(page.url()).pathname).toBe(DETAIL)

    await pressBack(page)
    await expect(page).toHaveURL(/\/$/)
  })

  test('삭제 확인 → 목록 이동 후 기록이 늘지 않는다(다이얼로그 항목 대체)', async ({ page }) => {
    await page.route('**/api/activities/*', (route) =>
      route.request().method() === 'DELETE'
        ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"data":null}' })
        : route.continue()
    )
    const before = await page.evaluate(() => window.history.length)
    await page.getByRole('button', { name: '삭제' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '삭제' }).click()
    await expect(page).toHaveURL(/\/list/)
    expect(await page.evaluate(() => window.history.length)).toBe(before + 1)
    expect(await page.evaluate(() => (window.history.state ?? {}).__tdDialog ?? 0)).toBe(0)

    // 뒤로가기 1회 → 다이얼로그를 열기 전의 상세 항목(중복 상세 항목 없음)
    await pressBack(page)
    await expect(page).toHaveURL(new RegExp(`${DETAIL}$`))
    await pressBack(page)
    await expect(page).toHaveURL(/\/$/)
  })

  test('목록 카드 ⋮ → 카테고리 변경 시트: 뒤로가기 1회에 닫힘만', async ({ page }) => {
    await page.goto('/list?tab=activity')
    await page.getByRole('button', { name: '더보기' }).first().click()
    await page.getByRole('menuitem', { name: '카테고리 변경' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()

    await pressBack(page)
    await expect(sheet).toBeHidden()
    await page.waitForTimeout(300)
    expect(new URL(page.url()).pathname).toBe('/list')

    await pressBack(page)
    await expect(page).toHaveURL(new RegExp(`${DETAIL}$`))
  })
})
