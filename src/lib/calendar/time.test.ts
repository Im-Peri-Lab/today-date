import { describe, it, expect } from 'vitest'
import {
  PLANNED_EVENT_DURATION_MINUTES,
  seoulLocalStamp,
  seoulToUtcStamp,
  timedEventLocalStamps,
  timedEventStamps,
} from './time'

describe('timedEventStamps (Asia/Seoul → UTC, +60분)', () => {
  it('종료 길이는 60분 상수 하나', () => {
    expect(PLANNED_EVENT_DURATION_MINUTES).toBe(60)
  })

  it('12/19 19:00 → 10:00Z ~ 11:00Z', () => {
    expect(timedEventStamps('2026-12-19', '19:00')).toEqual({
      start: '20261219T100000Z',
      end: '20261219T110000Z',
    })
  })

  it('12/19 08:00 → 시작이 UTC 전날로 넘어간다', () => {
    expect(timedEventStamps('2026-12-19', '08:00').start).toBe('20261218T230000Z')
  })

  it('12/19 23:00 → 종료가 15:00Z', () => {
    expect(timedEventStamps('2026-12-19', '23:00')).toEqual({
      start: '20261219T140000Z',
      end: '20261219T150000Z',
    })
  })

  it('12/31 23:30 → 종료는 KST 2027-01-01 00:30(해를 넘김), UTC 로는 12/31 15:30Z', () => {
    expect(timedEventStamps('2026-12-31', '23:30')).toEqual({
      start: '20261231T143000Z',
      end: '20261231T153000Z',
    })
  })

  it('UTC 기준으로 해를 넘기는 앞방향 이동도 처리한다(분 가산이 커지는 경우)', () => {
    // KST 2027-01-01 09:30 = UTC 2027-01-01 00:30
    expect(seoulToUtcStamp('2026-12-31', '23:30', 600)).toBe('20270101T003000Z')
  })

  it('1/1 00:30 → UTC 전년도 12/31', () => {
    expect(seoulToUtcStamp('2027-01-01', '00:30')).toBe('20261231T153000Z')
  })

  it('2028-02-29 07:00 → 윤년 2/28 22:00Z', () => {
    expect(seoulToUtcStamp('2028-02-29', '07:00')).toBe('20280228T220000Z')
  })

  it('3/1 07:00 → 윤년이 아니면 2/28, 윤년이면 2/29', () => {
    expect(seoulToUtcStamp('2027-03-01', '07:00')).toBe('20270228T220000Z')
    expect(seoulToUtcStamp('2028-03-01', '07:00')).toBe('20280229T220000Z')
  })
})

describe('Asia/Seoul 로컬 스탬프 (.ics TZID 용)', () => {
  it('시각을 그대로 두고 Z 를 붙이지 않는다', () => {
    expect(seoulLocalStamp('2026-12-19', '19:00')).toBe('20261219T190000')
  })

  it('길이는 상수(60분)이고 자정을 넘으면 다음 날로 간다', () => {
    expect(timedEventLocalStamps('2026-12-19', '19:00')).toEqual({
      start: '20261219T190000',
      end: '20261219T200000',
    })
    expect(timedEventLocalStamps('2026-12-31', '23:30').end).toBe('20270101T003000')
    expect(PLANNED_EVENT_DURATION_MINUTES).toBe(60)
  })
})
