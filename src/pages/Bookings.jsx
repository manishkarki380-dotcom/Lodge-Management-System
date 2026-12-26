import { useState } from 'react'
import { sb, ok, useLive, npr, fmtDT, fmtFull, toInput, fromInput, nights, itemsTotal, billOf } from '../lib.js'
import { Sheet, Seg } from '../ui.jsx'
import BillSection from './BillSection.jsx'
import FinalBill from './FinalBill.jsx'
const TABS = [['checked_in', 'Staying'], ['reserved', 'Reserved'], ['checked_out', 'Done'], ['cancelled', 'Cancelled']]
const roomsOf = b => b.booking_rooms.filter(r => r.active).map(r => r.rooms.number)
const paidOf = b => b.payments.reduce((a, p) => a + +p.amount, 0)

export default function Bookings() {
  const [tab, setTab] = useState('checked_in'), [q, setQ] = useState(''), [openId, setOpenId] = useState(null), [billId, setBillId] = useState(null)
  const { data } = useLive(() => ok(sb.from('bookings').select('*, guests(full_name,phone), booking_rooms(active,rate,rooms(number)), payments(amount,kind), booking_items(*)').order('check_in_at', { ascending: false }).limit(300)), ['bookings', 'payments', 'booking_rooms', 'guests', 'booking_items'])
  const { data: catalog } = useLive(() => ok(sb.from('bill_items').select('*').order('name')), ['bill_items'])
  const all = data || [], count = s => all.filter(b => b.status === s).length
  const rows = all.filter(b => b.status === tab).filter(b => {
    const t = q.toLowerCase(); if (!t) return true
    return [b.reg_no, b.guests?.full_name, b.guests?.phone, ...roomsOf(b)].join(' ').toLowerCase().includes(t)
  })
  const open = all.find(b => b.id === openId), bill = all.find(b => b.id === billId)
  return (<>
    <input className="inp" placeholder="Search name, phone or room" value={q} onChange={e => setQ(e.target.value)} />
    <div className="flex gap-2 overflow-x-auto -mx-4 px-4 py-3">
      {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`shrink-0 h-10 px-4 rounded-full text-sm font-bold ${tab === k ? 'bg-pine text-white' : 'bg-white border border-line text-slate2'}`}>{l} <span className="opacity-70">{count(k)}</span></button>)}
    </div>
    {rows.map(b => {
      const rs = roomsOf(b), bal = billOf(b) - paidOf(b)
      return (<button key={b.id} onClick={() => setOpenId(b.id)} className="card w-full text-left mb-2.5 !p-3.5 flex items-center gap-3">
        <span className="size-12 rounded-2xl bg-pine-soft text-pine grid place-items-center font-display font-bold text-lg shrink-0">{rs[0]}{rs.length > 1 && <small className="text-[10px]">+{rs.length - 1}</small>}</span>
        <span className="min-w-0 flex-1"><span className="block font-semibold truncate">{b.guests?.full_name}</span>
          <span className="block text-xs text-slate2 truncate">{b.status === 'reserved' ? 'Arrives' : b.status === 'checked_out' ? 'Left' : 'Out'} {fmtDT(b.status === 'reserved' ? b.check_in_at : b.checked_out_at || b.expected_checkout)}</span></span>
        <span className="text-right shrink-0"><span className={`block font-display font-semibold ${bal > 0 ? 'text-rhodo' : 'text-ok'}`}>{bal > 0 ? npr(bal) : 'Paid'}</span>{bal > 0 && <span className="text-[10px] text-slate2">due</span>}</span>
      </button>)
    })}
    {!rows.length && <p className="text-slate2 text-center mt-10">Nothing here yet.</p>}
    {open && <BookingSheet b={open} catalog={catalog} onClose={() => setOpenId(null)} onBill={() => setBillId(open.id)} />}
    {bill && <FinalBill b={bill} close={() => setBillId(null)} />}
  </>)
}

