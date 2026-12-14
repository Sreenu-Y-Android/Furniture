import { Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, inr } from '../api.js';
import { CITIES, useStore } from '../store.jsx';
import { Empty, Status, TopBar } from '../ui.jsx';

// Server-side price quote for the current cart.
function useQuote(cart) {
  const [quote, setQuote] = useState({});
  const key = JSON.stringify(cart);
  useEffect(() => {
    if (!cart.length) return undefined;
    let live = true;
    api('/quote', { method: 'POST', body: { items: cart } })
      .then((data) => live && setQuote({ data }))
      .catch((error) => live && setQuote({ error }));
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return quote;
}

export function Breakdown({ breakdown: b }) {
  return (
    <dl className="card breakdown">
      {[['Product price', b.products], ['Delivery', b.delivery], ['Installation', b.installation], ['GST (18%)', b.gst]].map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{inr(v)}</dd></div>
      ))}
      <div className="total"><dt>Total</dt><dd>{inr(b.total)}</dd></div>
    </dl>
  );
}

export function Cart() {
  const { cart, setQty, setCart, t } = useStore();
  const { data, error } = useQuote(cart);
  if (!cart.length) {
    return <main><TopBar title="Cart" /><Empty title="Your cart is empty"><Link className="btn" to="/products">Browse furniture</Link></Empty></main>;
  }
  return (
    <main>
      <TopBar title="Cart" />
      {error && <Empty title={error.message}><button className="btn" onClick={() => setCart([])}>Empty cart</button></Empty>}
      {!error && !data && <Status loading />}
      {!error && data && (
        <div className="cart-layout">
          <div>
          {data.items.filter((i) => cart.some((c) => c.productId === i.product)).map((i) => (
            <div className="list-item" key={i.product}>
              <img src={i.image} alt="" />
              <div>
                <h3>{i.name}</h3>
                <p className="muted">{i.dealerName}</p>
                <p><b>{inr(i.price)}</b></p>
                {i.qty > i.stock && <p className="red">Only {i.stock} in stock</p>}
                <div className="qty">
                  <button onClick={() => setQty(i.product, i.qty - 1)} aria-label="Decrease"><Minus size={14} /></button>
                  <span>{i.qty}</span>
                  <button onClick={() => setQty(i.product, i.qty + 1)} disabled={i.qty >= i.stock} aria-label="Increase"><Plus size={14} /></button>
                  <button onClick={() => setQty(i.product, 0)} aria-label="Remove"><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          ))}
          </div>
          <aside>
          <Breakdown breakdown={data.breakdown} />
          <div className="pad">
            {data.items.some((i) => i.qty > i.stock)
              ? <button className="btn wide" disabled>Reduce quantity to continue</button>
              : <Link className="btn wide" to="/checkout">{t('Proceed to Checkout')}</Link>}
          </div>
          </aside>
        </div>
      )}
    </main>
  );
}

export function Checkout() {
  const { cart, setCart, user, place } = useStore();
  const { data } = useQuote(cart);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState(false);

  if (!user) return <Navigate to="/profile?next=/checkout" replace />;
  if (!cart.length && !placed) return <Navigate to="/cart" replace />;

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const submit = async (e) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.target));
    const { preferredDate, preferredSlot, ...address } = form;
    setBusy(true);
    setError('');
    try {
      const { orders } = await api('/orders', { method: 'POST', body: { items: cart, address, preferredDate, preferredSlot } });
      setPlaced(true);
      // One order is created per dealer.
      navigate(orders.length > 1 ? `/orders?new=${orders.length}` : `/orders/${orders[0].orderId}?new=1`, { replace: true });
      setCart([]);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main>
      <TopBar title="Checkout" />
      <form className="form pad" onSubmit={submit}>
        <h2>Delivery address</h2>
        <input name="name" required defaultValue={user.name} placeholder="Full name" aria-label="Full name" />
        <input name="phone" required defaultValue={user.phone} inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit mobile number" placeholder="Mobile number" aria-label="Mobile number" />
        <input name="line" required placeholder="House no, street, area" aria-label="Address" />
        <input name="city" required defaultValue={place.state ? place.name : ''} placeholder="City / town" aria-label="City" />
        <select name="state" defaultValue={place.state || CITIES[0].state} aria-label="State">
          <option>Telangana</option>
          <option>Andhra Pradesh</option>
        </select>
        <input name="pincode" required inputMode="numeric" pattern="5[0-9]{5}" title="6-digit PIN code" placeholder="PIN code" aria-label="PIN code" />
        <h2>Preferred delivery</h2>
        <input type="date" name="preferredDate" min={tomorrow} aria-label="Preferred date" />
        <select name="preferredSlot" aria-label="Preferred time">
          <option>9 AM – 12 PM</option>
          <option>12 PM – 4 PM</option>
          <option>4 PM – 8 PM</option>
        </select>
        <h2>Payment</h2>
        <p className="card">💵 Cash on Delivery <span className="muted">(online payment is coming soon)</span></p>
        {data && <Breakdown breakdown={data.breakdown} />}
        {error && <p className="red" role="alert">{error}</p>}
        <button className="btn wide" disabled={busy || !data}>{busy ? 'Placing order…' : 'Place Order'}</button>
      </form>
    </main>
  );
}
