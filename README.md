<p align="center"><img src="public/logo.svg" width="84" alt=""></p>
<h1 align="center">PaperSimulator</h1>
<p align="center">Trade real US stocks with pretend money. Free, open source, no email needed.</p>

![A stock page with a candle chart](public/desk.png)
*Sample screen. The figures in it are made up.*

## What it does

- **Trade** any US-listed stock or fund at live prices: market, limit and stop orders, short selling, and a reason saved with every trade.
- **Track.** Portfolio, performance against the S&P 500, Nasdaq 100 and world, risk per position, journal, ideas, catalysts, watchlist and options log.
- **Analyse.** Full financial statements from SEC filings, a linked three-statement forecast, DCF with your own cost of capital, reverse DCF, comparable companies, a screener and a yield curve.
- **Export to Excel.** One workbook with live formulas: the three statements, DCF, reverse DCF, peers, and yearly and quarterly history.
- **The Lab.** Risk, regression, VIX against realised volatility, backtests, pairs, simulated futures, the economy, and position size.
- **Learn.** Twelve short lessons and a word list.

## Live prices

Each person connects their own free [Alpaca](https://alpaca.markets) **paper trading** key in Setup. The site refuses live trading keys, and the server can only read market data: it has no code that places orders or opens accounts. The free plan covers the IEX exchange in real time. Shares that only trade over the counter are not covered.

## Put your own copy online

It runs on Cloudflare's free plan and needs no keys or settings.

1. Fork this repository.
2. In Cloudflare, open **Workers & Pages**, choose **Create**, then **Import a repository**, and pick your fork. Leave the settings as they are. The database is made for you.
3. Open the address it gives you and **make your own account first**. The first account is the owner and can see how many people use the site.
4. For company accounts, open the **Actions** tab of your fork, allow workflows, and run **SEC filings** once. After that it runs every weeknight and saves its results to the `data` branch. Then change `AazRaz/PaperSimulator` to your fork in `public/js/net.js` and `public/_headers`, or keep it to read from this repository.
5. Open `/api/health` on your site to check that it can reach every public data source.

Or from a terminal: `npm install`, `npx wrangler login`, `npm run deploy`. To try it on your own computer: `npm run dev`. To check it: `npm test`.

## Where the data comes from

| Data | Source |
|---|---|
| Quotes, live trades, price history, headlines, dividends and splits | Alpaca, with each person's own key |
| Company accounts and filing dates | SEC bulk files, read every night by a GitHub Action |
| Treasury yields | US Treasury |
| Company bond yields, VIX, inflation, unemployment and jobs | FRED |
| Exchange rates | European Central Bank |
| Optional second chart | TradingView's free widget |

## Settings

All optional: `SIGNUPS` is `open` (the default), `invite` or `closed`. `INVITE_CODE` is used when it is `invite`. 

## Privacy and safety

Accounts have a username and a password, and nothing else. There are no ads or trackers, and people cannot see each other's accounts. The browser turns the password into a key (PBKDF2, 600,000 rounds) before sending it, and the server salts and hashes it again. A connected price key is stored in the site's database as it is, because the server has to send it to Alpaca, so whoever runs a copy of this site could read it. That is why only paper keys are accepted. The owner sees daily counts, never anyone's data.

This version is for practice. **Do not connect real money to it.** If children will use your copy, check the rules on children's data where you live.

## How it is built

`public/` is the website, in plain JavaScript with no build step: `desk.js` is the app, `core.js` the trading rules, `facts.js` reads SEC filings (in `scripts/`, not in the browser), `three.js`, `dcf.js` and `value.js` are the models, `book.js` and `xlsx.js` write the Excel file, `lab.js` holds the statistics. `src/` is the server.

## Known limits

- Live prices come from one exchange, so small stocks can look out of date between trades.
- Resting limit and stop orders are checked while the page is open. Days you missed are checked against each day's high and low when you return.
- Company accounts are a day behind the filings. GitHub may pause the nightly job if a repository sees no activity for 60 days, and one click in the Actions tab restarts it.
- Banks and insurers lay out their accounts differently, so the three-statement model does not cover them.
- US market holidays are listed up to the end of 2028.

This is a learning tool. Nothing in it is financial advice. MIT licence.
