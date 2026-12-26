import { useState } from 'react'
import { sb, ok, useLive, npr, toInput, nights, fmtDT } from '../lib.js'
import { readText, parseText } from '../scan.js'
import { Seg, Counter } from '../ui.jsx'
const DOCS = ['Citizenship', 'Driving License', 'NID', 'Passport', 'Other']
// Postgres returns ranges like ["2026-12-19 08:06:00+00","2026-12-20 08:06:00+00")
const parseRange = s => {
  const m = String(s).match(/[\[(]"?([^",]+)"?,\s*"?([^")\]]+)"?[)\]]/); if (!m) return null
  const d = x => new Date(x.trim().replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')); return [d(m[1]), d(m[2])]
}
const STEPS = ['Guest', 'Stay', 'Pay']
export default function Register({ go }) {
  const [step, setStep] = useState(0)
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
  const stayNights = n => { const base = isNaN(arr) ? new Date() : arr; set('expected', toInput(base.getTime() + n * 864e5)) }

  const runOCR = async () => {
    if (!photo) return setScan('Take or choose the document photo first.')
    setScanning(true); setScan('Reading text. The first time it downloads language data…')
    try {
      const found = parseText(await readText(photo, p => setScan(`Reading text… ${p}%`)))
      const keys = Object.keys(found).filter(k => found[k])
      if (!keys.length) setScan('Nothing usable found. Try a closer, brighter photo or type the details.')
      else { setF(p => ({ ...p, ...found })); setScan(`Filled: ${keys.join(', ').replace(/_/g, ' ')}. Check each against the document.`) }
    } catch (e) { setScan('Scan failed: ' + e.message) }
    setScanning(false)
  }
  const next = () => {
    setErr('')
    if (step === 0 && !f.full_name.trim()) return setErr('Enter the guest name.')
    if (step === 1) { if (!datesOk) return setErr('Checkout must be after check-in.'); if (!picked.length) return setErr('Choose at least one room.') }
    setStep(step + 1); window.scrollTo({ top: 0 })
  }
  const submit = async () => {
    setErr(''); setBusy(true)
    try {
      let path = null
      if (photo) { path = `${crypto.randomUUID()}.jpg`; const u = await sb.storage.from('documents').upload(path, photo); if (u.error) throw u.error }
      await ok(sb.rpc('create_booking', {
        p_guest: { full_name: f.full_name.trim(), doc_type: f.doc_type, doc_number: f.doc_number, doc_photo_path: path, address: f.address, phone: f.phone, nationality: f.nationality },
        p_room_ids: picked, p_adults: +f.adults, p_children: +f.children, p_destination: f.destination, p_occupancy: f.occupancy_type,
        p_arrival: arr.toISOString(), p_expected: exp.toISOString(), p_status: f.mode, p_advance: +f.advance || 0, p_estimated: est }))
      go('book')
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const field = (k, label, p = {}) => <div><label className="lbl">{label}</label><input className="inp" value={f[k]} onChange={e => set(k, e.target.value)} {...p} /></div>
  const Nav = ({ last }) => (<div className="mt-5">
    {err && <p className="text-rhodo p-3 rounded-xl bg-rhodo-soft mb-3 text-sm">{err}</p>}
    <div className="flex gap-3">
      {step > 0 && <button type="button" className="btn btn-ghost" onClick={() => { setErr(''); setStep(step - 1) }}>Back</button>}
      {last ? <button type="button" className="btn flex-1" disabled={busy} onClick={submit}>{busy ? 'Saving…' : f.mode === 'checked_in' ? 'Confirm and check in' : 'Confirm reservation'}</button>
        : <button type="button" className="btn flex-1" onClick={next}>Next</button>}
    </div></div>)

  return (<div>
    <div className="flex items-center gap-2 mb-4">
      {STEPS.map((l, i) => (<div key={l} className="flex-1">
        <div className={`h-1.5 rounded-full ${i <= step ? 'bg-pine' : 'bg-line'}`} />
        <div className={`text-[11px] mt-1 font-bold ${i === step ? 'text-pine' : 'text-slate2'}`}>{i + 1}. {l}</div></div>))}
    </div>

    {step === 0 && <div>
      <Seg value={f.mode} onChange={v => set('mode', v)} options={[['checked_in', 'Walk-in'], ['reserved', 'Reservation']]} />
      {field('full_name', 'Guest name', { required: true, autoComplete: 'off' })}
      <label className="lbl">Document</label>
      <div className="grid grid-cols-2 gap-3">
        <select className="inp" value={f.doc_type} onChange={e => set('doc_type', e.target.value)}>{DOCS.map(d => <option key={d}>{d}</option>)}</select>
        <input className="inp" placeholder="Number" value={f.doc_number} onChange={e => set('doc_number', e.target.value)} />
      </div>
      {field('phone', 'Phone', { type: 'tel', inputMode: 'tel' })}
      <label className="lbl">Document photo</label>
      <input type="file" accept="image/*" capture="environment" className="inp pt-3" onChange={e => { setPhoto(e.target.files[0] || null); setScan('') }} />
      {photo && <button type="button" className="btn btn-ghost w-full mt-2" disabled={scanning} onClick={runOCR}>Read details from photo</button>}
      {scan && <p className="text-sm mt-2 p-3 rounded-xl bg-gold-soft">{scan}</p>}
      <details className="mt-4 card !p-0"><summary className="p-3.5 flex justify-between font-semibold text-pine-dark">More details <span className="text-slate2">⌄</span></summary>
        <div className="px-3.5 pb-3.5">{field('address', 'Address')}{field('nationality', 'Nationality')}{field('destination', 'Destination')}</div></details>
      <Nav />
    </div>}

    {step === 1 && <div>
      {f.mode === 'reserved' && field('arrival', 'Arrival (Nepal time)', { type: 'datetime-local' })}
      {field('expected', 'Checkout (Nepal time)', { type: 'datetime-local' })}
      <div className="flex gap-2 mt-2">{[1, 2, 3, 7].map(n => <button key={n} type="button" className="chip !px-4 !py-2" onClick={() => stayNights(n)}>{n} night{n > 1 ? 's' : ''}</button>)}</div>
      <div className="grid grid-cols-2 gap-3 mt-1">
        <Counter label="Adults" min={1} value={f.adults} onChange={v => set('adults', v)} />
        <Counter label="Children" value={f.children} onChange={v => set('children', v)} /></div>
      <label className="lbl">Room type</label>
      <div className="flex gap-2 flex-wrap">{['Single', 'Double', 'Family', 'Group'].map(t => <button type="button" key={t} onClick={() => set('occupancy_type', t)} className={`h-10 px-4 rounded-full text-sm font-bold ${f.occupancy_type === t ? 'bg-pine text-white' : 'bg-white border border-line text-slate2'}`}>{t}</button>)}</div>
      <label className="lbl">Rooms free for these dates</label>
      {roomErr && <p className="text-rhodo text-sm">Could not load rooms: {roomErr}</p>}
      {rooms && !rooms.length && <p className="text-sm p-3 rounded-xl bg-gold-soft">No rooms yet. Add them on the Rooms tab first.</p>}
      <div className="grid grid-cols-3 gap-2.5">{(rooms || []).map(r => (
        <button type="button" key={r.id} disabled={r.busy} onClick={() => setPicked(p => p.includes(r.id) ? p.filter(x => x !== r.id) : [...p, r.id])}
          className={`rounded-2xl p-3 text-left border-2 min-h-[4.5rem] ${picked.includes(r.id) ? 'bg-pine text-white border-pine' : r.busy ? 'bg-line/50 border-transparent text-slate2' : 'bg-white border-line'}`}>
          <div className="font-display text-xl font-semibold leading-none">{r.number}</div>
          <div className="text-[11px] mt-1.5 opacity-80">{r.busy ? 'Booked' : npr(r.rate)}</div></button>))}</div>
      {picked.length > 0 && +f.adults + +f.children > cap && <p className="text-sm mt-3 p-3 rounded-xl bg-gold-soft">More than the usual {cap} guests for these rooms. You can still save.</p>}
      <Nav />
    </div>}

    {step === 2 && <div>
      <div className="card text-sm">
        <div className="flex justify-between"><span className="text-slate2">Guest</span><b>{f.full_name}</b></div>
        <div className="flex justify-between mt-1.5"><span className="text-slate2">Rooms</span><b>{chosen.map(r => r.number).join(', ')}</b></div>
        <div className="flex justify-between mt-1.5"><span className="text-slate2">People</span><b>{+f.adults + +f.children}</b></div>
        <div className="flex justify-between mt-1.5"><span className="text-slate2">Stay</span><b>{fmtDT(arr)} → {fmtDT(exp)}</b></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field('advance', 'Advance (Rs.)', { type: 'number', min: 0 })}
        <div><label className="lbl">Estimated bill</label><input className="inp" type="number" min="0" placeholder={autoEst} value={f.estimated} onChange={e => set('estimated', e.target.value)} /></div>
      </div>
      <div className="flex justify-between items-center mt-4 p-3.5 rounded-2xl bg-pine-soft"><span className="text-sm text-pine">Balance after advance</span><b className="font-display text-2xl text-pine-dark">{npr(est - (+f.advance || 0))}</b></div>
      <Nav last />
    </div>}
  </div>)
}
