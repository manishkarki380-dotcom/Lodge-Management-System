import { useState } from 'react'
import { sb, ok, useLive, npr, fmtDT, toInput, fromInput, nights } from '../lib.js'
const TABS = [['checked_in', 'Staying'], ['reserved', 'Reserved'], ['checked_out', 'Checked out'], ['cancelled', 'Cancelled']]
export default function Bookings() {
  const [tab, setTab] = useState('checked_in'), [q, setQ] = useState(''), [open, setOpen] = useState(null), [msg, setMsg] = useState('')
  const { data } = useLive(() => ok(sb.from('bookings').select('*, guests(full_name,phone), booking_rooms(active,rate,rooms(number)), payments(amount,kind)').order('check_in_at', { ascending: false }).limit(300)), ['bookings', 'payments', 'booking_rooms', 'guests'])
  const rows = (data || []).filter(b => b.status === tab).filter(b => {
    const t = q.toLowerCase(); if (!t) return true
    return [b.reg_no, b.guests?.full_name, b.guests?.phone, ...b.booking_rooms.map(r => r.rooms.number)].join(' ').toLowerCase().includes(t)
  })
  const run = async fn => { try { setMsg(''); await fn() } catch (e) { setMsg(e.message) } }
  return (<>
    <input className="inp" placeholder="Search name, phone, room or registration ID" value={q} onChange={e => setQ(e.target.value)} />
    <div className="grid grid-cols-4 gap-1 my-3">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`py-2 rounded-lg text-xs font-semibold ${tab === k ? 'bg-pine text-white' : 'bg-white border border-line'}`}>{l}</button>)}</div>
    {msg && <p className="text-rhodo mb-2">{msg}</p>}
    {rows.map(b => {
      const rooms = b.booking_rooms.filter(r => r.active).map(r => r.rooms.number).join(', ')
      const paid = b.payments.reduce((a, p) => a + +p.amount, 0)
      const bill = b.status === 'checked_out' ? +b.final_bill : +b.estimated_bill
      return (<div key={b.id} className="card mb-3">
        <button className="w-full text-left" onClick={() => setOpen(open === b.id ? null : b.id)}>
          <div className="flex justify-between"><b className="font-display text-lg">{b.guests?.full_name}</b><span className="chip">Room {rooms}</span></div>
          <div className="text-xs text-slate2">{b.reg_no}, in {fmtDT(b.check_in_at)}, out {fmtDT(b.checked_out_at || b.expected_checkout)}</div>
          <div className="text-sm mt-1">Bill {npr(bill)}, paid {npr(paid)}, <b className={bill - paid > 0 ? 'text-rhodo' : 'text-ok'}>balance {npr(bill - paid)}</b></div>
        </button>
        {open === b.id && <Actions b={b} bill={bill} paid={paid} rooms={rooms} run={run} done={() => setOpen(null)} />}
      </div>)
    })}
    {!rows.length && <p className="text-slate2 text-center mt-8">Nothing here yet.</p>}
  </>)
}
function Actions({ b, bill, paid, rooms, run, done }) {
  const [mode, setMode] = useState(null), [amt, setAmt] = useState(''), [final, setFinal] = useState(''), [ext, setExt] = useState(toInput(b.expected_checkout))
  const autoBill = b.booking_rooms.filter(r => r.active).reduce((a, r) => a + +r.rate, 0) * nights(b.check_in_at, new Date())
  const fb = final === '' ? autoBill : +final
  return (<div className="mt-3 pt-3 border-t border-line">
    <div className="flex flex-wrap gap-2">
      {b.status === 'reserved' && <button className="btn" onClick={() => run(async () => { await ok(sb.rpc('check_in', { p_booking: b.id })); done() })}>Check in</button>}
      {b.status === 'reserved' && <button className="btn btn-danger" onClick={() => run(async () => { await ok(sb.from('bookings').update({ status: 'cancelled' }).eq('id', b.id)); await ok(sb.from('booking_rooms').update({ active: false }).eq('booking_id', b.id)); done() })}>Cancel</button>}
      {b.status === 'checked_in' && <button className="btn" onClick={() => setMode('out')}>Check out</button>}
      {['checked_in', 'reserved'].includes(b.status) && <button className="btn btn-ghost" onClick={() => setMode('ext')}>Extend stay</button>}
      {b.status !== 'cancelled' && <button className="btn btn-ghost" onClick={() => setMode('pay')}>Record payment</button>}
      {b.status === 'checked_out' && <button className="btn btn-ghost" onClick={() => setMode('bill')}>Print bill</button>}
    </div>
    {mode === 'pay' && <div className="mt-3"><label className="lbl">Amount received (Rs.)</label><input className="inp" type="number" min="1" value={amt} onChange={e => setAmt(e.target.value)} />
      <button className="btn w-full mt-2" onClick={() => run(async () => { await ok(sb.from('payments').insert({ booking_id: b.id, amount: +amt, kind: 'payment', note: 'Payment recorded' })); setMode(null); setAmt('') })}>Save payment</button></div>}
    {mode === 'ext' && <div className="mt-3"><label className="lbl">New expected checkout (Nepal time)</label><input className="inp" type="datetime-local" value={ext} onChange={e => setExt(e.target.value)} />
      <button className="btn w-full mt-2" onClick={() => run(async () => { await ok(sb.rpc('extend_stay', { p_booking: b.id, p_expected: fromInput(ext) })); setMode(null) })}>Save new checkout</button></div>}
    {mode === 'out' && <div className="mt-3">
      <p className="text-sm">Stay since {fmtDT(b.check_in_at)}, rooms {rooms}. Calculated charge: <b>{npr(autoBill)}</b></p>
      <label className="lbl">Final bill (Rs.), change if needed</label><input className="inp" type="number" min="0" placeholder={autoBill} value={final} onChange={e => setFinal(e.target.value)} />
      <p className="mt-2">Advance and payments so far {npr(paid)}. <b>Remaining {npr(fb - paid)}</b></p>
      <label className="lbl">Collect now (Rs.)</label><input className="inp" type="number" min="0" value={amt} placeholder={Math.max(fb - paid, 0)} onChange={e => setAmt(e.target.value)} />
      <button className="btn w-full mt-2" onClick={() => run(async () => { await ok(sb.rpc('check_out', { p_booking: b.id, p_final_bill: fb, p_payment: amt === '' ? Math.max(fb - paid, 0) : +amt })); setMode(null); done() })}>Confirm checkout</button></div>}
    {mode === 'bill' && <Receipt b={b} bill={bill} paid={paid} rooms={rooms} close={() => setMode(null)} />}
  </div>)
}
function Receipt({ b, bill, paid, rooms, close }) {
  return (<div className="fixed inset-0 bg-white z-30 overflow-auto p-5 receipt-wrap">
    <div className="receipt" style={{ display: 'block' }}>
      <h2 className="text-xl font-bold">Himalayan Hotel & Lodge</h2><p>Basantapur, Terhathum</p><hr className="my-2" />
      <p>Bill no: {b.reg_no}</p><p>Guest: {b.guests?.full_name}</p><p>Rooms: {rooms}</p>
      <p>Check-in: {fmtDT(b.check_in_at)}</p><p>Check-out: {fmtDT(b.checked_out_at)}</p><hr className="my-2" />
      <p>Total bill: <b>{npr(bill)}</b></p><p>Received: {npr(paid)}</p><p>Balance due: <b>{npr(bill - paid)}</b></p><p className="mt-4">Thank you for staying with us.</p>
    </div>
    <div className="no-print flex gap-3 mt-6"><button className="btn flex-1" onClick={() => window.print()}>Print or save as PDF</button><button className="btn btn-ghost" onClick={close}>Close</button></div>
  </div>)
}
