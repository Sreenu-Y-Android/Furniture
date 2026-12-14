import { CircleCheck, Download } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, inr, useApi } from '../api.js';
import { useStore } from '../store.jsx';
import { Empty, Status, TopBar } from '../ui.jsx';
import { Breakdown } from './Cart.jsx';

const STEPS = ['Placed', 'Confirmed', 'Out for delivery', 'Delivered'];
const date = (d) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const SignInPrompt = ({ next }) => (
  <Empty title="Sign in to see this">
    <Link className="btn" to={`/profile?next=${next}`}>Sign in</Link>
  </Empty>
);

export function Orders() {
  const { user } = useStore();
  const [params] = useSearchParams();
  const { data, loading, error } = useApi(user ? '/orders' : null);
  return (
    <main>
      <TopBar title="My Orders" />
      {!user && <SignInPrompt next="/orders" />}
      {user && <Status loading={loading} error={error} />}
      {user && data && !data.length && <Empty title="No orders yet"><Link className="btn" to="/products">Start shopping</Link></Empty>}
      {params.get('new') && (
        <div className="success"><CircleCheck size={40} /><h2>Orders confirmed!</h2><p>Your cart had {params.get('new')} dealers, so you have one order for each.</p></div>
      )}
      {user && data?.map((o) => (
        <Link key={o.orderId} to={`/orders/${o.orderId}`} className="list-item">
          <img src={o.items[0].image} alt="" />
          <div>
            <h3>{o.items.map((i) => i.name).join(', ')}</h3>
            <p className="muted">{o.orderId} · {date(o.createdAt)}</p>
            <p><b>{inr(o.breakdown.total)}</b> · <span className={o.status === 'Cancelled' ? 'red' : 'green'}>{o.status}</span></p>
          </div>
        </Link>
      ))}
    </main>
  );
}

export function OrderDetail() {
  const { orderId } = useParams();
  const [params] = useSearchParams();
  const { user, setToast } = useStore();
  const { data: o, loading, error, reload } = useApi(user ? `/orders/${encodeURIComponent(orderId)}` : null);
  const [reason, setReason] = useState(null);

  if (!user) return <main><TopBar title="Order" /><SignInPrompt next={`/orders/${orderId}`} /></main>;
  if (!o) return <main><TopBar title="Order" /><Status loading={loading} error={error} /></main>;
  const reached = (step) => o.timeline.find((t) => t.status === step);

  const steps = o.status === 'Cancelled'
    ? ['Placed', 'Cancelled']
    : [...STEPS, ...o.timeline.filter((t) => t.status.startsWith('Return')).map((t) => t.status)];

  const act = async (action, body) => {
    try {
      await api(`/orders/${o.orderId}/${action}`, { method: 'POST', body });
      setReason(null);
      reload();
    } catch (err) {
      setToast(err.message);
    }
  };
  const cancel = () => window.confirm('Cancel this order?') && act('cancel');
  const delivered = reached('Delivered');
  const canReturn = o.status === 'Delivered' && !o.returnRequest?.status && Date.now() - new Date(delivered?.at) < 7 * 86400000;


  return (
    <main className="invoice">
      <TopBar title={o.orderId} />
      {params.get('new') && o.status === 'Placed' && (
        <div className="success"><CircleCheck size={40} /><h2>Order confirmed!</h2><p>Order ID {o.orderId}</p></div>
      )}
      <section className="pad">
        <ol className="timeline">
          {steps.map((s) => (
            <li key={s} className={reached(s) ? 'done' : ''}>
              <b>{s}</b>
              {reached(s) && <small>{date(reached(s).at)}{reached(s).note && ` · ${reached(s).note}`}</small>}
            </li>
          ))}
        </ol>
        <h3>{o.dealerName}</h3>
        {o.items.map((i) => (
          <p key={i.product} className="line-item"><span>{i.name} × {i.qty}</span><b>{inr(i.price * i.qty)}</b></p>
        ))}
        <Breakdown breakdown={o.breakdown} />
        <p className="card">
          <b>{o.address.name}</b> · {o.address.phone}<br />
          {o.address.line}, {o.address.city}, {o.address.state} – {o.address.pincode}<br />
          <span className="muted">Cash on Delivery{o.preferredDate && ` · Preferred: ${o.preferredDate}, ${o.preferredSlot}`}</span>
        </p>
        {o.proofImage && <img className="proof" src={o.proofImage} alt="Delivery proof" />}
        <div className="btn-row no-print">
          {o.status === 'Out for delivery' && <button className="btn" onClick={() => act('received')}>I received it</button>}
          {canReturn && reason === null && <button className="btn ghost" onClick={() => setReason('')}>Request return</button>}
          <button className="btn ghost" onClick={() => window.print()}><Download size={15} /> Order summary</button>
          {o.status === 'Placed' && <button className="btn ghost danger" onClick={cancel}>Cancel order</button>}
        </div>
        {reason !== null && (
          <form className="no-print" onSubmit={(e) => { e.preventDefault(); act('return', { reason }); }}>
            <textarea required rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you returning it?" aria-label="Return reason" />
            <button className="btn">Send return request</button>
          </form>
        )}
      </section>
    </main>
  );
}
