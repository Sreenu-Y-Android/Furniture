import { CalendarDays, ChevronRight, GitCompare, LayoutDashboard, MessageSquare, Ruler, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { useStore } from '../store.jsx';
import { Empty, ProductCard, SectionHead, Status, TopBar } from '../ui.jsx';

export function Wishlist() {
  const { wishlist } = useStore();
  const { data, loading, error } = useApi(wishlist.length ? `/products?ids=${wishlist.join(',')}` : null);
  return (
    <main>
      <TopBar title="Wishlist" />
      {!wishlist.length && <Empty title="Nothing saved yet"><Link className="btn" to="/products">Find furniture</Link></Empty>}
      {wishlist.length > 0 && <Status loading={loading} error={error} />}
      <div className="grid">{wishlist.length > 0 && data?.filter((p) => wishlist.includes(p._id)).map((p) => <ProductCard key={p._id} product={p} />)}</div>
    </main>
  );
}

function AuthForm() {
  const { login } = useStore();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      login(await api(`/auth/${mode}`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form className="form pad" onSubmit={submit}>
      <h2>{mode === 'login' ? 'Sign in' : 'Create your free account'}</h2>
      <p className="muted">You can browse as a guest. An account is needed to order.</p>
      {mode === 'register' && (
        <>
          <input name="name" required placeholder="Full name" autoComplete="name" aria-label="Full name" />
          <input name="phone" inputMode="numeric" placeholder="Mobile number (optional)" autoComplete="tel" aria-label="Mobile number" />
        </>
      )}
      <input name="email" type="email" required placeholder="Email" autoComplete="email" aria-label="Email" />
      <input name="password" type="password" required minLength={8} placeholder="Password (8+ characters)" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-label="Password" />
      {error && <p className="red" role="alert">{error}</p>}
      <button className="btn wide" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
      <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
        {mode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}
      </button>
    </form>
  );
}

export function Profile() {
  const { user, logout, voiceLang, setVoiceLang, lang, setLang, theme, setTheme, recent } = useStore();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const recentProducts = useApi(recent.length ? `/products?ids=${recent.join(',')}` : null).data;
  const next = params.get('next');

  // Only follow same-app paths.
  useEffect(() => {
    if (user && next?.startsWith('/') && !next.startsWith('//')) navigate(next, { replace: true });
  }, [user, next, navigate]);

  const links = [
    ['/chats', MessageSquare, 'Messages'],
    ['/visits', CalendarDays, 'My Visits'],
    ['/custom', Ruler, 'Custom & Bulk Orders'],
    ['/compare', GitCompare, 'Compare'],
    ['/dealer', Store, user?.dealer ? `Dealer portal (${user.dealer.status})` : 'Sell on FurnitureHub'],
    ...(user?.role === 'admin' ? [['/admin', LayoutDashboard, 'Admin dashboard']] : []),
  ];
  const choose = (label, value, set, options) => (
    <label>{label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <main>
      <TopBar title="Profile" />
      {user ? (
        <div className="pad">
          <div className="card">
            <h2>{user.name}</h2>
            <p className="muted">{user.email}{user.phone && ` · ${user.phone}`}</p>
            <button className="btn ghost" onClick={logout}>Sign out</button>
          </div>
        </div>
      ) : <AuthForm />}
      <nav className="menu">
        {links.map(([to, Icon, label]) => <Link key={to} to={to}><Icon size={18} /><span>{label}</span><ChevronRight size={16} /></Link>)}
      </nav>
      <div className="pad form">
        {choose('App language', lang, setLang, [['en', 'English'], ['te', 'తెలుగు'], ['hi', 'हिन्दी']])}
        {choose('Voice search language', voiceLang, setVoiceLang, [['en-IN', 'English'], ['te-IN', 'తెలుగు (Telugu)'], ['hi-IN', 'हिन्दी (Hindi)']])}
        {choose('Appearance', theme, setTheme, [['light', 'Light'], ['dark', 'Dark']])}
      </div>
      {recent.length > 0 && recentProducts && (
        <>
          <SectionHead title="Recently Viewed" />
          <div className="row3 scroll">{recent.map((id) => recentProducts.find((p) => p._id === id)).filter(Boolean).map((p) => <ProductCard key={p._id} product={p} />)}</div>
        </>
      )}
    </main>
  );
}

export function Notifications() {
  const { user, setSeenNotices, setUnread } = useStore();
  const { data, loading, error } = useApi(user ? '/notifications' : null);
  useEffect(() => setSeenNotices(true), [setSeenNotices]);
  useEffect(() => {
    if (data) api('/notifications/read', { method: 'POST' }).then(() => setUnread(0)).catch(() => {});
  }, [data, setUnread]);
  return (
    <main>
      <TopBar title="Notifications" />
      <div className="pad">
        {user && <Status loading={loading} error={error} />}
        {user && data?.map((n) => (
          <Link key={n._id} to={n.link} className={n.read ? 'card block' : 'card block unread'}>
            <b>{n.title}</b><br /><span className="muted">{n.body}</span>
          </Link>
        ))}
        <Link to="/products?offers=1" className="card block"><b>Home Makeover Deals</b><br /><span className="muted">Up to 40% off on selected furniture.</span></Link>
      </div>
    </main>
  );
}
