/**
 * [진단 전용 — diag/home-coldstart-timing, 머지 금지]
 *
 * 서버 함수 인스턴스가 콜드인지(이 인스턴스의 첫 실행인지) 구분하는 표식.
 * 서버 안에서 잰 구간 시간에는 함수 기동 자체가 잡히지 않으므로,
 * 콜드 여부·프로세스 나이(uptime)·모듈 로드 후 경과 시간을 함께 남겨 기동 구간을 가늠한다.
 */
const moduleLoadedAt = Date.now()
let firstRun = true

export function coldStartInfo() {
  const cold = firstRun
  firstRun = false
  return {
    cold: cold ? 1 : 0,
    uptimeMs: typeof process !== 'undefined' && process.uptime ? process.uptime() * 1000 : -1,
    sinceModuleLoadMs: Date.now() - moduleLoadedAt,
  }
}
