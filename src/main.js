import { fetchFishPuzzle } from "./api/fishApi.js";
import { emitGameEvent, onGameEvent } from "./events/gameEvents.js";
import {
  getCurrentProfile,
  loginProfile,
  logoutProfile,
  registerProfile,
} from "./auth/profileAuth.js";

const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  identityForm: document.querySelector("#identityForm"),
  identityUsername: document.querySelector("#identityUsername"),
  identityPin: document.querySelector("#identityPin"),
  registerIdentityButton: document.querySelector("#registerIdentityButton"),
  identityStatus: document.querySelector("#identityStatus"),
  logoutIdentityButton: document.querySelector("#logoutIdentityButton"),
  score: document.querySelector("#scoreValue"),
  time: document.querySelector("#timeValue"),
  health: document.querySelector("#healthValue"),
  best: document.querySelector("#bestValue"),
  status: document.querySelector("#statusText"),
  overlay: document.querySelector("#gameOverlay"),
  overlayIcon: document.querySelector("#overlayIcon"),
  overlayKicker: document.querySelector("#overlayKicker"),
  overlayTitle: document.querySelector("#overlayTitle"),
  overlayText: document.querySelector("#overlayText"),
  startButton: document.querySelector("#startButton"),
  pauseButton: document.querySelector("#pauseButton"),
  soundButton: document.querySelector("#soundButton"),
  musicButton: document.querySelector("#musicButton"),
  backgroundMusic: document.querySelector("#backgroundMusic"),
  puzzleDialog: document.querySelector("#puzzleDialog"),
  puzzleModalStatus: document.querySelector("#puzzleModalStatus"),
  closePuzzleButton: document.querySelector("#closePuzzleButton"),
  puzzleRetryButton: document.querySelector("#puzzleRetryButton"),
  activeEffects: document.querySelector("#activeEffects"),
  rounds: document.querySelector("#roundsValue"),
  food: document.querySelector("#foodValue"),
  totalScore: document.querySelector("#totalScoreValue"),
  loadPuzzleButton: document.querySelector("#loadPuzzleButton"),
  apiStatus: document.querySelector("#puzzleModalStatus"),
  puzzleArea: document.querySelector("#puzzleArea"),
  puzzleImage: document.querySelector("#puzzleImage"),
  puzzleForm: document.querySelector("#puzzleForm"),
  fishAnswer: document.querySelector("#fishAnswer"),
  chestAnswer: document.querySelector("#chestAnswer"),
  checkPuzzleButton: document.querySelector("#checkPuzzleButton"),
  puzzleFeedback: document.querySelector("#puzzleFeedback"),
};

const CONFIG = {
  width: 960,
  height: 540,
  roundSeconds: 60,
  startingLives: 3,
  playerSpeed: 265,
  foodPoints: 10,
  hitCooldown: 1.1,
  maxFood: 7,
  startingSharks: 3,
  powerupSpawnSeconds: 8,
  maxPowerups: 2,
  treasureFoodMilestone: 10,
};

const STORAGE_KEYS = {
  best: "fishHuntBestScore",
  stats: "fishHuntStatsV1",
  sound: "fishHuntSoundEnabled",
  music: "fishHuntMusicEnabled",
};

const keys = new Set();
const heldDirections = new Set();

let soundEnabled = readSoundPreference();
let musicEnabled = safeRead(STORAGE_KEYS.music, "false") === "true";
let audioContext = null;
let toastMessage = "";
let toastTimer = 0;

const state = {
  mode: "ready", // ready | playing | paused | gameover
  score: 0,
  timeLeft: CONFIG.roundSeconds,
  lives: CONFIG.startingLives,
  elapsed: 0,
  lastFrame: 0,
  foodSpawnTimer: 0,
  sharkSpawnTimer: 0,
  powerupSpawnTimer: 0,
  foodCollectedThisRound: 0,
  treasureChestDiscovered: false,
  puzzleChallengeActive: false,
  roundSaved: false,
  effects: { shield: 0, slow: 0 },
  player: {
    x: 180,
    y: 270,
    radius: 21,
    invulnerable: 0,
    facing: 1,
  },
  food: [],
  sharks: [],
  powerups: [],
  bubbles: [],
    particles: [],
  seaweed: [],
  corals: [],
  treasureFlash: 0,
  screenShake: 0,
};

let bestScore = readBestScore();
let stats = readStats();
let activePuzzle = null;
let puzzleRequestController = null;
let puzzleRequestSequence = 0;

