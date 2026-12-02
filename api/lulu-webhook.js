// POST /api/lulu-webhook  (registered once with: node scripts/lulu-webhook.mjs — topic PRINT_JOB_STATUS_CHANGED)
// Keeps each job's Lulu status and tracking links up to date in lulu/<job>.json (never the order record: Blob reads
// can be stale for a moment after a write, and the fulfilment run owns that file).
import { luluSignatureOk } from '../lib/lulu.js';
import { getLink, putJSON } from '../lib/orders.js';

export async function POST(request) {
  const raw = await request.text();
  if (!luluSignatureOk(raw, request.headers.get('lulu-hmac-sha256'))) return new Response('bad signature', { status: 401 });
  const msg = JSON.parse(raw), job = msg.data || {};
  const ext = job.external_id || job.line_items?.[0]?.external_id || '';
  // external ids look like ds-<token>-<last 10 chars of the Stripe session id>; the full id is kept in lulu/<job>.json
  const link = await getLink(job.id);
  const status = job.status?.name, tracking = (job.line_items || []).flatMap(l => l.tracking_urls || []);
  if (link?.session) await putJSON(`lulu/${job.id}.json`, { ...link, status, tracking, at: new Date().toISOString() });
  else console.warn('lulu webhook for unknown job', job.id, ext);
  return new Response('ok');
}

