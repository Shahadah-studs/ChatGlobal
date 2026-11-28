import { supabase, OWNER_USERNAME, Profile } from './supabase';
import { setChatProfile, loadMessages, initChatHandlers } from './chat';
import { openProfileModal, checkUrlForProfile } from './viewer';

// DOM Elements
const themeSelect = document.getElementById('theme-select') as HTMLSelectElement;
const authView = document.getElementById('auth-view') as HTMLElement;
const chatView = document.getElementById('chat-view') as HTMLElement;
const authForm = document.getElementById('auth-form') as HTMLFormElement;
const loginBtn = document.getElementById('login-btn') as HTMLButtonElement;
const signupBtn = document.getElementById('signup-btn') as HTMLButtonElement;
const githubLoginBtn = document.getElementById('github-login-btn') as HTMLButtonElement;
const discordLoginBtn = document.getElementById('discord-login-btn') as HTMLButtonElement;
const logoutBtn = document.getElementById('logout-btn') as HTMLButtonElement;
const authStatus = document.getElementById('auth-status') as HTMLElement;

const usernameInput = document.getElementById('username-input') as HTMLInputElement;
const emailInput = document.getElementById('email-input') as HTMLInputElement;
const passwordInput = document.getElementById('password-input') as HTMLInputElement;

const currentUserDisplay = document.getElementById('current-user-display') as HTMLElement;
const ownerBadge = document.getElementById('owner-badge') as HTMLElement;
const toggleAdminPanelBtn = document.getElementById('toggle-admin-panel') as HTMLButtonElement;
const adminDrawer = document.getElementById('admin-drawer') as HTMLElement;
const clearChatBtn = document.getElementById('clear-chat-btn') as HTMLButtonElement;
const refreshUsersBtn = document.getElementById('refresh-users-btn') as HTMLButtonElement;
const userListEl = document.getElementById('user-list') as HTMLElement;

let currentProfile: Profile | null = null;
let lastKnownKickCount: number | null = null;

function isOwnerUser(profile: Profile | null): boolean {
  if (!profile) return false;
  return profile.username.toLowerCase() === OWNER_USERNAME;
}

function setAuthLoading(isLoading: boolean, statusText = '') {
  loginBtn.disabled = isLoading;
  signupBtn.disabled = isLoading;
  if (githubLoginBtn) githubLoginBtn.disabled = isLoading;
  if (discordLoginBtn) discordLoginBtn.disabled = isLoading;
  loginBtn.textContent = isLoading ? 'CONNECTING...' : 'LOGIN';
  authStatus.textContent = statusText;
}

function resetToLoggedOutUI() {
  currentProfile = null;
  lastKnownKickCount = null;
  setChatProfile(null);
  setAuthLoading(false, '');
  adminDrawer.classList.add('hidden');
  toggleAdminPanelBtn.classList.add('hidden');
  ownerBadge.classList.add('hidden');
  chatView.classList.add('hidden');
  authView.classList.remove('hidden');
}

function setupThemeSwitcher() {
  const savedTheme = localStorage.getItem('chatglobal-theme') || 'win95';
  document.documentElement.setAttribute('data-theme', savedTheme);
  themeSelect.value = savedTheme;

  themeSelect.addEventListener('change', () => {
    const theme = themeSelect.value;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('chatglobal-theme', theme);
  });
}

function setupAuthHandlers() {
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setAuthLoading(true, 'Authenticating...');
    const { error } = await supabase.auth.signInWithPassword({
      email: emailInput.value.trim(),
      password: passwordInput.value,
    });
    if (error) {
      setAuthLoading(false, `ERROR: ${error.message}`);
    }
  });

  signupBtn.addEventListener('click', async () => {
    const username = usernameInput.value.trim();
    if (!username) {
      authStatus.textContent = 'ERROR: Enter a Handle/Username to register.';
      return;
    }
    setAuthLoading(true, 'Creating account...');
    const { error } = await supabase.auth.signUp({
      email: emailInput.value.trim(),
      password: passwordInput.value,
      options: { data: { username } },
    });
    if (error) {
      setAuthLoading(false, `ERROR: ${error.message}`);
    } else {
      setAuthLoading(false, 'Account created! You can now log in.');
    }
  });

  githubLoginBtn?.addEventListener('click', async () => {
    setAuthLoading(true, 'Redirecting to GitHub...');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        redirectTo: 'https://duckdns.org',
      },
    });
    if (error) {
      setAuthLoading(false, `ERROR: ${error.message}`);
    }
  });

  discordLoginBtn?.addEventListener('click', async () => {
    setAuthLoading(true, 'Redirecting to Discord...');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: 'https://duckdns.org',
      },
    });
    if (error) {
      setAuthLoading(false, `ERROR: ${error.message}`);
    }
  });

  logoutBtn.addEventListener('click', async () => {
    resetToLoggedOutUI();
    await supabase.auth.signOut();
  });
}