function safeRead(key, fallback = null) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function readBestScore() {
  const value = Number(safeRead(STORAGE_KEYS.best, "0"));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function readStats() {
  try {
    const parsed = JSON.parse(safeRead(STORAGE_KEYS.stats, "{}"));

    return {
      roundsCompleted: Math.max(
        0,
        Number(parsed.roundsCompleted) || 0
      ),
      totalFood: Math.max(0, Number(parsed.totalFood) || 0),
      totalScore: Math.max(0, Number(parsed.totalScore) || 0),
    };
  } catch {
    return {
      roundsCompleted: 0,
      totalFood: 0,
      totalScore: 0,
    };
  }
}

function saveStats() {
  safeWrite(STORAGE_KEYS.stats, JSON.stringify(stats));
}

function readSoundPreference() {
  return safeRead(STORAGE_KEYS.sound, "false") === "true";
}

function setSoundPreference(value) {
  soundEnabled = value;
  safeWrite(STORAGE_KEYS.sound, String(value));

  ui.soundButton.textContent = value
    ? "♫ Effects on"
    : "♫ Effects off";

  ui.soundButton.setAttribute("aria-pressed", String(value));
}


function startBackgroundMusic() {
  if (!ui.backgroundMusic) return;

  // Enable music automatically when a dive begins or resumes.
  musicEnabled = true;
  safeWrite(STORAGE_KEYS.music, "true");

  ui.backgroundMusic.volume = 0.22;
  ui.musicButton.textContent = "♪ Music on";
  ui.musicButton.setAttribute("aria-pressed", "true");

  const playback = ui.backgroundMusic.play();

  if (playback && typeof playback.catch === "function") {
    playback.catch((error) => {
      console.warn("Background music could not start:", error);
    });
  }
}

function pauseBackgroundMusic() {
  if (ui.backgroundMusic) {
    ui.backgroundMusic.pause();
  }
}

function stopBackgroundMusic() {
  if (ui.backgroundMusic) {
    ui.backgroundMusic.pause();
    ui.backgroundMusic.currentTime = 0;
  }
}

function setMusicPreference(value) {
  musicEnabled = value;
  safeWrite(STORAGE_KEYS.music, String(value));

  ui.musicButton.textContent = value ? "♪ Music on" : "♪ Music off";
  ui.musicButton.setAttribute("aria-pressed", String(value));

  if (value) {
    startBackgroundMusic();
  } else {
    pauseBackgroundMusic();
  }
}


function openPuzzleDialog() {
  if (!ui.puzzleDialog.open) ui.puzzleDialog.showModal();
  ui.closePuzzleButton.hidden = state.puzzleChallengeActive;
  ui.puzzleModalStatus.textContent = "Calling the Fish Game Challenge...";
}

function closePuzzleDialog() {
  if (state.puzzleChallengeActive) return;
  ui.puzzleArea.hidden = true;
  if (ui.puzzleDialog.open) ui.puzzleDialog.close();
}

function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function announce(message) {
  toastMessage = message;
  toastTimer = 2.1;
  ui.activeEffects.textContent = message;
}

function playTone(frequency = 520, duration = 0.08, type = "sine") {
  if (!soundEnabled) return;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    audioContext ||= new AudioContextClass();

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(0.045, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioContext.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch {
    // Audio is optional; restrictions must not interrupt gameplay.
  }
}

function setMode(mode) {
  state.mode = mode;
  document.body.dataset.gameMode = mode;

  ui.status.textContent =
    mode === "playing"
      ? "IN THE CURRENT"
      : mode === "paused"
        ? "DIVE PAUSED"
        : mode === "gameover"
          ? "DIVE COMPLETE"
          : "READY TO DIVE";

  ui.pauseButton.disabled = !["playing", "paused"].includes(mode);

  ui.pauseButton.textContent =
    mode === "paused" ? "▶ Resume" : "Ⅱ Pause";

  ui.pauseButton.setAttribute(
    "aria-label",
    mode === "paused" ? "Resume game" : "Pause game"
  );
}

function createBubble() {
  return {
    x: randomBetween(10, CONFIG.width - 10),
    y: randomBetween(10, CONFIG.height - 10),
    radius: randomBetween(1.5, 4.5),
    speed: randomBetween(8, 24),
    phase: randomBetween(0, Math.PI * 2),
  };
}

function createFood() {
  const side = Math.floor(Math.random() * 4);

  const point =
    side === 0
      ? { x: randomBetween(0, CONFIG.width), y: 0 }
      : side === 1
        ? {
            x: CONFIG.width,
            y: randomBetween(0, CONFIG.height),
          }
        : side === 2
          ? {
              x: randomBetween(0, CONFIG.width),
              y: CONFIG.height,
            }
          : {
              x: 0,
              y: randomBetween(0, CONFIG.height),
            };

  return {
    ...point,
    radius: 12,
    phase: randomBetween(0, Math.PI * 2),
  };
}

function createShark() {
  const fromLeft = Math.random() > 0.5;

  return {
    x: fromLeft ? -45 : CONFIG.width + 45,
    y: randomBetween(55, CONFIG.height - 55),
    radius: 24,
    speed:
      randomBetween(72, 104) +
      Math.min(75, state.elapsed * 1.15),
    direction: fromLeft ? 1 : -1,
    wobble: randomBetween(0, Math.PI * 2),
    hitFlash: 0,
  };
}

function createPowerup() {
  const kinds = ["shield", "bonus", "slow"];

  return {
    x: randomBetween(70, CONFIG.width - 70),
    y: randomBetween(65, CONFIG.height - 65),
    radius: 15,
    kind: kinds[Math.floor(Math.random() * kinds.length)],
    phase: randomBetween(0, Math.PI * 2),
    life: 12,
  };
}

function createSeaweed() {
  return Array.from({ length: 18 }, (_, i) => ({
    x: 12 + i * (CONFIG.width - 24) / 17,
    height: randomBetween(30, 95),
    width: randomBetween(5, 10),
    phase: randomBetween(0, Math.PI * 2),
    color: i % 2 ? "#168d83" : "#25a58b",
  }));
}

function createCorals() {
  const corals = [];

  for (const side of ["left", "right"]) {
    const baseX = side === "left" ? 18 : CONFIG.width - 18;

    for (let i = 0; i < 5; i++) {
      corals.push({
        x: baseX + randomBetween(-8, 8),
        y: CONFIG.height - randomBetween(20, 65),
        height: randomBetween(35, 85),
        width: randomBetween(15, 28),
        phase: randomBetween(0, Math.PI * 2),
        color: ["#ec668f", "#e98b68", "#a47eea", "#efb85d"][
          Math.floor(Math.random() * 4)
        ],
      });
    }
  }

  return corals;
}

function createParticle(x, y, color = "#b9faff") {
  return {
    x,
    y,
    vx: randomBetween(-65, 65),
    vy: randomBetween(-90, -20),
    life: randomBetween(0.3, 0.8),
    maxLife: 0.8,
    radius: randomBetween(2, 5),
    color,
  };
}

function burstParticles(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const particle = createParticle(x, y, color);
    const angle = (Math.PI * 2 * i) / count;
    const speed = randomBetween(45, 150);

    particle.vx = Math.cos(angle) * speed;
    particle.vy = Math.sin(angle) * speed;
    particle.life = randomBetween(0.35, 0.85);
    particle.maxLife = particle.life;

    state.particles.push(particle);
  }

  // Keep particle counts under control.
  state.particles = state.particles.slice(-180);
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 35 * dt;
    particle.life -= dt;
  }

  state.particles = state.particles.filter(
    (particle) => particle.life > 0
  );

  state.treasureFlash = Math.max(0, state.treasureFlash - dt);
  state.screenShake = Math.max(0, state.screenShake - dt);
}

