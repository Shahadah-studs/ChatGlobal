import { supabase, OWNER_USERNAME, Profile, ChatMessage } from './supabase';
import { createLetterAvatar, openProfileModal } from './ViewAva';

const messagesBox = document.getElementById('messages-box') as HTMLElement;
const chatForm = document.getElementById('chat-form') as HTMLFormElement;
const messageInput = document.getElementById('message-input') as HTMLInputElement;
const typingIndicator = document.getElementById('typing-indicator') as HTMLElement;
const toggleEmojiBtn = document.getElementById('toggle-emoji-btn') as HTMLButtonElement;
const emojiDrawer = document.getElementById('emoji-drawer') as HTMLElement;

const onlinePill = document.getElementById('online-pill') as HTMLButtonElement;
const onlineDrawer = document.getElementById('online-drawer') as HTMLElement;
const onlineUsersList = document.getElementById('online-users-list') as HTMLElement;

const replyBanner = document.getElementById('reply-banner') as HTMLElement;
const replyPreviewText = document.getElementById('reply-preview-text') as HTMLElement;
const cancelReplyBtn = document.getElementById('cancel-reply-btn') as HTMLButtonElement;
const mentionPopup = document.getElementById('mention-popup') as HTMLElement;

const REACTION_EMOJIS = ['🔥', '😂', '❤️', '👑'];
const BASE_TITLE = document.title;

let activeProfile: Profile | null = null;
let realtimeInitialized = false;
let chatChannel: ReturnType<typeof supabase.channel> | null = null;

const activeTypers = new Map<string, number>();
let lastTypedSentAt = 0;
let onlineUsernames: string[] = [];
const knownUsernames = new Set<string>(['Shahadah_Studios']);
let activeReply: { username: string; snippet: string } | null = null;
let unreadCount = 0;

// In-memory live reaction counts: msgId -> emoji -> Set of usernames
const messageReactions = new Map<number, Map<string, Set<string>>>();

// #5 Unread Tab Counter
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
    if (typingIndicator) typingIndicator.textContent = '';
    clearReply();
    mentionPopup?.classList.add('hidden');
    onlineDrawer?.classList.add('hidden');
    if (chatChannel) {
      chatChannel.untrack();
    }
    return;
  }

  knownUsernames.add(profile.username);

  if (chatChannel) {
    chatChannel.track({
      username: profile.username,
      online_at: new Date().toISOString(),
    });
  }

  if (profile.is_banned) {
    messageInput.disabled = true;
    messageInput.placeholder = 'YOU ARE BANNED BY OWNER Shahadah_Studios.';
  } else {
    messageInput.disabled = false;
    messageInput.placeholder = 'Type a global message... (use @username to mention)';
  }
}

