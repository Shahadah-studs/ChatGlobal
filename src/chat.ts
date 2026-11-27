import { supabase, OWNER_USERNAME, Profile, ChatMessage } from './supabase';
import { createLetterAvatar, openProfileModal } from './ViewAva';

const messagesBox = document.getElementById('messages-box') as HTMLElement;
const chatForm = document.getElementById('chat-form') as HTMLFormElement;
const messageInput = document.getElementById('message-input') as HTMLInputElement;

let activeProfile: Profile | null = null;
let realtimeInitialized = false;

export function setChatProfile(profile: Profile | null) {
  activeProfile = profile;

  if (!profile) {
    messagesBox.innerHTML = '';
    return;
  }

  if (profile.is_banned) {
    messageInput.disabled = true;
    messageInput.placeholder = 'YOU ARE BANNED BY OWNER Shahadah_Studios.';
  } else {
    messageInput.disabled = false;
    messageInput.placeholder = 'Type a global message...';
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
  body.textContent = msg.content;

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

export function initChatHandlers(onProfileUpdate: (userId: string) => Promise<void>) {
  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeProfile || activeProfile.is_banned) return;

    const content = messageInput.value.trim();
    if (!content) return;

    messageInput.value = '';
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

  supabase
    .channel('public:messages')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      renderMessage(payload.new as ChatMessage);
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
      const el = document.getElementById(`msg-${payload.old.id}`);
      if (el) el.remove();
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
