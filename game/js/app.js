import { sfx } from './sound.js';
import { mountViceDrift } from './games/vice-drift.js';
import { mountApexHorizon } from './games/apex-horizon.js';
import { mountStarfallVanguard } from './games/starfall-vanguard.js';
import { mountRooftopRunner } from './games/rooftop-runner.js';
import { mountBlockfallTactics } from './games/blockfall-tactics.js';
import { mountCyberSnake } from './games/cyber-snake.js';
import { mountHyperStriker } from './games/hyper-striker.js';
import { mountBastionGrid } from './games/bastion-grid.js';

const GAMES = [
  {
    id: 'vice-drift',
    title: 'Vice Drift: Open City',
    genre: 'Open World',
    tags: ['gta', 'sandbox', 'driving', 'police', 'city', 'action', 'shooter'],
    cover: 'assets/covers/vice-drift.jpg',
    description: 'GTA-style open-world city sandbox. Hijack sports cars, drift avenues, evade 5-star police chases, and run timed getaway missions.',
    scoreLabel: 'Cash',
    scorePrefix: '$',
    controls: [
      { key: 'WASD / Arrows', label: 'Move & Drive' },
      { key: 'E / F', label: 'Hijack / Exit Car' },
      { key: 'Space', label: 'Handbrake Drift' },
      { key: 'Click', label: 'Shoot / Punch' },
      { key: '1 / 2 / 3', label: 'Weapons' },
    ],
    mount: mountViceDrift,
  },
  {
    id: 'apex-horizon',
    title: 'Apex Horizon',
    genre: 'Racing',
    tags: ['cars', 'highway', 'speed', 'drift', 'nitro'],
    cover: 'assets/covers/apex-horizon.jpg',
    description: 'Weave through coastal highway traffic at 200+ MPH, chain near-miss combos, and ignite nitro boost to climb the leaderboard.',
    scoreLabel: 'Score',
    scorePrefix: '',
    controls: [
      { key: 'A / D', label: 'Steer' },
      { key: 'W / S', label: 'Gas / Brake' },
      { key: 'Space', label: 'Nitro Boost' },
    ],
    mount: mountApexHorizon,
  },
  {
    id: 'starfall-vanguard',
    title: 'Starfall Vanguard',
    genre: 'Shooter',
    tags: ['space', 'arcade', 'boss', 'sci-fi', 'action'],
    cover: 'assets/covers/starfall-vanguard.jpg',
    description: 'Pilot an interceptor through alien fleets and dreadnought bosses. Grab spread-shot and hull repair orbs to survive endless waves.',
    scoreLabel: 'Score',
    scorePrefix: '',
    controls: [
      { key: 'WASD / Arrows', label: 'Fly Ship' },
      { key: 'Space', label: 'Fire Plasma' },
    ],
    mount: mountStarfallVanguard,
  },
  {
    id: 'rooftop-runner',
    title: 'Neon Rooftop Runner',
    genre: 'Platformer',
    tags: ['parkour', 'jump', 'runner', 'adventure', 'cyberpunk'],
    cover: 'assets/covers/rooftop-runner.jpg',
    description: 'Sprint and double-jump across rain-slicked skyline rooftops, slide beneath security drones, and collect energy coins at rising speed.',
    scoreLabel: 'Score',
    scorePrefix: '',
    controls: [
      { key: 'Space / W / Click', label: 'Jump & Double Jump' },
      { key: 'S / Down', label: 'Slide' },
    ],
    mount: mountRooftopRunner,
  },
  {
    id: 'blockfall-tactics',
    title: 'Blockfall Tactics',
    genre: 'Puzzle',
    tags: ['tetris', 'blocks', 'brain', 'classic'],
    cover: 'assets/covers/blockfall-tactics.jpg',
    description: 'Precision falling-block strategy with ghost placement preview, instant hard drops, and escalating speed levels.',
    scoreLabel: 'Score',
    scorePrefix: '',
    controls: [
      { key: 'A / D', label: 'Move' },
      { key: 'W / Up', label: 'Rotate' },
      { key: 'S / Down', label: 'Soft Drop' },
      { key: 'Space', label: 'Hard Drop' },
    ],
    mount: mountBlockfallTactics,
  },
  {
    id: 'cyber-snake',
    title: 'Cyber Snake Arena',
    genre: 'Arcade',
    tags: ['classic', 'retro', 'snake', 'speed'],
    cover: 'assets/covers/cyber-snake.jpg',
    description: 'High-speed neon serpent arena with turbo boost scoring and timed golden bonus orbs.',
    scoreLabel: 'Score',
    scorePrefix: '',
    controls: [
      { key: 'WASD / Arrows', label: 'Steer' },
      { key: 'Hold Space', label: 'Turbo (2x Pts)' },
    ],
    mount: mountCyberSnake,
  },
  {
    id: 'hyper-striker',
    title: 'Hyper Striker',
    genre: 'Sports',
    tags: ['hockey', 'soccer', 'versus', 'ai', 'match'],
    cover: 'assets/covers/hyper-striker.jpg',
    description: 'Fast-paced arena air-hockey and soccer clash against an adaptive AI striker. First player to 5 goals takes the match.',
    scoreLabel: 'Points',
    scorePrefix: '',
    controls: [
      { key: 'Mouse / WASD', label: 'Move Striker' },
    ],
    mount: mountHyperStriker,
  },
  {
    id: 'bastion-grid',
    title: 'Bastion Grid',
    genre: 'Strategy',
    tags: ['tower defense', 'tactics', 'turrets', 'waves'],
    cover: 'assets/covers/bastion-grid.jpg',
    description: 'Deploy Pulse Lasers, Heavy Cannons, and Cryo Emitters along tactical canyon pads to halt armored drone waves.',
    scoreLabel: 'Score',
    scorePrefix: '',
    controls: [
      { key: 'Click Pad', label: 'Build Turret' },
      { key: '1 / 2 / 3', label: 'Select Turret' },
    ],
    mount: mountBastionGrid,
  },
];

