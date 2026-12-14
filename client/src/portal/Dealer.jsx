import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, inr, uploadImage, useApi } from '../api.js';
import { SignInPrompt } from '../pages/Orders.jsx';
import { CITIES, useStore } from '../store.jsx';
import { Empty, Status, TopBar } from '../ui.jsx';
import { Load, ReasonButton, Stat, useTab } from './kit.jsx';

const values = (form) => Object.fromEntries(new FormData(form));

function Application({ previous, onDone }) {
  const { setToast, user } = useStore();
  const [point, setPoint] = useState({ lat: CITIES[0].lat, lng: CITIES[0].lng });
  const pick = (name) => {
    const city = CITIES.find((c) => c.name === name);
    if (city) setPoint({ lat: city.lat, lng: city.lng });
  };
  const locate = () => navigator.geolocation?.getCurrentPosition(
    ({ coords }) => setPoint({ lat: coords.latitude.toFixed(5), lng: coords.longitude.toFixed(5) }),
    () => setToast('Allow location access'),
  );
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/dealer/application', { method: 'POST', body: values(e.target) });
      onDone();
    } catch (err) {
      setToast(err.message);
    }
  };
  const input = (name, label, extra) => <input name={name} required placeholder={label} aria-label={label} {...extra} />;
  return (
    <form className="form pad" onSubmit={submit}>
      <h2>Sell on FurnitureHub</h2>
      <p className="muted">No monthly fee. We charge a commission on successful orders. Our team visits your showroom before approval.</p>
      {previous && <p className="red">Previous application rejected: {previous.statusNote}</p>}
      {input('name', 'Showroom name')}
      {input('address', 'Street and area')}
      <select name="city" onChange={(e) => pick(e.target.value)} aria-label="City">
        {CITIES.map((c) => <option key={c.name}>{c.name}</option>)}
      </select>
      <select name="state" aria-label="State"><option>Telangana</option><option>Andhra Pradesh</option></select>
      <div className="pair">
        {input('lat', 'Latitude', { value: point.lat, onChange: (e) => setPoint({ ...point, lat: e.target.value }) })}
        {input('lng', 'Longitude', { value: point.lng, onChange: (e) => setPoint({ ...point, lng: e.target.value }) })}
      </div>
      <button type="button" className="btn ghost" onClick={locate}>I am at the showroom: use my location</button>
      {input('phone', 'Showroom mobile number', { defaultValue: user.phone, inputMode: 'numeric' })}
      <textarea name="description" rows={3} placeholder="About your showroom" aria-label="About your showroom" />
      <h2>Business verification</h2>
      {input('gstin', 'GSTIN')}
      {input('pan', 'PAN')}
      {input('bankHolder', 'Bank account holder')}
      {input('accountNumber', 'Bank account number', { inputMode: 'numeric', autoComplete: 'off' })}
      {input('ifsc', 'IFSC code')}
      <p className="muted">Only the last 4 digits of your account number are stored.</p>
      <button className="btn wide">Submit application</button>
    </form>
  );
}

