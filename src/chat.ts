import { supabase, OWNER_USERNAME, Profile, ChatMessage } from './supabase';
import { censorMessage } from './swearfilter';
import { setReplyBanner, hideReplyBanner, renderMessageBubble } from './chatUI';
import {
  updateTypingBanner,
  renderOnlineUsersUI,
  renderMentionAutocomplete,
  toggleReactionState,
} from './chatSocial';

const BASE_TITLE = document.title;
const COOLDOWN_SECONDS = 5;
const MAX_STORED_MESSAGES = 150;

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
let activeReply: { username: string; snippet: string } | null = null;
let unreadCount = 0;

// Cooldown & anti-duplicate state
let isCoolingDown = false;
let cooldownTimerId: number | null = null;
let lastSentNormalized = '';

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && unreadCount > 0) {
    unreadCount = 0;
    document.title = BASE_TITLE;
  }
});

function startSendCooldown() {
  if (!sendBtn) return;
  if (cooldownTimerId) clearInterval(cooldownTimerId);

  let remaining = COOLDOWN_SECONDS;
  isCoolingDown = true;
  sendBtn.disabled = true;
  sendBtn.textContent = `${remaining}s`;

  cooldownTimerId = window.setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      if (cooldownTimerId) clearInterval(cooldownTimerId);
      cooldownTimerId = null;
      isCoolingDown = false;
      sendBtn.disabled = false;
      sendBtn.textContent = 'SEND';
    } else {
      sendBtn.textContent = `${remaining}s`;
    }
  }, 1000);
}

function setReply(username: string, rawContent: string) {
  const clean = censorMessage(rawContent).replace(/^↩\s*@[^:]+:\s*"[^"]*"\s*\|\s*/, '');
  const snippet = clean.length > 48 ? `${clean.slice(0, 48)}...` : clean;
  activeReply = { username, snippet };
  setReplyBanner(username, snippet);
}

function clearReply() {
  activeReply = null;
  hideReplyBanner();
}

export function setChatProfile(profile: Profile | null) {
  activeProfile = profile;

  if (!profile) {
    messagesBox.innerHTML = '';
    clearReply();
    mentionPopup?.classList.add('hidden');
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

export function renderMessage(msg: ChatMessage, isLiveIncoming = true) {
  knownUsernames.add(msg.username);

  if (isLiveIncoming && document.hidden && msg.username !== activeProfile?.username) {
    unreadCount += 1;
    document.title = `(${unreadCount}) ${BASE_TITLE}`;
  }

  renderMessageBubble(msg, {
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
  });
}

export async function loadMessages() {
  const { data } = await supabase
    .from('messages')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(60);

  messagesBox.innerHTML = '';
  ((data as ChatMessage[]) || []).forEach((m) => renderMessage(m, false));
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

export async function deleteMessage(id: number) {
  await supabase.from('messages').delete().eq('id', id);
}

async function autoTrimOldMessages() {
  if (activeProfile?.username.toLowerCase() !== OWNER_USERNAME) return;

  const { data: oldMsgs } = await supabase
    .from('messages')
    .select('id')
    .order('created_at', { ascending: false })
    .range(MAX_STORED_MESSAGES, MAX_STORED_MESSAGES + 50);

  if (oldMsgs && oldMsgs.length > 0) {
    const idsToDelete = oldMsgs.map((m) => m.id);
    await supabase.from('messages').delete().in('id', idsToDelete);
  }
}

function handleMentionAutocomplete() {
  const cursorPos = messageInput.selectionStart || 0;
  const textBeforeCursor = messageInput.value.slice(0, cursorPos);
  const match = textBeforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);

  if (!match) {
    mentionPopup?.classList.add('hidden');
    return;
  }

  const query = match[1].toLowerCase();
  const candidates = Array.from(new Set([...onlineUsernames, ...knownUsernames]))
    .filter((u) => u.toLowerCase().startsWith(query))
    .slice(0, 6);

  renderMentionAutocomplete(candidates, textBeforeCursor, cursorPos);
}

export function initChatHandlers(onProfileUpdate: (userId: string) => Promise<void>) {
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
    handleMentionAutocomplete();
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

    // Compress extra whitespace and cap at 350 chars to save DB space
    const compressed = messageInput.value.replace(/\s+/g, ' ').trim().slice(0, 350);
    if (!compressed) return;

    const isOwner = activeProfile.username.toLowerCase() === OWNER_USERNAME;

    // Block identical back-to-back duplicate spam for regular users
    if (!isOwner && compressed.toLowerCase() === lastSentNormalized) {
      messageInput.value = '';
      return;
    }

    lastSentNormalized = compressed.toLowerCase();

    if (!isOwner) {
      startSendCooldown();
    }

    const safeInput = censorMessage(compressed);
    const content = activeReply
      ? `↩ @${activeReply.username}: "${activeReply.snippet}" | ${safeInput}`
      : safeInput;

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
      autoTrimOldMessages();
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
      renderMessage(msg, true);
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
const updated = payload.new as Profile;
if (activeProfile && updated.id === activeProfile.id) {
onProfileUpdate(activeProfile.id);
}
})
.subscribe();
}
