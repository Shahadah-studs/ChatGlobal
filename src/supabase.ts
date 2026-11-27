import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const OWNER_USERNAME = 'shahadah_studios';

export interface Profile {
  id: string;
  username: string;
  is_owner: boolean;
  is_banned: boolean;
  kick_count: number;
}

export interface ChatMessage {
  id: number;
  user_id: string;
  username: string;
  content: string;
  created_at: string;
}
