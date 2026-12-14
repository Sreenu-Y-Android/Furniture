import { useEffect, useState } from 'react';

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('fh.token');
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': body instanceof Blob ? body.type : 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && (body instanceof Blob ? body : JSON.stringify(body)),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(data?.error || 'Cannot reach the server');
    error.status = res.status;
    throw error;
  }
  return data;
}

// GET `path`, refetching when it changes. Stale responses are ignored.
export function useApi(path) {
  const [state, setState] = useState({ loading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    api(path)
      .then((data) => live && setState({ data, path }))
      .catch((error) => live && setState({ error, path }));
    return () => { live = false; };
  }, [path, version]);
  const stale = state.path !== path;
  return {
    data: stale ? undefined : state.data,
    error: stale ? undefined : state.error,
    loading: stale,
    reload: () => setVersion((v) => v + 1),
  };
}

export const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
export const discount = (p) => (p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0);

// Shrink a photo in the browser before uploading it.
export async function uploadImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  return (await api('/images', { method: 'POST', body: blob })).url;
}

// True on laptop-sized screens; matches the breakpoint in styles.css.
export function useDesktop() {
  const media = window.matchMedia('(min-width: 900px)');
  const [wide, setWide] = useState(media.matches);
  useEffect(() => {
    const change = () => setWide(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return wide;
}
