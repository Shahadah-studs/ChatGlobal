import { OWNER_USERNAME, Profile, ChatMessage } from './supabase';
import { createLetterAvatar } from './avatar';
import { openProfileModal } from './viewer';
import { censorMessage } from './swearfilter';
import { REACTION_EMOJIS } from './chatSocial';

const messagesBox = document.getElementById('messages-box') as HTMLElement;
const messageInput = document.getElementById('message-input') as HTMLInputElement;
const replyBanner = document.getElementById('reply-banner') as HTMLElement;
const replyPreviewText = document.getElementById('reply-preview-text') as HTMLElement;

const IMAGE_EXT_REGEX = /\.(png|jpe?g|gif|webp)(\?.*)?$/i;

export function setReplyBanner(username: string, snippet: string) {
  replyPreviewText.textContent = `Replying to @${username}: "${snippet}"`;
  replyBanner.classList.remove('hidden');
  messageInput.focus();
}

export function hideReplyBanner() {
  replyBanner?.classList.add('hidden');
  if (replyPreviewText) replyPreviewText.textContent = '';
}

function appendInlineMarkdown(text: string, container: HTMLElement) {
  const mdRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIdx = 0;
  let mdMatch: RegExpExecArray | null;

  while ((mdMatch = mdRegex.exec(text)) !== null) {
    if (mdMatch.index > lastIdx) {
      container.appendChild(document.createTextNode(text.slice(lastIdx, mdMatch.index)));
    }

    const token = mdMatch[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      const code = document.createElement('code');
      code.className = 'chat-inline-code';
      code.textContent = token.slice(1, -1);
      container.appendChild(code);
    } else if (token.startsWith('**') && token.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      container.appendChild(strong);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const em = document.createElement('em');
      em.textContent = token.slice(1, -1);
      container.appendChild(em);
    }

    lastIdx = mdRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

function formatMessageContent(
  rawText: string,
  container: HTMLElement,
  activeProfile: Profile | null
): boolean {
  let mentionsCurrentUser = false;
  let bodyText = rawText;
  const imageUrls: string[] = [];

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
      appendInlineMarkdown(bodyText.slice(lastIndex, match.index), container);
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

      if (IMAGE_EXT_REGEX.test(token)) {
        imageUrls.push(token);
      }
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
    appendInlineMarkdown(bodyText.slice(lastIndex), container);
  }

  // #6 Auto-Image & GIF Preview Cards
  imageUrls.slice(0, 2).forEach((url) => {
    const imgWrap = document.createElement('div');
    imgWrap.className = 'chat-img-preview-wrap';

    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Shared media preview';
    img.loading = 'lazy';
    img.className = 'chat-img-preview';
    img.onclick = () => window.open(url, '_blank', 'noopener,noreferrer');
    img.onerror = () => imgWrap.remove();

    imgWrap.appendChild(img);
    container.appendChild(imgWrap);
  });

  return mentionsCurrentUser;
}

export interface MessageCallbacks {
  activeProfile: Profile | null;
  onReply: (username: string, content: string) => void;
  onDelete: (id: number) => void;
  onReact: (msgId: number, emoji: string) => void;
}

export function renderMessageBubble(
  msg: ChatMessage,
  callbacks: MessageCallbacks,
  prepend = false
) {
  if (document.getElementById(`msg-${msg.id}`)) return;

  const { activeProfile, onReply, onDelete, onReact } = callbacks;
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
  const isMentioned = formatMessageContent(censorMessage(msg.content), body, activeProfile);

  if (isMentioned) {
    row.classList.add('msg-mentioned');
  }

  headerLine.append(meta, author, body);

  const reactionBar = document.createElement('div');
  reactionBar.className = 'reaction-bar';
  reactionBar.id = `reactions-${msg.id}`;

  REACTION_EMOJIS.forEach((emoji) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'reaction-chip';
    chip.dataset.emoji = emoji;
    chip.textContent = emoji;
    chip.onclick = () => onReact(msg.id, emoji);
    reactionBar.appendChild(chip);
  });

  textWrap.append(headerLine, reactionBar);
  leftSide.append(avatar, textWrap);
  row.appendChild(leftSide);

  const rowActions = document.createElement('div');
  rowActions.className = 'msg-row-actions';

  const replyBtn = document.createElement('button');
  replyBtn.type = 'button';
  replyBtn.className = 'reply-msg-btn';
  replyBtn.textContent = '↩';
  replyBtn.title = `Reply to ${msg.username}`;
  replyBtn.onclick = () => onReply(msg.username, msg.content);
  rowActions.appendChild(replyBtn);

  const isCurrentUserOwner = activeProfile?.username.toLowerCase() === OWNER_USERNAME;
  if (isCurrentUserOwner || activeProfile?.id === msg.user_id) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'del-msg-btn';
    delBtn.textContent = 'X';
    delBtn.title = 'Delete Message';
    delBtn.onclick = () => onDelete(msg.id);
    rowActions.appendChild(delBtn);
  }

  row.appendChild(rowActions);

  if (prepend) {
    const loadBtn = document.getElementById('load-more-btn');
    if (loadBtn && loadBtn.parentElement === messagesBox) {
      loadBtn.after(row);
    } else {
      messagesBox.prepend(row);
    }
  } else {
    messagesBox.appendChild(row);
    messagesBox.scrollTop = messagesBox.scrollHeight;
  }
}