function ProductForm({ product, onClose }) {
  const { setToast } = useStore();
  const categories = useApi('/categories').data;
  const [images, setImages] = useState(product.images || []);
  const [busy, setBusy] = useState(false);

  const addPhotos = async (e) => {
    setBusy(true);
    try {
      for (const file of [...e.target.files].slice(0, 6 - images.length)) {
        const url = await uploadImage(file);
        setImages((list) => [...list, url]);
      }
    } catch (err) {
      setToast(err.message || 'Could not upload that photo');
    }
    setBusy(false);
    e.target.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api(product._id ? `/dealer/products/${product._id}` : '/dealer/products', {
        method: product._id ? 'PUT' : 'POST',
        body: { ...values(e.target), images },
      });
      setToast(product._id ? 'Saved' : 'Sent for approval');
      onClose();
    } catch (err) {
      setToast(err.message);
    }
  };

  const field = (name, label, extra) => (
    <label>{label}<input name={name} defaultValue={product[name] ?? ''} {...extra} /></label>
  );
  const number = { type: 'number', min: 0 };
  if (!categories) return <Status loading />;
  return (
    <form className="form card" onSubmit={submit}>
      <h2>{product._id ? 'Edit product' : 'New product'}</h2>
      {field('name', 'Name', { required: true, maxLength: 100 })}
      <label>Category
        <select name="category" defaultValue={product.category}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
      </label>
      <div className="pair">{field('price', 'Selling price ₹', { ...number, required: true, min: 1 })}{field('mrp', 'MRP ₹', number)}</div>
      <div className="pair">{field('stock', 'Stock', { ...number, required: true })}{field('deliveryDays', 'Delivery days', { ...number, min: 1, defaultValue: product.deliveryDays ?? 7 })}</div>
      <div className="pair">{field('material', 'Material')}{field('brand', 'Brand')}</div>
      <div className="pair">{field('colour', 'Colour')}{field('dimensions', 'Size (W × D × H)')}</div>
      <div className="pair">{field('warranty', 'Warranty')}{field('installationCharge', 'Installation ₹', number)}</div>
      <label>Description<textarea name="description" rows={3} defaultValue={product.description} /></label>
      <div className="thumbs">
        {images.map((src) => (
          <button type="button" key={src} onClick={() => setImages(images.filter((x) => x !== src))} title="Remove photo">
            <img src={src} alt="" /><i>×</i>
          </button>
        ))}
      </div>
      <label>Photos (up to 6)<input type="file" accept="image/*" multiple onChange={addPhotos} disabled={busy || images.length >= 6} /></label>
      <p className="muted">Price and stock changes go live immediately. Other changes are checked by our team first.</p>
      <div className="btn-row">
        <button className="btn" disabled={busy}>{busy ? 'Uploading…' : 'Save'}</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

function Products() {
  const [editing, setEditing] = useState(null);
  if (editing) return <ProductForm product={editing} onClose={() => setEditing(null)} />;
  return (
    <>
      <button className="btn" onClick={() => setEditing({})}>+ Add product</button>
      <Load path="/dealer/products">{(list, act) => list.map((p) => (
        <div className="card row" key={p._id}>
          <img src={p.images[0]} alt="" />
          <div>
            <h3>{p.name}</h3>
            <p>{inr(p.price)} · stock {p.stock} · <span className={`badge ${p.status}`}>{p.status}</span></p>
            {p.statusNote && <p className="red">{p.statusNote}</p>}
          </div>
          <button className="btn ghost" onClick={() => setEditing(p)}>Edit</button>
          <button className="btn ghost danger" onClick={() => window.confirm(`Delete ${p.name}?`) && act(`/dealer/products/${p._id}`, undefined, 'DELETE')}>Delete</button>
        </div>
      ))}</Load>
    </>
  );
}

export function OrderSummary({ order: o, children }) {
  return (
    <div className="card">
      <h3>{o.orderId} · <span className="badge">{o.status}</span></h3>
      <p>{o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}</p>
      <p><b>{inr(o.breakdown.total)}</b> (Cash on Delivery){o.payout && ` · payout ${inr(o.payout.amount)} ${o.payout.status.toLowerCase()}`}</p>
      <p className="muted">{o.address.name} · {o.address.phone} · {o.address.line}, {o.address.city} {o.address.pincode}
        {o.preferredDate && ` · wants ${o.preferredDate}, ${o.preferredSlot}`}</p>
      {o.returnRequest?.status && <p className="red">Return {o.returnRequest.status.toLowerCase()}: {o.returnRequest.reason}</p>}
      {o.proofImage && <a className="green" href={o.proofImage} target="_blank" rel="noreferrer">View delivery photo</a>}
      <div className="btn-row">{children}</div>
    </div>
  );
}

function DealerOrders() {
  const { setToast } = useStore();
  return (
    <Load path="/dealer/orders">{(list, act) => (list.length ? list.map((o) => {
      const move = (status, extra) => act(`/dealer/orders/${o.orderId}/status`, { status, ...extra });
      const deliver = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          await move('Delivered', { proofImage: await uploadImage(file) });
        } catch (err) {
          setToast(err.message);
        }
      };
      return (
        <OrderSummary key={o.orderId} order={o}>
          {o.status === 'Placed' && <button className="btn" onClick={() => move('Confirmed')}>Confirm order</button>}
          {o.status === 'Confirmed' && <button className="btn" onClick={() => move('Out for delivery')}>Out for delivery</button>}
          {o.status === 'Out for delivery' && <label className="btn file">Mark delivered (add photo)<input type="file" accept="image/*" onChange={deliver} /></label>}
          {['Placed', 'Confirmed'].includes(o.status) && <ReasonButton label="Cancel order" onSubmit={(note) => move('Cancelled', { note })} />}
          {o.returnRequest?.status === 'Requested' && (
            <>
              <button className="btn" onClick={() => act(`/dealer/orders/${o.orderId}/return`, { approve: true })}>Approve return</button>
              <button className="btn ghost danger" onClick={() => act(`/dealer/orders/${o.orderId}/return`, { approve: false })}>Reject return</button>
            </>
          )}
        </OrderSummary>
      );
    }) : <Empty title="No orders yet" />)}</Load>
  );
}

function Requests() {
  return (
    <Load path="/dealer/custom-requests">{(list, act) => (list.length ? list.map((r) => (
      <div className="card" key={r._id}>
        <h3>{r.details}</h3>
        <p className="muted">{r.category} · Qty {r.quantity}{r.budget ? ` · Budget ${inr(r.budget)}` : ''} · {r.status}</p>
        {r.won && <p className="green"><b>You won this.</b> Call {r.userName} on {r.phone}.</p>}
        {r.quote && <p>Your quote: <b>{inr(r.quote.price)}</b>, {r.quote.days} days</p>}
        {!r.quote && r.status === 'Open' && (
          <form className="reason" onSubmit={(e) => { e.preventDefault(); act(`/dealer/custom-requests/${r._id}/quote`, values(e.target)); }}>
            <input name="price" type="number" min="1" required placeholder="Price ₹" aria-label="Price" />
            <input name="days" type="number" min="1" required placeholder="Days" aria-label="Delivery days" />
            <input name="note" placeholder="Note" aria-label="Note" />
            <button className="btn">Send quote</button>
          </form>
        )}
      </div>
    )) : <Empty title="No requests in your city yet" />)}</Load>
  );
}

