import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { InlineSpinner } from '../../components/Loader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSample, listComponents, listSamples, saveComponents, saveSample } from './api'
import ComponentsEditor, { newRow, type ComponentRow, type MaterialSuggestion } from './ComponentsEditor'
import { getRecipe, listRecipes } from '../recipes/api'
import AmountsTable from '../recipes/AmountsTable'
import { useAuth } from '../auth/AuthProvider'
import { ErrorBox, Field, PageTitle, Spinner, SectionTitle } from '../../components/ui'
import { ingredientGrams, parseNumber, UNIT_LABEL } from '../../lib/units'
import { ComboInput, Segmented, SmartSelect, type ComboOption, type SelectOption } from '../../components/SmartSelect'
import { RECIPE_TYPE_LABELS } from '../../lib/codes'
import { baseMaterialName, baseNoun, GLAZE_BASES, OTHER_KIND_SUGGESTIONS } from '../../lib/sampleKind'
import type { ComponentUnit, GlazeBase, SampleKind } from '../../types/db'
import { useToast } from '../../components/Toast'

const APPLICATION_METHODS: SelectOption[] = [
  { value: 'غمس', label: 'غمس', icon: 'droplet', hint: 'تغطيس القطعة في الجليز' },
  { value: 'رش', label: 'رش', icon: 'sparkles', hint: 'بالرشاشة / الكمبروسر' },
  { value: 'فرشاة', label: 'فرشاة', icon: 'brush', hint: 'بالفرشة على القطعة' },
  { value: 'سكب', label: 'سكب', icon: 'flask', hint: 'صب الجليز على القطعة' },
]

const isGlazeBase = (v: string | null): v is GlazeBase => v === 'clear' || v === 'gloss' || v === 'matte'

function todayLocal(): string {
  return new Date().toLocaleDateString('en-CA')
}

