# Before You Buy — Solana Token Safety Check

**Paste a Solana token address. Get a plain-English safety check before you swap.**

Every day, beginners buy Solana memecoins that were designed to take their money: tokens whose creator can print more supply at will, freeze buyers' wallets, or drain a paper-thin trading pool in one sell. The warning signs are public — but they are buried in blockchain explorers and jargon (`mintAuthority`, `freezeAuthority`, `top holder concentration`) that a first-time buyer cannot read.

Before You Buy reads those signals for you and answers in plain words: **Looks OK**, **Be careful**, or **High risk** — with the reason for every single check written so a newcomer can understand it.

![The Before You Buy landing page](docs/screenshots/01-landing.png)

![Verdict screen for an established token](docs/screenshots/02-bonk-looks-ok.png)

## The 6 checks

| # | Check (plain words) | What it catches |
|---|---|---|
| 1 | Money in the pool (liquidity) | Pools so small that a few sells crash the price and trap buyers |
| 2 | How long it has been trading | Brand-new markets, where most scams live and die within days |
| 3 | Can the creator print more? | Mint authority still open — supply can be inflated and dumped |
| 4 | Can the creator freeze your wallet? | Freeze authority still open — the classic "buy but never sell" trap |
| 5 | Who owns most of it | One or a few wallets holding enough to crash the price at will |
| 6 | Is everyone selling right now? | One-way sell pressure in the most recent trades |

![Verdict screen for a memecoin launched the same day](docs/screenshots/03-risky-high-risk.png)

## Run it yourself (2 minutes)

You need Node.js 18+ and a CoinGecko API key (a free key works; the hackathon Analyst key gives higher limits).

```bash
git clone https://github.com/riswandi98/before-you-buy.git
cd before-you-buy
cp .env.example .env      # paste your CoinGecko API key into .env
node server.mjs           # zero dependencies — nothing to install
```

Open http://localhost:3000, paste any Solana token address, and press **Check this token**.

Try it with:

- `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` — BONK, an established memecoin (verdict when tested: Looks OK — $541.7k in its pools, main pool 216 days old, print and freeze powers locked, biggest wallet 10.4%)
- `HU4p5DG7Mh2f5YNr368SziociRYec5vQcDJNWFfopump` — BuffettCoin, a memecoin launched that same day (verdict when tested: High risk — $1.7k in its pool, pool under a day old, biggest wallet 94.8%, 76.3% of recent trade money was sells)

### Deploy it (Vercel)

The repo is Vercel-ready: `index.html` is the page and `api/check.js` is a serverless function, so the API key stays on the server and is never exposed to the browser.

1. Import the repo in Vercel.
2. Add the environment variable `COINGECKO_API_KEY` in Project Settings.
3. Deploy. No build step, no dependencies.

## How CoinGecko API is used

CoinGecko's **onchain API** (network `solana`) is the core data source — it drives four of the six checks:

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/{address}` | Token identity, price, FDV, 24h volume, main pool |
| `GET /onchain/networks/solana/tokens/{address}/info` | Name, image, websites, description |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Liquidity (reserve in USD) and pool creation date → checks 1 & 2 |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | Top-1 and top-10 holder percentages → check 5 |
| `GET /onchain/networks/solana/pools/{pool}/trades` | Buy vs sell volume in the ~300 most recent trades → check 6 |

The API key is read from the `COINGECKO_API_KEY` environment variable on the server only. Market, pool, holder and trade data shown in the app is attributed to CoinGecko in the page footer.

## How Solana is used

Checks 3 and 4 — the two most dangerous powers a token creator can keep — are **not** taken from any API summary. The app reads the token's mint account **directly from the Solana blockchain** using the public JSON-RPC endpoint (`getAccountInfo` with `jsonParsed` encoding) and inspects:

- `mintAuthority` — if set, the creator can still print new tokens.
- `freezeAuthority` — if set, the creator can freeze tokens in buyers' wallets.

The checked address itself is a Solana mint address, validated against the base58 format before any lookup. A custom RPC can be supplied with `SOLANA_RPC_URL`.

## What was built from 1 December onwards

Everything. This is a new project created during the Long Tail hackathon (December 2026): the check engine (`lib/check.mjs`), the serverless API (`api/check.js`), the local dev server (`server.mjs`), and the single-page UI (`index.html`).

## Honest limitations

- Holder lists and trade history come from CoinGecko's index, which can lag a few minutes behind the chain for brand-new tokens; a check marked "unknown" means exactly that — it is never silently treated as safe.
- The biggest-holder figure can include exchange wallets and the trading pool itself; the UI says so.
- This tool checks basic, public safety signals. A clean result is **not** a guarantee and this is not financial advice.

## License

MIT
