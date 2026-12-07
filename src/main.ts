import Phaser from 'phaser';
import type { User } from '@supabase/supabase-js';
import { loadOrCreateProfile, supabase, type PlayerProfile } from './lib/supabase';
import { WorldScene } from './game/WorldScene';
import './style.css';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  backgroundColor: '#789b55',
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 640,
  },
  scene: [WorldScene],
});

const panel = document.querySelector<HTMLElement>('#panel')!;
const title = document.querySelector<HTMLElement>('#panel-title')!;
const content = document.querySelector<HTMLElement>('#panel-content')!;
let activeUser: User | null = null;
let activeProfile: PlayerProfile | null = null;
let accountMode: 'signin' | 'signup' = 'signin';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char);
}

function openPanel(kind: string) {
  const views: Record<string, [string, string]> = {
    inventory: ['Инвентарь', '<div class="inventory-grid"><div>🪵<b id="panel-wood">0</b><small>Дерево</small></div><div>🪨<b id="panel-stone">0</b><small>Камень</small></div><div>🪚<b id="panel-boards">0</b><small>Доски</small></div><div>🔥<b id="panel-campfires">0</b><small>Костры</small></div></div><p class="muted">Все собранные и созданные предметы находятся здесь.</p>'],
    gather: ['Сбор ресурсов', '<p>Подойди к дереву или камню. На компьютере нажми <b>E</b>, на телефоне — кнопку действия.</p>'],
    craft: ['Мастерская', '<p class="muted">Создавай полезные предметы из собранных ресурсов.</p><div class="recipe"><span>🪚 4 деревянные доски<br><small>10 дерева</small></span><button class="craft-button" data-craft="boards">Создать</button></div><div class="recipe"><span>🔥 Костёр<br><small>8 дерева · 4 камня</small></span><button class="craft-button" data-craft="campfire">Создать</button></div><p id="craft-status" class="muted">Ресурсы списываются только после успешного создания.</p>'],
    shop: ['Торговая площадь', '<div class="shop-feature"><div class="shop-feature-icon">⚒️</div><div><b>Мастерская EVERLAND</b><p class="muted">Здесь можно перерабатывать добытые материалы и готовить предметы для будущего строительства.</p></div></div><button class="panel-action primary-action" id="open-crafting">🪚 Открыть мастерскую</button><button class="panel-action" id="open-inventory">🎒 Мой инвентарь</button>'],
    menu: ['Путешествие', '<p><b>EVERLAND</b> — твой мир только начинается.</p><p class="muted">Исследуй земли, собирай ресурсы и создавай свой дом.</p><button class="panel-action" id="open-profile">👤 Открыть профиль</button><button class="panel-action" id="open-settings">⚙ Настройки мира</button>'],
    profile: ['Профиль игрока', '<p class="muted">Загружаем профиль путешественника…</p>'],
    settings: ['Настройки', '<div class="settings-group"><h3>ИГРА</h3><div class="settings-row"><span>Язык интерфейса</span><select id="setting-language"><option value="ru">Русский</option><option value="en">English</option></select></div><div class="settings-row"><span>Звуковые эффекты</span><input id="setting-sound" type="checkbox" checked></div><div class="settings-row"><span>Музыка</span><input id="setting-music" type="checkbox" checked></div></div><div class="settings-group"><h3>УПРАВЛЕНИЕ</h3><p class="muted">На телефоне — виртуальный джойстик и кнопка действия. На компьютере — WASD или стрелки, E для взаимодействия.</p></div><div class="settings-group"><h3>ЭКРАН</h3><p class="muted">Для комфортной игры используй горизонтальную ориентацию.</p></div>'],
    account: ['Профиль игрока', '<p class="muted">Загружаем профиль…</p>'],
  };
  const [heading, html] = views[kind] ?? views.menu;
  title.textContent = heading;
  content.innerHTML = html;
  panel.classList.remove('hidden');
  syncResources();
  if (kind === 'profile' || kind === 'account') void renderAccount();
  if (kind === 'craft') bindCraftButtons();
  if (kind === 'shop') {
    document.querySelector('#open-crafting')?.addEventListener('click', () => openPanel('craft'));
    document.querySelector('#open-inventory')?.addEventListener('click', () => openPanel('inventory'));
  }
  if (kind === 'menu') {
    document.querySelector('#open-profile')?.addEventListener('click', () => openPanel('profile'));
    document.querySelector('#open-settings')?.addEventListener('click', () => openPanel('settings'));
  }
  if (kind === 'settings') {
    const language = document.querySelector<HTMLSelectElement>('#setting-language');
    const sound = document.querySelector<HTMLInputElement>('#setting-sound');
    const music = document.querySelector<HTMLInputElement>('#setting-music');
    if (language) language.value = localStorage.getItem('everland-language') ?? 'ru';
    if (sound) sound.checked = localStorage.getItem('everland-sound') !== 'off';
    if (music) music.checked = localStorage.getItem('everland-music') !== 'off';
    language?.addEventListener('change', () => localStorage.setItem('everland-language', language.value));
    sound?.addEventListener('change', () => localStorage.setItem('everland-sound', sound.checked ? 'on' : 'off'));
    music?.addEventListener('change', () => localStorage.setItem('everland-music', music.checked ? 'on' : 'off'));
  }
}

