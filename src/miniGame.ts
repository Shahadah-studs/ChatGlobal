interface FallingItem {
  x: number;
  y: number;
  vy: number;
  radius: number;
  type: 'globe' | 'golden' | 'bug';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
}

let overlay: HTMLElement | null = null;
let animId: number | null = null;
let isPlaying = false;

export function initMiniGame() {
  const userBarActions = document.querySelector('.user-bar > div');
  if (!userBarActions || document.getElementById('open-game-btn')) return;

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.id = 'open-game-btn';
  playBtn.className = 'retro-btn small';
  playBtn.textContent = '🦆 PLAY';
  playBtn.title = 'Play Duck Globe Catch';
  playBtn.onclick = openGameModal;
  userBarActions.prepend(playBtn);
}

function openGameModal() {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'game-modal-overlay';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="profile-modal-card game-modal-card">
        <div class="modal-header">
          <span>🦆 DUCK GLOBE CATCH</span>
          <button id="close-game-modal" class="del-msg-btn">X</button>
        </div>
        <div class="modal-body" style="align-items: center; gap: 12px;">
          <div class="game-hud">
            <span>SCORE: <strong id="game-score">0</strong></span>
            <span>COMBO: <strong id="game-combo">x1</strong></span>
            <span>BEST: <strong id="game-best">0</strong></span>
          </div>
          <canvas id="duck-game-canvas" width="360" height="420"></canvas>
          <button type="button" id="restart-game-btn" class="retro-btn small">🔄 RESTART</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeGameModal();
    });
    document.getElementById('close-game-modal')?.addEventListener('click', closeGameModal);
    document.getElementById('restart-game-btn')?.addEventListener('click', startGameLoop);
  }

  overlay.classList.remove('hidden');
  startGameLoop();
}

function closeGameModal() {
  isPlaying = false;
  if (animId) cancelAnimationFrame(animId);
  overlay?.classList.add('hidden');
}

function startGameLoop() {
  const canvas = document.getElementById('duck-game-canvas') as HTMLCanvasElement;
  const scoreEl = document.getElementById('game-score') as HTMLElement;
  const comboEl = document.getElementById('game-combo') as HTMLElement;
  const bestEl = document.getElementById('game-best') as HTMLElement;
  if (!canvas) return;

  const ctx = canvas.getContext('2d')!;
  if (animId) cancelAnimationFrame(animId);

  let bestScore = Number(localStorage.getItem('chatglobal-duck-best') || '0');
  bestEl.textContent = String(bestScore);

  let score = 0;
  let combo = 1;
  let duckX = canvas.width / 2;
  const duckY = canvas.height - 42;
  const duckRadius = 24;
  let gameOver = false;
  let frameCount = 0;

  const items: FallingItem[] = [];
  const particles: Particle[] = [];

  scoreEl.textContent = '0';
  comboEl.textContent = 'x1';
  isPlaying = true;

  const updatePointerX = (clientX: number) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const rawX = (clientX - rect.left) * scaleX;
    duckX = Math.max(duckRadius, Math.min(canvas.width - duckRadius, rawX));
  };

  canvas.onmousemove = (e) => updatePointerX(e.clientX);
  canvas.ontouchmove = (e) => {
    e.preventDefault();
    if (e.touches[0]) updatePointerX(e.touches[0].clientX);
  };

  function spawnParticles(x: number, y: number, color: string, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 1.5 + Math.random() * 3.5;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        color,
      });
    }
  }

  function loop() {
    if (!isPlaying) return;
    frameCount++;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle grid background
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    if (!gameOver) {
      // Spawn falling items faster as score increases
      const spawnRate = Math.max(22, 48 - Math.floor(score / 15));
      if (frameCount % spawnRate === 0) {
        const roll = Math.random();
        const type: FallingItem['type'] =
          roll < 0.24 ? 'bug' : roll < 0.4 ? 'golden' : 'globe';
        items.push({
          x: 24 + Math.random() * (canvas.width - 48),
          y: -20,
          vy: 2.6 + Math.random() * 1.8 + Math.min(3.5, score * 0.03),
          radius: type === 'golden' ? 14 : 16,
          type,
        });
      }

      // Update & draw falling items
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        item.y += item.vy;

        ctx.font = item.type === 'golden' ? '26px sans-serif' : '28px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const icon = item.type === 'bug' ? '👾' : item.type === 'golden' ? '⭐' : '🌐';
        ctx.fillText(icon, item.x, item.y);

        // Collision check with Duck
        const dx = item.x - duckX;
        const dy = item.y - duckY;
        const dist = Math.hypot(dx, dy);

        if (dist < duckRadius + item.radius - 4) {
          if (item.type === 'bug') {
            gameOver = true;
            spawnParticles(duckX, duckY, '#ef4444', 24);
          } else {
            const pts = (item.type === 'golden' ? 5 : 1) * combo;
            score += pts;
            combo = Math.min(8, combo + 1);
            scoreEl.textContent = String(score);
            comboEl.textContent = `x${combo}`;
            spawnParticles(
              item.x,
              item.y,
              item.type === 'golden' ? '#fbbf24' : '#38bdf8',
              14
            );

            if (score > bestScore) {
              bestScore = score;
              bestEl.textContent = String(bestScore);
              localStorage.setItem('chatglobal-duck-best', String(bestScore));
            }
          }
          items.splice(i, 1);
          continue;
        }

        // Missed globe resets combo
        if (item.y > canvas.height + 20) {
          if (item.type !== 'bug') {
            combo = 1;
            comboEl.textContent = 'x1';
          }
          items.splice(i, 1);
        }
      }
    }

    // Draw Duck Player
    if (!gameOver) {
      ctx.font = '38px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🦆', duckX, duckY);
    }

    // Update & draw particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= 0.035;
      if (p.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (gameOver) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px Space Grotesk, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER!', canvas.width / 2, canvas.height / 2 - 18);
      ctx.font = '16px Space Grotesk, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`Final Score: ${score} — Click RESTART`, canvas.width / 2, canvas.height / 2 + 16);
    }

    animId = requestAnimationFrame(loop);
  }

  loop();
}
