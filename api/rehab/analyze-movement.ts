import type { IncomingMessage, ServerResponse } from 'http';
import { handleAnalyzeMovementRequest } from '../../src/api/analyzeMovement';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (e) {
        // use as is
      }
    }

    const result = await handleAnalyzeMovementRequest(body || {});
    return res.status(result.status).json(result.body);
  } catch (error: any) {
    console.error('Serverless error analyzing movement:', error);
    return res.status(500).json({ error: 'internal_server_error', message: error.message });
  }
}
