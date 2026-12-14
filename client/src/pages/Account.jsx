import { CalendarDays, ChevronRight, GitCompare, LayoutDashboard, MessageSquare, Ruler, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { PushToggle } from '../push.jsx';
import { HOME, roleOf, useStore } from '../store.jsx';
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

const TITLES = { password: 'Sign in', code: 'Sign in with a code', register: 'Create your free account', reset: 'Reset password' };
const PURPOSE = { code: 'login', register: 'register', reset: 'reset' };

// Password sign-in, or an emailed 6-digit code for sign-in, registration and reset.
function AuthForm() {
  const { login, t } = useStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState('password');
  const [kind, setKind] = useState('customer'); // chosen on the sign-up screen
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const [sent, setSent] = useState(null); // set once a code has been requested
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const change = (next) => { setMode(next); setSent(null); setCode(''); setError(''); };

  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const sendCode = () => run(async () => {
    setSent(await api('/auth/otp', { method: 'POST', body: { email: form.email, purpose: PURPOSE[mode] } }));
    setCode('');
    setWait(60);
  });

  const submit = (e) => {
    e.preventDefault();
    if (mode !== 'password' && !sent) return sendCode();
    const path = { password: 'login', code: 'login-code', register: 'register', reset: 'reset' }[mode];
    return run(async () => {
      const result = await api(`/auth/${path}`, { method: 'POST', body: { ...form, code } });
      login(result);
      const role = roleOf(result.user);
      // A new dealer goes straight to the shop form; an admin must still approve it.
      if (mode === 'register' && kind === 'dealer' && role === 'customer') navigate('/dealer');
      else if (role !== 'customer' && !params.get('next')) navigate(HOME[role]);
    });
  };

  const field = (name, label, extra) => (
    <input
      name={name} value={form[name]} placeholder={label} aria-label={label}
      onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...extra}
    />
  );
  const link = (next, label) => <button type="button" className="link" onClick={() => change(next)}>{label}</button>;

  return (
    <form className="form pad" onSubmit={submit}>
      <h2>{t(TITLES[mode])}</h2>
      <p className="muted">You can browse as a guest. An account is needed to order.</p>
      {!sent ? (
        <>
          {mode === 'register' && (
            <>
              <fieldset className="choice">
                <legend>Register as</legend>
                {[['customer', 'Customer'], ['dealer', 'Dealer']].map(([value, label]) => (
                  <label key={value} className={kind === value ? 'on' : ''}>
                    <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
                    {label}
                  </label>
                ))}
              </fieldset>
              {kind === 'dealer' && <p className="muted">Next you will add your shop details. An admin approves dealers before they can sell.</p>}
              {field('name', 'Full name', { required: true, autoComplete: 'name' })}
              {field('phone', 'Mobile number (optional)', { inputMode: 'numeric', autoComplete: 'tel' })}
            </>
          )}
          {field('email', 'Email', { type: 'email', required: true, autoComplete: 'email' })}
          {mode !== 'code' && field('password', mode === 'reset' ? 'New password (8+ characters)' : 'Password (8+ characters)', {
            type: 'password', required: true, minLength: 8, autoComplete: mode === 'password' ? 'current-password' : 'new-password',
          })}
        </>
      ) : (
        <>
          <p>{sent.devCode ? 'Enter the 6-digit code for ' : mode === 'register' ? 'We emailed a 6-digit code to ' : 'If an account exists, we emailed a 6-digit code to '}<b>{form.email}</b>.</p>
          {sent.devCode && <p className="card">Email is not set up yet (local mode). Your code is <b>{sent.devCode}</b>.</p>}
          <input
            name="code" className="otp" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="••••••" aria-label="6-digit code"
          />
        </>
      )}
      {error && <p className="red" role="alert">{error}</p>}
      <button className="btn wide" disabled={busy}>
        {sent ? t('Verify') : mode === 'password' ? t('Sign in') : t('Send code')}
      </button>
      {sent ? (
        <>
          <button type="button" className="link" disabled={busy || wait > 0} onClick={sendCode}>{wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}</button>
          <button type="button" className="link" onClick={() => { setSent(null); setError(''); }}>Change email or details</button>
        </>
      ) : (
        <>
          {mode === 'password' && link('code', 'Email me a code instead')}
          {mode === 'password' && link('reset', 'Forgot password?')}
          {mode === 'password' ? link('register', 'New here? Create an account') : link('password', 'Back to sign in')}
        </>
      )}
    </form>
  );
}

export function Profile() {
  const { user, logout, role, isCustomer, voiceLang, setVoiceLang, lang, setLang, theme, setTheme, recent } = useStore();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const recentProducts = useApi(recent.length ? `/products?ids=${recent.join(',')}` : null).data;
  const next = params.get('next');

  // Only follow same-app paths.
  useEffect(() => {
    if (user && next?.startsWith('/') && !next.startsWith('//')) navigate(next, { replace: true });
  }, [user, next, navigate]);

  const links = {
    customer: [
      ['/chats', MessageSquare, 'Messages'],
      ['/visits', CalendarDays, 'My Visits'],
      ['/custom', Ruler, 'Custom & Bulk Orders'],
      ['/compare', GitCompare, 'Compare'],
      ['/dealer', Store, user?.dealer ? `Dealer portal (${user.dealer.status})` : 'Sell on FurnitureHub'],
    ],
    dealer: [['/dealer', Store, 'Dealer portal']],
    admin: [['/admin', LayoutDashboard, 'Admin dashboard']],
  }[role];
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
      {user && <PushToggle />}
      <nav className="menu">
        {links.map(([to, Icon, label]) => <Link key={to} to={to}><Icon size={18} /><span>{label}</span><ChevronRight size={16} /></Link>)}
      </nav>
      <div className="pad form">
        {choose('App language', lang, setLang, [['en', 'English'], ['te', 'తెలుగు'], ['hi', 'हिन्दी']])}
        {choose('Voice search language', voiceLang, setVoiceLang, [['en-IN', 'English'], ['te-IN', 'తెలుగు (Telugu)'], ['hi-IN', 'हिन्दी (Hindi)']])}
        {choose('Appearance', theme, setTheme, [['light', 'Light'], ['dark', 'Dark']])}
      </div>
      {isCustomer && recent.length > 0 && recentProducts && (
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
