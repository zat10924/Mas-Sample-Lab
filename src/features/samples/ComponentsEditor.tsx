import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { COMPONENT_UNITS, componentGrams, formatNumber, parseNumber, totalWeightGrams } from '../../lib/units'
import { parseComponents } from '../../lib/quickEntry'
import { ComboInput, SmartSelect } from '../../components/SmartSelect'
import type { ComponentUnit } from '../../types/db'

/** اقتراح مادة: كم مرة اتستخدمت، وآخر وحدة استُخدمت بيها */
export interface MaterialSuggestion {
  value: string
  hint?: string
  unit?: ComponentUnit
}

export interface ComponentRow {
  key: string
  material: string
  amount: string
  unit: ComponentUnit
}

const UNIT_OPTIONS = COMPONENT_UNITS.map((u) => ({ value: u.value as string, label: u.label }))

export function newRow(partial: Partial<ComponentRow> = {}): ComponentRow {
  return { key: Math.random().toString(36).slice(2), material: '', amount: '', unit: 'g', ...partial }
}

interface Props {
  /** كمية الجليز الأساسي بالكيلو: الأساس اللي بتتحسب منه النسبة المئوية */
  batchKg: number
  rows: ComponentRow[]
  onChange: (rows: ComponentRow[]) => void
  suggestions: MaterialSuggestion[]
  /** «الجليز الأساسي» أو «الأساس» */
  baseNoun: string
  /** صف الأساس المقترح (جليز لميع 1 كجم) لو لسه ما اتضافش */
  baseRow: { material: string; amountKg: number } | null
  recipes: { id: string; label: string }[]
  onLoadRecipe: (recipeId: string) => Promise<void>
}

