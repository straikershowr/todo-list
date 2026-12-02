import { useEffect, useState } from 'react';
import { getCloudClient } from '../lib/cloudClient';

export interface CloudUser { id: string; email?: string }

/** Сеанс хранит SDK; пароли остаются только в форме и уходят напрямую в Supabase Auth по HTTPS. */
export function useCloudAuth() {
  const client = getCloudClient();
  const [user, setUser] = useState<CloudUser | null>(null);
  const [ready, setReady] = useState(!client);
  useEffect(() => {
    if (!client) return;
    let active = true;
    void client.auth.getSession().then(({ data }) => {
      if (active) { setUser(data.session?.user ?? null); setReady(true); }
    }).catch(() => { if (active) setReady(true); });
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (active) { setUser(session?.user ?? null); setReady(true); }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [client]);

  return { client, user, ready };
}
