import { useState } from 'react'
import { sb, ok, useLive, npr, toInput, nights } from '../lib.js'
import { readText, parseText } from '../scan.js'
const DOCS = ['Citizenship', 'Driving License', 'NID', 'Passport', 'Other']
// Postgres returns ranges like ["2026-12-19 08:06:00+00","2026-12-20 08:06:00+00")
const parseRange = s => {
  const m = String(s).match(/[\[(]"?([^",]+)"?,\s*"?([^")\]]+)"?[)\]]/); if (!m) return null
  const d = x => new Date(x.trim().replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')); return [d(m[1]), d(m[2])]
}
export default function Register({ go }) {
  const [f, setF] = useState({ full_name: '', doc_type: 'Citizenship', doc_number: '', address: '', phone: '', nationality: 'Nepali', destination: '',
    adults: 1, children: 0, occupancy_type: 'Double', mode: 'checked_in', arrival: toInput(new Date()), expected: toInput(Date.now() + 864e5), advance: '', estimated: '' })
  const [photo, setPhoto] = useState(null), [picked, setPicked] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [scan, setScan] = useState(''), [scanning, setScanning] = useState(false)
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const arr = f.mode === 'checked_in' ? new Date() : new Date(f.arrival + ':00+05:45')
  const exp = new Date(f.expected + ':00+05:45')
  const datesOk = !isNaN(arr) && !isNaN(exp) && exp > arr
  const { data: rooms, error: roomErr } = useLive(async () => {
    const all = await ok(sb.from('rooms').select('*').eq('under_maintenance', false).order('number'))
    const taken = datesOk ? await ok(sb.from('booking_rooms').select('room_id, during').eq('active', true)) : []
    const used = new Set(taken.filter(t => { const r = parseRange(t.during); return r && r[0] < exp && arr < r[1] }).map(t => t.room_id))
    return all.map(r => ({ ...r, busy: used.has(r.id) }))
  }, ['rooms', 'booking_rooms'], [f.mode, f.arrival, f.expected])
  const chosen = (rooms || []).filter(r => picked.includes(r.id))
  const cap = chosen.reduce((a, r) => a + r.max_occupancy, 0)
  const autoEst = datesOk ? chosen.reduce((a, r) => a + r.rate, 0) * nights(arr, exp) : 0
  const est = f.estimated === '' ? autoEst : +f.estimated
  const runOCR = async () => {
    if (!photo) return setScan('Take or choose the document photo first.')
    setScanning(true); setScan('Reading text. The first time it downloads language data…')
    try {
      const found = parseText(await readText(photo, p => setScan(`Reading text… ${p}%`)))
      const keys = Object.keys(found).filter(k => found[k])
      if (!keys.length) setScan('Nothing usable found. Try a closer, brighter photo or type the details.')
      else { setF(p => ({ ...p, ...found })); setScan(`Filled: ${keys.join(', ').replace(/_/g, ' ')}. Check each against the document before saving.`) }
    } catch (e) { setScan('Scan failed: ' + e.message) }
    setScanning(false)
  }
  const submit = async e => {
    e.preventDefault(); setErr('')
    if (!datesOk) return setErr('Checkout must be after check-in.')
    if (!picked.length) return setErr('Choose at least one room.')
    setBusy(true)
    try {
      let path = null
      if (photo) { path = `${crypto.randomUUID()}.jpg`; const u = await sb.storage.from('documents').upload(path, photo); if (u.error) throw u.error }
      await ok(sb.rpc('create_booking', {
        p_guest: { full_name: f.full_name, doc_type: f.doc_type, doc_number: f.doc_number, doc_photo_path: path, address: f.address, phone: f.phone, nationality: f.nationality },
        p_room_ids: picked, p_adults: +f.adults, p_children: +f.children, p_destination: f.destination, p_occupancy: f.occupancy_type,
        p_arrival: arr.toISOString(), p_expected: exp.toISOString(), p_status: f.mode, p_advance: +f.advance || 0, p_estimated: est }))
      go('book')
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const field = (k, label, p = {}) => <div><label className="lbl">{label}</label><input className="inp" value={f[k]} onChange={e => set(k, e.target.value)} {...p} /></div>
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-1.5 bg-white border border-line rounded-2xl p-1.5">
        {[['checked_in', 'Walk-in'], ['reserved', 'Reservation']].map(([m, l]) =>
          <button type="button" key={m} onClick={() => set('mode', m)} className={`h-11 rounded-xl font-bold ${f.mode === m ? 'bg-pine text-white' : 'text-slate2'}`}>{l}</button>)}
      </div>
      <section className="card">
        <h3>Guest</h3>
        {field('full_name', 'Full name', { required: true })}
        <label className="lbl">Document</label>
        <div className="grid grid-cols-2 gap-3">
          <select className="inp" value={f.doc_type} onChange={e => set('doc_type', e.target.value)}>{DOCS.map(d => <option key={d}>{d}</option>)}</select>
          <input className="inp" placeholder="Number" value={f.doc_number} onChange={e => set('doc_number', e.target.value)} />
        </div>
        <label className="lbl">Document photo</label>
        <input type="file" accept="image/*" capture="environment" className="inp pt-3" onChange={e => { setPhoto(e.target.files[0] || null); setScan('') }} />
        <button type="button" className="btn btn-ghost w-full mt-2" disabled={!photo || scanning} onClick={runOCR}>Read details from photo</button>
        {scan && <p className="text-sm mt-2 p-3 rounded-xl bg-gold-soft">{scan}</p>}
        {field('address', 'Address')}{field('phone', 'Contact number', { type: 'tel' })}{field('nationality', 'Nationality (optional)')}
      </section>
      <section className="card">
        <h3>Stay</h3>
        {field('destination', 'Destination')}
        <div className="grid grid-cols-2 gap-3">{field('adults', 'Adults', { type: 'number', min: 1 })}{field('children', 'Children', { type: 'number', min: 0 })}</div>
        <label className="lbl">Occupancy type</label>
        <select className="inp" value={f.occupancy_type} onChange={e => set('occupancy_type', e.target.value)}>{['Single', 'Double', 'Family', 'Group'].map(d => <option key={d}>{d}</option>)}</select>
        {f.mode === 'reserved' && field('arrival', 'Arrival (Nepal time)', { type: 'datetime-local' })}
        {field('expected', 'Expected checkout (Nepal time)', { type: 'datetime-local' })}
      </section>
      <section className="card">
        <h3>Rooms</h3>
        <p className="text-xs text-slate2 mt-1">Showing availability for the dates above.</p>
        {roomErr && <p className="text-rhodo text-sm mt-2">Could not load rooms: {roomErr}</p>}
        {rooms && !rooms.length && <p className="text-sm mt-3 p-3 rounded-xl bg-gold-soft">No rooms yet. Add them on the Rooms tab first.</p>}
        {picked.length > 0 && +f.adults + +f.children > cap && <p className="text-sm mt-3 p-3 rounded-xl bg-gold-soft">That is more than the usual {cap} guests for these rooms. You can still save.</p>}
        <div className="grid grid-cols-3 gap-2.5 mt-3">{(rooms || []).map(r => (
          <button type="button" key={r.id} disabled={r.busy} onClick={() => setPicked(p => p.includes(r.id) ? p.filter(x => x !== r.id) : [...p, r.id])}
            className={`rounded-2xl p-3 text-left border-2 transition ${picked.includes(r.id) ? 'bg-pine text-white border-pine' : r.busy ? 'bg-line/50 border-transparent text-slate2' : 'bg-white border-line'}`}>
            <div className="font-display text-xl font-semibold leading-none">{r.number}</div>
            <div className="text-[11px] mt-1 opacity-80">{r.busy ? 'Booked' : `${npr(r.rate)} · ${r.max_occupancy} guests`}</div></button>))}</div>
      </section>
      <section className="card">
        <h3>Payment</h3>
        <div className="grid grid-cols-2 gap-3">
          {field('advance', 'Advance (Rs.)', { type: 'number', min: 0 })}
          <div><label className="lbl">Estimated bill</label><input className="inp" type="number" min="0" placeholder={autoEst} value={f.estimated} onChange={e => set('estimated', e.target.value)} /></div>
        </div>
        <div className="flex justify-between items-center mt-4 p-3 rounded-xl bg-pine-soft"><span className="text-sm text-pine">Balance after advance</span><b className="font-display text-xl text-pine-dark">{npr(est - (+f.advance || 0))}</b></div>
      </section>
      {err && <p className="text-rhodo p-3 rounded-xl bg-rhodo-soft">{err}</p>}
      <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : f.mode === 'checked_in' ? 'Confirm and check in' : 'Confirm reservation'}</button>
    </form>)
}
