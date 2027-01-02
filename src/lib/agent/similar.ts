/**
 * 에이전트 등록 전 "비슷한 항목" 판정. 결과는 사용자에게 한 번 더 물어볼 근거일 뿐이라
 * 놓치는 쪽보다 한 번 더 묻는 쪽이 낫지만, 동네만 같은 다른 가게까지 잡으면 매번 묻게 된다.
 *
 * 제목에서 행동어·종류어를 뺀 "이름"을 비교하고, 부분 일치는 위치어까지 뺀 이름에서도 성립할
 * 때만 인정한다 — 그래야 "성수동"처럼 겹치는 글자가 점수를 만들지 못한다.
 */
export interface SimilarInput {
  title: string
  location?: string | null
  area?: string | null
}

const ACTION_WORDS = [
  '관람', '방문', '보러', '가기', '보기', '하기', '구경', '체험', '데이트', '복사본',
]
const KIND_WORDS = [
  '뮤지컬', '연극', '공연', '전시회', '전시', '콘서트', '영화', '팝업스토어', '팝업',
  '카페', '맛집', '식당', '레스토랑', '술집', '브런치',
]
const wholly = (words: string[]) => new RegExp(`^(?:${words.join('|')})+$`)
const ACTION_ONLY = wholly(ACTION_WORDS)
const GENERIC_ONLY = wholly([...ACTION_WORDS, ...KIND_WORDS])
/** "강남점"·"성수동"·"서울역" 꼴. 앞이 두 글자 이상일 때만 — "상점"·"감동" 같은 낱말은 두지 않는다. */
const PLACE_SUFFIX = /^(.{2,})(?:본점|지점|점|동|역|구)$/
/** 글자·숫자가 아닌 것(공백·문장부호·이모지). tsconfig target 이 낮아 u 플래그는 리터럴로 쓸 수 없다. */
const SEPARATOR = new RegExp('[^\\p{L}\\p{N}]+', 'u')

function tokenize(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .split(SEPARATOR)
    .filter(Boolean)
}

const stem = (token: string) => PLACE_SUFFIX.exec(token)?.[1] ?? token

function bigrams(text: string): Map<string, number> {
  const out = new Map<string, number>()
  for (let i = 0; i + 1 < text.length; i += 1) {
    const gram = text.slice(i, i + 2)
    out.set(gram, (out.get(gram) ?? 0) + 1)
  }
  return out
}

/** 편집 거리 1 이하(한 글자 교체·삽입·삭제)인지. */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  let i = 0
  let j = 0
  let edits = 0
  while (i < short.length && j < long.length) {
    if (short[i] === long[j]) {
      i += 1
      j += 1
    } else {
      edits += 1
      if (edits > 1) return false
      if (short.length === long.length) i += 1
      j += 1
    }
  }
  return edits + (long.length - j) <= 1
}

/**
 * 한쪽이 다른 쪽을 품거나(절반 이상), 두 글자 조각이 75% 이상 겹친다.
 * 긴 이름은 한 글자 표기 차이(져/저 등)를 품은 경우도 인정한다.
 */
function closeEnough(a: string, b: string): boolean {
  if (!a || !b) return false
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length >= 3 && short.length / long.length >= 0.5 && long.includes(short)) return true
  if (short.length >= 6 && short.length / long.length >= 0.5) {
    for (let start = 0; start + short.length - 1 <= long.length; start += 1) {
      for (const len of [short.length - 1, short.length, short.length + 1]) {
        if (start + len <= long.length && withinOneEdit(short, long.slice(start, start + len))) {
          return true
        }
      }
    }
  }

  const ga = bigrams(a)
  const gb = bigrams(b)
  const total = a.length - 1 + (b.length - 1)
  if (total <= 0) return false
  let shared = 0
  ga.forEach((n, gram) => {
    shared += Math.min(n, gb.get(gram) ?? 0)
  })
  return (2 * shared) / total >= 0.75
}

const digitsOf = (text: string) => (text.match(/\d+/g) ?? []).join(',')

export function isSimilarItem(a: SimilarInput, b: SimilarInput): boolean {
  // location 에는 주소 대신 상호명이 들어갈 수 있다("우래옥", "어니언 성수").
  // 제목과 location 이 서로를 품으면 겹치는 토큰은 위치어가 아니라 이름이므로 빼지 않는다.
  const nameStems = new Set<string>()
  for (const x of [a, b]) {
    const titleTokens = tokenize(x.title)
    const locationTokens = tokenize(x.location ?? '')
    const title = titleTokens.join('')
    const location = locationTokens.join('')
    if (title && location && (location.includes(title) || title.includes(location))) {
      titleTokens.filter((t) => locationTokens.includes(t)).forEach((t) => nameStems.add(stem(t)))
    }
  }
  const placeStems = new Set(
    [a, b]
      .flatMap((x) => tokenize(`${x.location ?? ''} ${x.area ?? ''}`))
      .map(stem)
      .filter((s) => !nameStems.has(s))
  )
  const isPlaceWord = (t: string) => PLACE_SUFFIX.test(t) || placeStems.has(stem(t))

  const parse = (x: SimilarInput) => {
    const tokens = tokenize(x.title)
    const name = tokens.filter((t) => !GENERIC_ONLY.test(t))
    return {
      all: tokens.join(''),
      withoutAction: tokens.filter((t) => !ACTION_ONLY.test(t)).join(''),
      name: name.join(''),
      core: name.filter((t) => !isPlaceWord(t)).join(''),
      places: new Set(name.filter(isPlaceWord).map(stem)),
    }
  }
  const pa = parse(a)
  const pb = parse(b)

  if (pa.all === pb.all) return true
  // 고유한 이름이 남지 않는 제목("영화 보기", "성수동 카페")은 행동어만 빼고 똑같을 때만 같다고 본다.
  if (!pa.core || !pb.core) {
    return pa.withoutAction !== '' && pa.withoutAction === pb.withoutAction
  }
  if (pa.name === pb.name) return true

  // 이름은 같고 한쪽에만 위치가 붙은 경우("온량" / "온량 성수점"). 지점이 서로 다르면 다른 곳이다.
  if (pa.core === pb.core) {
    const [few, many] = pa.places.size <= pb.places.size ? [pa.places, pb.places] : [pb.places, pa.places]
    return Array.from(few).every((p) => many.has(p))
  }

  // 회차·연도처럼 숫자만 다른 제목("어벤져스 3" / "어벤져스 4")은 다른 항목이다.
  const da = digitsOf(pa.name)
  const db = digitsOf(pb.name)
  if (da && db && da !== db) return false

  return closeEnough(pa.name, pb.name) && closeEnough(pa.core, pb.core)
}
