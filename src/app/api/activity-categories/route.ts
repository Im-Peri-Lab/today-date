import { createCategoryRoutes } from '@/lib/api/categoryRoutes'

export const dynamic = 'force-dynamic'

/** 액티비티 카테고리 — 자기 커플 것만. 구현은 두 트랙 공용(lib/api/categoryRoutes.ts). */
const routes = createCategoryRoutes('activity_categories')

export const GET = routes.GET
export const POST = routes.POST
