import { loadMuseumById, sendJson, VercelReq, VercelRes } from './_museumCore.js';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const rawParam = req.query?.id;
  let id = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  if (!id && typeof req.url === 'string') {
    const cleanPath = req.url.split('?')[0];
    const parts = cleanPath.split('/').filter(Boolean);
    id = parts[parts.length - 1];
  }

  if (!id) {
    sendJson(res, 404, {
      error: 'not_found',
      message: 'This museum link could not be found.',
    });
    return;
  }

  try {
    const result = await loadMuseumById(id);
    if (result.status === 'not_found') {
      sendJson(res, 404, {
        error: 'not_found',
        message: 'This museum link could not be found.',
      });
      return;
    }
    if (result.status === 'expired') {
      sendJson(res, 410, {
        error: 'expired',
        message: 'This museum link has expired after 7 days.',
        expiresAt: result.expiresAt,
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    sendJson(res, 200, result.museum);
  } catch {
    sendJson(res, 500, { error: 'Failed to load museum.' });
  }
}
