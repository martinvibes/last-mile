/** The drawing behind the hero: a telegraph line at first light, with one wire for each service. A question runs down its wire to the horizon and back. */
const X = 9, HEIGHT = 9.2, EYE = 1.7, STEP = 15, FIRST = 12, FAR = 26; // metres; FAR counts poles
const ARMS = [[9, 8, 3.7], [8.05, 8, 3.7], [7.1, 6, 2.8]] as const; // height, wires, width: 22 wires
const WIRES = ARMS.flatMap(([y, n, w]) => Array.from({ length: n }, (_, i) => ({ y: y + 0.16, x: X - w / 2 + 0.12 + (i * (w - 0.24)) / (n - 1) })));
const SAG = 0.55;

type Signal = { wire: number; from: number; to: number; start: number; ms: number; bright: number; done?: () => void };

export function scene(canvas: HTMLCanvasElement, sky: HTMLElement) {
  const g = canvas.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, hy = 0, vx = 0, f = 0, back: HTMLCanvasElement, signals: Signal[] = [], chosen = 0, frame = 0, seen = true, glow = 0, wish = 0, idle = 0;

  const at = (x: number, y: number, z: number): [number, number] => [vx + (f * x) / z, hy - (f * (y - EYE)) / z];
  const onWire = (i: number, z: number) => { const t = (((z - FIRST) / STEP) % 1 + 1) % 1; return at(WIRES[i].x, WIRES[i].y - SAG * 4 * t * (1 - t), z); };
  const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`;

  function wire(c: CanvasRenderingContext2D, i: number, near: number, far: number) {
    c.beginPath();
    for (let z = near, first = true; z < far; z *= 1.025, first = false) { const [x, y] = onWire(i, z); if (first) c.moveTo(x, y); else c.lineTo(x, y); }
  }

  /** Everything that does not move, drawn once for each size. */
  function paint() {
    back = document.createElement('canvas'); back.width = canvas.width; back.height = canvas.height;
    const c = back.getContext('2d')!, scale = canvas.width / W;
    c.scale(scale, scale);
    const s = c.createLinearGradient(0, 0, 0, hy);
    for (const [p, k] of [[0, '#0a252c'], [0.45, '#14414a'], [0.74, '#33686c'], [0.9, '#8fa58f'], [0.97, '#e2c892'], [1, '#f7dfab']] as const) s.addColorStop(p, k);
    c.fillStyle = s; c.fillRect(0, 0, W, hy + 1);
    const dim = c.createRadialGradient(vx, hy, 0, vx, hy, Math.max(W, 900) * 0.75); // the light is where the line meets the horizon
    dim.addColorStop(0, 'rgb(255 236 196 / .5)'); dim.addColorStop(0.16, 'rgb(247 214 158 / .16)'); dim.addColorStop(0.45, 'rgb(12 42 49 / .28)'); dim.addColorStop(1, 'rgb(9 33 40 / .82)');
    c.fillStyle = dim; c.fillRect(0, 0, W, hy + 1);
    // Two low ridges and the ground.
    for (const [lift, k, seed] of [[0.02, '#5f7d74', 1.7], [0.009, '#1c4447', 4.1]] as const) {
      c.beginPath(); c.moveTo(0, hy + 2);
      for (let x = 0; x <= W; x += 6) { const u = x / Math.max(W, 900) + seed; c.lineTo(x, hy - H * lift * (0.55 + 0.45 * Math.sin(u * 5.1) + 0.25 * Math.sin(u * 13.7))); }
      c.lineTo(W, hy + 2); c.fillStyle = k; c.fill();
    }
    const land = c.createLinearGradient(0, hy, 0, Math.min(H, hy + 260));
    land.addColorStop(0, '#113238'); land.addColorStop(0.18, '#0a2227'); land.addColorStop(1, '#071a1e');
    c.fillStyle = land; c.fillRect(0, hy, W, H - hy);
    // Wires: they catch the light far off and fade towards us.
    c.lineCap = 'round';
    for (let i = 0; i < WIRES.length; i++) for (const [a, b, o, w] of [[3, FIRST, 0.34, 1.1], [FIRST, 27, 0.5, 0.95], [27, 57, 0.62, 0.8], [57, 400, 0.45, 0.6]] as const) { wire(c, i, a, b); c.strokeStyle = `rgb(6 26 30 / ${o + 0.3})`; c.lineWidth = w; c.stroke(); }
    for (let k = FAR; k >= 0; k--) {
      const z = FIRST + k * STEP, tone = mix([5, 22, 26], [88, 112, 102], Math.min(1, k / 11)), m = f / z;
      const [x, top] = at(X, HEIGHT, z), [, foot] = at(X, 0, z);
      c.fillStyle = tone;
      const half = 0.13 * m;
      c.beginPath(); c.moveTo(x - half * 0.75, top); c.lineTo(x + half * 0.75, top); c.lineTo(x + half * 1.15, foot); c.lineTo(x - half * 1.15, foot); c.fill();
      for (const [y, , w] of ARMS) { const [l, t] = at(X - w / 2, y, z); c.fillRect(l, t, w * m, Math.max(0.6, 0.13 * m)); }
      if (k < 6) for (const p of WIRES) { const [px, py] = at(p.x, p.y, z); c.fillRect(px - 0.05 * m, py - 0.02 * m, 0.1 * m, 0.2 * m); }
    }
  }

  function draw(now: number) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0);
    const scale = canvas.width / W; g.setTransform(scale, 0, 0, scale, 0, 0); g.lineCap = 'round';
    glow += (wish - glow) * 0.08;
    if (glow > 0.01) { const r = Math.max(W, 900) * 0.26, l = g.createRadialGradient(vx, hy, 0, vx, hy, r); l.addColorStop(0, `rgb(255 240 205 / ${0.6 * glow})`); l.addColorStop(1, 'rgb(255 226 170 / 0)'); g.fillStyle = l; g.fillRect(vx - r, hy - r, 2 * r, r); }
    wire(g, chosen, 3, 400); g.strokeStyle = 'rgb(255 226 170 / .9)'; g.lineWidth = 1.3; g.stroke();
    signals = signals.filter((s) => {
      const t = Math.min(1, (now - s.start) / s.ms), z = s.from * (s.to / s.from) ** t, [x, y] = onWire(s.wire, z);
      const tail = s.to > s.from ? [Math.max(3, z * 0.72), z] : [z, z * 1.38];
      wire(g, s.wire, tail[0], tail[1]); g.strokeStyle = `rgb(255 244 214 / ${s.bright})`; g.lineWidth = 1 + 14 / z; g.stroke();
      const r = 5 + 190 / z, l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, `rgb(255 248 226 / ${s.bright})`); l.addColorStop(0.25, `rgb(255 226 160 / ${0.55 * s.bright})`); l.addColorStop(1, 'rgb(255 214 140 / 0)');
      g.fillStyle = l; g.fillRect(x - r, y - r, 2 * r, 2 * r);
      if (t === 1) s.done?.();
      return t < 1;
    });
  }

  function tick(now: number) {
    frame = 0;
    if (now > idle) { if (idle) signals.push({ wire: Math.floor(Math.random() * WIRES.length), from: 4, to: 260, start: now, ms: 3600, bright: 0.4 }); idle = now + 2600; }
    draw(now); run();
  }
  const run = () => { if (!frame && seen && !still.matches && !document.hidden) frame = requestAnimationFrame(tick); };
  const refresh = () => { if (still.matches) draw(performance.now()); else run(); };

  function size() {
    const box = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (!box.width) return;
    W = box.width; H = box.height; hy = sky.offsetHeight; vx = W * (W < 760 ? 0.38 : 0.55); f = W < 760 ? 400 : Math.max(W * 0.72, 640);
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    paint(); draw(performance.now()); run();
  }
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run); still.addEventListener('change', refresh);
  size();

  const send = (from: number, to: number, ms: number) => new Promise<void>((done) => { if (still.matches || !seen || document.hidden) return done(); signals.push({ wire: chosen, from, to, start: performance.now(), ms, bright: 1, done }); run(); setTimeout(done, ms + 400); });
  return {
    /** Lights the wire of the service that will be asked. */
    choose(i: number) { chosen = i % WIRES.length; refresh(); },
    async out() { await send(4, 300, 900); wish = 1; },
    async home() { wish = 0; await send(300, 4, 700); },
  };
}
