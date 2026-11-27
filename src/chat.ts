import { supabase, OWNER_USERNAME, Profile, ChatMessage } from './supabase';
import { createLetterAvatar, openProfileModal } from './ViewAva';

const messagesBox = document.getElementById('messages-box') as HTMLElement;
const chatForm = document.getElementById('chat-form') as HTMLFormElement;
const messageInput = document.getElementById('message-input') as HTMLInputElement;
const typingIndicator = document.getElementById('typing-indicator') as HTMLElement;
const toggleEmojiBtn = document.getElementById('toggle-emoji-btn') as HTMLButtonElement;
const emojiDrawer = document.getElementById('emoji-drawer') as HTMLElement;

let activeProfile: Profile | null = null;
let realtimeInitialized = false;

// Track active typers with auto-expire timers
const activeTypers = new Map<string, number>();
let lastTypedSentAt = 0;

export function setChatProfile(profile: Profile | null) {
  activeProfile = profile;

  if (!profile) {
    messagesBox.innerHTML = '';
    if (typingIndicator) typingIndicator.textContent = '';
    return;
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
  ((data as ChatMessage[]) || []).forEach(renderMessage);
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

// Safely parse @mentions and http/https links into DOM elements (XSS-safe)
function formatMessageContent(rawText: string, container: HTMLElement): boolean {
  let mentionsCurrentUser = false;
  const tokenRegex = /(https?:\/\/[^\s<]+|@[a-zA-Z0-9_]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(rawText.slice(lastIndex, match.index)));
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

  if (lastIndex < rawText.length) {
    container.appendChild(document.createTextNode(rawText.slice(lastIndex)));
  }

  return mentionsCurrentUser;
}

export function renderMessage(msg: ChatMessage) {
  if (document.getElementById(`msg-${msg.id}`)) return;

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

  textWrap.append(meta, author, body);
  leftSide.append(avatar, textWrap);
  row.appendChild(leftSide);

  const isCurrentUserOwner = activeProfile?.username.toLowerCase() === OWNER_USERNAME;

  if (isCurrentUserOwner || activeProfile?.id === msg.user_id) {
    const delBtn = document.createElement('button');
    delBtn.className = 'del-msg-btn';
    delBtn.textContent = 'X';
    delBtn.title = 'Delete Message';
    delBtn.onclick = () => deleteMessage(msg.id);
    row.appendChild(delBtn);
  }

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

export function initChatHandlers(onProfileUpdate: (userId: string) => Promise<void>) {
  // Emoji Drawer Toggle & Insertion
  toggleEmojiBtn?.addEventListener('click', () => {
    emojiDrawer?.classList.toggle('hidden');
  });

  document.querySelectorAll<HTMLButtonElement>('.emoji-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      messageInput.value += btn.textContent || '';
      messageInput.focus();
    });
  });

  // Realtime Channel for Messages + Typing Broadcast
  const chatChannel = supabase.channel('public:messages');

  // Broadcast typing indicator (throttled to once every 1.5s)
  messageInput.addEventListener('input', () => {
    if (!activeProfile || activeProfile.is_banned) return;
    const now = Date.now();
    if (now - lastTypedSentAt > 1500) {
      lastTypedSentAt = now;
      chatChannel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { username: activeProfile.username },
      });
    }
  });

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeProfile || activeProfile.is_banned) return;

    const content = messageInput.value.trim();
    if (!content) return;

    messageInput.value = '';
    emojiDrawer?.classList.add('hidden');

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
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      const msg = payload.new as ChatMessage;
      if (activeTypers.has(msg.username)) {
        clearTimeout(activeTypers.get(msg.username));
        activeTypers.delete(msg.username);
        updateTypingBanner();
      }
      renderMessage(msg);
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
    .subscribe();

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