function syncResources() {
  const scene = game.scene.getScene('WorldScene') as WorldScene | undefined;
  if (!scene) return;
  const wood = scene.wood;
  const stone = scene.stone;
  document.querySelector('#wood-count')!.textContent = String(wood);
  document.querySelector('#stone-count')!.textContent = String(stone);
  const pw = document.querySelector('#panel-wood');
  const ps = document.querySelector('#panel-stone');
  const pb = document.querySelector('#panel-boards');
  const pc = document.querySelector('#panel-campfires');
  if (pw) pw.textContent = String(wood);
  if (ps) ps.textContent = String(stone);
  if (pb) pb.textContent = String(scene.boards);
  if (pc) pc.textContent = String(scene.campfires);
  document.querySelectorAll<HTMLButtonElement>('.craft-button').forEach((button) => {
    const item = button.dataset.craft;
    button.disabled = item === 'boards' ? wood < 10 : wood < 8 || stone < 4;
  });
}

function bindCraftButtons() {
  document.querySelectorAll<HTMLButtonElement>('.craft-button').forEach((button) => {
    button.addEventListener('click', () => {
      const scene = game.scene.getScene('WorldScene') as WorldScene | undefined;
      const item = button.dataset.craft;
      if (!scene || (item !== 'boards' && item !== 'campfire')) return;
      if (!scene.craft(item)) {
        const status = document.querySelector<HTMLElement>('#craft-status');
        if (status) status.textContent = 'Недостаточно ресурсов для этого рецепта.';
      }
      syncResources();
    });
  });
}

function showAccountMessage(message: string, isError = false) {
  const status = document.querySelector<HTMLElement>('#account-status');
  if (status) {
    status.textContent = message;
    status.classList.toggle('error-text', isError);
  }
}

