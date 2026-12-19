// Member 3 - Module 3: Favourites. Loads the patient's saved pharmacy / medicine ids once per page and toggles them.
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, errorText } from './api';
import { useAuth } from '../context/AuthContext';

/**
 * Returns { show, has(kind, id), toggle(kind, id), error }.
 * show is false for owners and admins (favourites are a patient feature); visitors see the button and are sent to log in.
 */
export function useFavourites() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isPatient = Boolean(user && user.role === 'patient');
  const [ids, setIds] = useState({ pharmacy: new Set(), medicine: new Set() });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isPatient) return;
    let cancelled = false;
    api('/favourites')
      .then((d) => { if (!cancelled) setIds({ pharmacy: new Set(d.ids.pharmacies.map(String)), medicine: new Set(d.ids.medicines.map(String)) }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isPatient]);

  const has = useCallback((kind, id) => ids[kind].has(String(id)), [ids]);

  const toggle = useCallback(async (kind, id) => {
    if (!user) { navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); return; }
    if (!isPatient) return;
    const key = String(id);
    const saved = ids[kind].has(key);
    const next = (on) => setIds((cur) => {
      const s = new Set(cur[kind]);
      if (on) s.add(key); else s.delete(key);
      return { ...cur, [kind]: s };
    });
    next(!saved); // optimistic
    setError('');
    try {
      if (saved) await api(`/favourites/${kind}/${key}`, { method: 'DELETE' });
      else await api('/favourites', { method: 'POST', body: { kind, id: key } });
    } catch (err) {
      next(saved);
      setError(errorText(err));
    }
  }, [user, isPatient, ids, navigate, location.pathname, location.search]);

  return { show: !user || isPatient, has, toggle, error };
}
