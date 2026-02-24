// popup.js

const STORAGE_KEY = 'blacklist';
const ENABLED_KEY = 'enabled';

// Хранилище базового URL для ссылок на профили
// (берём из первого активного таба на нужном домене, иначе fallback)
const PROFILE_BASE = 'https://otvet.live';

let blacklist = {};
let searchQuery = '';

// ── рендер списка ────────────────────────────────────────────

function getFirstLetter(nick) {
  return (nick && nick.trim()[0]) ? nick.trim()[0].toUpperCase() : '?';
}

function renderList() {
  const listEl = document.getElementById('list');
  const countEl = document.getElementById('count');

  const entries = Object.values(blacklist);
  const filtered = searchQuery
    ? entries.filter(e =>
        (e.nick && e.nick.toLowerCase().includes(searchQuery)) ||
        (e.id && e.id.includes(searchQuery))
      )
    : entries;

  countEl.textContent = entries.length;

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="empty">
        <div class="icon">${entries.length ? '🔍' : '🚫'}</div>
        ${entries.length
          ? 'Ничего не найдено по запросу'
          : 'Список пуст.<br>Зайдите на профиль пользователя<br>и нажмите кнопку добавления.'
        }
      </div>`;
    return;
  }

  listEl.innerHTML = filtered.map(entry => `
    <div class="item" data-id="${entry.id}">
      <div class="item-avatar">${getFirstLetter(entry.nick)}</div>
      <div class="item-info">
        <div class="item-nick">${escapeHtml(entry.nick || '—')}</div>
        <div class="item-id">
          ID: ${entry.id}
          &nbsp;·&nbsp;
          <a class="item-link" href="${PROFILE_BASE}/profile/id${entry.id}/" target="_blank">открыть профиль ↗</a>
        </div>
      </div>
      <button class="btn-remove" data-id="${entry.id}" title="Убрать из ЧС">✕</button>
    </div>
  `).join('');

  // Навешиваем обработчики кнопок удаления
  listEl.querySelectorAll('.btn-remove').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      delete blacklist[id];
      await browser.storage.local.set({ [STORAGE_KEY]: blacklist });
      renderList();
    });
  });
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── toggle вкл/выкл ─────────────────────────────────────────

const toggleEl = document.getElementById('toggle-enabled');
const labelEl = document.getElementById('toggle-label');

async function setEnabled(val) {
  await browser.storage.local.set({ [ENABLED_KEY]: val });
  labelEl.textContent = val ? 'Вкл' : 'Выкл';
  document.body.classList.toggle('disabled', !val);
}

toggleEl.addEventListener('change', () => setEnabled(toggleEl.checked));

// ── поиск ────────────────────────────────────────────────────

document.getElementById('search').addEventListener('input', (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  renderList();
});

// ── очистить всё ─────────────────────────────────────────────

document.getElementById('btn-clear-all').addEventListener('click', async () => {
  if (!confirm('Очистить весь чёрный список?')) return;
  blacklist = {};
  await browser.storage.local.set({ [STORAGE_KEY]: {} });
  renderList();
});

// ── инициализация ─────────────────────────────────────────────

async function init() {
  const data = await browser.storage.local.get([STORAGE_KEY, ENABLED_KEY]);
  blacklist = data[STORAGE_KEY] || {};
  const isEnabled = data[ENABLED_KEY] !== false;

  toggleEl.checked = isEnabled;
  labelEl.textContent = isEnabled ? 'Вкл' : 'Выкл';
  document.body.classList.toggle('disabled', !isEnabled);

  renderList();
}

// Обновляем если что-то изменилось пока popup открыт
browser.storage.onChanged.addListener((changes) => {
  if (changes[STORAGE_KEY]) {
    blacklist = changes[STORAGE_KEY].newValue || {};
    renderList();
  }
  if (changes[ENABLED_KEY]) {
    const val = changes[ENABLED_KEY].newValue !== false;
    toggleEl.checked = val;
    labelEl.textContent = val ? 'Вкл' : 'Выкл';
    document.body.classList.toggle('disabled', !val);
  }
});

init();
