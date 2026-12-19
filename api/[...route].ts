import type { IncomingMessage, ServerResponse } from 'node:http';
import { getExpressApp } from '../server';

export const config = {
  maxDuration: 60,
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url && /^\/api\/auth\/(callback|popup-complete)(\/|\?|$)/.test(req.url)) {
    req.url = req.url.replace(/^\/api/, '');
  }
  const app = await getExpressApp();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
