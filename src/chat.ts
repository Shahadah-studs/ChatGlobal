import { supabase, OWNER_USERNAME, Profile, ChatMessage } from './supabase';
import { renderMessageBubble } from './chatUI';
import {
  updateTypingBanner,
  renderOnlineUsersUI,
  toggleReactionState,
} from './chatSocial';
import { initScrollHelpers, attachLoadMoreHeader } from './scrollHelper';
import {
  isCoolingDown,
  resetCooldownAndReply,
  startSendCooldown,
  setReply,
  clearReply,
  formatOutgoingMessage,
  handleMentionAutocomplete,
  autoTrimOldMessages,
} from './chat2';
import { preloadAllAvatarStyles, syncProfileAppearance } from './avatar';
import { awardMessageCoins } from './economy';

const BASE_TITLE = document.title;
const INITIAL_FETCH_LIMIT = 5;
const LOAD_MORE_BATCH = 5;

const messagesBox = document.getElementById('messages-box') as HTMLElement;
const chatForm = document.getElementById('chat-form') as HTMLFormElement;
const messageInput = document.getElementById('message-input') as HTMLInputElement;
const sendBtn = chatForm.querySelector('button[type="submit"]') as HTMLButtonElement;
const toggleEmojiBtn = document.getElementById('toggle-emoji-btn') as HTMLButtonElement;
const emojiDrawer = document.getElementById('emoji-drawer') as HTMLElement;
const onlinePill = document.getElementById('online-pill') as HTMLButtonElement;
const onlineDrawer = document.getElementById('online-drawer') as HTMLElement;
const cancelReplyBtn = document.getElementById('cancel-reply-btn') as HTMLButtonElement;
const mentionPopup = document.getElementById('mention-popup') as HTMLElement;

let activeProfile: Profile | null = null;
let realtimeInitialized = false;
let chatChannel: ReturnType<typeof supabase.channel> | null = null;

const activeTypers = new Map<string, number>();
let lastTypedSentAt = 0;
let onlineUsernames: string[] = [];
const knownUsernames = new Set<string>(['Shahadah_Studios']);
let unreadCount = 0;
let lastSentNormalized = '';
let oldestLoadedId: number | null = null;

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && unreadCount > 0) {
    unreadCount = 0;
    document.title = BASE_TITLE;
  }
});

export function setChatProfile(profile: Profile | null) {
  activeProfile = profile;

  if (!profile) {
    messagesBox.innerHTML = '';
    oldestLoadedId = null;
    resetCooldownAndReply();
    onlineDrawer?.classList.add('hidden');
    chatChannel?.untrack();
    return;
  }

  knownUsernames.add(profile.username);
  chatChannel?.track({
    username: profile.username,
    online_at: new Date().toISOString(),
  });

  if (profile.is_banned) {
    messageInput.disabled = true;
    if (sendBtn) sendBtn.disabled = true;
    messageInput.placeholder = 'YOU ARE BANNED BY OWNER Shahadah_Studios.';
  } else {
    messageInput.disabled = false;
    if (sendBtn && !isCoolingDown) {
      sendBtn.disabled = false;
      sendBtn.textContent = 'SEND';
    }
    messageInput.placeholder = 'Type a global message... (use @username to mention)';
  }
}

export function renderMessage(msg: ChatMessage, isLiveIncoming = true, prepend = false) {
  knownUsernames.add(msg.username);

  if (oldestLoadedId === null || msg.id < oldestLoadedId) {
    oldestLoadedId = msg.id;
  }

  if (isLiveIncoming && document.hidden && msg.username !== activeProfile?.username) {
    unreadCount += 1;
    document.title = `(${unreadCount}) ${BASE_TITLE}`;
  }

  renderMessageBubble(
    msg,
    {
      activeProfile,
      onReply: setReply,
      onDelete: deleteMessage,
      onReact: (msgId, emoji) => {
        if (!activeProfile) return;
        toggleReactionState(msgId, emoji, activeProfile.username, activeProfile);
        chatChannel?.send({
          type: 'broadcast',
          event: 'reaction',
          payload: { msgId, emoji, username: activeProfile.username },
        });
      },
    },
    prepend
  );
}

