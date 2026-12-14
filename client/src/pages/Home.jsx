import { Bell, ChevronDown, ChevronRight, MapPin, MapPinned, ShieldCheck, Sofa, Sparkles, Store, Tag, Truck, BadgePercent } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api.js';
import { CITIES, useStore } from '../store.jsx';
import { CartButton, ProductCard, SearchBar, SectionHead, Status, StoreCard } from '../ui.jsx';

const SLIDES = [
  { title: 'Home Makeover Deals', big: '40%', line: 'on Selected Furniture', to: '/products?offers=1' },
  { title: 'Sofa Season', big: '30%', line: 'on Fabric Sofas', to: '/products?category=sofas' },
  { title: 'Sleep Better', big: '25%', line: 'on Queen Size Beds', to: '/products?category=beds' },
  { title: 'Dine Together', big: '20%', line: 'on Dining Sets', to: '/products?category=dining' },
  { title: 'Work From Home', big: '25%', line: 'on Study Chairs', to: '/products?category=office' },
];

function Banner() {
  const { t } = useStore();
  const [active, setActive] = useState(0);
  const track = useRef(null);
  const show = (i) => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' });
  return (
    <section aria-label="Offers">
      <div className="banner" ref={track} onScroll={(e) => setActive(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
        {SLIDES.map((s) => (
          <div className="slide" key={s.title}>
            <img src="/img/banner.jpg" alt="" />
            <div>
              <h2>{t(s.title)}</h2>
              <p>Up to <b>{s.big}</b> Off</p>
              <small>{s.line}</small>
              <Link to={s.to} className="shop-now">{t('Shop Now')} <ChevronRight size={14} /></Link>
            </div>
          </div>
        ))}
      </div>
      <div className="dots">
        {SLIDES.map((s, i) => (
          <button key={s.title} className={i === active ? 'on' : ''} onClick={() => show(i)} aria-label={`Offer ${i + 1}`} />
        ))}
      </div>
    </section>
  );
}

function LocationPicker() {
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

export default function Home() {
  const { query, seenNotices, user, unread, t } = useStore();
  const { data, loading, error, reload } = useApi(`/home?${query}`);

  return (
    <main className="home">
      <header className="brand-row">
        <Sofa className="logo" size={42} />
        <div className="brand">
          <strong>Furniture<em>Hub</em></strong>
          <small>{t('Local Furniture Marketplace')}</small>
        </div>
        <Link to="/notifications" className="icon-btn" aria-label="Notifications">
          <Bell size={23} />
          {(user ? unread > 0 : !seenNotices) && <i className="red-dot" />}
        </Link>
        <CartButton />
      </header>
      <LocationPicker />
      <SearchBar />
      <Banner />

      <div className="pills">
        <Link to="/stores"><Truck size={22} /><span>{t('Local Dealers Near You')}</span></Link>
        <Link to="/stores"><ShieldCheck size={22} /><span>{t('Verified Stores')}</span></Link>
        <Link to="/products?offers=1"><BadgePercent size={22} /><span>{t('Best Deals & Offers')}</span></Link>
      </div>

      <Status loading={loading} error={error} retry={reload} />
      {data && (
        <>
          <SectionHead title="Shop by Category" to="/categories" />
          <div className="categories">
            {data.categories.map((c) => (
              <Link key={c.slug} to={`/products?category=${c.slug}`}>
                <img src={c.image} alt="" />
                <span>{t(c.name)}</span>
              </Link>
            ))}
          </div>

          <div className="promos">
            <Link to="/products?offers=1" className="cream">
              <Tag size={30} /><div><b>{t('Special Offers')}</b><small>{t('Up to 40% Off')} <ChevronRight size={11} /></small></div>
            </Link>
            <Link to="/products?sort=new&new=1" className="mint">
              <Sofa size={30} fill="currentColor" /><div><b>{t('New Arrivals')}</b><small>{t('Latest Designs')} <ChevronRight size={11} /></small></div>
            </Link>
            <Link to="/stores" className="cream">
              <Store size={30} /><div><b>{t('Top Dealers')}</b><small>{t('In Your Area')} <ChevronRight size={11} /></small></div>
            </Link>
          </div>

          <SectionHead title="Nearby Furniture Stores" to="/stores?view=map" link="View on Map" icon={MapPinned} />
          {data.stores.length ? (
            <div className="row3">{data.stores.map((s) => <StoreCard key={s._id} store={s} />)}</div>
          ) : (
            <p className="note">No verified stores within 50 km yet. Try another city.</p>
          )}

          <SectionHead title="Popular Products" to="/products" />
          <div className="row3">{data.popular.map((p) => <ProductCard key={p._id} product={p} />)}</div>

          <SectionHead title="Recommended For You" lead={<Sparkles size={17} className="spark" />} />
          <div className="row3 scroll">{data.recommended.map((p) => <ProductCard key={p._id} product={p} />)}</div>
        </>
      )}
    </main>
  );
}
