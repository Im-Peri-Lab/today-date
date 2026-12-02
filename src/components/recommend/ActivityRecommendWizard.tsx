'use client'

import { useState } from 'react'
import Link from 'next/link'
import { TopBar } from '@/components/TopBar'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Sparkles,
  RotateCcw,
  Plus,
  Hourglass,
  Sun,
  Moon,
  Clock,
  Check,
  Loader2,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MiniHeart } from '@/components/BrandMark'
import { ActivityCard } from '@/components/track/ActivityCard'
import { CategoryIcon } from '@/components/track/categoryIcon'
import { useActivityCategories } from '@/hooks/useCategories'
import {
  useRecommendActivity,
  type ActivityRecommendResponse,
} from '@/hooks/useRecommend'
import { useWizardUrlSync } from '@/hooks/useWizardUrlSync'
import { useDelayedAdvance } from '@/hooks/useDelayedAdvance'
import { readActivityResult, stashActivityResult } from '@/lib/recommend/resultCache'
import { pushWizardUrl, replaceWizardUrl, currentWizardUrl } from '@/lib/recommend/wizardUrl'
import { buildDetailHref } from '@/lib/listReturn'
import {
  type ActivityWizardUrlState,
  readActivityWizardUrlState,
  buildActivityWizardQuery,
  activityConditionsKey,
} from '@/lib/recommend/activityWizardUrl'
import {
  TIME_OPTIONS,
  TIME_OF_DAY_ICONS,
  TIME_OF_DAY_LABELS,
  LOCATION_TYPE_OPTIONS,
  LOCATION_TYPE_ICONS,
} from '@/lib/labels'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'
import type { DurationBucket, TimeOfDay, LocationType } from '@/types'

const DURATIONS: { value: DurationBucket; icon: LucideIcon; label: string; sub: string }[] = [
  { value: 'half', icon: Hourglass, label: '반나절', sub: '2~4시간 가볍게' },
  { value: 'full', icon: Sun, label: '하루', sub: '하루를 꽉 채워서' },
  { value: 'overnight', icon: Moon, label: '1박 이상', sub: '멀리 떠나기' },
]

// push/replace의 의미 차이와 히스토리 전략은 wizardUrl.ts에 공통화 — 여기선 활동 전용
// 쿼리 문자열만 결합한다.
function pushActivityWizardState(s: ActivityWizardUrlState) {
  pushWizardUrl(buildActivityWizardQuery(s))
}
function replaceActivityWizardState(s: ActivityWizardUrlState) {
  replaceWizardUrl(buildActivityWizardQuery(s))
}

function StepDots({ step, steps }: { step: number; steps: number[] }) {
  return (
    <div className="mb-6 flex justify-center gap-1.5">
      {steps.map((n) => (
        <span
          key={n}
          className={cn(
            'h-1.5 rounded-full transition-all',
            n === step
              ? 'w-6 bg-[var(--s-active-fill,#7c3aed)]'
              : 'w-1.5 bg-[var(--s-faint,#9ca3af)]'
          )}
        />
      ))}
    </div>
  )
}

