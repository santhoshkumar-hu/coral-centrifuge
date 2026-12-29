"use strict";

(() => {
  const container = document.getElementById("gameContainer");
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const overlay = document.getElementById("overlay");
  const startButton = document.getElementById("startButton");
  const scoreValue = document.getElementById("scoreValue");
  const bestValue = document.getElementById("bestValue");

  // Responsive viewport & HiDPI state
  const view = {
    width: 0,
    height: 0,
    dpr: 1,
    centerX: 0,
    centerY: 0,
    radius: 0, // Base responsive unit for circular centrifuge gameplay
  };

  // Game state
  const state = {
    running: false,
    score: 0,
    best: Number(localStorage.getItem("coralCentrifugeBest") || 0),
    time: 0,
    lastFrameTime: 0,
  };

  bestValue.textContent = String(state.best);

  /**
   * Resize the canvas to fill its container sharply on HiDPI screens.
   */
  function resizeCanvas() {
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    view.width = Math.max(1, rect.width);
    view.height = Math.max(1, rect.height);
    view.dpr = dpr;
    view.centerX = view.width / 2;
    view.centerY = view.height / 2;
    view.radius = Math.min(view.width, view.height) * 0.34;

    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;

    // Reset transform so all draw calls use CSS pixel coordinates
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Update game logic using delta time (in seconds).
   */
  function update(dt) {
    state.time += dt;
  }

  /**
   * Render the responsive HTML5 canvas scene.
   */
  function render() {
    ctx.clearRect(0, 0, view.width, view.height);

    // Subtle ocean vignette backdrop
    const bgGradient = ctx.createRadialGradient(
      view.centerX,
      view.centerY,
      view.radius * 0.1,
      view.centerX,
      view.centerY,
      Math.max(view.width, view.height) * 0.7
    );
    bgGradient.addColorStop(0, "#0b4668");
    bgGradient.addColorStop(1, "#041c2c");
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, view.width, view.height);

    // Placeholder centrifuge ring to verify responsive centering and scaling
    ctx.save();
    ctx.translate(view.centerX, view.centerY);

    ctx.beginPath();
    ctx.arc(0, 0, view.radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.35)";
    ctx.lineWidth = Math.max(3, view.radius * 0.035);
    ctx.stroke();

    // Rotating accent arc
    const angle = state.time * (state.running ? 1.4 : 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, view.radius, angle, angle + Math.PI * 0.45);
    ctx.strokeStyle = "#ff6f61";
    ctx.lineWidth = Math.max(5, view.radius * 0.05);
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
  resizeCanvas();
  requestAnimationFrame(loop);
})();
