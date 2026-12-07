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
    inventory: ['Инвентарь', '<div class="inventory-grid"><div>🪵<b id="panel-wood">0</b><small>Дерево</small></div><div>🪨<b id="panel-stone">0</b><small>Камень</small></div></div><p class="muted">Собранные ресурсы хранятся здесь.</p>'],
    gather: ['Сбор ресурсов', '<p>Подойди к дереву или камню. На компьютере нажми <b>E</b>, на телефоне — кнопку действия.</p>'],
    craft: ['Мастерская', '<div class="recipe"><span>🪵 Деревянные доски</span><b>10 дерева</b><button disabled>Скоро</button></div><div class="recipe"><span>🔥 Костёр</span><b>8 дерева · 4 камня</b><button disabled>Скоро</button></div><p class="muted">Рецепты будут открываться по мере развития персонажа.</p>'],
    menu: ['Путешествие', '<p><b>EVERLAND</b> — твой мир только начинается.</p><button class="panel-action" id="open-account">👤 Аккаунт и профиль</button><p class="muted">Сохранения, миры и серверы подключим следующим этапом.</p>'],
    account: ['Аккаунт', '<p class="muted">Подключаем аккаунт…</p>'],
  };
  const [heading, html] = views[kind] ?? views.menu;
  title.textContent = heading;
  content.innerHTML = html;
  panel.classList.remove('hidden');
  syncResources();
  if (kind === 'account') void renderAccount();
  if (kind === 'menu') {
    document.querySelector('#open-account')?.addEventListener('click', () => openPanel('account'));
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
  if (pw) pw.textContent = String(wood);
  if (ps) ps.textContent = String(stone);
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
    content.innerHTML = `
      <div class="account-card">
        <div class="account-avatar">✦</div>
        <div><strong>${escapeHtml(profile.username)}</strong><small>${escapeHtml(activeUser.email ?? '')}</small></div>
        <span class="online-dot"></span>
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
document.querySelector('#menu-button')!.addEventListener('click', () => openPanel('menu'));
document.querySelector('#close-panel')!.addEventListener('click', () => panel.classList.add('hidden'));
document.querySelector('#touch-action')!.addEventListener('click', () => {
  const scene = game.scene.getScene('WorldScene') as WorldScene;
  scene.gatherNearby();
  syncResources();
});
window.addEventListener('everland:resources', syncResources);

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    activeUser = session?.user ?? null;
    if (!activeUser) activeProfile = null;
    if (!panel.classList.contains('hidden') && title.textContent === 'Аккаунт') {
      queueMicrotask(() => void renderAccount());
    }
  });
  void supabase.auth.getSession().then(({ data }) => {
    activeUser = data.session?.user ?? null;
  });
}

const joy = document.querySelector<HTMLElement>('.joy-base')!;
const knob = document.querySelector<HTMLElement>('#joy-knob')!;
let pointerId: number | null = null;
function setJoystick(event: PointerEvent) {
  const rect = joy.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const length = Math.max(1, Math.hypot(dx, dy));
  const scale = Math.min(34, length) / length;
  const x = dx * scale;
  const y = dy * scale;
  knob.style.transform = `translate(${x}px, ${y}px)`;
  window.dispatchEvent(new CustomEvent('everland:joystick', { detail: { x: x / 34, y: y / 34 } }));
}
joy.addEventListener('pointerdown', (event) => {
  pointerId = event.pointerId;
  joy.setPointerCapture(pointerId);
  setJoystick(event);
});
joy.addEventListener('pointermove', (event) => { if (event.pointerId === pointerId) setJoystick(event); });
function releaseJoystick() {
  pointerId = null;
  knob.style.transform = 'translate(0, 0)';
  window.dispatchEvent(new CustomEvent('everland:joystick', { detail: { x: 0, y: 0 } }));
}
joy.addEventListener('pointerup', releaseJoystick);
joy.addEventListener('pointercancel', releaseJoystick);

window.addEventListener('resize', () => game.scale.refresh());