export function ActivityRecommendWizard() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [showResult, setShowResult] = useState(false)
  const [duration, setDuration] = useState<DurationBucket | null>(null)
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay | null>(null)
  const [locationType, setLocationType] = useState<LocationType | null>(null)
  const [categoryIds, setCategoryIds] = useState<string[]>([])
  const [includeShorter, setIncludeShorter] = useState(false)
  const [result, setResult] = useState<ActivityRecommendResponse | null>(null)

  const cats = useActivityCategories()
  const recommend = useRecommendActivity()
  // 선택 카드 자동 전환(1~3단계): 선택 틴트를 잠깐 보여 준 뒤 전환 + 연타 방지(SKILL §5)
  const advance = useDelayedAdvance()

  // 조건만으로 결과를 다시 조회 — 마운트 시 URL이 이미 step=result인데 sessionStorage
  // 캐시가 없을 때(사생활 보호 모드 등 저장이 막혔거나 최초 진입 등)의 폴백 전용.
  // 이 시점엔 result가 항상 비어 있으므로(새로 마운트된 인스턴스) run()과 달리 재조회 여부를
  // 따질 필요 없이 바로 호출하며, 히스토리도 건드리지 않는다(이미 그 URL에 있으므로).
  function fetchResultForUrlState(next: ActivityWizardUrlState) {
    if (!next.duration) return
    recommend.mutate(
      {
        duration_bucket: next.duration,
        time_of_day: next.timeOfDay ?? undefined,
        location_type: next.locationType ?? undefined,
        category_ids: next.categoryIds.length > 0 ? next.categoryIds : undefined,
      },
      {
        onSuccess: (data) => {
          setResult(data)
          setShowResult(true)
          stashActivityResult(activityConditionsKey(next), false, data)
        },
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : '추천 중 오류가 발생했습니다.'),
      }
    )
  }

  // URL → state 동기화(마운트 1회 + popstate마다). `window.location`은 next/link의 클라이언트
  // 사이드 전환(예: 상세 화면 "추천 결과로" 복귀) 중에는 렌더 시점에 아직 갱신되지 않은 경우가
  // 있어 useState 지연 초기화 대신 커밋 이후 실행되는 이펙트에서 읽어야 안전하다.
  useWizardUrlSync(readActivityWizardUrlState, (next, source) => {
    advance.cancel() // 대기 중 자동 전환이 있으면 히스토리 이동이 우선
    setDuration(next.duration)
    setTimeOfDay(next.timeOfDay)
    setLocationType(next.locationType)
    setCategoryIds(next.categoryIds)

    if (next.step !== 'result') {
      setShowResult(false)
      setStep(next.step)
      return
    }

    if (source === 'mount') {
      // URL이 이미 step=result로 새로 마운트되는 경우(결과 카드 → 상세 → 복귀 등, 실제 페이지
      // 이동). result 데이터 자체는 URL에 담기지 않으므로 먼저 sessionStorage 캐시에서 복원을
      // 시도한다 — 재조회하면 pickTopWithShuffle이 매번 다른 카드를 뽑을 수 있어 "정확히 그
      // 결과 화면으로 복귀"가 깨지기 때문. 캐시가 없을 때만(조건이 바뀌었거나 저장이 막힌 경우)
      // 실제 재조회로 폴백한다.
      setStep(4)
      const cached = readActivityResult(activityConditionsKey(next))
      if (cached) {
        setIncludeShorter(cached.includeShorter)
        setResult(cached.data)
        setShowResult(true)
      } else {
        fetchResultForUrlState(next)
      }
    } else if (result) {
      // 이미 마운트된 채로 popstate만 발생 — 결과가 메모리에 남아있으면 그대로 재사용.
      setShowResult(true)
    } else {
      // result 데이터가 메모리에 없는 채로 step=result를 만나면(새로고침 등) 결과 화면 대신
      // 마지막 입력 단계로 대체한다.
      setShowResult(false)
      setStep(4)
    }
  })

  // overnight(1박 이상)은 시간대 단계를 건너뛴다 → 표시 단계도 3개([1,3,4])
  const steps = duration === 'overnight' ? [1, 3, 4] : [1, 2, 3, 4]

  function run(overrideCategories?: string[], overrideShorter?: boolean) {
    if (!duration) return
    const ids = overrideCategories ?? categoryIds
    const shorter = overrideShorter ?? includeShorter
    // run()은 step4→결과 진입과 결과 화면 내 재조회(다른 추천 보기/더 짧은 일정) 모두에서
    // 호출된다 — 히스토리 엔트리는 "결과 화면 진입" 그 자체에서만 한 번 쌓아야 하므로,
    // 호출 시점에 아직 결과 화면이 아니었을 때만(=최초 진입) push 한다. (URL이 이미
    // step=result인 채로 마운트될 때의 재조회는 별도의 fetchResultForUrlState가 담당하며
    // run()을 거치지 않으므로 여기서 고려하지 않아도 된다.)
    const enteringResult = !showResult
    recommend.mutate(
      {
        duration_bucket: duration,
        time_of_day: timeOfDay ?? undefined,
        location_type: locationType ?? undefined,
        category_ids: ids.length > 0 ? ids : undefined,
        include_shorter: shorter || undefined,
      },
      {
        onSuccess: (data) => {
          setResult(data)
          setShowResult(true)
          // 토글 상태는 요청 성공 후에 확정 — 로딩 중엔 직전 상태(라벨/색) 유지, 실패 시 불변
          setIncludeShorter(shorter)
          // 트랙당 슬롯 하나뿐이라 매 성공 응답이 그대로 최신값으로 덮어쓴다 — "다른 추천
          // 보기"/"더 짧은 일정"으로 화면이 갱신될 때도 다음 뒤로가기 복귀가 그 최신
          // 화면을 그대로 복원하게 한다.
          stashActivityResult(
            activityConditionsKey({ duration, timeOfDay, locationType, categoryIds: ids }),
            shorter,
            data
          )
          if (enteringResult) {
            pushActivityWizardState({
              step: 'result',
              duration,
              timeOfDay,
              locationType,
              categoryIds: ids,
            })
          }
        },
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : '추천 중 오류가 발생했습니다.'),
      }
    )
  }

  // 결과 화면 토글: 낙관적 선반영 없이 새 값으로 재호출 → onSuccess에서 상태 확정
  function toggleShorter() {
    run(undefined, !includeShorter)
  }

  function reset() {
    advance.cancel()
    setStep(1)
    setShowResult(false)
    setResult(null)
    setDuration(null)
    setTimeOfDay(null)
    setLocationType(null)
    setCategoryIds([])
    setIncludeShorter(false)
    pushActivityWizardState({
      step: 1,
      duration: null,
      timeOfDay: null,
      locationType: null,
      categoryIds: [],
    })
  }

  function toggleCat(id: string) {
    setCategoryIds((prev) => {
      const next = prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
      // 화면 전환 없이 같은 단계(step4)에 머무는 값 변경 — 새 엔트리를 쌓지 않고
      // 현재 엔트리만 갱신해 뒤로가기/앞으로가기로 돌아왔을 때도 반영되게 한다.
      replaceActivityWizardState({ step, duration, timeOfDay, locationType, categoryIds: next })
      return next
    })
  }

  // ── 결과 화면 ──
  if (showResult && result) {
    // 결과 카드 → 상세 진입 후 "추천 결과로" 복귀 시 정확히 이 결과 화면(선택 조건 포함)으로
    // 돌아오게 하는 returnTo.
    const resultReturnTo = currentWizardUrl()
    const hasResults = result.recommendations.length > 0
    // 결과가 있을 때만 상태 토글을 박스 밖에 노출. 반나절은 더 짧은 게 없어 제외.
    const showResultToggle = hasResults && duration !== 'half'
    // 빈 상태에서 조건 넓히기 여지가 남아 있을 때만 "더 짧은 일정 보기" 제공.
    const canShorten = duration !== 'half' && !includeShorter
    // 후보 풀(필터 통과 수)이 반환 개수(3)보다 많을 때만 셔플이 새 조합을 낸다 → 그때만 "다른 추천 보기" 노출.
    const canReshuffle = result.poolSize > 3
    return (
      <div className="mx-auto w-full max-w-4xl px-5 py-10 lg:px-8 lg:py-14">
        <TopBar className="mb-3">
          <button
            onClick={reset}
            className={cn('inline-flex items-center gap-1.5 text-sm', styles.backLink)}
          >
            <ArrowLeft className="h-4 w-4" />
            처음부터
          </button>
        </TopBar>

        <div className="mb-6 text-center">
          <span className={cn(styles.gradIcon, 'h-8 w-8')}>
            <Sparkles className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h1 className={cn('mt-3 text-xl font-semibold', styles.ink)}>
            {result.reason.replace(/\s*💜\s*$/, '')}
          </h1>
        </div>

        <div className="relative">
          <div
            className={cn(
              recommend.isPending && 'pointer-events-none opacity-40 transition-opacity'
            )}
          >
            {result.recommendations.length === 0 ? (
              <div
                className={cn(
                  'mx-auto flex w-full flex-col items-center rounded-xl border px-6 py-12 text-center sm:max-w-md',
                  styles.recEmptyBox
                )}
              >
                <MiniHeart className="h-10 w-10 lg:h-10 lg:w-10" />
                <p className={cn('mt-3 font-medium', styles.ink)}>
                  {canShorten ? '조건을 넓히거나 새 액티비티를 더해보세요' : '새 액티비티를 더해보세요'}
                </p>

                <div className="mx-auto mt-6 flex w-full flex-col gap-2 sm:max-w-xs">
                  {canShorten ? (
                    <>
                      <Button
                        className={cn(
                          'h-10 w-full gap-1.5 text-white hover:brightness-105',
                          styles.detailPrimaryBtn
                        )}
                        onClick={toggleShorter}
                        disabled={recommend.isPending}
                      >
                        <Hourglass className="h-4 w-4" />
                        더 짧은 일정도 볼까요?
                      </Button>
                      <Link href={buildDetailHref('/activities/new', { returnTo: resultReturnTo })} className="block w-full">
                        <Button variant="outline" className="h-10 w-full gap-1.5">
                          <Plus className="h-4 w-4" />
                          액티비티 추가하기
                        </Button>
                      </Link>
                    </>
                  ) : (
                    <Link href={buildDetailHref('/activities/new', { returnTo: resultReturnTo })} className="block w-full">
                      <Button
                        className={cn(
                          'h-10 w-full gap-1.5 text-white hover:brightness-105',
                          styles.gradIcon
                        )}
                      >
                        <Plus className="h-4 w-4" />
                        액티비티 추가하기
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
                {result.recommendations.map((a) => (
                  // 1~2개여도 가운데로 모이게 flex+justify-center. 폭은 3열 그리드와 동일(≈267px),
                  // 단독일 때 화면을 꽉 채우지 않도록 sm 이상 max-width 캡. 모바일은 w-full 그대로.
                  <div
                    key={a.id}
                    className="w-full sm:w-[calc(50%-0.5rem)] sm:max-w-[280px] lg:w-[calc(33.333%-0.667rem)]"
                  >
                    <ActivityCard activity={a} hideMenu returnTo={resultReturnTo} />
                  </div>
                ))}
              </div>
            )}
          </div>
          {recommend.isPending && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <Loader2 className={cn('h-6 w-6 animate-spin', styles.accent)} />
              <p className={cn('text-sm', styles.sub)}>추천을 불러오는 중이에요</p>
            </div>
          )}
        </div>

        {/* 하단 액션: 풀폭 세로 스택(동일 높이 40px). 순서 고정 — 더 짧은 일정 → 다른 추천 보기 → 처음부터 */}
        <div className="mx-auto mt-6 flex w-full flex-col gap-2 sm:max-w-xs">
          {showResultToggle && (
            <Button
              variant="outline"
              className={cn(
                'h-10 w-full gap-1.5',
                // 색은 오직 include_shorter 상태로만 결정 — OFF=outline / ON=연한 accent 틴트
                // (단색 채움 CTA보다 한 단계 약하게: soft 배경 + accent 보더/글자)
                includeShorter &&
                  'border-[var(--s-active-line,#7c3aed)] bg-[var(--s-accent-soft-bg,#f6f1ff)] text-[color:var(--s-accent,#7c3aed)] hover:bg-[var(--s-accent-soft-bg,#f6f1ff)] hover:text-[color:var(--s-accent,#7c3aed)]'
              )}
              onClick={toggleShorter}
              aria-pressed={includeShorter}
              disabled={recommend.isPending}
            >
              {includeShorter ? (
                <>
                  <Check className="h-4 w-4" />
                  더 짧은 일정 포함됨
                </>
              ) : (
                <>
                  <Hourglass className="h-4 w-4" />
                  더 짧은 일정도 볼까요?
                </>
              )}
            </Button>
          )}
          {canReshuffle && (
            <Button
              className={cn(
                'h-10 w-full gap-1.5 text-white hover:brightness-105',
                styles.detailPrimaryBtn
              )}
              onClick={() => run()}
              disabled={recommend.isPending}
            >
              <RotateCcw className="h-4 w-4" />
              다른 추천 보기
            </Button>
          )}
          <Button
            variant="ghost"
            className={cn(
              'h-10 w-full bg-transparent text-[color:var(--s-sub,#6b7280)]',
              // .dark 미적용 앱: shadcn ghost의 hover:bg-muted/hover:text-foreground가
              // 다크에서 라이트값(흰 채움)으로 고정되므로 --s-* 토큰으로 덮어 투명 유지.
              // hover 통일: 회색 채움 대신 accent 글씨(보더 없는 ghost의 accent hover 등가)
              'hover:bg-transparent hover:text-[color:var(--s-active-text,#7c3aed)]'
            )}
            onClick={reset}
            disabled={recommend.isPending}
          >
            처음부터
          </Button>
        </div>
      </div>
    )
  }

  // ── 마법사 화면 ──
  return (
    <div className="mx-auto w-full max-w-lg px-5 py-10 lg:py-14">
      {/* 1단계는 아직 아무 선택도 하지 않아 리셋할 대상이 없다 — 유일한 동작은 홈 이탈
          자체이므로 목적지 이동형("홈으로"+Link). 2단계부터는 이미 선택한 값이 있어
          되돌릴 대상이 생기므로 상태 리셋형("처음부터"+reset())으로 분기(§13). */}
      <TopBar className="mb-3">
        {step === 1 ? (
          <Link href="/" className={cn('inline-flex items-center gap-1.5 text-sm', styles.backLink)}>
            <ArrowLeft className="h-4 w-4" />
            홈으로
          </Link>
        ) : (
          <button
            type="button"
            onClick={reset}
            className={cn('inline-flex items-center gap-1.5 text-sm', styles.backLink)}
          >
            <ArrowLeft className="h-4 w-4" />
            처음부터
          </button>
        )}
      </TopBar>

      <div className={cn(styles.card, 'px-6 py-8 lg:px-8 lg:py-10')}>
        <div className="mb-6 text-center">
          <span className={cn(styles.gradIcon, 'h-8 w-8')}>
            <Sparkles className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h1 className={cn('mt-3 text-xl font-semibold', styles.ink)}>오늘 뭐할까?</h1>
        </div>

        <StepDots step={step} steps={steps} />

        {step === 1 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>
              얼마나 시간을 낼 수 있어요?
            </p>
            <div className="space-y-2">
              {DURATIONS.map((d) => {
                const active = duration === d.value
                return (
                  <button
                    key={d.value}
                    type="button"
                    onPointerDown={advance.onPointerDown}
                    onClick={(e) => {
                      const isOvernight = d.value === 'overnight'
                      const nextTimeOfDay = isOvernight ? null : timeOfDay
                      const nextStep = isOvernight ? 3 : 2
                      // 선택값은 즉시(틴트 노출), 단계 전환·히스토리는 잠시 뒤. 대기 중 연타는 무시.
                      const scheduled = advance.schedule(() => {
                        setStep(nextStep)
                        // 방금 고른 값을 "떠나는" step1 엔트리에도 반영 — 그래야 이후 이
                        // 단계로 되돌아왔을 때(뒤로가기 포함) 방금 고른 값이 그대로 활성 표시된다.
                        replaceActivityWizardState({
                          step: 1,
                          duration: d.value,
                          timeOfDay: nextTimeOfDay,
                          locationType,
                          categoryIds,
                        })
                        pushActivityWizardState({
                          step: nextStep,
                          duration: d.value,
                          timeOfDay: nextTimeOfDay,
                          locationType,
                          categoryIds,
                        })
                      }, e)
                      if (!scheduled) return
                      setDuration(d.value)
                      if (isOvernight) {
                        // 1박 이상은 낮/밤 구분이 무의미 → 시간대 단계 건너뛰고 바로 실내/실외로
                        setTimeOfDay(null)
                      }
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-all',
                      styles.optionCard,
                      active && styles.optionCardActive
                    )}
                  >
                    <d.icon
                      className={cn('h-6 w-6 shrink-0', !active && styles.accent)}
                      strokeWidth={2}
                    />
                    <div>
                      <div className={cn('font-medium', !active && styles.ink)}>{d.label}</div>
                      <div className={cn('text-xs', !active && styles.sub)}>{d.sub}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>언제 만날까요?</p>
            <div className="grid grid-cols-3 gap-2">
              {TIME_OPTIONS.map((t) => {
                const active = timeOfDay === t.value
                // 입력 단계 한정: any 는 공용 매핑상 아이콘이 없어(카드·상세 규칙 유지)
                // day/night 와 시각 무게를 맞추기 위해 중립 아이콘(Clock)으로 폴백.
                const Icon = TIME_OF_DAY_ICONS[t.value] ?? Clock
                return (
                  <button
                    key={t.value}
                    type="button"
                    onPointerDown={advance.onPointerDown}
                    onClick={(e) => {
                      const scheduled = advance.schedule(() => {
                        setStep(3)
                        // 방금 고른 값을 "떠나는" step2 엔트리에도 반영 — 뒤로가기로 이 단계에
                        // 돌아왔을 때 방금 고른 값이 미선택 상태로 보이지 않도록.
                        replaceActivityWizardState({
                          step: 2,
                          duration,
                          timeOfDay: t.value,
                          locationType,
                          categoryIds,
                        })
                        pushActivityWizardState({
                          step: 3,
                          duration,
                          timeOfDay: t.value,
                          locationType,
                          categoryIds,
                        })
                      }, e)
                      if (scheduled) setTimeOfDay(t.value)
                    }}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-xl border p-3 transition-all',
                      styles.optionCard,
                      active && styles.optionCardActive
                    )}
                  >
                    <Icon
                      className={cn('h-6 w-6 shrink-0', !active && styles.accent)}
                      strokeWidth={2}
                    />
                    <span className={cn('text-sm font-medium', !active && styles.ink)}>
                      {TIME_OF_DAY_LABELS[t.value]}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="pt-2">
              <Button
                variant="outline"
                className="h-10 w-full"
                onClick={() => {
                  advance.cancel()
                  setStep(1)
                  pushActivityWizardState({
                    step: 1,
                    duration,
                    timeOfDay,
                    locationType,
                    categoryIds,
                  })
                }}
              >
                이전
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>
              어디서 즐기고 싶어요? <span className={styles.faint}>(선택)</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {LOCATION_TYPE_OPTIONS.map((o) => {
                const active = locationType === o.value
                const Icon = LOCATION_TYPE_ICONS[o.value]
                return (
                  <button
                    key={o.value}
                    type="button"
                    onPointerDown={advance.onPointerDown}
                    onClick={(e) => {
                      const scheduled = advance.schedule(() => {
                        setStep(4)
                        // 방금 고른 값을 "떠나는" step3 엔트리에도 반영 — 뒤로가기로 이 단계에
                        // 돌아왔을 때 방금 고른 값이 미선택 상태로 보이지 않도록.
                        replaceActivityWizardState({
                          step: 3,
                          duration,
                          timeOfDay,
                          locationType: o.value,
                          categoryIds,
                        })
                        pushActivityWizardState({
                          step: 4,
                          duration,
                          timeOfDay,
                          locationType: o.value,
                          categoryIds,
                        })
                      }, e)
                      if (scheduled) setLocationType(o.value)
                    }}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-xl border p-3 transition-all',
                      styles.optionCard,
                      active && styles.optionCardActive
                    )}
                  >
                    <Icon
                      className={cn('h-6 w-6 shrink-0', !active && styles.accent)}
                      strokeWidth={2}
                    />
                    <span className={cn('text-sm font-medium', !active && styles.ink)}>
                      {o.label}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="space-y-2 pt-2">
              <Button
                className={cn(
                  'h-10 w-full text-white hover:brightness-105',
                  styles.detailPrimaryBtn
                )}
                onClick={() => {
                  advance.cancel()
                  setLocationType(null)
                  setStep(4)
                  replaceActivityWizardState({
                    step: 3,
                    duration,
                    timeOfDay,
                    locationType: null,
                    categoryIds,
                  })
                  pushActivityWizardState({
                    step: 4,
                    duration,
                    timeOfDay,
                    locationType: null,
                    categoryIds,
                  })
                }}
              >
                다음
              </Button>
              <Button
                variant="outline"
                className="h-10 w-full"
                onClick={() => {
                  advance.cancel()
                  const prevStep = duration === 'overnight' ? 1 : 2
                  setStep(prevStep)
                  pushActivityWizardState({
                    step: prevStep,
                    duration,
                    timeOfDay,
                    locationType,
                    categoryIds,
                  })
                }}
              >
                이전
              </Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>
              카테고리를 골라볼까요? <span className={styles.faint}>(선택)</span>
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {cats.data?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCat(c.id)}
                  className={cn(styles.chip, categoryIds.includes(c.id) && styles.chipActive)}
                >
                  <CategoryIcon name={c.name} iconKey={c.icon_key} className="h-3.5 w-3.5" />
                  {c.name}
                </button>
              ))}
            </div>
            <div className="space-y-2 pt-2">
              <Button
                className={cn(
                  'h-10 w-full gap-1.5 text-white hover:brightness-105',
                  styles.detailPrimaryBtn
                )}
                onClick={() => run()}
                disabled={recommend.isPending}
              >
                {recommend.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {recommend.isPending ? '추천 받는 중...' : '추천 받기'}
              </Button>
              <Button
                variant="outline"
                className="h-10 w-full"
                onClick={() => {
                  setStep(3)
                  pushActivityWizardState({
                    step: 3,
                    duration,
                    timeOfDay,
                    locationType,
                    categoryIds,
                  })
                }}
              >
                이전
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