/** محرّر مكونات العينة: لصق سريع + صفوف + تحميل من تركيبة */
export default function ComponentsEditor({ batchKg, rows, onChange, suggestions, baseNoun, baseRow, recipes, onLoadRecipe }: Props) {
  const [paste, setPaste] = useState('')
  const [recipePick, setRecipePick] = useState('')
  const [loading, setLoading] = useState(false)

  const update = (key: string, patch: Partial<ComponentRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const remove = (key: string) => onChange(rows.filter((r) => r.key !== key))

  function addFromPaste() {
    const parsed = parseComponents(paste)
    if (parsed.length === 0) return
    const base = rows.length === 1 && rows[0].material === '' && rows[0].amount === '' ? [] : rows
    onChange([...base, ...parsed.map((p) => newRow(p))])
    setPaste('')
  }

  async function loadRecipe() {
    if (!recipePick) return
    setLoading(true)
    try {
      await onLoadRecipe(recipePick)
      setRecipePick('')
    } finally {
      setLoading(false)
    }
  }

  const valid = rows
    .map((r) => ({ amount: parseNumber(r.amount), unit: r.unit, material: r.material.trim() }))
    .filter((r): r is { amount: number; unit: ComponentUnit; material: string } => r.amount !== null && r.material !== '')
  const weight = totalWeightGrams(valid, batchKg)
  const hasPercent = valid.some((r) => r.unit === 'percent')
  const percentSum = valid.filter((r) => r.unit === 'percent').reduce((s, r) => s + r.amount, 0)
  const liquids = valid.filter((r) => r.unit === 'ml' || r.unit === 'l')

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-dashed border-line bg-page p-3">
        <label className="label !mb-1.5">اكتب كل المكونات مرة واحدة</label>
        <textarea
          className="input min-h-[4.5rem] text-sm"
          placeholder="جليز شفاف 1 كجم + أكسيد نحاس 2% + فريت 50 جم + كربونات كالسيوم 0.5%"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-faint">افصل بين المكونات بـ + أو سطر جديد. اكتب % للنسبة المئوية</span>
          <button type="button" className="btn-secondary !px-3 !py-2" onClick={addFromPaste} disabled={paste.trim() === ''}>
            <Icon name="plus" size={16} />
            حوّلها لمكونات
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.key} className="pop-in rounded-xl border border-line bg-surface p-2.5">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <ComboInput
                  className="!py-2"
                  ariaLabel="اسم المكوّن"
                  placeholder="اسم المكوّن (أكسيد نحاس، فريت...)"
                  value={r.material}
                  options={suggestions}
                  onChange={(v) => update(r.key, { material: v })}
                  onPick={(v) => {
                    const u = suggestions.find((s) => s.value === v)?.unit
                    // لو لسه ما كتبتش كمية: نختار الوحدة اللي بتستخدمها غالبًا مع المادة دي
                    if (u && r.amount.trim() === '') update(r.key, { material: v, unit: u })
                  }}
                />
              </div>
              <button
                type="button"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-faint hover:bg-red-50 hover:text-red-600"
                onClick={() => remove(r.key)}
                aria-label="حذف المكوّن"
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_6rem] gap-2 ps-8">
              <div className="relative">
                <input
                  className={`input !py-2 ${r.unit === 'percent' ? '!pe-9' : ''}`}
                  inputMode="decimal"
                  placeholder={r.unit === 'percent' ? 'النسبة' : 'الكمية'}
                  value={r.amount}
                  onChange={(e) => update(r.key, { amount: e.target.value })}
                />
                {r.unit === 'percent' && (
                  <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm font-bold text-brand-700">%</span>
                )}
              </div>
              <SmartSelect
                className="!py-2"
                ariaLabel="الوحدة"
                value={r.unit}
                options={UNIT_OPTIONS}
                onChange={(v) => update(r.key, { unit: v as ComponentUnit })}
              />
            </div>
            {r.unit === 'percent' && (
              <p className="mt-1.5 ps-8 text-xs text-mute">
                {(() => {
                  const g = componentGrams({ amount: parseNumber(r.amount) ?? 0, unit: 'percent' }, batchKg)
                  if (g === null) return `اكتب كمية ${baseNoun} عشان نحسب الوزن`
                  return parseNumber(r.amount) === null ? `النسبة من ${formatNumber(batchKg, 3)} كجم (${baseNoun})` : `= ${formatNumber(g)} جم من ${formatNumber(batchKg, 3)} كجم (${baseNoun})`
                })()}
              </p>
            )}
          </div>
        ))}
        {rows.length === 0 && <div className="py-4 text-center text-sm text-faint">لسه ما ضفتش مكونات</div>}
      </div>

      {baseRow && !rows.some((r) => r.material.trim() === baseRow.material) && (
        <button
          type="button"
          className="pop-in flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-700/40 bg-brand-50 px-3 py-2.5 text-sm font-bold text-brand-800 hover:bg-brand-100"
          onClick={() =>
            onChange([
              newRow({ material: baseRow.material, amount: String(Number(baseRow.amountKg.toFixed(3))), unit: 'kg' }),
              ...(rows.length === 1 && rows[0].material === '' && rows[0].amount === '' ? [] : rows),
            ])
          }
        >
          <Icon name="plus" size={16} />
          ضيف الأساس: {baseRow.material} {formatNumber(baseRow.amountKg, 3)} كجم
        </button>
      )}

      <button type="button" className="btn-secondary w-full" onClick={() => onChange([...rows, newRow()])}>
        <Icon name="plus" size={16} />
        إضافة مكوّن
      </button>

      {valid.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
          <span>{valid.length} مكوّن</span>
          <span className="font-bold tabular-nums">
            {weight > 0 && `الوزن: ${formatNumber(weight)} جم${weight >= 1000 ? ` (${formatNumber(weight / 1000, 3)} كجم)` : ''}`}
            {weight > 0 && liquids.length > 0 && ' + '}
            {liquids.map((l) => `${formatNumber(l.amount)} ${l.unit === 'l' ? 'لتر' : 'مل'}`).join(' + ')}
          </span>
        </div>
      )}

      {hasPercent && (
        <p className="rounded-xl bg-tint px-3 py-2 text-xs text-mute">
          النسبة المئوية بتتحسب من <b>كمية {baseNoun}</b> ({batchKg > 0 ? `${formatNumber(batchKg, 3)} كجم` : 'لسه ما اتكتبتش'}). مجموع النسب: <b className="tabular-nums">{formatNumber(percentSum, 3)}%</b>
        </p>
      )}

      {recipes.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SmartSelect
              className="!py-2 text-sm"
              ariaLabel="تحميل مكونات من تركيبة"
              title="اختر تركيبة لتحميل مكوناتها"
              placeholder="أو حمّل المكونات من تركيبة..."
              searchable
              recentKey="sample-load-recipe"
              value={recipePick}
              options={recipes.map((r) => ({ value: r.id, label: r.label }))}
              onChange={setRecipePick}
            />
          </div>
          <button type="button" className="btn-secondary shrink-0 !px-3 !py-2" onClick={loadRecipe} disabled={!recipePick || loading}>
            {loading ? '...' : 'تحميل'}
          </button>
        </div>
      )}
    </div>
  )
}