export async function loadMessages() {
  const { data } = await supabase
    .from('messages')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(100);

  messagesBox.innerHTML = '';
  ((data as ChatMessage[]) || []).forEach((m) => {
    knownUsernames.add(m.username);
    renderMessage(m, false);
  });
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

function setReply(username: string, rawContent: string) {
  const clean = rawContent.replace(/^↩\s*@[^:]+:\s*"[^"]*"\s*\|\s*/, '');
  const snippet = clean.length > 48 ? `${clean.slice(0, 48)}...` : clean;
  activeReply = { username, snippet };
  replyPreviewText.textContent = `Replying to @${username}: "${snippet}"`;
  replyBanner.classList.remove('hidden');
  messageInput.focus();
}

function clearReply() {
  activeReply = null;
  replyBanner?.classList.add('hidden');
  if (replyPreviewText) replyPreviewText.textContent = '';
}

function formatMessageContent(rawText: string, container: HTMLElement): boolean {
  let mentionsCurrentUser = false;
  let bodyText = rawText;

  // #3 Parse Quick Reply Quote Prefix if present
  const quoteMatch = rawText.match(/^↩\s*@([a-zA-Z0-9_]+):\s*"([^"]*)"\s*\|\s*(.*)$/);
  if (quoteMatch) {
    const [, quotedUser, quotedSnippet, actualReply] = quoteMatch;
    const quoteBox = document.createElement('div');
    quoteBox.className = 'quoted-reply-box';
    quoteBox.textContent = `↩ @${quotedUser}: "${quotedSnippet}"`;
    quoteBox.onclick = () => openProfileModal(quotedUser, activeProfile);
    container.appendChild(quoteBox);

    if (activeProfile && quotedUser.toLowerCase() === activeProfile.username.toLowerCase()) {
      mentionsCurrentUser = true;
    }
    bodyText = actualReply;
  }

  const tokenRegex = /(https?:\/\/[^\s<]+|@[a-zA-Z0-9_]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(bodyText)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(bodyText.slice(lastIndex, match.index)));
    }

    const token = match[0];
    if (token.startsWith('http://') || token.startsWith('https://')) {
      const link = document.createElement('a');
      link.href = token;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'chat-link';
      link.textContent = token;
      container.appendChild(link);
    } else if (token.startsWith('@')) {
      const mentionedName = token.slice(1);
      const mentionSpan = document.createElement('span');
      mentionSpan.className = 'chat-mention';
      mentionSpan.textContent = token;
      mentionSpan.title = `View ${mentionedName}'s profile`;
      mentionSpan.onclick = () => openProfileModal(mentionedName, activeProfile);

      if (activeProfile && mentionedName.toLowerCase() === activeProfile.username.toLowerCase()) {
        mentionSpan.classList.add('mention-me');
        mentionsCurrentUser = true;
      }
      container.appendChild(mentionSpan);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < bodyText.length) {
    container.appendChild(document.createTextNode(bodyText.slice(lastIndex)));
  }

  return mentionsCurrentUser;
}

