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
  { id: 'none', label: 'Default', ownerOnly: false },
  { id: 'gold', label: '👑 Royal Gold', ownerOnly: false },
  { id: 'neon', label: '⚡ Cyber Neon', ownerOnly: false },
  { id: 'emerald', label: '🟢 Matrix Glow', ownerOnly: false },
  { id: 'pixel', label: '👾 Retro Double', ownerOnly: false },
  { id: 'owner_divine', label: '🌈 OWNER DIVINE', ownerOnly: true },
];

const liveFrameCache = new Map<string, string>();
const liveColorCache = new Map<string, string>();

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

export function syncProfileAppearance(username: string, frame?: string | null, color?: string | null) {
  const key = username.toLowerCase();
  if (frame) liveFrameCache.set(key, frame);
  if (color) liveColorCache.set(key, color);

  document.querySelectorAll<HTMLElement>(`.letter-avatar[data-user="${key}"]`).forEach((el) => {
    if (color) el.style.background = color;
    if (frame) applyAvatarFrameClass(el, frame);
  });
}

export async function preloadAllAvatarStyles() {
  const { data } = await supabase
    .from('profiles')
    .select('username, avatar_frame, avatar_color');

  if (!data) return;
  data.forEach((row: { username: string; avatar_frame?: string; avatar_color?: string }) => {
    syncProfileAppearance(row.username, row.avatar_frame || 'none', row.avatar_color || null);
  });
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

  syncProfileAppearance(username, undefined, next);
  await supabase.from('profiles').update({ avatar_color: next }).eq('id', userId);
  return next;
}

export function getAvatarFrame(username: string): string {
  return liveFrameCache.get(username.toLowerCase()) || 'none';
}

export async function cycleAvatarFrame(
  userId: string,
  username: string,
  isOwner = false
): Promise<string> {
  const allowedFrames = AVATAR_FRAMES.filter((f) => !f.ownerOnly || isOwner);
  const current = getAvatarFrame(username);
  const currentIdx = allowedFrames.findIndex((f) => f.id === current);
  const next = allowedFrames[(currentIdx + 1) % allowedFrames.length];

  syncProfileAppearance(username, next.id, undefined);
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
  ava.textContent = (username.trim().charAt(0) || '?').toUpperCase();
  ava.title = `View ${username}'s profile`;
  applyAvatarFrameClass(ava, getAvatarFrame(username));
  return ava;
}

export function getUserRankBadge(msgCount: number, isOwner: boolean): { title: string; color: string } {
  if (isOwner) return { title: '👑 Platform Owner', color: '#f59e0b' };
  if (msgCount >= 100) return { title: '🔥 Chat Legend', color: '#ec4899' };
  if (msgCount >= 50) return { title: '⚡ Veteran', color: '#8b5cf6' };
  if (msgCount >= 20) return { title: '💬 Regular', color: '#10b981' };
  if (msgCount >= 5) return { title: '✨ Chatter', color: '#3b82f6' };
  return { title: '🌱 Newcomer', color: '#6b7280' };
}
