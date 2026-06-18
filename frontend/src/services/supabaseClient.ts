import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;

export const backendApiUrl =
  (import.meta.env.VITE_BACKEND_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://127.0.0.1:8000';

export const callRpc = async <T>(name: string, args?: Record<string, unknown>): Promise<T> => {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await supabase.rpc(name, args ?? {});

  if (error) {
    throw error;
  }

  return data as T;
};