import { useState } from 'react'
import { sb, ok, useLive, fmtDT, npr } from '../lib.js'
export default function Guests() {
  const [q, setQ] = useState('')
  const { data } = useLive(async () => {
    let query = sb.from('guests').select('*, bookings(reg_no,status,check_in_at,checked_out_at,final_bill)').order('created_at', { ascending: false }).limit(50)
    const t = q.trim().replace(/[,()]/g, '')
    if (t) {
      const byReg = await ok(sb.from('bookings').select('guest_id').ilike('reg_no', `%${t}%`))
      const ids = byReg.map(r => r.guest_id)
      query = query.or(`full_name.ilike.%${t}%,doc_number.ilike.%${t}%,phone.ilike.%${t}%${ids.length ? `,id.in.(${ids.join(',')})` : ''}`)
    }
    return ok(query)
  }, ['guests', 'bookings'], [q])
  return (<>
    <input className="inp" placeholder="Search name, document no., phone or registration ID" value={q} onChange={e => setQ(e.target.value)} />
    {(data || []).map(g => (<div key={g.id} className="card mt-3">
      <b>{g.full_name}</b><div className="text-sm text-slate2">{g.doc_type} {g.doc_number}, {g.phone}, {g.address}</div>
      <div className="mt-2 text-sm">{(g.bookings || []).map(b => <div key={b.reg_no}>{b.reg_no}, {fmtDT(b.check_in_at)}, {b.status.replace('_', ' ')}{b.final_bill ? `, ${npr(b.final_bill)}` : ''}</div>)}</div>
    </div>))}
  </>)
}
