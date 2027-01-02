import { createAgentItemRoutes } from '@/lib/agent/items'

export const dynamic = 'force-dynamic'

/** 에이전트용 보강 — 위시 항목의 보강 칸만 바꾼다(lib/agent/items.ts). */
export const PATCH = createAgentItemRoutes('activities').PATCH
