import { useEffect } from 'react'
// Bottom sheet: the phone-friendly replacement for expanding cards and modals.
export function Sheet({ title, sub, onClose, children, footer, z = 40 }) {
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o } }, [])
  return (<div className="fixed inset-0 no-print" style={{ zIndex: z }}>
    <div className="absolute inset-0 bg-black/45" onClick={onClose} />
    <div className="sheet absolute inset-x-0 bottom-0 max-w-2xl mx-auto bg-paper rounded-t-3xl flex flex-col max-h-[93vh]">
      <div className="w-10 h-1.5 rounded-full bg-line mx-auto mt-2.5" />
      <div className="px-5 pt-2 pb-3 flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="truncate">{title}</h2>{sub && <p className="text-xs text-slate2 truncate">{sub}</p>}</div>
        <button onClick={onClose} aria-label="Close" className="size-11 -mr-2 -mt-1 grid place-items-center text-2xl text-slate2">×</button>
      </div>
      <div className="px-5 pb-4 overflow-y-auto flex-1">{children}</div>
      {footer && <div className="px-5 pt-3 bg-white border-t border-line" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}>{footer}</div>}
    </div>
  </div>)
}
export const Seg = ({ value, onChange, options }) => (
  <div className="grid gap-1.5 bg-white border border-line rounded-2xl p-1.5" style={{ gridTemplateColumns: `repeat(${options.length},1fr)` }}>
    {options.map(([k, l]) => <button type="button" key={k} onClick={() => onChange(k)} className={`h-11 rounded-xl font-bold text-sm ${value === k ? 'bg-pine text-white' : 'text-slate2'}`}>{l}</button>)}
  </div>)
export const Counter = ({ label, value, min = 0, onChange }) => (
  <div><label className="lbl">{label}</label>
    <div className="flex items-center justify-between bg-white border border-line rounded-2xl p-1.5">
      <button type="button" className="size-12 rounded-xl bg-pine-soft text-pine text-2xl font-bold" onClick={() => onChange(Math.max(min, +value - 1))}>−</button>
      <b className="font-display text-2xl">{value}</b>
      <button type="button" className="size-12 rounded-xl bg-pine-soft text-pine text-2xl font-bold" onClick={() => onChange(+value + 1)}>+</button>
    </div></div>)
