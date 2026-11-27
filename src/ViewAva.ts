import { supabase, OWNER_USERNAME, Profile } from './supabase';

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

export function createLetterAvatar(username: string, size: 'sm' | 'lg' = 'sm'): HTMLElement {
  const ava = document.createElement('div');
  ava.className = `letter-avatar ${size === 'lg' ? 'ava-lg' : 'ava-sm'}`;
  ava.style.background = getAvatarGradient(username);
  ava.textContent = (username.trim().charAt(0) || '?').toUpperCase();
  ava.title = `View ${username}'s profile`;
  return ava;
}

function getUserRankBadge(msgCount: number, isOwner: boolean): { title: string; color: string } {
  if (isOwner) return { title: '👑 Platform Owner', color: '#f59e0b' };
  if (msgCount >= 100) return { title: '🔥 Chat Legend', color: '#ec4899' };
  if (msgCount >= 50) return { title: '⚡ Veteran', color: '#8b5cf6' };
  if (msgCount >= 20) return { title: '💬 Regular', color: '#10b981' };
  if (msgCount >= 5) return { title: '✨ Chatter', color: '#3b82f6' };
  return { title: '🌱 Newcomer', color: '#6b7280' };
}

let modalOverlay: HTMLElement | null = null;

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
    if (e.target === modalOverlay) closeProfileModal();
  });

  document.getElementById('close-profile-modal')?.addEventListener('click', closeProfileModal);
  return modalOverlay;
}

export function closeProfileModal() {
  modalOverlay?.classList.add('hidden');
}

export async function openProfileModal(targetUsername: string, viewerProfile: Profile | null) {
  const overlay = ensureModal();
  const body = document.getElementById('profile-modal-body') as HTMLElement;
  body.innerHTML = `<p class="subtitle">Loading ${targetUsername}'s profile...</p>`;
  overlay.classList.remove('hidden');

  const [profileRes, countRes] = await Promise.all([
    supabase.from('profiles').select('*').ilike('username', targetUsername).single(),
    supabase.from('messages').select('*', { count: 'exact', head: true }).ilike('username', targetUsername),
  ]);

  const target = profileRes.data as Profile | null;
  const msgCount = countRes.count ?? 0;

  if (!target) {
    body.innerHTML = `<p class="status-msg">Profile not found.</p>`;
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

    openProfileModal(cleanName, viewerProfile);
  };

  const editRow = document.createElement('div');
  editRow.className = 'chat-input-row';
  editRow.append(editInput, saveNameBtn);
  editWrap.append(editRow, editError);
  body.appendChild(editWrap);

  const actionRow = document.createElement('div');
  actionRow.className = 'modal-actions';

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
    rerollBtn.onclick = () => {
      const nextGrad = randomizeAvatarGradient(target.username);
      bigAva.style.background = nextGrad;
      document
        .querySelectorAll<HTMLElement>(`.letter-avatar[data-user="${target.username.toLowerCase()}"]`)
        .forEach((el) => {
          el.style.background = nextGrad;
        });
    };
    actionRow.appendChild(rerollBtn);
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
      closeProfileModal();
    };

    const banBtn = document.createElement('button');
    banBtn.className = 'retro-btn small danger';
    banBtn.textContent = target.is_banned ? 'UNBAN USER' : 'BAN USER';
    banBtn.onclick = async () => {
      await supabase
        .from('profiles')
        .update({ is_banned: !target.is_banned })
        .eq('id', target.id);
      openProfileModal(target.username, viewerProfile);
    };

    actionRow.append(kickBtn, banBtn);
  }

  if (actionRow.children.length > 0) {
    body.appendChild(actionRow);
  }
}
