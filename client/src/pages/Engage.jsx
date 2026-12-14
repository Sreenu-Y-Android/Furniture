import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, discount, inr, useApi } from '../api.js';
import { useStore } from '../store.jsx';
import { Empty, Status, TopBar } from '../ui.jsx';
import { SignInPrompt } from './Orders.jsx';

export const tomorrow = () => new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export function Chats() {
  const { user } = useStore();
  const { data, loading, error } = useApi(user ? '/threads' : null);
  return (
    <main>
      <TopBar title="Messages" />
      {!user && <SignInPrompt next="/chats" />}
      {user && <Status loading={loading} error={error} />}
      {user && data && !data.length && <Empty title="No messages yet" />}
      {user && data?.map((c) => (
        <Link key={c._id} to={`/chat/${c._id}`} className="list-item">
          <div>
            <h3>{c.dealer?.name}</h3>
            <p className="muted">{c.product?.name}</p>
            <p>{c.messages.at(-1)?.text}</p>
          </div>
        </Link>
      ))}
    </main>
  );
}

export function Chat() {
  const { id } = useParams();
  const { user, setToast } = useStore();
  const { data, loading, error, reload } = useApi(user ? `/threads/${id}` : null);
  const [message, setMessage] = useState('');
  const end = useRef(null);
  const count = data?.messages.length;

  useEffect(() => {
    const timer = setInterval(reload, 8000);
    return () => clearInterval(timer);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [count]);

  const send = async (e) => {
    e.preventDefault();
    try {
      await api(`/threads/${id}/messages`, { method: 'POST', body: { message } });
      setMessage('');
      reload();
    } catch (err) {
      setToast(err.message);
    }
  };

  if (!user) return <main><TopBar title="Messages" /><SignInPrompt next={`/chat/${id}`} /></main>;
  if (!data) return <main><TopBar title="Messages" /><Status loading={loading} error={error} /></main>;
  return (
    <main>
      <TopBar title={data.side === 'dealer' ? data.userName : data.dealer?.name} />
      <p className="note">About {data.product?.name}</p>
      <div className="messages">
        {data.messages.map((m) => (
          <p key={`${m.at}${m.from}`} className={m.from === data.side ? 'me' : ''}>{m.text}</p>
        ))}
        <span ref={end} />
      </div>
      <form className="composer" onSubmit={send}>
        <input required maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message" aria-label="Message" />
        <button className="btn" aria-label="Send"><Send size={16} /></button>
      </form>
    </main>
  );
}

export function Visits() {
  const { user, setToast } = useStore();
  const { data, loading, error, reload } = useApi(user ? '/appointments' : null);
  const cancel = async (id) => {
    try {
      await api(`/appointments/${id}/cancel`, { method: 'POST' });
      reload();
    } catch (err) {
      setToast(err.message);
    }
  };
  return (
    <main>
      <TopBar title="My Visits" />
      {!user && <SignInPrompt next="/visits" />}
      {user && <Status loading={loading} error={error} />}
      {user && data && !data.length && <Empty title="No visits booked"><Link className="btn" to="/stores">Find a store</Link></Empty>}
      <div className="pad">
        {user && data?.map((v) => (
          <div className="card" key={v._id}>
            <h3>{v.dealer?.name}</h3>
            <p>{v.type === 'showroom' ? 'Showroom visit' : 'Home measurement'} · {v.date} {v.slot}</p>
            <p><b>{v.status}</b></p>
            {['Requested', 'Confirmed'].includes(v.status) && <button className="btn ghost danger" onClick={() => cancel(v._id)}>Cancel</button>}
          </div>
        ))}
      </div>
    </main>
  );
}

export function CustomRequests() {
  const { user, place, setToast } = useStore();
  const { data, reload } = useApi(user ? '/custom-requests' : null);
  const categories = useApi('/categories').data;

  const submit = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await api('/custom-requests', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setToast('Sent to dealers in your city');
      reload();
    } catch (err) {
      setToast(err.message);
    }
  };
  const accept = async (id, dealerId) => {
    try {
      await api(`/custom-requests/${id}/accept`, { method: 'POST', body: { dealerId } });
      setToast('Accepted. The dealer will call you.');
      reload();
    } catch (err) {
      setToast(err.message);
    }
  };

  if (!user) return <main><TopBar title="Custom & Bulk Orders" /><SignInPrompt next="/custom" /></main>;
  return (
    <main>
      <TopBar title="Custom & Bulk Orders" />
      <form className="form pad" onSubmit={submit}>
        <p className="muted">Describe what you need. Verified dealers in your city send quotations.</p>
        <select name="category" required aria-label="Furniture type">
          {categories?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <textarea name="details" required maxLength={1000} rows={3} placeholder="Size, material, colour, anything else" aria-label="Details" />
        <input name="quantity" type="number" min="1" max="500" defaultValue="1" aria-label="Quantity" />
        <input name="budget" type="number" min="0" placeholder="Budget in ₹ (optional)" aria-label="Budget" />
        <input name="city" required defaultValue={place.state ? place.name : ''} placeholder="City" aria-label="City" />
        <input name="phone" required defaultValue={user.phone} inputMode="numeric" placeholder="Mobile number" aria-label="Mobile number" />
        <p className="muted">Your number is shared only with the dealer whose quotation you accept.</p>
        <button className="btn wide">Request quotations</button>
      </form>
      <div className="pad">
        {data?.map((r) => (
          <div className="card" key={r._id}>
            <h3>{r.details}</h3>
            <p className="muted">{r.city} · Qty {r.quantity}{r.budget ? ` · Budget ${inr(r.budget)}` : ''} · {r.status}</p>
            {!r.quotes.length && <p className="muted">Waiting for quotations…</p>}
            {r.quotes.map((q) => (
              <div className="quote" key={q.dealer}>
                <span><b>{inr(q.price)}</b> · {q.days} days<br />{q.dealerName}{q.note && ` — ${q.note}`}</span>
                {r.status === 'Open' && <button className="btn" onClick={() => accept(r._id, q.dealer)}>Accept</button>}
                {r.acceptedDealer === q.dealer && <span className="badge">Accepted</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </main>
  );
}

export function Compare() {
  const { compare, toggleCompare } = useStore();
  const { data, loading, error } = useApi(compare.length ? `/products?ids=${compare.join(',')}` : null);
  const list = data?.filter((p) => compare.includes(p._id));
  const rows = [
    ['Price', (p) => inr(p.price)],
    ['Discount', (p) => (discount(p) ? `${discount(p)}%` : '—')],
    ['Rating', (p) => `${p.rating} ★ (${p.ratingCount})`],
    ['Dealer', (p) => p.dealer.name],
    ['Delivery', (p) => `${p.deliveryDays} days`],
    ['Material', (p) => p.material],
    ['Brand', (p) => p.brand],
    ['Size', (p) => p.dimensions],
    ['Warranty', (p) => p.warranty],
    ['Stock', (p) => (p.stock ? `${p.stock} available` : 'Out of stock')],
  ];
  return (
    <main>
      <TopBar title="Compare" />
      {!compare.length && <Empty title="Nothing to compare"><Link className="btn" to="/products">Browse furniture</Link></Empty>}
      {compare.length > 0 && <Status loading={loading} error={error} />}
      {compare.length > 0 && list && (
        <div className="table-wrap">
          <table className="compare">
            <thead>
              <tr>
                <th />
                {list.map((p) => (
                  <th key={p._id}>
                    <Link to={`/product/${p._id}`}><img src={p.images[0]} alt="" />{p.name}</Link>
                    <button className="link" onClick={() => toggleCompare(p._id)}>Remove</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label}><th>{label}</th>{list.map((p) => <td key={p._id}>{value(p) || '—'}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
