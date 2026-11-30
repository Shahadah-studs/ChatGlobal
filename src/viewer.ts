import { supabase, OWNER_USERNAME, Profile } from './supabase';
import {
  createLetterAvatar,
  getUserRankBadge,
  applyAvatarFrameClass,
} from './avatar';
import { isLegiUser } from './economy';
import { buildProfileEditAndActions, ViewerTargetProfile } from './viewerActions';

let modalOverlay: HTMLElement | null = null;
let latestViewerProfile: Profile | null = null;

function extractUsernameFromPath(): string | null {
  const path = window.location.pathname;
  if (!path.startsWith('/users/')) return null;
  const raw = path.slice('/users/'.length).replace(/\/$/, '');
  return raw ? decodeURIComponent(raw) : null;
}

function ensureModal(): HTMLElement {
  if (modalOverlay) return modalOverlay;

  modalOverlay = document.createElement('div');
  modalOverlay.id = 'profile-modal-overlay';
  modalOverlay.className = 'modal-overlay hidden';
  modalOverlay.innerHTML = `
    <div class="profile-modal-card">
      <div class="modal-header">
        <span>USER PROFILE</span>
        <button id="close-profile-modal" class="del-msg-btn">X</button>
      </div>
      <div id="profile-modal-body" class="modal-body"></div>
    </div>
  `;
  document.body.appendChild(modalOverlay);

  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeProfileModal(true);
  });

  document
    .getElementById('close-profile-modal')
    ?.addEventListener('click', () => closeProfileModal(true));

  window.addEventListener('popstate', () => {
    const userFromPath = extractUsernameFromPath();
    if (userFromPath) {
      openProfileModal(userFromPath, latestViewerProfile, false);
    } else {
      closeProfileModal(false);
    }
  });

  return modalOverlay;
}

export function closeProfileModal(updateUrl = true) {
  modalOverlay?.classList.add('hidden');
  if (updateUrl && window.location.pathname.startsWith('/users/')) {
    window.history.pushState({}, '', '/');
  }
}

export function checkUrlForProfile(viewerProfile: Profile | null) {
  latestViewerProfile = viewerProfile;
  const params = new URLSearchParams(window.location.search);
  const queryUser = params.get('u');
  const targetUser = queryUser || extractUsernameFromPath();

  if (targetUser) {
    const cleanUrl = `/users/${encodeURIComponent(targetUser)}`;
    window.history.replaceState({ profile: targetUser }, '', cleanUrl);
    openProfileModal(targetUser, viewerProfile, false);
  }
}

export async function openProfileModal(
  targetUsername: string,
  viewerProfile: Profile | null,
  updateUrl = true
) {
  latestViewerProfile = viewerProfile;
  const overlay = ensureModal();
  const body = document.getElementById('profile-modal-body') as HTMLElement;
  body.innerHTML = `<p class="subtitle">Loading ${targetUsername}'s profile...</p>`;
  overlay.classList.remove('hidden');

  if (updateUrl) {
    const profilePath = `/users/${encodeURIComponent(targetUsername)}`;
    if (window.location.pathname !== profilePath) {
      window.history.pushState({ profile: targetUsername }, '', profilePath);
    }
  }

  const [profileRes, countRes] = await Promise.all([
    supabase.from('profiles').select('*').ilike('username', targetUsername).single(),
    supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .ilike('username', targetUsername),
  ]);

  const target = profileRes.data as ViewerTargetProfile | null;
  const msgCount = countRes.count ?? 0;

  if (!target) {
    body.innerHTML = `<p class="status-msg">User "${targetUsername}" not found.</p>`;
    return;
  }

  const isTargetOwner = target.username.toLowerCase() === OWNER_USERNAME;
  const targetHasLegi = isLegiUser(target);
  const isViewerOwner = viewerProfile?.username.toLowerCase() === OWNER_USERNAME;
  const isSelf = viewerProfile?.id === target.id;
  const joinedDate = (target as any).created_at
    ? new Date((target as any).created_at).toLocaleDateString()
    : 'Member';
  const rank = getUserRankBadge(msgCount, isTargetOwner, targetHasLegi);

  body.innerHTML = '';

  const topRow = document.createElement('div');
  topRow.className = 'modal-profile-top';

  const bigAva = createLetterAvatar(target.username, 'lg');
  if (target.avatar_color) bigAva.style.background = target.avatar_color;
  if (target.avatar_frame) applyAvatarFrameClass(bigAva, target.avatar_frame);
  if (target.avatar_icon) bigAva.textContent = target.avatar_icon;

  const infoCol = document.createElement('div');

  const nameHeading = document.createElement('h3');
  nameHeading.textContent = target.username;
  if (isTargetOwner) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = '[OWNER]';
    nameHeading.appendChild(badge);
  }

  const statusLine = document.createElement('p');
  statusLine.className = 'subtitle';
  statusLine.style.marginBottom = '4px';
  statusLine.textContent = target.is_banned ? 'Status: BANNED' : 'Status: Active';

  const rankPill = document.createElement('span');
  rankPill.className = 'rank-pill';
  rankPill.style.background = rank.color;
  rankPill.textContent = rank.title;

  infoCol.append(nameHeading, statusLine, rankPill);
  topRow.append(bigAva, infoCol);

  const coinsDisplay = isTargetOwner ? '∞ CG' : `${target.cg_coins || 0} CG`;
  const replyMod = (target.reply_count || 0) % 60;

  const statsGrid = document.createElement('div');
  statsGrid.className = 'modal-stats';
  statsGrid.innerHTML = `
    <div class="stat-box">
      <span class="stat-label">CG COINS</span>
      <span class="stat-val">🪙 ${coinsDisplay}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">REPLY BONUS (60 = +10 CG)</span>
      <span class="stat-val">↩ ${replyMod}/60</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">MESSAGES SENT</span>
      <span class="stat-val">${msgCount}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">JOINED</span>
      <span class="stat-val">${joinedDate}</span>
    </div>
  `;

  body.append(topRow, statsGrid);

  buildProfileEditAndActions(body, {
    target,
    viewerProfile,
    bigAva,
    isSelf,
    isTargetOwner,
    isViewerOwner,
    targetHasLegi,
    onReloadProfile: (nextUser, shouldUpdateUrl) =>
      openProfileModal(nextUser, viewerProfile, shouldUpdateUrl),
    onCloseModal: () => closeProfileModal(true),
  });
}
