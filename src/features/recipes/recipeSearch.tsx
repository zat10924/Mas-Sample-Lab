import type { ReactNode } from 'react'

/** توحيد النص العربي والإنجليزي للمقارنة: بدون تشكيل، وتوحيد الألف والياء والتاء المربوطة */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function tokenize(q: string): string[] {
  const n = normalize(q)
  return n ? n.split(' ') : []
}

/** مسافة التحرير (Levenshtein): عدد الحروف الناقصة/الزائدة/المبدّلة */
function editDistance(a: string, b: string): number {
  if (a === b) return 0
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = tmp
    }
  }
  return prev[b.length]
}

/** هل الكلمة المكتوبة تطابق كلمة في النص؟ بالتطابق الجزئي أولًا، ثم بالتقريب لأخطاء الكتابة */
function matchToken(token: string, words: string[]): { exact: boolean; prefix: boolean } | null {
  let best: { exact: boolean; prefix: boolean } | null = null
  for (const w of words) {
    if (w.includes(token)) {
      const r = { exact: w === token, prefix: w.startsWith(token) }
      if (!best || (r.exact && !best.exact) || (r.prefix && !best.prefix)) best = r
      continue
    }
    if (token.length >= 4) {
      const allowed = token.length >= 7 ? 2 : 1
      const d = Math.min(editDistance(token, w), editDistance(token, w.slice(0, token.length)))
      if (d <= allowed && (!best)) best = { exact: false, prefix: false }
    }
  }
  return best
}

export interface RecipeLike {
  name: string
  code: string
  notes?: string | null
  type: string
  ingredients: { material: string }[]
}

/** درجة الملاءمة: null = لا تطابق. كل كلمة يجب أن تجد مكانًا في التركيبة */
export function scoreRecipe(r: RecipeLike, tokens: string[], collectionName?: string): number | null {
  if (tokens.length === 0) return 0
  const nameWords = normalize(r.name).split(' ')
  const codeN = normalize(r.code)
  const matWords = r.ingredients.flatMap((i) => normalize(i.material).split(' '))
  const otherWords = normalize([r.notes ?? '', collectionName ?? ''].join(' ')).split(' ').filter(Boolean)
  let total = 0
  for (const t of tokens) {
    if (codeN === t) { total += 10; continue }
    const inName = matchToken(t, nameWords)
    if (inName) { total += inName.exact ? 6 : inName.prefix ? 5 : 3; continue }
    if (codeN.includes(t)) { total += 4; continue }
    const inMat = matchToken(t, matWords)
    if (inMat) { total += 2; continue }
    const inOther = matchToken(t, otherWords)
    if (inOther) { total += 1; continue }
    return null
  }
  return total
}

/** يبرز الكلمات المطابقة في النص */
export function highlight(text: string, tokens: string[]): ReactNode {
  if (tokens.length === 0) return text
  const words = text.split(/(\s+)/)
  return words.map((w, i) => {
    const n = normalize(w)
    const hit = n && tokens.some((t) => n.includes(t) || (t.length >= 4 && editDistance(t, n.slice(0, t.length)) <= 1))
    return hit ? <mark key={i} className="rounded bg-gold/25 px-0.5 text-ink">{w}</mark> : <span key={i}>{w}</span>
  })
}
