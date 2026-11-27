import { supabase, OWNER_USERNAME, Profile } from './supabase';
import { censorMessage } from './swearfilter';
import { setReplyBanner, hideReplyBanner } from './chatUI';
import { renderMentionAutocomplete } from './chatSocial';

const COOLDOWN_SECONDS = 5;
const MAX_STORED_MESSAGES = 150;

const messageInput = document.getElementById('message-input') as HTMLInputElement;
const chatForm = document.getElementById('chat-form') as HTMLFormElement;
const sendBtn = chatForm.querySelector('button[type="submit"]') as HTMLButtonElement;
const mentionPopup = document.getElementById('mention-popup') as HTMLElement;

export let isCoolingDown = false;
let cooldownTimerId: number | null = null;
export let activeReply: { username: string; snippet: string } | null = null;

export function resetCooldownAndReply() {
  if (cooldownTimerId) {
    clearInterval(cooldownTimerId);
    cooldownTimerId = null;
  }
  isCoolingDown = false;
  if (sendBtn) {
    sendBtn.disabled = false;
    sendBtn.textContent = 'SEND';
  }
  clearReply();
  mentionPopup?.classList.add('hidden');
}

export function startSendCooldown() {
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

export function setReply(username: string, rawContent: string) {
  const clean = censorMessage(rawContent).replace(/^↩\s*@[^:]+:\s*"[^"]*"\s*\|\s*/, '');
  const snippet = clean.length > 48 ? `${clean.slice(0, 48)}...` : clean;
  activeReply = { username, snippet };
  setReplyBanner(username, snippet);
}

export function clearReply() {
  activeReply = null;
  hideReplyBanner();
}

export function formatOutgoingMessage(rawText: string): string {
  const safeInput = censorMessage(rawText);
  return activeReply
    ? `↩ @${activeReply.username}: "${activeReply.snippet}" | ${safeInput}`
    : safeInput;
}

export function handleMentionAutocomplete(
  onlineUsernames: string[],
  knownUsernames: Set<string>
) {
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

export async function autoTrimOldMessages(activeProfile: Profile | null) {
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
