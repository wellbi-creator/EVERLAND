import Phaser from 'phaser';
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

function openPanel(kind: string) {
  const views: Record<string, [string, string]> = {
    inventory: ['Инвентарь', '<div class="inventory-grid"><div>🪵<b id="panel-wood">0</b><small>Дерево</small></div><div>🪨<b id="panel-stone">0</b><small>Камень</small></div></div><p class="muted">Собранные ресурсы хранятся здесь.</p>'],
    gather: ['Сбор ресурсов', '<p>Подойди к дереву или камню. На компьютере нажми <b>E</b>, на телефоне — кнопку действия.</p>'],
    craft: ['Мастерская', '<div class="recipe"><span>🪵 Деревянные доски</span><b>10 дерева</b><button disabled>Скоро</button></div><div class="recipe"><span>🔥 Костёр</span><b>8 дерева · 4 камня</b><button disabled>Скоро</button></div><p class="muted">Рецепты будут открываться по мере развития персонажа.</p>'],
    menu: ['Путешествие', '<p><b>EVERLAND</b> — твой мир только начинается.</p><p class="muted">Сохранения, профиль и выбор серверов подключим следующим этапом.</p>'],
  };
  const [heading, html] = views[kind] ?? views.menu;
  title.textContent = heading;
  content.innerHTML = html;
  panel.classList.remove('hidden');
  syncResources();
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
