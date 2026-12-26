import { useEffect, useState } from 'react'
import { sb } from './lib.js'
import { Icon, Peaks } from './icons.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Register from './pages/Register.jsx'
import Bookings from './pages/Bookings.jsx'
import Rooms from './pages/Rooms.jsx'
import Guests from './pages/Guests.jsx'
import Accounts from './pages/Accounts.jsx'

const TABS = [['home', 'Home', 'home', Dashboard], ['reg', 'Register', 'reg', Register], ['book', 'Bookings', 'book', Bookings],
  ['rooms', 'Rooms', 'bed', Rooms], ['guests', 'Guests', 'guests', Guests], ['acc', 'Accounts', 'acc', Accounts]]

function Login() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState('')
  const go = async e => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) setErr(error.message) }
  return (
    <div className="min-h-screen bg-gradient-to-b from-pine to-pine-dark relative overflow-hidden flex items-center p-5">
      <Peaks className="absolute bottom-0 inset-x-0 w-full h-40 text-white/10" />
      <form onSubmit={go} className="relative card w-full max-w-sm mx-auto !rounded-3xl !p-6">
        <p className="text-xs font-bold tracking-widest text-gold uppercase">Basantapur</p>
        <h1 className="text-3xl font-semibold text-pine-dark leading-tight mt-1">Himalayan Hotel & Lodge</h1>
        <p className="text-slate2 mt-1">Staff sign-in</p>
        <label className="lbl">Email</label><input className="inp" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        <label className="lbl">Password</label><input className="inp" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        {err && <p className="text-rhodo mt-3 text-sm">{err}</p>}
        <button className="btn w-full mt-6">Sign in</button>
      </form>
    </div>)
}

export default function App() {
  const [menu, setMenu] = useState(false), [session, setSession] = useState(undefined), [profile, setProfile] = useState(null), [tab, setTab] = useState('home')
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = sb.auth.onAuthStateChange((_, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (session) sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(({ data }) => setProfile(data))
  }, [session])
  if (session === undefined) return null
  if (!session) return <Login />
  const Page = TABS.find(t => t[0] === tab)[3], title = TABS.find(t => t[0] === tab)[1]
  return (
    <div className="min-h-screen max-w-2xl mx-auto">
      <div className="no-print fixed inset-x-0 bottom-0 -z-10 pointer-events-none" aria-hidden="true">
        <Peaks className="w-full h-56 text-pine/[.06]" />
      </div>
      <header className="no-print relative overflow-hidden bg-gradient-to-r from-pine to-pine-dark text-white px-4 pt-3 pb-4 rounded-b-3xl">
        <Peaks className="absolute bottom-0 inset-x-0 w-full h-7 text-white/10" />
        <div className="relative flex items-center justify-between">
          <div><p className="text-[10px] tracking-[.18em] uppercase text-gold font-bold">Himalayan Hotel</p>
            <h1 className="text-[1.6rem] font-semibold leading-tight">{title}</h1></div>
          <div className="relative">
            <button onClick={() => setMenu(!menu)} aria-label="Account" className="size-11 rounded-full bg-gold text-pine-dark font-bold text-lg grid place-items-center">{(profile?.full_name || 'S')[0].toUpperCase()}</button>
            {menu && <div className="absolute right-0 top-12 z-20 w-52 bg-white text-ink rounded-2xl shadow-xl p-3">
              <p className="font-semibold">{profile?.full_name || 'Staff'}</p><p className="text-xs text-slate2 mb-2 capitalize">{profile?.role}</p>
              <button className="btn btn-ghost w-full !min-h-11" onClick={() => sb.auth.signOut()}>Sign out</button></div>}
          </div>
        </div>
      </header>
      <main className="p-4 pb-36" onClick={() => menu && setMenu(false)}><Page profile={profile} go={setTab} /></main>
      <nav className="no-print fixed bottom-0 inset-x-0 z-10">
        <div className="max-w-2xl mx-auto bg-white rounded-t-3xl grid grid-cols-6 px-1 pt-2 shadow-[0_-10px_30px_-14px_rgba(20,40,35,.35)]" style={{ paddingBottom: 'max(env(safe-area-inset-bottom),.5rem)' }}>
          {TABS.map(([k, label, ic]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex flex-col items-center gap-0.5 py-1 ${tab === k ? 'text-pine' : 'text-slate2'}`}>
              <span className={`px-3.5 py-1 rounded-full transition ${tab === k ? 'bg-pine-soft' : ''}`}><Icon n={ic} size={21} /></span>
              <span className={`text-[10.5px] ${tab === k ? 'font-bold' : 'font-medium'}`}>{label}</span>
            </button>))}
        </div>
      </nav>
    </div>)
}
