/** توحيد النص العربي للبحث: يشيل التشكيل ويوحّد الألف والياء والتاء المربوطة والأرقام */
export function normalizeAr(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim()
}

/** كل كلمات البحث لازم تظهر في أي حقل من الحقول (بدون اعتبار للتشكيل/الهمزات) */
export function matchesAr(query: string, ...fields: (string | undefined | null)[]): boolean {
  const q = normalizeAr(query)
  if (q === '') return true
  const hay = normalizeAr(fields.filter(Boolean).join(' '))
  return q.split(' ').every((t) => hay.includes(t))
}

/** ترتيب النتيجة: 0 يبدأ بالبحث، 1 كلمة تبدأ بالبحث، 2 يحتويه، 3 غير مطابق */
export function rankAr(query: string, text: string): number {
  const q = normalizeAr(query)
  if (q === '') return 2
  const t = normalizeAr(text)
  if (t.startsWith(q)) return 0
  if (t.split(' ').some((w) => w.startsWith(q))) return 1
  return t.includes(q) ? 2 : 3
}
