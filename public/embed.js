(function () {
  const scriptTag = document.currentScript;
  if (!scriptTag) return;

  const SUPABASE_URL = scriptTag.getAttribute('data-supabase-url') || '';
  const SUPABASE_KEY = scriptTag.getAttribute('data-supabase-key') || '';
  const OWNER_NAME = (scriptTag.getAttribute('data-owner') || 'Admin').toLowerCase();
  const SITE_TITLE = scriptTag.getAttribute('data-title') || 'ChatGlobal Widget';
  const ACCENT = scriptTag.getAttribute('data-accent') || '#2563eb';

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('[ChatGlobal Embed] Missing data-supabase-url or data-supabase-key attributes.');
    return;
  }

  const style = document.createElement('style');
  style.textContent = `
    #cg-embed-launcher {
      position: fixed; bottom: 20px; right: 20px; z-index: 99999;
      background: ${ACCENT}; color: #fff; border: none; border-radius: 999px;
      padding: 12px 18px; font-family: system-ui, sans-serif; font-weight: 700;
      font-size: 14px; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,0.3);
      display: flex; align-items: center; gap: 8px; transition: transform 0.15s ease;
    }
    #cg-embed-launcher:hover { transform: scale(1.05); }
    #cg-embed-box {
      position: fixed; bottom: 76px; right: 20px; z-index: 99999;
      width: 350px; max-width: calc(100vw - 32px); height: 470px;
      background: #0f172a; color: #f8fafc; border: 1px solid rgba(255,255,255,0.15);
      border-radius: 16px; display: none; flex-direction: column; overflow: hidden;
      font-family: system-ui, sans-serif; box-shadow: 0 20px 50px rgba(0,0,0,0.55);
    }
    #cg-embed-box.open { display: flex; }
    .cg-head {
      background: ${ACCENT}; color: #fff; padding: 12px 16px; font-weight: 700;
      display: flex; justify-content: space-between; align-items: center; font-size: 14px;
    }
    .cg-close { background: transparent; border: none; color: #fff; font-weight: 700; cursor: pointer; font-size: 16px; }
    .cg-msgs { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    .cg-msg { background: #1e293b; padding: 8px 11px; border-radius: 10px; font-size: 13px; line-height: 1.4; word-break: break-word; }
    .cg-msg strong { color: #38bdf8; }
    .cg-msg.owner strong { color: #fbbf24; }
    .cg-form { display: flex; gap: 6px; padding: 10px; border-top: 1px solid rgba(255,255,255,0.1); background: #020617; }
    .cg-input {
      flex: 1; background: #1e293b; color: #fff; border: 1px solid rgba(255,255,255,0.15);
      border-radius: 8px; padding: 8px 10px; font-size: 13px; outline: none;
    }
    .cg-btn {
      background: ${ACCENT}; color: #fff; border: none; border-radius: 8px;
      padding: 8px 12px; font-weight: 700; font-size: 12px; cursor: pointer;
    }
    .cg-auth { padding: 20px; display: flex; flex-direction: column; gap: 10px; justify-content: center; flex: 1; }
  `;
  document.head.appendChild(style);

  const launcher = document.createElement('button');
  launcher.id = 'cg-embed-launcher';
  launcher.innerHTML = `<span>🌐</span><span>${SITE_TITLE}</span>`;

  const box = document.createElement('div');
  box.id = 'cg-embed-box';
  box.innerHTML = `
    <div class="cg-head">
      <span>🌐 ${SITE_TITLE}</span>
      <button class="cg-close" id="cg-close-btn">✕</button>
    </div>
    <div id="cg-auth-view" class="cg-auth">
      <div style="font-weight:700;font-size:15px;">Join Global Chat</div>
      <input class="cg-input" id="cg-user-in" placeholder="Choose a handle..." maxlength="24" />
      <input class="cg-input" id="cg-email-in" type="email" placeholder="Email..." />
      <input class="cg-input" id="cg-pass-in" type="password" placeholder="Password..." />
      <div style="display:flex;gap:8px;">
        <button class="cg-btn" id="cg-login-btn" style="flex:1;">LOGIN</button>
        <button class="cg-btn" id="cg-signup-btn" style="flex:1;background:#334155;">SIGN UP</button>
      </div>
      <div id="cg-status" style="color:#f87171;font-size:12px;"></div>
    </div>
    <div id="cg-msgs" class="cg-msgs" style="display:none;"></div>
    <form id="cg-form" class="cg-form" style="display:none;">
      <input class="cg-input" id="cg-msg-in" placeholder="Type a message..." maxlength="350" autocomplete="off" />
      <button class="cg-btn" type="submit">SEND</button>
    </form>
  `;

  document.body.append(launcher, box);

  launcher.onclick = () => box.classList.toggle('open');
  document.getElementById('cg-close-btn').onclick = () => box.classList.remove('open');

  const sdk = document.createElement('script');
  sdk.src = 'https://jsdelivr.net';
  sdk.onload = () => {
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const authView = document.getElementById('cg-auth-view');
    const msgsEl = document.getElementById('cg-msgs');
    const formEl = document.getElementById('cg-form');
    const statusEl = document.getElementById('cg-status');
    let profile = null;

    function addMsg(m) {
      if (document.getElementById('cg-m-' + m.id)) return;
      const div = document.createElement('div');
      const isOwner = (m.username || '').toLowerCase() === OWNER_NAME;
      div.id = 'cg-m-' + m.id;
      div.className = 'cg-msg' + (isOwner ? ' owner' : '');
      const strong = document.createElement('strong');
      strong.textContent = (isOwner ? '👑 ' : '') + m.username + ': ';
      div.append(strong, document.createTextNode(m.content));
      msgsEl.appendChild(div);
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }

    async function bootChat(user) {
      const { data } = await sb.from('profiles').select('*').eq('id', user.id).single();
      profile = data || { id: user.id, username: user.email.split('@')[0] };
      authView.style.display = 'none';
      msgsEl.style.display = 'flex';
      formEl.style.display = 'flex';

      const { data: list } = await sb.from('messages').select('*').order('id', { ascending: false }).limit(30);
      msgsEl.innerHTML = '';
      (list || []).reverse().forEach(addMsg);

      sb.channel('cg-embed-live')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => addMsg(p.new))
        .subscribe();
    }

    document.getElementById('cg-login-btn').onclick = async () => {
      const { error } = await sb.auth.signInWithPassword({
        email: document.getElementById('cg-email-in').value.trim(),
        password: document.getElementById('cg-pass-in').value,
      });
      if (error) statusEl.textContent = error.message;
    };

    document.getElementById('cg-signup-btn').onclick = async () => {
      const username = document.getElementById('cg-user-in').value.trim();
      if (!username) { statusEl.textContent = 'Enter a handle first.'; return; }
      const { error } = await sb.auth.signUp({
        email: document.getElementById('cg-email-in').value.trim(),
        password: document.getElementById('cg-pass-in').value,
        options: { data: { username } },
      });
      statusEl.textContent = error ? error.message : 'Account created! Click LOGIN.';
    };

    formEl.onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('cg-msg-in');
      const content = input.value.trim();
      if (!content || !profile) return;
      input.value = '';
      await sb.from('messages').insert({ user_id: profile.id, username: profile.username, content });
    };

    sb.auth.onAuthStateChange((_ev, session) => {
      if (session && session.user) bootChat(session.user);
    });
  };
  document.head.appendChild(sdk);
})();
