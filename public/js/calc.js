// Tracker calculations, matching the formulas in TrackerAaz v3.
const Calc = (() => {
  const BENCH = [{ sym: 'SPY', ex: 'NYSEARCA', l: 'S&P 500 (SPY)' }, { sym: 'QQQ', ex: 'NASDAQ', l: 'Nasdaq 100 (QQQ)' }, { sym: 'URTH', ex: 'NYSEARCA', l: 'World (URTH)' }];
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, isN = v => typeof v === 'number' && isFinite(v);
  const defStop = set => (set.defstop ?? 10) / 100;
  function hold(p, info = {}, A, set) { // risk figures for one open position
    const dir = p.q > 0 ? 1 : -1, own = isN(info.stop) ? info.stop : p.stop, stop = own ?? defStop(set), at = p.avg * (1 - dir * stop);
    const risk = Math.max(0, p.q * (p.price - at)), w = p.value / A.nav, maxw = info.maxw > 0 ? info.maxw : stop > 0 ? set.risk / 100 / stop : null;
    return { dir, stop, assumed: own == null, at, dist: dir * (p.price - at) / p.price, risk, riskw: risk / A.nav, w, maxw, over: maxw != null && Math.abs(w) > maxw + 1e-9, overRisk: risk / A.nav > set.risk / 100 };
  }
  const symGain = (trades, gains) => { const m = {}; for (const t of trades) if (gains[t.id] != null) m[t.sym] = (m[t.sym] || 0) + gains[t.id]; return m; };
  function returns(nav) { const k = Object.keys(nav).sort(), r = []; for (let i = 1; i < k.length; i++) r.push(nav[k[i]] / nav[k[i - 1]] - 1); return r; }
  function ratios(nav, rf) {
    const r = returns(nav); if (r.length < 3) return null; const m = mean(r), d = rf / 252, sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1)), dn = Math.sqrt(mean(r.map(x => Math.min(0, x - d) ** 2)));
    let hi = -Infinity, dd = 0; for (const k of Object.keys(nav).sort()) { hi = Math.max(hi, nav[k]); dd = Math.min(dd, nav[k] / hi - 1); }
    return { n: r.length, ret: m * 252, vol: sd * Math.sqrt(252), down: dn * Math.sqrt(252), sharpe: sd ? (m - d) / sd * Math.sqrt(252) : null, sortino: dn ? (m - d) / dn * Math.sqrt(252) : null, dd };
  }
  function score(A, trades, names, set, nav) {
    const sec = {}, mix = { active: 0, def: 0, bond: 0 }; let beta = 0, risk = 0, over = 0, overRisk = 0;
    for (const p of A.pos) { const i = names[p.sym] || {}, h = hold(p, i, A, set), s = sec[i.sector || 'Unassigned'] ||= { long: 0, short: 0 };
      p.q > 0 ? s.long += p.value : s.short -= p.value; beta += p.value * (i.beta ?? 1); risk += h.risk; over += h.over; overRisk += h.overRisk;
      if (p.q > 0) mix[i.role === 'Bond' ? 'bond' : i.role === 'Defensive' ? 'def' : 'active'] += p.value; }
    const ex = trades.filter(t => t.action === 'SELL' || t.action === 'COVER'), g = ex.map(t => A.gains[t.id] || 0), win = g.filter(x => x > 0), loss = g.filter(x => x < 0), sum = a => a.reduce((x, y) => x + y, 0);
    const held = new Set(A.pos.map(p => p.sym)), closed = Object.entries(symGain(trades, A.gains)).filter(([s]) => !held.has(s)).map(([sym, gain]) => { const op = trades.filter(t => t.sym === sym && (t.action === 'BUY' || t.action === 'SHORT')), cost = sum(op.map(t => t.qty * t.price)); return { sym, gain, cost, side: op[0] && op[0].action === 'SHORT' ? 'Short' : 'Long', ret: cost ? gain / cost : 0, last: trades.filter(t => t.sym === sym).at(-1).date }; });
    return { sec, mix, beta: beta / A.nav, risk, over, overRisk, exits: ex.length, wins: win.length, losses: loss.length, rate: ex.length ? win.length / ex.length : null, avgWin: win.length ? mean(win) : 0, avgLoss: loss.length ? mean(loss) : 0, factor: loss.length ? sum(win) / -sum(loss) : null, closed, unreal: A.pos.reduce((a, p) => a + p.gain, 0), r: ratios(nav, (set.rf ?? 4.25) / 100) };
  }
  const days = (d, today) => /^\d{4}-\d\d-\d\d$/.test(d || '') ? Math.round((Date.parse(d) - Date.parse(today)) / 864e5) : null;
  const next = (cats, sym, today) => cats.filter(c => c.tk === sym && c.status !== 'News' && c.date >= today).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  const RULES = { maxpos: 10, wait: 60, gap: 5, exp: 8, rr: 2 };
  function gate(d, price, ev, rules, risk, nav, today) {
    const R = { ...RULES, ...rules }, dd = ev ? days(ev.date, today) : null, all = [d.lo, d.mid, d.hi, d.plo, d.pmid, d.phi].every(isN), three = [d.lo, d.mid, d.hi].every(isN) && price > 0;
    const gap = isN(d.cons) && isN(d.mine) && d.cons !== 0 ? d.mine / d.cons - 1 : null, exp = all && price > 0 ? (d.side === 'Short' ? -1 : 1) * ((d.lo * d.plo + d.mid * d.pmid + d.hi * d.phi) / price - 1) : null, rr = three && price !== d.lo ? Math.abs(d.hi - price) / Math.abs(price - d.lo) : null, e = 1e-9;
    const checks = [[dd != null && dd <= R.wait, 'No catalyst date inside the window'], [gap != null && Math.abs(gap) + e >= R.gap / 100, 'No number that differs from consensus'], [all && Math.abs(d.plo + d.pmid + d.phi - 1) < .001, 'Prices or chances'], [exp != null && exp + e >= R.exp / 100, 'Expected return below the rule'], [rr != null && rr + e >= R.rr, 'Reward / risk below the rule'], [!!(d.exit || '').trim(), 'No exit written']];
    const size = isN(d.lo) && price > 0 && d.lo !== price ? Math.min(nav * R.maxpos / 100, nav * risk / 100 / Math.abs(d.lo / price - 1)) : null, miss = checks.find(c => !c[0]);
    return { days: dd, gap, exp, rr, size, passed: checks.filter(c => c[0]).length, first: miss ? miss[1] : 'All six checks pass' };
  }
  const AUTO = /^(Initial|New short entry$|Added \d+ shares|Added to long|Closed (full|remaining|OMSE)|Covered \d|Trimmed \d|Separate short|Option:)/;
  const reason = (t, opts) => { const n = [t.note, t.post].filter(Boolean).join(' '); return !!(opts.some(o => o.id2 === t.sym && o.thesis) || (n && (t.src === 'app' || !AUTO.test(n)))); };
  const phase = (t, ph) => { const p = ph.filter(x => x.from && x.from <= t.date).sort((a, b) => a.from < b.from ? 1 : -1)[0]; return p ? p.name : ''; };
  function phaseRow(p, trades, ph, gains, opts) { const T = trades.filter(t => t.action !== 'SPLIT' && t.action !== 'CASH' && phase(t, ph) === p.name), en = T.filter(t => t.action === 'BUY' || t.action === 'SHORT'), ex = T.filter(t => t.action === 'SELL' || t.action === 'COVER'), f = (a, k) => a.length ? a.filter(k).length / a.length : null;
    return { n: T.length, entries: en.length, reason: f(T, t => reason(t, opts)), stop: f(en, t => t.stop != null), exit: f(ex, t => t.why), pnl: ex.reduce((a, t) => a + (gains[t.id] || 0), 0) }; }
  const at = (m, d) => { const k = Object.keys(m || {}).filter(x => x <= d).sort().at(-1); return k ? m[k] : null; };
  function months(nav, bench, start, beta) {
    const k = Object.keys(nav).sort(); if (!k.length) return []; const out = [], one = d => Object.fromEntries(BENCH.map(b => [b.sym, at(bench[b.sym], d)])), ends = {}; for (const d of k) ends[d.slice(0, 7)] = d;
    let prev = { nav: start, b: one(k[0]) }; const base = prev;
    for (const m of Object.keys(ends).sort()) { const d = ends[m], c = { nav: nav[d], b: one(d) }, r = (x, y) => x && y ? x / y - 1 : null; out.push({ m, d, nav: c.nav, ret: r(c.nav, prev.nav), cum: r(c.nav, start), b: Object.fromEntries(BENCH.map(({ sym: s }) => [s, { ret: r(c.b[s], prev.b[s]), cum: r(c.b[s], base.b[s]) }])) }); prev = c; }
    for (const x of out) { const s = x.b.SPY.ret; x.alpha = s == null ? null : x.ret - s; x.adj = s == null ? null : x.ret - beta * s; } return out;
  }
  function weeks(nav, start) { const w = {}; for (const d of Object.keys(nav).sort()) { const x = new Date(d + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + (5 - x.getUTCDay() + 7) % 7); w[x.toISOString().slice(0, 10)] = nav[d]; } let p = start; return Object.keys(w).sort().map(d => { const o = { d, nav: w[d], chg: w[d] - p, ret: w[d] / p - 1 }; p = w[d]; return o; }); }
  // Work out account value for days the page was not opened, from that day's closes.
  function fill(day, trades, closes, start, last) { const r = Core.replay(trades.filter(t => t.date <= day), start); let long = 0, short = 0; for (const p of r.pos) { const v = p.q * (closes[p.sym] || last[p.sym] || p.avg); v > 0 ? long += v : short -= v; } return { nav: Math.round((r.cash + long - short) * 100) / 100, long: Math.round(long * 100) / 100, short: Math.round(short * 100) / 100 }; }
  const missed = (f, now) => { const out = [], today = now.slice(0, 10); let d = Core.nextDay(f); while (d < today || (d === today && now.slice(11) >= '16:30')) { out.push(d); d = Core.nextDay(d); } return out.slice(0, 12); };
  return { BENCH, RULES, ratios, hold, symGain, score, days, next, gate, reason, phase, phaseRow, months, weeks, fill, missed, isN };
})();

