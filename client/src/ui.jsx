import { ArrowLeft, Bell, Box, ChevronDown, ChevronRight, Heart, Home, LayoutDashboard, LayoutGrid, MapPin, Mic, Search, ShoppingCart, Star, User } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { discount, inr } from './api.js';
import { CITIES, HOME, useStore } from './store.jsx';

export function BottomNav() {
  const { t, role } = useStore();
  const items = role === 'customer' ? [
    ['/', Home, 'Home'],
    ['/categories', LayoutGrid, 'Categories'],
    ['/wishlist', Heart, 'Wishlist'],
    ['/orders', Box, 'Orders'],
    ['/profile', User, 'Profile'],
  ] : [
    [HOME[role], LayoutDashboard, 'Dashboard'],
    ['/notifications', Bell, 'Notifications'],
    ['/profile', User, 'Profile'],
  ];
  return (
    <nav className="bottom-nav">
      {items.map(([to, Icon, label]) => (
        <NavLink key={to} to={to} end={to === '/'}>
          <Icon size={21} />
          <span>{t(label)}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function LocationPicker() {
  const { place, setPlace, setToast } = useStore();
  const change = (name) => {
    if (name !== 'gps') return setPlace(CITIES.find((c) => c.name === name) ?? place);
    if (!navigator.geolocation) return setToast('Location is not available');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setPlace({ name: 'Current location', state: '', lat: coords.latitude, lng: coords.longitude }),
      () => setToast('Allow location access to use GPS'),
    );
  };
  return (
    <label className="location">
      <MapPin size={17} fill="#1f6b2c" stroke="#fff" />
      <span>{place.name}{place.state && `, ${place.state}`}</span>
      <ChevronDown size={15} />
      <select value={place.name} onChange={(e) => change(e.target.value)} aria-label="Choose your location">
        {place.name === 'Current location' && <option>Current location</option>}
        {CITIES.map((c) => <option key={c.name}>{c.name}</option>)}
        <option value="gps">📍 Use my current location</option>
      </select>
    </label>
  );
}

export function CartButton() {
  const { cart, isCustomer } = useStore();
  const count = cart.reduce((n, i) => n + i.qty, 0);
  if (!isCustomer) return <span className="icon-btn" />;
  return (
    <Link to="/cart" className="icon-btn" aria-label={`Cart, ${count} items`}>
      <ShoppingCart size={23} />
      {count > 0 && <b className="count">{count}</b>}
    </Link>
  );
}

export function TopBar({ title, children }) {
  const navigate = useNavigate();
  const { t } = useStore();
  return (
    <header className="top-bar">
      <button className="icon-btn" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))} aria-label="Back">
        <ArrowLeft size={22} />
      </button>
      <h1>{t(title)}</h1>
      {children ?? <CartButton />}
    </header>
  );
}

export function SearchBar({ initial = '' }) {
  const navigate = useNavigate();
  const { voiceLang, setToast, t } = useStore();
  const [term, setTerm] = useState(initial);
  const [listening, setListening] = useState(false);
  const go = (value) => navigate(`/products?q=${encodeURIComponent(value.trim())}`);

  const listen = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return setToast('Voice search is not supported in this browser');
    const rec = new Recognition();
    rec.lang = voiceLang;
    rec.onresult = (e) => { const said = e.results[0][0].transcript; setTerm(said); go(said); };
    rec.onerror = () => setToast('Could not hear you, please try again');
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go(term); }}>
      <Search size={19} />
      <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('Search for sofas, beds, dining sets...')} aria-label="Search furniture" />
      <button type="button" onClick={listen} className={listening ? 'mic on' : 'mic'} aria-label="Voice search">
        <Mic size={19} />
      </button>
    </form>
  );
}

export function SectionHead({ title, to, link = 'View All', icon: Icon, lead }) {
  const { t } = useStore();
  return (
    <div className="section-head">
      <h2>{lead}{t(title)}</h2>
      {to && (
        <Link to={to}>
          {Icon && <Icon size={14} />} {t(link)} <ChevronRight size={14} />
        </Link>
      )}
    </div>
  );
}

export const Rating = ({ value, count }) => (
  <span className="rating">
    <Star size={13} fill="#f5b301" stroke="#c98f00" /> <b>{value}</b> <i>({count})</i>
  </span>
);

export function StockLabel({ stock }) {
  const { t } = useStore();
  if (stock === 0) return <span className="stock out">{t('Out of stock')}</span>;
  if (stock <= 3) return <span className="stock low">{t('Only')} {stock} {t('left')}</span>;
  return <span className="stock">{t('In Stock')}</span>;
}

export function ProductCard({ product }) {
  const { wishlist, toggleWish, isCustomer } = useStore();
  const wished = wishlist.includes(product._id);
  const off = discount(product);
  return (
    <article className="product-card">
      <Link to={`/product/${product._id}`}>
        <div className="thumb"><img src={product.images[0]} alt="" /></div>
        <h3>{product.name}</h3>
        <p className="price"><b>{inr(product.price)}</b> {off > 0 && <s>{inr(product.mrp)}</s>}</p>
        <p className="meta"><Rating value={product.rating} count={product.ratingCount} /><StockLabel stock={product.stock} /></p>
      </Link>
      {off > 0 && <span className="off">{off}% OFF</span>}
      {isCustomer && (
        <button className="heart" onClick={() => toggleWish(product._id)} aria-pressed={wished} aria-label={`Wishlist ${product.name}`}>
          <Heart size={18} fill={wished ? '#d32f2f' : 'none'} stroke={wished ? '#d32f2f' : 'currentColor'} />
        </button>
      )}
    </article>
  );
}

export function StoreCard({ store }) {
  return (
    <Link to={`/store/${store._id}`} className="store-card">
      <img src={store.banner} alt="" />
      <h3>{store.name}</h3>
      <p><Rating value={store.rating} count={store.ratingCount} />{store.distance != null && <span>· {store.distance} km</span>}</p>
    </Link>
  );
}

export function Empty({ title, children }) {
  const { t } = useStore();
  return (
    <div className="empty">
      <h2>{t(title)}</h2>
      {children}
    </div>
  );
}

export function Status({ loading, error, retry }) {
  if (error) return <Empty title={error.message}>{retry && <button className="btn" onClick={retry}>Try again</button>}</Empty>;
  return loading ? <div className="spinner" role="status" aria-label="Loading" /> : null;
}

export function Toast() {
  const { toast } = useStore();
  return toast ? <div className="toast" role="status">{toast}</div> : null;
}
