import { useEffect, useState } from 'react'
import { sb } from './lib.js'
import Dashboard from './pages/Dashboard.jsx'
import Register from './pages/Register.jsx'
import Bookings from './pages/Bookings.jsx'
import Rooms from './pages/Rooms.jsx'
import Guests from './pages/Guests.jsx'
import Accounts from './pages/Accounts.jsx'

const TABS = [['home', 'Home', Dashboard], ['reg', 'Register', Register], ['book', 'Bookings', Bookings],
  ['rooms', 'Rooms', Rooms], ['guests', 'Guests', Guests], ['acc', 'Accounts', Accounts]]

function Login() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState('')
  const go = async e => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) setErr(error.message) }
  return (
    <form onSubmit={go} className="min-h-screen flex flex-col justify-center p-6 max-w-sm mx-auto">
      <h1 className="text-2xl font-bold text-pine">Himalayan Hotel & Lodge</h1>
      <p className="text-slate2 mb-4">Basantapur. Staff sign-in</p>
      <label className="lbl">Email</label><input className="inp" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <label className="lbl">Password</label><input className="inp" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
      {err && <p className="text-rhodo mt-2">{err}</p>}
      <button className="btn mt-5">Sign in</button>
    </form>)
}

export default function App() {
  const [session, setSession] = useState(undefined), [profile, setProfile] = useState(null), [tab, setTab] = useState('home')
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
  const Page = TABS.find(t => t[0] === tab)[2]
  return (
    <div className="min-h-screen pb-24 max-w-2xl mx-auto">
      <header className="no-print flex items-center justify-between px-4 py-3 bg-pine text-white sticky top-0 z-10">
        <b>Himalayan Lodge</b>
        <button className="text-sm underline" onClick={() => sb.auth.signOut()}>{profile?.full_name || 'Staff'} ({profile?.role || '…'}) sign out</button>
      </header>
      <main className="p-4"><Page profile={profile} go={setTab} /></main>
      <nav className="no-print fixed bottom-0 inset-x-0 bg-white border-t border-line grid grid-cols-6" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`py-3.5 text-[11px] font-semibold ${tab === k ? 'text-pine border-t-4 border-pine' : 'text-slate2 border-t-4 border-transparent'}`}>{label}</button>))}
      </nav>
    </div>)
}