function resetRound() {
  state.score = 0;
  state.timeLeft = CONFIG.roundSeconds;
  state.lives = CONFIG.startingLives;
  state.elapsed = 0;
  state.foodSpawnTimer = 0;
  state.sharkSpawnTimer = 0;
  state.powerupSpawnTimer = 0;
  state.foodCollectedThisRound = 0;
  state.treasureChestDiscovered = false;
  state.puzzleChallengeActive = false;
  state.roundSaved = false;
  state.effects = { shield: 0, slow: 0 };

  state.player = {
    x: 180,
    y: CONFIG.height / 2,
    radius: 21,
    invulnerable: 0,
    facing: 1,
  };

  state.food = Array.from({ length: 5 }, createFood);

  state.sharks = Array.from(
    { length: CONFIG.startingSharks },
    (_, index) => ({
      ...createShark(),
      x: 390 + index * 210,
      y: randomBetween(75, CONFIG.height - 75),
    })
  );

  state.powerups = [];
  state.bubbles = Array.from({ length: 48 }, createBubble);
  state.seaweed = createSeaweed();
  state.corals = createCorals();
  state.particles = [];
  state.treasureFlash = 0;
  state.screenShake = 0;

  updateHud();
  drawScene(0);
}

function updateHud() {
  ui.score.textContent = String(state.score).padStart(4, "0");
  ui.time.textContent = `${Math.ceil(state.timeLeft)}s`;

  ui.health.textContent =
    state.lives > 0
      ? Array(state.lives).fill("♥").join(" ")
      : "—";

  ui.health.setAttribute(
    "aria-label",
    `${state.lives} ${state.lives === 1 ? "life" : "lives"} remaining`
  );

  ui.best.textContent = String(bestScore).padStart(4, "0");
  ui.rounds.textContent = String(stats.roundsCompleted);
  ui.food.textContent = String(stats.totalFood);
  ui.totalScore.textContent = String(stats.totalScore);

  const active = [];

  if (state.effects.shield > 0) {
    active.push(`Shield ${Math.ceil(state.effects.shield)}s`);
  }

  if (state.effects.slow > 0) {
    active.push(`Slow current ${Math.ceil(state.effects.slow)}s`);
  }

  ui.activeEffects.textContent = active.length
    ? active.join(" · ")
    : toastTimer > 0
      ? toastMessage
      : "No active power-ups";
}

function showOverlay({ icon, kicker, title, text, button }) {
  ui.overlayIcon.textContent = icon;
  ui.overlayKicker.textContent = kicker;
  ui.overlayTitle.textContent = title;
  ui.overlayText.textContent = text;
  ui.startButton.textContent = button;
  ui.overlay.classList.remove("hidden");
}

function hideOverlay() {
  ui.overlay.classList.add("hidden");
}

function startGame() {
  // A player must be signed in before starting or restarting.
  const profile = getCurrentProfile();

  if (!profile) {
    renderIdentity(null);
    setIdentityStatus(
      "Sign in or create a profile before playing.",
      "error"
    );
    ui.identityUsername.focus();
    return;
  }

  resetRound();
  keys.clear();
  heldDirections.clear();

  setMode("playing");
  hideOverlay();

  startBackgroundMusic();

  state.lastFrame = performance.now();
  requestAnimationFrame(gameLoop);

  emitGameEvent("round-started", {
    roundSeconds: CONFIG.roundSeconds,
  });

  playTone(600, 0.11);
}

function pauseGame() {
  // Do not allow signed-out players to resume.
  if (!getCurrentProfile()) {
    setMode("ready");
    renderIdentity(null);
    return;
  }

  // The treasure challenge must be solved before gameplay resumes.
  if (state.puzzleChallengeActive && state.mode === "paused") {
    return;
  }

  if (state.mode === "playing") {
  pauseBackgroundMusic();
  setMode("paused");
    keys.clear();
    heldDirections.clear();

    showOverlay({
      icon: "Ⅱ",
      kicker: "TAKE A BREATHER",
      title: "Dive paused",
      text: "Your timer and ocean hazards are frozen. Resume when you're ready.",
      button: "Resume dive →",
    });

    emitGameEvent("round-paused", {
      score: state.score,
      timeLeft: state.timeLeft,
    });
  } else if (state.mode === "paused") {
    setMode("playing");
    hideOverlay();

    startBackgroundMusic();

    state.lastFrame = performance.now();
    requestAnimationFrame(gameLoop);

    emitGameEvent("round-resumed", {
      score: state.score,
      timeLeft: state.timeLeft,
    });
  }
}

function finishRound(reason) {
  if (state.mode !== "playing") return;

  // Stop the background music when the round ends.
  stopBackgroundMusic();

  setMode("gameover");

  if (state.score > bestScore) {
    bestScore = state.score;
    safeWrite(STORAGE_KEYS.best, String(bestScore));
  }

  if (!state.roundSaved) {
    stats.roundsCompleted += 1;
    stats.totalFood += state.foodCollectedThisRound;
    stats.totalScore += state.score;

    saveStats();
    state.roundSaved = true;
  }

  updateHud();

  const survived = Math.max(
    0,
    CONFIG.roundSeconds - Math.ceil(state.timeLeft)
  );

  const completed = reason === "time";

  showOverlay({
    icon: completed ? "🏆" : "🐚",
    kicker: completed
      ? "TIME SURVIVED"
      : "THE OCEAN WINS THIS ROUND",
    title: completed ? "You made it!" : "Dive complete",
    text: `Final score: ${state.score}. You survived ${survived} seconds and collected ${state.foodCollectedThisRound} food items.`,
    button: "Dive again →",
  });

  playTone(
    completed ? 760 : 220,
    0.22,
    completed ? "sine" : "triangle"
  );

  emitGameEvent("round-finished", {
    reason,
    score: state.score,
    survived,
    foodCollected: state.foodCollectedThisRound,
  });

  drawScene(0);
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();

  const supported = [
    "arrowup",
    "arrowdown",
    "arrowleft",
    "arrowright",
    "w",
    "a",
    "s",
    "d",
    " ",
    "p",
    "escape",
  ];

  if (supported.includes(key)) {
    event.preventDefault();
  }

  if (
    (key === "p" || key === "escape") &&
    ["playing", "paused"].includes(state.mode)
  ) {
    if (state.puzzleChallengeActive) return;

    pauseGame();
    return;
  }

  if (
    key === " " &&
    state.mode !== "playing" &&
    state.mode !== "paused"
  ) {
    startGame();
    return;
  }

  if (state.mode === "playing") {
    keys.add(key);
  }
}

