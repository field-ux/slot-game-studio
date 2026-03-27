// @slot-studio/game-client — main entry point
// Bootstraps PixiJS, loads assets, wires up game controller

import { AssetLoader }    from './assets/AssetLoader';
import { SoundManager }   from './audio/SoundManager';
import { GameRenderer }   from './renderer/GameRenderer';
import { GameController } from './game/GameController';

async function main() {
  const loadingScreen = document.getElementById('loading-screen')!;
  const loadingBar    = document.getElementById('loading-bar')!;
  const canvas        = document.getElementById('game-canvas') as HTMLCanvasElement;

  // 1. Load assets with progress feedback
  const assets = new AssetLoader();
  await assets.load(({ percent }) => {
    loadingBar.style.width = `${percent}%`;
  });

  // 2. Create renderer (PixiJS Application)
  const sound = new SoundManager();

  let controller: GameController;

  const renderer = new GameRenderer(canvas, assets, {
    onSpin:        () => controller.handleSpin(),
    onBetUp:       () => controller.handleBetUp(),
    onBetDown:     () => controller.handleBetDown(),
    onToggleMute:  () => controller.handleToggleMute(),
  });

  // 3. Create game controller
  controller = new GameController(renderer, sound);

  // 4. Initialize (fetch balance from server)
  await controller.init();

  // 5. Hide loading screen
  loadingScreen.classList.add('hidden');
  setTimeout(() => { loadingScreen.style.display = 'none'; }, 600);

  // 6. Init audio on first user interaction (browser autoplay policy)
  const initAudio = () => {
    sound.init();
    window.removeEventListener('pointerdown', initAudio);
    window.removeEventListener('keydown', initAudio);
  };
  window.addEventListener('pointerdown', initAudio, { once: true });
  window.addEventListener('keydown', initAudio, { once: true });

  // 7. Keyboard shortcut — spacebar to spin
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      controller.handleSpin();
    }
  });
}

main().catch((err) => {
  console.error('Failed to initialise Carnaval Slots:', err);
  const loadingScreen = document.getElementById('loading-screen');
  if (loadingScreen) {
    loadingScreen.innerHTML = `
      <div style="color:#ff4444;font-size:20px;padding:20px;text-align:center">
        ⚠️ Falha ao carregar o jogo<br>
        <small style="color:#aaa">${err?.message ?? 'Unknown error'}</small>
      </div>
    `;
  }
});
