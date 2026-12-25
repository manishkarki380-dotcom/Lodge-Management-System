import { createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
export const TZ = 'Asia/Kathmandu'
export const npr = n => 'Rs. ' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(n || 0))
export const fmtDT = d => d ? new Date(d).toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'
export const todayNPT = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })
// datetime-local inputs are read as Nepal time (UTC+05:45) regardless of the phone's own zone
export const toInput = d => new Date(new Date(d).getTime() + 5.75 * 3600e3).toISOString().slice(0, 16)
export const fromInput = v => new Date(v + ':00+05:45').toISOString()
export const nights = (a, b) => Math.max(1, Math.ceil((new Date(b) - new Date(a)) / 864e5))
export const ok = async p => { const { data, error } = await p; if (error) throw new Error(error.message); return data }
export function useLive(load, tables, deps = []) {
  const [data, setData] = useState(null), [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    const run = () => load().then(d => alive && setData(d)).catch(e => alive && setError(e.message))
    run()
    const ch = sb.channel('live-' + Math.random().toString(36).slice(2))
    tables.forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, run))
    ch.subscribe()
    return () => { alive = false; sb.removeChannel(ch) }
  }, deps)
  return { data, error }
}
export const roomTone = { available: 'bg-ok-soft text-ok', occupied: 'bg-rhodo text-white', reserved: 'bg-gold-soft text-[#8a6417]', maintenance: 'bg-line text-slate2' }
export const statusBorder = { available: 'border-l-ok', occupied: 'border-l-rhodo', reserved: 'border-l-gold', maintenance: 'border-l-slate2' }
export const statusColor = { available: 'bg-ok', occupied: 'bg-rhodo', reserved: 'bg-gold', maintenance: 'bg-slate2' }
export const fmtFull = d => d ? new Date(d).toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'
export const itemsTotal = items => (items || []).reduce((a, i) => a + Number(i.unit_price) * Number(i.quantity), 0)
// Bill for a booking: closed bills use the final figure (items included); open ones are room estimate + items so far
export const billOf = b => b.status === 'checked_out' ? Number(b.final_bill || 0) : Number(b.estimated_bill) + itemsTotal(b.booking_items)
export const roomLines = (b, end) => b.booking_rooms.filter(r => r.active).map(r => {
  const n = nights(b.check_in_at, end); return { room: r.rooms.number, rate: +r.rate, nights: n, total: +r.rate * n }
})
