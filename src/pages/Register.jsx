import { useState } from 'react'
import { sb, ok, useLive, npr, toInput, fromInput, nights } from '../lib.js'
import { readQR, readText, parseQR, parseText } from '../scan.js'
const DOCS = ['Citizenship', 'Driving License', 'NID', 'Passport', 'Other']
export default function Register({ go }) {
  const now = () => toInput(new Date())
  const [f, setF] = useState({ full_name: '', doc_type: 'Citizenship', doc_number: '', address: '', phone: '', nationality: 'Nepali', destination: '',
    adults: 1, children: 0, occupancy_type: 'Double', mode: 'checked_in', arrival: now(), expected: toInput(Date.now() + 864e5), advance: '', estimated: '' })
  const [scan, setScan] = useState(''), [scanning, setScanning] = useState(false)
  const [photo, setPhoto] = useState(null), [picked, setPicked] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const arrival = f.mode === 'checked_in' ? new Date().toISOString() : fromInput(f.arrival)
  const expected = fromInput(f.expected)
  const { data: rooms } = useLive(async () => {
    const all = await ok(sb.from('rooms').select('*').eq('under_maintenance', false).order('number'))
    const taken = await ok(sb.from('booking_rooms').select('room_id').eq('active', true).ov('during', `[${arrival},${expected})`))
    const t = new Set(taken.map(x => x.room_id)); return all.map(r => ({ ...r, busy: t.has(r.id) }))
  }, ['rooms', 'booking_rooms'], [f.mode, f.arrival, f.expected])
  const chosen = (rooms || []).filter(r => picked.includes(r.id))
  const cap = chosen.reduce((a, r) => a + r.max_occupancy, 0)
  const autoEst = chosen.reduce((a, r) => a + r.rate, 0) * nights(arrival, expected)
  const est = f.estimated === '' ? autoEst : +f.estimated
  const apply = (found, how) => {
    const keys = Object.keys(found).filter(k => found[k])
    if (!keys.length) return setScan(`${how} found nothing usable. Try a closer, brighter photo or type the details.`)
    setF(p => ({ ...p, ...found })); setScan(`Filled from ${how}: ${keys.join(', ').replace(/_/g, ' ')}. Check each against the document before saving.`)
  }
  const runScan = async kind => {
    if (!photo) return setScan('Take or choose the document photo first.')
    setScanning(true); setScan(kind === 'qr' ? 'Looking for a QR code…' : 'Reading text, first run downloads language data…')
    try {
      if (kind === 'qr') { const raw = await readQR(photo); raw ? apply(parseQR(raw), 'QR code') : setScan('No QR code found in this photo.') }
      else apply(parseText(await readText(photo, pct => setScan(`Reading text… ${pct}%`))), 'text recognition')
    } catch (e) { setScan('Scan failed: ' + e.message) }
    setScanning(false)
  }
  const submit = async e => {
    e.preventDefault(); setErr('')
    if (!picked.length) return setErr('Choose at least one room.')
    if (+f.adults + +f.children > cap) return setErr(`Rooms chosen hold ${cap} people at most.`)
    if (new Date(expected) <= new Date(arrival)) return setErr('Checkout must be after check-in.')
    setBusy(true)
    try {
      let path = null
      if (photo) { path = `${crypto.randomUUID()}.jpg`; const u = await sb.storage.from('documents').upload(path, photo); if (u.error) throw u.error }
      await ok(sb.rpc('create_booking', {
        p_guest: { full_name: f.full_name, doc_type: f.doc_type, doc_number: f.doc_number, doc_photo_path: path, address: f.address, phone: f.phone, nationality: f.nationality },
        p_room_ids: picked, p_adults: +f.adults, p_children: +f.children, p_destination: f.destination, p_occupancy: f.occupancy_type,
        p_arrival: arrival, p_expected: expected, p_status: f.mode, p_advance: +f.advance || 0, p_estimated: est }))
      go('book')
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const In = ({ k, label, ...p }) => <><label className="lbl">{label}</label><input className="inp" value={f[k]} onChange={e => set(k, e.target.value)} {...p} /></>
  return (
    <form onSubmit={submit}>
      <h2 className="font-bold text-lg">Guest registration</h2>
      <div className="flex gap-2 mt-2">{[['checked_in', 'Walk-in, check in now'], ['reserved', 'Advance reservation']].map(([m, l]) =>
        <button type="button" key={m} onClick={() => set('mode', m)} className={`btn flex-1 ${f.mode === m ? '' : 'btn-ghost'}`}>{l}</button>)}</div>
      {In({k:"full_name",label:"Full name",required:true})}
      <label className="lbl">Document type</label><select className="inp" value={f.doc_type} onChange={e => set('doc_type', e.target.value)}>{DOCS.map(d => <option key={d}>{d}</option>)}</select>
      {In({k:"doc_number",label:"Document number"})}
      <label className="lbl">Document photo (camera or gallery)</label>
      <input type="file" accept="image/*" capture="environment" className="inp pt-2.5" onChange={e => { setPhoto(e.target.files[0] || null); setScan('') }} />
      <div className="flex gap-2 mt-2"><button type="button" className="btn btn-ghost flex-1" disabled={!photo || scanning} onClick={() => runScan('qr')}>Scan QR</button>
        <button type="button" className="btn btn-ghost flex-1" disabled={!photo || scanning} onClick={() => runScan('ocr')}>Read text (OCR)</button></div>
      {scan && <p className="text-sm mt-2 p-2 rounded-lg bg-white border border-line">{scan}</p>}
      {In({k:"address",label:"Address"})}{In({k:"phone",label:"Contact number",type:"tel"})}{In({k:"nationality",label:"Nationality (optional)"})}{In({k:"destination",label:"Destination"})}
      <div className="grid grid-cols-2 gap-3">{In({k:"adults",label:"Adults",type:"number",min:"1"})}{In({k:"children",label:"Children",type:"number",min:"0"})}</div>
      <label className="lbl">Occupancy type</label><select className="inp" value={f.occupancy_type} onChange={e => set('occupancy_type', e.target.value)}>{['Single', 'Double', 'Family', 'Group'].map(d => <option key={d}>{d}</option>)}</select>
      {f.mode === 'reserved' && In({k:"arrival",label:"Arrival (Nepal time)",type:"datetime-local"})}
      {In({k:"expected",label:"Expected checkout (Nepal time)",type:"datetime-local"})}
      <label className="lbl">Rooms (free for these dates)</label>
      <div className="grid grid-cols-3 gap-2">{(rooms || []).map(r => (
        <button type="button" key={r.id} disabled={r.busy} onClick={() => setPicked(p => p.includes(r.id) ? p.filter(x => x !== r.id) : [...p, r.id])}
          className={`rounded-lg p-2 text-sm border-2 ${picked.includes(r.id) ? 'bg-pine text-white border-pine' : 'bg-white border-line'} ${r.busy ? 'opacity-40' : ''}`}>
          <b>{r.number}</b><div className="text-[11px]">{r.busy ? 'Booked' : `${npr(r.rate)}, ${r.max_occupancy} pax`}</div></button>))}</div>
      <div className="grid grid-cols-2 gap-3">{In({k:"advance",label:"Advance received (Rs.)",type:"number",min:"0"})}
        <div><label className="lbl">Estimated bill (Rs.)</label><input className="inp" type="number" min="0" placeholder={autoEst} value={f.estimated} onChange={e => set('estimated', e.target.value)} /></div></div>
      <p className="mt-2 font-semibold">Balance after advance: {npr(est - (+f.advance || 0))}</p>
      {err && <p className="text-rhodo mt-2">{err}</p>}
      <button className="btn w-full mt-4" disabled={busy}>{busy ? 'Saving…' : f.mode === 'checked_in' ? 'Confirm and check in' : 'Confirm reservation'}</button>
    </form>)
}
