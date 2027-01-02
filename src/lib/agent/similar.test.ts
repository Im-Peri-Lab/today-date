import { describe, expect, it } from 'vitest'
import { isSimilarItem, type SimilarInput } from './similar'

const both = (a: SimilarInput, b: SimilarInput) => {
  const forward = isSimilarItem(a, b)
  expect(isSimilarItem(b, a), '순서를 바꿔도 결과가 같아야 한다').toBe(forward)
  return forward
}
const titles = (a: string, b: string) => both({ title: a }, { title: b })

describe('isSimilarItem', () => {
  it.each([
    ['미세스 다웃파이어 뮤지컬 관람', '뮤지컬 미세스다웃파이어 관람'],
    ['뮤지컬 <미세스 다웃파이어>', '미세스 다웃파이어 보러 가기'],
    ['다웃파이어', '뮤지컬 미세스 다웃파이어'],
    ['국립현대미술관 론 뮤익 전시', '론 뮤익 전시회 국립현대미술관 관람'],
    ['온량', '온량 성수점'],
    ['LCDC SEOUL', 'lcdc seoul 구경'],
    ['영화 보기', '영화 관람'],
    ['한강 자전거 복사본', '한강 자전거'],
  ])('비슷하다: %s / %s', (a, b) => expect(titles(a, b)).toBe(true))

  it.each([
    ['성수동 온량', '성수동 난포'],
    ['성수동 카페', '성수동 맛집'],
    ['뮤지컬 위키드 관람', '뮤지컬 시카고 관람'],
    ['노티드 강남점', '노티드 성수점'],
    ['어벤져스 3', '어벤져스 4'],
    ['한강 자전거', '한강 피크닉'],
  ])('다르다: %s / %s', (a, b) => expect(titles(a, b)).toBe(false))

  it('location 에 상호명이 들어 있어도 이름 비교에서 빠지지 않는다', () => {
    expect(
      both(
        { title: '우래옥', location: '우래옥' },
        { title: '우래옥 본점', location: '서울 중구 창경궁로 62-29' }
      )
    ).toBe(true)
    expect(
      both(
        { title: '어니언 성수', location: '어니언 성수' },
        { title: '어니언', location: '서울 성동구 아차산로9길 8' }
      )
    ).toBe(true)
    expect(
      both(
        { title: '어니언 성수', location: '어니언 성수' },
        { title: '카페 어니언 안국', location: '서울 종로구 계동길 5' }
      )
    ).toBe(false)
    expect(
      both({ title: '야키토리묵 신사점', location: '야키토리묵 신사점' }, { title: '야키토리 키유' })
    ).toBe(false)
  })

  it('긴 이름에서 한 글자만 다른 표기 차이도 잡는다', () => {
    expect(titles('어벤져스: 둠스데이 돌비시네마', '어벤저스 둠스데이')).toBe(true)
  })

  it('위치만 같고 이름이 다른 가게는 제목에 위치가 길게 겹쳐도 잡지 않는다', () => {
    const location = '서울 성동구 서울숲길 17'
    expect(
      both({ title: '서울숲길 온량', location, area: '성수' }, { title: '서울숲길 난포', location, area: '성수' })
    ).toBe(false)
    expect(both({ title: '온량', location }, { title: '난포', location })).toBe(false)
  })
})
