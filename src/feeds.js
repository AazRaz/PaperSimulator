// Market data and public records. Answers are streamed straight through, so even a 5 MB filing costs the server almost nothing.
export class Feed extends Error { constructor(m, code = 502) { super(m); this.code = code; } }
const SYMS = /^[A-Z]{1,6}(?:[.\/][A-Z]{1,3})?(?:,[A-Z]{1,6}(?:[.\/][A-Z]{1,3})?){0,199}$/, DATE = /^\d{4}-\d\d-\d\d(T[\d:.]+Z)?$/, word = r => v => r.test(v);
const token = word(/^[A-Za-z0-9+/=_|.-]{1,300}$/), num = word(/^\d{1,5}$/);
// The only Alpaca pages this site may read. Nothing here can place an order or see an account.
const MD = {
  snapshots: ['/v2/stocks/snapshots', { symbols: word(SYMS), feed: word(/^(iex|sip|delayed_sip)$/) }],
  bars: ['/v2/stocks/bars', { symbols: word(SYMS), timeframe: word(/^(5Min|15Min|1Hour|1Day|1Week)$/), start: word(DATE), end: word(DATE), limit: num, adjustment: word(/^(raw|split|all)$/), feed: word(/^(iex|sip)$/), page_token: token, sort: word(/^(asc|desc)$/) }],
  news: ['/v1beta1/news', { symbols: word(SYMS), limit: num, start: word(DATE), sort: word(/^(asc|desc)$/), page_token: token }],
  actions: ['/v1/corporate-actions', { symbols: word(SYMS), types: word(/^[a-z_,]{1,120}$/), start: word(DATE), end: word(DATE), limit: num, page_token: token }] };
const go = async (url, init) => { try { return await fetch(url, { ...init, signal: AbortSignal.timeout(25000) }); } catch { throw new Feed('The data service did not answer. Try again in a minute.'); } };

export async function alpaca(env, keys, name, q) {
  const spec = Object.hasOwn(MD, name) ? MD[name] : null; if (!spec) throw new Feed('Not found', 404); const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q || {})) { if (v == null || v === '') continue; if (!Object.hasOwn(spec[1], k) || !spec[1][k](String(v))) throw new Feed('That request is not allowed.', 400); p.set(k, String(v)); }
  const r = await go((env.ALPACA_URL || 'https://data.alpaca.markets') + spec[0] + '?' + p, { headers: { 'APCA-API-KEY-ID': keys.id, 'APCA-API-SECRET-KEY': keys.secret } });
  if (r.ok) return r; const t = (await r.text()).slice(0, 300); if (r.status === 429) throw new Feed('Alpaca allows 200 requests a minute. Wait a minute and try again.', 429); if (r.status === 401 || (r.status === 403 && !/subscription/i.test(t))) throw new Feed('Alpaca did not accept your key. Add it again in Setup.', 409); if (r.status === 403) throw new Feed('Your Alpaca plan does not include this data.', 412); if (r.status === 422 || r.status === 400) throw new Feed(/invalid symbol/i.test(t) ? 'One of those tickers is not on US exchanges: ' + (/invalid symbol:? *([A-Z.\/]+)/i.exec(t) || [])[1] : 'Alpaca could not read that request.', 422); throw new Feed('Alpaca is not answering right now. Try again in a minute.');
}
export const checkKeys = (env, keys) => alpaca(env, keys, 'snapshots', { symbols: 'SPY', feed: 'iex' }).then(r => r.json());

const year = () => new Date().getUTCFullYear(), SEC = env => env.SEC_URL || 'https://data.sec.gov', WWW = env => env.SEC_URL || 'https://www.sec.gov';
const PUB = { // free public records: address, and how long Cloudflare may reuse the answer
  tickers: env => [WWW(env) + '/files/company_tickers.json', 86400],
  facts: (env, a) => /^\d{1,10}$/.test(a) && [`${SEC(env)}/api/xbrl/companyfacts/CIK${a.padStart(10, '0')}.json`, 21600],
  frame: (env, a) => /^(us-gaap)\/[A-Za-z]{3,90}\/(USD|shares)\/CY20\d\d(Q[1-4]I?)?$/.test(a) && [`${SEC(env)}/api/xbrl/frames/${a}.json`, 86400],
  filings: (env, a) => /^\d{1,10}$/.test(a) && [`${SEC(env)}/submissions/CIK${a.padStart(10, '0')}.json`, 21600],
  treasury: (env, a) => /^20\d\d$/.test(a) && +a <= year() + 1 && [`${env.TREASURY_URL || 'https://home.treasury.gov'}/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${a}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${a}&page&_format=csv`, 10800],
  fred: (env, a) => /^(HQMCB(2|5|10|20|30)YR|VIXCLS|DEXTAUS|CPIAUCSL|UNRATE|PAYEMS|FEDFUNDS)$/.test(a) && [`${env.FRED_URL || 'https://fred.stlouisfed.org'}/graph/fredgraph.csv?id=${a}&cosd=${year() - 6}-01-01`, 21600],
  ecb: env => [`${env.ECB_URL || 'https://www.ecb.europa.eu'}/stats/eurofxref/eurofxref-daily.xml`, 21600] };
export async function records(env, name, arg) {
  const f = Object.hasOwn(PUB, name) ? PUB[name](env, String(arg || '')) : null; if (!f) throw new Feed('Not found', 404); const [url, ttl] = f;
  const r = await go(url, { headers: { 'User-Agent': `PaperSimulator ${env.CONTACT || 'github.com/AazRaz/PaperSimulator 375637930+AazRaz@users.noreply.github.com'}`, Accept: '*/*', 'Accept-Encoding': 'gzip, deflate' }, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '404': 3600, '400-403': 0, '429': 0, '500-599': 0 } } });
  if (r.status === 404) throw new Feed('There is nothing on file for that.', 404); if (!r.ok) { const why = (await r.text().catch(() => '')).replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400), e = new Feed(`The ${{ treasury: 'US Treasury', fred: 'FRED', ecb: 'European Central Bank' }[name] || 'SEC'} website is not answering right now (code ${r.status}).`); e.why = why; throw e; } return r;
}
