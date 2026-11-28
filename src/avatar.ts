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
  { id: 'none', label: 'Default' },
  { id: 'gold', label: '👑 Royal Gold' },
  { id: 'neon', label: '⚡ Cyber Neon' },
  { id: 'emerald', label: '🟢 Matrix Glow' },
  { id: 'pixel', label: '👾 Retro Double' },
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

export function getAvatarGradient(username: string): string {
  const customMap = JSON.parse(localStorage.getItem('chatglobal-avatar-colors') || '{}');
  if (customMap[username.toLowerCase()]) {
    return customMap[username.toLowerCase()];
  }
  const idx = hashString(username.toLowerCase()) % AVATAR_PALETTES.length;
  return AVATAR_PALETTES[idx];
}

export function randomizeAvatarGradient(username: string): string {
  const current = getAvatarGradient(username);
  const choices = AVATAR_PALETTES.filter((p) => p !== current);
  const next = choices[Math.floor(Math.random() * choices.length)];
  const customMap = JSON.parse(localStorage.getItem('chatglobal-avatar-colors') || '{}');
  customMap[username.toLowerCase()] = next;
  localStorage.setItem('chatglobal-avatar-colors', JSON.stringify(customMap));
  return next;
}

export function getAvatarFrame(username: string): string {
  const frameMap = JSON.parse(localStorage.getItem('chatglobal-avatar-frames') || '{}');
  return frameMap[username.toLowerCase()] || 'none';
}

export function cycleAvatarFrame(username: string): string {
  const current = getAvatarFrame(username);
  const currentIdx = AVATAR_FRAMES.findIndex((f) => f.id === current);
  const next = AVATAR_FRAMES[(currentIdx + 1) % AVATAR_FRAMES.length];
  const frameMap = JSON.parse(localStorage.getItem('chatglobal-avatar-frames') || '{}');
  frameMap[username.toLowerCase()] = next.id;
  localStorage.setItem('chatglobal-avatar-frames', JSON.stringify(frameMap));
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
