import { sb, ok, useLive, npr, todayNPT, roomTone, TZ } from '../lib.js'
import { Icon, Peaks } from '../icons.jsx'
const tones = { ok: 'bg-ok-soft text-ok', rhodo: 'bg-rhodo-soft text-rhodo', gold: 'bg-gold-soft text-[#8a6417]', pine: 'bg-pine-soft text-pine' }
const Tile = ({ icon, label, value, tone = 'pine' }) => (
  <div className="card flex items-center gap-3 !p-3">
    <span className={`size-11 rounded-2xl grid place-items-center shrink-0 ${tones[tone]}`}><Icon n={icon} /></span>
    <div className="min-w-0"><div className="font-display text-xl font-semibold leading-none truncate">{value}</div><div className="text-[11px] text-slate2 mt-1 truncate">{label}</div></div>
  </div>)
function Ring({ value, total }) {
  const pct = total ? value / total : 0, r = 36, c = 2 * Math.PI * r
  return (<div className="relative size-24 shrink-0">
    <svg viewBox="0 0 90 90" className="-rotate-90"><circle cx="45" cy="45" r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="9" />
      <circle cx="45" cy="45" r={r} fill="none" stroke="#C8963E" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} /></svg>
    <div className="absolute inset-0 grid place-items-center text-center leading-tight"><div><div className="font-display text-xl font-semibold">{value}/{total}</div><div className="text-[10px] text-white/70">occupied</div></div></div>
  </div>)
}
export default function Dashboard({ go }) {
  const { data: s, error } = useLive(() => ok(sb.rpc('dashboard_stats', { p_day: todayNPT() })), ['rooms', 'bookings', 'booking_rooms', 'payments', 'booking_items'])
  const { data: rooms } = useLive(() => ok(sb.from('room_status').select('*').order('number')), ['rooms', 'bookings', 'booking_rooms'])
  if (error) return <p className="text-rhodo">{error}</p>
  if (!s) return <p className="text-slate2">Loading…</p>
  const a = s.accounts, date = new Date().toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })
  return (<div className="space-y-4">
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pine to-pine-dark text-white p-5">
      <Peaks className="absolute bottom-0 inset-x-0 w-full h-14 text-white/[.07]" />
      <div className="relative flex items-center justify-between gap-3">
        <div><p className="text-white/70 text-sm">{date}</p>
          <p className="text-[11px] uppercase tracking-widest text-gold font-bold mt-3">Received today</p>
          <p className="font-display text-[2rem] font-semibold leading-tight">{npr(a.revenue)}</p></div>
        <Ring value={s.occupied} total={s.total_rooms} />
      </div>
    </section>
    <button className="btn w-full" onClick={() => go('reg')}>+ Register a guest</button>
    <div className="grid grid-cols-2 gap-3">
      <Tile icon="check" label="Rooms free" value={s.available} tone="ok" />
      <Tile icon="guests" label="Guests staying" value={s.guests_staying} />
      <Tile icon="in" label="Check-ins today" value={s.checkins_today} />
      <Tile icon="out" label="Checkouts today" value={s.checkouts_today} />
    </div>
    <button className="card w-full flex items-center justify-between !p-3.5 text-left" onClick={() => go('acc')}>
      <span className="flex items-center gap-3"><span className={`size-11 rounded-2xl grid place-items-center ${tones.rhodo}`}><Icon n="alert" /></span>
        <span><span className="block text-xs text-slate2">Outstanding balances</span><b className="font-display text-xl">{npr(s.outstanding)}</b></span></span>
      <span className="text-slate2 text-xl">›</span>
    </button>
    <details className="card !p-0">
      <summary className="p-3.5 flex justify-between font-semibold text-pine-dark">More today <span className="text-slate2">⌄</span></summary>
      <div className="px-3.5 pb-3.5 grid grid-cols-2 gap-2 text-sm">
        <div className="bg-paper rounded-xl p-3"><div className="text-xs text-slate2">Advance collected</div><b>{npr(a.advance)}</b></div>
        <div className="bg-paper rounded-xl p-3"><div className="text-xs text-slate2">Bills generated</div><b>{npr(a.bills)}</b></div>
        <div className="bg-paper rounded-xl p-3"><div className="text-xs text-slate2">Reserved rooms</div><b>{s.reserved}</b></div>
        <div className="bg-paper rounded-xl p-3"><div className="text-xs text-slate2">Total rooms</div><b>{s.total_rooms}</b></div>
      </div>
    </details>
    <section>
      <h2 className="mb-2.5">Rooms</h2>
      {!rooms?.length && <p className="text-slate2 text-sm">No rooms yet. Add them on the Rooms tab.</p>}
      <div className="grid grid-cols-3 gap-2.5">
        {(rooms || []).map(r => <div key={r.id} className={`rounded-2xl p-3 ${roomTone[r.status]}`}>
          <div className="font-display text-2xl font-semibold leading-none">{r.number}</div>
          <div className="text-[10px] font-bold uppercase tracking-wide mt-1.5">{r.status}</div></div>)}
      </div>
    </section>
  </div>)
}
