// Canvas 星空与粒子特效。

export function createFx(canvas) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let stars = [];
  let particles = [];
  let waves = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStars();
  }

  function buildStars() {
    const count = Math.round((width * height) / 17000) * (reduceMotion ? 0.5 : 1);
    stars = Array.from({ length: Math.max(24, count) }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.4 + 0.25,
      speed: Math.random() * 5 + 1.2,
      phase: Math.random() * Math.PI * 2,
      twinkle: Math.random() * 1.6 + 0.5,
      hue: Math.random() > 0.82 ? '167, 139, 250' : Math.random() > 0.7 ? '34, 211, 238' : '255, 255, 255',
    }));
  }

  function burst(x, y, { color = '167, 139, 250', count = 48, power = 1 } = {}) {
    if (reduceMotion) count = Math.min(14, count);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (Math.random() * 250 + 60) * power;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.8 - 30,
        life: 0,
        maxLife: Math.random() * 0.55 + 0.45,
        size: Math.random() * 2.6 + 0.8,
        color,
      });
    }
    if (particles.length > 700) particles = particles.slice(-700);
  }

  function shockwave(x, y, { color = '255, 255, 255', radius = 160 } = {}) {
    waves.push({ x, y, life: 0, maxLife: reduceMotion ? 0.2 : 0.55, radius });
  }

  function draw(ts) {
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
    last = ts;
    ctx.clearRect(0, 0, width, height);

    const time = ts / 1000;
    for (const star of stars) {
      star.y += star.speed * dt;
      if (star.y > height + 4) {
        star.y = -4;
        star.x = Math.random() * width;
      }
      const alpha = 0.28 + (Math.sin(time * star.twinkle + star.phase) + 1) * 0.28;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${star.hue}, ${alpha})`;
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    particles = particles.filter((particle) => {
      particle.life += dt;
      if (particle.life >= particle.maxLife) return false;
      particle.vy += 160 * dt;
      particle.vx *= 1 - 1.3 * dt;
      particle.vy *= 1 - 0.5 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      const progress = particle.life / particle.maxLife;
      const alpha = Math.max(0, 1 - progress);
      ctx.beginPath();
      ctx.fillStyle = `rgba(${particle.color}, ${alpha})`;
      ctx.arc(particle.x, particle.y, particle.size * (1 - progress * 0.5), 0, Math.PI * 2);
      ctx.fill();
      if (particle.size > 1.6) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${particle.color}, ${alpha * 0.55})`;
        ctx.lineWidth = 0.8;
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - particle.vx * 0.025, particle.y - particle.vy * 0.025);
        ctx.stroke();
      }
      return true;
    });

    waves = waves.filter((wave) => {
      wave.life += dt;
      if (wave.life >= wave.maxLife) return false;
      const progress = wave.life / wave.maxLife;
      const radius = wave.radius * (0.2 + progress * 0.9);
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${wave.color}, ${(1 - progress) * 0.5})`;
      ctx.lineWidth = 2 * (1 - progress) + 0.4;
      ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      return true;
    });

    ctx.restore();
    raf = requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  raf = requestAnimationFrame(draw);

  return {
    burst,
    shockwave,
    resize,
    stop() {
      cancelAnimationFrame(raf);
    },
    get reduced() {
      return reduceMotion;
    },
  };
}
