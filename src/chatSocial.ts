import { OWNER_USERNAME, Profile } from './supabase';
import { openProfileModal } from './ViewAva';

export const REACTION_EMOJIS = ['🔥', '😂', '❤️', '👑'];

const messageInput = document.getElementById('message-input') as HTMLInputElement;
const typingIndicator = document.getElementById('typing-indicator') as HTMLElement;
const onlinePill = document.getElementById('online-pill') as HTMLButtonElement;
const onlineUsersList = document.getElementById('online-users-list') as HTMLElement;
const mentionPopup = document.getElementById('mention-popup') as HTMLElement;

const messageReactions = new Map<number, Map<string, Set<string>>>();

export function updateTypingBanner(activeTypers: Map<string, number>) {
  if (!typingIndicator) return;
  const names = Array.from(activeTypers.keys());
  if (names.length === 0) {
    typingIndicator.textContent = '';
  } else if (names.length === 1) {
    typingIndicator.textContent = `✍️ ${names[0]} is typing...`;
  } else if (names.length === 2) {
    typingIndicator.textContent = `✍️ ${names[0]} and ${names[1]} are typing...`;
  } else {
    typingIndicator.textContent = `✍️ ${names.length} people are typing...`;
  }
}

export function renderOnlineUsersUI(
  onlineUsernames: string[],
  activeProfile: Profile | null
) {
  if (onlinePill) {
    const count = Math.max(1, onlineUsernames.length);
    onlinePill.textContent = `🟢 ${count} Online`;
  }

  if (!onlineUsersList) return;
  onlineUsersList.innerHTML = '';

  onlineUsernames.forEach((name) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'online-user-chip';
    chip.textContent = name.toLowerCase() === OWNER_USERNAME ? `👑 ${name}` : `● ${name}`;
    chip.onclick = () => openProfileModal(name, activeProfile);
    onlineUsersList.appendChild(chip);
  });
}

export function renderMentionAutocomplete(
  candidates: string[],
  textBeforeCursor: string,
  cursorPos: number
) {
  if (!mentionPopup) return;
  if (candidates.length === 0) {
    mentionPopup.classList.add('hidden');
    return;
  }

  mentionPopup.innerHTML = '';
  candidates.forEach((username) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'mention-option';
    item.textContent = username.toLowerCase() === OWNER_USERNAME ? `👑 @${username}` : `@${username}`;
    item.onclick = () => {
      const startIdx = textBeforeCursor.lastIndexOf('@');
      const before = messageInput.value.slice(0, startIdx);
      const after = messageInput.value.slice(cursorPos);
      messageInput.value = `${before}@${username} ${after}`;
      mentionPopup.classList.add('hidden');
      messageInput.focus();
    };
    mentionPopup.appendChild(item);
  });

  mentionPopup.classList.remove('hidden');
}

export function updateReactionBarUI(msgId: number, activeProfile: Profile | null) {
  const bar = document.getElementById(`reactions-${msgId}`);
  if (!bar) return;

  const emojiMap = messageReactions.get(msgId);
  bar.querySelectorAll<HTMLButtonElement>('.reaction-chip').forEach((btn) => {
    const emoji = btn.dataset.emoji || '';
    const users = emojiMap?.get(emoji);
    const count = users ? users.size : 0;
    const isMine = activeProfile ? Boolean(users?.has(activeProfile.username)) : false;

    btn.textContent = count > 0 ? `${emoji} ${count}` : emoji;
    btn.classList.toggle('reacted', isMine);
  });
}

export function toggleReactionState(
  msgId: number,
  emoji: string,
  username: string,
  activeProfile: Profile | null
) {
  if (!messageReactions.has(msgId)) {
    messageReactions.set(msgId, new Map());
  }
  const emojiMap = messageReactions.get(msgId)!;
  if (!emojiMap.has(emoji)) {
    emojiMap.set(emoji, new Set());
  }
  const users = emojiMap.get(emoji)!;
  if (users.has(username)) {
    users.delete(username);
  } else {
    users.add(username);
  }
  updateReactionBarUI(msgId, activeProfile);
}
