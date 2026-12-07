/// <reference types="vite/client" />
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

// Publishable keys are designed for browser use; RLS is the security boundary.
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://egyjkiskxkzrazpgfsnq.supabase.co';
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? 'sb_publishable_UblVU5EjU036h63qfp3jeQ_VC-zsnJc';

export const supabase: SupabaseClient | null =
  supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export type PlayerProfile = {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string;
};

export function usernameFor(user: User): string {
  const preferred = String(user.user_metadata?.username ?? user.email?.split('@')[0] ?? 'player')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 12);
  const base = preferred.length >= 3 ? preferred : 'player';
  return `${base}_${user.id.replace(/-/g, '').slice(0, 6)}`.slice(0, 20);
}

export async function loadOrCreateProfile(user: User): Promise<PlayerProfile> {
  if (!supabase) throw new Error('Supabase не настроен');

  const { data: existing, error: readError } = await supabase
    .from('profiles')
    .select('id, username, avatar_url, bio')
    .eq('id', user.id)
    .maybeSingle();

  if (readError) throw readError;
  if (existing) return existing as PlayerProfile;

  const profile = {
    id: user.id,
    username: usernameFor(user),
    avatar_url: null,
    bio: '',
  };

  const { error: insertError } = await supabase.from('profiles').insert(profile);
  if (insertError && insertError.code !== '23505') throw insertError;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, avatar_url, bio')
    .eq('id', user.id)
    .single();

  if (error) throw error;
  return data as PlayerProfile;
}
