// Vercel Serverless Function — FPL API Proxy
// Solves CORS by proxying from server-side
// Deploy: vercel.com (free)

const FPL_BASE = 'https://fantasy.premierleague.com/api';

export default async function handler(req, res) {
  // CORS headers — allow frontend to call this API
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120'); // cache 60s

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { path } = req.query;

  if (!path) {
    return res.status(400).json({ error: 'Missing path parameter' });
  }

  // Whitelist allowed paths (security)
  const allowed = [
    /^bootstrap-static\/$/,
    /^entry\/\d+\/$/,
    /^entry\/\d+\/history\/$/,
    /^entry\/\d+\/event\/\d+\/picks\/$/,
    /^event\/\d+\/live\/$/,
    /^leagues-classic\/\d+\/standings\/$/,
    /^leagues-h2h\/\d+\/standings\/$/,
  ];

  const isAllowed = allowed.some(r => r.test(path));
  if (!isAllowed) {
    return res.status(403).json({ error: 'Path not allowed' });
  }

  try {
    const url = `${FPL_BASE}/${path}`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Panahijo/1.0)',
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: `FPL API returned ${response.status}`,
      });
    }

    const data = await response.json();
    return res.status(200).json(data);

  } catch (err) {
    console.error('FPL proxy error:', err);
    return res.status(500).json({ error: 'Failed to fetch from FPL API' });
  }
}
