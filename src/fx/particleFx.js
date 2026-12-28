/**
 * Creates a canvas particle and slash FX renderer with an on-demand animation loop.
 * Stops requesting frames when no particles remain to avoid idle CPU usage.
 * @param {HTMLCanvasElement} canvas Overlay canvas element.
 * @returns {{ burst: (x: number, y: number, color: string, count?: number, speed?: number) => void, slash: (x: number, y: number, color?: string) => void, confetti: () => void }} Particle effects controller.
 */
export function createParticleFx(canvas) {
  const ctx = canvas.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const particles = [];
  const slashArcs = [];
  let frameId = null;

  /**
   * Synchronizes canvas backing resolution with viewport size and device pixel ratio.
   * @returns {void}
   */
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(window.innerWidth * ratio);
    canvas.height = Math.floor(window.innerHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /**
   * Starts the animation loop only if it is not already running.
   * @returns {void}
   */
  function ensureLoop() {
    if (frameId !== null || reducedMotionQuery.matches) {
      return;
    }
    frameId = requestAnimationFrame(renderFrame);
  }

  /**
   * Updates and draws all active particles and slash arcs for a single frame.
   * @returns {void}
   */
  function renderFrame() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += particle.gravity;
      particle.life -= particle.decay;
      if (particle.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, particle.life);
      ctx.fillStyle = particle.color;
      ctx.fillRect(
        particle.x - particle.size / 2,
        particle.y - particle.size / 2,
        particle.size,
        particle.size,
      );
    }

    for (let i = slashArcs.length - 1; i >= 0; i--) {
      const arc = slashArcs[i];
      arc.life -= 0.07;
      if (arc.life <= 0) {
        slashArcs.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(arc.x, arc.y);
      ctx.rotate(arc.angle);
      ctx.globalAlpha = arc.life;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 6 * arc.life;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-55, -25);
      ctx.quadraticCurveTo(0, -5, 55, 25);
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = 1;
    if (particles.length > 0 || slashArcs.length > 0) {
      frameId = requestAnimationFrame(renderFrame);
    } else {
      frameId = null;
    }
  }

  window.addEventListener('resize', resize);
  resize();

  return {
    /**
     * Emits a radial burst of square pixel particles from a screen coordinate.
     * @param {number} x Horizontal origin in CSS pixels.
     * @param {number} y Vertical origin in CSS pixels.
     * @param {string} color CSS fill color for particles.
     * @param {number} [count=18] Number of particles to emit.
     * @param {number} [speed=5] Base velocity multiplier.
     * @returns {void}
     */
    burst(x, y, color, count = 18, speed = 5) {
      if (reducedMotionQuery.matches) {
        return;
      }
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = (0.35 + Math.random() * 0.85) * speed;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity - 1.2,
          size: 3 + Math.random() * 4,
          color,
          life: 1,
          decay: 0.02 + Math.random() * 0.022,
          gravity: 0.16,
        });
      }
      ensureLoop();
    },
    /**
     * Emits a diagonal weapon slash arc centered on a screen coordinate.
     * @param {number} x Horizontal center in CSS pixels.
     * @param {number} y Vertical center in CSS pixels.
     * @param {string} [color='#fde047'] Stroke color for the slash arc.
     * @returns {void}
     */
    slash(x, y, color = '#fde047') {
      if (reducedMotionQuery.matches) {
        return;
      }
      slashArcs.push({ x, y, life: 1, color, angle: -0.6 + Math.random() * 0.5 });
      ensureLoop();
    },
    /**
     * Spawns celebratory falling confetti particles across the viewport.
     * @returns {void}
     */
    confetti() {
      if (reducedMotionQuery.matches) {
        return;
      }
      const colors = ['#f4cf65', '#34d399', '#ef4444', '#60a5fa', '#f472b6'];
      for (let i = 0; i < 85; i++) {
        particles.push({
          x: Math.random() * window.innerWidth,
          y: -10 - Math.random() * 120,
          vx: (Math.random() - 0.5) * 4,
          vy: 2 + Math.random() * 4,
          size: 5 + Math.random() * 5,
          color: colors[i % colors.length],
          life: 1,
          decay: 0.006 + Math.random() * 0.006,
          gravity: 0.05,
        });
      }
      ensureLoop();
    },
  };
}
