"use strict";

(() => {
  const container = document.getElementById("gameContainer");
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const overlay = document.getElementById("overlay");
  const startButton = document.getElementById("startButton");
  const scoreValue = document.getElementById("scoreValue");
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

  // Ambient underwater particles (plankton / dust motes & faint rising bubbles)
  const PARTICLES = [];
  const PARTICLE_COUNT = 55;

  // Game state
  const state = {
    running: false,
    score: 0,
    best: Number(localStorage.getItem("coralCentrifugeBest") || 0),
    time: 0,
    lastFrameTime: 0,
  };

  bestValue.textContent = String(state.best);

  function initParticles() {
    PARTICLES.length = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const isBubble = i % 6 === 0;
      PARTICLES.push({
        x: Math.random(),
        y: Math.random(),
        r: isBubble ? 1.5 + Math.random() * 2.5 : 0.7 + Math.random() * 1.4,
        speedY: isBubble ? 0.025 + Math.random() * 0.035 : 0.005 + Math.random() * 0.012,
        driftPhase: Math.random() * Math.PI * 2,
        driftSpeed: 0.4 + Math.random() * 0.8,
        driftAmp: isBubble ? 0.008 : 0.004,
        alpha: isBubble ? 0.12 + Math.random() * 0.16 : 0.08 + Math.random() * 0.18,
        isBubble,
      });
    }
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

  /**
   * Update ambient underwater elements and game state.
   */
  function update(dt) {
    state.time += dt;

    for (const p of PARTICLES) {
      p.y -= p.speedY * dt;
      if (p.y < -0.05) {
        p.y = 1.05;
        p.x = Math.random();
      }
    }
  }

  /**
   * Draw the dark underwater background with subtle rays, vignette, and particles.
   */
  function drawUnderwaterBackground() {
    const { width, height, centerX, centerY, radius, scale } = view;

    // 1. Deep vertical ocean gradient
    const depthGrad = ctx.createLinearGradient(0, 0, 0, height);
    depthGrad.addColorStop(0, "#05263d");
    depthGrad.addColorStop(0.42, "#031a2c");
    depthGrad.addColorStop(1, "#010c17");
    ctx.fillStyle = depthGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle bioluminescent ambient glow near center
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

    // 3. Soft diagonal light shafts from the surface
    ctx.save();
    const rayCount = 4;
    for (let i = 0; i < rayCount; i++) {
      const sway = Math.sin(state.time * 0.22 + i * 1.7) * 0.04;
      const topX = width * (0.18 + i * 0.22 + sway);
      const spread = (90 + i * 25) * scale;

      const rayGrad = ctx.createLinearGradient(topX, 0, topX + spread * 0.6, height * 0.78);
      rayGrad.addColorStop(0, "rgba(64, 196, 214, 0.07)");
      rayGrad.addColorStop(0.6, "rgba(24, 120, 152, 0.025)");
      rayGrad.addColorStop(1, "rgba(5, 30, 48, 0)");

      ctx.beginPath();
      ctx.moveTo(topX - spread * 0.35, 0);
      ctx.lineTo(topX + spread * 0.35, 0);
      ctx.lineTo(topX + spread * 1.6, height * 0.85);
      ctx.lineTo(topX - spread * 0.5, height * 0.85);
      ctx.closePath();
      ctx.fillStyle = rayGrad;
      ctx.fill();
    }
    ctx.restore();

    // 4. Drifting plankton motes and faint rising bubbles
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
      } else {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(104, 218, 228, ${p.alpha})`;
        ctx.fill();
      }
    }

    // 5. Edge vignette for deep abyssal framing
    const vignette = ctx.createRadialGradient(
      centerX,
      centerY,
      view.minDim * 0.25,
      centerX,
      centerY,
      Math.max(width, height) * 0.72
    );
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(1, "rgba(0, 6, 14, 0.58)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Render the responsive HTML5 canvas scene.
   */
  function render() {
    ctx.clearRect(0, 0, view.width, view.height);

    drawUnderwaterBackground();

    // Placeholder centrifuge ring to verify responsive centering and scaling
    ctx.save();
    ctx.translate(view.centerX, view.centerY);

    ctx.beginPath();
    ctx.arc(0, 0, view.radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.3)";
    ctx.lineWidth = Math.max(3, view.radius * 0.032);
    ctx.stroke();

    const angle = state.time * (state.running ? 1.4 : 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, view.radius, angle, angle + Math.PI * 0.45);
    ctx.strokeStyle = "#ff6f61";
    ctx.lineWidth = Math.max(5, view.radius * 0.048);
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.restore();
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
    scoreValue.textContent = "0";
    overlay.classList.add("hidden");
  }

  // Event listeners
  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", resizeCanvas);
  startButton.addEventListener("click", startGame);

  // Initialize
  initParticles();
  resizeCanvas();
  requestAnimationFrame(loop);
})();
