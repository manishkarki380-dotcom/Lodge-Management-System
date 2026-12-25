import { useState } from 'react'
import { sb, ok, npr, itemsTotal, roomLines, billOf } from '../lib.js'

function ItemRow({ it, editable, go }) {
  const [p, setP] = useState(it.unit_price), [q, setQ] = useState(it.quantity)
  const save = () => {
    if (+p === +it.unit_price && +q === +it.quantity) return
    if (p === '' || +p < 0 || !(+q > 0)) { setP(it.unit_price); setQ(it.quantity); return }
    go(() => ok(sb.from('booking_items').update({ unit_price: +p, quantity: Math.round(+q) }).eq('id', it.id)))
  }
  return (<div className="py-2.5 border-t border-line">
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0"><span className="font-semibold">{it.item_name}</span>{it.guest_label && <span className="chip ml-2">{it.guest_label}</span>}</div>
      <b className="font-display shrink-0">{npr(it.unit_price * it.quantity)}</b>
    </div>
    {editable ? (
      <div className="flex items-center gap-2 mt-1.5">
        <span className="text-xs text-slate2">Rs.</span>
        <input className="inp !min-h-10 !w-24" type="number" min="0" value={p} onChange={e => setP(e.target.value)} onBlur={save} />
        <span className="text-slate2">×</span>
        <input className="inp !min-h-10 !w-16" type="number" min="1" value={q} onChange={e => setQ(e.target.value)} onBlur={save} />
        <button className="ml-auto text-rhodo text-sm font-bold px-2 py-2" onClick={() => go(() => ok(sb.from('booking_items').delete().eq('id', it.id)))}>Remove</button>
      </div>
    ) : <div className="text-xs text-slate2">{npr(it.unit_price)} × {it.quantity}</div>}
  </div>)
}

export default function BillSection({ b, catalog }) {
  const editable = ['reserved', 'checked_in'].includes(b.status)
  const items = [...(b.booking_items || [])].sort((x, y) => new Date(x.added_at) - new Date(y.added_at))
  const [sel, setSel] = useState(''), [price, setPrice] = useState(''), [qty, setQty] = useState(1), [label, setLabel] = useState('')
  const [adding, setAdding] = useState(false), [nn, setNn] = useState(''), [np, setNp] = useState(''), [extra, setExtra] = useState(null), [err, setErr] = useState('')
  const go = async fn => { try { setErr(''); await fn() } catch (e) { setErr(e.message) } }
  const find = id => (catalog || []).find(x => x.id === id) || (extra?.id === id ? extra : null)
  const pick = id => { setSel(id); const c = find(id); setPrice(c ? String(c.default_price) : '') }
  const itemsSum = itemsTotal(items)
  const rooms = roomLines(b, b.checked_out_at || b.expected_checkout)
  const roomCharges = b.status === 'checked_out' ? Number(b.final_bill || 0) - itemsSum : Number(b.estimated_bill)

  const add = () => go(async () => {
    const c = find(sel); if (!c) throw new Error('Choose an item first.')
    if (price === '' || +price < 0) throw new Error('Enter a price.')
    if (!(+qty > 0)) throw new Error('Quantity must be at least 1.')
    await ok(sb.from('booking_items').insert({ booking_id: b.id, item_id: c.id, item_name: c.name, unit_price: +price, quantity: Math.round(+qty), guest_label: label.trim() || null }))
    setQty(1); setLabel('')
  })
  const saveNew = () => go(async () => {
    if (!nn.trim()) throw new Error('Enter an item name.')
    const d = await ok(sb.from('bill_items').insert({ name: nn.trim(), default_price: +np || 0 }).select().single())
    setExtra(d); setSel(d.id); setPrice(String(d.default_price)); setAdding(false); setNn(''); setNp('')
  })

  return (<div className="mt-4 rounded-2xl bg-paper border border-line p-3.5">
    <h3>Bill</h3>
    <div className="mt-2 flex items-start justify-between gap-2">
      <div><div className="font-semibold">Room charges{b.status !== 'checked_out' && <span className="text-xs font-normal text-slate2"> (estimate)</span>}</div>
        <div className="text-xs text-slate2">{rooms.map(r => `Room ${r.room}: ${npr(r.rate)} × ${r.nights} night${r.nights > 1 ? 's' : ''}`).join(' · ')}</div></div>
      <b className="font-display shrink-0">{npr(roomCharges)}</b>
    </div>
    <div className="mt-2">{items.map(it => <ItemRow key={it.id} it={it} editable={editable} go={go} />)}
      {!items.length && <p className="text-sm text-slate2 py-2 border-t border-line">No extra items yet.</p>}</div>

    {editable && <div className="mt-2 pt-3 border-t border-line">
      <label className="lbl !mt-0">Add item</label>
      <div className="flex gap-2">
        <select className="inp" value={sel} onChange={e => pick(e.target.value)}>
          <option value="">Choose from saved items…</option>
          {[...(catalog || []), ...(extra && !(catalog || []).some(c => c.id === extra.id) ? [extra] : [])].map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="button" className="btn btn-ghost !px-3 shrink-0" onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'New'}</button>
      </div>
      {adding && <div className="mt-2 p-3 rounded-xl bg-white border border-line">
        <p className="text-xs text-slate2">Saved once, reused on any booking. The price is only a starting point.</p>
        <input className="inp mt-2" placeholder="Item name (e.g. Dal bhat, Laundry)" value={nn} onChange={e => setNn(e.target.value)} />
        <input className="inp mt-2" type="number" min="0" placeholder="Starting price (Rs.)" value={np} onChange={e => setNp(e.target.value)} />
        <button type="button" className="btn w-full mt-2" onClick={saveNew}>Save to item list</button></div>}
      {sel && <div className="mt-2 grid grid-cols-5 gap-2">
        <div className="col-span-3"><label className="lbl !mt-1">Price today (Rs.)</label><input className="inp" type="number" min="0" value={price} onChange={e => setPrice(e.target.value)} /></div>
        <div className="col-span-2"><label className="lbl !mt-1">Qty</label><input className="inp" type="number" min="1" value={qty} onChange={e => setQty(e.target.value)} /></div>
        <div className="col-span-5"><label className="lbl !mt-1">For which guest (optional)</label><input className="inp" placeholder="e.g. Ram, Group A" value={label} onChange={e => setLabel(e.target.value)} /></div>
        <button type="button" className="btn col-span-5" onClick={add}>Add to bill</button></div>}
      {err && <p className="text-rhodo text-sm mt-2">{err}</p>}
    </div>}
    {!editable && err && <p className="text-rhodo text-sm mt-2">{err}</p>}

    <div className="flex items-center justify-between mt-3 pt-3 border-t-2 border-pine/20">
      <span className="font-bold text-pine-dark">Total bill</span><b className="font-display text-2xl text-pine-dark">{npr(billOf(b))}</b>
    </div>
  </div>)
}
