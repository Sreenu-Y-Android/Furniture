import { useState } from 'react';
import { inr } from '../api.js';
import { SignInPrompt } from '../pages/Orders.jsx';
import { useStore } from '../store.jsx';
import { Empty, TopBar } from '../ui.jsx';
import { OrderSummary } from './Dealer.jsx';
import { Load, ReasonButton, Stat, useTab } from './kit.jsx';

const returnWindowClosed = (o) => Date.now() - new Date(o.timeline.find((t) => t.status === 'Delivered')?.at) > 7 * 86400000;

function DealerRow({ dealer: d, act }) {
  const [visited, setVisited] = useState(d.showroomVisited);
  const set = (status, note) => act(`/admin/dealers/${d._id}`, { status, note, showroomVisited: visited });
  return (
    <div className="card">
      <h3>{d.name} · <span className={`badge ${d.status}`}>{d.status}</span></h3>
      <p>{d.address}, {d.city}, {d.state} · {d.phone}</p>
      {d.business && <p className="muted">GSTIN {d.business.gstin} · PAN {d.business.pan} · {d.business.bankHolder}, {d.business.ifsc}, account ••••{d.business.accountLast4}</p>}
      {d.statusNote && <p className="red">{d.statusNote}</p>}
      {d.status !== 'approved' && !d.showroomVisited && (
        <label className="check"><input type="checkbox" checked={visited} onChange={(e) => setVisited(e.target.checked)} /> Physical showroom visit completed</label>
      )}
      <div className="btn-row">
        {d.status !== 'approved' && <button className="btn" onClick={() => set('approved')}>{d.status === 'suspended' ? 'Reinstate' : 'Approve'}</button>}
        {d.status === 'pending' && <ReasonButton label="Reject" onSubmit={(note) => set('rejected', note)} />}
        {d.status === 'approved' && <ReasonButton label="Suspend" onSubmit={(note) => set('suspended', note)} />}
      </div>
    </div>
  );
}

function Console() {
  const [tab, tabs] = useTab(['Overview', 'Dealers', 'Products', 'Orders', 'Reviews', 'Users', 'Activity']);
  return (
    <>
      {tabs}
      <div className="pad">
        {tab === 'Overview' && (
          <Load path="/admin/summary">{(s) => (
            <div className="stats">
              <Stat label="Customers" value={s.customers} />
              <Stat label="Approved dealers" value={s.dealers} />
              <Stat label="Dealers awaiting approval" value={s.pendingDealers} />
              <Stat label="Products awaiting approval" value={s.pendingProducts} />
              <Stat label="Orders" value={s.orders} />
              <Stat label="Order value" value={inr(s.orderValue)} />
              <Stat label={`Commission (${Math.round(s.commissionRate * 100)}%)`} value={inr(s.commission)} />
              <Stat label="Open returns" value={s.openReturns} />
            </div>
          )}</Load>
        )}
        {tab === 'Dealers' && <Load path="/admin/dealers">{(list, act) => list.map((d) => <DealerRow key={d._id} dealer={d} act={act} />)}</Load>}
        {tab === 'Products' && (
          <Load path="/admin/products">{(list, act) => (list.length ? list.map((p) => (
            <div className="card" key={p._id}>
              <h3>{p.name} · {inr(p.price)}{p.mrp > p.price && ` (MRP ${inr(p.mrp)})`}</h3>
              <p className="muted">{p.dealer?.name}, {p.dealer?.city} · {p.category} · {[p.material, p.brand, p.colour, p.dimensions, p.warranty].filter(Boolean).join(' · ')}</p>
              <p>{p.description}</p>
              <div className="thumbs">{p.images.map((src) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="" /></a>)}</div>
              <div className="btn-row">
                <button className="btn" onClick={() => act(`/admin/products/${p._id}`, { status: 'approved' })}>Approve</button>
                <ReasonButton label="Reject" onSubmit={(note) => act(`/admin/products/${p._id}`, { status: 'rejected', note })} />
              </div>
            </div>
          )) : <Empty title="Nothing waiting for approval" />)}</Load>
        )}
        {tab === 'Orders' && (
          <Load path="/admin/orders">{(list, act) => (list.length ? list.map((o) => (
            <OrderSummary key={o.orderId} order={o}>
              <span className="muted">{o.dealerName}</span>
              {['Placed', 'Confirmed', 'Out for delivery'].includes(o.status) && <ReasonButton label="Cancel order" onSubmit={(note) => act(`/admin/orders/${o.orderId}/cancel`, { note })} />}
              {o.returnRequest?.status === 'Requested' && (
                <>
                  <button className="btn" onClick={() => act(`/admin/orders/${o.orderId}/return`, { approve: true })}>Approve return</button>
                  <button className="btn ghost danger" onClick={() => act(`/admin/orders/${o.orderId}/return`, { approve: false })}>Reject return</button>
                </>
              )}
              {o.payout?.status === 'Due' && o.returnRequest?.status !== 'Requested' && returnWindowClosed(o) && <button className="btn ghost" onClick={() => act(`/admin/orders/${o.orderId}/payout`)}>Mark payout paid</button>}
            </OrderSummary>
          )) : <Empty title="No orders yet" />)}</Load>
        )}
        {tab === 'Reviews' && (
          <Load path="/admin/reviews">{(list, act) => (list.length ? list.map((r) => (
            <div className="card" key={r._id}>
              <h3>{'★'.repeat(r.rating)} {r.product?.name}</h3>
              <p>{r.userName}{r.verified && ' · Verified Purchase'}{r.hiddenByAdmin && ' · hidden'}</p>
              <p className="muted">{r.text}</p>
              <button className="btn ghost" onClick={() => act(`/admin/reviews/${r._id}`, { hidden: !r.hiddenByAdmin })}>{r.hiddenByAdmin ? 'Restore' : 'Hide'}</button>
            </div>
          )) : <Empty title="No reviews yet" />)}</Load>
        )}
        {tab === 'Users' && (
          <Load path="/admin/users">{(list, act) => list.map((u) => (
            <div className="card row" key={u._id}>
              <div><h3>{u.name} <span className="badge">{u.role}</span></h3><p className="muted">{u.email}{u.phone && ` · ${u.phone}`}</p></div>
              {u.role !== 'admin' && <button className="btn ghost danger" onClick={() => act(`/admin/users/${u._id}`, { blocked: !u.blocked })}>{u.blocked ? 'Unblock' : 'Block'}</button>}
            </div>
          ))}</Load>
        )}
        {tab === 'Activity' && (
          <Load path="/admin/audit">{(list) => (list.length ? list.map((l) => (
            <p className="card" key={l._id}><b>{l.action}</b> · {l.target}<br /><span className="muted">{l.actor} · {new Date(l.createdAt).toLocaleString('en-IN')}</span></p>
          )) : <Empty title="No admin activity yet" />)}</Load>
        )}
      </div>
    </>
  );
}

export default function Admin() {
  const { user } = useStore();
  return (
    <main>
      <TopBar title="Admin Dashboard"><span className="icon-btn" /></TopBar>
      {!user && <SignInPrompt next="/admin" />}
      {user && user.role !== 'admin' && <Empty title="Admins only" />}
      {user?.role === 'admin' && <Console />}
    </main>
  );
}
