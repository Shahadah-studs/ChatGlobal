import { supabase } from './supabase';

const AVATAR_PALETTES = [
  'linear-gradient(135deg, #2563eb, #4f46e5)',
  'linear-gradient(135deg, #ec4899, #8b5cf6)',
  'linear-gradient(135deg, #10b981, #059669)',
  'linear-gradient(135deg, #f59e0b, #ea580c)',
  'linear-gradient(135deg, #06b6d4, #3b82f6)',
  'linear-gradient(135deg, #e11d48, #db2777)',
  'linear-gradient(135deg, #84cc16, #16a34a)',
  'linear-gradient(135deg, #a855f7, #6366f1)',
];

export const AVATAR_FRAMES = [
  { id: 'none', label: 'Default', tier: 'free' },
  { id: 'gold', label: '👑 Royal Gold', tier: 'free' },
  { id: 'neon', label: '⚡ Cyber Neon', tier: 'free' },
  { id: 'emerald', label: '🟢 Matrix Glow', tier: 'free' },
  { id: 'pixel', label: '👾 Retro Double', tier: 'free' },
  { id: 'legi_prism', label: '💎 LegiRank Prism', tier: 'legi' },
  { id: 'legi_inferno', label: '🔥 LegiRank Inferno', tier: 'legi' },
  { id: 'owner_divine', label: '🌈 OWNER DIVINE', tier: 'owner' },
];

const liveFrameCache = new Map<string, string>();
const liveColorCache = new Map<string, string>();
const liveIconCache = new Map<string, string | null>();

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

export function syncProfileAppearance(
  username: string,
  frame?: string | null,
  color?: string | null,
  icon?: string | null
) {
  const key = username.toLowerCase();
  if (frame !== undefined) liveFrameCache.set(key, frame || 'none');
  if (color !== undefined && color !== null) liveColorCache.set(key, color);
  if (icon !== undefined) liveIconCache.set(key, icon);

  document.querySelectorAll<HTMLElement>(`.letter-avatar[data-user="${key}"]`).forEach((el) => {
    if (color) el.style.background = color;
    if (frame !== undefined) applyAvatarFrameClass(el, frame || 'none');
    if (icon !== undefined) {
      el.textContent = icon || (username.trim().charAt(0) || '?').toUpperCase();
    }
  });
}

export async function preloadAllAvatarStyles() {
  const { data } = await supabase
    .from('profiles')
    .select('username, avatar_frame, avatar_color, avatar_icon');

  if (!data) return;
  data.forEach(
    (row: {
      username: string;
      avatar_frame?: string;
      avatar_color?: string;
      avatar_icon?: string | null;
    }) => {
      syncProfileAppearance(
        row.username,
        row.avatar_frame || 'none',
        row.avatar_color || null,
        row.avatar_icon ?? null
      );
    }
  );
}

export function getAvatarGradient(username: string): string {
  const cached = liveColorCache.get(username.toLowerCase());
  if (cached) return cached;
  const idx = hashString(username.toLowerCase()) % AVATAR_PALETTES.length;
  return AVATAR_PALETTES[idx];
}

export async function randomizeAvatarGradient(userId: string, username: string): Promise<string> {
  const current = getAvatarGradient(username);
  const choices = AVATAR_PALETTES.filter((p) => p !== current);
  const next = choices[Math.floor(Math.random() * choices.length)];

  syncProfileAppearance(username, undefined, next, undefined);
  await supabase.from('profiles').update({ avatar_color: next }).eq('id', userId);
  return next;
}

export function getAvatarFrame(username: string): string {
  return liveFrameCache.get(username.toLowerCase()) || 'none';
}

export function getAvatarIcon(username: string): string | null {
  return liveIconCache.get(username.toLowerCase()) ?? null;
}

export async function cycleAvatarFrame(
  userId: string,
  username: string,
  isOwner = false,
  hasLegiRank = false
): Promise<string> {
  const allowedFrames = AVATAR_FRAMES.filter((f) => {
    if (f.tier === 'owner') return isOwner;
    if (f.tier === 'legi') return isOwner || hasLegiRank;
    return true;
  });

  const current = getAvatarFrame(username);
  const currentIdx = allowedFrames.findIndex((f) => f.id === current);
  const next = allowedFrames[(currentIdx + 1) % allowedFrames.length];

  syncProfileAppearance(username, next.id, undefined, undefined);
  await supabase.from('profiles').update({ avatar_frame: next.id }).eq('id', userId);
  return next.id;
}

export function applyAvatarFrameClass(el: HTMLElement, frameId: string) {
  AVATAR_FRAMES.forEach((f) => el.classList.remove(`frame-${f.id}`));
  if (frameId && frameId !== 'none') {
    el.classList.add(`frame-${frameId}`);
  }
}

export function createLetterAvatar(username: string, size: 'sm' | 'lg' = 'sm'): HTMLElement {
  const ava = document.createElement('div');
  ava.className = `letter-avatar ${size === 'lg' ? 'ava-lg' : 'ava-sm'}`;
  ava.setAttribute('data-user', username.toLowerCase());
  ava.style.background = getAvatarGradient(username);
  const customIcon = getAvatarIcon(username);
  ava.textContent = customIcon || (username.trim().charAt(0) || '?').toUpperCase();
  ava.title = `View ${username}'s profile`;
  applyAvatarFrameClass(ava, getAvatarFrame(username));
  return ava;
}

export function getUserRankBadge(
  msgCount: number,
  isOwner: boolean,
  hasLegiRank = false
): { title: string; color: string } {
  if (isOwner) return { title: '👑 Platform Owner + LegiRank', color: '#f59e0b' };
  if (hasLegiRank) return { title: '💎 LegiRank VIP', color: '#06b6d4' };
  if (msgCount >= 100) return { title: '🔥 Chat Legend', color: '#ec4899' };
  if (msgCount >= 50) return { title: '⚡ Veteran', color: '#8b5cf6' };
  if (msgCount >= 20) return { title: '💬 Regular', color: '#10b981' };
  if (msgCount >= 5) return { title: '✨ Chatter', color: '#3b82f6' };
  return { title: '🌱 Newcomer', color: '#6b7280' };
}