function handleKeyUp(event) {
  keys.delete(event.key.toLowerCase());
}

function directionIsDown(direction) {
  const mapping = {
    up: ["arrowup", "w"],
    down: ["arrowdown", "s"],
    left: ["arrowleft", "a"],
    right: ["arrowright", "d"],
  };

  return (
    mapping[direction].some((key) => keys.has(key)) ||
    heldDirections.has(direction)
  );
}

function movePlayer(dt) {
  const player = state.player;

  let dx =
    Number(directionIsDown("right")) -
    Number(directionIsDown("left"));

  let dy =
    Number(directionIsDown("down")) -
    Number(directionIsDown("up"));

  if (dx !== 0 && dy !== 0) {
    dx *= Math.SQRT1_2;
    dy *= Math.SQRT1_2;
  }

  player.x = clamp(
    player.x + dx * CONFIG.playerSpeed * dt,
    player.radius,
    CONFIG.width - player.radius
  );

  player.y = clamp(
    player.y + dy * CONFIG.playerSpeed * dt,
    player.radius,
    CONFIG.height - player.radius
  );

  if (dx !== 0) {
    player.facing = dx > 0 ? 1 : -1;
  }

  player.invulnerable = Math.max(0, player.invulnerable - dt);
}

function updateFood(dt) {
  state.foodSpawnTimer += dt;

  if (
    state.food.length < CONFIG.maxFood &&
    state.foodSpawnTimer >= 0.8
  ) {
    state.food.push(createFood());
    state.foodSpawnTimer = 0;
  }

  state.food.forEach((food) => {
    food.phase += dt * 2.2;
  });

  for (let index = state.food.length - 1; index >= 0; index--) {
    if (
      distanceBetween(state.player, state.food[index]) <
      state.player.radius + state.food[index].radius
    ) {
      state.food.splice(index, 1);

      state.score += CONFIG.foodPoints;
      burstParticles(
        state.player.x,
        state.player.y,
        "#ffda86",
        14
      );
      state.foodCollectedThisRound += 1;

      updateHud();
      playTone(680, 0.055);

      emitGameEvent("food-collected", {
        score: state.score,
        roundFood: state.foodCollectedThisRound,
      });

      // Trigger the treasure challenge once per round.
      if (
        state.mode === "playing" &&
        !state.treasureChestDiscovered &&
        state.foodCollectedThisRound >= CONFIG.treasureFoodMilestone
      ) {
        state.treasureChestDiscovered = true;
        beginApiPuzzleChallenge();
        break;
      }
    }
  }
}

function applyPowerup(powerup) {
  burstParticles(
  powerup.x,
  powerup.y,
  powerup.kind === "shield"
    ? "#8ce8ff"
    : powerup.kind === "bonus"
      ? "#ffd27a"
      : "#c7a6ff",
  22  
  );
  if (powerup.kind === "shield") {
    state.effects.shield = 6;
    announce("Shield active · 6 seconds");
    playTone(820, 0.16);
  } else if (powerup.kind === "bonus") {
    state.score += 50;
    announce("Bonus collected · +50 points");
    playTone(980, 0.13);
  } else if (powerup.kind === "slow") {
    state.effects.slow = 6;
    announce("Slow current active · 6 seconds");
    playTone(430, 0.18, "triangle");
  }

  emitGameEvent("powerup-collected", {
    kind: powerup.kind,
    score: state.score,
  });

  updateHud();
}

function updatePowerups(dt) {
  state.powerupSpawnTimer += dt;

  if (
    state.powerups.length < CONFIG.maxPowerups &&
    state.powerupSpawnTimer >= CONFIG.powerupSpawnSeconds
  ) {
    state.powerups.push(createPowerup());
    state.powerupSpawnTimer = 0;
  }

  for (const powerup of state.powerups) {
    powerup.phase += dt * 2;
    powerup.life -= dt;
  }

  state.powerups = state.powerups.filter(
    (powerup) => powerup.life > 0
  );

  for (
    let index = state.powerups.length - 1;
    index >= 0;
    index--
  ) {
    if (
      distanceBetween(state.player, state.powerups[index]) <
      state.player.radius + state.powerups[index].radius
    ) {
      const [powerup] = state.powerups.splice(index, 1);
      applyPowerup(powerup);
    }
  }

  state.effects.shield = Math.max(0, state.effects.shield - dt);
  state.effects.slow = Math.max(0, state.effects.slow - dt);
  toastTimer = Math.max(0, toastTimer - dt);
}

function updateSharks(dt) {
  const difficulty = 1 + Math.floor(state.elapsed / 15) * 0.12;
  const slowMultiplier = state.effects.slow > 0 ? 0.48 : 1;

  for (const shark of state.sharks) {
    shark.x +=
      shark.speed *
      shark.direction *
      difficulty *
      slowMultiplier *
      dt;

    shark.y +=
      Math.sin(state.elapsed * 2.1 + shark.wobble) * 16 * dt;

    shark.y = clamp(shark.y, 35, CONFIG.height - 35);
    shark.hitFlash = Math.max(0, shark.hitFlash - dt);
  }

  state.sharks = state.sharks.filter(
    (shark) => shark.x > -100 && shark.x < CONFIG.width + 100
  );

  state.sharkSpawnTimer += dt;

  const spawnEvery = Math.max(
    2.8,
    5.5 - state.elapsed * 0.025
  );

  if (state.sharkSpawnTimer >= spawnEvery) {
    state.sharks.push(createShark());
    state.sharkSpawnTimer = 0;
  }

  if (
    state.player.invulnerable <= 0 &&
    state.effects.shield <= 0
  ) {
    for (const shark of state.sharks) {
      if (
        distanceBetween(state.player, shark) <
        state.player.radius + shark.radius - 8
      ) {
        state.lives -= 1;
        state.player.invulnerable = CONFIG.hitCooldown;
        shark.hitFlash = 0.25;

        updateHud();
        playTone(160, 0.16, "triangle");

        emitGameEvent("player-hit", {
          lives: state.lives,
        });

        if (state.lives <= 0) {
          finishRound("health");
        }

        break;
      }
    }
  }
}

