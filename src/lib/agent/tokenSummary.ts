export const AGENT_TOKEN_NAME_MAX = 30

/** 화면에 보이는 토큰 한 줄. 원문·해시는 담지 않는다. */
export interface AgentTokenSummary {
  id: string
  name: string
  /** 토큰 주인의 표시 이름(닉네임, 없으면 이메일) */
  owner: string
  created_at: string
  expires_at: string
  last_used_at: string | null
}
