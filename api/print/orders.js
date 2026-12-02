// GET /api/print/orders[?status=failed]   Authorization: Bearer <ADMIN_TOKEN>
// Every order and where it is, newest first: the way to see a failed fulfilment (no email is sent; decided 2026-12-02).
// Order records hold no address: the shipping address lives on the Stripe session only.
import { list } from '@vercel/blob';
import { getJSON, withLulu } from '../../lib/orders.js';

export async function GET(request) {
  if (!process.env.ADMIN_TOKEN || request.headers.get('authorization') !== `Bearer ${process.env.ADMIN_TOKEN}`) return new Response('no', { status: 401 });
  const want = new URL(request.url).searchParams.get('status');
  const blobs = [];
  let cursor;
  do { const r = await list({ prefix: 'orders/', limit: 1000, cursor }); blobs.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  const raw = (await Promise.all(blobs.slice(0, 500).map(b => getJSON(b.pathname)))).filter(Boolean);
  const orders = (await Promise.all(raw.map(withLulu)))
    .map(o => ({ id: o.id, created: o.created, updated: o.updated, status: o.status, amount: o.amount, currency: o.currency,
                 tokenId: o.tokenId || null, variant: o.variant, level: o.level, seed: o.seed, pages: o.pages || null,
                 luluJobId: o.luluJobId || null, luluStatus: o.luluStatus || null, tracking: o.tracking || [], error: o.error || null }))
    .filter(o => !want || o.status === want);
  const counts = {}; orders.forEach(o => { counts[o.status] = (counts[o.status] || 0) + 1; });
  return Response.json({ counts, orders }, { headers: { 'cache-control': 'no-store' } });
}