// Local persistence helpers
const STORAGE_KEY = 'playdeck_state_v1';
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { bestScores: {}, favorites: [], recent: [] };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* ignore */ }
}

const state = loadState();
let activeGenre = 'all';
let searchQuery = '';
let favoritesOnly = false;
let activeGame = null;
let activeInstance = null;

// DOM references
const gridEl = document.getElementById('games-grid');
const emptyEl = document.getElementById('empty-state');
const countLabelEl = document.getElementById('catalog-count-label');
const searchInput = document.getElementById('game-search-input');
const genreTabsEl = document.getElementById('genre-tabs');
const favFilterBtn = document.getElementById('favorites-filter-btn');
const favCountEl = document.getElementById('favorites-count');
const recentSectionEl = document.getElementById('recent-section');
const recentStripEl = document.getElementById('recent-strip');
const globalSoundBtn = document.getElementById('global-sound-btn');
const soundLabelEl = document.getElementById('sound-label');

// Modal references
const modalEl = document.getElementById('game-modal');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalShell = document.getElementById('modal-shell');
const modalGenreEl = document.getElementById('modal-game-genre');
const modalTitleEl = document.getElementById('modal-game-title');
const modalScoreLabelEl = document.getElementById('modal-score-label');
const modalScoreValEl = document.getElementById('modal-score-value');
const modalBestValEl = document.getElementById('modal-best-value');
const modalControlsBar = document.getElementById('modal-controls-bar');
const modalStatusHint = document.getElementById('modal-status-hint');
const modalSoundBtn = document.getElementById('modal-sound-btn');
const modalSoundText = document.getElementById('modal-sound-text');
const modalRestartBtn = document.getElementById('modal-restart-btn');
const modalFullscreenBtn = document.getElementById('modal-fullscreen-btn');
const modalCloseBtn = document.getElementById('modal-close-btn');
const canvas = document.getElementById('game-canvas');
const stageOverlay = document.getElementById('stage-overlay');
const overlayCard = document.getElementById('overlay-card');

function formatScore(game, val) {
  return `${game.scorePrefix || ''}${Number(val || 0).toLocaleString()}`;
}

function updateSoundUI() {
  const muted = sfx.muted;
  globalSoundBtn.setAttribute('aria-pressed', String(muted));
  globalSoundBtn.querySelector('.sound-on-icon').classList.toggle('hidden', muted);
  globalSoundBtn.querySelector('.sound-off-icon').classList.toggle('hidden', !muted);
  soundLabelEl.textContent = muted ? 'Muted' : 'SFX On';
  modalSoundText.textContent = muted ? 'SFX: Off' : 'SFX: On';
}

