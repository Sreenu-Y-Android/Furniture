import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { useStore } from '../store.jsx';
import { Status } from '../ui.jsx';

export function useTab(tabs) {
  const [params, setParams] = useSearchParams();
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : tabs[0];
  const bar = (
    <div className="console-tabs">
      {tabs.map((name) => (
        <button key={name} className={name === tab ? 'on' : ''} onClick={() => setParams({ tab: name }, { replace: true })}>{name}</button>
      ))}
    </div>
  );
  return [tab, bar];
}

// Load `path` and give children the data plus `act`, which posts and then reloads.
export function Load({ path, children }) {
  const { setToast } = useStore();
  const { data, loading, error, reload } = useApi(path);
  const act = async (url, body, method = 'POST') => {
    try {
      await api(url, { method, body });
      setToast('Saved');
      reload();
      return true;
    } catch (err) {
      setToast(err.message);
      return false;
    }
  };
  return data ? children(data, act, reload) : <Status loading={loading} error={error} retry={reload} />;
}

export const Stat = ({ label, value }) => <div className="stat"><b>{value}</b><span>{label}</span></div>;

// A button that asks for a reason before acting.
export function ReasonButton({ label, onSubmit }) {
  const [reason, setReason] = useState(null);
  if (reason === null) return <button className="btn ghost danger" onClick={() => setReason('')}>{label}</button>;
  return (
    <form className="reason" onSubmit={(e) => { e.preventDefault(); onSubmit(reason); setReason(null); }}>
      <input autoFocus required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" aria-label="Reason" />
      <button className="btn">{label}</button>
      <button type="button" className="link" onClick={() => setReason(null)}>Close</button>
    </form>
  );
}