async function renderAccount() {
  if (!supabase) {
    content.innerHTML = '<p class="error-text">Не найдены настройки Supabase. Добавь переменные окружения VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY.</p>';
    return;
  }

  const { data: { session } } = await supabase.auth.getSession();
  activeUser = session?.user ?? null;

  if (activeUser) {
    try {
      activeProfile = await loadOrCreateProfile(activeUser);
    } catch (error) {
      content.innerHTML = '<p class="error-text">Не удалось загрузить профиль. Проверь подключение и политики доступа.</p>';
      console.error(error);
      return;
    }
    const profile = activeProfile;
    const scene = game.scene.getScene('WorldScene') as WorldScene | undefined;
    content.innerHTML = `
      <div class="profile-hero">
        <div class="account-avatar">✦</div>
        <div><strong>${escapeHtml(profile.username)}</strong><small class="muted" style="display:block;margin-top:5px">${escapeHtml(activeUser.email ?? '')}</small><small class="muted">Путешественник EVERLAND</small></div>
      </div>
      <div class="profile-stats">
        <div class="profile-stat"><b>${scene?.wood ?? 0}</b><small>ДЕРЕВО СОБРАНО</small></div>
        <div class="profile-stat"><b>${scene?.stone ?? 0}</b><small>КАМНЯ ДОБЫТО</small></div>
        <div class="profile-stat"><b>1</b><small>ОТКРЫТЫЙ МИР</small></div>
        <div class="profile-stat"><b>1</b><small>УРОВЕНЬ</small></div>
      </div>
      <form id="profile-form" class="account-form">
        <label for="profile-username">Игровой ник</label>
        <input id="profile-username" name="username" minlength="3" maxlength="20" required value="${escapeHtml(profile.username)}" autocomplete="nickname" />
        <label for="profile-bio">О себе</label>
        <textarea id="profile-bio" name="bio" maxlength="240" rows="3" placeholder="Расскажи о своём путешественнике…">${escapeHtml(profile.bio)}</textarea>
        <button class="panel-action primary-action" type="submit">Сохранить профиль</button>
      </form>
      <button class="panel-action logout-action" id="sign-out">Выйти из аккаунта</button>
      <p class="muted account-note">Профиль сохранён в EVERLAND.</p>
    `;
    document.querySelector<HTMLFormElement>('#profile-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!supabase || !activeUser) return;
      const form = event.currentTarget as HTMLFormElement;
      const formData = new FormData(form);
      const username = String(formData.get('username') ?? '').trim();
      const bio = String(formData.get('bio') ?? '').trim();
      if (username.length < 3 || username.length > 20) {
        showAccountMessage('Ник должен содержать от 3 до 20 символов.', true);
        return;
      }
      const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submit) { submit.disabled = true; submit.textContent = 'Сохраняем…'; }
      const { error } = await supabase.from('profiles').update({ username, bio }).eq('id', activeUser.id);
      if (error) {
        showAccountMessage(error.code === '23505' ? 'Этот ник уже занят. Выбери другой.' : error.message, true);
        if (submit) { submit.disabled = false; submit.textContent = 'Сохранить профиль'; }
        return;
      }
      activeProfile = { ...activeProfile!, username, bio };
      showAccountMessage('Профиль успешно сохранён.');
      if (submit) { submit.disabled = false; submit.textContent = 'Сохранено ✓'; }
    });
    document.querySelector('#sign-out')?.addEventListener('click', async () => {
      const { error } = await supabase!.auth.signOut();
      if (error) showAccountMessage(error.message, true);
      else {
        activeUser = null;
        activeProfile = null;
        accountMode = 'signin';
        void renderAccount();
      }
    });
    content.insertAdjacentHTML('beforeend', '<div id="account-status" class="account-status" aria-live="polite"></div>');
    return;
  }

  activeProfile = null;
  const isSignup = accountMode === 'signup';
  content.innerHTML = `
    <div class="auth-intro"><div class="account-avatar">✦</div><h3>${isSignup ? 'Создай своего героя' : 'С возвращением'}</h3><p class="muted">${isSignup ? 'Зарегистрируйся, чтобы сохранить свой путь.' : 'Войди, чтобы продолжить путешествие.'}</p></div>
    <form id="auth-form" class="account-form">
      ${isSignup ? '<label for="auth-username">Игровой ник</label><input id="auth-username" name="username" minlength="3" maxlength="20" placeholder="Например, ForestFox" autocomplete="nickname" required />' : ''}
      <label for="auth-email">Email</label>
      <input id="auth-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" required />
      <label for="auth-password">Пароль</label>
      <input id="auth-password" name="password" type="password" minlength="6" placeholder="Минимум 6 символов" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required />
      <button class="panel-action primary-action" type="submit">${isSignup ? 'Создать аккаунт' : 'Войти в игру'}</button>
    </form>
    <button class="text-action" id="switch-auth" type="button">${isSignup ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'}</button>
    <div id="account-status" class="account-status" aria-live="polite"></div>
  `;

  document.querySelector('#switch-auth')?.addEventListener('click', () => {
    accountMode = accountMode === 'signin' ? 'signup' : 'signin';
    void renderAccount();
  });

  document.querySelector<HTMLFormElement>('#auth-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const username = String(data.get('username') ?? '').trim();
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submit) { submit.disabled = true; submit.textContent = 'Подключаемся…'; }
    if (accountMode === 'signup') {
      if (username.length < 3 || username.length > 20) {
        showAccountMessage('Ник должен содержать от 3 до 20 символов.', true);
        if (submit) { submit.disabled = false; submit.textContent = 'Создать аккаунт'; }
        return;
      }
      const { data: result, error } = await supabase!.auth.signUp({
        email,
        password,
        options: { data: { username }, emailRedirectTo: window.location.origin },
      });
      if (error) {
        showAccountMessage(error.message, true);
      } else if (result.session) {
        activeUser = result.user;
        try {
          activeProfile = await loadOrCreateProfile(result.user!);
          await renderAccount();
        } catch (profileError) {
          showAccountMessage(profileError instanceof Error ? profileError.message : 'Не удалось создать профиль.', true);
        }
      } else {
        showAccountMessage('Почти готово! Подтверди email по ссылке из письма, затем войди в игру.');
      }
    } else {
      const { data: result, error } = await supabase!.auth.signInWithPassword({ email, password });
      if (error) {
        showAccountMessage(error.message, true);
      } else if (result.user) {
        activeUser = result.user;
        try {
          activeProfile = await loadOrCreateProfile(result.user);
          await renderAccount();
        } catch (profileError) {
          showAccountMessage(profileError instanceof Error ? profileError.message : 'Не удалось загрузить профиль.', true);
        }
      }
    }
    const currentSubmit = document.querySelector<HTMLButtonElement>('#auth-form button[type="submit"]');
    if (currentSubmit) { currentSubmit.disabled = false; currentSubmit.textContent = accountMode === 'signup' ? 'Создать аккаунт' : 'Войти в игру'; }
  });
}

document.querySelectorAll<HTMLButtonElement>('[data-panel]').forEach((button) => {
  button.addEventListener('click', () => openPanel(button.dataset.panel ?? 'inventory'));
});
document.querySelector('#close-panel')!.addEventListener('click', () => panel.classList.add('hidden'));
window.addEventListener('everland:resources', syncResources);
window.addEventListener('everland:open-panel', (event) => {
  const kind = (event as CustomEvent<string>).detail;
  if (kind === 'shop') openPanel('shop');
});

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    activeUser = session?.user ?? null;
    if (!activeUser) activeProfile = null;
    if (!panel.classList.contains('hidden') && (title.textContent ?? '').includes('Профиль')) {
      queueMicrotask(() => void renderAccount());
    }
  });
  void supabase.auth.getSession().then(({ data }) => {
    activeUser = data.session?.user ?? null;
  });
}

window.addEventListener('resize', () => game.scale.refresh());
