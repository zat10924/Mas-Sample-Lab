import type { GlazeBase, SampleKind } from '../types/db'

export const GLAZE_BASES: { value: GlazeBase; label: string; material: string; hint: string }[] = [
  { value: 'clear', label: 'شفاف', material: 'جليز شفاف', hint: 'رايق من غير لون' },
  { value: 'gloss', label: 'لميع', material: 'جليز لميع', hint: 'لمعة عالية' },
  { value: 'matte', label: 'مط', material: 'جليز مط', hint: 'سطح مطفي' },
]

export const OTHER_KIND_SUGGESTIONS = [
  'إنجوب',
  'لون تحت الجليز',
  'لون فوق الجليز',
  'لاستر',
  'ديكال / زخرفة',
  'تركيبة بدن (طينة)',
  'جليز كريستالين',
  'طلاء خاص',
]

interface KindFields {
  sample_kind?: SampleKind | null
  glaze_base?: GlazeBase | null
  other_kind?: string | null
}

export function glazeBaseOf(v: string | null | undefined) {
  return GLAZE_BASES.find((g) => g.value === v) ?? null
}

/** اسم مادة الأساس اللي بتتحسب منها النسب: «جليز لميع» أو اسم التركيبة الأخرى */
export function baseMaterialName(kind: SampleKind, glazeBase: string | null | undefined, otherKind: string | null | undefined): string {
  if (kind === 'glaze') return glazeBaseOf(glazeBase)?.material ?? 'جليز'
  return (otherKind ?? '').trim() || 'الأساس'
}

/** «الجليز الأساسي» أو «الأساس» حسب نوع العينة */
export function baseNoun(kind: SampleKind | null | undefined): string {
  return kind === 'other' ? 'الأساس' : 'الجليز الأساسي'
}

/** نص قصير يوصف العينة: «جليز لميع» أو «إنجوب» أو «تركيبة أخرى» */
export function kindLabel(s: KindFields): string {
  if (s.sample_kind === 'other') return (s.other_kind ?? '').trim() || 'تركيبة أخرى'
  return glazeBaseOf(s.glaze_base)?.material ?? 'جليز'
}

export const KIND_FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'الكل' },
  { value: 'glaze', label: 'جليز (كل الأنواع)' },
  { value: 'clear', label: 'جليز شفاف' },
  { value: 'gloss', label: 'جليز لميع' },
  { value: 'matte', label: 'جليز مط' },
  { value: 'other', label: 'تركيبة أخرى (مش جليز)' },
]

export function matchesKindFilter(s: KindFields, f: string): boolean {
  if (!f) return true
  const kind = s.sample_kind ?? 'glaze'
  if (f === 'other') return kind === 'other'
  if (f === 'glaze') return kind === 'glaze'
  return kind === 'glaze' && s.glaze_base === f
}
