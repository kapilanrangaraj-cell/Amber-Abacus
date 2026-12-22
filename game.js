"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 580;
  const ROUND_TIME_MS = 60 * 1000;
  const LEVEL_TWO_ROUND_TIME_MS = 85 * 1000;
  const FRAME_INTERVAL = 1000 / 24;
  const TRACK_SLOT_COUNT = 10;
  const TRACK_RADIUS = 53;
  const COUNTER_RING_RADIUS = 32;
  const COUNTER_BEAD_RADIUS = 4;
  const SLIDER_BEAD_RADIUS = 8;
  const RESIN_WARNING_MS = 1100;
  const RESIN_BLOCKED_MS = 3200;
  const RESIN_NEXT_DRIP_MS = 2300;
  const RESIN_DRIP_VARIANCE_MS = 1400;
  const RESIN_COLLISION_PENALTY_MS = 5000;
  const MAX_RESIN_HITS = 3;
  const LEVEL_PROGRESS_STORAGE_KEY = "amber-abacus-level-progress-v1";
  const START_ANGLE = -Math.PI / 2;
  const NODE_Y = 346;
  const NODE_RADIUS = 65;
  const BEAD_COUNT = 9;
  const NODE_LABELS = ["HUNDREDS", "TENS", "ONES"];
  const canvas = document.getElementById("game-canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  let context = canvas.getContext("2d");
  const backdropCanvas = document.createElement("canvas");
  backdropCanvas.width = WIDTH;
  backdropCanvas.height = HEIGHT;
  const backdropContext = backdropCanvas.getContext("2d");
  const activeCounterBeadSprite = createCounterBeadSprite(true);
  const inactiveCounterBeadSprite = createCounterBeadSprite(false);
  let backdropReady = false;
  const scoreElement = document.getElementById("score");
  const streakElement = document.getElementById("streak");
  const activationElement = document.getElementById("activation-count");
  const timerElement = document.getElementById("timer");
  const timerItem = timerElement.parentElement;
  const roundElement = document.getElementById("round");
  const roundCaption = document.getElementById("round-caption");
  const levelInstructions = document.getElementById("level-instructions");
  const keyboardHint = document.getElementById("keyboard-hint");
  const hudLevel = document.getElementById("hud-level");
  const hudRound = document.getElementById("hud-round");
  const hudTargetLabel = document.getElementById("hud-target-label");
  const hudActualLabel = document.getElementById("hud-actual-label");
  const hudTargetValues = document.getElementById("hud-target-values");
  const hudActualValues = document.getElementById("hud-actual-values");
  const hudConveyors = document.getElementById("hud-conveyors");
  const hudHazard = document.getElementById("hud-hazard");
  const gameFeedback = document.getElementById("game-feedback");
  const levelSelectIntro = document.getElementById("level-select-intro");
  const liveStatus = document.getElementById("live-status");
  const checkButton = document.getElementById("check-answer");
  const newRoundButton = document.getElementById("new-round");
  const openLevelSelectButton = document.getElementById("open-level-select");
  const closeLevelSelectButton = document.getElementById("close-level-select");
  const levelSelectOverlay = document.getElementById("level-select-overlay");
  const level1Button = document.getElementById("level-1");
  const level2Button = document.getElementById("level-2");
  const level1Status = document.getElementById("level-1-status");
  const level2Status = document.getElementById("level-2-status");
  const level1Action = document.getElementById("level-1-action");
  const level2Action = document.getElementById("level-2-action");
  const levelProgressNote = document.getElementById("level-progress-note");
  const gameResultOverlay = document.getElementById("game-result-overlay");
  const gameResultPanel = document.getElementById("game-result-panel");
  const gameResultKicker = document.getElementById("game-result-kicker");
  const gameResultTitle = document.getElementById("game-result-title");
  const gameResultDetail = document.getElementById("game-result-detail");
  const gameResultNextButton = document.getElementById("game-result-next");
  const gameResultRestartButton = document.getElementById("game-result-restart");
  const soundToggle = document.getElementById("sound-toggle");
  const soundToggleIcon = document.getElementById("sound-toggle-icon");
  const soundToggleLabel = document.getElementById("sound-toggle-label");
  const gameCard = document.querySelector(".game-card");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const particles = Array.from({ length: 48 }, (_, index) => ({
    x: (index * 197 + 37) % WIDTH,
    y: (index * 113 + 61) % HEIGHT,
    radius: index % 8 === 0 ? 1.8 : 0.8 + (index % 3) * 0.25,
    phase: index * 1.73,
    speed: 5 + (index % 7) * 2,
    drift: 3 + (index % 5) * 2
  }));
  let lastFrameTime = 0;
  let audioContext = null;
  let audioResumePending = false;
  let soundEnabled = true;
  let visualPulseTimeout = null;

  const state = {
    level: 1,
    answer: 0,
    digits: [0, 0],
    targetDigits: [0, 0],
    sliderAngles: [START_ANGLE, START_ANGLE],
    selectedNode: 1,
    draggingNode: null,
    dragMoved: false,
    dragBlocked: false,
    keyboardDragging: false,
    hoveredNode: null,
    score: 0,
    streak: 0,
    activationCount: 0,
    level2ActivationCount: 0,
    specialEventUntil: 0,
    resinDrip: null,
    nextResinDripAt: 0,
    resinHits: 0,
    conveyorDirections: [1],
    conveyorAnimations: [null],
    completedLevels: new Set(),
    progressStorageAvailable: true,
    levelSelectPausedTimer: false,
    levelSelectPausedAt: null,
    round: 0,
    level1IntroPuzzleComplete: false,
    deadline: null,
    remainingTimeMs: ROUND_TIME_MS,
    result: "playing",
    equation: ""
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function createCounterBeadSprite(active) {
    const sprite = document.createElement("canvas");
    const size = COUNTER_BEAD_RADIUS * 2 + 2;
    sprite.width = size;
    sprite.height = size;
    const spriteContext = sprite.getContext("2d");
    if (spriteContext === null) return null;

    const center = size / 2;
    const resin = spriteContext.createRadialGradient(
      center - 1, center - 1, 0.5, center, center, COUNTER_BEAD_RADIUS + 1
    );
    if (active) {
      resin.addColorStop(0, "#fff0bc");
      resin.addColorStop(0.4, "#f6bd63");
      resin.addColorStop(1, "#b66527");
    } else {
      resin.addColorStop(0, "#806548");
      resin.addColorStop(0.6, "#493825");
      resin.addColorStop(1, "#2c2218");
    }

    spriteContext.beginPath();
    spriteContext.arc(center, center, COUNTER_BEAD_RADIUS, 0, Math.PI * 2);
    spriteContext.fillStyle = resin;
    spriteContext.fill();
    spriteContext.strokeStyle = active
      ? "rgba(255, 226, 164, 0.86)"
      : "rgba(226, 197, 154, 0.3)";
    spriteContext.lineWidth = 1;
    spriteContext.stroke();
    return sprite;
  }

  function prepareAudio() {
    if (!soundEnabled) return null;
    if (audioContext === null) {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextConstructor) return null;

      try {
        audioContext = new AudioContextConstructor();
      } catch (error) {
        console.warn("Unable to initialize Amber Abacus sound effects.", error);
        return null;
      }
    }

    if (audioContext.state === "suspended" && !audioResumePending) {
      audioResumePending = true;
      audioContext.resume().then(
        () => {
          audioResumePending = false;
        },
        (error) => {
          audioResumePending = false;
          console.warn("Unable to resume Amber Abacus sound effects.", error);
        }
      );
    }
    return audioContext;
  }

  function playTone(context, frequency, duration, volume, waveform, endFrequency, delay) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    const end = start + duration;

    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, end);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }

  function playSound(effect, node) {
    const context = prepareAudio();
    if (context === null) return;
    const note = (frequency, delay, duration, volume, waveform, endFrequency) => {
      playTone(context, frequency, duration, volume, waveform, endFrequency, delay);
    };

    if (effect === "move") {
      const pitch = 420 + node * 42 + state.digits[node] * 13;
      note(pitch, 0, 0.065, 0.026, "triangle", pitch * 1.16);
    } else if (effect === "balance") {
      note(720, 0, 0.11, 0.024, "sine", 880);
      note(990, 0.075, 0.15, 0.022, "sine", 1180);
    } else if (effect === "reversal") {
      note(380, 0, 0.16, 0.03, "triangle", 610);
      note(610, 0.095, 0.16, 0.025, "triangle", 340);
    } else if (effect === "drip") {
      note(320, 0, 0.32, 0.024, "sine", 145);
      note(680, 0.25, 0.08, 0.016, "sine", 420);
    } else if (effect === "harden") {
      note(220, 0, 0.15, 0.034, "triangle", 110);
    } else if (effect === "impact") {
      note(150, 0, 0.24, 0.045, "sine", 70);
      note(460, 0.015, 0.07, 0.018, "triangle", 230);
    } else if (effect === "victory") {
      [523, 659, 784, 1047].forEach((frequency, index) => {
        note(frequency, index * 0.105, 0.27, 0.03, "sine", frequency * 1.015);
      });
    } else if (effect === "defeat") {
      [392, 311, 233, 174].forEach((frequency, index) => {
        note(frequency, index * 0.13, 0.2, 0.026, "triangle", frequency * 0.94);
      });
    }
  }

  function renderSoundToggle() {
    soundToggle.setAttribute("aria-pressed", String(soundEnabled));
    soundToggle.setAttribute("aria-label", soundEnabled ? "Mute sounds" : "Enable sounds");
    soundToggleLabel.textContent = soundEnabled ? "Sound on" : "Sound off";
    soundToggleIcon.textContent = soundEnabled ? "♫" : "♪";
    soundToggle.classList.toggle("is-muted", !soundEnabled);
  }

  function pulseGameCard(effect) {
    const effects = ["bead", "balanced", "surge", "hazard", "victory", "defeat"];
    gameCard.classList.remove(...effects.map((name) => `has-${name}-pulse`));
    gameCard.classList.add(`has-${effect}-pulse`);
    if (visualPulseTimeout !== null) window.clearTimeout(visualPulseTimeout);
    visualPulseTimeout = window.setTimeout(() => {
      gameCard.classList.remove(`has-${effect}-pulse`);
      visualPulseTimeout = null;
    }, 420);
  }

  function loadLevelProgress() {
    try {
      const saved = window.localStorage.getItem(LEVEL_PROGRESS_STORAGE_KEY);
      if (saved === null) return { completedLevels: new Set(), storageAvailable: true };
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        console.warn("Saved Amber Abacus level progress has an invalid format.");
        return { completedLevels: new Set(), storageAvailable: true };
      }
      const completedLevels = new Set(parsed.filter((level) => level === 1 || level === 2));
      if (completedLevels.has(2)) completedLevels.add(1);
      return { completedLevels, storageAvailable: true };
    } catch (error) {
      console.warn("Unable to load Amber Abacus level progress.", error);
      return { completedLevels: new Set(), storageAvailable: false };
    }
  }

  const savedProgress = loadLevelProgress();
  state.completedLevels = savedProgress.completedLevels;
  state.progressStorageAvailable = savedProgress.storageAvailable;
  state.level1IntroPuzzleComplete = state.completedLevels.has(1);

  function saveLevelProgress() {
    try {
      window.localStorage.setItem(
        LEVEL_PROGRESS_STORAGE_KEY,
        JSON.stringify(Array.from(state.completedLevels))
      );
    } catch (error) {
      state.progressStorageAvailable = false;
      console.warn("Unable to save Amber Abacus level progress.", error);
    }
  }

  function updateLevelSelect() {
    const level1Completed = state.completedLevels.has(1);
    const level2Completed = state.completedLevels.has(2);
    level1Status.textContent = level1Completed ? "COMPLETED" : "AVAILABLE";
    level1Action.textContent = level1Completed ? "Replay Level 1" : "Start Level 1";
    level2Button.disabled = !level1Completed;
    level2Status.textContent = level2Completed ? "COMPLETED" : level1Completed ? "UNLOCKED" : "LOCKED";
    level2Action.textContent = level2Completed
      ? "Replay Level 2"
      : level1Completed
        ? "Start Level 2"
        : "Complete Level 1 to unlock";
    levelProgressNote.hidden = state.progressStorageAvailable;
    levelSelectIntro.textContent = state.result === "correct"
      ? state.level === 1
        ? "Level 1 complete — Level 2 is unlocked. Choose a level to continue."
        : "Level 2 complete — all target columns balanced. Choose a level to continue."
      : level1Completed
        ? "Level 1 is complete. Level 2 is unlocked whenever you're ready."
        : "Complete Level 1 to open the more challenging Resin Caverns.";
  }

  function showLevelSelect() {
    if (state.round > 0 && state.deadline !== null &&
        state.result !== "correct" && state.result !== "gameover") {
      if (updateTimer()) return;
      state.remainingTimeMs = Math.max(0, state.deadline - Date.now());
      state.deadline = null;
      state.levelSelectPausedTimer = true;
      state.levelSelectPausedAt = performance.now();
      renderTimer();
    }
    updateLevelSelect();
    levelSelectOverlay.hidden = false;
    closeLevelSelectButton.hidden = state.round === 0 || state.result === "correct";
    if (state.round === 0) {
      liveStatus.textContent = state.completedLevels.has(1)
        ? "Level 1 is complete. Choose an unlocked level to begin."
        : "Level 1 is available now. Complete it to unlock Level 2.";
    }
    const focusTarget = state.completedLevels.has(1) ? level2Button : level1Button;
    (focusTarget.disabled ? level1Button : focusTarget).focus({ preventScroll: true });
  }

  function hideLevelSelect() {
    if (state.round === 0 || state.result === "correct") return;
    levelSelectOverlay.hidden = true;
    if (state.levelSelectPausedTimer) {
      const pausedFor = performance.now() - state.levelSelectPausedAt;
      state.deadline = Date.now() + state.remainingTimeMs;
      state.nextResinDripAt += pausedFor;
      if (state.resinDrip !== null) {
        if (state.resinDrip.phase === "falling") state.resinDrip.startedAt += pausedFor;
        else state.resinDrip.blockedUntil += pausedFor;
      }
      state.levelSelectPausedTimer = false;
      state.levelSelectPausedAt = null;
      renderTimer();
    }
    canvas.focus({ preventScroll: true });
  }

  function selectLevel(level) {
    if (level === 2 && !state.completedLevels.has(1)) return;
    state.level = level;
    levelSelectOverlay.hidden = true;
    startRound();
  }

  function setGameFeedback(message, type) {
    gameFeedback.textContent = message;
    gameFeedback.className = `game-feedback is-${type}`;
    gameFeedback.hidden = false;
  }

  function clearGameFeedback() {
    gameFeedback.textContent = "";
    gameFeedback.className = "game-feedback";
    gameFeedback.hidden = true;
  }

  function clearIncorrectFeedback() {
    if (state.result !== "incorrect") return;
    state.result = "playing";
    clearGameFeedback();
  }

  function showGameResult(outcome, detail) {
    const victory = outcome === "victory";
    gameResultPanel.dataset.outcome = victory ? "victory" : "failure";
    gameResultKicker.textContent = victory
      ? "LEDGER BALANCED"
      : outcome === "hazard" ? "RESIN BREACH" : "LEDGER LOCKED";
    gameResultTitle.textContent = victory
      ? "Amber balanced!"
      : outcome === "hazard" ? "Resin claimed the ledger." : "Time is up.";
    gameResultDetail.textContent = detail;
    gameResultNextButton.textContent = victory && state.level === 1 ? "Next Level" : "Choose Level";
    gameResultNextButton.disabled = !victory && state.level === 1 &&
      !state.completedLevels.has(1);
    gameResultNextButton.hidden = !victory && state.level === 1 &&
      !state.completedLevels.has(1);
    gameResultOverlay.hidden = false;
    (gameResultNextButton.hidden ? gameResultRestartButton : gameResultNextButton)
      .focus({ preventScroll: true });
  }

  function continueAfterResult() {
    if (state.result === "correct" && state.level === 1) {
      selectLevel(2);
      return;
    }
    gameResultOverlay.hidden = true;
    showLevelSelect();
  }

  function finishGame(reason) {
    if (state.result === "correct" || state.result === "gameover") return;
    state.result = "gameover";
    state.deadline = null;
    state.keyboardDragging = false;
    state.draggingNode = null;
    state.dragMoved = false;
    state.dragBlocked = false;
    renderTimer();

    const detail = reason === "hazard"
      ? `Three resin strikes hardened beads in this cavern. You took ${state.resinHits} hits; restart to try again.`
      : `The ledger locked before ${state.answer} could be balanced. Actual ${currentValue()}; required ${state.answer}.`;
    const feedback = reason === "hazard"
      ? "Three resin hits — this round is over. Restart the level to try again."
      : "Time is up. The ledger is locked; restart this level to try again.";
    gameResultDetail.textContent = detail;
    liveStatus.textContent = detail;
    setGameFeedback(feedback, "failure");
    playSound("defeat");
    pulseGameCard("defeat");
    showGameResult(reason, detail);
  }

  function updateHudText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function renderGameplayHud() {
    if (state.round === 0) {
      updateHudText(hudLevel, "READY");
      updateHudText(hudRound, "Choose a level");
      updateHudText(hudTargetLabel, "TARGET COLUMNS");
      updateHudText(hudActualLabel, "ACTUAL COLUMNS");
      updateHudText(hudTargetValues, "—");
      updateHudText(hudActualValues, "—");
      hudActualValues.classList.remove("is-balanced", "is-unbalanced");
      updateHudText(hudConveyors, "—");
      updateHudText(hudHazard, "—");
      hudHazard.classList.remove("is-safe", "is-clear", "is-warning", "is-blocked");
      return;
    }

    const levelName = state.level === 1 ? "Amber Foundations" : "Resin Caverns";
    const columns = columnValues();
    const columnNames = columns.map((_, index) => nodeLabel(index)).join(" / ");
    const targetSum = targetSumExpression();
    const actualSum = columnSumExpression();
    const allBalanced = columns.every((column) => column.balanced);
    const trackDirections = state.level === 1
      ? "BIDIRECTIONAL · FIXED"
      : state.conveyorDirections.map((direction, edge) =>
        `${nodeLabel(edge)} ${direction > 0 ? "→" : "←"} ${nodeLabel(edge + 1)}`
      ).join(" · ");
    let hazardText = "SAFE · NO RESIN";
    let hazardClass = "is-safe";
    if (state.level === 2) {
      if (state.resinDrip === null) {
        hazardText = `CLEAR · HITS ${state.resinHits}/${MAX_RESIN_HITS}`;
        hazardClass = "is-clear";
      } else if (state.resinDrip.phase === "falling") {
        hazardText = `INCOMING · ${nodeLabel(state.resinDrip.node)} ${state.resinDrip.slot} · ${state.resinHits}/${MAX_RESIN_HITS}`;
        hazardClass = "is-warning";
      } else {
        hazardText = `BLOCKED · ${nodeLabel(state.resinDrip.node)} ${state.resinDrip.slot} · ${state.resinHits}/${MAX_RESIN_HITS}`;
        hazardClass = "is-blocked";
      }
    }

    updateHudText(hudLevel, `LEVEL ${state.level}`);
    updateHudText(hudRound, state.round === 0
      ? levelName
      : `${levelName} · ROUND ${String(state.round).padStart(2, "0")}`);
    updateHudText(hudTargetLabel, `TARGET COLUMNS · ${columnNames}`);
    updateHudText(hudActualLabel, `ACTUAL COLUMNS · ${columnNames}`);
    updateHudText(hudTargetValues, targetSum);
    updateHudText(hudActualValues, actualSum);
    hudActualValues.classList.toggle("is-balanced", allBalanced);
    hudActualValues.classList.toggle("is-unbalanced", !allBalanced);
    updateHudText(hudConveyors, trackDirections);
    updateHudText(hudHazard, hazardText);
    if (!hudHazard.classList.contains(hazardClass)) {
      hudHazard.classList.remove("is-safe", "is-clear", "is-warning", "is-blocked");
      hudHazard.classList.add(hazardClass);
    }
  }

  function generateLevelTwoPuzzle() {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const operands = Array.from(
        { length: 3 },
        () => 30 + Math.floor(Math.random() * 70)
      );
      const answer = operands.reduce((sum, operand) => sum + operand, 0);
      const digits = String(answer).split("").map(Number);
      if (answer >= 100 && digits.length === 3 && digits.every((digit) => digit > 0)) {
        return { answer, equation: operands.join(" + ") };
      }
    }

    return { answer: 174, equation: "48 + 67 + 59" };
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.ceil(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function renderTimer() {
    const secondsRemaining = Math.ceil(state.remainingTimeMs / 1000);
    const displayTime = state.round === 0 ? "READY" : formatTime(state.remainingTimeMs);
    if (timerElement.textContent !== displayTime) timerElement.textContent = displayTime;
    timerElement.setAttribute("aria-label", state.round === 0
      ? "Timer ready"
      : state.result === "gameover" ? "Ledger locked" : "Time remaining");
    timerItem.classList.toggle("is-urgent", secondsRemaining > 0 && secondsRemaining <= 10);
    timerItem.classList.toggle("is-locked", state.result === "gameover");
  }

  function updateTimer() {
    if (state.deadline === null || state.result === "correct" || state.result === "gameover") return false;

    state.remainingTimeMs = Math.max(0, state.deadline - Date.now());
    renderTimer();
    if (state.remainingTimeMs > 0) return false;

    finishGame("timer");
    return true;
  }

  function resizeCanvas() {
    draw();
  }

  function startRound() {
    prepareAudio();
    if (state.level === 1 && !state.level1IntroPuzzleComplete) {
      state.answer = 12;
      state.equation = "6 + 6";
    } else if (state.level === 2) {
      const puzzle = generateLevelTwoPuzzle();
      state.answer = puzzle.answer;
      state.equation = puzzle.equation;
    } else {
      const minOperand = state.level === 1 ? 1 : 10;
      const operandRange = state.level === 1 ? 9 : 90;
      const first = Math.floor(Math.random() * operandRange) + minOperand;
      const second = Math.floor(Math.random() * operandRange) + minOperand;
      const subtract = Math.random() < 0.35 && first !== second;
      if (subtract) {
        state.answer = Math.abs(first - second);
        state.equation = `${Math.max(first, second)} − ${Math.min(first, second)}`;
      } else {
        state.answer = first + second;
        state.equation = `${first} + ${second}`;
      }
    }

    state.digits = Array(state.level === 1 ? 2 : 3).fill(0);
    state.targetDigits = String(state.answer).padStart(state.digits.length, "0").split("").map(Number);
    state.sliderAngles = Array(state.digits.length).fill(START_ANGLE);
    state.level2ActivationCount = 0;
    state.specialEventUntil = 0;
    state.resinDrip = null;
    state.resinHits = 0;
    state.nextResinDripAt = state.digits.length === 3
      ? performance.now() + 3800 + Math.random() * 1600
      : 0;
    state.conveyorDirections = Array(state.digits.length - 1).fill(1);
    state.conveyorAnimations = Array(state.digits.length - 1).fill(null);
    state.selectedNode = state.level === 2 ? 0 : state.digits.length - 1;
    state.draggingNode = null;
    state.dragMoved = false;
    state.dragBlocked = false;
    state.keyboardDragging = false;
    state.hoveredNode = null;
    state.result = "playing";
    state.remainingTimeMs = state.level === 2 ? LEVEL_TWO_ROUND_TIME_MS : ROUND_TIME_MS;
    state.deadline = Date.now() + state.remainingTimeMs;
    state.levelSelectPausedTimer = false;
    state.levelSelectPausedAt = null;
    gameResultOverlay.hidden = true;
    levelSelectOverlay.hidden = true;
    clearGameFeedback();
    state.round += 1;
    renderTimer();
    roundElement.textContent = String(state.round).padStart(2, "0");
    roundCaption.textContent = state.level === 1
      ? "Amber foundations · two nodes"
      : "Resin caverns · three nodes";
    levelInstructions.textContent = state.level === 1
      ? "Practice with 6 + 6. Drag the outer bead or click a node to add one (Shift-click subtracts). Use ←/→ to choose TENS or ONES and ↑/↓ to adjust. Balance both columns to complete the level before the ledger reaches zero. No resin or conveyor reversals in Level 1."
      : "Level 2 adds three two-digit numbers. Balance HUNDREDS, TENS, and ONES to complete the level. Follow the active conveyor arrows; every third Level 2 move reverses adjacent tracks. Move off each marked resin digit before it hardens; the third hit locks the ledger. You have 1:25.";
    keyboardHint.textContent = state.level === 1
      ? "← → select node · ↑ ↓ change digit · SPACE grab · ↵ check · R restart"
      : "← → follow conveyors · ↑ ↓ slide · SPACE grab · ↵ check · R restart";
    canvas.setAttribute("aria-label", state.level === 1
      ? "Level 1 tutorial abacus with TENS and ONES nodes. Use Left and Right to select a node, Up and Down to change its digit, drag the outer bead, click to add one, or Shift-click to subtract one. Match ACT to REQ to complete the level before the ledger timer reaches zero. Level 1 has no resin hazards or conveyor reversals."
      : "Level 2 abacus with HUNDREDS, TENS, and ONES nodes. Follow conveyor arrows with Left and Right, move digits with Up and Down, and avoid falling resin that blocks track positions and can knock beads back. Match ACT to REQ and check before the ledger timer reaches zero.");
    liveStatus.textContent = `Level ${state.level}, round ${state.round}. Solve ${state.equation}. Actual ${columnSumExpression()}; target ${targetSumExpression()}.`;
    draw();
    canvas.focus({ preventScroll: true });
  }

  function nodeCenters() {
    return state.digits.length === 2 ? [380, 580] : [310, 480, 650];
  }

  function slotAngle(value) {
    return START_ANGLE + value * Math.PI * 2 / TRACK_SLOT_COUNT;
  }

  function valueAtTrackAngle(angle) {
    const circle = Math.PI * 2;
    const relativeAngle = ((angle - START_ANGLE) % circle + circle) % circle;
    return Math.round(relativeAngle / (circle / TRACK_SLOT_COUNT)) % TRACK_SLOT_COUNT;
  }

  function isResinSlotBlocked(node, digit) {
    const drip = state.resinDrip;
    return state.level === 2 && drip !== null && drip.phase === "hardened" &&
      drip.node === node && drip.slot === digit && performance.now() < drip.blockedUntil;
  }

  function announceBlockedResin(node, digit) {
    liveStatus.textContent = `Hardened resin blocks digit ${digit} on the ${nodeLabel(node)} node. Move to another open position.`;
  }

  function setDigit(node, amount) {
    if (updateTimer()) {
      draw();
      return;
    }
    if (state.result === "correct" || state.result === "gameover") return;
    state.selectedNode = node;
    const nextDigit = (state.digits[node] + amount + 10) % 10;
    if (isResinSlotBlocked(node, nextDigit)) {
      announceBlockedResin(node, nextDigit);
      draw();
      return;
    }
    clearIncorrectFeedback();
    state.digits[node] = nextDigit;
    if (reducedMotion) state.sliderAngles[node] = slotAngle(state.digits[node]);
    if (!registerActivation(node)) announceNodeValue(node);
    draw();
  }

  function setDigitValue(node, value) {
    if (updateTimer()) {
      draw();
      return;
    }
    if (state.result === "correct" || state.result === "gameover") return;
    state.selectedNode = node;
    const previousValue = state.digits[node];
    const nextDigit = clamp(value, 0, 9);
    if (isResinSlotBlocked(node, nextDigit)) {
      announceBlockedResin(node, nextDigit);
      draw();
      return;
    }
    if (nextDigit !== previousValue) clearIncorrectFeedback();
    state.digits[node] = nextDigit;
    const moved = state.digits[node] !== previousValue;
    if (reducedMotion) state.sliderAngles[node] = slotAngle(state.digits[node]);
    if (moved && !registerActivation(node)) announceNodeValue(node);
    else if (!moved) announceNodeValue(node);
    draw();
  }

  function registerActivation(node) {
    if (state.result === "correct" || state.result === "gameover") return false;
    state.activationCount += 1;
    activationElement.textContent = String(state.activationCount);
    playSound("move", node);
    const columnBalanced = columnValues()[node].balanced;
    if (columnBalanced) {
      playSound("balance");
      pulseGameCard("balanced");
    } else {
      pulseGameCard("bead");
    }

    if (state.level !== 2) return false;
    state.level2ActivationCount += 1;
    if (state.level2ActivationCount % 3 !== 0) return false;

    const changedAt = performance.now();
    [node - 1, node].forEach((edge) => {
      if (edge < 0 || edge >= state.conveyorDirections.length) return;
      const from = state.conveyorDirections[edge];
      const to = -from;
      const previousAnimation = state.conveyorAnimations[edge];
      let startAngle = from === 1 ? 0 : Math.PI;
      if (previousAnimation) {
        const progress = clamp((changedAt - previousAnimation.startedAt) / 520, 0, 1);
        const eased = progress * progress * (3 - 2 * progress);
        startAngle = previousAnimation.startAngle + previousAnimation.delta * eased;
      }
      const targetAngle = to === 1 ? 0 : Math.PI;
      const delta = ((targetAngle - startAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      state.conveyorDirections[edge] = to;
      state.conveyorAnimations[edge] = reducedMotion
        ? null
        : { startAngle, delta, to, startedAt: changedAt };
    });
    state.score += 25;
    scoreElement.textContent = String(state.score);
    if (state.deadline !== null) {
      state.deadline += 5000;
      state.remainingTimeMs = Math.max(0, state.deadline - Date.now());
      renderTimer();
    }
    state.specialEventUntil = performance.now() + 1800;
    liveStatus.textContent = `Amber surge! Activation ${state.activationCount}. Adjacent conveyors reversed. Bonus: 25 points and 5 seconds added to the ledger.`;
    playSound("reversal");
    pulseGameCard("surge");
    return true;
  }

  function updateResinDrip(time) {
    if (state.level !== 2 || state.result === "correct" || state.result === "gameover" ||
        state.levelSelectPausedTimer) return;

    if (state.resinDrip === null) {
      if (time < state.nextResinDripAt) return;
      const node = Math.floor(Math.random() * state.digits.length);
      const slot = Math.floor(Math.random() * TRACK_SLOT_COUNT);
      state.resinDrip = { node, slot, phase: "falling", startedAt: time, blockedUntil: 0 };
      liveStatus.textContent = `Resin falling toward digit ${slot} on the ${nodeLabel(node)} node. Move the bead before it hardens.`;
      playSound("drip");
      pulseGameCard("hazard");
      return;
    }

    const drip = state.resinDrip;
    if (drip.phase === "falling" && time - drip.startedAt >= RESIN_WARNING_MS) {
      drip.phase = "hardened";
      drip.blockedUntil = time + RESIN_BLOCKED_MS;
      playSound("harden");
      if (state.digits[drip.node] === drip.slot) {
        resolveResinCollision(drip);
      } else {
        liveStatus.textContent = `Resin hardened on digit ${drip.slot} of the ${nodeLabel(drip.node)} node. The position is blocked briefly.`;
      }
    } else if (drip.phase === "hardened" && time >= drip.blockedUntil) {
      state.resinDrip = null;
      state.nextResinDripAt = time + RESIN_NEXT_DRIP_MS + Math.random() * RESIN_DRIP_VARIANCE_MS;
      liveStatus.textContent = `Resin cleared from digit ${drip.slot} on the ${nodeLabel(drip.node)} node. The position is open again.`;
    }
  }

  function resolveResinCollision(drip) {
    const node = drip.node;
    const safeDigit = (drip.slot + 1) % TRACK_SLOT_COUNT;
    state.digits[node] = safeDigit;
    state.resinHits += 1;
    playSound("impact");
    pulseGameCard("hazard");
    if (state.draggingNode === node) {
      state.draggingNode = null;
      state.dragMoved = false;
      state.dragBlocked = false;
    }
    if (state.keyboardDragging && state.selectedNode === node) state.keyboardDragging = false;

    if (state.resinHits >= MAX_RESIN_HITS) {
      finishGame("hazard");
      return;
    }

    if (state.deadline !== null) {
      state.deadline -= RESIN_COLLISION_PENALTY_MS;
      if (updateTimer()) return;
    }
    liveStatus.textContent = `Resin hit ${state.resinHits} of ${MAX_RESIN_HITS}. The ${nodeLabel(node)} bead was knocked to digit ${safeDigit}; 5 seconds lost. A third hit ends the round.`;
  }

  function nodeLabel(node) {
    return NODE_LABELS[NODE_LABELS.length - state.digits.length + node];
  }

  function announceNodeValue(node) {
    const column = columnValues()[node];
    const status = column.balanced ? "balanced" : `unbalanced by ${Math.abs(column.difference)}`;
    liveStatus.textContent = `${nodeLabel(node)} column: actual ${column.actual}, required ${column.required}; ${status}. Actual sum ${currentValue()}, target sum ${state.answer}.`;
  }

  function currentValue() {
    return state.digits.reduce((value, digit) => value * 10 + digit, 0);
  }

  function columnWeight(node) {
    return 10 ** (state.digits.length - node - 1);
  }

  function columnValues() {
    return state.digits.map((digit, node) => {
      const weight = columnWeight(node);
      const requiredDigit = state.targetDigits[node];
      const actual = digit * weight;
      const required = requiredDigit * weight;
      return {
        digit,
        requiredDigit,
        weight,
        actual,
        required,
        difference: actual - required,
        balanced: digit === requiredDigit
      };
    });
  }

  function columnSumExpression() {
    return `${columnValues().map((column) => column.actual).join(" + ")} = ${currentValue()}`;
  }

  function targetSumExpression() {
    return `${columnValues().map((column) => column.required).join(" + ")} = ${state.answer}`;
  }

  function isAnswerBalanced() {
    return state.digits.every((digit, node) => digit === state.targetDigits[node]);
  }

  function completeVictory() {
    if (state.result === "correct" || state.result === "gameover") return;
    state.result = "correct";
    state.deadline = null;
    state.resinDrip = null;
    state.score += 100 + Math.min(state.streak, 10) * 10;
    state.streak += 1;
    state.completedLevels.add(state.level);
    if (state.level === 1) state.level1IntroPuzzleComplete = true;
    saveLevelProgress();
    updateLevelSelect();
    scoreElement.textContent = String(state.score);
    streakElement.textContent = String(state.streak);
    liveStatus.textContent = `Correct! Every column is balanced. ${columnSumExpression()}. Your score is ${state.score}.`;
    setGameFeedback(state.level === 1
      ? "Level 1 complete — Level 2 is unlocked!"
      : "Level 2 complete — all target columns are balanced!", "success");
    playSound("victory");
    pulseGameCard("victory");
    showGameResult("victory", state.level === 1
      ? "Every target column is balanced. Level 2 is now unlocked."
      : "Every target column is balanced. You have cleared both cavern levels!");
  }

  function checkAnswer() {
    if (updateTimer()) {
      draw();
      return;
    }
    if (state.result === "gameover") return;
    state.keyboardDragging = false;
    if (state.result === "correct") return;

    if (isAnswerBalanced()) {
      completeVictory();
    } else {
      state.result = "incorrect";
      state.streak = 0;
      streakElement.textContent = "0";
      liveStatus.textContent = `Not quite. Actual ${columnSumExpression()}; required ${targetSumExpression()}. Adjust the unbalanced columns and try again.`;
      setGameFeedback("Not balanced yet. Adjust the red columns to match their target values.", "failure");
    }
    draw();
  }

  function roundedRect(x, y, width, height, radius) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
  }

  function drawText(text, x, y, font, color, align) {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align || "center";
    context.textBaseline = "middle";
    context.fillText(text, x, y);
  }

  function drawCavernBackdrop() {
    const stone = context.createLinearGradient(0, 0, 0, HEIGHT);
    stone.addColorStop(0, "#17110e");
    stone.addColorStop(0.52, "#211810");
    stone.addColorStop(1, "#100e0c");
    context.fillStyle = stone;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    const amberGlow = context.createRadialGradient(480, 316, 12, 480, 316, 430);
    amberGlow.addColorStop(0, "rgba(151, 87, 30, 0.19)");
    amberGlow.addColorStop(0.56, "rgba(99, 53, 20, 0.1)");
    amberGlow.addColorStop(1, "rgba(21, 14, 10, 0)");
    context.fillStyle = amberGlow;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.save();
    context.globalAlpha = 0.9;
    const walls = context.createLinearGradient(0, 0, WIDTH, 0);
    walls.addColorStop(0, "#0e0c0b");
    walls.addColorStop(0.14, "#251a12");
    walls.addColorStop(0.5, "rgba(50, 31, 17, 0.12)");
    walls.addColorStop(0.86, "#241911");
    walls.addColorStop(1, "#0d0b0a");
    context.fillStyle = walls;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(120, 0);
    context.bezierCurveTo(95, 57, 145, 105, 117, 164);
    context.bezierCurveTo(95, 222, 146, 268, 116, 324);
    context.bezierCurveTo(91, 379, 130, 437, 107, 488);
    context.lineTo(0, 530);
    context.closePath();
    context.moveTo(WIDTH, 0);
    context.lineTo(840, 0);
    context.bezierCurveTo(861, 59, 813, 114, 845, 171);
    context.bezierCurveTo(872, 231, 821, 280, 850, 341);
    context.bezierCurveTo(876, 397, 832, 451, 856, 507);
    context.lineTo(WIDTH, 542);
    context.closePath();
    context.fill("evenodd");

    const ceiling = context.createLinearGradient(0, 0, 0, 105);
    ceiling.addColorStop(0, "#0d0b0a");
    ceiling.addColorStop(1, "rgba(29, 19, 13, 0)");
    context.fillStyle = ceiling;
    context.fillRect(0, 0, WIDTH, 108);

    const floor = context.createLinearGradient(0, 475, 0, HEIGHT);
    floor.addColorStop(0, "rgba(28, 19, 13, 0)");
    floor.addColorStop(1, "#100d0b");
    context.fillStyle = floor;
    context.fillRect(0, 468, WIDTH, 112);

    const stalactites = [
      [174, 0, 25, 45], [252, 0, 17, 32], [704, 0, 22, 38], [786, 0, 30, 53],
      [877, 0, 23, 42], [58, 0, 16, 29]
    ];
    stalactites.forEach(([x, y, width, length], index) => {
      context.beginPath();
      context.moveTo(x - width, y);
      context.lineTo(x + width, y);
      context.lineTo(x + width * 0.45, y + length * 0.62);
      context.quadraticCurveTo(x, y + length, x - width * 0.4, y + length * 0.7);
      context.closePath();
      context.fillStyle = index % 2 ? "#20170f" : "#1a130f";
      context.fill();
      context.beginPath();
      context.moveTo(x - width * 0.46, y + 3);
      context.lineTo(x, y + length * 0.76);
      context.strokeStyle = "rgba(173, 112, 52, 0.17)";
      context.lineWidth = 1;
      context.stroke();
    });

    const veins = [
      [[7, 136], [34, 155], [19, 187], [52, 205]],
      [[950, 116], [921, 146], [942, 181], [908, 208]],
      [[8, 398], [39, 379], [24, 350], [50, 331]],
      [[951, 397], [921, 373], [941, 344], [909, 320]],
      [[107, 538], [138, 520], [153, 540], [181, 521]],
      [[854, 536], [823, 515], [798, 539], [779, 521]]
    ];
    veins.forEach((points, index) => {
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      context.lineTo(points[1][0], points[1][1]);
      context.lineTo(points[2][0], points[2][1]);
      context.lineTo(points[3][0], points[3][1]);
      context.strokeStyle = index < 4 ? "rgba(238, 158, 55, 0.58)" : "rgba(238, 158, 55, 0.35)";
      context.lineWidth = index < 4 ? 2 : 1.5;
      context.shadowColor = "rgba(222, 132, 38, 0.85)";
      context.shadowBlur = 12;
      context.stroke();
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(255, 216, 139, 0.47)";
      context.lineWidth = 0.7;
      context.stroke();
    });

    drawAmberGeode(83, 242, 0.9);
    drawAmberGeode(881, 222, 0.82);
    drawAmmonite(127, 301, 53, 1);
    drawAmmonite(835, 287, 62, -1);
    drawTrilobite(126, 181, 0.78);
    drawTrilobite(841, 407, 0.7);
    drawFernFossil(104, 435, 0.8, 1);
    drawFernFossil(851, 434, 0.82, -1);
    drawCrystalCluster(190, 363, 0.82, 1);
    drawCrystalCluster(770, 359, 0.86, -1);
    drawAncientPlatform();

    for (let i = 0; i < 76; i += 1) {
      const x = (i * 137 + 41) % WIDTH;
      const y = (i * 83 + 29) % HEIGHT;
      const edgeFade = Math.min(x, WIDTH - x) / 210;
      if (edgeFade < 0.8 || i % 5 === 0) {
        context.beginPath();
        context.arc(x, y, i % 9 === 0 ? 1.2 : 0.65, 0, Math.PI * 2);
        context.fillStyle = `rgba(242, 182, 91, ${0.08 + (i % 4) * 0.025})`;
        context.fill();
      }
    }

    context.restore();
    const vignette = context.createRadialGradient(480, 280, 205, 480, 280, 570);
    vignette.addColorStop(0, "rgba(7, 6, 5, 0)");
    vignette.addColorStop(1, "rgba(5, 5, 5, 0.28)");
    context.fillStyle = vignette;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function drawCachedCavernBackdrop() {
    if (backdropContext === null) {
      drawCavernBackdrop();
      return;
    }

    if (!backdropReady) {
      const visibleContext = context;
      context = backdropContext;
      try {
        drawCavernBackdrop();
        backdropReady = true;
      } finally {
        context = visibleContext;
      }
    }
    context.drawImage(backdropCanvas, 0, 0);
  }

  function drawAncientPlatform() {
    const stone = context.createLinearGradient(0, 236, 0, 476);
    stone.addColorStop(0, "#65503a");
    stone.addColorStop(0.18, "#43372a");
    stone.addColorStop(0.6, "#30281f");
    stone.addColorStop(1, "#171411");

    [[205, 250, 239, 442], [721, 250, 755, 442]].forEach(([left, top, right, bottom]) => {
      context.save();
      context.beginPath();
      context.moveTo(left + 8, top);
      context.lineTo(right - 5, top + 5);
      context.lineTo(right, bottom - 9);
      context.lineTo(right - 8, bottom);
      context.lineTo(left, bottom - 5);
      context.closePath();
      context.fillStyle = stone;
      context.fill();
      context.strokeStyle = "rgba(227, 184, 122, 0.24)";
      context.lineWidth = 1;
      context.stroke();

      context.beginPath();
      context.moveTo(left + 4, top + 14);
      context.lineTo(right - 5, top + 17);
      context.moveTo(left + 2, bottom - 13);
      context.lineTo(right - 5, bottom - 16);
      context.strokeStyle = "rgba(237, 191, 122, 0.31)";
      context.stroke();

      context.beginPath();
      context.moveTo(left + 5, top + 34);
      context.lineTo(left + 12, top + 48);
      context.lineTo(left + 7, top + 63);
      context.strokeStyle = "rgba(14, 11, 9, 0.7)";
      context.lineWidth = 2;
      context.stroke();

      context.beginPath();
      context.arc((left + right) / 2, top + 28, 3, 0, Math.PI * 2);
      context.fillStyle = "rgba(239, 189, 113, 0.62)";
      context.shadowColor = "rgba(221, 148, 57, 0.7)";
      context.shadowBlur = 9;
      context.fill();
      context.restore();
    });

    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.62)";
    context.shadowBlur = 19;
    context.beginPath();
    context.moveTo(193, 434);
    context.lineTo(767, 434);
    context.lineTo(750, 456);
    context.lineTo(210, 456);
    context.closePath();
    context.fillStyle = stone;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(242, 194, 123, 0.7)";
    context.lineWidth = 1.5;
    context.stroke();
    context.beginPath();
    context.moveTo(210, 456);
    context.lineTo(750, 456);
    context.lineTo(735, 470);
    context.lineTo(225, 470);
    context.closePath();
    context.fillStyle = "#211b15";
    context.fill();
    context.strokeStyle = "rgba(215, 164, 94, 0.37)";
    context.lineWidth = 1;
    context.stroke();

    for (let x = 245; x <= 715; x += 78) {
      context.beginPath();
      context.moveTo(x, 442);
      context.lineTo(x + 5, 446);
      context.lineTo(x + 2, 451);
      context.strokeStyle = "rgba(26, 19, 13, 0.72)";
      context.lineWidth = 1.5;
      context.stroke();
    }

    context.restore();
  }

  function drawCrystalCluster(x, y, scale, direction) {
    context.save();
    context.translate(x, y);
    context.scale(scale * direction, scale);

    const crystals = [
      { x: -18, height: 39, width: 15 },
      { x: 1, height: 63, width: 19 },
      { x: 22, height: 32, width: 14 }
    ];

    crystals.forEach((crystal, index) => {
      const { x: crystalX, height, width } = crystal;
      context.beginPath();
      context.moveTo(crystalX - width, 15);
      context.lineTo(crystalX - width * 0.64, -height * 0.62);
      context.lineTo(crystalX, -height);
      context.lineTo(crystalX + width * 0.76, -height * 0.52);
      context.lineTo(crystalX + width, 15);
      context.closePath();
      const facet = context.createLinearGradient(crystalX - width, -height / 2, crystalX + width, 0);
      facet.addColorStop(0, "rgba(123, 62, 24, 0.91)");
      facet.addColorStop(0.38, index === 1 ? "rgba(255, 190, 78, 0.96)" : "rgba(219, 140, 46, 0.88)");
      facet.addColorStop(1, "rgba(116, 54, 22, 0.94)");
      context.fillStyle = facet;
      context.shadowColor = "rgba(246, 157, 48, 0.78)";
      context.shadowBlur = index === 1 ? 20 : 13;
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(255, 215, 143, 0.73)";
      context.lineWidth = 1;
      context.stroke();

      context.beginPath();
      context.moveTo(crystalX - width * 0.64, -height * 0.62);
      context.lineTo(crystalX, -height);
      context.lineTo(crystalX + width * 0.12, 9);
      context.closePath();
      context.fillStyle = "rgba(255, 218, 145, 0.33)";
      context.fill();
    });

    context.beginPath();
    context.ellipse(1, 15, 42, 9, 0, 0, Math.PI * 2);
    context.fillStyle = "#31251a";
    context.strokeStyle = "rgba(219, 167, 97, 0.52)";
    context.lineWidth = 1;
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawAtmosphericParticles(time) {
    context.save();
    context.globalCompositeOperation = "lighter";
    particles.forEach((particle) => {
      const x = particle.x + Math.sin(time * 0.00032 + particle.phase) * particle.drift;
      const y = ((particle.y - time * particle.speed / 1000) % HEIGHT + HEIGHT) % HEIGHT;
      const overBoard = x > 215 && x < 745 && y > 205 && y < 474;
      const overPuzzleText = x > 300 && x < 660 && y < 175;
      const overValueText = x > 350 && x < 610 && y > 478;
      if (overBoard || overPuzzleText || overValueText) return;

      const shimmer = 0.45 + (Math.sin(time * 0.0012 + particle.phase) + 1) * 0.25;
      context.globalAlpha = shimmer;
      context.beginPath();
      context.arc(x, y, particle.radius, 0, Math.PI * 2);
      context.fillStyle = particle.radius > 1.5 ? "#ffd78b" : "#eab05b";
      context.shadowColor = "rgba(255, 171, 63, 0.85)";
      context.shadowBlur = particle.radius > 1.5 ? 10 : 5;
      context.fill();

      if (particle.radius > 1.5) {
        context.beginPath();
        context.moveTo(x - 4, y);
        context.lineTo(x + 4, y);
        context.moveTo(x, y - 4);
        context.lineTo(x, y + 4);
        context.strokeStyle = "rgba(255, 219, 157, 0.72)";
        context.lineWidth = 0.7;
        context.stroke();
      }
    });
    context.restore();
  }

  function drawAmberGeode(x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.beginPath();
    context.moveTo(-24, -23);
    context.lineTo(-8, -39);
    context.lineTo(14, -32);
    context.lineTo(30, -10);
    context.lineTo(22, 17);
    context.lineTo(2, 34);
    context.lineTo(-20, 23);
    context.lineTo(-34, 3);
    context.closePath();
    const amber = context.createRadialGradient(-4, -10, 2, 0, 0, 42);
    amber.addColorStop(0, "rgba(255, 202, 105, 0.94)");
    amber.addColorStop(0.35, "rgba(228, 145, 44, 0.76)");
    amber.addColorStop(1, "rgba(111, 58, 24, 0.53)");
    context.fillStyle = amber;
    context.shadowColor = "rgba(220, 126, 34, 0.72)";
    context.shadowBlur = 21;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(255, 220, 151, 0.68)";
    context.lineWidth = 1.2;
    context.stroke();

    [[-9, -15], [6, -6], [-13, 7], [11, 12], [15, -20]].forEach(([px, py], index) => {
      context.beginPath();
      context.arc(px, py, index % 2 ? 2 : 1.4, 0, Math.PI * 2);
      context.fillStyle = "rgba(255, 238, 186, 0.8)";
      context.fill();
    });
    context.restore();
  }

  function drawAmmonite(x, y, radius, direction) {
    context.save();
    context.translate(x, y);
    context.scale(direction, 1);
    context.strokeStyle = "rgba(230, 177, 103, 0.62)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, 0, radius, 0.12, Math.PI * 1.82);
    context.stroke();

    context.beginPath();
    for (let angle = 0.3; angle < Math.PI * 1.8; angle += 0.11) {
      const r = 2 + angle * 2.45;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (angle === 0.3) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.strokeStyle = "rgba(246, 198, 120, 0.7)";
    context.lineWidth = 1.4;
    context.stroke();

    for (let angle = 0.22; angle < Math.PI * 1.8; angle += 0.28) {
      const inner = 5 + angle * 1.7;
      const outer = 4 + angle * 2.38;
      context.beginPath();
      context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      context.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      context.strokeStyle = "rgba(218, 164, 91, 0.48)";
      context.lineWidth = 0.8;
      context.stroke();
    }
    context.restore();
  }

  function drawTrilobite(x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = "rgba(173, 120, 64, 0.28)";
    context.strokeStyle = "rgba(245, 194, 118, 0.62)";
    context.lineWidth = 1.3;

    context.beginPath();
    context.ellipse(0, 0, 15, 23, 0, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.beginPath();
    context.ellipse(0, -17, 13, 9, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.stroke();

    for (let segment = 0; segment < 6; segment += 1) {
      const yOffset = -7 + segment * 5;
      const halfWidth = 13 - segment * 1.5;
      context.beginPath();
      context.moveTo(-halfWidth, yOffset);
      context.quadraticCurveTo(0, yOffset + 3, halfWidth, yOffset);
      context.strokeStyle = "rgba(255, 211, 144, 0.59)";
      context.lineWidth = 1;
      context.stroke();

      [-1, 1].forEach((side) => {
        context.beginPath();
        context.moveTo(side * halfWidth, yOffset);
        context.lineTo(side * (halfWidth + 8), yOffset + 5);
        context.strokeStyle = "rgba(232, 178, 107, 0.54)";
        context.stroke();
      });
    }

    context.beginPath();
    context.moveTo(0, -22);
    context.lineTo(0, 22);
    context.strokeStyle = "rgba(255, 225, 168, 0.5)";
    context.stroke();
    context.restore();
  }

  function drawFernFossil(x, y, scale, direction) {
    context.save();
    context.translate(x, y);
    context.scale(scale * direction, scale);
    context.strokeStyle = "rgba(235, 179, 105, 0.57)";
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(-34, 23);
    context.bezierCurveTo(-15, 5, 6, -7, 31, -38);
    context.stroke();

    for (let i = 0; i < 7; i += 1) {
      const t = i / 7;
      const px = -29 + t * 52;
      const py = 17 - t * 43;
      const length = 11 + t * 5;
      [-1, 1].forEach((side) => {
        context.beginPath();
        context.moveTo(px, py);
        context.quadraticCurveTo(px - side * length * 0.25, py - length * 0.65,
          px - side * length, py - length * 0.8);
        context.strokeStyle = "rgba(246, 197, 121, 0.53)";
        context.lineWidth = 1;
        context.stroke();
      });
    }
    context.restore();
  }

  function drawAbacus() {
    context.save();
    const columns = columnValues();
    const actualTotal = currentValue();
    const allBalanced = columns.every((column) => column.balanced);
    const totalColor = allBalanced ? "#79dfa0" : "#f18478";
    const plaque = context.createLinearGradient(0, 245, 0, 441);
    plaque.addColorStop(0, "rgba(58, 43, 29, 0.97)");
    plaque.addColorStop(0.16, "rgba(32, 25, 19, 0.97)");
    plaque.addColorStop(1, "rgba(17, 15, 13, 0.98)");
    roundedRect(215, 242, 530, 202, 18);
    context.fillStyle = plaque;
    context.fill();
    context.strokeStyle = "rgba(245, 198, 129, 0.36)";
    context.lineWidth = 1.5;
    context.stroke();

    roundedRect(224, 251, 512, 184, 12);
    context.strokeStyle = "rgba(207, 151, 77, 0.16)";
    context.lineWidth = 1;
    context.stroke();
    const drip = state.resinDrip;
    const boardLabel = drip === null
      ? "CONNECTED RESIN NODES"
      : drip.phase === "falling"
        ? `RESIN FALLING · ${nodeLabel(drip.node)} · DIGIT ${drip.slot}`
        : `HARDENED RESIN · ${nodeLabel(drip.node)} · DIGIT ${drip.slot} BLOCKED`;
    drawText(boardLabel, 480, 218, "8px 'DM Mono', monospace",
      drip === null ? "#c89a5c" : "#ff9b72");

    const centers = nodeCenters();
    const track = context.createLinearGradient(centers[0], NODE_Y, centers[centers.length - 1], NODE_Y);
    track.addColorStop(0, "#8d572b");
    track.addColorStop(0.5, "#f1bd6b");
    track.addColorStop(1, "#8d572b");
    context.beginPath();
    context.moveTo(centers[0], NODE_Y);
    context.lineTo(centers[centers.length - 1], NODE_Y);
    context.strokeStyle = "rgba(9, 8, 7, 0.94)";
    context.lineWidth = 13;
    context.lineCap = "round";
    context.stroke();
    context.beginPath();
    context.moveTo(centers[0], NODE_Y);
    context.lineTo(centers[centers.length - 1], NODE_Y);
    context.strokeStyle = track;
    context.lineWidth = 4;
    context.shadowColor = "rgba(244, 170, 72, 0.78)";
    context.shadowBlur = 12;
    context.stroke();
    context.shadowBlur = 0;

    drawConveyorArrows(centers);

    const labelOffset = NODE_LABELS.length - centers.length;
    centers.forEach((x, index) => {
      const selected = index === state.selectedNode && state.result !== "correct";
      const hovered = index === state.hoveredNode && state.result !== "correct";
      const highlighted = selected || hovered;
      const held = (state.keyboardDragging && selected) || state.draggingNode === index;
      const digit = state.digits[index];
      const column = columns[index];
      const balanceColor = column.balanced ? "#79dfa0" : "#f18478";
      const centerGlow = context.createRadialGradient(x, NODE_Y, 5, x, NODE_Y, NODE_RADIUS);
      centerGlow.addColorStop(0, column.balanced
        ? (highlighted ? "rgba(54, 133, 79, 0.44)" : "rgba(42, 94, 59, 0.3)")
        : (highlighted ? "rgba(153, 57, 48, 0.46)" : "rgba(104, 43, 38, 0.32)"));
      centerGlow.addColorStop(0.72, "rgba(37, 27, 19, 0.98)");
      centerGlow.addColorStop(1, "rgba(17, 14, 12, 0.99)");

      context.beginPath();
      context.arc(x, NODE_Y, NODE_RADIUS, 0, Math.PI * 2);
      context.fillStyle = centerGlow;
      if (selected) {
        context.shadowColor = "rgba(244, 173, 74, 0.64)";
        context.shadowBlur = 20;
      }
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = column.balanced ? "rgba(121, 223, 160, 0.92)" : "rgba(241, 132, 120, 0.92)";
      context.lineWidth = highlighted ? 2.5 : 2;
      context.stroke();

      if (highlighted) {
        context.beginPath();
        context.arc(x, NODE_Y, NODE_RADIUS + 4, 0, Math.PI * 2);
        context.setLineDash(held ? [3, 3] : [1, 5]);
        context.strokeStyle = held ? "rgba(255, 222, 157, 0.92)" : "rgba(244, 186, 98, 0.56)";
        context.lineWidth = held ? 1.8 : 1;
        context.stroke();
        context.setLineDash([]);
      }

      context.beginPath();
      context.arc(x, NODE_Y, 39, 0, Math.PI * 2);
      context.strokeStyle = "rgba(245, 195, 119, 0.19)";
      context.lineWidth = 1;
      context.stroke();

      drawText(NODE_LABELS[labelOffset + index], x, 266,
        "8px 'DM Mono', monospace", highlighted ? "#f5c779" : "#b29a7a");
      drawText(`REQ ${column.requiredDigit}`, x, 280,
        "7px 'DM Mono', monospace", "#d9bd8f");
      drawText(String(digit), x, NODE_Y + 1,
        "30px 'DM Mono', monospace", balanceColor);
      drawText(`A ${column.digit}×${column.weight}=${column.actual}`,
        x, 414, "7px 'DM Mono', monospace", balanceColor);
      drawText(`T ${column.requiredDigit}×${column.weight}=${column.required}`,
        x, 425, "7px 'DM Mono', monospace", "#dec397");
      const balanceLabel = column.balanced ? "BALANCED" : `OFF BY ${column.difference > 0 ? "+" : ""}${column.difference}`;
      drawText(balanceLabel, x, 436, "7px 'DM Mono', monospace", balanceColor);

      for (let bead = 0; bead < BEAD_COUNT; bead += 1) {
        const angle = START_ANGLE + bead * Math.PI * 2 / BEAD_COUNT;
        const beadX = x + Math.cos(angle) * COUNTER_RING_RADIUS;
        const beadY = NODE_Y + Math.sin(angle) * COUNTER_RING_RADIUS;
        const active = bead < digit;
        const beadSprite = active ? activeCounterBeadSprite : inactiveCounterBeadSprite;
        if (beadSprite !== null) {
          context.drawImage(beadSprite, beadX - beadSprite.width / 2, beadY - beadSprite.height / 2);
        } else {
          context.beginPath();
          context.arc(beadX, beadY, COUNTER_BEAD_RADIUS, 0, Math.PI * 2);
          context.fillStyle = active ? "#f6bd63" : "#493825";
          context.fill();
        }
      }

      context.beginPath();
      context.arc(x, NODE_Y, TRACK_RADIUS, 0, Math.PI * 2);
      context.strokeStyle = "rgba(9, 8, 7, 0.94)";
      context.lineWidth = 11;
      context.stroke();
      context.beginPath();
      context.arc(x, NODE_Y, TRACK_RADIUS, 0, Math.PI * 2);
      context.strokeStyle = column.balanced
        ? "rgba(121, 223, 160, 0.8)"
        : "rgba(241, 132, 120, 0.8)";
      context.lineWidth = 2;
      context.stroke();

      for (let slot = 0; slot < TRACK_SLOT_COUNT; slot += 1) {
        const angle = slotAngle(slot);
        context.beginPath();
        context.moveTo(x + Math.cos(angle) * (TRACK_RADIUS - 5),
          NODE_Y + Math.sin(angle) * (TRACK_RADIUS - 5));
        context.lineTo(x + Math.cos(angle) * (TRACK_RADIUS + 5),
          NODE_Y + Math.sin(angle) * (TRACK_RADIUS + 5));
        context.strokeStyle = "rgba(255, 219, 157, 0.38)";
        context.lineWidth = 1.2;
        context.stroke();
      }

      const sliderAngle = state.sliderAngles[index];
      const sliderX = x + Math.cos(sliderAngle) * TRACK_RADIUS;
      const sliderY = NODE_Y + Math.sin(sliderAngle) * TRACK_RADIUS;
      const sliderRadius = SLIDER_BEAD_RADIUS + (held ? 2 : 0);
      const sliderResin = context.createRadialGradient(
        sliderX - 3, sliderY - 4, 1, sliderX, sliderY, sliderRadius + 2
      );
      sliderResin.addColorStop(0, "#fff3c9");
      sliderResin.addColorStop(0.3, highlighted ? "#ffd078" : "#f0b45b");
      sliderResin.addColorStop(1, "#a95320");
      context.beginPath();
      context.arc(sliderX, sliderY, sliderRadius, 0, Math.PI * 2);
      context.fillStyle = sliderResin;
      context.shadowColor = "rgba(250, 159, 53, 0.86)";
      context.shadowBlur = highlighted ? 15 : 9;
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(255, 232, 183, 0.92)";
      context.lineWidth = 1.2;
      context.stroke();

      context.beginPath();
      context.arc(x, NODE_Y, 2, 0, Math.PI * 2);
      context.fillStyle = "#ffe0a2";
      context.fill();
    });

    context.restore();
    const actualTerms = columns.map((column) => column.actual);
    const requiredTerms = columns.map((column) => column.required);
    drawText("ACTUAL SUM / TARGET SUM", 480, 472, "8px 'DM Mono', monospace", "#b79460");
    drawText(`${String(actualTotal).padStart(state.digits.length, "0")} / ${String(state.answer).padStart(state.digits.length, "0")}`,
      480, 491, "20px 'DM Mono', monospace", totalColor);
    drawText(`ACT ${actualTerms.join(" + ")} = ${actualTotal}`,
      480, 510, "9px 'DM Mono', monospace", "#e7c99b");
    drawText(`REQ ${requiredTerms.join(" + ")} = ${state.answer}`,
      480, 524, "9px 'DM Mono', monospace", "#c5a873");
    drawText("GREEN = BALANCED  ·  RED = ADJUST THIS COLUMN",
      480, 545, "8px 'DM Mono', monospace", "#ab9270");
    drawText("Drag the outer resin bead · inner counters show the digit · ↑ ↓ slide one slot",
      480, 566, "9px 'DM Sans', sans-serif", "#a49177");
  }

  function drawConveyorArrows(centers) {
    const time = performance.now();
    for (let edge = 0; edge < state.conveyorDirections.length; edge += 1) {
      if (state.level === 1) {
        context.save();
        context.translate((centers[edge] + centers[edge + 1]) / 2, NODE_Y);
        drawConveyorArrow(true);
        context.restore();
        continue;
      }

      const animation = state.conveyorAnimations[edge];
      let direction = state.conveyorDirections[edge];
      if (animation) {
        const progress = clamp((time - animation.startedAt) / 520, 0, 1);
        const eased = progress * progress * (3 - 2 * progress);
        const angle = animation.startAngle + animation.delta * eased;
        direction = progress < 1 ? 0 : animation.to;
        if (progress < 1) {
          context.save();
          context.translate((centers[edge] + centers[edge + 1]) / 2, NODE_Y);
          context.rotate(angle);
          drawConveyorArrow(false);
          context.restore();
          continue;
        }
        state.conveyorAnimations[edge] = null;
      }

      context.save();
      context.translate((centers[edge] + centers[edge + 1]) / 2, NODE_Y);
      if (direction === -1) context.rotate(Math.PI);
      drawConveyorArrow(false);
      context.restore();
    }
  }

  function drawConveyorArrow(bidirectional) {
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.fillStyle = "rgba(34, 24, 16, 0.96)";
    context.fill();
    context.strokeStyle = "rgba(255, 215, 143, 0.78)";
    context.lineWidth = 1;
    context.stroke();

    context.beginPath();
    if (bidirectional) {
      context.moveTo(-5, -2);
      context.lineTo(4, -2);
      context.lineTo(1, -4);
      context.moveTo(4, -2);
      context.lineTo(1, 0);
      context.moveTo(5, 2);
      context.lineTo(-4, 2);
      context.lineTo(-1, 0);
      context.moveTo(-4, 2);
      context.lineTo(-1, 4);
    } else {
      context.moveTo(-5, 0);
      context.lineTo(4, 0);
      context.lineTo(1, -3);
      context.moveTo(4, 0);
      context.lineTo(1, 3);
    }
    context.strokeStyle = "#ffe0a2";
    context.lineWidth = 1.7;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();
  }

  function draw(time) {
    if (!context) return;
    updateTimer();
    if (state.round > 0 && state.result === "playing" && isAnswerBalanced()) {
      completeVictory();
    }
    const frameTime = time === undefined ? performance.now() : time;
    updateResinDrip(frameTime);
    renderGameplayHud();
    context.clearRect(0, 0, WIDTH, HEIGHT);
    drawCachedCavernBackdrop();

    drawText("SOLVE THE EQUATION", 480, 42, "9px 'DM Mono', monospace", "#9d917e");
    drawText(state.equation, 480, 91, "36px 'Playfair Display', Georgia, serif", "#f0e5d2");

    let message = "Set your answer on the abacus below";
    let messageColor = "#b0a596";
    if (state.result === "correct") {
      message = "Beautifully done. Ready for another?";
      messageColor = "#e9b65f";
    } else if (state.result === "incorrect") {
      message = "Not quite. Shift the beads and try again.";
      messageColor = "#dc9a69";
    }
    drawText(message, 480, 139, "11px 'DM Sans', sans-serif", messageColor);

    if (state.result === "correct") {
      drawText(`+${100 + Math.min(state.streak - 1, 10) * 10} POINTS`,
        480, 169, "8px 'DM Mono', monospace", "#d9a353");
    }

    drawSpecialEvent(frameTime);
    updateSliderPositions();
    drawAbacus();
    drawResinDrip(frameTime);
    drawAtmosphericParticles(frameTime);
  }

  function drawResinDrip(time) {
    const drip = state.resinDrip;
    if (drip === null) return;

    const x = nodeCenters()[drip.node] + Math.cos(slotAngle(drip.slot)) * TRACK_RADIUS;
    const targetY = NODE_Y + Math.sin(slotAngle(drip.slot)) * TRACK_RADIUS;
    const pulse = 0.5 + (Math.sin(time * 0.012) + 1) * 2;
    context.save();
    context.globalCompositeOperation = "lighter";

    context.beginPath();
    context.arc(x, targetY, 12 + pulse, 0, Math.PI * 2);
    context.strokeStyle = "rgba(255, 119, 75, 0.9)";
    context.lineWidth = 2;
    context.shadowColor = "rgba(255, 86, 54, 0.95)";
    context.shadowBlur = 14;
    context.stroke();
    context.shadowBlur = 0;

    if (drip.phase === "falling") {
      const progress = clamp((time - drip.startedAt) / RESIN_WARNING_MS, 0, 1);
      const dropY = -8 + (targetY + 8) * progress;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, dropY - 5);
      context.strokeStyle = "rgba(255, 151, 87, 0.55)";
      context.lineWidth = 2;
      context.shadowColor = "rgba(255, 119, 58, 0.9)";
      context.shadowBlur = 9;
      context.stroke();
      context.shadowBlur = 0;

      context.beginPath();
      context.ellipse(x, dropY, 5, 8, 0, 0, Math.PI * 2);
      const resin = context.createRadialGradient(x - 2, dropY - 3, 1, x, dropY, 9);
      resin.addColorStop(0, "#fff0b0");
      resin.addColorStop(0.45, "#ffb14f");
      resin.addColorStop(1, "#e65b35");
      context.fillStyle = resin;
      context.shadowColor = "#ff783f";
      context.shadowBlur = 15;
      context.fill();
    } else {
      context.beginPath();
      context.ellipse(x, targetY, 9, 7, 0.25, 0, Math.PI * 2);
      const resin = context.createRadialGradient(x - 3, targetY - 3, 1, x, targetY, 12);
      resin.addColorStop(0, "#ffe6a2");
      resin.addColorStop(0.48, "#e89a43");
      resin.addColorStop(1, "#9d3e2b");
      context.fillStyle = resin;
      context.shadowColor = "#ff7146";
      context.shadowBlur = 12;
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(255, 226, 172, 0.95)";
      context.lineWidth = 1;
      context.stroke();
      context.beginPath();
      context.moveTo(x - 3, targetY - 2);
      context.lineTo(x + 3, targetY + 2);
      context.moveTo(x + 3, targetY - 2);
      context.lineTo(x - 3, targetY + 2);
      context.strokeStyle = "rgba(80, 31, 22, 0.9)";
      context.lineWidth = 1.5;
      context.stroke();
    }

    context.restore();
  }

  function drawSpecialEvent(time) {
    const remaining = state.specialEventUntil - time;
    if (remaining <= 0) {
      state.specialEventUntil = 0;
      return;
    }

    context.save();
    context.globalAlpha = Math.min(1, remaining / 350);
    roundedRect(340, 174, 280, 38, 12);
    context.fillStyle = "rgba(102, 59, 25, 0.9)";
    context.shadowColor = "rgba(255, 174, 69, 0.9)";
    context.shadowBlur = 18;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(255, 215, 143, 0.82)";
    context.lineWidth = 1;
    context.stroke();
    drawText("ADJACENT CONVEYORS REVERSED", 480, 185, "10px 'DM Mono', monospace", "#ffe4ad");
    drawText("+25 BONUS  ·  +5 SEC", 480, 200, "8px 'DM Mono', monospace", "#f0c67f");
    context.restore();
  }

  function updateSliderPositions() {
    state.sliderAngles.forEach((angle, node) => {
      if (node === state.draggingNode) return;
      const target = slotAngle(state.digits[node]);
      const circle = Math.PI * 2;
      const delta = ((target - angle + Math.PI) % circle + circle) % circle - Math.PI;
      state.sliderAngles[node] = Math.abs(delta) < 0.01 ? target : angle + delta * 0.28;
    });
  }

  function animate(time) {
    if (time - lastFrameTime >= FRAME_INTERVAL) {
      draw(time);
      lastFrameTime = time;
    }
    if (!reducedMotion) window.requestAnimationFrame(animate);
  }

  function canvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * HEIGHT / bounds.height
    };
  }

  function nodeAtPoint(point) {
    if (point.y < NODE_Y - NODE_RADIUS - 16 || point.y > NODE_Y + NODE_RADIUS + 16) return null;
    const centers = nodeCenters();
    const node = centers.reduce((closest, x, index) =>
      Math.abs(x - point.x) < Math.abs(centers[closest] - point.x) ? index : closest, 0);
    const dx = point.x - centers[node];
    const dy = point.y - NODE_Y;
    if (Math.hypot(dx, dy) > NODE_RADIUS + 14) return null;
    return { node, centerX: centers[node], dx, dy, distance: Math.hypot(dx, dy) };
  }

  function updateHover(point) {
    const hit = nodeAtPoint(point);
    state.hoveredNode = hit ? hit.node : null;
    if (!hit) {
      canvas.style.cursor = "default";
    } else if (Math.abs(hit.distance - TRACK_RADIUS) <= SLIDER_BEAD_RADIUS + 7) {
      canvas.style.cursor = "grab";
    } else {
      canvas.style.cursor = "pointer";
    }
    return hit;
  }

  function updateDraggedSlider(node, point) {
    if (updateTimer()) {
      draw();
      return;
    }
    if (state.result === "correct" || state.result === "gameover") return;
    const centerX = nodeCenters()[node];
    const angle = Math.atan2(point.y - NODE_Y, point.x - centerX);
    const nextValue = valueAtTrackAngle(angle);
    if (isResinSlotBlocked(node, nextValue)) {
      state.dragBlocked = true;
      state.sliderAngles[node] = slotAngle(state.digits[node]);
      announceBlockedResin(node, nextValue);
      draw();
      return;
    }
    if (nextValue !== state.digits[node]) clearIncorrectFeedback();
    state.dragBlocked = false;
    state.selectedNode = node;
    state.sliderAngles[node] = angle;
    if (nextValue !== state.digits[node]) state.dragMoved = true;
    state.digits[node] = nextValue;
    draw();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (updateTimer()) {
      draw();
      return;
    }
    if (state.result === "gameover") return;
    const point = canvasPoint(event);
    const hit = updateHover(point);
    if (!hit) {
      draw();
      return;
    }

    canvas.focus({ preventScroll: true });
    state.selectedNode = hit.node;
    state.keyboardDragging = false;

    if (state.result === "correct") {
      draw();
      return;
    }

    if (hit.distance >= TRACK_RADIUS - 10 && hit.distance <= TRACK_RADIUS + 10) {
      state.draggingNode = hit.node;
      state.dragMoved = false;
      state.dragBlocked = false;
      canvas.style.cursor = "grabbing";
      canvas.setPointerCapture(event.pointerId);
      updateDraggedSlider(hit.node, point);
    } else if (Math.abs(hit.distance - COUNTER_RING_RADIUS) <= COUNTER_BEAD_RADIUS + 5) {
      let angle = Math.atan2(hit.dy, hit.dx) - START_ANGLE;
      if (angle < 0) angle += Math.PI * 2;
      const bead = Math.round(angle / (Math.PI * 2 / BEAD_COUNT)) % BEAD_COUNT;
      setDigitValue(hit.node, event.shiftKey ? bead : bead + 1);
    } else {
      setDigit(hit.node, event.shiftKey ? -1 : 1);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const point = canvasPoint(event);
    if (state.draggingNode !== null) {
      event.preventDefault();
      canvas.style.cursor = "grabbing";
      updateDraggedSlider(state.draggingNode, point);
      return;
    }

    const previousHover = state.hoveredNode;
    updateHover(point);
    if (previousHover !== state.hoveredNode) draw();
  });

  function endSliderDrag(event) {
    if (state.draggingNode === null) return;
    const node = state.draggingNode;
    if (updateTimer()) {
      draw();
      return;
    }
    state.draggingNode = null;
    if (reducedMotion) state.sliderAngles[node] = slotAngle(state.digits[node]);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    const moved = state.dragMoved;
    const blocked = state.dragBlocked;
    state.dragMoved = false;
    state.dragBlocked = false;
    if (blocked && state.resinDrip !== null) {
      const surge = moved && registerActivation(node);
      if (!surge) announceBlockedResin(node, state.resinDrip.slot);
    } else if (!moved || !registerActivation(node)) {
      announceNodeValue(node);
    }
    updateHover(canvasPoint(event));
    draw();
  }

  canvas.addEventListener("pointerup", endSliderDrag);
  canvas.addEventListener("pointercancel", endSliderDrag);
  canvas.addEventListener("lostpointercapture", endSliderDrag);
  canvas.addEventListener("pointerleave", () => {
    if (state.draggingNode !== null || state.hoveredNode === null) return;
    state.hoveredNode = null;
    canvas.style.cursor = "default";
    draw();
  });

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("keydown", (event) => {
    if (updateTimer()) {
      draw();
      return;
    }
    if (state.result === "gameover") return;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      if (state.keyboardDragging) {
        setDigit(state.selectedNode, direction);
      } else if (state.level === 1) {
        const nextNode = state.selectedNode + direction;
        if (nextNode < 0 || nextNode >= state.digits.length) {
          liveStatus.textContent = `There is no node ${direction > 0 ? "to the right" : "to the left"}.`;
        } else {
          state.selectedNode = nextNode;
          state.hoveredNode = null;
          canvas.style.cursor = "default";
          announceNodeValue(state.selectedNode);
          draw();
        }
      } else {
        const edge = direction > 0 ? state.selectedNode : state.selectedNode - 1;
        if (edge < 0 || edge >= state.conveyorDirections.length ||
            state.conveyorDirections[edge] !== direction) {
          const travelDirection = direction > 0 ? "right" : "left";
          liveStatus.textContent = edge < 0 || edge >= state.conveyorDirections.length
            ? `There is no conveyor leading ${travelDirection} from the ${nodeLabel(state.selectedNode)} node. Select another node with the mouse.`
            : `The adjacent conveyor points ${state.conveyorDirections[edge] > 0 ? "right" : "left"} and blocks travel ${travelDirection} from the ${nodeLabel(state.selectedNode)} node. Select another node with the mouse.`;
        } else {
          state.selectedNode += direction;
          state.hoveredNode = null;
          canvas.style.cursor = "default";
          announceNodeValue(state.selectedNode);
          draw();
        }
      }
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setDigit(state.selectedNode, event.key === "ArrowUp" ? 1 : -1);
    } else if (event.key === " ") {
      event.preventDefault();
      if (state.result === "correct") return;
      state.keyboardDragging = !state.keyboardDragging;
      liveStatus.textContent = state.keyboardDragging
        ? `Picked up the ${nodeLabel(state.selectedNode)} bead. Use arrow keys to move it; press Space to release. Column sum: ${columnSumExpression()}.`
        : `${nodeLabel(state.selectedNode)} bead released. ${columnSumExpression()}.`;
      draw();
    } else if (event.key === "Escape" && state.keyboardDragging) {
      event.preventDefault();
      state.keyboardDragging = false;
      liveStatus.textContent = `${nodeLabel(state.selectedNode)} bead released. ${columnSumExpression()}.`;
      draw();
    } else if (event.key === "Home") {
      event.preventDefault();
      setDigitValue(state.selectedNode, 0);
    } else if (event.key === "End") {
      event.preventDefault();
      setDigitValue(state.selectedNode, 9);
    } else if (event.key === "Enter") {
      event.preventDefault();
      checkAnswer();
    }
  });

  checkButton.addEventListener("click", checkAnswer);
  newRoundButton.addEventListener("click", startRound);
  document.querySelector(".brand").addEventListener("click", (event) => {
    event.preventDefault();
    showLevelSelect();
  });
  soundToggle.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    renderSoundToggle();
    if (soundEnabled) prepareAudio();
  });
  gameResultNextButton.addEventListener("click", continueAfterResult);
  gameResultRestartButton.addEventListener("click", startRound);
  openLevelSelectButton.addEventListener("click", showLevelSelect);
  closeLevelSelectButton.addEventListener("click", hideLevelSelect);
  level1Button.addEventListener("click", () => selectLevel(1));
  level2Button.addEventListener("click", () => selectLevel(2));
  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "r" || event.repeat || event.altKey ||
        event.ctrlKey || event.metaKey || state.round === 0 ||
        !levelSelectOverlay.hidden || !gameCard.contains(event.target)) return;
    event.preventDefault();
    startRound();
  });
  gameResultOverlay.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focusableButtons = [gameResultNextButton, gameResultRestartButton]
      .filter((button) => !button.hidden && !button.disabled);
    if (focusableButtons.length === 0) return;
    const firstButton = focusableButtons[0];
    const lastButton = focusableButtons[focusableButtons.length - 1];
    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  });
  levelSelectOverlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      hideLevelSelect();
      return;
    }
    if (event.key !== "Tab") return;
    const focusableButtons = [closeLevelSelectButton, level1Button, level2Button]
      .filter((button) => !button.hidden && !button.disabled);
    const firstButton = focusableButtons[0];
    const lastButton = focusableButtons[focusableButtons.length - 1];
    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  });
  window.addEventListener("resize", resizeCanvas);
  renderSoundToggle();
  renderTimer();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) draw();
  });

  resizeCanvas();
  showLevelSelect();
  if (!reducedMotion) window.requestAnimationFrame(animate);
  else window.setInterval(() => {
    const expired = updateTimer();
    const time = performance.now();
    const resinActive = state.level === 2 &&
      (state.resinDrip !== null || time >= state.nextResinDripAt);
    if (expired || state.specialEventUntil > 0 || resinActive) draw(time);
  }, 250);
})();
