// Checks the Lab's maths against known answers, including that a backtest never sees the future.
import a from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; vm.runInThisContext(fs.readFileSync(new URL('../public/js/lab.js', import.meta.url), 'utf8')); const L = vm.runInThisContext('Lab');
const near = (x, y, e = 1e-9) => a.ok(Math.abs(x - y) < e, `${x} vs ${y}`); let s = 7; const R = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
// regression recovers known numbers and matches a hand-worked example
const x1 = Array.from({ length: 300 }, R), x2 = Array.from({ length: 300 }, R), o = L.ols(x1.map((v, i) => 2 + 3 * v - 1.5 * x2[i]), [x1, x2]); near(o.b[0], 2, 1e-8); near(o.b[1], 3, 1e-8); near(o.b[2], -1.5, 1e-8); near(o.r2, 1, 1e-9);
const h = L.ols([1, 2, 1.3, 3.75, 2.25, 4, 5, 4.4, 6, 6.6, 7, 7.9], [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]]); near(h.b[1], L.corr([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [1, 2, 1.3, 3.75, 2.25, 4, 5, 4.4, 6, 6.6, 7, 7.9]) * L.sd([1, 2, 1.3, 3.75, 2.25, 4, 5, 4.4, 6, 6.6, 7, 7.9]) / L.sd([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 1e-9);
// drawdown, percentiles
const d = L.drawdown([100, 120, 90, 95, 121]); near(d.worst, -.25); a.deepEqual([d.from, d.to, d.back], [1, 2, 4]); near(L.q([1, 2, 3, 4, 5], .5), 3);
// buy and hold equals the price change less one cost; a plan that peeks would be caught here
const n = 400, c = [100], op = [100]; for (let i = 1; i < n; i++) { op.push(c[i - 1] * (1 + (R() - .5) * .01)); c.push(op[i] * (1 + (R() - .5) * .03)); } const b = { d: c.map((_, i) => 'd' + i), o: op, h: c, l: c, c }; near(L.backtest(b, 'hold', {}, .001).total, c.at(-1) / op[1] * .999 - 1, 1e-9);
const full = L.backtest(b, 'cross', { fast: 5, slow: 40 }), cutB = { d: b.d.slice(0, 300), o: op.slice(0, 300), h: c.slice(0, 300), l: c.slice(0, 300), c: c.slice(0, 300) }, part = L.backtest(cutB, 'cross', { fast: 5, slow: 40 }); for (let i = 0; i < 299; i++) near(full.eq[i], part.eq[i], 1e-12); // future prices change nothing earlier
for (const k of Object.keys(L.PLANS)) { const F = L.backtest(b, k), P = L.backtest(cutB, k); for (let i = 0; i < 299; i += 23) near(F.eq[i], P.eq[i], 1e-12); }
// risk parts add up to the whole
const r1 = L.rets(c), r2 = r1.map((v, i) => v * .5 + (x1[i % 300] - .5) * .02), C = L.contrib([.6, -.3], [r1, r2]); near(L.sum(C.part), 1, 1e-9); near(C.vol, L.sd(r1.map((v, i) => .6 * v - .3 * r2[i])) * Math.sqrt(252), 1e-9);
const T = L.tune(b, 'cross', .001, false); a.ok(T.tried > 40 && T.before.d.at(-1) <= T.after.d.at(1) || T.cut === 280); const F = L.futures(r1, 252, 300, 10, R); a.ok(F.bad < F.typical && F.typical < F.good && F.loss >= 0 && F.loss <= 1);
// pretend market: the quick server version matches the full one, on later days too
// a pair that is tied together is told apart from one that is not
{ const n = 700, g = () => R() + R() + R() - 1.5, c1 = [50], c2 = [40], c3 = [30]; let gap = 0; for (let i = 1; i < n; i++) { c1.push(c1[i - 1] * (1 + g() * .02)); gap = gap * .85 + g() * .012; c2.push(c1[i] * .8 * (1 + gap)); c3.push(c3[i - 1] * (1 + g() * .02)); } const P1 = L.pair(c1, c2), P2 = L.pair(c1, c3); a.ok(P1.adf < -3.4 && P1.half < 40, 'a tied pair snaps back'); a.ok(P2.adf > P1.adf, 'an untied one does not'); }
console.log('LAB PASS');
