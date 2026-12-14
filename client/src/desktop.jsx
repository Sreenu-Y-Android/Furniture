// Header and footer for laptop-sized screens. Phones use the bottom tabs instead (see styles.css).
import { Bell, Box, Heart, LayoutDashboard, Sofa, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useApi } from './api.js';
import { HOME, useStore } from './store.jsx';
import { CartButton, LocationPicker, SearchBar } from './ui.jsx';

const Brand = () => {
  const { t, role } = useStore();
  return (
    <Link to={HOME[role]} className="dh-brand">
      <Sofa className="logo" size={36} />
      <span className="brand">
        <strong>Furniture<em>Hub</em></strong>
        <small>{t('Local Furniture Marketplace')}</small>
      </span>
    </Link>
  );
};

export function DesktopHeader() {
  const { user, role, unread, t } = useStore();
  const { pathname, search } = useLocation();
  const shopping = role === 'customer';
  const categories = useApi(shopping ? '/categories' : null).data;
  const q = new URLSearchParams(search).get('q') || '';
  const item = (to, Icon, label, badge) => (
    <Link to={to} className={pathname === to ? 'dh-link on' : 'dh-link'}>
      <span className="dh-icon"><Icon size={21} />{badge && <i className="red-dot" />}</span>
      {t(label)}
    </Link>
  );
  const tab = (to, label) => (
    <Link key={to} to={to} className={pathname + search === to ? 'on' : ''}>{t(label)}</Link>
  );

  return (
    <header className="desktop-header">
      <div className="dh-main wrap">
        <Brand />
        {shopping && <LocationPicker />}
        <div className="dh-search">{shopping && <SearchBar key={q} initial={q} />}</div>
        <nav>
          {shopping ? (
            <>
              {item('/wishlist', Heart, 'Wishlist')}
              {item('/orders', Box, 'Orders')}
            </>
          ) : item(HOME[role], LayoutDashboard, 'Dashboard')}
          {item('/notifications', Bell, 'Notifications', unread > 0)}
          {item('/profile', User, user ? user.name.split(' ')[0] : 'Sign in')}
          {shopping && <span className="dh-link"><CartButton /></span>}
        </nav>
      </div>
      {shopping && (
        <div className="dh-cats">
          <div className="wrap">
            {tab('/products', 'All Furniture')}
            {categories?.map((c) => tab(`/products?category=${c.slug}`, c.name))}
            {tab('/products?offers=1', 'Offers')}
            {tab('/products?sort=new&new=1', 'New Arrivals')}
            {tab('/stores', 'Stores')}
          </div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const { role } = useStore();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div>
          <Brand />
          <p>Furniture from independent, verified showrooms in Andhra Pradesh and Telangana.</p>
        </div>
        {role === 'customer' && (
          <>
            <nav>
              <h3>Shop</h3>
              <Link to="/products">All furniture</Link>
              <Link to="/products?offers=1">Offers</Link>
              <Link to="/stores">Stores near you</Link>
              <Link to="/custom">Custom and bulk orders</Link>
            </nav>
            <nav>
              <h3>Your account</h3>
              <Link to="/orders">Orders</Link>
              <Link to="/wishlist">Wishlist</Link>
              <Link to="/visits">Showroom visits</Link>
              <Link to="/chats">Messages</Link>
            </nav>
            <nav>
              <h3>Sell</h3>
              <Link to="/dealer">Sell on FurnitureHub</Link>
            </nav>
          </>
        )}
      </div>
    </footer>
  );
}
