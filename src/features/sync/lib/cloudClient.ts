import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null | undefined;

/** В сборку попадает только публичный ключ. Доступ к строкам ограничивает RLS в базе. */
export function getCloudClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  client = url && key ? createClient(url, key) : null;
  return client;
}
