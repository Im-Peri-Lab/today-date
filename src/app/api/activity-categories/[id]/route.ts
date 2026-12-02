import { createCategoryRoutes } from '@/lib/api/categoryRoutes'

export const dynamic = 'force-dynamic'

const routes = createCategoryRoutes('activity_categories')

export const PATCH = routes.PATCH
export const DELETE = routes.DELETE