function updateReactionBarUI(msgId: number) {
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

function toggleLocalReaction(msgId: number, emoji: string, username: string) {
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
  updateReactionBarUI(msgId);
}

export function renderMessage(msg: ChatMessage, isLiveIncoming = true) {
  if (document.getElementById(`msg-${msg.id}`)) return;
  knownUsernames.add(msg.username);

  if (isLiveIncoming && document.hidden && msg.username !== activeProfile?.username) {
    unreadCount += 1;
    document.title = `(${unreadCount}) ${BASE_TITLE}`;
  }

  const row = document.createElement('div');
  row.className = 'msg-row';
  row.id = `msg-${msg.id}`;

  const leftSide = document.createElement('div');
  leftSide.className = 'msg-left';

  const avatar = createLetterAvatar(msg.username, 'sm');
  avatar.setAttribute('data-user', msg.username.toLowerCase());
  avatar.onclick = () => openProfileModal(msg.username, activeProfile);

  const time = new Date(msg.created_at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const authorIsOwner = msg.username.toLowerCase() === OWNER_USERNAME;

  const textWrap = document.createElement('div');
  textWrap.className = 'msg-content-wrap';

  const headerLine = document.createElement('div');
  const meta = document.createElement('span');
  meta.className = 'msg-meta';
  meta.textContent = `[${time}] `;

  const author = document.createElement('span');
  author.className = `msg-author clickable-user ${authorIsOwner ? 'is-owner' : ''}`;
  author.textContent = authorIsOwner ? `👑 ${msg.username}: ` : `${msg.username}: `;
  author.title = `View ${msg.username}'s profile`;
  author.onclick = () => openProfileModal(msg.username, activeProfile);

  const body = document.createElement('span');
  const isMentioned = formatMessageContent(msg.content, body);

  if (isMentioned) {
    row.classList.add('msg-mentioned');
  }

  headerLine.append(meta, author, body);

  // #4 Live Emoji Reaction Chips
  const reactionBar = document.createElement('div');
  reactionBar.className = 'reaction-bar';
  reactionBar.id = `reactions-${msg.id}`;

  REACTION_EMOJIS.forEach((emoji) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'reaction-chip';
    chip.dataset.emoji = emoji;
    chip.textContent = emoji;
    chip.onclick = () => {
      if (!activeProfile) return;
      toggleLocalReaction(msg.id, emoji, activeProfile.username);
      chatChannel?.send({
        type: 'broadcast',
        event: 'reaction',
        payload: { msgId: msg.id, emoji, username: activeProfile.username },
      });
    };
    reactionBar.appendChild(chip);
  });

  textWrap.append(headerLine, reactionBar);
  leftSide.append(avatar, textWrap);
  row.appendChild(leftSide);

  // Right-side Actions: Reply + Delete
  const rowActions = document.createElement('div');
  rowActions.className = 'msg-row-actions';

  const replyBtn = document.createElement('button');
  replyBtn.type = 'button';
  replyBtn.className = 'reply-msg-btn';
  replyBtn.textContent = '↩';
  replyBtn.title = `Reply to ${msg.username}`;
  replyBtn.onclick = () => setReply(msg.username, msg.content);
  rowActions.appendChild(replyBtn);

  const isCurrentUserOwner = activeProfile?.username.toLowerCase() === OWNER_USERNAME;
  if (isCurrentUserOwner || activeProfile?.id === msg.user_id) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'del-msg-btn';
    delBtn.textContent = 'X';
    delBtn.title = 'Delete Message';
    delBtn.onclick = () => deleteMessage(msg.id);
    rowActions.appendChild(delBtn);
  }

  row.appendChild(rowActions);
  messagesBox.appendChild(row);
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

export async function deleteMessage(id: number) {
  await supabase.from('messages').delete().eq('id', id);
}

function updateTypingBanner() {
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

function renderOnlineUsers(names: string[]) {
  onlineUsernames = Array.from(new Set(names));
  onlineUsernames.forEach((n) => knownUsernames.add(n));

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

// #2 @Mention Autocomplete Handler
function handleMentionAutocomplete() {
  if (!mentionPopup) return;
  const cursorPos = messageInput.selectionStart || 0;
  const textBeforeCursor = messageInput.value.slice(0, cursorPos);
  const match = textBeforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);

  if (!match) {
    mentionPopup.classList.add('hidden');
    return;
  }

  const query = match[1].toLowerCase();
  const candidates = Array.from(new Set([...onlineUsernames, ...knownUsernames]))
    .filter((u) => u.toLowerCase().startsWith(query))
    .slice(0, 6);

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

export function initChatHandlers(onProfileUpdate: (userId: string) => Promise<void>) {
  onlinePill?.addEventListener('click', () => {
    onlineDrawer?.classList.toggle('hidden');
  });

  cancelReplyBtn?.addEventListener('click', clearReply);

  toggleEmojiBtn?.addEventListener('click', () => {
    emojiDrawer?.classList.toggle('hidden');
  });

  document.querySelectorAll<HTMLButtonElement>('.emoji-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      messageInput.value += btn.textContent || '';
      messageInput.focus();
    });
  });

  chatChannel = supabase.channel('public:messages', {
    config: {
      presence: { key: 'chatglobal-users' },
    },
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
    if (!activeProfile || activeProfile.is_banned) return;

    const rawInput = messageInput.value.trim();
    if (!rawInput) return;

    const content = activeReply
      ? `↩ @${activeReply.username}: "${activeReply.snippet}" | ${rawInput}`
      : rawInput;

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
      renderOnlineUsers(users);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      const msg = payload.new as ChatMessage;
      if (activeTypers.has(msg.username)) {
        clearTimeout(activeTypers.get(msg.username));
        activeTypers.delete(msg.username);
        updateTypingBanner();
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
        updateTypingBanner();
      }, 3000);

      activeTypers.set(typer, timeoutId);
      updateTypingBanner();
    })
    .on('broadcast', { event: 'reaction' }, ({ payload }) => {
      const { msgId, emoji, username } = payload || {};
      if (!msgId || !emoji || !username || username === activeProfile?.username) return;
      toggleLocalReaction(msgId, emoji, username);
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
