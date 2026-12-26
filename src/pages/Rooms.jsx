import { useState } from 'react'
import { sb, ok, useLive, npr, statusColor, statusBorder } from '../lib.js'
import { Sheet } from '../ui.jsx'
export default function Rooms() {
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
    <button className="btn w-full mb-3" onClick={() => setEdit({ number: '', category: 'Standard', max_occupancy: 2, rate: 1000, under_maintenance: false })}>+ Add room</button>
    <div className="grid grid-cols-2 gap-3">
      {(rooms || []).map(r => (
        <button key={r.id} onClick={() => setEdit(r)} className={`card text-left border-l-[6px] ${statusBorder[r.status]}`}>
          <div className="flex items-center justify-between gap-2"><b className="font-display text-2xl">{r.number}</b>
            <span className={`${statusColor[r.status]} text-white text-[10px] font-bold tracking-wide uppercase leading-none whitespace-nowrap px-2 py-1.5 rounded-full`}>{r.status}</span></div>
          <div className="text-sm text-slate2 mt-2">{r.category}: {r.max_occupancy} guests</div>
          <div className="font-display font-semibold mt-0.5">{npr(r.rate)} <span className="font-sans font-normal text-xs text-slate2">/ night</span></div>
        </button>))}
    </div>
    {edit && <Sheet title={edit.id ? `Room ${edit.number}` : 'New room'} onClose={() => { setEdit(null); setErr('') }}
      footer={<>{err && <p className="text-rhodo text-sm mb-2">{err}</p>}<button className="btn w-full" onClick={save}>Save room</button></>}>
      <label className="lbl !mt-0">Room number</label><input className="inp" value={edit.number} onChange={e => set('number', e.target.value)} />
      <label className="lbl">Category</label><input className="inp" value={edit.category} onChange={e => set('category', e.target.value)} />
      <div className="grid grid-cols-2 gap-3"><div><label className="lbl">Usual guests</label><input className="inp" type="number" min="1" value={edit.max_occupancy} onChange={e => set('max_occupancy', +e.target.value)} /></div>
        <div><label className="lbl">Rate (Rs.)</label><input className="inp" type="number" min="0" value={edit.rate} onChange={e => set('rate', +e.target.value)} /></div></div>
      <label className="flex gap-3 items-center mt-4 p-3 bg-white rounded-2xl border border-line"><input type="checkbox" className="size-6" checked={edit.under_maintenance} onChange={e => set('under_maintenance', e.target.checked)} />Under maintenance</label>
    </Sheet>}
  </>)
}
