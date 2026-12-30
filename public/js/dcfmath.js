// Forward DCF: cost of capital, unlevered cash flow, value per share, and sensitivity.
const Dcf = (() => {
  const n = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
  // All rates are decimals. Money is in millions of dollars.
  function wacc(m) { const ke = m.rf + m.beta * m.erp, kd = m.kd * (1 - m.tax), E = Math.max(0, n(m.cap)), Dt = Math.max(0, n(m.debt)), V = E + Dt, we = V ? E / V : 1; return { ke, kd, we, wd: 1 - we, calc: we * ke + (1 - we) * kd, use: m.own ? m.mine : we * ke + (1 - we) * kd }; }
  function run(m, o = {}) { // o overrides any input, for "what if"
    const x = { ...m, ...o }, W = o.w ?? wacc(x).use, N = x.years, rows = []; let rev = x.rev, pv = 0;
    for (let i = 1; i <= N; i++) { const f = N > 1 ? (i - 1) / (N - 1) : 1, g = x.g0 + (x.g1 - x.g0) * f, was = rev; rev *= 1 + g; const mg = x.m0 + (x.m1 - x.m0) * i / N, ebit = rev * mg, tax = Math.max(0, ebit) * x.tax, da = rev * x.da, cx = rev * x.capex, wc = (rev - was) * x.nwc, fcf = ebit - tax + da - cx - wc, t = i - .5, p = fcf * (1 + W) ** -t; pv += p; rows.push({ y: i, g, rev, mg, ebit, tax, da, cx, wc, fcf, pv: p }); }
    const L = rows[N - 1], bad = !x.exit && W <= x.tg + .0025, tv = x.exit ? (L.ebit + L.da) * x.mult : L.fcf * (1 + x.tg) / (W - x.tg), tpv = tv * (1 + W) ** -(x.exit ? N : N - .5), ev = pv + tpv, eq = ev + n(x.cash) - n(x.debt);
    return { W, rows, pv, tv, tpv, ev, eq, per: bad ? null : Math.max(0, eq / x.shares), under: eq < 0, share: tpv / ev, bad };
  }
  const per = (m, o) => run(m, o).per;
  // Margins on different bases. c: {annual, quarters, ltm}. Each returns {om, da, capex} as shares of sales.
  const part = (a, k) => { const u = a.filter(x => x && x.rev > 0 && typeof k(x) === 'number' && isFinite(k(x))); const r = u.reduce((s, x) => s + x.rev, 0); return r ? u.reduce((s, x) => s + k(x), 0) / r : null; };
  const mix = a => ({ om: part(a, x => x.op), da: part(a, x => x.ebitda != null && x.op != null ? x.ebitda - x.op : null), capex: part(a, x => x.capex == null ? null : Math.abs(x.capex)), rev: a.reduce((s, x) => s + (x.rev || 0), 0) });
  function bases(c) { if (!c) return []; const A = (c.annual || []).filter(x => x.rev > 0), Q = (c.quarters || []).filter(x => x.rev > 0), out = [], fy = p => (/(\d{4})\s*$/.exec(p || '') || [])[1];
    if (c.ltm && c.ltm.rev > 0) out.push({ k: 'ltm', l: 'Last 12 months', ...mix([c.ltm]) });
    const lastY = A.length ? A.at(-1).end : '', y = Q.length ? fy(Q.at(-1).p) : null, z = lastY && Q.every(x => x.end) ? Q.filter(x => x.end > lastY) : y ? Q.filter(x => fy(x.p) === y) : []; if (z.length && z.length < 5) out.push({ k: 'ytd', l: 'This year so far', note: `${z.length} quarter${z.length > 1 ? 's' : ''}, to ${z.at(-1).p}`, ...mix(z) });
    if (Q.length) out.push({ k: 'q', l: 'Latest quarter', note: Q.at(-1).p, ...mix(Q.slice(-1)) });
    if (A.length) out.push({ k: 'fy', l: 'Last full year', note: A.at(-1).p, ...mix(A.slice(-1)) }); if (A.length >= 3) out.push({ k: 'y3', l: '3-year average', ...mix(A.slice(-3)) }); if (A.length >= 5) out.push({ k: 'y5', l: '5-year average', ...mix(A.slice(-5)) });
    if (A.length >= 3) { const b = [...A].filter(x => x.op != null).sort((p, q) => q.op / q.rev - p.op / p.rev); if (b.length > 1) out.push({ k: 'hi', l: 'Best year', note: b[0].p, ...mix([b[0]]) }, { k: 'lo', l: 'Worst year', note: b.at(-1).p, ...mix([b.at(-1)]) }); } return out.filter(b => b.om != null); }
  return { wacc, run, per, bases };
})();
export default Dcf;
