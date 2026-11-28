import { supabase, OWNER_USERNAME, Profile } from './supabase';
import {
  createLetterAvatar,
  randomizeAvatarGradient,
  getUserRankBadge,
  cycleAvatarFrame,
  applyAvatarFrameClass,
  AVATAR_FRAMES,
  getAvatarFrame,
} from './avatar';

let modalOverlay: HTMLElement | null = null;
let latestViewerProfile: Profile | null = null;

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
    const pathMatch = window.location.pathname.match(/^\/users\/([^/]+)\/?$/);
    if (pathMatch) {
      openProfileModal(decodeURIComponent(pathMatch[1]), latestViewerProfile, false);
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
  const pathMatch = window.location.pathname.match(/^\/users\/([^/]+)\/?$/);

  const targetUser = queryUser || (pathMatch ? decodeURIComponent(pathMatch[1]) : null);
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
    supabase.from('messages').select('*', { count: 'exact', head: true }).ilike('username', targetUsername),
  ]);

  const target = profileRes.data as Profile | null;
  const msgCount = countRes.count ?? 0;

  if (!target) {
    body.innerHTML = `<p class="status-msg">User "${targetUsername}" not found.</p>`;
    return;
  }

  const isTargetOwner = target.username.toLowerCase() === OWNER_USERNAME;
  const isViewerOwner = viewerProfile?.username.toLowerCase() === OWNER_USERNAME;
  const isSelf = viewerProfile?.id === target.id;
  const joinedDate = (target as any).created_at
    ? new Date((target as any).created_at).toLocaleDateString()
    : 'Member';
  const rank = getUserRankBadge(msgCount, isTargetOwner);

  body.innerHTML = '';

  const topRow = document.createElement('div');
  topRow.className = 'modal-profile-top';

  const bigAva = createLetterAvatar(target.username, 'lg');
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

  const statsGrid = document.createElement('div');
  statsGrid.className = 'modal-stats';
  statsGrid.innerHTML = `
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

  const editWrap = document.createElement('div');
  editWrap.className = 'edit-username-box hidden';

  const editInput = document.createElement('input');
  editInput.type = 'text';
  editInput.value = target.username;
  editInput.maxLength = 24;
  editInput.placeholder = 'Enter new username (letters, numbers, _)';

  const saveNameBtn = document.createElement('button');
  saveNameBtn.type = 'button';
  saveNameBtn.className = 'retro-btn small';
  saveNameBtn.textContent = 'SAVE';

  const editError = document.createElement('p');
  editError.className = 'status-msg';
  editError.style.marginTop = '4px';

  saveNameBtn.onclick = async () => {
    const cleanName = editInput.value.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanName)) {
      editError.textContent = 'Use 3–24 letters, numbers, or underscores only.';
      return;
    }
    if (cleanName.toLowerCase() === OWNER_USERNAME && !isTargetOwner) {
      editError.textContent = 'USERNAME TAKEN!';
      return;
    }

    saveNameBtn.disabled = true;
    saveNameBtn.textContent = 'SAVING...';

    const { error } = await supabase
      .from('profiles')
      .update({ username: cleanName })
      .eq('id', target.id);

    if (error) {
      saveNameBtn.disabled = false;
      saveNameBtn.textContent = 'SAVE';
      editError.textContent = error.message.toLowerCase().includes('unique')
        ? 'USERNAME TAKEN!'
        : `ERROR: ${error.message}`;
      return;
    }

    const topDisplay = document.getElementById('current-user-display');
    if (topDisplay) topDisplay.textContent = cleanName;
    if (viewerProfile) viewerProfile.username = cleanName;

    openProfileModal(cleanName, viewerProfile, true);
  };

  const editRow = document.createElement('div');
  editRow.className = 'chat-input-row';
  editRow.append(editInput, saveNameBtn);
  editWrap.append(editRow, editError);
  body.appendChild(editWrap);

  const actionRow = document.createElement('div');
  actionRow.className = 'modal-actions';

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'retro-btn small';
  shareBtn.textContent = '🔗 COPY PROFILE LINK';
  shareBtn.onclick = async () => {
    const shareUrl = `${window.location.origin}/users/${encodeURIComponent(target.username)}`;
    await navigator.clipboard.writeText(shareUrl);
    shareBtn.textContent = '✅ COPIED!';
    setTimeout(() => {
      shareBtn.textContent = '🔗 COPY PROFILE LINK';
    }, 2000);
  };
  actionRow.appendChild(shareBtn);

  if (isSelf) {
    if (!isTargetOwner) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'retro-btn small';
      editBtn.textContent = '✏️ EDIT USERNAME';
      editBtn.onclick = () => {
        editWrap.classList.toggle('hidden');
        editInput.focus();
      };
      actionRow.appendChild(editBtn);
    }

        const rerollBtn = document.createElement('button');
    rerollBtn.type = 'button';
    rerollBtn.className = 'retro-btn small';
    rerollBtn.textContent = '🎲 RANDOMIZE AVATAR COLOR';
    rerollBtn.onclick = async () => {
      const nextGrad = await randomizeAvatarGradient(target.id, target.username);
      bigAva.style.background = nextGrad;
    };
    actionRow.appendChild(rerollBtn);

    const frameBtn = document.createElement('button');
    frameBtn.type = 'button';
    frameBtn.className = 'retro-btn small';
    const currentFrameObj = AVATAR_FRAMES.find((f) => f.id === getAvatarFrame(target.username));
    frameBtn.textContent = `FRAME: ${currentFrameObj?.label || 'Default'}`;
    frameBtn.onclick = async () => {
      const nextId = await cycleAvatarFrame(target.id, target.username);
      const nextObj = AVATAR_FRAMES.find((f) => f.id === nextId);
      frameBtn.textContent = `FRAME: ${nextObj?.label || 'Default'}`;
      applyAvatarFrameClass(bigAva, nextId);
    };
    actionRow.appendChild(frameBtn);


    const frameBtn = document.createElement('button');
    frameBtn.type = 'button';
    frameBtn.className = 'retro-btn small';
    const currentFrameObj = AVATAR_FRAMES.find((f) => f.id === getAvatarFrame(target.username));
    frameBtn.textContent = `FRAME: ${currentFrameObj?.label || 'Default'}`;
    frameBtn.onclick = () => {
      const nextId = cycleAvatarFrame(target.username);
      const nextObj = AVATAR_FRAMES.find((f) => f.id === nextId);
      frameBtn.textContent = `FRAME: ${nextObj?.label || 'Default'}`;
      applyAvatarFrameClass(bigAva, nextId);
      document
        .querySelectorAll<HTMLElement>(`.letter-avatar[data-user="${target.username.toLowerCase()}"]`)
        .forEach((el) => applyAvatarFrameClass(el, nextId));
    };
    actionRow.appendChild(frameBtn);
  }

  if (isViewerOwner && !isTargetOwner) {
    const kickBtn = document.createElement('button');
    kickBtn.className = 'retro-btn small';
    kickBtn.textContent = 'KICK USER';
    kickBtn.onclick = async () => {
      await supabase
        .from('profiles')
        .update({ kick_count: (target.kick_count || 0) + 1 })
        .eq('id', target.id);
      alert(`Kicked ${target.username}!`);
      closeProfileModal(true);
    };

    const banBtn = document.createElement('button');
    banBtn.className = 'retro-btn small danger';

banBtn.textContent = target.is_banned ? 'UNBAN USER' : 'BAN USER';
banBtn.onclick = async () => {
await supabase
.from('profiles')
.update({ is_banned: !target.is_banned })
.eq('id', target.id);
openProfileModal(target.username, viewerProfile, false);
};
actionRow.append(kickBtn, banBtn);
}
body.appendChild(actionRow);
}
