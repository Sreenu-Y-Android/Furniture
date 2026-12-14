import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Notifications, Profile, Wishlist } from './pages/Account.jsx';
import { Categories, Listing } from './pages/Browse.jsx';
import { Chat, Chats, Compare, CustomRequests, Visits } from './pages/Engage.jsx';
import { Cart, Checkout } from './pages/Cart.jsx';
import Home from './pages/Home.jsx';
import { OrderDetail, Orders } from './pages/Orders.jsx';
import Admin from './portal/Admin.jsx';
import Dealer from './portal/Dealer.jsx';
import ProductPage from './pages/Product.jsx';
import { StorePage, Stores } from './pages/Stores.jsx';
import { HOME, StoreProvider, useStore } from './store.jsx';
import { BottomNav, Empty, Toast } from './ui.jsx';
import { DesktopHeader, Footer } from './desktop.jsx';
import './styles.css';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

// Shopping screens are for customers (and guests); other roles go to their own console.
function CustomerOnly({ children }) {
  const { ready, role } = useStore();
  if (!ready) return <div className="spinner" role="status" aria-label="Loading" />;
  return role === 'customer' ? children : <Navigate to={HOME[role]} replace />;
}
const shop = (page) => <CustomerOnly>{page}</CustomerOnly>;

// The dealer and admin consoles use a wide layout without the shopping tabs.
function Shell({ children }) {
  const { pathname } = useLocation();
  const console = /^\/(dealer|admin)\b/.test(pathname);
  return (
    <div className={console ? 'app wide' : 'app'}>
      <DesktopHeader />
      {children}
      {!console && <Footer />}
      {!console && <BottomNav />}
      <Toast />
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <ScrollTop />
        <Shell>
          <Routes>
            <Route path="/" element={shop(<Home />)} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/products" element={<Listing />} />
            <Route path="/product/:id" element={<ProductPage />} />
            <Route path="/stores" element={<Stores />} />
            <Route path="/store/:id" element={<StorePage />} />
            <Route path="/cart" element={shop(<Cart />)} />
            <Route path="/checkout" element={shop(<Checkout />)} />
            <Route path="/orders" element={shop(<Orders />)} />
            <Route path="/orders/:orderId" element={shop(<OrderDetail />)} />
            <Route path="/wishlist" element={shop(<Wishlist />)} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/chats" element={<Chats />} />
            <Route path="/chat/:id" element={<Chat />} />
            <Route path="/visits" element={shop(<Visits />)} />
            <Route path="/custom" element={shop(<CustomRequests />)} />
            <Route path="/compare" element={shop(<Compare />)} />
            <Route path="/dealer" element={<Dealer />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<Empty title="Page not found" />} />
          </Routes>
        </Shell>
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
