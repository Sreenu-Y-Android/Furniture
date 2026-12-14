import { Bell, CalendarDays, GitCompare, Heart, MessageSquare, Navigation, Share2, ShieldCheck, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, discount, inr, useApi } from '../api.js';
import { useStore } from '../store.jsx';
import { ProductCard, Rating, SectionHead, Status, StockLabel, TopBar } from '../ui.jsx';

export const directionsUrl = (d) => `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`;

function Reviews({ productId, reviews, onSaved }) {
  const { user, setToast, isCustomer } = useStore();
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api(`/products/${productId}/reviews`, { method: 'POST', body: { rating: stars, text: body } });
      setStars(0);
      setBody('');
      setToast('Thank you for your review');
      onSaved();
    } catch (err) {
      setToast(err.message);
    }
  };

  return (
    <section className="pad">
      <h2>Reviews</h2>
      {!reviews.length && <p className="muted">No written reviews yet.</p>}
      {reviews.map((r) => (
        <div className="card" key={r._id}>
          <b>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</b> {r.userName}
          {r.verified && <span className="badge">Verified Purchase</span>}
          {r.text && <p>{r.text}</p>}
        </div>
      ))}
      {!isCustomer ? null : user ? (
        <form onSubmit={submit}>
          <div className="stars" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} role="radio" aria-checked={stars === n} aria-label={`${n} stars`} onClick={() => setStars(n)}>
                <Star size={26} fill={n <= stars ? '#f5b301' : 'none'} stroke="#c98f00" />
              </button>
            ))}
          </div>
          {stars > 0 && (
            <>
              <textarea rows={3} maxLength={800} value={body} onChange={(e) => setBody(e.target.value)} placeholder="How is it? (optional)" aria-label="Your review" />
              <button className="btn">Post review</button>
            </>
          )}
        </form>
      ) : <p className="muted"><Link to="/profile" className="green">Sign in</Link> to rate this product.</p>}
    </section>
  );
}

export default function ProductPage() {
  const { id } = useParams();
  const { query, addToCart, cart, wishlist, toggleWish, compare, toggleCompare, viewed, user, setToast, t, isCustomer } = useStore();
  const { data, loading, error, reload } = useApi(`/products/${id}?${query}`);
  const navigate = useNavigate();
  const [message, setMessage] = useState(null);

  useEffect(() => { if (data) viewed(data.product._id); }, [data, viewed]);

  if (!data) return <main><TopBar title="Product" /><Status loading={loading} error={error} /></main>;
  const { product: p, similar, reviews } = data;
  const off = discount(p);
  const wished = wishlist.includes(p._id);

  const buyNow = () => {
    if (!cart.some((i) => i.productId === p._id)) addToCart(p._id);
    navigate('/cart');
  };

  const share = async () => {
    const payload = { title: p.name, text: `${p.name} – ${inr(p.price)}`, url: window.location.href };
    try {
      if (navigator.share) await navigator.share(payload);
      else { await navigator.clipboard.writeText(payload.url); setToast('Link copied'); }
    } catch { /* share sheet closed */ }
  };

  const send = async (e) => {
    e.preventDefault();
    try {
      const thread = await api('/threads', { method: 'POST', body: { productId: p._id, message } });
      navigate(`/chat/${thread.id}`);
    } catch (err) {
      setToast(err.message);
    }
  };

  const notifyMe = () => {
    if (!user) return navigate('/profile');
    if (!wished) toggleWish(p._id);
    return setToast('We will notify you when it is back');
  };

  return (
    <main>
      <TopBar title={p.name} />
      <div className="product-layout">
      <div className="gallery">{p.images.map((src) => <img key={src} src={src} alt={p.name} />)}</div>
      <section className="pad">
        <div className="title-row">
          <h2>{p.name}</h2>
          {isCustomer && (
            <button className="icon-btn" onClick={() => toggleWish(p._id)} aria-pressed={wished} aria-label="Wishlist">
              <Heart size={22} fill={wished ? '#d32f2f' : 'none'} stroke={wished ? '#d32f2f' : 'currentColor'} />
            </button>
          )}
          <button className="icon-btn" onClick={share} aria-label="Share"><Share2 size={20} /></button>
        </div>
        <p className="price big">
          <b>{inr(p.price)}</b> {off > 0 && <><s>{inr(p.mrp)}</s> <span className="green">{off}% off</span></>}
        </p>
        <p className="meta"><Rating value={p.rating} count={p.ratingCount} /><StockLabel stock={p.stock} /></p>
        <p className="muted">GST, delivery and installation are shown in your cart before you pay. Delivery in about {p.deliveryDays} days.</p>
        <p>{p.description}</p>
        {isCustomer && <div className="btn-row">
          <button className="btn ghost" onClick={() => toggleCompare(p._id)}><GitCompare size={15} /> {compare.includes(p._id) ? 'Remove from compare' : 'Compare'}</button>
          {compare.length > 1 && <Link className="btn ghost" to="/compare">View comparison ({compare.length})</Link>}
        </div>}
        <dl className="specs">
          {[['Material', p.material], ['Brand', p.brand], ['Colour', p.colour], ['Size (W × D × H)', p.dimensions], ['Warranty', p.warranty],
            ['Installation', p.installationCharge ? inr(p.installationCharge) : 'Not needed']].filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>

        <div className="card">
          <Link to={`/store/${p.dealer._id}`}>
            <h3>{p.dealer.name} <ShieldCheck size={16} className="green" aria-label="Verified dealer" /></h3>
            <p className="muted">{p.dealer.address}{p.dealer.distance != null && ` · ${p.dealer.distance} km`}</p>
          </Link>
          <p><span className={p.dealer.isOpen ? 'green' : 'red'}>{p.dealer.isOpen ? 'Open now' : 'Closed now'}</span> · {p.dealer.opensAt}–{p.dealer.closesAt}</p>
          <div className="btn-row">
            <a className="btn ghost" href={directionsUrl(p.dealer)} target="_blank" rel="noreferrer"><Navigation size={15} /> Directions</a>
            {isCustomer && (
              <>
                <button className="btn ghost" onClick={() => (user ? setMessage('') : navigate('/profile'))}><MessageSquare size={15} /> Ask dealer</button>
                <Link className="btn ghost" to={`/store/${p.dealer._id}?visit=1`}><CalendarDays size={15} /> Book visit</Link>
              </>
            )}
          </div>
          {message !== null && (
            <form onSubmit={send}>
              <textarea required maxLength={1000} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Only this dealer can see your message" aria-label="Message to dealer" />
              <button className="btn">Send message</button>
            </form>
          )}
        </div>
      </section>
      {isCustomer && <div className="action-bar">
        {p.stock ? (
          <>
            <button className="btn ghost" onClick={() => addToCart(p._id)}>{t('Add to Cart')}</button>
            <button className="btn" onClick={buyNow}>{t('Buy Now')}</button>
          </>
        ) : (
          <>
            <button className="btn ghost" disabled>{t('Out of stock')}</button>
            <button className="btn" onClick={notifyMe}><Bell size={15} /> Notify me</button>
          </>
        )}
      </div>}
      </div>

      <Reviews productId={p._id} reviews={reviews} onSaved={reload} />

      {similar.length > 0 && (
        <>
          <SectionHead title="Similar Products" />
          <div className="row3 scroll">{similar.map((s) => <ProductCard key={s._id} product={s} />)}</div>
        </>
      )}

    </main>
  );
}