function Portal() {
  const [tab, tabs] = useTab(['Overview', 'Products', 'Orders', 'Messages', 'Visits', 'Requests', 'Store']);
  return (
    <>
      {tabs}
      <div className="pad">
        {tab === 'Overview' && (
          <Load path="/dealer/summary">{(s) => (
            <>
              <div className="stats">
                <Stat label="Sales delivered" value={inr(s.revenue)} />
                <Stat label="Open orders" value={s.open} />
                <Stat label="Delivered" value={s.delivered} />
                <Stat label="Cancelled" value={s.cancelled} />
                <Stat label="Payout due" value={inr(s.payoutDue)} />
                <Stat label="Enquiries" value={s.enquiries} />
              </div>
              <div className="card"><h3>Low stock</h3>{s.lowStock.length ? s.lowStock.map((p) => <p key={p.name}>{p.name}: <b className="red">{p.stock}</b></p>) : <p className="muted">All good.</p>}</div>
              <div className="card"><h3>Best sellers</h3>{s.bestSellers.length ? s.bestSellers.map(([name, n]) => <p key={name}>{name}: {n} sold</p>) : <p className="muted">No deliveries yet.</p>}</div>
            </>
          )}</Load>
        )}
        {tab === 'Products' && <Products />}
        {tab === 'Orders' && <DealerOrders />}
        {tab === 'Messages' && (
          <Load path="/dealer/threads">{(list) => (list.length ? list.map((c) => (
            <Link key={c._id} to={`/chat/${c._id}`} className="card block">
              <b>{c.userName}</b> · {c.product?.name}<br /><span className="muted">{c.messages.at(-1)?.from === 'customer' ? 'Customer: ' : 'You: '}{c.messages.at(-1)?.text}</span>
            </Link>
          )) : <Empty title="No enquiries yet" />)}</Load>
        )}
        {tab === 'Visits' && (
          <Load path="/dealer/appointments">{(list, act) => (list.length ? list.map((v) => (
            <div className="card" key={v._id}>
              <h3>{v.name} · {v.phone}</h3>
              <p>{v.type === 'showroom' ? 'Showroom visit' : 'Home measurement'} · {v.date} {v.slot} · <span className="badge">{v.status}</span></p>
              {(v.address || v.note) && <p className="muted">{[v.address, v.note].filter(Boolean).join(' · ')}</p>}
              {v.status === 'Requested' && (
                <div className="btn-row">
                  <button className="btn" onClick={() => act(`/dealer/appointments/${v._id}`, { status: 'Confirmed' })}>Confirm</button>
                  <button className="btn ghost danger" onClick={() => act(`/dealer/appointments/${v._id}`, { status: 'Declined' })}>Decline</button>
                </div>
              )}
            </div>
          )) : <Empty title="No visits requested" />)}</Load>
        )}
        {tab === 'Requests' && <Requests />}
        {tab === 'Store' && (
          <Load path="/dealer/store">{(s, act) => (
            <form className="form card" onSubmit={(e) => { e.preventDefault(); act('/dealer/store', values(e.target), 'PUT'); }}>
              <h2>{s.name}</h2>
              <div className="pair">
                <label>Opens<input type="time" name="opensAt" defaultValue={s.opensAt} /></label>
                <label>Closes<input type="time" name="closesAt" defaultValue={s.closesAt} /></label>
              </div>
              <label>Delivery charge per order ₹<input type="number" min="0" name="deliveryCharge" defaultValue={s.deliveryCharge} /></label>
              <label>Mobile<input name="phone" defaultValue={s.phone} /></label>
              <label>Description<textarea name="description" rows={3} defaultValue={s.description} /></label>
              <button className="btn">Save</button>
            </form>
          )}</Load>
        )}
      </div>
    </>
  );
}

export default function Dealer() {
  const { user, refreshUser } = useStore();
  const application = useApi(user ? '/dealer/application' : null);
  const dealer = application.data?.dealer;
  const done = () => { application.reload(); refreshUser(); };
  return (
    <main>
      <TopBar title="Dealer Portal"><span className="icon-btn" /></TopBar>
      {!user && <SignInPrompt next="/dealer" />}
      {user && !application.data && <Status loading={application.loading} error={application.error} />}
      {user && application.data && (!dealer || dealer.status === 'rejected') && <Application previous={dealer} onDone={done} />}
      {dealer?.status === 'pending' && <Empty title="Application received"><p className="muted">We will verify your documents and visit your showroom. You will be notified.</p></Empty>}
      {dealer?.status === 'suspended' && <Empty title="Account suspended"><p>{dealer.statusNote}</p><p className="muted">To appeal, contact marketplace support with your showroom name.</p></Empty>}
      {user && dealer?.status === 'approved' && <Portal />}
    </main>
  );
}
