import { ReactNode, useEffect, useRef } from 'react';

const SUN = [63, 203, 232];
const TWILIGHT = [14, 58, 92];
const ABYSS = [5, 15, 24];
const MAX_DEPTH = 7000;

export function sinkDuration(from: number, to: number, points: number): number {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!(to > from) || points <= 0) return reduced ? 0 : 420;
  const tierMs = 2500 + Math.round(Math.min(1, points / 100) * 1500);
  const travel = ((to - from) / 1.67) * 1000;
  return Math.min(reduced ? 600 : 4000, Math.max(reduced ? 160 : tierMs, travel));
}

function mix(a: number[], b: number[], t: number): string {
  const u = Math.min(1, Math.max(0, t));
  const c = a.map((channel, index) => Math.round(channel + (b[index] - channel) * u));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function water(depth: number): string {
  const t = Math.min(1, Math.max(0, depth / MAX_DEPTH));
  if (t < 0.42) return mix(SUN, TWILIGHT, t / 0.42);
  return mix(TWILIGHT, ABYSS, (t - 0.42) / 0.58);
}

function ease(p: number): number {
  return (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, p)))) / 2;
}

type Particle = { x: number; world: number; r: number; layer: number };
type Streak = { edge: number; world: number; w: number };

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export function OceanDive({
  targetDepth,
  points,
  sinkToken,
  verdict,
  peers,
  onArrive,
  onDepth,
  children,
}: {
  targetDepth: number;
  points: number;
  sinkToken: number;
  verdict: boolean;
  peers?: { id: string; depth: number; color: string; mine?: boolean; name?: string }[];
  onArrive?: () => void;
  onDepth?: (depth: number) => void;
  children?: ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const depthRef = useRef(0);
  const speedRef = useRef(0);
  const pillRef = useRef<HTMLSpanElement>(null);
  const gaugeRef = useRef<HTMLDivElement>(null);
  const landRef = useRef<HTMLDivElement>(null);
  const arriveRef = useRef(onArrive);
  const depthCb = useRef(onDepth);
  arriveRef.current = onArrive;
  depthCb.current = onDepth;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    const particles: Particle[] = [];
    for (let layer = 0; layer < 3; layer += 1) {
      const count = 28 + layer * 10;
      for (let i = 0; i < count; i += 1) {
        particles.push({
          x: hash(layer * 100 + i),
          world: hash(layer * 300 + i * 7) * 8000,
          r: 1.2 + hash(i * 13 + layer) * (layer === 2 ? 2.4 : 1.4),
          layer,
        });
      }
    }
    const streaks: Streak[] = Array.from({ length: 46 }, (_, i) => ({
      edge: i < 23 ? 0 : 1,
      world: hash(i + 4) * 7000,
      w: 1 + hash(i + 9) * 1.6,
    }));
    const factors = [0.55, 1.1, 1.7];
    let frame = 0;
    let glideFrom = depthRef.current;
    let glideTo = depthRef.current;
    let glideStart = performance.now();
    let glideMs = 0;
    let arrived = true;
    let token = 0;
    const peerShown = new Map<string, { from: number; to: number; start: number; ms: number }>();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const step = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = canvas.width / Math.max(1, rect.width);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;
      const p = glideMs <= 0 ? 1 : Math.min(1, (now - glideStart) / glideMs);
      const eased = ease(p);
      const depth = glideFrom + (glideTo - glideFrom) * eased;
      const speed = glideMs > 0 && p < 1 ? Math.sin(Math.PI * p) : 0;
      depthRef.current = depth;
      speedRef.current = speed;
      if (pillRef.current) pillRef.current.textContent = `${Math.round(depth).toLocaleString()}m`;
      depthCb.current?.(depth);

      const ppm = Math.max(0.12, h / 2600);
      const youY = h * 0.38;

      if (landRef.current) {
        const marks = landRef.current.querySelectorAll<HTMLElement>('[data-depth]');
        marks.forEach((mark) => {
          const at = Number(mark.dataset.depth);
          mark.style.top = `${youY + (at - depth) * ppm}px`;
        });
      }
      if (gaugeRef.current) {
        const marks = gaugeRef.current.querySelectorAll<HTMLElement>('[data-depth]');
        marks.forEach((mark) => {
          const at = Number(mark.dataset.depth);
          mark.style.top = `${youY + (at - depth) * ppm}px`;
        });
        gaugeRef.current.querySelectorAll<HTMLElement>('[data-peer]').forEach((mark) => {
          const id = mark.dataset.peer || '';
          const goal = Number(mark.dataset.goal);
          let glide = peerShown.get(id);
          if (!glide || glide.to !== goal) {
            const from = glide ? glide.from + (glide.to - glide.from) * ease(Math.min(1, (now - glide.start) / glide.ms)) : goal;
            glide = { from, to: goal, start: now, ms: sinkDuration(from, goal, Math.max(1, goal - from)) };
            peerShown.set(id, glide);
          }
          const pp = glide.ms <= 0 ? 1 : Math.min(1, (now - glide.start) / glide.ms);
          const shown = glide.from + (glide.to - glide.from) * ease(pp);
          mark.style.top = `${youY + (shown - depth) * ppm}px`;
        });
      }

      const top = water(Math.max(0, depth - 500));
      const bottom = water(depth + 1100);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, top);
      sky.addColorStop(1, bottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const particle of particles) {
        const factor = factors[particle.layer];
        const span = h / ppm + 200;
        const rel = particle.world - depth * factor;
        const wrapped = ((rel % span) + span) % span;
        const y = wrapped * ppm - 40;
        const stretch = 1 + speed * (1.4 + particle.layer * 0.8);
        ctx.globalAlpha = 0.28 + particle.layer * 0.18;
        ctx.fillStyle = particle.layer === 2 ? '#e8f7ff' : '#b7e7f4';
        ctx.beginPath();
        ctx.ellipse(particle.x * w, y, particle.r, particle.r * stretch, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (speed > 0.025) {
        const length = 8 + 52 * speed;
        ctx.strokeStyle = `rgba(232, 247, 255, ${0.18 + speed * 0.35})`;
        ctx.lineWidth = 1;
        for (const streak of streaks) {
          const span = h / ppm + 80;
          const rel = streak.world - depth * 1.35;
          const y = (((rel % span) + span) % span) * ppm;
          const x = streak.edge === 0 ? 10 + hash(streak.world) * 28 : w - 18 - hash(streak.world + 2) * 28;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + length);
          ctx.stroke();
        }
      }

      const sway = Math.sin(now / 1900) * (3 + 9 * speed) + Math.sin(now / 330) * speed * 3;
      const kx = w * 0.5 + sway;
      const ky = h * 0.46;
      if (speed >= 0.04) {
        for (let i = 0; i < 5; i += 1) {
          ctx.globalAlpha = 0.35 - i * 0.05;
          ctx.fillStyle = '#d7f6ff';
          ctx.beginPath();
          ctx.arc(kx - 8 + Math.sin(now / 200 + i) * 4, ky - 16 - i * (8 + speed * 10), 2 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(speed * 0.35);
      ctx.fillStyle = '#7ee7ff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-24, -7);
      ctx.lineTo(-24, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#041018';
      ctx.fillRect(6, -2, 3, 3);
      ctx.restore();

      if (!arrived && token > 0 && p >= 1) {
        arrived = true;
        arriveRef.current?.();
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const begin = (nextToken: number, nextDepth: number, nextPoints: number) => {
      if (nextToken === token) return;
      token = nextToken;
      if (nextToken <= 0) return;
      glideFrom = depthRef.current;
      glideTo = nextPoints <= 0 ? glideFrom : nextDepth;
      glideStart = performance.now();
      glideMs = sinkDuration(glideFrom, glideTo, nextPoints);
      arrived = false;
    };
    begin(sinkToken, targetDepth, points);
    const watch = window.setInterval(() => begin(sinkToken, targetDepth, points), 80);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.clearInterval(watch);
    };
  }, [targetDepth, points, sinkToken]);

  const landmarks = [0, 500, 1000, 1400, 2000, 2400, 3000, 3400, 4000, 5000, 5200, 6000, 7000];
  return (
    <div className={`ocean-dive ${verdict ? 'verdict' : ''}`}>
      <canvas ref={canvasRef} className="ocean-canvas" aria-hidden="true" />
      <div className="ocean-dim" />
      <div className="ocean-scan" />
      <div className="ocean-landmarks" ref={landRef} aria-hidden="true">
        {landmarks.map((mark) => (
          <span key={mark} data-depth={mark}>
            {mark === 0 ? '0m' : `${mark.toLocaleString()}m`}
          </span>
        ))}
      </div>
      <div className="ocean-gauge" ref={gaugeRef} aria-hidden="true">
        <i className="ocean-you">YOU ◄</i>
        {landmarks.map((mark) => (
          <span key={mark} data-depth={mark}>
            {mark === 0 ? '0' : `${Math.round(mark / 100) / 10}k`}
          </span>
        ))}
        {peers?.map((peer) => (
          <b key={peer.id} data-peer={peer.id} data-goal={peer.depth} style={{ color: peer.color }}>
            {peer.mine ? '' : peer.name}
          </b>
        ))}
      </div>
      <div className="ocean-pill">
        <span>Depth</span>
        <strong>
          <span ref={pillRef} data-testid="krillion-meters">
            0m
          </span>
        </strong>
      </div>
      <div className="ocean-stage">{children}</div>
    </div>
  );
}