const Row = ({ k, children }) => <div className="flex justify-between gap-4 py-2.5 border-t border-line first:border-0"><span className="text-slate2 text-sm">{k}</span><span className="text-right font-medium">{children}</span></div>

function BookingSheet({ b, catalog, onClose, onBill }) {
  const [seg, setSeg] = useState('stay'), [flow, setFlow] = useState(null), [more, setMore] = useState(false), [sure, setSure] = useState(false), [err, setErr] = useState('')
  const run = async fn => { try { setErr(''); await fn() } catch (e) { setErr(e.message) } }
  const bill = billOf(b), paid = paidOf(b), bal = bill - paid, rs = roomsOf(b), live = ['reserved', 'checked_in'].includes(b.status)
  const primary = b.status === 'reserved' ? <button className="btn flex-1" onClick={() => run(async () => { await ok(sb.rpc('check_in', { p_booking: b.id })); onClose() })}>Check in</button>
    : b.status === 'checked_in' ? <button className="btn flex-1" onClick={() => setFlow('out')}>Check out</button>
    : <button className="btn flex-1" onClick={onBill}>View final bill</button>
  return (<>
    <Sheet title={b.guests?.full_name} sub={`Room ${rs.join(', ')} · ${b.reg_no}`} onClose={onClose}
      footer={b.status === 'cancelled' ? null : <>
        {err && <p className="text-rhodo text-sm mb-2">{err}</p>}
        {more && <div className="grid gap-2 mb-3">
          {live && <button className="btn btn-ghost" onClick={() => { setMore(false); setFlow('ext') }}>Extend stay</button>}
          {b.status !== 'checked_out' && <button className="btn btn-ghost" onClick={onBill}>View final bill</button>}
          {b.status === 'reserved' && <button className="btn btn-danger" onClick={() => !sure ? setSure(true) : run(async () => { await ok(sb.from('bookings').update({ status: 'cancelled' }).eq('id', b.id)); await ok(sb.from('booking_rooms').update({ active: false }).eq('booking_id', b.id)); onClose() })}>{sure ? 'Tap again to cancel reservation' : 'Cancel reservation'}</button>}
        </div>}
        <div className="flex gap-2">{primary}
          <button className="btn btn-ghost" onClick={() => setFlow('pay')}>Payment</button>
          {(live || b.status === 'checked_out') && <button className="btn btn-ghost !px-4" aria-label="More" onClick={() => { setMore(!more); setSure(false) }}>⋯</button>}
        </div></>}>
      <div className="grid grid-cols-3 gap-2 mb-4 text-center">
        {[['Bill', npr(bill), ''], ['Paid', npr(paid), ''], ['Balance', npr(bal), bal > 0 ? 'text-rhodo' : 'text-ok']].map(([k, v, c]) =>
          <div key={k} className="bg-white border border-line rounded-2xl py-2.5 px-1"><div className="text-[11px] text-slate2">{k}</div><div className={`font-display font-semibold text-[15px] ${c}`}>{v}</div></div>)}
      </div>
      <Seg value={seg} onChange={setSeg} options={[['stay', 'Stay'], ['bill', `Bill${b.booking_items?.length ? ` (${b.booking_items.length})` : ''}`]]} />
      <div className="mt-3">
        {seg === 'stay' ? <div className="card !py-1">
          {b.guests?.phone && <Row k="Phone"><a className="text-pine underline" href={`tel:${b.guests.phone}`}>{b.guests.phone}</a></Row>}
          <Row k="Guests">{b.adults + b.children}{b.children > 0 && ` (${b.children} child)`}</Row>
          <Row k="Check-in">{fmtFull(b.check_in_at)}</Row>
          <Row k={b.status === 'checked_out' ? 'Check-out' : 'Expected out'}>{fmtFull(b.checked_out_at || b.expected_checkout)}</Row>
          {b.destination && <Row k="Going to">{b.destination}</Row>}
          {b.payments.length > 0 && <Row k="Payments">{b.payments.length} recorded</Row>}
        </div> : <BillSection b={b} catalog={catalog} />}
      </div>
    </Sheet>
    {flow === 'pay' && <PaySheet b={b} onClose={() => setFlow(null)} />}
    {flow === 'ext' && <ExtSheet b={b} onClose={() => setFlow(null)} />}
    {flow === 'out' && <OutSheet b={b} paid={paid} rooms={rs} onClose={() => setFlow(null)} onDone={() => { setFlow(null); onClose() }} />}
  </>)
}

