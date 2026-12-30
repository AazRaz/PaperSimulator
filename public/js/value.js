// Valuation maths: DCF, reverse DCF, price ranges, comparisons and yields.
const Val = (() => {
  function path(g0, g1, n, shape) { // yearly growth, in decimals
    return Array.from({ length: n }, (_, i) => { const f = n > 1 ? i / (n - 1) : 1, line = g0 + (g1 - g0) * f; return shape === 'flat' ? g0 : shape === 'cycle' ? line + Math.abs(g0 - g1) * .5 * Math.sin(i * Math.PI / 2 + Math.PI / 2) * (1 - f) - (i % 4 === 2 ? .08 : 0) : line; });
  }
  function dcf(m, s) { // m: shared inputs, s: scenario {g0, g1, m1}. Money in millions.
    const n = m.years, G = path(s.g0, s.g1, n, m.shape), rows = []; let rev = m.rev, pv = 0;
    for (let i = 0; i < n; i++) { rev *= 1 + G[i]; const mg = m.m0 + (s.m1 - m.m0) * (i + 1) / n, f = rev * mg, t = m.mid ? i + .5 : i + 1, d = (1 + m.r) ** -t; pv += f * d; rows.push({ y: i + 1, g: G[i], rev, mg, fcf: f, pv: f * d }); }
    const last = rows[n - 1].fcf, tv = m.exit ? last * m.mult : m.r > m.tg ? last * (1 + m.tg) / (m.r - m.tg) : NaN, tpv = tv * (1 + m.r) ** -(m.mid && !m.exit ? n - .5 : n), ev = pv + tpv, eq = ev + (m.useCash ? m.cash : 0), sh = m.shares * (1 + (m.useDil ? m.dil : 0)) ** n;
    return { rows, pv, tv, tpv, ev, eq, per: eq / sh, tshare: tpv / ev };
  }
  function solve(f, lo, hi, want) { let a = f(lo) - want, b = f(hi) - want; if (!isFinite(a) || !isFinite(b) || a * b > 0) return null; for (let i = 0; i < 80; i++) { const x = (lo + hi) / 2, c = f(x) - want; if (a * c <= 0) hi = x; else { lo = x; a = c; } } return (lo + hi) / 2; }
  const revGrowth = (m, s, price) => solve(g => dcf({ ...m, shape: 'flat' }, { ...s, g0: g, g1: g }).per, -.5, 1.5, price);
  const revMargin = (m, s, price) => solve(x => dcf(m, { ...s, m1: x }).per, -.2, .95, price);
  const revRate = (m, s, price) => solve(r => dcf({ ...m, r }, s).per, Math.max(.01, m.exit ? .01 : m.tg + .005), .6, price);
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (a, p) => { const i = (a.length - 1) * p, l = Math.floor(i); return a[l] + (a[Math.min(l + 1, a.length - 1)] - a[l]) * (i - l); };
  // Many possible price paths: each draws its own fair value, then moves unevenly towards it.
  function sim(m, scen, w, price, o) { const R = rng(7), z = () => Math.sqrt(-2 * Math.log(R() || 1e-9)) * Math.cos(2 * Math.PI * R()), N = o.n || 2000, T = Math.round(o.h * 12), dt = 1 / 12, all = Array.from({ length: T + 1 }, () => new Float64Array(N)), keep = [], tot = w[0] + w[1] + w[2];
    for (let k = 0; k < N; k++) { const u = R() * tot, s = scen[u < w[0] ? 0 : u < w[0] + w[1] ? 1 : 2], e = z(), v = Math.max(price * .02, dcf({ ...m, r: Math.max(m.exit ? .01 : m.tg + .01, m.r + z() * .005) }, { g0: s.g0 + z() * Math.max(.02, Math.abs(s.g0) * .15), g1: s.g1 + z() * .005, m1: s.m1 * (1 + z() * .1) }).per || 0);
      const end = Math.log(price) + o.pull * Math.log(v / price) + o.h * Math.log(1 + m.r) + e * o.vol * Math.sqrt(o.h) * (1 - o.pull), W = [0]; for (let i = 1; i <= T; i++) W.push(W[i - 1] + z() * o.vol * Math.sqrt(dt));
      const p = []; for (let i = 0; i <= T; i++) { const f = i / T, x = Math.exp(Math.log(price) + (end - Math.log(price)) * f + W[i] - f * W[T]); all[i][k] = x; if (k < 5) p.push(x); } if (k < 5) keep.push(p); }
    const q = all.map(a => { const b = Float64Array.from(a).sort(); return [.1, .25, .5, .75, .9].map(x => pick(b, x)); }), fin = all[T]; return { q, keep, loss: fin.filter(x => x < price).length / N, dbl: fin.filter(x => x > 2 * price).length / N, med: q[T][2] }; }
  const median = a => { a = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return a.length ? pick(a, .5) : null; };
  function multiples(c, price, cap) { // c: company record; cap in millions of US dollars
    const fx = c && c.fx || 1, y = c && c.ltm || {}, nc = c && c.cash != null ? ((c.cash || 0) - (c.debt || 0)) * fx : null, ev = cap && nc != null ? cap - nc : null, d = (a, b) => a > 0 && b > 0 ? a / b : null;
    return { cap, ev, evs: d(ev, y.rev * fx), eve: d(ev, y.ebitda * fx), pfcf: d(cap, y.fcf * fx), ps: d(cap, y.rev * fx), gm: y.rev ? y.gp / y.rev : null, om: y.rev ? y.op / y.rev : null, fm: y.rev ? y.fcf / y.rev : null, nc };
  }
  function implied(c, price, cap, med, pe) { const x = multiples(c, price, cap), sh = cap / price, fx = c && c.fx || 1, y = c && c.ltm || {}, out = []; const add = (l, m, own, eq) => { if (m > 0 && own > 0 && eq != null && isFinite(eq)) out.push({ l, med: m, own, per: eq / sh }); };
    add('P/E', med.pe, pe, pe > 0 ? cap / pe * med.pe : null); add('EV / sales', med.evs, x.evs, x.nc == null ? null : med.evs * y.rev * fx + x.nc); add('EV / EBITDA', med.eve, x.eve, x.nc == null ? null : med.eve * y.ebitda * fx + x.nc); add('P / free cash flow', med.pfcf, x.pfcf, med.pfcf * y.fcf * fx); return out; }
  function line(h, y) { const t0 = Date.parse(h.d[0]); return h.c.map((c, i) => c / h.c[0] * (1 + (y || 0)) ** ((Date.parse(h.d[i]) - t0) / 31557600000)); } // price, or price plus income at yearly yield y
  function stats(v, per) { const r = v.slice(1).map((x, i) => Math.log(x / v[i])), m = r.reduce((a, b) => a + b, 0) / r.length, sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, r.length - 1)); let hi = 0, dd = 0; for (const x of v) { hi = Math.max(hi, x); dd = Math.min(dd, x / hi - 1); } return { tot: v.at(-1) / v[0] - 1, yr: (v.at(-1) / v[0]) ** (per / Math.max(1, v.length - 1)) - 1, vol: sd * Math.sqrt(per), dd }; }
  function corr(a, b) { const m = new Map(b.d.map((d, i) => [d, b.c[i]])), x = [], y = []; let p = null; a.d.forEach((d, i) => { if (!m.has(d)) return; const c = [a.c[i], m.get(d)]; if (p) { x.push(Math.log(c[0] / p[0])); y.push(Math.log(c[1] / p[1])); } p = c; }); if (x.length < 8) return null; const mx = x.reduce((s, v) => s + v, 0) / x.length, my = y.reduce((s, v) => s + v, 0) / y.length; let c = 0, vx = 0, vy = 0; x.forEach((v, i) => { c += (v - mx) * (y[i] - my); vx += (v - mx) ** 2; vy += (y[i] - my) ** 2; }); return c / Math.sqrt(vx * vy); }
  const interp = (pts, x) => { pts = pts.filter(p => p[1] > 0); if (!pts.length) return null; if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts.at(-1)[1]; };
  const owed = (d, trades, start) => { const p = Core.replay(trades.filter(t => t.date < d.ex), start).pos.find(p => p.sym === d.tk); return p ? p.q : 0; }; // shares held going into the ex-dividend day
  return { path, dcf, revGrowth, revMargin, revRate, sim, median, multiples, implied, line, stats, corr, interp, owed };
})();