function renderRecent() {
  if (!state.recent.length) {
    recentSectionEl.classList.add('hidden');
    return;
  }
  recentSectionEl.classList.remove('hidden');
  recentStripEl.innerHTML = '';
  state.recent.slice(0, 5).forEach((id) => {
    const game = GAMES.find((g) => g.id === id);
    if (!game) return;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip';
    const best = state.bestScores[game.id] || 0;
    chip.innerHTML = `
      <img src="${game.cover}" alt="${game.title}" loading="lazy" />
      <div class="recent-chip-info">
        <span class="recent-chip-title">${game.title}</span>
        <span class="recent-chip-meta">${game.genre} · Best ${formatScore(game, best)}</span>
      </div>
    `;
    chip.addEventListener('click', () => launchGame(game.id));
    recentStripEl.appendChild(chip);
  });
}

function renderCatalog() {
  favCountEl.textContent = String(state.favorites.length);

  const q = searchQuery.trim().toLowerCase();
  const filtered = GAMES.filter((g) => {
    if (favoritesOnly && !state.favorites.includes(g.id)) return false;
    if (activeGenre !== 'all' && g.genre !== activeGenre) return false;
    if (q) {
      const hay = `${g.title} ${g.genre} ${g.description} ${g.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  countLabelEl.textContent = `${filtered.length} playable ${filtered.length === 1 ? 'title' : 'titles'} ready in your browser`;

  if (filtered.length === 0) {
    gridEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  gridEl.innerHTML = '';

  filtered.forEach((game) => {
    const isFav = state.favorites.includes(game.id);
    const best = state.bestScores[game.id] || 0;

    const card = document.createElement('article');
    card.className = 'game-card';
    card.dataset.gameId = game.id;
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="card-thumb-wrap">
        <img class="card-thumb" src="${game.cover}" alt="${game.title}" loading="lazy" />
        <div class="card-play-badge" aria-hidden="true">
          <span class="play-circle">
            <svg viewBox="0 0 20 20" width="22" height="22" fill="currentColor">
              <path d="M6.5 4.5L16 10L6.5 15.5V4.5Z" />
            </svg>
          </span>
        </div>
        <button type="button" class="card-fav-btn ${isFav ? 'is-fav' : ''}" aria-label="Favorite ${game.title}" aria-pressed="${isFav}">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="${isFav ? 'currentColor' : 'none'}">
            <path d="M10 17.2L8.7 16C4.2 12 1.5 9.5 1.5 6.4C1.5 3.9 3.5 2 6 2C7.4 2 8.8 2.7 10 3.8C11.2 2.7 12.6 2 14 2C16.5 2 18.5 3.9 18.5 6.4C18.5 9.5 15.8 12 11.3 16L10 17.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
      <div class="card-body">
        <div class="card-top-row">
          <span class="card-genre">${game.genre}</span>
          <span class="card-best">${best > 0 ? `Best ${formatScore(game, best)}` : 'Unplayed'}</span>
        </div>
        <h3 class="card-title">${game.title}</h3>
        <p class="card-desc">${game.description}</p>
        <div class="card-footer">
          <span>HTML5 Instant Play</span>
          <span class="card-cta">Play Now &rarr;</span>
        </div>
      </div>
    `;

    const favBtn = card.querySelector('.card-fav-btn');
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(game.id);
    });

    card.addEventListener('click', () => launchGame(game.id));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        launchGame(game.id);
      }
    });

    gridEl.appendChild(card);
  });
}

function toggleFavorite(gameId) {
  const idx = state.favorites.indexOf(gameId);
  if (idx >= 0) state.favorites.splice(idx, 1);
  else state.favorites.push(gameId);
  sfx.click();
  saveState();
  renderCatalog();
}

function showGameOverOverlay({ title, subtitle, score }) {
  if (!activeGame) return;
  const best = state.bestScores[activeGame.id] || 0;
  overlayCard.innerHTML = `
    <h3>${title}</h3>
    <p>${subtitle}</p>
    <p style="font-family: var(--font-mono); color: var(--gold); font-weight: 700;">
      Best: ${formatScore(activeGame, Math.max(best, score || 0))}
    </p>
    <div style="display:flex; gap:10px; justify-content:center;">
      <button type="button" class="btn btn-primary" id="overlay-retry-btn">Play Again</button>
      <button type="button" class="btn btn-secondary" id="overlay-exit-btn">All Games</button>
    </div>
  `;
  stageOverlay.classList.remove('hidden');
  document.getElementById('overlay-retry-btn').addEventListener('click', restartActiveGame);
  document.getElementById('overlay-exit-btn').addEventListener('click', closeModal);
}

