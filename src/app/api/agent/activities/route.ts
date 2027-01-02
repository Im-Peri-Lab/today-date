import { createAgentItemRoutes } from '@/lib/agent/items'

export const dynamic = 'force-dynamic'

/** 에이전트용 조회·등록. 인증과 구현은 두 트랙 공용(lib/agent/items.ts). */
const routes = createAgentItemRoutes('activities')

export const GET = routes.GET
export const POST = routes.POST
