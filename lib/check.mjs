// Before You Buy — core token safety check logic.
// Shared by the Vercel serverless function (api/check.js) and the local dev
// server (server.mjs). No dependencies: uses the global fetch in Node 18+.
//
// Data sources:
//  - CoinGecko API (onchain endpoints, network "solana"): token data, pools,
//    top holders, recent trades.
//  - Solana JSON-RPC (public endpoint): the token's mint account, read
//    directly from the blockchain, for mint / freeze authority.

const CG_BASE = 'https://pro-api.coingecko.com/api/v3';
const SOLANA_RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';

function cgHeaders() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error('COINGECKO_API_KEY is not set. Copy .env.example to .env and add your key.');
  return { 'x-cg-pro-api-key': key, accept: 'application/json' };
}

async function cg(path) {
  const res = await fetch(CG_BASE + path, { headers: cgHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`CoinGecko API error ${res.status} for ${path}`);
  return res.json();
}

async function solanaMintInfo(address) {
  const res = await fetch(SOLANA_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getAccountInfo',
      params: [address, { encoding: 'jsonParsed' }],
    }),
  });
  if (!res.ok) throw new Error(`Solana RPC error ${res.status}`);
  const body = await res.json();
  const value = body?.result?.value;
  if (!value) return null;
  const parsed = value.data?.parsed;
  if (!parsed || parsed.type !== 'mint') return null;
  return parsed.info; // { mintAuthority, freezeAuthority, supply, decimals, ... }
}

const fmtUSD = (n) => {
  if (n == null || isNaN(n)) return 'unknown';
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000) return '$' + (n / 1_000).toFixed(1) + 'k';
  return '$' + Number(n).toFixed(2);
};

const fmtPct = (n) => (n == null || isNaN(n) ? 'unknown' : Number(n).toFixed(1) + '%');

