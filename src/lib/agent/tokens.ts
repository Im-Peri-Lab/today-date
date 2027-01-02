import crypto from 'crypto'

/** 원문 앞머리 — 로그·저장소에서 눈과 마스킹 규칙(§ lib/sentry/scrub.ts)이 알아보게 한다. */
export const AGENT_TOKEN_PREFIX = 'tdagent_'
export const AGENT_TOKEN_TTL_DAYS = 180

/** 무작위 32바이트(base64url 43자). 원문은 발급 응답에만 쓰고 어디에도 저장하지 않는다. */
export function generateAgentToken(): string {
  return AGENT_TOKEN_PREFIX + crypto.randomBytes(32).toString('base64url')
}

/**
 * DB 에 저장·조회하는 값. 이메일 토큰과 달리 bcrypt 가 아니라 SHA-256 인 이유 —
 * 원문이 256비트 무작위라 대입 공격이 성립하지 않고, 해시로 바로 한 행을 찾을 수 있어야 한다.
 */
export function hashAgentToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}
