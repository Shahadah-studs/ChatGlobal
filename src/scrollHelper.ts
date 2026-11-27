const messagesBox = document.getElementById('messages-box') as HTMLElement;

let jumpBtn: HTMLButtonElement | null = null;
let loadMoreBtn: HTMLButtonElement | null = null;

export function initScrollHelpers(onLoadMore: () => Promise<boolean>) {
  if (!messagesBox) return;

  // 1. Bouton flottant "Descendre en bas" (#6)
  if (!jumpBtn) {
    jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.id = 'scroll-bottom-btn';
    jumpBtn.className = 'scroll-bottom-btn hidden';
    jumpBtn.textContent = '↓ Latest';
    jumpBtn.onclick = () => {
      messagesBox.scrollTo({ top: messagesBox.scrollHeight, behavior: 'smooth' });
    };
    messagesBox.parentElement?.insertBefore(jumpBtn, messagesBox.nextSibling);
  }

  // 2. Bouton "Charger 5 anciens messages" en haut du chat (Économie Egress)
  if (!loadMoreBtn) {
    loadMoreBtn = document.createElement('button');
    loadMoreBtn.type = 'button';
    loadMoreBtn.id = 'load-more-btn';
    loadMoreBtn.className = 'load-more-btn';
    loadMoreBtn.textContent = '↑ Load 5 older messages';

    loadMoreBtn.onclick = async () => {
      if (!loadMoreBtn) return;
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Loading...';

      const prevHeight = messagesBox.scrollHeight;
      const hasMore = await onLoadMore();

      // Garde la position de lecture exacte après l'ajout en haut
      messagesBox.scrollTop = messagesBox.scrollHeight - prevHeight;

      if (!hasMore) {
        loadMoreBtn.textContent = 'Beginning of chat history';
        loadMoreBtn.disabled = true;
      } else {
        loadMoreBtn.textContent = '↑ Load more';
        loadMoreBtn.disabled = false;
      }
    };
  }

  // Affiche le bouton ↓ dès qu'on remonte de plus de 120px
  messagesBox.addEventListener('scroll', () => {
    if (!jumpBtn) return;
    const distanceFromBottom =
      messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight;
    jumpBtn.classList.toggle('hidden', distanceFromBottom < 120);
  });
}

export function attachLoadMoreHeader() {
  if (loadMoreBtn && messagesBox && !messagesBox.contains(loadMoreBtn)) {
    loadMoreBtn.disabled = false;
    loadMoreBtn.textContent = '↑ Load 5 older messages';
    messagesBox.prepend(loadMoreBtn);
  }
}