function updateBubbles(dt) {
  for (const bubble of state.bubbles) {
    bubble.y -= bubble.speed * dt;
    bubble.phase += dt;

    if (bubble.y < -8) {
      bubble.y = CONFIG.height + 8;
      bubble.x = randomBetween(0, CONFIG.width);
    }
  }
}

function updateGame(dt) {
  state.elapsed += dt;
  state.timeLeft = Math.max(
    0,
    CONFIG.roundSeconds - state.elapsed
  );

  movePlayer(dt);
  updateFood(dt);
  updatePowerups(dt);
  updateSharks(dt);
  updateBubbles(dt);
  updateParticles(dt);
  updateHud();

  if (state.mode === "playing" && state.timeLeft <= 0) {
    finishRound("time");
  }
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, CONFIG.height);

  gradient.addColorStop(0, "#06345a");
  gradient.addColorStop(0.42, "#075477");
  gradient.addColorStop(0.75, "#073d64");
  gradient.addColorStop(1, "#031d3a");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

  // Soft moving sunlight from the surface.
  ctx.save();
  ctx.globalAlpha = 0.075;

  for (let i = 0; i < 8; i++) {
    const drift = Math.sin(state.elapsed * 0.25 + i) * 35;
    const x = i * 150 - 80 + drift;

    ctx.fillStyle = i % 2 ? "#9bf4ff" : "#53d8df";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 45, 0);
    ctx.lineTo(x + 155, CONFIG.height);
    ctx.lineTo(x + 65, CONFIG.height);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();

  // Gentle distant light patches.
  for (let i = 0; i < 5; i++) {
    const x = (i * 230 + state.elapsed * 9) % (CONFIG.width + 180) - 90;
    const y = 80 + i * 75;

    const glow = ctx.createRadialGradient(x, y, 5, x, y, 105);
    glow.addColorStop(0, "rgba(77, 220, 226, 0.08)");
    glow.addColorStop(1, "rgba(77, 220, 226, 0)");

    ctx.fillStyle = glow;
    ctx.fillRect(x - 105, y - 105, 210, 210);
  }

  // Drifting bubbles.
  for (const bubble of state.bubbles) {
    const wobble = Math.sin(bubble.phase * 1.4) * 2;

    ctx.beginPath();
    ctx.arc(
      bubble.x + wobble,
      bubble.y,
      bubble.radius,
      0,
      Math.PI * 2
    );

    ctx.strokeStyle = "rgba(190, 245, 255, 0.42)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      bubble.x - bubble.radius * 0.3 + wobble,
      bubble.y - bubble.radius * 0.3,
      Math.max(0.6, bubble.radius * 0.2),
      0,
      Math.PI * 2
    );

    ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
    ctx.fill();
  }

  // Distant seabed.
  const seabed = ctx.createLinearGradient(
    0,
    CONFIG.height - 75,
    0,
    CONFIG.height
  );

  seabed.addColorStop(0, "rgba(5, 38, 55, 0)");
  seabed.addColorStop(1, "rgba(2, 17, 34, 0.9)");

  ctx.fillStyle = seabed;
  ctx.fillRect(0, CONFIG.height - 75, CONFIG.width, 75);

  // Subtle sand ripples.
  ctx.strokeStyle = "rgba(98, 195, 183, 0.12)";
  ctx.lineWidth = 1;

  for (let i = 0; i < 9; i++) {
    const y = CONFIG.height - 8 - i * 7;

    ctx.beginPath();
    ctx.ellipse(
      110 + i * 92,
      y,
      45 + (i % 3) * 12,
      3,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }

  // Decorative seaweed.
  for (const plant of state.seaweed) {
    ctx.save();
    ctx.translate(plant.x, CONFIG.height);
    ctx.strokeStyle = plant.color;
    ctx.lineWidth = plant.width;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(0, 0);

    for (let step = 1; step <= 7; step++) {
      const progress = step / 7;
      const sway =
        Math.sin(state.elapsed * 1.5 + plant.phase + progress * 2) *
        12 *
        progress;

      ctx.lineTo(
        sway,
        -plant.height * progress
      );
    }

    ctx.stroke();
    ctx.restore();
  }

  // Colourful coral silhouettes at the bottom corners.
  for (const coral of state.corals) {
    ctx.save();
    ctx.translate(coral.x, coral.y);

    const sway = Math.sin(state.elapsed * 1.2 + coral.phase) * 2;

    ctx.fillStyle = coral.color;
    ctx.globalAlpha = 0.72;

    for (let branch = -1; branch <= 1; branch++) {
      const branchX = branch * coral.width * 0.65;

      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.quadraticCurveTo(
        branchX + sway,
        -coral.height * 0.45,
        branchX * 1.2 + sway,
        -coral.height
      );

      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.strokeStyle = coral.color;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        branchX * 1.2 + sway,
        -coral.height,
        5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.restore();
  }

  // Soft vignette keeps attention near the centre.
  const vignette = ctx.createRadialGradient(
    CONFIG.width / 2,
    CONFIG.height / 2,
    130,
    CONFIG.width / 2,
    CONFIG.height / 2,
    590
  );

  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 10, 28, 0.3)");

  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
}