export async function loadMessages() {
  await preloadAllAvatarStyles();

  const { data } = await supabase
    .from('messages')
    .select('*')
    .order('id', { ascending: false })
    .limit(INITIAL_FETCH_LIMIT);

  messagesBox.innerHTML = '';
  oldestLoadedId = null;

  const ordered = ((data as ChatMessage[]) || []).reverse();
  if (ordered.length >= INITIAL_FETCH_LIMIT) {
    attachLoadMoreHeader();
  }

  ordered.forEach((m) => renderMessage(m, false, false));
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

async function loadOlderMessages(): Promise<boolean> {
  if (oldestLoadedId === null) return false;

  const { data } = await supabase
    .from('messages')
    .select('*')
    .lt('id', oldestLoadedId)
    .order('id', { ascending: false })
    .limit(LOAD_MORE_BATCH);

  const olderBatch = (data as ChatMessage[]) || [];
  if (olderBatch.length === 0) return false;

  olderBatch.forEach((m) => renderMessage(m, false, true));
  return olderBatch.length === LOAD_MORE_BATCH;
}

export async function deleteMessage(id: number) {
  await supabase.from('messages').delete().eq('id', id);
}

export function initChatHandlers(onProfileUpdate: (userId: string) => Promise<void>) {
  initScrollHelpers(loadOlderMessages);

  onlinePill?.addEventListener('click', () => onlineDrawer?.classList.toggle('hidden'));
  cancelReplyBtn?.addEventListener('click', clearReply);
  toggleEmojiBtn?.addEventListener('click', () => emojiDrawer?.classList.toggle('hidden'));

  document.querySelectorAll<HTMLButtonElement>('.emoji-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      messageInput.value += btn.textContent || '';
      messageInput.focus();
    });
  });

  chatChannel = supabase.channel('public:messages', {
    config: { presence: { key: 'chatglobal-users' } },
  });

  messageInput.addEventListener('input', () => {
    handleMentionAutocomplete(onlineUsernames, knownUsernames);
    if (!activeProfile || activeProfile.is_banned) return;

    const now = Date.now();
    if (now - lastTypedSentAt > 1500) {
      lastTypedSentAt = now;
      chatChannel?.send({
        type: 'broadcast',
        event: 'typing',
        payload: { username: activeProfile.username },
      });
    }
  });

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeProfile || activeProfile.is_banned || isCoolingDown) return;

    const compressed = messageInput.value.replace(/\s+/g, ' ').trim().slice(0, 350);
    if (!compressed) return;

    const isOwner = activeProfile.username.toLowerCase() === OWNER_USERNAME;

    if (!isOwner && compressed.toLowerCase() === lastSentNormalized) {
      messageInput.value = '';
      return;
    }

    lastSentNormalized = compressed.toLowerCase();
    if (!isOwner) startSendCooldown();

    const content = formatOutgoingMessage(compressed);
    const wasReply = content.startsWith('↩ ');

    messageInput.value = '';
    emojiDrawer?.classList.add('hidden');
    mentionPopup?.classList.add('hidden');
    clearReply();

    const { error } = await supabase.from('messages').insert({
      user_id: activeProfile.id,
      username: activeProfile.username,
      content,
    });

    if (error) {
      alert(`Failed to send: ${error.message}`);
    } else {
      awardMessageCoins(activeProfile.id, wasReply);
      autoTrimOldMessages(activeProfile);
    }
  });

  if (realtimeInitialized) return;
  realtimeInitialized = true;

  chatChannel
    .on('presence', { event: 'sync' }, () => {
      const state = chatChannel?.presenceState<{ username: string }>() || {};
      const users: string[] = [];
      Object.values(state).forEach((presences) => {
        presences.forEach((p) => {
          if (p.username) users.push(p.username);
        });
      });
      onlineUsernames = Array.from(new Set(users));
      onlineUsernames.forEach((n) => knownUsernames.add(n));
      renderOnlineUsersUI(onlineUsernames, activeProfile);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      const msg = payload.new as ChatMessage;
      if (activeTypers.has(msg.username)) {
        clearTimeout(activeTypers.get(msg.username));
        activeTypers.delete(msg.username);
        updateTypingBanner(activeTypers);
      }
      renderMessage(msg, true, false);
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
      const el = document.getElementById(`msg-${payload.old.id}`);
      if (el) el.remove();
    })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      const typer = payload?.username as string;
      if (!typer || typer === activeProfile?.username) return;

      if (activeTypers.has(typer)) {
        clearTimeout(activeTypers.get(typer));
      }

      const timeoutId = window.setTimeout(() => {
        activeTypers.delete(typer);
        updateTypingBanner(activeTypers);
      }, 3000);

      activeTypers.set(typer, timeoutId);
      updateTypingBanner(activeTypers);
    })
    .on('broadcast', { event: 'reaction' }, ({ payload }) => {
      const { msgId, emoji, username } = payload || {};
      if (!msgId || !emoji || !username || username === activeProfile?.username) return;
      toggleReactionState(msgId, emoji, username, activeProfile);
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED' && activeProfile) {
        await chatChannel?.track({
          username: activeProfile.username,
          online_at: new Date().toISOString(),
        });
      }
    });

  supabase
    .channel('public:profiles')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
      const updated = payload.new as Profile & {
        avatar_frame?: string;
        avatar_color?: string;
        avatar_icon?: string | null;
      };
      syncProfileAppearance(
        updated.username,
        updated.avatar_frame,
        updated.avatar_color,
        updated.avatar_icon
      );
      if (activeProfile && updated.id === activeProfile.id) {
        onProfileUpdate(activeProfile.id);
      }
    })
    .subscribe();
}
