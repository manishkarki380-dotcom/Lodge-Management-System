import { useState } from 'react'
import { sb, ok, useLive, npr, fmtDT, todayNPT } from '../lib.js'
const Fig = ({ label, v, note }) => <div className="card"><div className="text-xs text-slate2">{label}</div><div className="text-xl font-bold">{npr(v)}</div>{note && <div className="text-[11px] text-slate2">{note}</div>}</div>
export default function Accounts() {
  const [day, setDay] = useState(todayNPT())
  const month = day.slice(0, 7), last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate()
  const { data } = useLive(async () => {
    const [d, m, out, pay] = await Promise.all([
      ok(sb.rpc('accounts_summary', { p_from: day, p_to: day })),
      ok(sb.rpc('accounts_summary', { p_from: `${month}-01`, p_to: `${month}-${String(last).padStart(2, '0')}` })),
      ok(sb.from('booking_balances').select('bill,paid')),
      ok(sb.from('payments').select('*, bookings(reg_no, guests(full_name))').gte('paid_at', new Date(`${day}T00:00:00+05:45`).toISOString()).lt('paid_at', new Date(new Date(`${day}T00:00:00+05:45`).getTime() + 864e5).toISOString()).order('paid_at'))])
    return { d, m, out: out.reduce((a, r) => a + Math.max(r.bill - r.paid, 0), 0), pay }
  }, ['payments', 'bookings'], [day])
  const csv = () => {
    const rows = [['Time', 'Registration', 'Guest', 'Type', 'Amount'], ...data.pay.map(p => [fmtDT(p.paid_at), p.bookings?.reg_no, p.bookings?.guests?.full_name, p.kind, p.amount])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = `payments-${day}.csv`; a.click()
  }
  return (<>
    <label className="lbl">Date</label><input className="inp" type="date" value={day} onChange={e => setDay(e.target.value)} />
    {data && <>
      <div className="grid grid-cols-2 gap-3 mt-3">
        <Fig label="Advance collected" v={data.d.advance} /><Fig label="Total bills generated" v={data.d.bills} />
        <Fig label="Revenue received" v={data.d.revenue} note="Money actually received, advances included once" /><Fig label="Outstanding balances" v={data.out} note="All guests, all dates" />
      </div>
      <details className="card !p-0 mt-4"><summary className="p-3.5 font-semibold text-pine-dark flex justify-between">This month ({month}) <span className="text-slate2">⌄</span></summary><div className="px-3.5 pb-3.5">
      <div className="grid grid-cols-1 gap-2"><Fig label="Advances" v={data.m.advance} /><Fig label="Bills" v={data.m.bills} /><Fig label="Received" v={data.m.revenue} /></div></div></details>
      <div className="flex justify-between items-center mt-5"><h3 className="font-bold">Payments on {day}</h3><button className="btn btn-ghost" onClick={csv}>Export CSV</button></div>
      {data.pay.map(p => <div key={p.id} className="card mt-2 flex justify-between text-sm"><span>{fmtDT(p.paid_at)}, {p.bookings?.guests?.full_name} ({p.kind})</span><b>{npr(p.amount)}</b></div>)}
    </>}
  </>)
}
