import { z } from 'zod'
import {
  apiTitleSchema,
  apiCategoryIdSchema,
  apiLocationSchema,
  apiMemoSchema,
  apiReferenceUrlSchema,
  apiPlannedAtSchema,
  apiPlannedTimeSchema,
} from '@/lib/schemas/apiFields'

/**
 * 등록 본문 스키마의 단일 출처 — 앱 등록(`/api/activities`·`/api/places`)과
 * 에이전트 등록(`/api/agent/*`)이 같은 필수값·검증을 쓴다.
 */
export const activityCreateSchema = z.object({
  title: apiTitleSchema,
  category_id: apiCategoryIdSchema,
  location_type: z.enum(['indoor', 'outdoor'], {
    error: '실내/실외를 선택해 주세요.',
  }),
  duration_bucket: z.enum(['half', 'full', 'overnight'], {
    error: '소요시간을 선택해 주세요.',
  }),
  time_of_day: z.enum(['day', 'night', 'any']).optional().default('any'),
  location: apiLocationSchema,
  memo: apiMemoSchema,
  reference_url: apiReferenceUrlSchema,
  planned_at: apiPlannedAtSchema,
  planned_time: apiPlannedTimeSchema,
})

export const placeCreateSchema = z.object({
  title: apiTitleSchema,
  category_id: apiCategoryIdSchema,
  area: z.string().min(1, '지역을 입력해 주세요.'),
  location: apiLocationSchema,
  meal_times: z
    .array(z.enum(['lunch', 'dinner']))
    .min(1, '식사 시간을 하나 이상 선택해 주세요.')
    .max(2),
  memo: apiMemoSchema,
  reference_url: apiReferenceUrlSchema,
  planned_at: apiPlannedAtSchema,
  planned_time: apiPlannedTimeSchema,
})
