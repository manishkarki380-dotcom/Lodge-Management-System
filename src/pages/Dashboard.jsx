import { sb, ok, useLive, npr, todayNPT, statusColor } from '../lib.js'
const Stat = ({ label, value }) => <div className="card"><div className="text-xs text-slate2">{label}</div><div className="text-xl font-bold">{value}</div></div>
export default function Dashboard() {
  const { data: s, error } = useLive(() => ok(sb.rpc('dashboard_stats', { p_day: todayNPT() })), ['rooms', 'bookings', 'booking_rooms', 'payments'])
  const { data: rooms } = useLive(() => ok(sb.from('room_status').select('*').order('number')), ['rooms', 'bookings', 'booking_rooms'])
  if (error) return <p className="text-rhodo">{error}</p>
  if (!s) return <p>Loading…</p>
  const a = s.accounts
  return (<>
    <div className="grid grid-cols-2 gap-3">
      <Stat label="Total rooms" value={s.total_rooms} /><Stat label="Available" value={s.available} />
      <Stat label="Occupied" value={s.occupied} /><Stat label="Reserved" value={s.reserved} />
      <Stat label="Guests staying" value={s.guests_staying} /><Stat label="Check-ins today" value={s.checkins_today} />
      <Stat label="Checkouts today" value={s.checkouts_today} /><Stat label="Outstanding balances" value={npr(s.outstanding)} />
      <Stat label="Advance collected today" value={npr(a.advance)} /><Stat label="Bills generated today" value={npr(a.bills)} />
      <div className="col-span-2"><Stat label="Revenue received today (includes advances)" value={npr(a.revenue)} /></div>
    </div>
    <h2 className="font-bold mt-6 mb-2">Room occupancy</h2>
    <div className="grid grid-cols-4 gap-2">
      {(rooms || []).map(r => <div key={r.id} className={`${statusColor[r.status]} text-white rounded-lg p-2 text-center`}>
        <div className="font-bold">{r.number}</div><div className="text-[10px] capitalize">{r.status}</div></div>)}
    </div>
  </>)
}