function drawFood(food) {
  const pulse = Math.sin(food.phase) * 2;
  const radius = food.radius + pulse * 0.25;

  ctx.save();

  // Outer glow.
  ctx.shadowColor = "#ffd27a";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#ffcf69";

  ctx.beginPath();
  ctx.arc(food.x, food.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;

  // Inner highlight.
  const shine = ctx.createRadialGradient(
    food.x - 4,
    food.y - 5,
    1,
    food.x,
    food.y,
    radius + 2
  );

  shine.addColorStop(0, "#fff9dc");
  shine.addColorStop(0.4, "#ffe9a0");
  shine.addColorStop(1, "#f7a934");

  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(food.x, food.y, radius - 1, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting sparkle.
  const angle = food.phase * 1.4;
  const sparkleX = food.x + Math.cos(angle) * (radius + 5);
  const sparkleY = food.y + Math.sin(angle) * (radius + 5);

  ctx.fillStyle = "#fff8d6";
  ctx.beginPath();
  ctx.arc(sparkleX, sparkleY, 2, 0, Math.PI * 2);
  ctx.fill();

  // Faint collection ring.
  ctx.strokeStyle = "rgba(255, 220, 142, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(
    food.x,
    food.y,
    radius + 7 + pulse,
    0,
    Math.PI * 2
  );
  ctx.stroke();

  ctx.restore();
}

function drawPowerup(powerup) {
  const colors = {
    shield: "#8ce8ff",
    bonus: "#ffd27a",
    slow: "#c7a6ff",
  };

  const symbols = {
    shield: "S",
    bonus: "+",
    slow: "⌁",
  };

  const pulse = Math.sin(powerup.phase) * 2;

  ctx.save();
  ctx.translate(powerup.x, powerup.y);
  ctx.rotate(Math.sin(powerup.phase * 0.4) * 0.12);

  ctx.shadowColor = colors[powerup.kind];
  ctx.shadowBlur = 17;
  ctx.fillStyle = colors[powerup.kind];

  ctx.beginPath();
  ctx.arc(0, 0, powerup.radius + pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#09213a";
  ctx.font = "bold 17px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(symbols[powerup.kind], 0, 1);

  ctx.restore();
}

function drawShark(shark) {
  ctx.save();
  ctx.translate(shark.x, shark.y);
  ctx.scale(shark.direction, 1);

  ctx.globalAlpha = shark.hitFlash > 0 ? 0.58 : 1;
  ctx.fillStyle = "#8ba8bf";

  ctx.beginPath();
  ctx.ellipse(0, 0, 29, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-2, -10);
  ctx.lineTo(10, -27);
  ctx.lineTo(17, -8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-17, 9);
  ctx.lineTo(-8, 23);
  ctx.lineTo(1, 8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-27, 0);
  ctx.lineTo(-43, -11);
  ctx.lineTo(-39, 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#d9e7f1";
  ctx.beginPath();
  ctx.ellipse(9, 7, 12, 5, 0, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = "#10263d";
  ctx.beginPath();
  ctx.arc(16, -4, 2.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPlayer() {
  const player = state.player;

  if (
    player.invulnerable > 0 &&
    Math.floor(player.invulnerable * 12) % 2 === 0
  ) {
    return;
  }

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.scale(player.facing, 1);

  if (state.effects.shield > 0) {
    ctx.strokeStyle = "rgba(140,232,255,.9)";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#8ce8ff";
    ctx.shadowBlur = 18;

    ctx.beginPath();
    ctx.arc(
      0,
      0,
      33 + Math.sin(state.elapsed * 8) * 2,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  ctx.shadowColor = "#68e0e7";
  ctx.shadowBlur = 15;
  ctx.fillStyle = "#68e0e7";

  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-17, 0);
  ctx.lineTo(-33, -12);
  ctx.lineTo(-32, 12);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;

  ctx.fillStyle = "#b6faff";
  ctx.beginPath();
  ctx.ellipse(4, 5, 10, 5, 0, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = "#06233c";
  ctx.beginPath();
  ctx.arc(11, -4, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(12, -5, 1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawScene() {
  ctx.save();

  if (state.screenShake > 0) {
    const strength = state.screenShake * 7;

    ctx.translate(
      randomBetween(-strength, strength),
      randomBetween(-strength, strength)
    );
  }

  drawBackground();

  for (const food of state.food) {
    drawFood(food);
  }

  for (const powerup of state.powerups) {
    drawPowerup(powerup);
  }

  for (const shark of state.sharks) {
    drawShark(shark);
  }

  drawPlayer();

  // Collection and reward particles.
  for (const particle of state.particles) {
    ctx.save();

    ctx.globalAlpha = clamp(
      particle.life / particle.maxLife,
      0,
      1
    );

    ctx.fillStyle = particle.color;
    ctx.shadowColor = particle.color;
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.arc(
      particle.x,
      particle.y,
      particle.radius,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.restore();
  }

  // Brief golden glow when treasure is discovered.
  if (state.treasureFlash > 0) {
    ctx.fillStyle = `rgba(255, 206, 100, ${
      state.treasureFlash * 0.12
    })`;

    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  }

  // Fine luminous border.
  ctx.strokeStyle = "rgba(132, 234, 255, 0.32)";
  ctx.lineWidth = 2;

  ctx.strokeRect(
    1,
    1,
    CONFIG.width - 2,
    CONFIG.height - 2
  );

  ctx.restore();
}

function gameLoop(timestamp) {
  if (state.mode !== "playing") return;

  if (!getCurrentProfile()) {
    setMode("ready");
    renderIdentity(null);
    return;
  }

  const dt = Math.min(
    (timestamp - state.lastFrame) / 1000,
    0.04
  );

  state.lastFrame = timestamp;

  updateGame(dt);
  drawScene();

  if (state.mode === "playing") {
    requestAnimationFrame(gameLoop);
  }
}

/** Pause the game for the treasure-chest API challenge. */
function beginApiPuzzleChallenge() {
  if (
    state.puzzleChallengeActive ||
    state.treasureChestDiscovered !== true ||
    state.mode !== "playing"
  ) {
    return;
  }

  state.puzzleChallengeActive = true;
  state.treasureFlash = 1.5;
  burstParticles(
  CONFIG.width / 2,
  CONFIG.height / 2,
  "#ffd27a",
  45
  );
  pauseBackgroundMusic();

  setMode("paused");
  keys.clear();
  heldDirections.clear();

  openPuzzleDialog();
  ui.puzzleArea.hidden = true;
  ui.puzzleFeedback.dataset.state = "info";

  ui.puzzleFeedback.textContent =
    "Treasure discovered! Face the challenege to unlock it and earn +50 points and an 8-second shield. This treasure can only be claimed once per dive.";

  showOverlay({
    icon: "🧰",
    kicker: "TREASURE DISCOVERED",
    title: "Unlock the ocean chest",
    text: "You collected 10 food items and discovered a hidden chest. Your dive is paused while you solve one Fish Game  puzzle. Claim the reward and continue your dive.",
    button: "Unlock treasure below ↓",
  });

  emitGameEvent("treasure-chest-discovered", {
    foodCollected: state.foodCollectedThisRound,
    score: state.score,
  });

  emitGameEvent("api-puzzle-challenge-started", {
    foodCollected: state.foodCollectedThisRound,
    score: state.score,
  });

  loadApiPuzzle();
}

/** Load a puzzle using the Fish Game API adapter. */
async function loadApiPuzzle() {
  const requestId = ++puzzleRequestSequence;

  puzzleRequestController?.abort();
  puzzleRequestController = new AbortController();

  if (ui.loadPuzzleButton) {
    ui.loadPuzzleButton.disabled = true;
    ui.loadPuzzleButton.textContent = "Loading puzzle…";
  }

  ui.apiStatus.dataset.state = "loading";
  ui.apiStatus.textContent = "Loading the challenge...";

  ui.puzzleFeedback.textContent = "";
  ui.puzzleFeedback.removeAttribute("data-state");

  ui.puzzleArea.hidden = true;
  ui.puzzleModalStatus.textContent = "Loading the challenge...";
  if (!ui.puzzleDialog.open) openPuzzleDialog();
  activePuzzle = null;

  emitGameEvent("api-puzzle-loading", {
    source: "fish-game-api",
  });

  const controller = puzzleRequestController;

  const timeout = window.setTimeout(
    () => controller.abort(),
    12000
  );

  try {
    const puzzle = await fetchFishPuzzle({
      signal: controller.signal,
    });

    if (requestId !== puzzleRequestSequence) return;

    activePuzzle = puzzle;

    ui.puzzleImage.onload = () => {
      if (requestId === puzzleRequestSequence) {
        ui.apiStatus.dataset.state = "success";
        ui.apiStatus.textContent =
          "Puzzle loaded. Enter both values, then check your answers.";
      }
    };

    ui.puzzleImage.onerror = () => {
      if (requestId === puzzleRequestSequence) {
        ui.apiStatus.dataset.state = "error";
        ui.apiStatus.textContent =
          "Puzzle data arrived, but the image could not be displayed. Try loading another puzzle.";
        ui.puzzleModalStatus.textContent = ui.apiStatus.textContent;

        emitGameEvent("api-puzzle-error", {
          code: "IMAGE_LOAD_ERROR",
        });
      }
    };

    ui.puzzleImage.src = puzzle.question;
    ui.puzzleArea.hidden = false;
    ui.puzzleForm.reset();
    ui.puzzleModalStatus.textContent = "Puzzle ready. Enter both values to continue.";

    ui.apiStatus.dataset.state = "loading";
    ui.apiStatus.textContent =
      "Puzzle data received; loading image…";

    emitGameEvent("api-puzzle-loaded", {
      source: "fish-game-api",
    });
  } catch (error) {
    if (requestId !== puzzleRequestSequence) return;

    const message =
      error?.name === "AbortError"
        ? "The request timed out or was cancelled. Try again. If this repeats, check network access."
        : error?.message ||
          "Could not load a puzzle. Please try again.";

    ui.apiStatus.dataset.state = "error";
    ui.apiStatus.textContent = message;
    ui.puzzleModalStatus.textContent = message;
    ui.puzzleArea.hidden = true;

    emitGameEvent("api-puzzle-error", {
      code: error?.code || error?.name || "UNKNOWN_ERROR",
    });
  } finally {
    window.clearTimeout(timeout);

    if (requestId === puzzleRequestSequence) {
      if (ui.loadPuzzleButton) {
        ui.loadPuzzleButton.disabled = false;
        ui.loadPuzzleButton.textContent = "Load another puzzle";
      }
    }
  }
}

function checkApiPuzzle(event) {
  event.preventDefault();

  if (!activePuzzle) {
    ui.puzzleFeedback.dataset.state = "error";
    ui.puzzleFeedback.textContent = "Load a puzzle first.";
    return;
  }

  const fish = Number(ui.fishAnswer.value);
  const chest = Number(ui.chestAnswer.value);

  const fishCorrect =
    Number.isFinite(fish) && fish === activePuzzle.fish;

  const chestCorrect =
    Number.isFinite(chest) && chest === activePuzzle.chest;

  if (fishCorrect && chestCorrect) {
    ui.puzzleFeedback.dataset.state = "success";

    ui.puzzleFeedback.textContent =
      state.puzzleChallengeActive
        ? "Treasure unlocked! +50 points and an 8-second shield awarded. Resuming your dive…"
        : "Both values are correct! Practice puzzle completed. It does not change your current dive rewards.";

    ui.apiStatus.dataset.state = "success";

    emitGameEvent("api-puzzle-solved", {
      correct: true,
      score: state.score,
    });

    if (soundEnabled) {
      playTone(740, 0.12, "sine");
    }

    if (state.puzzleChallengeActive) {
      state.puzzleChallengeActive = false;

      state.score += 50;
      state.effects.shield = Math.max(
        state.effects.shield,
        8
      );

      updateHud();

      announce("Challenge reward · +50 points · Shield 8s");

      emitGameEvent("api-puzzle-reward-granted", {
        score: state.score,
        shieldSeconds: 8,
      });

      hideOverlay();
      setMode("playing");

      startBackgroundMusic();

      state.lastFrame = performance.now();
      requestAnimationFrame(gameLoop);
    } else {
      ui.apiStatus.textContent = "Practice puzzle solved.";
    }

    ui.puzzleArea.hidden = true;
    if (ui.puzzleDialog.open) ui.puzzleDialog.close();
  } else {
    ui.puzzleFeedback.dataset.state = "error";

    const hints = [];

    if (!fishCorrect) hints.push("fish value");
    if (!chestCorrect) hints.push("chest value");

    ui.puzzleFeedback.textContent =
      `Not quite. Check the ${hints.join(" and ")} and try again.`;

    emitGameEvent("api-puzzle-attempt", {
      correct: false,
    });

    if (soundEnabled) {
      playTone(220, 0.1, "triangle");
    }
  }
}

function setIdentityStatus(message, stateName = "") {
  ui.identityStatus.textContent = message;

  if (stateName) {
    ui.identityStatus.dataset.state = stateName;
  } else {
    delete ui.identityStatus.dataset.state;
  }
}

function renderIdentity(profile = getCurrentProfile()) {
  const authenticated = Boolean(profile);

  ui.startButton.disabled = !authenticated;

  if (profile) {
    setIdentityStatus(
      `Signed in as ${profile.username}. You can now play.`,
      "success"
    );

    ui.identityUsername.value = profile.username;
    ui.logoutIdentityButton.hidden = false;

    if (state.mode === "ready") {
      showOverlay({
        icon: "🌊",
        kicker: "IDENTITY VERIFIED",
        title: "Ready to dive?",
        text: `Welcome, ${profile.username}. Your profile is signed in. Start your 60-second survival round when you're ready.`,
        button: "Start swimming →",
      });
    }
  } else {
    setIdentityStatus(
      "Not signed in. Create a profile or sign in to unlock the game.",
      "error"
    );

    ui.logoutIdentityButton.hidden = true;
    ui.startButton.textContent = "Sign in to play";

    showOverlay({
      icon: "🔒",
      kicker: "SIGN-IN REQUIRED",
      title: "Your dive is locked",
      text: "Create a player profile or sign in with an existing account in the Virtual Identity panel. Gameplay stays locked until authentication succeeds.",
      button: "Sign in to play",
    });
  }
}

function clearIdentityPin() {
  ui.identityPin.value = "";
}

async function handleRegisterIdentity() {
  ui.registerIdentityButton.disabled = true;

  try {
    const profile = await registerProfile(
      ui.identityUsername.value,
      ui.identityPin.value
    );

    setIdentityStatus(
      `Profile created and signed in as ${profile.username}.`,
      "success"
    );

    renderIdentity(profile);
  } catch (error) {
    setIdentityStatus(
      error instanceof Error
        ? error.message
        : "Could not create the profile.",
      "error"
    );
  } finally {
    clearIdentityPin();
    ui.registerIdentityButton.disabled = false;
  }
}

async function handleLoginIdentity(event) {
  event.preventDefault();

  ui.identityForm
    .querySelectorAll("button")
    .forEach((button) => {
      button.disabled = true;
    });

  try {
    const profile = await loginProfile(
      ui.identityUsername.value,
      ui.identityPin.value
    );

    renderIdentity(profile);
  } catch (error) {
    setIdentityStatus(
      error instanceof Error
        ? error.message
        : "Sign in failed.",
      "error"
    );
  } finally {
    clearIdentityPin();

    ui.identityForm
      .querySelectorAll("button")
      .forEach((button) => {
        button.disabled = false;
      });
  }
}

function handleLogoutIdentity() {
  stopBackgroundMusic();
  logoutProfile();

  // Stop the current round and lock gameplay after signing out.
  setMode("ready");

  keys.clear();
  heldDirections.clear();

  state.puzzleChallengeActive = false;

  if (puzzleRequestController) {
    puzzleRequestController.abort();
  }

  ui.puzzleArea.hidden = true;

  renderIdentity(null);

  setIdentityStatus(
    "Signed out. Sign in again to play.",
    "error"
  );
}

function bindEvents() {
  ui.registerIdentityButton.addEventListener(
    "click",
    handleRegisterIdentity
  );

  ui.identityForm.addEventListener(
    "submit",
    handleLoginIdentity
  );

  ui.logoutIdentityButton.addEventListener(
    "click",
    handleLogoutIdentity
  );

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  window.addEventListener("blur", () => {
    keys.clear();
    heldDirections.clear();

    if (state.mode === "playing") {
      pauseGame();
    }
  });

  ui.startButton.addEventListener("click", () => {
    // Do not let the overlay bypass the treasure puzzle.
    if (state.puzzleChallengeActive) {
      ui.puzzleArea.hidden = false;

      ui.puzzleArea.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });

      return;
    }

    if (state.mode === "paused") {
      pauseGame();
    } else {
      startGame();
    }
  });

  ui.pauseButton.addEventListener("click", pauseGame);

  ui.soundButton.addEventListener("click", () => {
    setSoundPreference(!soundEnabled);

    if (soundEnabled) {
      playTone(600, 0.08);
    }
  });

  ui.musicButton.addEventListener("click", () => {
    setMusicPreference(!musicEnabled);
  });

  ui.closePuzzleButton.addEventListener("click", closePuzzleDialog);
  ui.puzzleRetryButton.addEventListener("click", loadApiPuzzle);
  ui.puzzleDialog.addEventListener("cancel", (event) => {
    if (state.puzzleChallengeActive) event.preventDefault();
    else closePuzzleDialog();
  });

  if (ui.loadPuzzleButton) {
    ui.loadPuzzleButton.addEventListener("click", loadApiPuzzle);
  }

  ui.puzzleForm.addEventListener(
    "submit",
    checkApiPuzzle
  );

  document.querySelectorAll("[data-direction]").forEach(
    (button) => {
      const direction = button.dataset.direction;

      const release = () => {
        heldDirections.delete(direction);
      };

      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();

        if (state.mode === "playing") {
          heldDirections.add(direction);
        }

        button.setPointerCapture?.(event.pointerId);
      });

      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);

      button.addEventListener("contextmenu", (event) => {
        event.preventDefault();
      });
    }
  );

  onGameEvent("food-collected", (event) =>
    console.info(
      `Food collected; score ${event.detail.score}`
    )
  );

  onGameEvent("player-hit", (event) =>
    console.info(
      `Player hit; ${event.detail.lives} lives remain`
    )
  );

  onGameEvent("powerup-collected", (event) =>
    console.info(
      `Power-up collected: ${event.detail.kind}`
    )
  );

  onGameEvent("api-puzzle-loaded", () =>
    console.info("Fish Game puzzle loaded")
  );

  onGameEvent("api-puzzle-solved", () =>
    console.info("Fish Game challenge solved")
  );

  onGameEvent("identity-authenticated", (event) =>
    console.info(
      `Local demo identity authenticated: ${event.detail.username}`
    )
  );

  onGameEvent("identity-logged-out", (event) =>
    console.info(
      `Local demo identity signed out: ${event.detail.username}`
    )
  );
}

function initialise() {
  canvas.width = CONFIG.width;
  canvas.height = CONFIG.height;

  resetRound();
  bindEvents();
  setSoundPreference(soundEnabled);
  ui.musicButton.textContent = musicEnabled ? "♪ Music on" : "♪ Music off";
  ui.musicButton.setAttribute("aria-pressed", "false");
  // Respect the saved preference without autoplaying before a user gesture.
  if (musicEnabled) ui.musicButton.textContent = "♪ Tap for music";
  updateHud();
  renderIdentity();
}

initialise();