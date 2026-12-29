"use strict";

(() => {
  const container = document.getElementById("gameContainer");
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const overlay = document.getElementById("overlay");
  const startButton = document.getElementById("startButton");
  const howToButton = document.getElementById("howToButton");
  const settingsButton = document.getElementById("settingsButton");
  const exitButton = document.getElementById("exitButton");
  const howToModal = document.getElementById("howToModal");
  const settingsModal = document.getElementById("settingsModal");
  const exitModal = document.getElementById("exitModal");
  const settingSound = document.getElementById("settingSound");
  const settingGlow = document.getElementById("settingGlow");
  const settingSpeed = document.getElementById("settingSpeed");
  const speedValueLabel = document.getElementById("speedValueLabel");
  const settingDifficulty = document.getElementById("settingDifficulty");
  const rotationControls = document.getElementById("rotationControls");
  const rotateLeftBtn = document.getElementById("rotateLeftBtn");
  const rotateRightBtn = document.getElementById("rotateRightBtn");

  const scoreValue = document.getElementById("scoreValue");
  const oresValue = document.getElementById("oresValue");
  const livesValue = document.getElementById("livesValue");
  const timerValue = document.getElementById("timerValue");
  const timerCard = timerValue.closest(".hud-timer");
  const levelValue = document.getElementById("levelValue");
  const alertBadge = document.getElementById("alertBadge");
  const alertValue = document.getElementById("alertValue");
  const noiseFill = document.getElementById("noiseFill");
  const bestValue = document.getElementById("bestValue");

  // Reference design size used to compute a consistent scale on desktop & mobile
  const DESIGN_SIZE = 720;

  // Responsive viewport & HiDPI state
  const view = {
    width: 0,
    height: 0,
    dpr: 1,
    minDim: 0,
    scale: 1,
    isMobile: false,
    centerX: 0,
    centerY: 0,
    radius: 0,
  };

  // Ambient underwater scene collections
  const PARTICLES = [];
  const PARTICLE_COUNT = 68;
  const PLANTS = [];
  const CORALS = [];
  const ROCKS = [];

  // Collectible ore definitions (3 unique types)
  const ORE_TYPES = {
    aether: {
      name: "Aether Shard",
      color: "#2dd4bf",
      core: "#ccfbf1",
      glow: "rgba(45, 212, 191, 0.75)",
      points: 10,
      size: 10,
      speed: 0.45,
    },
    coral: {
      name: "Coral Amber",
      color: "#ff6f61",
      core: "#ffedd5",
      glow: "rgba(255, 111, 97, 0.8)",
      points: 25,
      size: 11.5,
      speed: -0.62,
    },
    abyssal: {
      name: "Abyssal Prism",
      color: "#c084fc",
      core: "#f5f3ff",
      glow: "rgba(192, 132, 252, 0.88)",
      points: 50,
      size: 13,
      speed: 0.88,
    },
  };

  const ORES = [];

  // Outer collector ring segments (one per ore type)
  const COLLECTORS = [
    { type: "aether", centerAngle: -Math.PI / 2, halfSpan: 0.44, flash: 0, flashType: "accept" },
    { type: "coral", centerAngle: Math.PI / 6, halfSpan: 0.44, flash: 0, flashType: "accept" },
    { type: "abyssal", centerAngle: (5 * Math.PI) / 6, halfSpan: 0.44, flash: 0, flashType: "accept" },
  ];

  // Floating feedback popups (e.g. "+25", "REJECTED")
  const FEEDBACKS = [];

  // Rotating obstacle bumpers inside the centrifuge ring lanes
  const OBSTACLES = [
    { laneRatio: 0.94, angle: 1.55, speed: -0.35, radius: 13 },
    { laneRatio: 0.76, angle: 3.9, speed: 0.48, radius: 14 },
    { laneRatio: 0.56, angle: 5.4, speed: -0.58, radius: 12 },
  ];

  // Short-lived collision spark particles
  const SPARKS = [];

  // Animated underwater tide barriers that periodically open and close
  const TIDE_BARRIERS = [
    { centerAngle: -Math.PI / 2, halfSpan: 0.38, cycleSpeed: 0.85, phase: 0, openness: 1 },
    { centerAngle: Math.PI / 6, halfSpan: 0.38, cycleSpeed: 0.92, phase: 2.1, openness: 1 },
    { centerAngle: (5 * Math.PI) / 6, halfSpan: 0.38, cycleSpeed: 0.78, phase: 4.2, openness: 1 },
  ];

  // Sound-sensitive sentries patrolling the central walkway
  const SENTRIES = [
    { walkwayRatio: 0.46, angle: 0.2, patrolSpeed: 0.55, dir: 1, alertLevel: 0, targetAngle: null },
    { walkwayRatio: 0.46, angle: Math.PI + 0.2, patrolSpeed: 0.48, dir: -1, alertLevel: 0, targetAngle: null },
  ];

  // Expanding sound ripples that alert nearby sentries
  const NOISE_RIPPLES = [];

  // Smooth player-controlled centrifuge rotation state
  const centrifuge = {
    rotation: 0,
    angularVel: 0,
    accel: 6.5,
    maxBaseSpeed: 2.2,
    friction: 0.91,
  };

  // Input state (keyboard + touch/mouse buttons)
  const input = {
    left: false,
    right: false,
  };

  const MAX_MISTAKES = 3;

  // Game state
  const state = {
    running: false,
    score: 0,
    ores: 0,
    mistakes: 0,
    detectionCooldown: 0,
    level: 1,
    elapsed: 0,
    timeLeft: 60,
    noise: 0, // 0..100
    guardStatus: "idle", // "idle" | "suspicious" | "alert"
    best: Number(localStorage.getItem("coralCentrifugeBest") || 0),
    time: 0,
    lastFrameTime: 0,
  };

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function setGuardStatus(status) {
    state.guardStatus = status;
    alertBadge.classList.remove("status-idle", "status-suspicious", "status-alert", "status-clear", "status-caution");
    alertBadge.classList.add(`status-${status}`);
    alertValue.textContent = status.toUpperCase();
  }

  function updateTimerUI() {
    timerValue.textContent = formatTime(Math.ceil(state.timeLeft));
    timerCard.classList.remove("timer-warning", "timer-critical");
    if (state.timeLeft <= 10) {
      timerCard.classList.add("timer-critical");
    } else if (state.timeLeft <= 20) {
      timerCard.classList.add("timer-warning");
    }
  }

  function updateHUD() {
    scoreValue.textContent = String(state.score);
    oresValue.textContent = String(state.ores);
    const left = Math.max(0, MAX_MISTAKES - state.mistakes);
    livesValue.textContent = "●".repeat(left) + "○".repeat(MAX_MISTAKES - left);
    levelValue.textContent = String(state.level);
    updateTimerUI();
    bestValue.textContent = String(state.best);
  }

  function registerMistake(reason, x = view.centerX, y = view.centerY) {
    if (!state.running) return;
    state.mistakes += 1;
    updateHUD();
    spawnFeedback(x, y, reason, "#f87171");
    if (state.mistakes >= MAX_MISTAKES) {
      state.running = false;
      rotationControls.classList.add("hidden");
      spawnFeedback(view.centerX, view.centerY, "GAME OVER", "#f87171");
      overlay.classList.remove("hidden");
    }
  }

  updateHUD();
  setGuardStatus("idle");

  /**
   * Initialize procedural reef environment elements using normalized coordinates
   * so they adapt cleanly across desktop and mobile aspect ratios.
   */
  function initEnvironment() {
    // 1. Particles: drifting plankton, rising bubbles, and glowing bioluminescent spores
    PARTICLES.length = 0;
    const sporeColors = [
      "rgba(45, 212, 191,",   // bioluminescent teal
      "rgba(255, 111, 97,",   // coral glow
      "rgba(96, 165, 250,",   // deep azure
      "rgba(192, 132, 252,",  // anemone violet
    ];

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const isBubble = i % 7 === 0;
      const isSpore = !isBubble && i % 4 === 0;
      PARTICLES.push({
        x: Math.random(),
        y: Math.random(),
        r: isBubble
          ? 1.6 + Math.random() * 2.8
          : isSpore
          ? 1.8 + Math.random() * 2.6
          : 0.7 + Math.random() * 1.4,
        speedY: isBubble
          ? 0.025 + Math.random() * 0.035
          : isSpore
          ? 0.008 + Math.random() * 0.016
          : 0.004 + Math.random() * 0.01,
        driftPhase: Math.random() * Math.PI * 2,
        driftSpeed: 0.45 + Math.random() * 0.9,
        driftAmp: isBubble ? 0.008 : isSpore ? 0.01 : 0.004,
        alpha: isBubble
          ? 0.14 + Math.random() * 0.18
          : isSpore
          ? 0.45 + Math.random() * 0.45
          : 0.08 + Math.random() * 0.18,
        pulsePhase: Math.random() * Math.PI * 2,
        pulseSpeed: 1.5 + Math.random() * 2.5,
        colorPrefix: sporeColors[i % sporeColors.length],
        isBubble,
        isSpore,
      });
    }

    // 2. Layered rocks framing the seabed
    ROCKS.length = 0;
    const rockDefs = [
      // Distant dark reef rocks (layer 0)
      { x: 0.06, w: 0.18, h: 0.12, layer: 0, shade: "#041624" },
      { x: 0.28, w: 0.16, h: 0.09, layer: 0, shade: "#051b2c" },
      { x: 0.56, w: 0.2, h: 0.11, layer: 0, shade: "#041827" },
      { x: 0.84, w: 0.22, h: 0.14, layer: 0, shade: "#041624" },
      // Foreground reef boulders (layer 1)
      { x: -0.02, w: 0.18, h: 0.14, layer: 1, shade: "#062033", rim: "rgba(45, 212, 191, 0.22)" },
      { x: 0.17, w: 0.12, h: 0.07, layer: 1, shade: "#072438", rim: "rgba(56, 189, 248, 0.16)" },
      { x: 0.78, w: 0.14, h: 0.08, layer: 1, shade: "#072438", rim: "rgba(255, 111, 97, 0.18)" },
      { x: 0.94, w: 0.2, h: 0.15, layer: 1, shade: "#062033", rim: "rgba(45, 212, 191, 0.24)" },
    ];
    ROCKS.push(...rockDefs);

    // 3. Glowing swaying underwater plants / kelp
    PLANTS.length = 0;
    const plantDefs = [
      { x: 0.04, height: 0.28, width: 10, color: "#14b8a6", glow: "rgba(45, 212, 191, 0.55)", phase: 0.2 },
      { x: 0.08, height: 0.21, width: 7, color: "#06b6d4", glow: "rgba(34, 211, 238, 0.5)", phase: 1.4 },
      { x: 0.13, height: 0.16, width: 6, color: "#2dd4bf", glow: "rgba(45, 212, 191, 0.45)", phase: 2.3 },
      { x: 0.24, height: 0.13, width: 6, color: "#34d399", glow: "rgba(52, 211, 153, 0.4)", phase: 3.1 },
      { x: 0.74, height: 0.14, width: 6, color: "#2dd4bf", glow: "rgba(45, 212, 191, 0.45)", phase: 0.9 },
      { x: 0.86, height: 0.22, width: 8, color: "#38bdf8", glow: "rgba(56, 189, 248, 0.5)", phase: 2.7 },
      { x: 0.91, height: 0.3, width: 10, color: "#14b8a6", glow: "rgba(45, 212, 191, 0.55)", phase: 1.8 },
      { x: 0.96, height: 0.2, width: 7, color: "#a78bfa", glow: "rgba(167, 139, 250, 0.5)", phase: 4.0 },
    ];
    PLANTS.push(...plantDefs);

    // 4. Stylized branching corals and glowing anemones
    CORALS.length = 0;
    const coralDefs = [
      { x: 0.11, size: 1.0, type: "branch", color: "#ff6f61", glow: "rgba(255, 111, 97, 0.55)", phase: 0.4 },
      { x: 0.2, size: 0.78, type: "anemone", color: "#e879f9", glow: "rgba(232, 121, 249, 0.5)", phase: 1.6 },
      { x: 0.33, size: 0.65, type: "branch", color: "#fb923c", glow: "rgba(251, 146, 60, 0.45)", phase: 2.8 },
      { x: 0.68, size: 0.7, type: "anemone", color: "#2dd4bf", glow: "rgba(45, 212, 191, 0.5)", phase: 0.8 },
      { x: 0.8, size: 0.88, type: "branch", color: "#f472b6", glow: "rgba(244, 114, 182, 0.55)", phase: 2.1 },
      { x: 0.89, size: 0.95, type: "anemone", color: "#ff6f61", glow: "rgba(255, 111, 97, 0.55)", phase: 3.5 },
    ];
    CORALS.push(...coralDefs);
  }

  /**
   * Resize the full-screen canvas with HiDPI sharpness and responsive scaling.
   */
  function resizeCanvas() {
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    view.width = Math.max(1, rect.width);
    view.height = Math.max(1, rect.height);
    view.dpr = dpr;
    view.minDim = Math.min(view.width, view.height);
    view.isMobile = view.width < 768 || window.matchMedia("(pointer: coarse)").matches;
    view.scale = Math.max(0.55, Math.min(1.6, view.minDim / DESIGN_SIZE));
    view.centerX = view.width / 2;
    view.centerY = view.height / 2;
    view.radius = view.minDim * (view.isMobile ? 0.36 : 0.34);

    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;

    // All drawing operates in CSS pixel coordinates
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Physics constants for underwater ore motion
  const ORE_PHYSICS = {
    waterDrag: 0.96,      // Fluid damping on angular velocity
    radialDrag: 0.88,     // Fluid damping on radial velocity
    spinDrag: 0.985,      // Fluid damping on self-rotation
    laneSpring: 12.0,     // Gentle restoring force toward the ore's lane
    ringCoupling: 0.48,   // How strongly the centrifuge ring drags the ore
    centrifugalPush: 0.12 // Subtle outward drift from angular velocity
  };

  // Three progressive level configurations with unique ore arrangements
  const LEVELS = [
    {
      name: "Shallow Reef",
      timeLimit: 60,
      barrierSpeedMult: 0.85,
      obsSpeedMult: 0.85,
      sentrySpeedMult: 0.9,
      ores: [
        { type: "aether", lane: 0, angle: 0.4 },
        { type: "aether", lane: 0, angle: 3.1 },
        { type: "coral", lane: 1, angle: 1.4 },
        { type: "coral", lane: 1, angle: 4.5 },
        { type: "abyssal", lane: 2, angle: 0.9 },
        { type: "aether", lane: 2, angle: 3.8 },
      ],
    },
    {
      name: "Thermal Current",
      timeLimit: 75,
      barrierSpeedMult: 1.18,
      obsSpeedMult: 1.2,
      sentrySpeedMult: 1.15,
      ores: [
        { type: "aether", lane: 0, angle: 0.3 },
        { type: "coral", lane: 0, angle: 2.1 },
        { type: "aether", lane: 1, angle: 4.0 },
        { type: "coral", lane: 1, angle: 1.1 },
        { type: "abyssal", lane: 0, angle: 5.0 },
        { type: "coral", lane: 2, angle: 3.3 },
        { type: "abyssal", lane: 2, angle: 0.7 },
        { type: "abyssal", lane: 1, angle: 2.8 },
      ],
    },
    {
      name: "Abyssal Core",
      timeLimit: 90,
      barrierSpeedMult: 1.48,
      obsSpeedMult: 1.55,
      sentrySpeedMult: 1.42,
      ores: [
        { type: "aether", lane: 0, angle: 0.1 },
        { type: "coral", lane: 0, angle: 1.6 },
        { type: "abyssal", lane: 0, angle: 3.2 },
        { type: "coral", lane: 0, angle: 4.8 },
        { type: "aether", lane: 1, angle: 0.8 },
        { type: "abyssal", lane: 1, angle: 2.4 },
        { type: "coral", lane: 1, angle: 4.1 },
        { type: "abyssal", lane: 2, angle: 0.5 },
        { type: "abyssal", lane: 2, angle: 2.6 },
        { type: "coral", lane: 2, angle: 4.7 },
      ],
    },
  ];

  /**
   * Populate the centrifuge lanes with the current level's ore arrangement.
   */
  function spawnOres(levelNum = state.level) {
    ORES.length = 0;
    const laneRatios = [0.94, 0.76, 0.56];
    const lvl = LEVELS[Math.min(levelNum - 1, LEVELS.length - 1)];

    lvl.ores.forEach((item, i) => {
      const def = ORE_TYPES[item.type];
      const dir = item.lane % 2 === 0 ? 1 : -1;
      ORES.push({
        id: i,
        type: item.type,
        laneRatio: laneRatios[item.lane],
        radiusOffset: 0,
        radialVel: 0,
        angle: item.angle,
        angularVel: def.speed * dir * 0.6,
        targetSpeed: def.speed * dir,
        spin: i * 0.8,
        spinVel: (item.type === "abyssal" ? 1.8 : item.type === "coral" ? -0.9 : 1.1) * dir,
        bobPhase: i * 1.15,
        collected: false,
      });
    });
  }

  function addScore(points) {
    state.score += points;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("coralCentrifugeBest", String(state.best));
    }
    updateHUD();
  }

  function advanceLevelIfCleared() {
    if (!state.running) return;
    const remaining = ORES.some((o) => !o.collected);
    if (remaining) return;

    // Objective bonus for clearing the level
    const clearBonus = state.level * 100;
    const stealthBonus = state.noise < 50 ? 75 : 0;
    addScore(clearBonus + stealthBonus);

    if (state.level < LEVELS.length) {
      state.level += 1;
      state.timeLeft = LEVELS[state.level - 1].timeLimit;
      state.noise = Math.max(0, state.noise - 30);
      spawnOres(state.level);
      updateHUD();
      const label = stealthBonus > 0 ? `LEVEL ${state.level} (+${clearBonus + stealthBonus} STEALTH)` : `LEVEL ${state.level} (+${clearBonus})`;
      spawnFeedback(view.centerX, view.centerY - view.radius * 0.1, label, "#2dd4bf");
    } else {
      const victoryBonus = 250;
      addScore(victoryBonus);
      state.running = false;
      rotationControls.classList.add("hidden");
      spawnFeedback(view.centerX, view.centerY, `VICTORY! +${clearBonus + stealthBonus + victoryBonus}`, "#34d399");
      overlay.classList.remove("hidden");
    }
  }

  function updateCentrifuge(dt) {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speedMult = settings.rotationSpeed;
    const maxSpeed = centrifuge.maxBaseSpeed * speedMult;

    if (state.running && dir !== 0) {
      centrifuge.angularVel += dir * centrifuge.accel * speedMult * dt;
      centrifuge.angularVel = Math.max(-maxSpeed, Math.min(maxSpeed, centrifuge.angularVel));
    } else {
      const damp = Math.pow(centrifuge.friction, dt * 60);
      centrifuge.angularVel *= damp;
      if (Math.abs(centrifuge.angularVel) < 0.002) centrifuge.angularVel = 0;
    }

    centrifuge.rotation += centrifuge.angularVel * dt;
  }

  function spawnFeedback(x, y, text, color) {
    FEEDBACKS.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function spawnSparks(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 45 + Math.random() * 85;
      SPARKS.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  /**
   * Shortest signed angle difference between two angles in [-PI, PI].
   */
  function angleDiff(a, b) {
    let d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function emitNoise(x, y, strength, angle) {
    state.noise = Math.min(100, state.noise + strength * 28);
    NOISE_RIPPLES.push({
      x,
      y,
      r: 8 * view.scale,
      maxR: (65 + strength * 95) * view.scale,
      life: 0.65,
      maxLife: 0.65,
      strength,
    });

    for (const s of SENTRIES) {
      const distA = Math.abs(angleDiff(s.angle, angle));
      if (distA < 1.35 + strength * 0.6) {
        s.alertLevel = Math.min(1, s.alertLevel + strength * 0.65);
        s.targetAngle = angle;
      }
    }
  }

  /**
   * Eject the nearest orbiting ore outward toward the collector rings.
   */
  function ejectNearestOre() {
    if (!state.running) return;
    const candidate = ORES.find((o) => !o.collected && !o.ejecting);
    if (!candidate) return;
    candidate.ejecting = true;
    candidate.radialVel = 1.65;
    const ox = view.centerX + Math.cos(candidate.angle) * view.radius * (candidate.laneRatio + candidate.radiusOffset);
    const oy = view.centerY + Math.sin(candidate.angle) * view.radius * (candidate.laneRatio + candidate.radiusOffset);
    emitNoise(ox, oy, 0.75, candidate.angle);
  }

  /**
   * Simple AI update for sound-sensitive sentries patrolling the central walkway.
   */
  function updateSentries(dt) {
    // Increase noise meter when rotating the centrifuge too quickly
    const absVel = Math.abs(centrifuge.angularVel);
    if (state.running && absVel > 1.35) {
      state.noise = Math.min(100, state.noise + (absVel - 1.35) * 26 * dt);
    } else {
      state.noise = Math.max(0, state.noise - 18 * dt);
    }
    noiseFill.style.width = `${state.noise.toFixed(1)}%`;

    // High noise level passively nudges sentry alertness
    if (state.noise > 65) {
      for (const s of SENTRIES) {
        s.alertLevel = Math.min(1, s.alertLevel + dt * 0.25);
      }
    }

    // Decay and expand noise ripples
    for (let i = NOISE_RIPPLES.length - 1; i >= 0; i--) {
      const nr = NOISE_RIPPLES[i];
      nr.life -= dt;
      const progress = 1 - nr.life / nr.maxLife;
      nr.r = nr.maxR * progress;
      if (nr.life <= 0) NOISE_RIPPLES.splice(i, 1);
    }

    let maxAlert = 0;

    for (const s of SENTRIES) {
      // Smoothly decay alert level over time
      s.alertLevel = Math.max(0, s.alertLevel - dt * 0.28);

      if (s.alertLevel > 0.35 && s.targetAngle !== null) {
        // Investigate last heard sound angle
        const diff = angleDiff(s.targetAngle, s.angle);
        const step = Math.sign(diff) * Math.min(Math.abs(diff), (1.1 + s.alertLevel * 0.8) * dt);
        s.angle += step;
      } else {
        // Normal patrol along the central walkway
        s.angle += s.patrolSpeed * s.dir * dt;
        // Occasional gentle direction change for organic patrol feel
        if (Math.random() < 0.002) s.dir *= -1;
      }

      if (s.alertLevel > maxAlert) maxAlert = s.alertLevel;
    }

    if (state.detectionCooldown > 0) {
      state.detectionCooldown = Math.max(0, state.detectionCooldown - dt);
    }

    // React to noise meter thresholds (idle / suspicious / alert)
    const nextStatus =
      state.noise >= 70 || maxAlert >= 0.72
        ? "alert"
        : state.noise >= 35 || maxAlert >= 0.35
        ? "suspicious"
        : "idle";
    if (nextStatus !== state.guardStatus) {
      setGuardStatus(nextStatus);
    }

    // Penalize guard detection once per cooldown window
    if (state.running && state.guardStatus === "alert" && state.detectionCooldown <= 0) {
      state.detectionCooldown = 4.0;
      registerMistake("DETECTED!");
    }
  }

  /**
   * Integrate physics-based ore movement (velocity, rotation, friction, and collector checks).
   */
  function updateOres(dt) {
    const speedMult = state.running ? 1.0 : 0.42;
    const angDamp = Math.pow(ORE_PHYSICS.waterDrag, dt * 60);
    const radDamp = Math.pow(ORE_PHYSICS.radialDrag, dt * 60);
    const spinDamp = Math.pow(ORE_PHYSICS.spinDrag, dt * 60);

    // Decay collector flash timers
    for (const col of COLLECTORS) {
      if (col.flash > 0) col.flash = Math.max(0, col.flash - dt * 2.4);
    }

    // Update collision sparks
    for (let i = SPARKS.length - 1; i >= 0; i--) {
      const sp = SPARKS[i];
      sp.life -= dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= 0.92;
      sp.vy *= 0.92;
      if (sp.life <= 0) SPARKS.splice(i, 1);
    }

    // Rotate obstacles along their lanes (scaled by level difficulty)
    const lvl = LEVELS[Math.min(state.level - 1, LEVELS.length - 1)];
    const obsSpeedMult = (state.running ? 1.0 : 0.35) * lvl.obsSpeedMult;
    for (const obs of OBSTACLES) {
      obs.angle += (obs.speed * obsSpeedMult + centrifuge.angularVel * 0.3) * dt;
    }

    // Animate underwater tide barriers (smoothly open and close, faster on higher levels)
    for (const bar of TIDE_BARRIERS) {
      const wave = Math.sin(state.time * bar.cycleSpeed * lvl.barrierSpeedMult + bar.phase);
      bar.openness = Math.max(0, Math.min(1, wave * 0.95 + 0.52));
    }

    // Update floating feedback texts
    for (let i = FEEDBACKS.length - 1; i >= 0; i--) {
      const fb = FEEDBACKS[i];
      fb.life -= dt;
      fb.y -= 28 * view.scale * dt;
      if (fb.life <= 0) FEEDBACKS.splice(i, 1);
    }

    for (const ore of ORES) {
      if (ore.collected) continue;

      if (ore.ejecting) {
        ore.radiusOffset += ore.radialVel * dt;
        ore.angle += ore.angularVel * 0.25 * dt;
        ore.spin += ore.spinVel * 2.2 * dt;

        const totalRatio = ore.laneRatio + ore.radiusOffset;

        // Check collision with closed tide barrier at radius * 1.13
        if (totalRatio >= 1.11 && totalRatio <= 1.17) {
          const hitBarrier = TIDE_BARRIERS.find(
            (b) => b.openness < 0.45 && Math.abs(angleDiff(ore.angle, b.centerAngle)) <= b.halfSpan
          );
          if (hitBarrier) {
            ore.ejecting = false;
            ore.radialVel = -1.75;
            const bx = view.centerX + Math.cos(ore.angle) * view.radius * 1.13;
            const by = view.centerY + Math.sin(ore.angle) * view.radius * 1.13;
            spawnFeedback(bx, by, "BLOCKED", "#38bdf8");
            spawnSparks(bx, by, "#38bdf8", 10);
            emitNoise(bx, by, 0.85, ore.angle);
            continue;
          }
        }

        if (totalRatio >= 1.2) {
          // Check which outer collector ring the ore hit
          const matchedCol = COLLECTORS.find(
            (c) => Math.abs(angleDiff(ore.angle, c.centerAngle)) <= c.halfSpan
          );
          const ox = view.centerX + Math.cos(ore.angle) * view.radius * 1.24;
          const oy = view.centerY + Math.sin(ore.angle) * view.radius * 1.24;

          if (matchedCol && matchedCol.type === ore.type) {
            // Accepted! Award base ore points + stealth bonus if guards are IDLE
            const def = ORE_TYPES[ore.type];
            const stealthBonus = state.guardStatus === "idle" ? 10 : 0;
            const totalPts = def.points + stealthBonus;
            ore.collected = true;
            state.ores += 1;
            addScore(totalPts);
            matchedCol.flash = 1.0;
            matchedCol.flashType = "accept";
            spawnFeedback(ox, oy, stealthBonus > 0 ? `+${totalPts} QUIET!` : `+${totalPts}`, def.color);
            spawnSparks(ox, oy, def.color, 12);
            advanceLevelIfCleared();
          } else {
            // Rejected: bounce ore back into its lane
            ore.ejecting = false;
            ore.radialVel = -1.9;
            if (matchedCol) {
              matchedCol.flash = 1.0;
              matchedCol.flashType = "reject";
            }
            spawnSparks(ox, oy, "#f87171", 10);
            emitNoise(ox, oy, 0.95, ore.angle);
            if (matchedCol) {
              registerMistake("REJECTED", ox, oy);
            } else {
              spawnFeedback(ox, oy, "REJECTED", "#f87171");
            }
          }
        }
        continue;
      }

      // 1. Angular acceleration from centrifuge ring coupling + player rotation + water friction
      const desiredVel = ore.targetSpeed * speedMult + centrifuge.angularVel * 0.65;
      const torque = (desiredVel - ore.angularVel) * ORE_PHYSICS.ringCoupling;
      ore.angularVel += torque * dt * 8;
      ore.angularVel *= angDamp;
      ore.angle += ore.angularVel * dt;

      // 2. Radial physics: centrifugal push + lane spring restoring force + damping
      const centrifugal = ore.angularVel * ore.angularVel * ORE_PHYSICS.centrifugalPush;
      const bobTarget = Math.sin(state.time * 2.2 + ore.bobPhase) * 0.015;
      const springForce = (bobTarget - ore.radiusOffset) * ORE_PHYSICS.laneSpring;
      ore.radialVel += (centrifugal + springForce) * dt;
      ore.radialVel *= radDamp;
      ore.radiusOffset += ore.radialVel * dt;

      // 3. Centrifuge wall collision (inner core wall & outer housing wall)
      const minWall = 0.34;
      const maxWall = 1.01;
      const totalRatio = ore.laneRatio + ore.radiusOffset;
      if (totalRatio < minWall) {
        ore.radiusOffset = minWall - ore.laneRatio;
        ore.radialVel = Math.abs(ore.radialVel) * 0.65;
        ore.spinVel += 0.8;
      } else if (totalRatio > maxWall) {
        ore.radiusOffset = maxWall - ore.laneRatio;
        ore.radialVel = -Math.abs(ore.radialVel) * 0.65;
        ore.spinVel -= 0.8;
      }

      // 4. Self-rotation velocity with gentle fluid friction & baseline current spin
      const baseSpin = (ore.type === "abyssal" ? 1.5 : ore.type === "coral" ? -0.7 : 0.95) * speedMult;
      ore.spinVel += (baseSpin - ore.spinVel) * 0.8 * dt;
      ore.spinVel *= spinDamp;
      ore.spin += ore.spinVel * dt;
    }

    // 5. Ore ↔ Obstacle collision detection (elastic bounce + sparks)
    for (const ore of ORES) {
      if (ore.collected) continue;
      const oreR = view.radius * (ore.laneRatio + ore.radiusOffset);
      const ox = view.centerX + Math.cos(ore.angle) * oreR;
      const oy = view.centerY + Math.sin(ore.angle) * oreR;
      const oreSize = ORE_TYPES[ore.type].size * view.scale;

      for (const obs of OBSTACLES) {
        const obsR = view.radius * obs.laneRatio;
        const bx = view.centerX + Math.cos(obs.angle) * obsR;
        const by = view.centerY + Math.sin(obs.angle) * obsR;
        const minDist = oreSize + obs.radius * view.scale;
        const dx = ox - bx;
        const dy = oy - by;
        const dist = Math.hypot(dx, dy);

        if (dist > 0 && dist < minDist) {
          // Push ore apart along the angular/radial direction
          const diffA = angleDiff(ore.angle, obs.angle);
          ore.angularVel += (diffA >= 0 ? 1 : -1) * 1.3;
          ore.radialVel += (oreR >= obsR ? 1 : -1) * 0.8;
          ore.spinVel += (diffA >= 0 ? 1 : -1) * 2.5;
          if (ore.ejecting) {
            ore.ejecting = false;
          }
          spawnSparks((ox + bx) / 2, (oy + by) / 2, "#fbbf24", 6);
          emitNoise((ox + bx) / 2, (oy + by) / 2, 0.5, ore.angle);
        }
      }
    }

    // 6. Ore ↔ Ore collision detection (prevent overlap)
    for (let i = 0; i < ORES.length; i++) {
      const a = ORES[i];
      if (a.collected) continue;
      for (let j = i + 1; j < ORES.length; j++) {
        const b = ORES[j];
        if (b.collected) continue;
        const ar = view.radius * (a.laneRatio + a.radiusOffset);
        const br = view.radius * (b.laneRatio + b.radiusOffset);
        const ax = view.centerX + Math.cos(a.angle) * ar;
        const ay = view.centerY + Math.sin(a.angle) * ar;
        const bx = view.centerX + Math.cos(b.angle) * br;
        const by = view.centerY + Math.sin(b.angle) * br;
        const minDist = (ORE_TYPES[a.type].size + ORE_TYPES[b.type].size) * view.scale;
        const dist = Math.hypot(ax - bx, ay - by);

        if (dist > 0 && dist < minDist) {
          const push = (angleDiff(a.angle, b.angle) >= 0 ? 1 : -1) * 0.55;
          a.angularVel += push;
          b.angularVel -= push;
          a.spinVel += push * 1.4;
          b.spinVel -= push * 1.4;
          state.noise = Math.min(100, state.noise + 6);
        }
      }
    }
  }

  /**
   * Update ambient underwater elements, physics-based ores, and game state.
   */
  function update(dt) {
    state.time += dt;

    if (state.running) {
      state.elapsed += dt;
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      updateTimerUI();
      if (state.timeLeft <= 0) {
        state.running = false;
        rotationControls.classList.add("hidden");
        spawnFeedback(view.centerX, view.centerY, "TIME'S UP!", "#f87171");
        overlay.classList.remove("hidden");
      }
    }

    updateCentrifuge(dt);
    updateOres(dt);
    updateSentries(dt);

    for (const p of PARTICLES) {
      p.y -= p.speedY * dt;
      if (p.y < -0.05) {
        p.y = 1.05;
        p.x = Math.random();
      }
    }
  }

  /**
   * Draw the deep underwater gradient, bioluminescent glow, and swaying light shafts.
   */
  function drawUnderwaterBackdrop() {
    const { width, height, centerX, centerY, radius, scale } = view;

    const depthGrad = ctx.createLinearGradient(0, 0, 0, height);
    depthGrad.addColorStop(0, "#05263d");
    depthGrad.addColorStop(0.45, "#031a2c");
    depthGrad.addColorStop(1, "#010b15");
    ctx.fillStyle = depthGrad;
    ctx.fillRect(0, 0, width, height);

    const coreGlow = ctx.createRadialGradient(
      centerX,
      centerY,
      radius * 0.15,
      centerX,
      centerY,
      Math.max(width, height) * 0.65
    );
    coreGlow.addColorStop(0, "rgba(18, 92, 122, 0.28)");
    coreGlow.addColorStop(0.5, "rgba(5, 34, 54, 0.12)");
    coreGlow.addColorStop(1, "rgba(1, 10, 20, 0)");
    ctx.fillStyle = coreGlow;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    const rayCount = 4;
    for (let i = 0; i < rayCount; i++) {
      const sway = Math.sin(state.time * 0.22 + i * 1.7) * 0.04;
      const topX = width * (0.18 + i * 0.22 + sway);
      const spread = (90 + i * 25) * scale;

      const rayGrad = ctx.createLinearGradient(topX, 0, topX + spread * 0.6, height * 0.8);
      rayGrad.addColorStop(0, "rgba(64, 196, 214, 0.075)");
      rayGrad.addColorStop(0.6, "rgba(24, 120, 152, 0.025)");
      rayGrad.addColorStop(1, "rgba(5, 30, 48, 0)");

      ctx.beginPath();
      ctx.moveTo(topX - spread * 0.35, 0);
      ctx.lineTo(topX + spread * 0.35, 0);
      ctx.lineTo(topX + spread * 1.6, height * 0.88);
      ctx.lineTo(topX - spread * 0.5, height * 0.88);
      ctx.closePath();
      ctx.fillStyle = rayGrad;
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draw a layered rock silhouette mound on the seabed.
   */
  function drawRock(rock) {
    const cx = rock.x * view.width;
    const rw = rock.w * view.width;
    const rh = rock.h * view.height;
    const baseY = view.height + 6;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - rw * 0.6, baseY);
    ctx.quadraticCurveTo(cx - rw * 0.48, baseY - rh * 0.82, cx - rw * 0.12, baseY - rh * 0.96);
    ctx.quadraticCurveTo(cx + rw * 0.15, baseY - rh * 1.05, cx + rw * 0.36, baseY - rh * 0.72);
    ctx.quadraticCurveTo(cx + rw * 0.55, baseY - rh * 0.42, cx + rw * 0.62, baseY);
    ctx.closePath();
    ctx.fillStyle = rock.shade;
    ctx.fill();

    if (rock.rim) {
      ctx.strokeStyle = rock.rim;
      ctx.lineWidth = Math.max(1.2, 1.8 * view.scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw a distant undulating reef floor ridge.
   */
  function drawSeabedRidge(yRatio, color, amp, freq, phase) {
    const baseY = view.height * yRatio;
    ctx.beginPath();
    ctx.moveTo(0, view.height);
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * view.width;
      const y = baseY + Math.sin(t * Math.PI * freq + phase) * amp * view.height;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(view.width, view.height);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  /**
   * Draw a swaying bioluminescent plant/kelp frond with glowing tip.
   */
  function drawGlowingPlant(plant) {
    const baseX = plant.x * view.width;
    const baseY = view.height + 4;
    const h = plant.height * view.height;
    const sway = Math.sin(state.time * 1.15 + plant.phase) * (18 * view.scale);
    const sway2 = Math.cos(state.time * 0.85 + plant.phase) * (10 * view.scale);
    const tipX = baseX + sway;
    const tipY = baseY - h;
    const pulse = 0.65 + 0.35 * Math.sin(state.time * 2.1 + plant.phase);

    ctx.save();
    ctx.lineCap = "round";

    // Soft bioluminescent aura at tip
    const auraRadius = (22 + 10 * pulse) * view.scale;
    const aura = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, auraRadius);
    aura.addColorStop(0, plant.glow);
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(tipX, tipY, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Main curved stem
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.bezierCurveTo(
      baseX - sway2,
      baseY - h * 0.38,
      baseX + sway * 0.7,
      baseY - h * 0.72,
      tipX,
      tipY
    );
    ctx.strokeStyle = plant.color;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(2, plant.width * view.scale * 0.45);
    ctx.shadowColor = plant.glow;
    ctx.shadowBlur = 12 * view.scale * pulse;
    ctx.stroke();

    // Glowing spore bulb on tip
    ctx.globalAlpha = 0.9 * pulse;
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(tipX, tipY, Math.max(2.2, 3.6 * view.scale), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw a stylized glowing coral branch or sea anemone.
   */
  function drawCoral(coral) {
    const baseX = coral.x * view.width;
    const baseY = view.height - view.height * 0.015;
    const s = coral.size * view.scale;
    const pulse = 0.7 + 0.3 * Math.sin(state.time * 1.9 + coral.phase);
    const sway = Math.sin(state.time * 1.4 + coral.phase) * 5 * s;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.lineCap = "round";

    // Ambient bioluminescent base halo
    const haloR = 38 * s;
    const halo = ctx.createRadialGradient(0, -18 * s, 2 * s, 0, -18 * s, haloR);
    halo.addColorStop(0, coral.glow);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.globalAlpha = 0.45 * pulse;
    ctx.beginPath();
    ctx.arc(0, -18 * s, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = coral.color;
    ctx.shadowColor = coral.glow;
    ctx.shadowBlur = 10 * s * pulse;

    if (coral.type === "branch") {
      ctx.lineWidth = Math.max(2.5, 4.5 * s);
      const branches = [
        { x1: 0, y1: 0, cx: -14 * s + sway * 0.5, cy: -28 * s, x2: -22 * s + sway, y2: -48 * s },
        { x1: -6 * s, y1: -18 * s, cx: -2 * s, cy: -38 * s, x2: -4 * s + sway * 0.8, y2: -58 * s },
        { x1: 4 * s, y1: -12 * s, cx: 16 * s + sway * 0.5, cy: -30 * s, x2: 24 * s + sway, y2: -46 * s },
      ];
      for (const b of branches) {
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.quadraticCurveTo(b.cx, b.cy, b.x2, b.y2);
        ctx.stroke();

        ctx.fillStyle = "#fff7ed";
        ctx.beginPath();
        ctx.arc(b.x2, b.y2, Math.max(1.8, 2.5 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Glowing anemone tentacles
      const count = 7;
      ctx.lineWidth = Math.max(1.8, 2.8 * s);
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * 0.85 + (i / (count - 1)) * Math.PI * 0.7;
        const len = (24 + (i % 2) * 10) * s;
        const tx = Math.cos(angle) * len + sway;
        const ty = Math.sin(angle) * len;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(tx * 0.45, ty * 0.75, tx, ty);
        ctx.stroke();

        ctx.fillStyle = "#f0f9ff";
        ctx.beginPath();
        ctx.arc(tx, ty, Math.max(1.5, 2.2 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /**
   * Draw drifting plankton, rising bubbles, and pulsing bioluminescent spores.
   */
  function drawParticles() {
    const { width, height, scale } = view;

    for (const p of PARTICLES) {
      const px = (p.x + Math.sin(state.time * p.driftSpeed + p.driftPhase) * p.driftAmp) * width;
      const py = p.y * height;
      const pr = p.r * scale;

      if (p.isBubble) {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(148, 226, 240, ${p.alpha})`;
        ctx.lineWidth = Math.max(0.8, 1 * scale);
        ctx.stroke();
      } else if (p.isSpore) {
        const pulse = 0.5 + 0.5 * Math.sin(state.time * p.pulseSpeed + p.pulsePhase);
        const glowR = pr * 3.8;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, glowR);
        grad.addColorStop(0, `${p.colorPrefix} ${p.alpha * pulse})`);
        grad.addColorStop(1, `${p.colorPrefix} 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(240, 249, 255, ${p.alpha * pulse})`;
        ctx.beginPath();
        ctx.arc(px, py, pr * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(104, 218, 228, ${p.alpha})`;
        ctx.fill();
      }
    }
  }

  /**
   * Draw the abyssal framing vignette.
   */
  function drawVignette() {
    const { width, height, centerX, centerY, minDim } = view;
    const vignette = ctx.createRadialGradient(
      centerX,
      centerY,
      minDim * 0.25,
      centerX,
      centerY,
      Math.max(width, height) * 0.72
    );
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(1, "rgba(0, 6, 14, 0.52)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Draw the circular centrifuge machine in the center with multiple rotating rings.
   */
  function drawCentrifuge() {
    const { centerX, centerY, radius, scale } = view;
    const speedMult = state.running ? 1.8 : 0.55;
    const t = state.time * speedMult;
    const useGlow = settings.glow;
    const pulse = 0.72 + 0.28 * Math.sin(state.time * 2.4);

    ctx.save();
    ctx.translate(centerX, centerY);

    // 1. Ambient outer halo
    if (useGlow) {
      const halo = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 1.45);
      halo.addColorStop(0, "rgba(45, 212, 191, 0.22)");
      halo.addColorStop(0.55, "rgba(14, 116, 144, 0.08)");
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Outer static housing ring with metallic bevel & bolts
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.06, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(8, 47, 73, 0.85)";
    ctx.lineWidth = Math.max(8, radius * 0.09);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.1, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.28)";
    ctx.lineWidth = Math.max(1.2, 1.8 * scale);
    ctx.stroke();

    const boltCount = 12;
    for (let i = 0; i < boltCount; i++) {
      const a = (i / boltCount) * Math.PI * 2;
      const bx = Math.cos(a) * radius * 1.06;
      const by = Math.sin(a) * radius * 1.06;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2, radius * 0.018), 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? "rgba(45, 212, 191, 0.85)" : "rgba(148, 197, 216, 0.45)";
      ctx.fill();
    }

    // 3. Ring 1 (Outer): clockwise segmented turbine arcs
    ctx.save();
    ctx.rotate(t * 0.42 + centrifuge.rotation);
    const outerArcs = 4;
    const outerR = radius * 0.94;
    ctx.lineCap = "round";
    for (let i = 0; i < outerArcs; i++) {
      const start = (i / outerArcs) * Math.PI * 2 + 0.14;
      const end = start + Math.PI / 2 - 0.36;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, start, end);
      ctx.strokeStyle = i % 2 === 0 ? "#2dd4bf" : "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = Math.max(4, radius * 0.042);
      if (useGlow) {
        ctx.shadowColor = "rgba(45, 212, 191, 0.65)";
        ctx.shadowBlur = 12 * scale;
      }
      ctx.stroke();
    }
    ctx.restore();

    // 4. Ring 2 (Middle-Outer): counter-clockwise notched gear track
    ctx.save();
    ctx.rotate(-t * 0.72 + centrifuge.rotation * 0.85);
    const midOuterR = radius * 0.76;
    ctx.beginPath();
    ctx.arc(0, 0, midOuterR, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(15, 76, 108, 0.75)";
    ctx.lineWidth = Math.max(5, radius * 0.055);
    ctx.stroke();

    const teeth = 16;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (midOuterR - radius * 0.045), Math.sin(a) * (midOuterR - radius * 0.045));
      ctx.lineTo(Math.cos(a) * (midOuterR + radius * 0.045), Math.sin(a) * (midOuterR + radius * 0.045));
      ctx.strokeStyle = i % 4 === 0 ? "#ff6f61" : "rgba(148, 226, 240, 0.5)";
      ctx.lineWidth = Math.max(2, radius * 0.018);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Ring 3 (Middle-Inner): clockwise coral power arcs with radial struts
    ctx.save();
    ctx.rotate(t * 1.15 + centrifuge.rotation * 1.15);
    const midInnerR = radius * 0.56;
    const strutCount = 3;
    ctx.lineCap = "round";
    for (let i = 0; i < strutCount; i++) {
      const a = (i / strutCount) * Math.PI * 2;
      // Strut connecting to core
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius * 0.24, Math.sin(a) * radius * 0.24);
      ctx.lineTo(Math.cos(a) * midInnerR, Math.sin(a) * midInnerR);
      ctx.strokeStyle = "rgba(255, 111, 97, 0.48)";
      ctx.lineWidth = Math.max(2, radius * 0.022);
      ctx.stroke();

      // Coral arc segment
      ctx.beginPath();
      ctx.arc(0, 0, midInnerR, a - 0.52, a + 0.52);
      ctx.strokeStyle = "#ff6f61";
      ctx.lineWidth = Math.max(4, radius * 0.042);
      if (useGlow) {
        ctx.shadowColor = "rgba(255, 111, 97, 0.7)";
        ctx.shadowBlur = 12 * scale * pulse;
      }
      ctx.stroke();
    }
    ctx.restore();

    // 6. Ring 4 (Inner): fast counter-clockwise dashed precision ring
    ctx.save();
    ctx.rotate(-t * 1.85);
    const innerR = radius * 0.36;
    ctx.setLineDash([radius * 0.08, radius * 0.07]);
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(186, 230, 253, 0.78)";
    ctx.lineWidth = Math.max(2, radius * 0.02);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 7. Central bioluminescent reactor core
    const coreR = radius * 0.21;
    const coreGrad = ctx.createRadialGradient(0, 0, coreR * 0.1, 0, 0, coreR);
    coreGrad.addColorStop(0, "#f0f9ff");
    coreGrad.addColorStop(0.45, "#2dd4bf");
    coreGrad.addColorStop(1, "rgba(6, 78, 102, 0.9)");

    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    if (useGlow) {
      ctx.shadowColor = "rgba(45, 212, 191, 0.9)";
      ctx.shadowBlur = 22 * scale * pulse;
    }
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, coreR * 1.15, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.5)";
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw the 3 unique collectible ore types orbiting the centrifuge rings.
   */
  function drawOres() {
    const { centerX, centerY, radius, scale } = view;
    const useGlow = settings.glow;

    ctx.save();
    ctx.translate(centerX, centerY);

    for (const ore of ORES) {
      if (ore.collected) continue;

      const def = ORE_TYPES[ore.type];
      const r = radius * (ore.laneRatio + ore.radiusOffset);
      const x = Math.cos(ore.angle) * r;
      const y = Math.sin(ore.angle) * r;
      const s = def.size * scale;
      const pulse = 0.78 + 0.22 * Math.sin(state.time * 4.0 + ore.bobPhase);

      ctx.save();
      ctx.translate(x, y);

      // Soft bioluminescent aura
      if (useGlow) {
        const auraR = s * 2.5 * pulse;
        const aura = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, auraR);
        aura.addColorStop(0, def.glow);
        aura.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (ore.type === "aether") {
        // Type 1: Aether Shard (Cyan diamond crystal + orbiting sparkle)
        ctx.rotate(ore.spin);
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.15);
        ctx.lineTo(s * 0.75, 0);
        ctx.lineTo(0, s * 1.15);
        ctx.lineTo(-s * 0.75, 0);
        ctx.closePath();
        ctx.fillStyle = def.color;
        if (useGlow) {
          ctx.shadowColor = def.glow;
          ctx.shadowBlur = 12 * scale;
        }
        ctx.fill();

        // Inner crystal facet
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.6);
        ctx.lineTo(s * 0.35, 0);
        ctx.lineTo(0, s * 0.6);
        ctx.lineTo(-s * 0.35, 0);
        ctx.closePath();
        ctx.fillStyle = def.core;
        ctx.fill();

        // Orbiting sparkle dot
        const spA = state.time * 3.2 + ore.bobPhase;
        ctx.beginPath();
        ctx.arc(Math.cos(spA) * s * 1.35, Math.sin(spA) * s * 1.35, Math.max(1.5, 2 * scale), 0, Math.PI * 2);
        ctx.fillStyle = "#e0f2fe";
        ctx.fill();
      } else if (ore.type === "coral") {
        // Type 2: Coral Amber (Warm coral hexagon + pulsing outer halo ring)
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.35 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255, 111, 97, 0.55)";
        ctx.lineWidth = Math.max(1.2, 1.8 * scale);
        ctx.stroke();

        ctx.rotate(ore.spin);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * s;
          const py = Math.sin(a) * s;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = def.color;
        if (useGlow) {
          ctx.shadowColor = def.glow;
          ctx.shadowBlur = 14 * scale;
        }
        ctx.fill();

        // Bright core
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2);
        ctx.fillStyle = def.core;
        ctx.fill();
      } else {
        // Type 3: Abyssal Prism (Violet 4-point star + twin orbiting motes)
        ctx.rotate(ore.spin);
        ctx.beginPath();
        const spikes = 4;
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * Math.PI * 2;
          const rad = i % 2 === 0 ? s * 1.25 : s * 0.42;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = def.color;
        if (useGlow) {
          ctx.shadowColor = def.glow;
          ctx.shadowBlur = 18 * scale * pulse;
        }
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = def.core;
        ctx.fill();

        // Twin orbiting energy motes
        for (let m = 0; m < 2; m++) {
          const ma = -state.time * 3.8 + ore.bobPhase + m * Math.PI;
          ctx.beginPath();
          ctx.arc(Math.cos(ma) * s * 1.45, Math.sin(ma) * s * 1.45, Math.max(1.8, 2.3 * scale), 0, Math.PI * 2);
          ctx.fillStyle = "#f5f3ff";
          ctx.fill();
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draw the outer collector rings that accept matching ores and reject mismatches.
   */
  function drawCollectorRings() {
    const { centerX, centerY, radius, scale } = view;
    const colR = radius * 1.24;
    const useGlow = settings.glow;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.lineCap = "round";

    for (const col of COLLECTORS) {
      const def = ORE_TYPES[col.type];
      const start = col.centerAngle - col.halfSpan;
      const end = col.centerAngle + col.halfSpan;
      const isFlashing = col.flash > 0;
      const isReject = isFlashing && col.flashType === "reject";

      // Dark housing track behind the collector arc
      ctx.beginPath();
      ctx.arc(0, 0, colR, start, end);
      ctx.strokeStyle = "rgba(4, 24, 38, 0.85)";
      ctx.lineWidth = Math.max(12, radius * 0.11);
      ctx.stroke();

      // Active color-coded collector arc
      ctx.beginPath();
      ctx.arc(0, 0, colR, start + 0.04, end - 0.04);
      ctx.strokeStyle = isReject ? "#f87171" : def.color;
      ctx.globalAlpha = isFlashing ? 1.0 : 0.72;
      ctx.lineWidth = Math.max(6, radius * (isFlashing ? 0.072 : 0.052));
      if (useGlow) {
        ctx.shadowColor = isReject ? "rgba(248, 113, 113, 0.9)" : def.glow;
        ctx.shadowBlur = (isFlashing ? 22 : 12) * scale;
      }
      ctx.stroke();

      // Center indicator dot on each collector arc
      const ix = Math.cos(col.centerAngle) * (colR + radius * 0.095);
      const iy = Math.sin(col.centerAngle) * (colR + radius * 0.095);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(ix, iy, Math.max(3, 4.2 * scale), 0, Math.PI * 2);
      ctx.fillStyle = isReject ? "#fca5a5" : def.core;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Draw floating feedback texts
    for (const fb of FEEDBACKS) {
      const alpha = Math.max(0, fb.life / fb.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(16 * scale)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = fb.color;
      ctx.fillText(fb.text, fb.x, fb.y);
      ctx.restore();
    }
  }

  /**
   * Draw animated underwater tide barriers that periodically open and close.
   */
  function drawTideBarriers() {
    const { centerX, centerY, radius, scale } = view;
    const barR = radius * 1.145;
    const useGlow = settings.glow;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.lineCap = "round";

    for (const bar of TIDE_BARRIERS) {
      const closedAmt = 1 - bar.openness; // 1 = fully closed, 0 = fully open
      const leftSpan = bar.halfSpan * closedAmt;
      const start = bar.centerAngle - bar.halfSpan;
      const end = bar.centerAngle + bar.halfSpan;

      // Subtle guide track when open
      ctx.beginPath();
      ctx.arc(0, 0, barR, start, end);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
      ctx.lineWidth = Math.max(2, 3 * scale);
      ctx.setLineDash([6 * scale, 6 * scale]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (closedAmt > 0.04) {
        const pulse = 0.78 + 0.22 * Math.sin(state.time * 6 + bar.phase);
        const alpha = 0.35 + 0.6 * closedAmt;

        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * pulse})`;
        ctx.lineWidth = Math.max(5, radius * 0.036);
        if (useGlow) {
          ctx.shadowColor = "rgba(56, 189, 248, 0.85)";
          ctx.shadowBlur = 14 * scale * closedAmt;
        }

        // Two sliding floodgate arms closing inward from the edges
        ctx.beginPath();
        ctx.arc(0, 0, barR, start, start + leftSpan);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, barR, end - leftSpan, end);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Draw sound-sensitive sentries patrolling the central walkway and noise ripples.
   */
  function drawSentries() {
    const { centerX, centerY, radius, scale } = view;

    // 1. Expanding sound ripples
    for (const nr of NOISE_RIPPLES) {
      const alpha = Math.max(0, (nr.life / nr.maxLife) * 0.48);
      ctx.save();
      ctx.beginPath();
      ctx.arc(nr.x, nr.y, nr.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${alpha})`;
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(centerX, centerY);

    // 2. Central patrol walkway track
    const walkR = radius * 0.46;
    ctx.beginPath();
    ctx.arc(0, 0, walkR, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(148, 197, 216, 0.16)";
    ctx.lineWidth = Math.max(3, 5 * scale);
    ctx.stroke();

    // 3. Sentries with directional sonar cones
    for (const s of SENTRIES) {
      const sx = Math.cos(s.angle) * walkR;
      const sy = Math.sin(s.angle) * walkR;
      const isAlert = state.guardStatus === "alert" || s.alertLevel >= 0.72;
      const isSuspicious = !isAlert && (state.guardStatus === "suspicious" || s.alertLevel >= 0.35);
      const color = isAlert ? "#f87171" : isSuspicious ? "#fbbf24" : "#34d399";
      const coneAlpha = isAlert ? 0.38 : isSuspicious ? 0.25 : 0.14;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(s.angle);

      // Sonar cone facing outward
      const coneLen = radius * 0.36;
      const coneHalf = 0.36;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, coneLen, -coneHalf, coneHalf);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = coneAlpha;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Sentry drone body
      const bodyR = Math.max(5.5, 7.5 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, bodyR, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, 2.5 * scale);
      ctx.fill();
      ctx.stroke();

      // Glowing sensor eye
      ctx.beginPath();
      ctx.arc(bodyR * 0.45, 0, Math.max(2, 2.6 * scale), 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draw rotating reef/steel obstacle bumpers and collision sparks.
   */
  function drawObstaclesAndSparks() {
    const { centerX, centerY, radius, scale } = view;

    ctx.save();
    ctx.translate(centerX, centerY);
    for (const obs of OBSTACLES) {
      const r = radius * obs.laneRatio;
      const x = Math.cos(obs.angle) * r;
      const y = Math.sin(obs.angle) * r;
      const s = obs.radius * scale;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(obs.angle + state.time * 0.8);
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = Math.max(2, 2.5 * scale);
      ctx.fill();
      ctx.stroke();

      // Hazard cross inside bumper
      ctx.beginPath();
      ctx.moveTo(-s * 0.45, -s * 0.45);
      ctx.lineTo(s * 0.45, s * 0.45);
      ctx.moveTo(s * 0.45, -s * 0.45);
      ctx.lineTo(-s * 0.45, s * 0.45);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Sparks
    for (const sp of SPARKS) {
      const alpha = Math.max(0, sp.life / sp.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(1.8, 2.6 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Render the full underwater coral reef scene, centrifuge, collectors, obstacles, and ores.
   */
  function render() {
    ctx.clearRect(0, 0, view.width, view.height);

    // Background water & light rays
    drawUnderwaterBackdrop();

    // Distant reef shelf & rocks
    drawSeabedRidge(0.9, "#031522", 0.025, 2.4, 0.5);
    for (const rock of ROCKS) {
      if (rock.layer === 0) drawRock(rock);
    }

    // Glowing swaying plants
    for (const plant of PLANTS) {
      drawGlowingPlant(plant);
    }

    // Foreground reef ridge, rocks, and glowing corals
    drawSeabedRidge(0.955, "#041a2a", 0.018, 3.2, 2.1);
    for (const coral of CORALS) {
      drawCoral(coral);
    }
    for (const rock of ROCKS) {
      if (rock.layer === 1) drawRock(rock);
    }

    // Bioluminescent spores, plankton, and rising bubbles
    drawParticles();

    // Subtle abyssal vignette
    drawVignette();

    // Outer collector rings around the centrifuge
    drawCollectorRings();

    // Animated underwater tide barriers guarding the collector arcs
    drawTideBarriers();

    // Central circular centrifuge machine with multiple rotating rings
    drawCentrifuge();

    // Sound-sensitive sentries patrolling the central walkway
    drawSentries();

    // Rotating obstacles and collision sparks
    drawObstaclesAndSparks();

    // Three unique collectible ore types orbiting the centrifuge
    drawOres();
  }

  /**
   * Main animation loop with clamped delta time.
   */
  function loop(timestamp) {
    if (!state.lastFrameTime) {
      state.lastFrameTime = timestamp;
    }
    const dt = Math.min((timestamp - state.lastFrameTime) / 1000, 0.05);
    state.lastFrameTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(loop);
  }

  function startGame() {
    state.running = true;
    state.score = 0;
    state.ores = 0;
    state.mistakes = 0;
    state.detectionCooldown = 0;
    state.level = 1;
    state.elapsed = 0;
    state.timeLeft = LEVELS[0].timeLimit;
    state.noise = 0;
    noiseFill.style.width = "0%";
    centrifuge.angularVel = 0;
    spawnOres(1);
    setGuardStatus("idle");
    updateHUD();
    overlay.classList.add("hidden");
    rotationControls.classList.remove("hidden");
  }

  // Load saved settings
  const settings = {
    sound: localStorage.getItem("coralCentrifugeSound") !== "false",
    glow: localStorage.getItem("coralCentrifugeGlow") !== "false",
    rotationSpeed: Number(localStorage.getItem("coralCentrifugeSpeed") || 1.2),
    difficulty: localStorage.getItem("coralCentrifugeDifficulty") || "normal",
  };

  settingSound.checked = settings.sound;
  settingGlow.checked = settings.glow;
  settingSpeed.value = String(settings.rotationSpeed);
  speedValueLabel.textContent = `${settings.rotationSpeed.toFixed(1)}x`;
  settingDifficulty.value = settings.difficulty;

  function saveSettings() {
    settings.sound = settingSound.checked;
    settings.glow = settingGlow.checked;
    settings.rotationSpeed = Number(settingSpeed.value);
    settings.difficulty = settingDifficulty.value;
    speedValueLabel.textContent = `${settings.rotationSpeed.toFixed(1)}x`;
    localStorage.setItem("coralCentrifugeSound", String(settings.sound));
    localStorage.setItem("coralCentrifugeGlow", String(settings.glow));
    localStorage.setItem("coralCentrifugeSpeed", String(settings.rotationSpeed));
    localStorage.setItem("coralCentrifugeDifficulty", settings.difficulty);
  }

  function showModal(modalEl) {
    overlay.classList.add("hidden");
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
    if (!state.running) {
      overlay.classList.remove("hidden");
    }
  }

  // Event listeners
  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", resizeCanvas);
  startButton.addEventListener("click", startGame);
  howToButton.addEventListener("click", () => showModal(howToModal));
  settingsButton.addEventListener("click", () => showModal(settingsModal));
  exitButton.addEventListener("click", () => showModal(exitModal));

  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-close");
      const target = document.getElementById(targetId);
      if (target) closeModal(target);
    });
  });

  settingSound.addEventListener("change", saveSettings);
  settingGlow.addEventListener("change", saveSettings);
  settingSpeed.addEventListener("input", saveSettings);
  settingDifficulty.addEventListener("change", saveSettings);

  // Keyboard rotation controls (Arrow Left/Right or A/D) and Space to eject ore
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      input.left = true;
      rotateLeftBtn.classList.add("active");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      input.right = true;
      rotateRightBtn.classList.add("active");
    } else if (e.code === "Space") {
      e.preventDefault();
      ejectNearestOre();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      input.left = false;
      rotateLeftBtn.classList.remove("active");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      input.right = false;
      rotateRightBtn.classList.remove("active");
    }
  });

  // Pointer/Touch hold support for on-screen rotation buttons
  function bindRotationButton(btn, side) {
    const start = (e) => {
      e.preventDefault();
      input[side] = true;
      btn.classList.add("active");
    };
    const end = () => {
      input[side] = false;
      btn.classList.remove("active");
    };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointerleave", end);
    btn.addEventListener("pointercancel", end);
  }

  bindRotationButton(rotateLeftBtn, "left");
  bindRotationButton(rotateRightBtn, "right");

  // Initialize
  initEnvironment();
  spawnOres();
  resizeCanvas();
  requestAnimationFrame(loop);
})();
