import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSupabaseClient } from '@/lib/supabase/client'
import { requireCoupleScope } from '@/lib/auth/coupleScope'
import { readJsonBody, zodErrorResponse } from '@/lib/api/validation'
import { UNCATEGORIZED_KEY, type CategoryTable } from '@/lib/data/categories'
import {
  CATEGORY_NAME_MAX,
  DEFAULT_CATEGORY_ICON_KEY,
  isCategoryIconKey,
} from '@/lib/categoryIconKeys'
import { reportError } from '@/lib/observability'

/**
 * 카테고리 관리 API 의 두 트랙(액티비티/다이닝) 공용 구현.
 * 모든 쿼리는 세션 커플(couple_id)로만 좁힌다 — 다른 커플의 카테고리는 존재하지 않는 것처럼
 * 404(단건) / 400(순서 목록) 으로 응답한다.
 */

const SELECT_COLUMNS =
  'id,name,icon,icon_key,system_key,color,sort_order,is_default,is_hidden,created_at'

type Row = {
  id: string
  name: string
  system_key: string | null
  sort_order: number
  is_hidden: boolean
}

const ITEM_TABLE: Record<CategoryTable, 'activities' | 'places'> = {
  activity_categories: 'activities',
  place_categories: 'places',
}

const nameSchema = z
  .string({ error: '이름을 입력해 주세요.' })
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .min(1, '이름을 입력해 주세요.')
      .max(CATEGORY_NAME_MAX, `이름은 ${CATEGORY_NAME_MAX}자 이하로 입력해 주세요.`)
  )

const iconKeySchema = z
  .string()
  .refine(isCategoryIconKey, { message: '선택할 수 없는 아이콘이에요.' })

const createSchema = z.object({
  name: nameSchema,
  icon_key: iconKeySchema.optional(),
})

const patchSchema = z
  .object({
    name: nameSchema.optional(),
    icon_key: iconKeySchema.optional(),
    is_hidden: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: '바꿀 내용이 없어요.' })

const orderSchema = z.object({
  ids: z.array(z.string().uuid()).max(200),
})

const ERR = {
  server: () => NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 }),
  notFound: () => NextResponse.json({ error: '카테고리를 찾을 수 없습니다.' }, { status: 404 }),
  duplicate: () => NextResponse.json({ error: '이미 있는 이름이에요.' }, { status: 409 }),
}

async function loadAll(table: CategoryTable, coupleId: string): Promise<Row[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from(table)
    .select('id,name,system_key,sort_order,is_hidden')
    .eq('couple_id', coupleId)
    .order('sort_order', { ascending: true })
  if (error) throw error
  return (data ?? []) as Row[]
}

const isUniqueViolation = (err: unknown) =>
  typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'