function Form({ title, onClose, onSubmit, cta, children }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); try { setErr(''); await onSubmit() } catch (e) { setErr(e.message) } setBusy(false) }
  return <Sheet z={50} title={title} onClose={onClose} footer={<>{err && <p className="text-rhodo text-sm mb-2">{err}</p>}<button className="btn w-full" disabled={busy} onClick={go}>{cta}</button></>}>{children}</Sheet>
}
function PaySheet({ b, onClose }) {
  const [amt, setAmt] = useState(''), due = Math.max(billOf(b) - paidOf(b), 0)
  return <Form title="Record payment" cta="Save payment" onClose={onClose} onSubmit={async () => { if (!(+amt > 0)) throw new Error('Enter the amount received.'); await ok(sb.from('payments').insert({ booking_id: b.id, amount: +amt, kind: 'payment', note: 'Payment recorded' })); onClose() }}>
    <p className="text-sm text-slate2">Balance due <b className="text-ink">{npr(due)}</b></p>
    <label className="lbl">Amount received (Rs.)</label><input className="inp" type="number" min="1" autoFocus value={amt} onChange={e => setAmt(e.target.value)} />
    {due > 0 && <button type="button" className="chip mt-3" onClick={() => setAmt(String(due))}>Full balance {npr(due)}</button>}
  </Form>
}
function ExtSheet({ b, onClose }) {
  const [ext, setExt] = useState(toInput(b.expected_checkout))
  return <Form title="Extend stay" cta="Save new checkout" onClose={onClose} onSubmit={async () => { await ok(sb.rpc('extend_stay', { p_booking: b.id, p_expected: fromInput(ext) })); onClose() }}>
    <label className="lbl !mt-0">New expected checkout (Nepal time)</label><input className="inp" type="datetime-local" value={ext} onChange={e => setExt(e.target.value)} />
  </Form>
}
function OutSheet({ b, paid, rooms, onClose, onDone }) {
  const [final, setFinal] = useState(''), [amt, setAmt] = useState('')
  const roomCharge = b.booking_rooms.filter(r => r.active).reduce((a, r) => a + +r.rate, 0) * nights(b.check_in_at, new Date())
  const items = itemsTotal(b.booking_items), auto = roomCharge + items, fb = final === '' ? auto : +final
  return <Form title={`Check out · Room ${rooms.join(', ')}`} cta="Confirm checkout" onClose={onClose}
    onSubmit={async () => { await ok(sb.rpc('check_out', { p_booking: b.id, p_final_bill: fb, p_payment: amt === '' ? Math.max(fb - paid, 0) : +amt })); onDone() }}>
    <div className="card !p-3 text-sm"><div className="flex justify-between"><span className="text-slate2">Room charges</span><b>{npr(roomCharge)}</b></div>
      <div className="flex justify-between mt-1"><span className="text-slate2">Items</span><b>{npr(items)}</b></div>
      <div className="flex justify-between mt-2 pt-2 border-t border-line"><span>Calculated total</span><b>{npr(auto)}</b></div></div>
    <label className="lbl">Final bill (Rs.), change if needed</label><input className="inp" type="number" min="0" placeholder={auto} value={final} onChange={e => setFinal(e.target.value)} />
    <p className="mt-3 text-sm">Already paid {npr(paid)} · <b>Remaining {npr(fb - paid)}</b></p>
    <label className="lbl">Collect now (Rs.)</label><input className="inp" type="number" min="0" placeholder={Math.max(fb - paid, 0)} value={amt} onChange={e => setAmt(e.target.value)} />
  </Form>
}
