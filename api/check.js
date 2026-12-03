// Vercel serverless function: GET /api/check?address=<solana token address>
// The CoinGecko API key lives only in the COINGECKO_API_KEY environment
// variable (Vercel project settings) — it is never sent to the browser.
import { checkToken } from '../lib/check.mjs';

export default async function handler(req, res) {
  const address = (req.query?.address || '').trim();
  if (!address) {
    res.status(400).json({ error: 'Paste a Solana token address first.' });
    return;
  }
  try {
    const result = await checkToken(address);
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    res.status(200).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Something went wrong while checking this token.' });
  }
}