function ageInDays(iso) {
  if (!iso) return null;
  return Math.max(0, (Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export async function checkToken(address) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    const err = new Error('That does not look like a Solana token address. It should be 32–44 characters, like the ones on a token page.');
    err.status = 400;
    throw err;
  }

  const [tokenRes, infoRes, poolsRes, holdersRes, mintInfo] = await Promise.all([
    cg(`/onchain/networks/solana/tokens/${address}`),
    cg(`/onchain/networks/solana/tokens/${address}/info`),
    cg(`/onchain/networks/solana/tokens/${address}/pools`),
    cg(`/onchain/networks/solana/tokens/${address}/top_holders`),
    solanaMintInfo(address).catch(() => null),
  ]);

  if (!tokenRes?.data) {
    const err = new Error('We could not find this token. Check the address and try again — brand-new tokens can take a few minutes to appear.');
    err.status = 404;
    throw err;
  }

  const t = tokenRes.data.attributes;
  const info = infoRes?.data?.attributes || {};
  const rawPools = poolsRes?.data || [];
  const pools = rawPools.map((p) => p.attributes);
  const topPool = pools[0] || null;
  const topPoolDex = rawPools[0]?.relationships?.dex?.data?.id || null;
  const totalLiquidity = pools.slice(0, 5).reduce((s, p) => s + (parseFloat(p.reserve_in_usd) || 0), 0);
  const holders = holdersRes?.data?.attributes?.holders || [];

  // Recent sell pressure: share of USD volume that is sells, across the most
  // recent trades in the main pool.
  let sellShare = null;
  let tradesSampled = 0;
  if (topPool?.address) {
    const tradesRes = await cg(`/onchain/networks/solana/pools/${topPool.address}/trades`).catch(() => null);
    const trades = tradesRes?.data || [];
    let buyVol = 0, sellVol = 0;
    for (const tr of trades) {
      const a = tr.attributes;
      const vol = parseFloat(a.volume_in_usd) || 0;
      // A trade is a "sell" of this token when the token flows out of the buyer into the pool.
      if (a.to_token_address === address) buyVol += vol;
      else if (a.from_token_address === address) sellVol += vol;
    }
    tradesSampled = trades.length;
    if (buyVol + sellVol > 0) sellShare = (sellVol / (buyVol + sellVol)) * 100;
  }

  const checks = [];

  // 1) Liquidity — can you actually get your money back out?
  {
    const v = totalLiquidity;
    let status = 'unknown', headline, detail;
    if (v > 0) {
      if (v >= 100_000) { status = 'good'; headline = 'Plenty of money in the pool'; }
      else if (v >= 25_000) { status = 'caution'; headline = 'The pool is on the small side'; }
      else { status = 'risk'; headline = 'Very little money in the pool'; }
      detail = `About ${fmtUSD(v)} is sitting in this token's trading pools. That pool is what pays you when you sell. A small pool can run dry fast — if a few big holders sell at once, the price can crash before you get out.`;
    } else {
      headline = 'No trading pool found';
      detail = 'We could not find an active trading pool for this token, which means there may be no easy way to sell it after buying.';
      status = 'risk';
    }
    checks.push({ id: 'liquidity', label: 'Money in the pool (liquidity)', status, headline, detail, value: fmtUSD(v) });
  }

  // 2) Pool age — brand-new pools are where most scams live.
  {
    const days = topPool ? ageInDays(topPool.pool_created_at) : null;
    let status = 'unknown', headline, detail;
    if (days != null) {
      if (days >= 90) { status = 'good'; headline = 'This market has been around a while'; }
      else if (days >= 14) { status = 'caution'; headline = 'This market is still fairly new'; }
      else { status = 'risk'; headline = 'This market just opened'; }
      detail = `The main trading pool opened ${days < 1 ? 'less than a day' : `about ${Math.floor(days)} day${Math.floor(days) === 1 ? '' : 's'}`} ago. Most scam tokens live fast and die young — a market that has survived for months is a better sign than one created this week.`;
    } else {
      headline = 'Pool age unknown';
      detail = 'We could not tell when the main trading pool was created.';
    }
    checks.push({ id: 'pool_age', label: 'How long it has been trading', status, headline, detail, value: days == null ? 'unknown' : days < 1 ? '< 1 day' : `${Math.floor(days)} days` });
  }

  // 3) Mint authority — can the creator print more tokens?
  {
    let status = 'unknown', headline, detail;
    if (mintInfo) {
      if (mintInfo.mintAuthority == null) {
        status = 'good'; headline = 'The creator cannot print more tokens';
        detail = 'The total supply is fixed. Nobody can create new tokens out of thin air and dump them on buyers. We read this straight from the token\'s account on the Solana blockchain.';
      } else {
        status = 'risk'; headline = 'The creator can still print new tokens';
        detail = 'Whoever controls this token can create more of it whenever they want. Printing new supply and selling it is one of the oldest tricks in the book — it makes every token you hold worth less. We read this straight from the token\'s account on the Solana blockchain.';
      }
    } else {
      headline = 'Could not read the token\'s print settings';
      detail = 'We could not read this token\'s mint settings from the blockchain this time, so treat this one as unknown — not as safe.';
    }
    checks.push({ id: 'mint_authority', label: 'Can the creator print more?', status, headline, detail, value: mintInfo ? (mintInfo.mintAuthority == null ? 'No — locked' : 'Yes — still open') : 'unknown' });
  }

  // 4) Freeze authority — can the creator freeze your wallet?
  {
    let status = 'unknown', headline, detail;
    if (mintInfo) {
      if (mintInfo.freezeAuthority == null) {
        status = 'good'; headline = 'The creator cannot freeze your tokens';
        detail = 'Nobody has the power to lock the tokens in your wallet. What you buy stays yours to sell.';
      } else {
        status = 'risk'; headline = 'The creator can freeze your tokens';
        detail = 'Whoever controls this token can freeze the tokens in your wallet so you cannot sell or move them — while they sell theirs. This is how many "you can buy but never sell" scams work.';
      }
    } else {
      headline = 'Could not read the token\'s freeze settings';
      detail = 'We could not read this token\'s freeze settings from the blockchain this time, so treat this one as unknown — not as safe.';
    }
    checks.push({ id: 'freeze_authority', label: 'Can the creator freeze your wallet?', status, headline, detail, value: mintInfo ? (mintInfo.freezeAuthority == null ? 'No — locked' : 'Yes — still open') : 'unknown' });
  }

  // 5) Holder concentration — does one wallet own the market?
  {
    const top1 = holders.length ? parseFloat(holders[0].percentage) : null;
    const top10raw = holders.slice(0, 10).reduce((s, h) => s + (parseFloat(h.percentage) || 0), 0);
    // Some tokens return a holder list with all-zero percentages (e.g. certain
    // tokenized securities) — that is missing data, not proof of wide ownership.
    const top10 = top10raw > 0 ? top10raw : null;
    let status = 'unknown', headline, detail;
    if (top1 != null && top10 != null) {
      if (top1 <= 15 && top10 <= 45) { status = 'good'; headline = 'Ownership is spread out'; }
      else if (top1 <= 30 && top10 <= 65) { status = 'caution'; headline = 'A few wallets own a big share'; }
      else { status = 'risk'; headline = 'One or a few wallets own most of it'; }
      detail = `The single biggest wallet holds ${fmtPct(top1)} of all tokens, and the top 10 wallets together hold ${fmtPct(top10)}. When a few wallets own most of a token, they can crash the price any time they decide to sell. (Some of these wallets may be exchanges or the trading pool itself.)`;
    } else {
      headline = 'Holder list unavailable';
      detail = 'CoinGecko does not have a holder list for this token yet, so we cannot see who owns most of it.';
    }
    checks.push({ id: 'holders', label: 'Who owns most of it', status, headline, detail, value: top1 == null ? 'unknown' : `Biggest wallet ${fmtPct(top1)} · Top 10 ${fmtPct(top10)}` });
  }

  // 6) Sell pressure — are people rushing for the exit right now?
  {
    let status = 'unknown', headline, detail;
    if (sellShare != null) {
      if (sellShare <= 50) { status = 'good'; headline = 'Buying and selling look balanced'; }
      else if (sellShare <= 65) { status = 'caution'; headline = 'More selling than buying lately'; }
      else { status = 'risk'; headline = 'People are rushing to sell'; }
      detail = `In the ${tradesSampled} most recent trades in the main pool, ${fmtPct(sellShare)} of the money was people selling. Heavy one-way selling can mean bad news is spreading — or that early buyers are cashing out on newer ones.`;
    } else {
      headline = 'Not enough recent trades to judge';
      detail = 'There were too few recent trades in the main pool to measure buying versus selling. Very quiet tokens can be hard to sell at a fair price.';
    }
    checks.push({ id: 'sell_pressure', label: 'Is everyone selling right now?', status, headline, detail, value: sellShare == null ? 'unknown' : `${fmtPct(sellShare)} of recent trade money was sells` });
  }

  const risks = checks.filter((c) => c.status === 'risk').length;
  const cautions = checks.filter((c) => c.status === 'caution').length;
  let verdict;
  if (risks >= 2) {
    verdict = { level: 'risk', title: 'High risk — think twice', summary: `We found ${risks} serious warning signs. Tokens like this are where most beginners lose their money. If you still want in, only use money you can afford to lose entirely.` };
  } else if (risks === 1 || cautions >= 2) {
    verdict = { level: 'caution', title: 'Be careful', summary: `Most checks are fine, but ${risks === 1 ? 'one serious warning sign' : 'a few things'} need a second look before you buy. Read the yellow and red items below.` };
  } else {
    verdict = { level: 'good', title: 'Looks OK on the basics', summary: 'None of the big warning signs showed up. That is not a guarantee — prices can still fall — but the usual scam tricks are not present in this token.' };
  }

  return {
    token: {
      address,
      name: t.name || info.name || 'Unknown token',
      symbol: t.symbol || info.symbol || '',
      image: info.image_url || t.image_url || null,
      price_usd: t.price_usd ? parseFloat(t.price_usd) : null,
      fdv_usd: t.fdv_usd ? parseFloat(t.fdv_usd) : null,
      volume_h24_usd: t.volume_usd?.h24 ? parseFloat(t.volume_usd.h24) : null,
      websites: info.websites || [],
    },
    verdict,
    checks,
    main_pool: topPool ? { address: topPool.address, created_at: topPool.pool_created_at || null, dex: topPoolDex } : null,
    stats: {
      liquidity_usd: totalLiquidity || null,
      pool_age_days: topPool ? ageInDays(topPool.pool_created_at) : null,
      top_holder_pct: holders.length && holders.slice(0, 10).reduce((s, h) => s + (parseFloat(h.percentage) || 0), 0) > 0 ? parseFloat(holders[0].percentage) : null,
      top10_pct: holders.length && holders.slice(0, 10).reduce((s, h) => s + (parseFloat(h.percentage) || 0), 0) > 0 ? holders.slice(0, 10).reduce((s, h) => s + (parseFloat(h.percentage) || 0), 0) : null,
      sell_share_pct: sellShare,
    },
    checked_at: new Date().toISOString(),
  };
}
