import {
  buildValidatedMuseum,
  readJsonBody,
  saveMuseum,
  sendJson,
  VercelReq,
  VercelRes,
} from './_museumCore.js';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object') {
      sendJson(res, 400, { error: 'Invalid museum payload.' });
      return;
    }

    const validated = buildValidatedMuseum(body);
    if ('error' in validated) {
      sendJson(res, validated.status, { error: validated.error });
      return;
    }

    const { totalCreated } = await saveMuseum(validated.museum);
    sendJson(res, 201, {
      id: validated.museum.id,
      createdAt: validated.museum.createdAt,
      expiresAt: validated.museum.expiresAt,
      sharePath: `/?museum=${validated.museum.id}`,
      totalCreated,
    });
  } catch {
    sendJson(res, 500, {
      error: 'Could not save your museum right now. Please try again.',
    });
  }
}