export function createCategoryRoutes(table: CategoryTable) {
  const itemTable = ITEM_TABLE[table]
  const tag = `/api/${table.replace('_', '-')}`

  /** GET — 기본은 숨기지 않은 것만(칩·폼·위저드용). ?scope=manage 는 숨긴 것 + 연결 항목 수(관리 화면용). */
  async function GET(req: NextRequest) {
    try {
      const scope = await requireCoupleScope()
      if (!scope.ok) return scope.response

      const manage = req.nextUrl.searchParams.get('scope') === 'manage'
      const supabase = getSupabaseClient()
      let query = supabase
        .from(table)
        .select(SELECT_COLUMNS)
        .eq('couple_id', scope.coupleId)
      if (!manage) query = query.eq('is_hidden', false)
      const { data, error } = await query.order('sort_order', { ascending: true })
      if (error) throw error

      if (!manage) return NextResponse.json({ data })

      // 삭제 확인창의 "N건은 미분류로 옮겨집니다" 용 — 이 커플의 항목만 센다.
      const { data: items, error: itemsError } = await supabase
        .from(itemTable)
        .select('category_id')
        .eq('couple_id', scope.coupleId)
      if (itemsError) throw itemsError
      const counts = new Map<string, number>()
      for (const item of items ?? []) {
        if (item.category_id) counts.set(item.category_id, (counts.get(item.category_id) ?? 0) + 1)
      }
      return NextResponse.json({
        data: (data ?? []).map((row) => ({ ...row, item_count: counts.get(row.id) ?? 0 })),
      })
    } catch (err) {
      reportError(`[GET ${tag}]`, err)
      return ERR.server()
    }
  }

  async function POST(req: NextRequest) {
    try {
      const bodyResult = await readJsonBody(req)
      if (!bodyResult.ok) return bodyResult.response
      const parsed = createSchema.safeParse(bodyResult.body)
      if (!parsed.success) return zodErrorResponse(parsed.error)

      const scope = await requireCoupleScope()
      if (!scope.ok) return scope.response

      const rows = await loadAll(table, scope.coupleId)
      if (rows.some((r) => r.name === parsed.data.name)) return ERR.duplicate()

      // 새 카테고리는 미분류(맨 끝 고정) 바로 앞에 둔다.
      const system = rows.find((r) => r.system_key === UNCATEGORIZED_KEY)
      const maxOrder = rows
        .filter((r) => r.system_key !== UNCATEGORIZED_KEY)
        .reduce((m, r) => Math.max(m, r.sort_order), 0)

      const supabase = getSupabaseClient()
      const { data, error } = await supabase
        .from(table)
        .insert({
          couple_id: scope.coupleId,
          name: parsed.data.name,
          icon_key: parsed.data.icon_key ?? DEFAULT_CATEGORY_ICON_KEY,
          sort_order: maxOrder + 1,
          is_default: false,
          is_hidden: false,
        })
        .select(SELECT_COLUMNS)
        .single()
      if (error) {
        if (isUniqueViolation(error)) return ERR.duplicate()
        throw error
      }

      if (system) {
        const { error: moveError } = await supabase
          .from(table)
          .update({ sort_order: maxOrder + 2 })
          .eq('id', system.id)
          .eq('couple_id', scope.coupleId)
        if (moveError) throw moveError
      }

      return NextResponse.json({ data }, { status: 201 })
    } catch (err) {
      reportError(`[POST ${tag}]`, err)
      return ERR.server()
    }
  }

  async function findOwned(id: string, coupleId: string): Promise<Row | null> {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase
      .from(table)
      .select('id,name,system_key,sort_order,is_hidden')
      .eq('id', id)
      .eq('couple_id', coupleId)
      .maybeSingle()
    if (error) throw error
    return (data as Row | null) ?? null
  }

  async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    try {
      const bodyResult = await readJsonBody(req)
      if (!bodyResult.ok) return bodyResult.response
      const parsed = patchSchema.safeParse(bodyResult.body)
      if (!parsed.success) return zodErrorResponse(parsed.error)

      const scope = await requireCoupleScope()
      if (!scope.ok) return scope.response

      const target = await findOwned(id, scope.coupleId)
      if (!target) return ERR.notFound()

      const isSystem = target.system_key !== null
      // 미분류는 항목이 갈 곳이라 이름·숨김을 막는다(삭제는 DELETE 에서 막는다).
      if (isSystem && parsed.data.name !== undefined) {
        return NextResponse.json({ error: '미분류는 이름을 바꿀 수 없어요.' }, { status: 400 })
      }
      if (isSystem && parsed.data.is_hidden === true) {
        return NextResponse.json({ error: '미분류는 숨길 수 없어요.' }, { status: 400 })
      }

      if (parsed.data.name !== undefined && parsed.data.name !== target.name) {
        const rows = await loadAll(table, scope.coupleId)
        if (rows.some((r) => r.id !== id && r.name === parsed.data.name)) return ERR.duplicate()
      }

      const supabase = getSupabaseClient()
      const { data, error } = await supabase
        .from(table)
        .update(parsed.data)
        .eq('id', id)
        .eq('couple_id', scope.coupleId)
        .select(SELECT_COLUMNS)
        .single()
      if (error) {
        if (isUniqueViolation(error)) return ERR.duplicate()
        return ERR.notFound()
      }
      return NextResponse.json({ data })
    } catch (err) {
      reportError(`[PATCH ${tag}/[id]]`, err)
      return ERR.server()
    }
  }

  /**
   * DELETE — 연결된 항목을 이 커플의 미분류로 옮긴 뒤 카테고리를 지운다.
   * 항목을 먼저 옮기므로 중간에 실패해도 항목이 유실되지 않는다(카테고리만 남는다).
   */
  async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    try {
      const scope = await requireCoupleScope()
      if (!scope.ok) return scope.response

      const target = await findOwned(id, scope.coupleId)
      if (!target) return ERR.notFound()
      if (target.system_key !== null) {
        return NextResponse.json({ error: '미분류는 삭제할 수 없어요.' }, { status: 400 })
      }

      const rows = await loadAll(table, scope.coupleId)
      const uncategorized = rows.find((r) => r.system_key === UNCATEGORIZED_KEY)
      if (!uncategorized) {
        return NextResponse.json(
          { error: '미분류 카테고리를 찾을 수 없어 삭제할 수 없어요.' },
          { status: 409 }
        )
      }

      const supabase = getSupabaseClient()
      const { data: moved, error: moveError } = await supabase
        .from(itemTable)
        .update({ category_id: uncategorized.id })
        .eq('couple_id', scope.coupleId)
        .eq('category_id', id)
        .select('id')
      if (moveError) throw moveError

      const { error: deleteError } = await supabase
        .from(table)
        .delete()
        .eq('id', id)
        .eq('couple_id', scope.coupleId)
      if (deleteError) throw deleteError

      return NextResponse.json({ data: { id, moved: moved?.length ?? 0 } })
    } catch (err) {
      reportError(`[DELETE ${tag}/[id]]`, err)
      return ERR.server()
    }
  }

  /** PUT order — 미분류를 뺀 이 커플의 카테고리 id 를 원하는 순서로 보낸다. 집합이 정확히 같아야 한다. */
  async function PUT_ORDER(req: NextRequest) {
    try {
      const bodyResult = await readJsonBody(req)
      if (!bodyResult.ok) return bodyResult.response
      const parsed = orderSchema.safeParse(bodyResult.body)
      if (!parsed.success) return zodErrorResponse(parsed.error)

      const scope = await requireCoupleScope()
      if (!scope.ok) return scope.response

      const rows = await loadAll(table, scope.coupleId)
      const movable = rows.filter((r) => r.system_key === null)
      const ids = parsed.data.ids
      const sameSet =
        ids.length === movable.length &&
        new Set(ids).size === ids.length &&
        ids.every((i) => movable.some((r) => r.id === i))
      // 다른 커플의 id·없는 id·누락·중복은 모두 같은 400 이다.
      if (!sameSet) {
        return NextResponse.json({ error: '순서를 바꿀 수 없는 목록이에요.' }, { status: 400 })
      }

      const supabase = getSupabaseClient()
      const system = rows.find((r) => r.system_key === UNCATEGORIZED_KEY)
      const updates = ids.map((rowId, index) => ({ rowId, sort: index + 1 }))
      if (system) updates.push({ rowId: system.id, sort: ids.length + 1 })
      for (const { rowId, sort } of updates) {
        const { error } = await supabase
          .from(table)
          .update({ sort_order: sort })
          .eq('id', rowId)
          .eq('couple_id', scope.coupleId)
        if (error) throw error
      }
      return NextResponse.json({ data: { ids } })
    } catch (err) {
      reportError(`[PUT ${tag}/order]`, err)
      return ERR.server()
    }
  }

  return { GET, POST, PATCH, DELETE, PUT_ORDER }
}
