import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import Sheet from './Sheet'
import { Icon, type IconName } from './Icon'
import { matchesAr, normalizeAr, rankAr } from '../lib/arabic'

/* =====================================================================
   قوائم منسدلة ذكية
   - SmartSelect: قائمة اختيار. قليلة الخيارات = قائمة صغيرة تحت الزرار،
     كتير الخيارات = ورقة من تحت (موبايل) فيها بحث عربي ذكي + «الأخيرة» + مجموعات.
   - ComboInput: خانة كتابة حرة باقتراحات مرتبة (للمواد، نوع البدن...).
   - Segmented: أزرار اختيار سريعة لعدد قليل من الخيارات (شفاف / لميع / مط).
   ===================================================================== */

export interface SelectOption {
  value: string
  label: string
  /** سطر صغير تحت الاسم */
  hint?: string
  /** عنوان مجموعة (الخيارات المتتالية بنفس المجموعة بتتجمّع) */
  group?: string
  /** كلمات إضافية للبحث (كود، اسم تاني...) */
  keywords?: string
  icon?: IconName
}

/* ---------- آخر الاختيارات ---------- */
const RECENT_MAX = 3
function readRecent(key?: string): string[] {
  if (!key) return []
  try {
    const v = JSON.parse(localStorage.getItem(`mas-recent:${key}`) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function pushRecent(key: string | undefined, value: string) {
  if (!key || !value) return
  try {
    const next = [value, ...readRecent(key).filter((v) => v !== value)].slice(0, RECENT_MAX)
    localStorage.setItem(`mas-recent:${key}`, JSON.stringify(next))
  } catch {
    /* التخزين مقفول: مش مشكلة */
  }
}

interface Row {
  opt: SelectOption
  group?: string
  isClear?: boolean
}

function buildRows(options: SelectOption[], query: string, clearLabel: string | undefined, recents: string[]): Row[] {
  const q = query.trim()
  let list = options
  if (q) {
    list = options
      .map((o, i) => ({ o, i }))
      .filter(({ o }) => matchesAr(q, o.label, o.hint, o.keywords))
      .sort((a, b) => rankAr(q, a.o.label) - rankAr(q, b.o.label) || a.i - b.i)
      .map(({ o }) => o)
  }
  const rows: Row[] = []
  if (!q && clearLabel) rows.push({ opt: { value: '', label: clearLabel }, isClear: true })
  if (!q && recents.length > 0 && options.length > 7) {
    const rec = recents.map((v) => options.find((o) => o.value === v)).filter((o): o is SelectOption => !!o)
    rec.forEach((o) => rows.push({ opt: o, group: 'الأخيرة' }))
    const ids = new Set(rec.map((o) => o.value))
    list = list.filter((o) => !ids.has(o.value))
  }
  list.forEach((o) => rows.push({ opt: o, group: o.group }))
  return rows
}

function OptionList({
  rows,
  value,
  active,
  onPick,
  onHover,
  listRef,
}: {
  rows: Row[]
  value: string
  active: number
  onPick: (v: string) => void
  onHover: (i: number) => void
  listRef: RefObject<HTMLUListElement>
}) {
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, listRef])
  let prevGroup: string | undefined
  return (
    <ul ref={listRef} role="listbox" className="space-y-0.5">
      {rows.map((r, i) => {
        const showGroup = !!r.group && r.group !== prevGroup
        prevGroup = r.group
        const sel = !r.isClear && r.opt.value === value
        return (
          <li key={`${r.group ?? ''}|${r.opt.value}`}>
            {showGroup && <div className="px-3 pb-1 pt-2.5 text-xs font-bold text-faint">{r.group}</div>}
            <button
              type="button"
              role="option"
              aria-selected={sel}
              data-idx={i}
              onMouseEnter={() => onHover(i)}
              onClick={() => onPick(r.opt.value)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm transition ${
                i === active ? 'bg-tint' : ''
              } ${sel ? 'font-bold text-brand-800' : r.isClear ? 'text-mute' : 'text-ink'}`}
            >
              {r.opt.icon && <Icon name={r.opt.icon} size={16} className="shrink-0 text-faint" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{r.opt.label}</span>
                {r.opt.hint && <span className="block truncate text-xs font-normal text-faint">{r.opt.hint}</span>}
              </span>
              {sel && <Icon name="check" size={16} className="shrink-0 text-brand-700" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

interface SmartSelectProps {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  /** عنوان الورقة */
  title?: string
  ariaLabel?: string
  /** لو متحدد: أول خيار «بدون اختيار» بالنص ده (قيمته فاضية) */
  clearLabel?: string
  /** افتراضي: بحث لو الخيارات أكتر من 7 */
  searchable?: boolean
  /** اسم لحفظ «الأخيرة» على الجهاز */
  recentKey?: string
  disabled?: boolean
  className?: string
  /** زرار صغير (عرضه على قد المحتوى) للفلاتر والترتيب */
  compact?: boolean
}

interface MenuPos {
  left: number
  width: number
  top?: number
  bottom?: number
  maxH: number
}

export function SmartSelect({
  value,
  onChange,
  options,
  placeholder = 'اختر...',
  title,
  ariaLabel,
  clearLabel,
  searchable,
  recentKey,
  disabled,
  className = '',
  compact,
}: SmartSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<MenuPos | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const useSheet = searchable ?? options.length > 7
  const selected = options.find((o) => o.value === value)
  const recents = useMemo(() => (open && useSheet ? readRecent(recentKey) : []), [open, useSheet, recentKey])
  const rows = useMemo(
    () => buildRows(options, useSheet ? query : '', clearLabel, recents),
    [options, useSheet, query, clearLabel, recents],
  )

  const close = () => setOpen(false)

  function openIt() {
    if (disabled) return
    setQuery('')
    if (!useSheet && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const width = Math.min(Math.max(r.width, 176), vw - 16)
      const left = Math.min(Math.max(8, r.right - width), vw - width - 8)
      const below = vh - r.bottom - 12
      const above = r.top - 12
      setPos(
        below >= 200 || below >= above
          ? { left, width, top: r.bottom + 4, maxH: Math.min(300, below) }
          : { left, width, bottom: vh - r.top + 4, maxH: Math.min(300, above) },
      )
    }
    setOpen(true)
  }

  // أول ما تفتح: نقف على الخيار المختار
  useEffect(() => {
    if (!open) return
    const i = rows.findIndex((r) => !r.isClear && r.opt.value === value)
    setActive(i >= 0 ? i : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => setActive(0), [query])

  // القائمة الصغيرة: تقفل بالضغط بره أو السكرول أو تغيير حجم الشاشة، وتاخد الفوكس للكيبورد
  useEffect(() => {
    if (!open || useSheet) return
    menuRef.current?.focus({ preventScroll: true })
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return
      setOpen(false)
    }
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onResize = () => setOpen(false)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open, useSheet])

  function pick(v: string) {
    onChange(v)
    pushRecent(recentKey, v)
    setOpen(false)
    btnRef.current?.focus({ preventScroll: true })
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(rows.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActive(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActive(Math.max(0, rows.length - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const r = rows[active]
      if (r) pick(r.opt.value)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      btnRef.current?.focus({ preventScroll: true })
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const canHover = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches
  const shownLabel = selected ? selected.label : value ? value : placeholder

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : openIt())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (!open) openIt()
          }
        }}
        className={`input flex items-center justify-between gap-2 text-start ${compact ? '!w-auto !py-2 text-sm' : ''} ${
          disabled ? 'opacity-60' : ''
        } ${className}`}
      >
        <span className={`flex min-w-0 flex-1 items-center gap-2 ${selected || value ? '' : 'text-faint'}`}>
          {selected?.icon && <Icon name={selected.icon} size={16} className="shrink-0 text-faint" />}
          <span className="truncate">{shownLabel}</span>
        </span>
        <Icon name="chevronDown" size={16} className={`shrink-0 text-faint transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && useSheet && (
        <Sheet open onClose={close} title={title ?? ariaLabel ?? placeholder}>
          <div className="relative mb-2">
            <Icon name="search" size={18} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              className="input !ps-10 !pe-9"
              placeholder="ابحث بالاسم أو الكود..."
              value={query}
              autoFocus={canHover}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKey}
              aria-label="بحث في الخيارات"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="مسح البحث"
                className="absolute end-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-faint hover:bg-tint hover:text-ink"
              >
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
          <div className="max-h-[55dvh] overflow-y-auto">
            {rows.length === 0 ? (
              <div className="py-8 text-center text-sm text-faint">مفيش نتايج لـ «{query}»</div>
            ) : (
              <OptionList rows={rows} value={value} active={active} onPick={pick} onHover={setActive} listRef={listRef} />
            )}
          </div>
          <p className="mt-2 text-center text-xs text-faint">{options.length} خيار</p>
        </Sheet>
      )}

      {open && !useSheet && pos &&
        createPortal(
          <div
            ref={menuRef}
            tabIndex={-1}
            onKeyDown={onKey}
            className="fade-in fixed z-[60] overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-xl outline-none"
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
          >
            <OptionList rows={rows} value={value} active={active} onPick={pick} onHover={setActive} listRef={listRef} />
          </div>,
          document.body,
        )}
    </>
  )
}

/* =====================================================================
   خانة كتابة باقتراحات (كتابة حرة + اقتراحات مرتبة بالأكثر استخدامًا)
   ===================================================================== */
export interface ComboOption {
  value: string
  hint?: string
}

export function ComboInput({
  value,
  onChange,
  onPick,
  options,
  placeholder,
  ariaLabel,
  className = '',
  maxItems = 8,
}: {
  value: string
  onChange: (v: string) => void
  /** بيتنادى لما المستخدم يختار اقتراح (مش مجرد كتابة) */
  onPick?: (v: string) => void
  options: ComboOption[]
  placeholder?: string
  ariaLabel?: string
  className?: string
  maxItems?: number
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const blurTimer = useRef<number | undefined>(undefined)

  const shown = useMemo(() => {
    const q = value.trim()
    const list = q
      ? options
          .map((o, i) => ({ o, i }))
          .filter(({ o }) => matchesAr(q, o.value))
          .sort((a, b) => rankAr(q, a.o.value) - rankAr(q, b.o.value) || a.i - b.i)
          .map(({ o }) => o)
      : options
    const nq = normalizeAr(q)
    return list.filter((o) => normalizeAr(o.value) !== nq).slice(0, maxItems)
  }, [options, value, maxItems])

  useEffect(() => setActive(-1), [value])
  useEffect(() => () => window.clearTimeout(blurTimer.current), [])

  function pick(v: string) {
    onChange(v)
    onPick?.(v)
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => Math.min(shown.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(-1, a - 1))
    } else if (e.key === 'Enter') {
      if (open && active >= 0 && shown[active]) {
        e.preventDefault()
        pick(shown[active].value)
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
      }
    }
  }

  return (
    <div className="relative">
      <input
        className={`input ${className}`}
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => {
          window.clearTimeout(blurTimer.current)
          setOpen(true)
        }}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => setOpen(false), 120)
        }}
        onKeyDown={onKeyDown}
      />
      {open && shown.length > 0 && (
        <ul
          role="listbox"
          className="fade-in absolute inset-x-0 top-full z-40 mt-1 max-h-56 space-y-0.5 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
        >
          {shown.map((o, i) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o.value)}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-ink transition ${
                  i === active ? 'bg-tint' : 'hover:bg-tint'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{o.value}</span>
                {o.hint && <span className="shrink-0 text-xs text-faint">{o.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* =====================================================================
   أزرار اختيار سريعة (لعدد قليل من الخيارات)
   ===================================================================== */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  allowClear = false,
}: {
  value: T | ''
  onChange: (v: T | '') => void
  options: { value: T; label: string; hint?: string; icon?: IconName }[]
  /** الضغط على المختار تاني يلغي الاختيار */
  allowClear?: boolean
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="group">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on && allowClear ? '' : o.value)}
            className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-center text-sm font-bold transition active:scale-[0.98] ${
              on ? 'border-brand-700 bg-brand-700 text-white shadow' : 'border-line bg-surface text-ink hover:bg-tint'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {o.icon && <Icon name={o.icon} size={16} />}
              {o.label}
            </span>
            {o.hint && <span className={`text-[0.7rem] font-normal ${on ? 'text-white/80' : 'text-faint'}`}>{o.hint}</span>}
          </button>
        )
      })}
    </div>
  )
}
