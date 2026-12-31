import { getStorageMode, sendJson, VercelReq, VercelRes } from './_museumCore.js';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  sendJson(res, 200, { ok: true, storage: getStorageMode() });
}
