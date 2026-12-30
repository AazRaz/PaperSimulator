// Trading rules. No page or network code here, so it can be tested on its own.
const Core = (() => {
  const HOL = new Set(['2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24','2028-01-17','2028-02-21','2028-04-14','2028-05-29','2028-06-19','2028-07-04','2028-09-04','2028-11-23','2028-12-25']);
  const pad = n => String(n).padStart(2, '0');
  const ny = (d = new Date()) => { // New York time as 'YYYY-MM-DD HH:MM'
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  };
  const tradingDay = s => { const w = new Date(s + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6 && !HOL.has(s); };
  const nextDay = s => { const d = new Date(s + 'T12:00:00Z'); do { d.setUTCDate(d.getUTCDate() + 1); s = d.toISOString().slice(0, 10); } while (!tradingDay(s)); return s; };
  const isOpen = t => tradingDay(t.slice(0, 10)) && t.slice(11) >= '09:30' && t.slice(11) < '16:00';
  const session = t => { const d = t.slice(0, 10); return tradingDay(d) && t.slice(11) < '16:00' ? d : nextDay(d); };

  function replay(trades, start) {
    let cash = start, realized = 0; const pos = {}, gains = {};
    for (const t of [...trades].sort((a, b) => a.n - b.n)) {
      const p = pos[t.sym] || (pos[t.sym] = { sym: t.sym, ex: t.ex, q: 0, avg: 0, stop: null, note: '', opened: t.date });
      if (t.ex) p.ex = t.ex;
      if (t.action === 'SPLIT') { p.q *= t.qty; p.avg /= t.qty; continue; }
      if (t.action === 'CASH') { cash += t.price; realized += t.price; gains[t.id] = t.price; continue; }
      const s = t.action === 'BUY' || t.action === 'COVER' ? t.qty : -t.qty;
      cash -= s * t.price + (t.fee || 0); realized -= t.fee || 0;
      if (p.q === 0 || Math.sign(p.q) === Math.sign(s)) {
        if (p.q === 0) { p.opened = t.date; p.stop = null; p.note = ''; }
        p.avg = (Math.abs(p.q) * p.avg + Math.abs(s) * t.price) / (Math.abs(p.q) + Math.abs(s));
        if (t.stop != null) p.stop = t.stop;
        if (t.note) p.note = t.note;
      } else {
        const g = Math.abs(s) * (p.q > 0 ? t.price - p.avg : p.avg - t.price); realized += g; gains[t.id] = g;
      }
      p.q += s; if (Math.abs(p.q) < 1e-9) p.q = 0;
    }
    return { cash, realized, gains, pos: Object.values(pos).filter(p => p.q !== 0) };
  }
  function account(trades, quotes, orders, set) {
    const r = replay(trades, set.start); let long = 0, short = 0, day = 0, missing = [];
    for (const p of r.pos) {
      const q = quotes[p.sym]; p.price = q && q.p > 0 ? q.p : p.avg; if (!(q && q.p > 0)) missing.push(p.sym);
      p.value = p.q * p.price; p.gain = p.q * (p.price - p.avg); p.day = q && q.prev > 0 ? p.q * (q.p - q.prev) : 0;
      day += p.day; if (p.q > 0) long += p.value; else short -= p.value;
    }
    const nav = r.cash + long - short, open = orders.filter(o => o.status === 'open');
    const held = open.filter(o => o.action === 'BUY').reduce((a, o) => a + o.qty * (o.limit || o.est || 0), 0);
    const heldShort = open.filter(o => o.action === 'SHORT').reduce((a, o) => a + o.qty * (o.limit || o.est || 0), 0);
    const power = set.borrow ? 2 * nav - long - short : r.cash - short;
    return { ...r, long, short, nav, day, missing, total: nav - set.start, power: Math.max(0, power - held), shortRoom: Math.max(0, (set.borrow ? 2 : 1.5) * nav - long - short - heldShort - held) };
  }
  function check(o, acc, orders, px) { // returns a reason to refuse, or ''
    const p = acc.pos.find(x => x.sym === o.sym), q = p ? p.q : 0, cost = o.qty * px, whole = Math.floor(o.qty) === o.qty;
    const wait = a => orders.filter(x => x.status === 'open' && x.sym === o.sym && x.action === a && x.id !== o.id).reduce((s, x) => s + x.qty, 0);
    if (!(o.qty > 0) || (!whole && o.qty !== Math.abs(q))) return 'Enter a whole number of shares.';
    if (!(px > 0)) return 'Get a price first.';
    if (o.action === 'BUY') { if (q < 0) return `You are short ${-q} ${o.sym}. Use Cover to close it.`; if (cost > acc.power + 0.005) return `This costs more than the cash you can trade.`; }
    if (o.action === 'SHORT') { if (q > 0) return `You own ${q} ${o.sym}. Use Sell to close it.`; if (cost > acc.shortRoom + 0.005) return 'This would take your total exposure over the limit.'; }
    if (o.action === 'SELL' && o.qty > q - wait('SELL')) return q > 0 ? `You can sell up to ${q - wait('SELL')} shares.` : `You don't own ${o.sym}. Use Short to bet against it.`;
    if (o.action === 'COVER' && o.qty > -q - wait('COVER')) return q < 0 ? `You can cover up to ${-q - wait('COVER')} shares.` : `You have no short in ${o.sym}.`;
    return '';
  }
  // Decide what a quote does to an open order: {fill}, {expire} or {}.
  function decide(o, q, now) {
    const buy = o.action === 'BUY' || o.action === 'COVER', today = now.slice(0, 10), day = session(o.placed);
    const qd = q && q.p > 0 && q.t ? q.t.slice(0, 10) : '';
    const inTime = o.life === 'GTC' || o.type === 'MARKET' || qd === day; // a market order waits for the next price, however long that takes
    if (qd && inTime) {
      const live = isOpen(now) && qd === today && now >= o.placed;
      const whole = `${qd} 09:30` >= o.placed; // the order was waiting for this whole session
      if (o.type === 'MARKET') { if (whole && q.o > 0) return { fill: q.o, how: 'at the open' }; if (live) return { fill: q.p, how: 'at the latest quote' }; }
      if (o.type === 'LIMIT') {
        if ((live || whole) && (buy ? q.p <= o.limit : q.p >= o.limit)) return { fill: live ? q.p : o.limit, how: 'limit reached' };
        if (whole && (buy ? q.l > 0 && q.l <= o.limit : q.h >= o.limit)) return { fill: o.limit, how: 'limit reached during the day' };
      }
      if (o.type === 'STOP') {
        if (live && (buy ? q.p >= o.limit : q.p <= o.limit)) return { fill: q.p, how: 'stop triggered' };
        if (whole && (buy ? q.h >= o.limit : q.l > 0 && q.l <= o.limit)) return { fill: buy ? Math.max(o.limit, q.l || 0) : Math.min(o.limit, q.h || o.limit), how: 'stop triggered during the day' };
      }
    }
    if (o.life !== 'GTC' && o.type !== 'MARKET' && (today > day || (today === day && now.slice(11) >= '16:30'))) return { expire: true };
    return {};
  }
  const SYM = /^(?:([A-Z]{2,14}):)?([A-Z0-9][A-Z0-9.\-]{0,11})$/;
  const parseSym = s => { const m = SYM.exec(String(s).trim().toUpperCase()); return m ? { ex: m[1] || '', sym: m[2] } : null; };
  function rows(text) {
    const rows = []; let r = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || r.length) { r.push(f); rows.push(r); }
    return rows;
  }
  return { ny, isOpen, session, nextDay, tradingDay, replay, account, check, decide, parseSym, rows };
})();
// Return over a period, for the account and each index, from the same starting day.
Core.period = (nav, bench, start, back, now) => { const k = Object.keys(nav).sort(), first = k[0], end = k.at(-1), at = (m, d) => { const x = Object.keys(m || {}).filter(y => y <= d).sort().at(-1); return x ? m[x] : null; }, t = back ? new Date(Date.parse(end) - back * 864e5).toISOString().slice(0, 10) : first, young = back && t < first, from = young || !back ? first : t, mine = young || !back ? start : at(nav, from), days = k.filter(d => d > from || (d === from)), base = Object.fromEntries(Object.keys(bench).map(s => [s, at(bench[s], from)]));
  return { from, end, young, full: t, days, you: days.map(d => nav[d] / mine - 1), b: Object.fromEntries(Object.keys(bench).map(s => [s, days.map(d => { const v = at(bench[s], d); return base[s] && v ? v / base[s] - 1 : null; })])), alone: Object.fromEntries(Object.keys(bench).map(s => { const a = at(bench[s], t), b = at(bench[s], end); return [s, a && b ? b / a - 1 : null]; })) }; };

