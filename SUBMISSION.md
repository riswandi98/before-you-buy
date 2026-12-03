# Before You Buy — Solana Token Safety Check

**One-liner:** Paste a Solana token address and get a plain-English safety check — liquidity, pool age, print & freeze powers, holder concentration and sell pressure — before you swap.

**Links**
- Live app: *(paste the deployed URL here — Vercel import, see README “Deploy it”)*
- GitHub: https://github.com/riswandi98/before-you-buy
- Demo video (1:57, narrated): *(paste the YouTube/Loom link here — file: `demo.mp4`)*

---

## The problem

Solana makes it free and instant to launch a token, and the numbers show what follows: thousands of new memecoins appear every week, and most of them are dead — or drained — within days. The people who lose money are not traders making bad calls. They are beginners who never had a chance, because the token itself was rigged:

- The creator kept the power to **print new tokens** and dump them on buyers.
- The creator kept the power to **freeze buyers' wallets** — you can buy, but you can never sell.
- The trading pool held a few hundred dollars, so **one sell crashed the price to zero**.
- **One wallet owned 90%+ of the supply** and sold it all at once.

Every one of those warning signs is public information. But it is written in blockchain jargon — `mintAuthority`, `freezeAuthority`, "top holder concentration", "reserve in USD" — spread across explorers and dashboards that a first-time buyer cannot read. The track's own question is the right one: *could someone new to crypto use it without help?* For safety data today, the answer is no.

## How it works

1. **Paste** any Solana token address (or tap one of the built-in examples).
2. **Wait ~5 seconds** while the app reads the token's market, its owners, and its on-chain settings.
3. **Read the verdict** — 🟢 *Looks OK*, 🟡 *Be careful*, or 🔴 *High risk* — followed by six checks, each explained in plain words: what we found, and why it matters to your money.

The six checks: money in the pool · how long it has been trading · can the creator print more · can the creator freeze your wallet · who owns most of it · is everyone selling right now.

## Why it's different

- **Plain language first.** No "mint authority" — instead: *"Can the creator print more?"* Every check is a question a beginner would actually ask, answered with the real number attached.
- **The two most dangerous powers are read from the blockchain itself**, not from a summary: the app opens the token's mint account on Solana directly and inspects whether printing and freezing are still switched on.
- **CoinGecko data does the heavy lifting** — pools, liquidity, holder lists and the ~300 most recent trades come from the CoinGecko onchain API, so the market picture is exchange-grade, not scraped.
- **Honest about what it doesn't know.** If a data source has nothing yet (common for minutes-old tokens), the check says "unknown" — it is never silently counted as safe.
- **No wallet, no sign-up, free.** The person who needs this most is about to make their first swap; asking them to connect a wallet first would defeat the purpose.

## Live and working — tested with real tokens (3 Dec 2026)

- **BONK** (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`) → 🟢 **Looks OK.** $541.7k across its pools, main pool 216 days old, print and freeze powers locked, biggest wallet 10.4%, top 10 wallets 40.5%.
- **BuffettCoin** (`HU4p5DG7Mh2f5YNr368SziociRYec5vQcDJNWFfopump`), a memecoin launched the same day → 🔴 **High risk — 4 serious warning signs.** $1.7k in its pool, pool under a day old, biggest wallet 94.8% (top 10: 99.6%), and 76.3% of recent trade money was sells.
- The print/freeze check also fires in the wild: in a scan of 24 young Solana tokens during development, several still had mint authority open, and one had **both** print and freeze powers still switched on.

## What's next

- **A Solana Blink / Action version**, so the check appears right where people share token links (X posts, chats) — one tap, verdict inline, before the swap page even opens.
- **A Telegram bot** with the same engine, since most memecoin links (and most victims) move through group chats.
- **Watchlist alerts**: re-check saved tokens hourly and warn if liquidity drains or sell pressure spikes after you bought.
- **More chains** via the same CoinGecko onchain API (Base, BNB Chain, Ethereum).

## Built during the hackathon

Everything in this project — check engine, API, UI, demo — was built from scratch in December 2026 for the Long Tail hackathon. Market, pool, holder and trade data by CoinGecko. Print & freeze permissions read directly from the Solana blockchain.
