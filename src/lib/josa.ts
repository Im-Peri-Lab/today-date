/**
 * 방향 조사 '로/으로' 선택 — 받침 없음 또는 ㄹ 받침이면 '로', 그 외 받침이면 '으로'.
 * 한글 음절이 아니면(영문·숫자 등) 판단할 수 없어 '로'를 쓴다.
 * 조사만 돌려주므로 `'${name}'${roParticle(name)}` 처럼 따옴표 뒤에 붙일 수 있다.
 */
export function roParticle(word: string): '로' | '으로' {
  const code = word.trim().slice(-1).charCodeAt(0) - 0xac00
  if (Number.isNaN(code) || code < 0 || code > 11171) return '로'
  const jong = code % 28
  return jong === 0 || jong === 8 ? '로' : '으로'
}
