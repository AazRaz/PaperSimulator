"""Reads the SEC's two nightly bulk files and prints one line per listed company, for build.mjs."""
import json, sys, zipfile
tickers, facts, subs = sys.argv[1:4]
ciks = sorted({x['cik_str'] for x in json.load(open(tickers)).values()})
F, S = zipfile.ZipFile(facts), zipfile.ZipFile(subs)
have_f, have_s, out = set(F.namelist()), set(S.namelist()), sys.stdout.buffer
KEEP = ('form', 'filingDate', 'reportDate', 'items', 'accessionNumber', 'primaryDocument')
for c in ciks:
    n, f = f'CIK{c:010d}.json', {}
    if n in have_s:
        r = json.loads(S.read(n)).get('filings', {}).get('recent', {})
        i = [i for i, k in enumerate(r.get('form', [])) if k.startswith(('10-K', '10-Q', '8-K', '20-F', '40-F', '6-K', 'SC 13D', 'SCHEDULE 13D'))][:30]
        f = {k: [r[k][j] for j in i] for k in KEEP if k in r}
    raw = F.read(n).replace(b'\n', b' ').strip() if n in have_f else b'null'
    out.write(b'{"cik":%d,"f":%s,"facts":%s}\n' % (c, json.dumps(f).encode(), raw))
