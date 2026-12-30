<p align="center"><img src="public/logo.svg" width="84" alt=""></p>
<h1 align="center">PaperSimulator</h1>
<p align="center">Learn investing with pretend money. Free, open source, no email needed.</p>

![A stock page with a candle chart and an order form](docs/stock.png)

## What it does

- **Trade.** Market, limit and stop orders, short selling (hidden until you turn it on), and a reason saved with every trade so you can look back at what you were thinking.
- **Two markets.** A pretend market of 14 invented companies works straight away, with prices to buy and sell at. Add your own free price key to trade real US companies.
- **Candle charts** by default. Real companies use TradingView's chart.
- **What is it worth?** A discounted cash flow page filled in from company filings and today's Treasury rate, with a sensitivity table you can click.
- **Learn.** Twelve short lessons and a word list.
- **The Lab:**

| Tool | What it answers |
|---|---|
| Risk | Volatility, value at risk, expected shortfall, drawdown, Sharpe, Sortino, beta, and which holding adds the most risk |
| Regression | Beta, alpha with a check for luck, price trend, and whether a model can guess tomorrow |
| Volatility | VIX against what really happened |
| Backtest | Six trading rules with costs, plus a check on years the rule has not seen |
| Pairs | The gap between two companies, how fast it closes, and a cointegration test |
| Possible futures | 1,000 simulated years drawn from real days |
| Economy | Yield curve, inflation, unemployment and jobs |
| Position size | How many shares to buy if you may only lose so much |

![The Lab's risk page](docs/lab.png)

## Put your own copy online

It runs on Cloudflare's free plan and needs no keys or settings.

1. Fork this repository.
2. In Cloudflare, open **Workers & Pages**, choose **Create**, then **Import a repository**, and pick your fork. Leave the settings as they are. The database is made for you.
3. Open the address it gives you and **make your own account first**. The first account is the owner and can see how many people use the site.

Or from a terminal: `npm install`, `npx wrangler login`, `npm run deploy`.

To try it on your own computer: `npm install`, then `npm run dev`. To check it: `npm test`.

## Where the data comes from

| Data | Source | How often |
|---|---|---|
| Real prices | Finnhub, with each person's own key | About every 20 minutes on market days, every 2 minutes while the page is open |
| Real charts | TradingView's free widget | Up to 15 minutes behind, sometimes more |
| Price history in the Lab, VIX | Twelve Data with each person's own key, and Cboe through FRED | Daily |
| Company accounts | SEC filings | Checked every 3 days |
| Treasury yields | US Treasury | Checked every 6 hours |
| Inflation and jobs | US Bureau of Labor Statistics | Checked every 6 hours |

Free price keys are for personal use, so the site keeps the prices each key brings in private to that person. **Do not show one key's prices to everyone** unless your plan with the provider allows it.

The 20-minute updates cover people who signed in during the last 14 days, 3 accounts every 5 minutes. With more than about 12 active real-price accounts, updates get slower on the free plan. Raise `LIMIT 3` in `src/worker.js` if you pay for Cloudflare.

## Optional settings

| Name | What it does |
|---|---|
| `SIGNUPS` | `open` (the default), `invite`, or `closed` |
| `CONTACT` | A web page or email for the SEC, which asks automated visitors to say who they are |
| `INVITE_CODE` | At least 6 characters. Used when `SIGNUPS` is `invite`, or to share `FINNHUB_KEY` with people you choose |
| `FINNHUB_KEY` | Real prices for people with the invite code. Only if your Finnhub plan allows it |

## Privacy

Accounts have a username and a password, and nothing else. There are no ads, trackers or chat, and people cannot see each other's accounts. The browser turns the password into a key (PBKDF2, 600,000 rounds) before sending it, and the server salts and hashes it again. The site counts how many people sign in each day so the owner can see if it is useful. TradingView's chart loads from TradingView, which has its own privacy policy.

If children will use your copy, check the rules on children's data where you live.

## How it is built

`public/` is the website, in plain JavaScript with no build step. `src/` is the server. They share `core.js` (trading rules) and `demo.js` (the pretend market), so both always agree on prices. `lab.js` holds the maths for the Lab, and `test/lab.test.mjs` checks it, including that a backtest never sees the future.

## Known limits

- Splits and dividends for real companies are added by hand in Settings.
- US market holidays are listed up to the end of 2028.
- The pretend market has invented bid and ask prices. For real companies, free sources give one price only.
- Bank and insurance filings use different line items, so some of their figures may be missing.

This is a learning tool. Nothing in it is financial advice. MIT licence.