function launchGame(gameId) {
  const game = GAMES.find((g) => g.id === gameId);
  if (!game) return;

  if (activeInstance) {
    activeInstance.destroy();
    activeInstance = null;
  }

  activeGame = game;
  sfx.click();

  // Track recent
  state.recent = [game.id, ...state.recent.filter((id) => id !== game.id)].slice(0, 6);
  saveState();
  renderRecent();

  // Update modal UI
  modalGenreEl.textContent = game.genre;
  modalTitleEl.textContent = game.title;
  modalScoreLabelEl.textContent = game.scoreLabel;
  modalScoreValEl.textContent = formatScore(game, 0);
  modalBestValEl.textContent = formatScore(game, state.bestScores[game.id] || 0);
  stageOverlay.classList.add('hidden');

  modalControlsBar.innerHTML = game.controls
    .map((c) => `<span class="control-chip"><kbd>${c.key}</kbd><span>${c.label}</span></span>`)
    .join('');

  modalEl.classList.remove('hidden');
  document.body.classList.add('modal-open');

  // Clear canvas before mounting
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  activeInstance = game.mount(canvas, {
    onScore(val) {
      modalScoreValEl.textContent = formatScore(game, val);
      const prevBest = state.bestScores[game.id] || 0;
      if (val > prevBest) {
        state.bestScores[game.id] = val;
        modalBestValEl.textContent = formatScore(game, val);
        saveState();
      }
    },
    onGameOver(info) {
      showGameOverOverlay(info);
      renderCatalog();
      renderRecent();
    },
    onStatus(text) {
      modalStatusHint.textContent = text;
    },
  });
}

function restartActiveGame() {
  if (!activeInstance) return;
  stageOverlay.classList.add('hidden');
  sfx.click();
  activeInstance.restart();
}

function closeModal() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  if (activeInstance) {
    activeInstance.destroy();
    activeInstance = null;
  }
  activeGame = null;
  modalEl.classList.add('hidden');
  stageOverlay.classList.add('hidden');
  document.body.classList.remove('modal-open');
  renderCatalog();
  renderRecent();
}

// Event bindings
document.getElementById('hero-play-btn').addEventListener('click', () => launchGame('vice-drift'));

genreTabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.genre-tab');
  if (!btn) return;
  activeGenre = btn.dataset.genre;
  genreTabsEl.querySelectorAll('.genre-tab').forEach((t) => {
    const isActive = t === btn;
    t.classList.toggle('active', isActive);
    t.setAttribute('aria-selected', String(isActive));
  });
  sfx.click();
  renderCatalog();
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderCatalog();
});

favFilterBtn.addEventListener('click', () => {
  favoritesOnly = !favoritesOnly;
  favFilterBtn.setAttribute('aria-pressed', String(favoritesOnly));
  sfx.click();
  renderCatalog();
});

document.getElementById('reset-filters-btn').addEventListener('click', () => {
  activeGenre = 'all';
  searchQuery = '';
  favoritesOnly = false;
  searchInput.value = '';
  favFilterBtn.setAttribute('aria-pressed', 'false');
  genreTabsEl.querySelectorAll('.genre-tab').forEach((t) => {
    const isAll = t.dataset.genre === 'all';
    t.classList.toggle('active', isAll);
    t.setAttribute('aria-selected', String(isAll));
  });
  renderCatalog();
});

const toggleSound = () => {
  sfx.toggleMute();
  updateSoundUI();
};
globalSoundBtn.addEventListener('click', toggleSound);
modalSoundBtn.addEventListener('click', toggleSound);

modalRestartBtn.addEventListener('click', restartActiveGame);
modalCloseBtn.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', closeModal);

modalFullscreenBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    modalShell.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
});

window.addEventListener('keydown', (e) => {
  if (!activeGame) return;
  if (e.code === 'Escape') closeModal();
  if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) restartActiveGame();
});

// Initialize portal
updateSoundUI();
renderRecent();
renderCatalog();
