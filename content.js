// ============================================================
//  Otvet Blacklist — content.js
// ============================================================

const STORAGE_KEY = 'blacklist';
const ENABLED_KEY = 'enabled';

let blacklist = {};
let enabled = true;
let ready = false;

// ── SPA навигация патчим СРАЗУ, синхронно, до любых await ────
;(function patchHistoryImmediately() {
  let lastUrl = location.href;

  const patch = (method) => {
    const orig = history[method];
    history[method] = function (...args) {
      orig.apply(this, args);
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        onUrlChange();
      }
    };
  };
  patch('pushState');
  patch('replaceState');

  window.addEventListener('popstate', () => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      onUrlChange();
    }
  });
})();

// ── helpers ──────────────────────────────────────────────────

function getPageType() {
  const p = location.pathname;
  if (/^\/question\//.test(p)) return 'question';
  if (/^\/profile\/id\d+/.test(p)) return 'profile';
  if (p === '/' || p === '') return 'main';
  return 'other';
}

function extractId(href) {
  const m = href && href.match(/\/profile\/id(\d+)/);
  return m ? m[1] : null;
}

function isUserBlacklisted(userId, nick) {
  if (userId && blacklist[userId]) return true;
  if (nick) {
    const lowerNick = nick.toLowerCase();
    for (const entry of Object.values(blacklist)) {
      if (entry.nick && entry.nick.toLowerCase() === lowerNick) return true;
    }
  }
  return false;
}

// ── фильтрация ───────────────────────────────────────────────

const removedParents = new WeakSet();

function findParentToRemove(link) {
  const PAGE = getPageType();
  const hits = [];
  let node = link.parentElement;

  while (node && node !== document.body) {
    const cl = node.classList;
    if (!cl) { node = node.parentElement; continue; }

    if (PAGE === 'main' && cl.contains('wjjeg')) hits.push(node);
    if (PAGE === 'question' && cl.contains('cxc3c')) hits.push(node);
    if (cl.contains('nt--item-container')) hits.push(node);

    node = node.parentElement;
  }

  return hits.length ? hits[hits.length - 1] : null;
}

function filterLinks() {
  if (!enabled) return;
  const links = document.querySelectorAll('a[href*="/profile/id"]');
  for (const link of links) {
    const href = link.getAttribute('href') || '';
    const userId = extractId(href);
    const nick = link.textContent.trim();
    if (!userId && !nick) continue;
    if (!isUserBlacklisted(userId, nick)) continue;
    const parent = findParentToRemove(link);
    if (parent && !removedParents.has(parent)) {
      removedParents.add(parent);
      parent.remove();
    }
  }
}

// ── кнопка ───────────────────────────────────────────────────

function detectNick() {
  const selectors = ['.KDSit .u6pge', '.dKYWz.Ms8PB .u6pge', '.dKYWz .u6pge', '.u6pge'];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && el.textContent.trim()) return el.textContent.trim();
  }
  return '';
}

function injectProfileButton(profileId) {
  if (document.getElementById('bl-profile-btn')) return;
  if (!document.body) return;

  const btn = document.createElement('button');
  btn.id = 'bl-profile-btn';
  btn.style.cssText = `
    position: fixed !important;
    top: 80px !important;
    right: 20px !important;
    z-index: 2147483647 !important;
    padding: 9px 18px !important;
    border-radius: 10px !important;
    border: none !important;
    cursor: pointer !important;
    font-size: 13px !important;
    font-weight: 700 !important;
    box-shadow: 0 3px 12px rgba(0,0,0,0.4) !important;
    line-height: 1.4 !important;
    font-family: sans-serif !important;
    letter-spacing: 0.3px !important;
    color: #fff !important;
  `;

  function updateBtn() {
    const inList = !!blacklist[profileId];
    btn.textContent = inList ? '✅ В чёрном списке — убрать' : '🚫 Добавить в ЧС';
    btn.style.background = (inList ? '#c0392b' : '#1a1a2e') + ' !important';
  }

  btn.addEventListener('mouseenter', () => { btn.style.transform = 'scale(1.04)'; });
  btn.addEventListener('mouseleave', () => { btn.style.transform = 'scale(1)'; });

  btn.addEventListener('click', async () => {
    const nick = detectNick();
    const data = await browser.storage.local.get(STORAGE_KEY);
    const list = data[STORAGE_KEY] || {};
    if (list[profileId]) {
      delete list[profileId];
    } else {
      list[profileId] = { id: profileId, nick };
    }
    await browser.storage.local.set({ [STORAGE_KEY]: list });
    blacklist = list;
    updateBtn();
    filterLinks();
  });

  browser.storage.onChanged.addListener((changes) => {
    if (changes[STORAGE_KEY]) {
      blacklist = changes[STORAGE_KEY].newValue || {};
      updateBtn();
    }
  });

  document.body.appendChild(btn);
  updateBtn();
  console.log('[BL] Кнопка добавлена для профиля', profileId);
}

// ── вставка кнопки с ретраями ─────────────────────────────────

let btnRetryTimer = null;
let btnRetryCount = 0;
const BTN_MAX_RETRIES = 20; // 20 × 500мс = 10 секунд

function tryInjectButton() {
  clearTimeout(btnRetryTimer);
  btnRetryCount = 0;

  const attempt = () => {
    const m = location.pathname.match(/\/profile\/id(\d+)/);
    if (!m) return; // не профиль

    if (document.getElementById('bl-profile-btn')) return; // уже есть

    if (document.body) {
      injectProfileButton(m[1]);
    }

    // Если всё ещё нет — повторяем
    if (!document.getElementById('bl-profile-btn') && btnRetryCount < BTN_MAX_RETRIES) {
      btnRetryCount++;
      btnRetryTimer = setTimeout(attempt, 500);
    }
  };

  attempt();
}

// ── смена URL ────────────────────────────────────────────────

function onUrlChange() {
  console.log('[BL] URL:', location.pathname, '| тип:', getPageType());

  const old = document.getElementById('bl-profile-btn');
  if (old) old.remove();

  setTimeout(() => {
    filterLinks();
    tryInjectButton();
  }, 300);
}

// ── MutationObserver ─────────────────────────────────────────

let mutationTimer = null;

const observer = new MutationObserver(() => {
  if (!ready || !enabled) return;
  clearTimeout(mutationTimer);
  mutationTimer = setTimeout(() => {
    filterLinks();
    if (getPageType() === 'profile' && !document.getElementById('bl-profile-btn')) {
      tryInjectButton();
    }
  }, 150);
});

// ── инициализация ─────────────────────────────────────────────

async function init() {
  const data = await browser.storage.local.get([STORAGE_KEY, ENABLED_KEY]);
  blacklist = data[STORAGE_KEY] || {};
  enabled = data[ENABLED_KEY] !== false;
  ready = true;

  browser.storage.onChanged.addListener((changes) => {
    if (changes[STORAGE_KEY]) blacklist = changes[STORAGE_KEY].newValue || {};
    if (changes[ENABLED_KEY]) enabled = changes[ENABLED_KEY].newValue !== false;
    filterLinks();
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });

  filterLinks();
  tryInjectButton();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      filterLinks();
      tryInjectButton();
    });
  }
}

init();
