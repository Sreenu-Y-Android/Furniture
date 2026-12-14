import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from './api.js';
import { translate } from './i18n.js';

export const CITIES = [
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { name: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941 },
  { name: 'Karimnagar', state: 'Telangana', lat: 18.4386, lng: 79.1288 },
  { name: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648 },
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  { name: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365 },
  { name: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192 },
];

function usePersisted(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value]);
  return [value, setValue];
}

// Each role has its own screens. A dealer counts as one only once approved.
export const roleOf = (user) => (user?.role === 'admin' ? 'admin' : user?.dealer?.status === 'approved' ? 'dealer' : 'customer');
export const HOME = { admin: '/admin', dealer: '/dealer', customer: '/' };

const Store = createContext(null);
export const useStore = () => useContext(Store);

export function StoreProvider({ children }) {
  const [place, setPlace] = usePersisted('fh.place', CITIES[0]);
  const [cart, setCart] = usePersisted('fh.cart', []);
  const [wishlist, setWishlist] = usePersisted('fh.wishlist', []);
  const [recent, setRecent] = usePersisted('fh.recent', []);
  const [voiceLang, setVoiceLang] = usePersisted('fh.voiceLang', 'en-IN');
  const [seenNotices, setSeenNotices] = usePersisted('fh.seenNotices', false);
  const [lang, setLang] = usePersisted('fh.lang', 'en');
  const [theme, setTheme] = usePersisted('fh.theme', 'light');
  const [compare, setCompare] = usePersisted('fh.compare', []);
  const [user, setUser] = useState(null);
  const [unread, setUnread] = useState(0);
  // False until a saved sign-in has been checked, so screens don't flash the wrong role.
  const [ready, setReady] = useState(() => !localStorage.getItem('fh.token'));
  const { pathname } = useLocation();

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    if (!user) return setUnread(0);
    api('/notifications').then((list) => setUnread(list.filter((n) => !n.read).length)).catch(() => {});
    return undefined;
  }, [user, pathname]);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const logout = useCallback(() => {
    // Stop this device receiving the account's notifications.
    const device = localStorage.getItem('fh.push');
    if (device) {
      api('/push/token', { method: 'DELETE', body: { token: device } }).catch(() => {});
      localStorage.removeItem('fh.push');
    }
    localStorage.removeItem('fh.token');
    setUser(null);
    setWishlist([]);
    setRecent([]);
  }, [setWishlist, setRecent]);

  useEffect(() => {
    if (!localStorage.getItem('fh.token')) return;
    api('/auth/me')
      .then((me) => { setUser(me); setWishlist(me.wishlist); })
      .catch((e) => e.status === 401 && logout())
      .finally(() => setReady(true));
  }, [logout, setWishlist]);

  const login = ({ token, user: me }) => {
    localStorage.setItem('fh.token', token);
    setUser(me);
    // Keep anything saved while browsing as a guest.
    const merged = [...new Set([...me.wishlist, ...wishlist])];
    setWishlist(merged);
    api('/wishlist', { method: 'PUT', body: { ids: merged } }).catch(() => {});
  };

  const toggleWish = (id) => {
    const next = wishlist.includes(id) ? wishlist.filter((x) => x !== id) : [...wishlist, id];
    setWishlist(next);
    if (user) api('/wishlist', { method: 'PUT', body: { ids: next } }).catch(() => setToast('Could not save wishlist'));
  };

  const setQty = useCallback((productId, qty) => {
    setCart((c) => {
      if (qty < 1) return c.filter((i) => i.productId !== productId);
      const found = c.some((i) => i.productId === productId);
      return found ? c.map((i) => (i.productId === productId ? { ...i, qty } : i)) : [...c, { productId, qty }];
    });
  }, [setCart]);

  const addToCart = (productId) => {
    setQty(productId, (cart.find((i) => i.productId === productId)?.qty || 0) + 1);
    setToast('Added to cart');
  };

  const viewed = useCallback(
    (id) => setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, 10)),
    [setRecent],
  );

  const toggleCompare = (id) => {
    if (compare.includes(id)) return setCompare(compare.filter((x) => x !== id));
    if (compare.length >= 3) return setToast('You can compare up to 3 products');
    setCompare([...compare, id]);
    return setToast('Added to compare');
  };

  const refreshUser = useCallback(() => api('/auth/me').then(setUser).catch(() => {}), []);

  const value = {
    lang, setLang, theme, setTheme,
    t: (s) => translate(lang, s),
    compare, toggleCompare,
    unread, setUnread, refreshUser,
    place, setPlace,
    query: `lat=${place.lat}&lng=${place.lng}`,
    cart, setCart, setQty, addToCart,
    wishlist, toggleWish,
    recent, viewed,
    voiceLang, setVoiceLang,
    seenNotices, setSeenNotices,
    user, login, logout, ready,
    role: roleOf(user), isCustomer: roleOf(user) === 'customer',
    toast, setToast,
  };
  return <Store.Provider value={value}>{children}</Store.Provider>;
}
