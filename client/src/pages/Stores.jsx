import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { useStore } from '../store.jsx';
import { Empty, ProductCard, Rating, Status, TopBar } from '../ui.jsx';
import { tomorrow } from './Engage.jsx';
import { directionsUrl } from './Product.jsx';

function StoreMap({ stores, center }) {
  const box = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    const map = L.map(box.current).setView([center.lat, center.lng], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(map);
    L.circleMarker([center.lat, center.lng], { radius: 7, color: '#1565c0', fillOpacity: 0.9 }).addTo(map).bindTooltip('You');
    const points = [[center.lat, center.lng]];
    for (const s of stores) {
      points.push([s.lat, s.lng]);
      L.circleMarker([s.lat, s.lng], { radius: 10, color: '#1f6b2c', fillOpacity: 0.85 })
        .addTo(map)
        .bindTooltip(s.name, { permanent: true, direction: 'top' })
        .on('click', () => navigate(`/store/${s._id}`));
    }
    map.fitBounds(points, { padding: [40, 40], maxZoom: 13 });
    return () => map.remove();
  }, [stores, center, navigate]);
  return <div ref={box} className="map" />;
}

export function Stores() {
  const { query, place } = useStore();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'map' ? 'map' : 'list';
  const { data, loading, error } = useApi(`/dealers?${query}`);
  return (
    <main>
      <TopBar title={`Stores near ${place.name}`} />
      <div className="tabs">
        {['list', 'map'].map((v) => (
          <button key={v} className={view === v ? 'on' : ''} onClick={() => setParams(v === 'map' ? { view: 'map' } : {}, { replace: true })}>
            {v === 'map' ? 'Map' : 'List'}
          </button>
        ))}
      </div>
      <Status loading={loading} error={error} />
      {data && !data.length && <Empty title="No verified stores within 50 km yet" />}
      {data && view === 'map' && <StoreMap stores={data} center={place} />}
      {data && view === 'list' && data.map((s) => (
        <Link key={s._id} to={`/store/${s._id}`} className="list-item">
          <img src={s.banner} alt="" />
          <div>
            <h3>{s.name} <ShieldCheck size={15} className="green" /></h3>
            <p className="muted">{s.address}</p>
            <p><Rating value={s.rating} count={s.ratingCount} /> · {s.distance} km · <span className={s.isOpen ? 'green' : 'red'}>{s.isOpen ? 'Open' : 'Closed'}</span></p>
          </div>
        </Link>
      ))}
    </main>
  );
}

function BookVisit({ dealerId }) {
  const { user, setToast } = useStore();
  const navigate = useNavigate();
  const [type, setType] = useState('showroom');
  if (!user) return <p className="pad"><Link className="btn" to={`/profile?next=/store/${dealerId}?visit=1`}>Sign in to book a visit</Link></p>;
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/appointments', { method: 'POST', body: { dealerId, ...Object.fromEntries(new FormData(e.target)) } });
      setToast('Visit requested');
      navigate('/visits');
    } catch (err) {
      setToast(err.message);
    }
  };
  return (
    <form className="form pad" onSubmit={submit}>
      <h2>Book a visit</h2>
      <select name="type" value={type} onChange={(e) => setType(e.target.value)} aria-label="Visit type">
        <option value="showroom">Showroom visit</option>
        <option value="measurement">Home measurement</option>
      </select>
      <input type="date" name="date" required min={tomorrow()} aria-label="Date" />
      <select name="slot" aria-label="Time"><option>Morning</option><option>Afternoon</option><option>Evening</option></select>
      <input name="phone" required defaultValue={user.phone} inputMode="numeric" placeholder="Mobile number" aria-label="Mobile number" />
      {type === 'measurement' && <input name="address" required placeholder="Address to measure" aria-label="Address" />}
      <input name="note" placeholder="Note (optional)" aria-label="Note" />
      <button className="btn wide">Request visit</button>
    </form>
  );
}

export function StorePage() {
  const { id } = useParams();
  const { query, isCustomer } = useStore();
  const [params, setParams] = useSearchParams();
  const { data, loading, error } = useApi(`/dealers/${id}?${query}`);
  if (!data) return <main><TopBar title="Store" /><Status loading={loading} error={error} /></main>;
  const { dealer: d, products } = data;
  return (
    <main>
      <TopBar title={d.name} />
      <div className="gallery"><img src={d.banner} alt="" /></div>
      <section className="pad">
        <h2>{d.name} <ShieldCheck size={18} className="green" aria-label="Verified dealer" /></h2>
        <p><Rating value={d.rating} count={d.ratingCount} /> · {d.distance} km</p>
        <p className="muted">{d.address}</p>
        <p><span className={d.isOpen ? 'green' : 'red'}>{d.isOpen ? 'Open now' : 'Closed now'}</span> · {d.opensAt}–{d.closesAt}</p>
        <p>{d.description}</p>
        <div className="btn-row">
          <a className="btn ghost" href={directionsUrl(d)} target="_blank" rel="noreferrer"><Navigation size={15} /> Directions</a>
          {isCustomer && <button className="btn ghost" onClick={() => setParams(params.get('visit') ? {} : { visit: '1' }, { replace: true })}>Book a visit</button>}
        </div>
      </section>
      {isCustomer && params.get('visit') && <BookVisit dealerId={d._id} />}
      <div className="grid">{products.map((p) => <ProductCard key={p._id} product={p} />)}</div>
    </main>
  );
}