function setupOwnerAdminHandlers() {
  toggleAdminPanelBtn.addEventListener('click', () => {
    if (!isOwnerUser(currentProfile)) return;
    adminDrawer.classList.toggle('hidden');
    if (!adminDrawer.classList.contains('hidden')) {
      loadUsersForOwner();
    }
  });

  refreshUsersBtn.addEventListener('click', () => {
    if (!isOwnerUser(currentProfile)) return;
    loadUsersForOwner();
  });

  clearChatBtn.addEventListener('click', async () => {
    if (!isOwnerUser(currentProfile)) return;
    if (!confirm('Purge ALL messages in global chat?')) return;
    await supabase.from('messages').delete().neq('id', 0);
  });
}

async function loadUsersForOwner() {
  if (!isOwnerUser(currentProfile)) return;

  userListEl.innerHTML = '<div class="user-item">Loading users...</div>';
  const { data } = await supabase.from('profiles').select('*').order('username');
  userListEl.innerHTML = '';

  ((data as Profile[]) || []).forEach((user) => {
    if (user.username.toLowerCase() === OWNER_USERNAME) return;

    const item = document.createElement('div');
    item.className = 'user-item';

    const label = document.createElement('span');
    label.textContent = `${user.username} ${user.is_banned ? '[BANNED]' : ''}`;

    const actions = document.createElement('div');
    actions.className = 'user-item-actions';

    const kickBtn = document.createElement('button');
    kickBtn.className = 'retro-btn small';
    kickBtn.textContent = 'KICK';
    kickBtn.onclick = async () => {
      if (!isOwnerUser(currentProfile)) return;
      await supabase
        .from('profiles')
        .update({ kick_count: (user.kick_count || 0) + 1 })
        .eq('id', user.id);
      alert(`Kicked ${user.username} from ChatGlobal.`);
      loadUsersForOwner();
    };

    const banBtn = document.createElement('button');
    banBtn.className = 'retro-btn small danger';
    banBtn.textContent = user.is_banned ? 'UNBAN' : 'BAN';
    banBtn.onclick = async () => {
      if (!isOwnerUser(currentProfile)) return;
      await supabase
        .from('profiles')
        .update({ is_banned: !user.is_banned })
        .eq('id', user.id);
      loadUsersForOwner();
    };

    actions.append(kickBtn, banBtn);
    item.append(label, actions);
    userListEl.appendChild(item);
  });
}

export async function loadUserProfile(userId: string) {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (data) {
    const profile = data as Profile;

    if (lastKnownKickCount !== null && profile.kick_count > lastKnownKickCount) {
      resetToLoggedOutUI();
      await supabase.auth.signOut();
      alert('You were KICKED from ChatGlobal by the Owner (Shahadah_Studios).');
      return;
    }

    lastKnownKickCount = profile.kick_count;
    currentProfile = profile;
    setChatProfile(profile);

    currentUserDisplay.textContent = currentProfile.username;

    if (isOwnerUser(currentProfile)) {
      ownerBadge.classList.remove('hidden');
      toggleAdminPanelBtn.classList.remove('hidden');
      if (!adminDrawer.classList.contains('hidden')) {
        loadUsersForOwner();
      }
    } else {
      ownerBadge.classList.add('hidden');
      toggleAdminPanelBtn.classList.add('hidden');
      adminDrawer.classList.add('hidden');
    }

    checkUrlForProfile(currentProfile);
  }
}

export function initApp() {
  setupThemeSwitcher();
  setupAuthHandlers();
  setupOwnerAdminHandlers();
  initChatHandlers(loadUserProfile);
  checkUrlForProfile(currentProfile);

  currentUserDisplay.style.cursor = 'pointer';
  currentUserDisplay.title = 'Click to view your profile & customize avatar';
  currentUserDisplay.addEventListener('click', () => {
    if (currentProfile) {
      openProfileModal(currentProfile.username, currentProfile);
    }
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      const user = session.user;
      setAuthLoading(false, '');

      const fallbackName =
        user.user_metadata?.username ||
        user.user_metadata?.user_name ||
        user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'User';
      currentUserDisplay.textContent = fallbackName;

      if (fallbackName.toLowerCase() === OWNER_USERNAME) {
        ownerBadge.classList.remove('hidden');
        toggleAdminPanelBtn.classList.remove('hidden');
      }

      authView.classList.add('hidden');
      chatView.classList.remove('hidden');

      setTimeout(() => {
        loadUserProfile(user.id);
        loadMessages();
      }, 0);
    } else {
      resetToLoggedOutUI();
    }
  });
}
