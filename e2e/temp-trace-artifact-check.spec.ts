import { test, expect } from '@playwright/test'

// TEMP(머지 전 제거): CI trace artifact 업로드 실증용.
// 첫 시도만 일부러 실패하고 재시도(retries: 1)에서 통과한다 — "재시도로 묻힌 flaky" 상황을
// 재현해 잡이 success 여도 실패 시도의 trace.zip 이 artifact 로 올라가는지 확인한다.
test('TEMP trace artifact 검증 — 첫 시도만 실패', async ({ page }, testInfo) => {
  await page.goto('/')
  expect(testInfo.retry, '의도된 첫 시도 실패(trace artifact 검증용)').toBeGreaterThan(0)
})
