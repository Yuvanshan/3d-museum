import { getMuseumStats, sendJson, VercelReq, VercelRes } from './_museumCore.js';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  const stats = await getMuseumStats();
  res.setHeader('Cache-Control', 'no-store');
  sendJson(res, 200, stats);
}
