import { useState } from 'react'
import { sb, ok, useLive, npr, statusColor, statusBorder } from '../lib.js'
export default function Rooms({ profile }) {
  const { data: rooms } = useLive(() => ok(sb.from('room_status').select('*').order('number')), ['rooms', 'bookings', 'booking_rooms'])
  const [edit, setEdit] = useState(null), [err, setErr] = useState('')
  const save = async () => {
    const { id, status, ...row } = edit
    const r = id ? await sb.from('rooms').update(row).eq('id', id) : await sb.from('rooms').insert(row)
    if (r.error) return setErr(r.error.message)
    setEdit(null); setErr('')
  }
  const set = (k, v) => setEdit({ ...edit, [k]: v })
  return (<>
    <div className="flex justify-between items-center mb-3"><h2>All rooms</h2>
      <button className="btn" onClick={() => setEdit({ number: '', category: 'Standard', max_occupancy: 2, rate: 1000, under_maintenance: false })}>Add room</button></div>
    <div className="grid grid-cols-2 gap-3">
      {(rooms || []).map(r => (
        <button key={r.id} onClick={() => setEdit(r)} className={`card text-left border-l-[6px] ${statusBorder[r.status]}`}>
          <div className="flex items-center justify-between gap-2"><b className="font-display text-2xl">{r.number}</b>
            <span className={`${statusColor[r.status]} text-white text-[11px] font-bold tracking-wide uppercase leading-none whitespace-nowrap px-2.5 py-1.5 rounded-full`}>{r.status}</span></div>
          <div className="text-sm text-slate2 mt-2">{r.category}: {r.max_occupancy} guests</div><div className="font-display font-semibold mt-0.5">{npr(r.rate)} <span className="font-sans font-normal text-xs text-slate2">/ night</span></div>
        </button>))}
    </div>
    {edit && <div className="fixed inset-0 bg-black/40 z-20 flex items-end"><div className="bg-paper w-full max-w-2xl mx-auto p-4 rounded-t-2xl">
      <h3 className="font-bold">{edit.id ? `Edit room ${edit.number}` : 'New room'}</h3>
      <label className="lbl">Room number</label><input className="inp" value={edit.number} onChange={e => set('number', e.target.value)} />
      <label className="lbl">Category</label><input className="inp" value={edit.category} onChange={e => set('category', e.target.value)} />
      <div className="grid grid-cols-2 gap-3"><div><label className="lbl">Usual guests</label><input className="inp" type="number" min="1" value={edit.max_occupancy} onChange={e => set('max_occupancy', +e.target.value)} /></div>
        <div><label className="lbl">Rate (Rs.)</label><input className="inp" type="number" min="0" value={edit.rate} onChange={e => set('rate', +e.target.value)} /></div></div>
      <label className="flex gap-2 items-center mt-3"><input type="checkbox" className="size-5" checked={edit.under_maintenance} onChange={e => set('under_maintenance', e.target.checked)} />Under maintenance</label>
      {err && <p className="text-rhodo mt-2">{err}</p>}
      <div className="flex gap-3 mt-4"><button className="btn flex-1" onClick={save}>Save room</button><button className="btn btn-ghost" onClick={() => { setEdit(null); setErr('') }}>Cancel</button></div>
    </div></div>}
  </>)
}
