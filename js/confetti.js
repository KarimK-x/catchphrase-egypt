/**
 * Lightweight zero-dependency canvas confetti burst for Victory screen.
 */
export function launchConfetti(canvas) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext("2d");
  let animId = null;

  const resize = () => {
    canvas.width = canvas.offsetWidth || window.innerWidth;
    canvas.height = canvas.offsetHeight || window.innerHeight;
  };
  resize();

  const colors = ["#FFCA45", "#2EE59D", "#38BDF8", "#F472B6", "#FF4D5A", "#FFFFFF"];
  const pieces = Array.from({ length: 85 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.5,
    w: 7 + Math.random() * 7,
    h: 4 + Math.random() * 5,
    vx: (Math.random() - 0.5) * 3.2,
    vy: 2.2 + Math.random() * 3.8,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.22,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const frame = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;

    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      if (p.y < canvas.height + 30) alive++;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }

    if (alive > 0) {
      animId = requestAnimationFrame(frame);
    }
  };

  animId = requestAnimationFrame(frame);

  return () => {
    if (animId) cancelAnimationFrame(animId);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}
