import { supabase, OWNER_USERNAME, Profile } from './supabase';
import {
  randomizeAvatarGradient,
  cycleAvatarFrame,
  applyAvatarFrameClass,
  AVATAR_FRAMES,
  getAvatarFrame,
} from './avatar';
import { buyLegiRank, cycleLegiAvatarIcon, LEGIRANK_COST } from './economy';

export type ViewerTargetProfile = Profile & {
  avatar_frame?: string;
  avatar_color?: string;
  avatar_icon?: string | null;
  cg_coins?: number;
  reply_count?: number;
  has_legirank?: boolean;
};

export interface ViewerActionContext {
  target: ViewerTargetProfile;
  viewerProfile: Profile | null;
  bigAva: HTMLElement;
  isSelf: boolean;
  isTargetOwner: boolean;
  isViewerOwner: boolean;
  targetHasLegi: boolean;
  onReloadProfile: (username: string, updateUrl: boolean) => void;
  onCloseModal: () => void;
}

export function buildProfileEditAndActions(
  body: HTMLElement,
  ctx: ViewerActionContext
) {
  const {
    target,
    viewerProfile,
    bigAva,
    isSelf,
    isTargetOwner,
    isViewerOwner,
    targetHasLegi,
    onReloadProfile,
    onCloseModal,
  } = ctx;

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
      editError.textContent = 'Use 3 to 24 letters, numbers, or underscores only.';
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

    onReloadProfile(cleanName, true);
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
  shareBtn.textContent = '🔗 COPY LINK';
  shareBtn.onclick = async () => {
    const shareUrl = `${window.location.origin}/users/${encodeURIComponent(target.username)}`;
    await navigator.clipboard.writeText(shareUrl);
    shareBtn.textContent = '✅ COPIED!';
    setTimeout(() => {
      shareBtn.textContent = '🔗 COPY LINK';
    }, 2000);
  };
  actionRow.appendChild(shareBtn);

  if (isSelf) {
    if (!targetHasLegi) {
      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'retro-btn small legi-buy-btn';
      buyBtn.textContent = `💎 BUY LEGIRANK (${LEGIRANK_COST} CG)`;
      buyBtn.onclick = async () => {
        buyBtn.disabled = true;
        const res = await buyLegiRank(target.id);
        alert(res.msg);
        onReloadProfile(target.username, false);
      };
      actionRow.appendChild(buyBtn);
    } else {
      const iconBtn = document.createElement('button');
      iconBtn.type = 'button';
      iconBtn.className = 'retro-btn small';
      iconBtn.textContent = `😎 ICON PFP: ${target.avatar_icon || 'Letter'}`;
      iconBtn.onclick = async () => {
        const nextIcon = await cycleLegiAvatarIcon(
          target.id,
          target.username,
          target.avatar_icon
        );
        target.avatar_icon = nextIcon;
        iconBtn.textContent = `😎 ICON PFP: ${nextIcon || 'Letter'}`;
        bigAva.textContent = nextIcon || target.username.charAt(0).toUpperCase();
      };
      actionRow.appendChild(iconBtn);
    }

    if (!isTargetOwner) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'retro-btn small';
      editBtn.textContent = '✏️ EDIT NAME';
      editBtn.onclick = () => {
        editWrap.classList.toggle('hidden');
        editInput.focus();
      };
      actionRow.appendChild(editBtn);
    }

    const rerollBtn = document.createElement('button');
    rerollBtn.type = 'button';
    rerollBtn.className = 'retro-btn small';
    rerollBtn.textContent = '🎲 COLOR';
    rerollBtn.onclick = async () => {
      const nextGrad = await randomizeAvatarGradient(target.id, target.username);
      bigAva.style.background = nextGrad;
    };
    actionRow.appendChild(rerollBtn);

    const frameBtn = document.createElement('button');
    frameBtn.type = 'button';
    frameBtn.className = 'retro-btn small';
    const currentFrameId = target.avatar_frame || getAvatarFrame(target.username);
    const currentFrameObj = AVATAR_FRAMES.find((f) => f.id === currentFrameId);
    frameBtn.textContent = `🖼️ FRAME: ${currentFrameObj?.label || 'Default'}`;
    frameBtn.onclick = async () => {
      const nextId = await cycleAvatarFrame(
        target.id,
        target.username,
        isTargetOwner,
        targetHasLegi
      );
      const nextObj = AVATAR_FRAMES.find((f) => f.id === nextId);
      frameBtn.textContent = `🖼️ FRAME: ${nextObj?.label || 'Default'}`;
      applyAvatarFrameClass(bigAva, nextId);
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
      onCloseModal();
    };

    const banBtn = document.createElement('button');
    banBtn.className = 'retro-btn small danger';
    banBtn.textContent = target.is_banned ? 'UNBAN USER' : 'BAN USER';
    banBtn.onclick = async () => {
      await supabase
        .from('profiles')
        .update({ is_banned: !target.is_banned })
        .eq('id', target.id);
      onReloadProfile(target.username, false);
    };

    actionRow.append(kickBtn, banBtn);
  }

  body.appendChild(actionRow);
}