export default function SampleFormPage() {
  const { id } = useParams()
  const isEdit = !!id
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { canWrite } = useAuth()
  const { toast } = useToast()

  const existing = useQuery({
    queryKey: ['sample', id],
    queryFn: () => getSample(id as string),
    enabled: isEdit,
  })
  const recipes = useQuery({ queryKey: ['recipes'], queryFn: listRecipes })
  const allSamples = useQuery({ queryKey: ['samples'], queryFn: () => listSamples() })

  const [recipeId, setRecipeId] = useState(searchParams.get('recipe') ?? '')
  const [bodyType, setBodyType] = useState(searchParams.get('body') ?? '')
  const [batchKg, setBatchKg] = useState(searchParams.get('kg') ?? '1')
  const [firingTemp, setFiringTemp] = useState(searchParams.get('temp') ?? '')
  const [firingDate, setFiringDate] = useState(isEdit ? '' : todayLocal())
  const [method, setMethod] = useState(searchParams.get('method') ?? '')
  const [notes, setNotes] = useState('')
  const [kind, setKind] = useState<SampleKind>(searchParams.get('kind') === 'other' ? 'other' : 'glaze')
  const [glazeBase, setGlazeBase] = useState<GlazeBase | ''>(() => {
    const b = searchParams.get('base')
    return isGlazeBase(b) ? b : isEdit ? '' : 'clear'
  })
  const [otherKind, setOtherKind] = useState(searchParams.get('okind') ?? '')
  const [rows, setRows] = useState<ComponentRow[]>([])
  const fromId = searchParams.get('from')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const s = existing.data
    if (!s) return
    setRecipeId(s.recipe_id ?? '')
    setBodyType(s.body_type ?? '')
    setBatchKg(String(s.batch_kg))
    setFiringTemp(s.firing_temp !== null ? String(s.firing_temp) : '')
    setFiringDate(s.firing_date ?? '')
    setMethod(s.application_method ?? '')
    setNotes(s.notes ?? '')
    setKind(s.sample_kind === 'other' ? 'other' : 'glaze')
    setGlazeBase(s.glaze_base ?? '')
    setOtherKind(s.other_kind ?? '')
  }, [existing.data])

  const srcComponents = useQuery({
    queryKey: ['components', isEdit ? id : fromId],
    queryFn: () => listComponents((isEdit ? id : fromId) as string),
    enabled: isEdit || !!fromId,
  })
  useEffect(() => {
    if (!srcComponents.data) return
    setRows(srcComponents.data.map((c) => newRow({ material: c.material, amount: String(c.amount), unit: c.unit })))
  }, [srcComponents.data])

  const selectedRecipe = useQuery({
    queryKey: ['recipe', recipeId],
    queryFn: () => getRecipe(recipeId),
    enabled: !!recipeId,
  })

  // اقتراحات من العينات السابقة (الأكثر استخدامًا أولًا)
  const bodyTypes = useMemo<ComboOption[]>(() => {
    const n = new Map<string, number>()
    for (const x of allSamples.data ?? []) if (x.body_type) n.set(x.body_type, (n.get(x.body_type) ?? 0) + 1)
    return [...n.entries()].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0], 'ar')).map(([value, c]) => ({ value, hint: `${c} عينة` }))
  }, [allSamples.data])
  const commonTemps = useMemo(() => {
    const n = new Map<number, number>()
    for (const x of allSamples.data ?? []) if (x.firing_temp) n.set(x.firing_temp, (n.get(x.firing_temp) ?? 0) + 1)
    return [...n.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([v]) => v)
  }, [allSamples.data])
  const otherKinds = useMemo<ComboOption[]>(() => {
    const n = new Map<string, number>(OTHER_KIND_SUGGESTIONS.map((k) => [k, 0]))
    for (const x of allSamples.data ?? []) if (x.sample_kind === 'other' && x.other_kind) n.set(x.other_kind, (n.get(x.other_kind) ?? 0) + 1)
    return [...n.entries()].sort((p, q) => q[1] - p[1]).map(([value, c]) => ({ value, hint: c > 0 ? `${c} عينة` : undefined }))
  }, [allSamples.data])
  const recipeOptions = useMemo<SelectOption[]>(
    () =>
      [...(recipes.data ?? [])]
        .sort((p, q) => RECIPE_TYPE_LABELS[p.type].localeCompare(RECIPE_TYPE_LABELS[q.type], 'ar') || p.code.localeCompare(q.code))
        .map((r) => ({ value: r.id, label: `${r.code} · ${r.name}`, group: RECIPE_TYPE_LABELS[r.type], keywords: r.code })),
    [recipes.data],
  )

  const baseName = baseMaterialName(kind, glazeBase, otherKind)
  const noun = baseNoun(kind)

  function changeGlazeBase(next: GlazeBase | '') {
    const prev = baseMaterialName('glaze', glazeBase, null)
    const to = baseMaterialName('glaze', next, null)
    setGlazeBase(next)
    // لو الأساس كان متضاف كمكوّن، نغيّر اسمه معاك
    setRows((rs) => rs.map((r) => (r.material.trim() === prev ? { ...r, material: to } : r)))
  }
  function changeKind(next: SampleKind) {
    if (next === kind) return
    const prev = baseMaterialName(kind, glazeBase, otherKind)
    const to = baseMaterialName(next, glazeBase, otherKind)
    setKind(next)
    setRows((rs) => rs.map((r) => (r.material.trim() === prev ? { ...r, material: to } : r)))
  }

  const lastSimilar = useMemo(
    () => (!isEdit && recipeId ? (allSamples.data ?? []).find((x) => x.recipe_id === recipeId) ?? null : null),
    [isEdit, recipeId, allSamples.data],
  )
  function reuseLast() {
    if (!lastSimilar) return
    setBatchKg(String(lastSimilar.batch_kg))
    setBodyType(lastSimilar.body_type ?? '')
    setFiringTemp(lastSimilar.firing_temp !== null ? String(lastSimilar.firing_temp) : '')
    setMethod(lastSimilar.application_method ?? '')
    toast(`اتنسخت إعدادات ${lastSimilar.code}`, 'info')
  }
  const materialSuggestions = useMemo<MaterialSuggestion[]>(() => {
    const stats = new Map<string, { count: number; unit?: ComponentUnit }>()
    const seed = (name: string) => {
      if (!stats.has(name)) stats.set(name, { count: 0 })
    }
    if (kind === 'glaze') GLAZE_BASES.forEach((g) => seed(g.material))
    seed('ماء')
    for (const r of recipes.data ?? []) for (const i of r.ingredients) seed(i.material)
    // العينات مرتبة من الأحدث: أول وحدة بنشوفها هي آخر وحدة استُخدمت للمادة
    for (const x of allSamples.data ?? [])
      for (const c of x.components) {
        const m = c.material.trim()
        if (!m) continue
        const e = stats.get(m) ?? { count: 0 }
        e.count += 1
        if (!e.unit) e.unit = c.unit
        stats.set(m, e)
      }
    return [...stats.entries()]
      .sort((p, q) => q[1].count - p[1].count || p[0].localeCompare(q[0], 'ar'))
      .map(([value, e]) => ({
        value,
        unit: e.unit,
        hint: e.count > 0 ? `${e.count} مرة${e.unit ? ` · ${UNIT_LABEL[e.unit]}` : ''}` : undefined,
      }))
  }, [recipes.data, allSamples.data, kind])

  /** يحمّل مكونات تركيبة بالكميات المحسوبة على كمية الجليز المكتوبة */
  async function loadFromRecipe(rid: string) {
    const r = await getRecipe(rid)
    const k = parseNumber(batchKg) ?? 1
    // التركيبة بالنسبة المئوية: نحمّل المكونات كنسب (والبرنامج يحسب الجرامات)، وبالجرام لكل كيلو: نحسبها بالجرام
    const base = newRow({ material: baseName, amount: String(Number(k.toFixed(3))), unit: 'kg' })
    const ings = r.ingredients.map((i) =>
      r.basis === 'percent'
        ? newRow({ material: i.material, amount: String(i.amount), unit: 'percent' })
        : newRow({ material: i.material, amount: String(Number(ingredientGrams(i.amount, r.basis, k).toFixed(2))), unit: 'g' }),
    )
    setRows((prev) => {
      const filled = prev.some((p) => p.material.trim() !== '')
      const hasBase = prev.some((p) => p.material.trim() === baseName)
      return filled ? [...prev, ...(hasBase ? [] : [base]), ...ings] : [base, ...ings]
    })
    if (!recipeId) setRecipeId(rid)
    toast(`اتحمّلت مكونات ${r.code}`, 'info')
  }
  const tempNum = parseNumber(firingTemp)
  const tempWarn =
    tempNum !== null && (tempNum < 600 || tempNum > 1450) ? 'الدرجة دي غريبة على الجليز، راجعها (المعتاد 900–1300°م)' : undefined

  const save = useMutation({
    mutationFn: async () => {
      const kg = parseNumber(batchKg)
      if (kg === null || kg <= 0) throw new Error('اكتب الكمية بالكيلوجرام (أكبر من صفر)')
      if (kind === 'other' && otherKind.trim() === '') throw new Error('اكتب نوع التركيبة (مثلًا: إنجوب، لون، بدن)')
      const temp = parseNumber(firingTemp)
      // مكونات العينة: نتجاهل الصفوف الفاضية تمامًا، ونرفض صف ناقص
      const components: { material: string; amount: number; unit: ComponentRow['unit'] }[] = []
      for (const r of rows) {
        const material = r.material.trim()
        if (material === '' && r.amount.trim() === '') continue
        if (material === '') throw new Error('فيه مكوّن من غير اسم')
        const amount = parseNumber(r.amount)
        if (amount === null || amount < 0) throw new Error(`اكتب كمية صحيحة للمكوّن: ${material}`)
        components.push({ material, amount, unit: r.unit })
      }
      const sampleId = await saveSample(id ?? null, {
        recipe_id: recipeId || null,
        body_type: bodyType.trim() || null,
        batch_kg: kg,
        firing_temp: temp !== null ? Math.round(temp) : null,
        firing_date: firingDate || null,
        application_method: method || null,
        notes: notes.trim() || null,
        sample_kind: kind,
        glaze_base: kind === 'glaze' ? glazeBase || null : null,
        other_kind: kind === 'other' ? otherKind.trim() || null : null,
      })
      await saveComponents(sampleId, components)
      return sampleId
    },
    onSuccess: async (sampleId) => {
      await queryClient.invalidateQueries({ queryKey: ['samples'] })
      await queryClient.invalidateQueries({ queryKey: ['sample', sampleId] })
      await queryClient.invalidateQueries({ queryKey: ['components'] })
      toast(isEdit ? 'اتحفظت التعديلات' : 'اتسجّلت العينة')
      navigate(`/samples/${sampleId}`, { replace: true })
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : 'حدث خطأ'
      setFormError(msg)
      toast(msg, 'error')
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    save.mutate()
  }

  if (!canWrite) return <ErrorBox error="مالكش صلاحية التسجيل" />
  if (isEdit && existing.isLoading) return <Spinner />
  if (isEdit && existing.error) return <ErrorBox error={existing.error} />

  const kg = parseNumber(batchKg) ?? 0

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-4">
      <PageTitle
        icon="vase" title={isEdit ? 'تعديل العينة' : 'عينة جديدة'}
        subtitle={isEdit ? existing.data?.code : 'الكود هيتولد تلقائي بعد الحفظ'}
      />

      <div className="card space-y-4">
        <SectionTitle icon="flask">نوع العينة</SectionTitle>
        <Segmented<SampleKind>
          value={kind}
          onChange={(v) => v && changeKind(v)}
          options={[
            { value: 'glaze', label: 'جليز', icon: 'droplet', hint: 'أساس شفاف / لميع / مط' },
            { value: 'other', label: 'تركيبة أخرى', icon: 'flask', hint: 'إنجوب، لون، بدن...' },
          ]}
        />
        {kind === 'glaze' ? (
          <Field label="نوع الجليز الأساسي" hint={glazeBase ? undefined : 'اختياري: اضغط على النوع لتحديده'}>
            <Segmented<GlazeBase>
              value={glazeBase}
              onChange={changeGlazeBase}
              allowClear
              options={GLAZE_BASES.map((g) => ({ value: g.value, label: g.label, hint: g.hint }))}
            />
          </Field>
        ) : (
          <Field label="نوع التركيبة" hint="اكتب أي نوع أو اختار من الاقتراحات. العينة هنا مش لازم تكون جليز">
            <ComboInput
              ariaLabel="نوع التركيبة"
              placeholder="مثال: إنجوب، لون تحت الجليز، لاستر..."
              value={otherKind}
              options={otherKinds}
              onChange={setOtherKind}
            />
          </Field>
        )}
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <SectionTitle icon="layers">مكونات العينة</SectionTitle>
          <span className="text-xs text-faint">العينة بتتكوّن من إيه؟</span>
        </div>
        <ComponentsEditor
          batchKg={parseNumber(batchKg) ?? 0}
          rows={rows}
          onChange={setRows}
          suggestions={materialSuggestions}
          baseNoun={noun}
          baseRow={kg > 0 ? { material: baseName, amountKg: kg } : null}
          recipes={(recipes.data ?? []).map((r) => ({ id: r.id, label: `${r.code} · ${r.name}` }))}
          onLoadRecipe={loadFromRecipe}
        />
      </div>

      <div className="card space-y-4">
        <Field icon="flask" label="التركيبة الأساسية (اختياري)">
          <SmartSelect
            ariaLabel="التركيبة الأساسية"
            title="اختر التركيبة"
            placeholder="— من غير تركيبة —"
            clearLabel="— من غير تركيبة —"
            searchable
            recentKey="sample-recipe"
            value={recipeId}
            options={recipeOptions}
            onChange={setRecipeId}
          />
        </Field>

        {recipeId && !isEdit && !rows.some((r) => r.material.trim() !== '') && selectedRecipe.data && (
          <button
            type="button"
            className="pop-in flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-700/40 bg-brand-50 px-3 py-2.5 text-sm font-bold text-brand-800 hover:bg-brand-100"
            onClick={() => void loadFromRecipe(recipeId)}
          >
            <Icon name="plus" size={16} />
            حمّل مكونات {selectedRecipe.data.code} على {kg > 0 ? kg : 1} كجم
          </button>
        )}

        {lastSimilar && (
          <div className="pop-in flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
            <span className="min-w-0 truncate">
              آخر عينة من التركيبة دي: <b dir="ltr">{lastSimilar.code}</b>
              {lastSimilar.firing_temp ? ` · ${lastSimilar.firing_temp}°م` : ''}
              {lastSimilar.application_method ? ` · ${lastSimilar.application_method}` : ''}
            </span>
            <button type="button" className="shrink-0 font-bold underline" onClick={reuseLast}>
              استخدم نفس الإعدادات
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field icon="weight" label={`كمية ${noun} (كجم)`} hint="النسب المئوية للمكونات بتتحسب من الرقم ده">
            <input
              className="input"
              inputMode="decimal"
              value={batchKg}
              onChange={(e) => setBatchKg(e.target.value)}
              required
            />
          </Field>
          <Field icon="vase" label="نوع البدن">
            <ComboInput ariaLabel="نوع البدن" value={bodyType} options={bodyTypes} onChange={setBodyType} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field icon="thermometer" label="درجة الحرق (°م)" hint={tempWarn}>
            <input
              className="input"
              inputMode="numeric"
              value={firingTemp}
              onChange={(e) => setFiringTemp(e.target.value)}
            />
            {commonTemps.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {commonTemps.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFiringTemp(String(c))}
                    className={`chip ${firingTemp === String(c) ? 'bg-brand-700 text-white' : ''}`}
                  >
                    {c}°
                  </button>
                ))}
              </div>
            )}
          </Field>
          <Field icon="calendar" label="تاريخ الحرق">
            <input
              type="date"
              className="input"
              value={firingDate}
              onChange={(e) => setFiringDate(e.target.value)}
            />
          </Field>
        </div>

        <Field icon="brush" label="طريقة التطبيق">
          <SmartSelect
            ariaLabel="طريقة التطبيق"
            placeholder="— اختر —"
            clearLabel="— اختر —"
            value={method}
            options={APPLICATION_METHODS}
            onChange={setMethod}
          />
        </Field>

        <Field icon="fileText" label="ملاحظات (تعديلات على التركيبة، سمك الطبقة...)">
          <textarea
            className="input min-h-[5rem]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>

      {recipeId && (
        <div className="card space-y-2">
          <SectionTitle icon="weight">الكميات المرجعية من التركيبة</SectionTitle>
          {selectedRecipe.isLoading && <Spinner compact />}
          {selectedRecipe.data && kg > 0 && <AmountsTable recipe={selectedRecipe.data} kg={kg} />}
        </div>
      )}

      {formError && <ErrorBox error={formError} />}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={save.isPending}>
          {save.isPending ? <InlineSpinner /> : <Icon name="save" size={18} />}
          {save.isPending ? 'بنحفظ' : 'حفظ العينة'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>
          <Icon name="x" size={16} />
          إلغاء
        </button>
      </div>
    </form>
  )
}
