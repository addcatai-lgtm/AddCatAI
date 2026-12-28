import { useEffect, useRef } from 'react';

interface Snowflake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  opacity: number;
  kicked: boolean;
}

const BIN_WIDTH = 3;
const MAX_SNOW_HEIGHT = 76;
const RELAX_THRESHOLD = 1.25;
const MAX_EXTRA_FLAKES = 140;

export function SnowEffect({ enabled = true }: { enabled?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let bins = Math.ceil(width / BIN_WIDTH) + 1;
    let pile = new Float32Array(bins);
    let maxPile = Math.min(MAX_SNOW_HEIGHT, Math.max(40, height * 0.11));

    const seedInitialDrift = () => {
      for (let i = 0; i < bins; i++) {
        const wave =
          Math.sin(i * 0.045) * 4.5 +
          Math.cos(i * 0.017) * 3.5 +
          Math.sin(i * 0.11) * 1.4;
        pile[i] = Math.max(5, 11 + wave);
      }
    };

    const resize = () => {
      const prevPile = pile;
      const prevBins = bins;
      width = window.innerWidth;
      height = window.innerHeight;
      maxPile = Math.min(MAX_SNOW_HEIGHT, Math.max(40, height * 0.11));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bins = Math.ceil(width / BIN_WIDTH) + 1;
      pile = new Float32Array(bins);
      if (prevBins > 0) {
        for (let i = 0; i < bins; i++) {
          const srcIdx = Math.min(prevBins - 1, Math.floor((i / bins) * prevBins));
          pile[i] = prevPile[srcIdx] || 0;
        }
      }
    };

    resize();
    seedInitialDrift();

    const baseFlakeCount = Math.max(45, Math.min(95, Math.floor(width / 16)));
    const createFlake = (randomY = false): Snowflake => ({
      x: Math.random() * width,
      y: randomY ? Math.random() * (height - 20) : -6 - Math.random() * 20,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.7 + Math.random() * 1.25,
      radius: 1.2 + Math.random() * 2.2,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.01 + Math.random() * 0.018,
      swayAmp: 0.28 + Math.random() * 0.65,
      opacity: 0.72 + Math.random() * 0.28,
      kicked: false,
    });

    const flakes: Snowflake[] = Array.from({ length: baseFlakeCount }, () =>
      createFlake(true)
    );

    // Track cursor & touch movement globally without intercepting clicks
    const pointer = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      active: false,
      lastMove: 0,
    };

    const handlePointerMove = (clientX: number, clientY: number) => {
      const now = performance.now();
      if (pointer.active && now - pointer.lastMove < 120) {
        pointer.vx = Math.max(-34, Math.min(34, clientX - pointer.x));
        pointer.vy = Math.max(-34, Math.min(34, clientY - pointer.y));
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.active = true;
      pointer.lastMove = now;

      // Scoop and push accumulated snow when sweeping near the bottom bank
      const distFromBottom = height - clientY;
      const scoopRadius = 56;
      const speed = Math.hypot(pointer.vx, pointer.vy);
      if (distFromBottom < maxPile + 55 && speed > 0.4) {
        const centerBin = Math.floor(clientX / BIN_WIDTH);
        const radiusBins = Math.ceil(scoopRadius / BIN_WIDTH);
        const pushDir = pointer.vx >= 0 ? 1 : -1;

        for (let offset = -radiusBins; offset <= radiusBins; offset++) {
          const idx = centerBin + offset;
          if (idx < 0 || idx >= bins) continue;
          const localDist = Math.abs(offset * BIN_WIDTH);
          if (localDist > scoopRadius) continue;

          const surfaceY = height - pile[idx];
          if (clientY + 26 >= surfaceY) {
            const strength = (1 - localDist / scoopRadius) * Math.min(1, 0.35 + speed * 0.04);
            const removed = Math.min(pile[idx], pile[idx] * 0.38 * strength + 1.1 * strength);
            pile[idx] -= removed;

            // Push displaced snow slightly ahead in the movement direction
            const targetIdx = idx + pushDir * (radiusBins - Math.abs(offset) + 2);
            if (targetIdx >= 0 && targetIdx < bins) {
              pile[targetIdx] = Math.min(maxPile, pile[targetIdx] + removed * 0.62);
            }

            // Spray fluffy white snow particles upward into the air
            if (removed > 0.55 && flakes.length < baseFlakeCount + MAX_EXTRA_FLAKES && Math.random() < 0.62) {
              flakes.push({
                x: idx * BIN_WIDTH + (Math.random() - 0.5) * 4,
                y: Math.max(surfaceY - 2, clientY),
                vx: pointer.vx * (0.28 + Math.random() * 0.32) + (Math.random() - 0.5) * 3.2,
                vy: -2.2 - Math.random() * 3.8 - Math.min(3.5, speed * 0.14),
                radius: 1.4 + Math.random() * 2.1,
                swayPhase: Math.random() * Math.PI * 2,
                swaySpeed: 0.02 + Math.random() * 0.02,
                swayAmp: 0.35,
                opacity: 0.85 + Math.random() * 0.15,
                kicked: true,
              });
            }
          }
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => handlePointerMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        pointer.x = e.touches[0].clientX;
        pointer.y = e.touches[0].clientY;
        pointer.active = true;
        pointer.lastMove = performance.now();
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onLeave = () => {
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', resize);

    let rafId = 0;

    const depositSnow = (x: number, amount: number) => {
      const idx = Math.floor(x / BIN_WIDTH);
      if (idx < 0 || idx >= bins) return;
      pile[idx] = Math.min(maxPile, pile[idx] + amount * 0.6);
      if (idx > 0) pile[idx - 1] = Math.min(maxPile, pile[idx - 1] + amount * 0.2);
      if (idx < bins - 1) pile[idx + 1] = Math.min(maxPile, pile[idx + 1] + amount * 0.2);
    };

    const relaxPile = () => {
      // Smooth snowdrifts so mounds slope organically
      for (let i = 0; i < bins - 1; i++) {
        const diff = pile[i] - pile[i + 1];
        if (diff > RELAX_THRESHOLD) {
          const shift = (diff - RELAX_THRESHOLD) * 0.28;
          pile[i] -= shift;
          pile[i + 1] += shift;
        } else if (diff < -RELAX_THRESHOLD) {
          const shift = (-diff - RELAX_THRESHOLD) * 0.28;
          pile[i] += shift;
          pile[i + 1] -= shift;
        }
      }
    };

    const drawPile = () => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - pile[0]);

      for (let i = 1; i < bins - 1; i++) {
        const x0 = i * BIN_WIDTH;
        const y0 = height - pile[i];
        const x1 = (i + 1) * BIN_WIDTH;
        const y1 = height - pile[i + 1];
        const midX = (x0 + x1) * 0.5;
        const midY = (y0 + y1) * 0.5;
        ctx.quadraticCurveTo(x0, y0, midX, midY);
      }

      ctx.lineTo(width, height - pile[bins - 1]);
      ctx.lineTo(width, height);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, height - maxPile, 0, height);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(1, 'rgba(241, 245, 249, 0.92)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle crisp rim highlight along the top edge of the drift
      ctx.beginPath();
      ctx.moveTo(0, height - pile[0]);
      for (let i = 1; i < bins - 1; i++) {
        const x0 = i * BIN_WIDTH;
        const y0 = height - pile[i];
        const x1 = (i + 1) * BIN_WIDTH;
        const y1 = height - pile[i + 1];
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    };

    const tick = () => {
      ctx.clearRect(0, 0, width, height);

      // Decay pointer velocity gradually when idle
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;

      const now = performance.now();
      const pointerFresh = pointer.active && now - pointer.lastMove < 160;

      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.swayPhase += f.swaySpeed;

        // Cursor wind push on nearby airborne flakes
        if (pointerFresh) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          const windRadius = 92;
          if (dist < windRadius && dist > 0.1) {
            const force = (1 - dist / windRadius) * 0.72;
            f.vx += (pointer.vx * 0.11 + (dx / dist) * 0.65) * force;
            f.vy += (pointer.vy * 0.08 + (dy / dist) * 0.35) * force;
          }
        }

        if (f.kicked) {
          // Gravity brings sprayed snow back down cleanly
          f.vy += 0.14;
          f.vx *= 0.965;
          f.x += f.vx;
          f.y += f.vy;
        } else {
          f.vx *= 0.96;
          f.vy = Math.min(2.6, Math.max(0.55, f.vy * 0.985 + 0.02));
          f.x += f.vx + Math.sin(f.swayPhase) * f.swayAmp;
          f.y += f.vy;
        }

        // Horizontal wrapping
        if (f.x > width + 8) f.x = -8;
        if (f.x < -8) f.x = width + 8;

        // Check landing on accumulated snowbank
        const binIdx = Math.max(0, Math.min(bins - 1, Math.floor(f.x / BIN_WIDTH)));
        const surfaceY = height - pile[binIdx];

        if (f.y + f.radius >= surfaceY && f.vy > 0) {
          depositSnow(f.x, f.kicked ? f.radius * 0.9 : f.radius * 0.52);
          if (f.kicked) {
            flakes.splice(i, 1);
            continue;
          } else {
            // Recycle base flake at top
            f.x = Math.random() * width;
            f.y = -6 - Math.random() * 14;
            f.vx = (Math.random() - 0.5) * 0.35;
            f.vy = 0.7 + Math.random() * 1.2;
          }
        } else if (f.y > height + 16) {
          if (f.kicked) {
            flakes.splice(i, 1);
            continue;
          }
          f.x = Math.random() * width;
          f.y = -6;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
        ctx.fill();
      }

      relaxPile();
      drawPile();

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', resize);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
