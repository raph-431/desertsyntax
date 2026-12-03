// Order records and print files, kept in Vercel Blob (BLOB_READ_WRITE_TOKEN is added when a Blob store is linked to the project).
// orders/<stripe session id>.json  – one record per paid order, written at each step by the one fulfilment run
// lulu/<job id>.json               – points a Lulu job back to its order and carries Lulu's latest status and tracking links
// Blob serves an overwritten file stale for a short while, so a step never re-reads the record it just wrote:
// fulfil carries the record forward in memory (saveOrder's `known`), and Lulu's webhook writes its own file instead.
// prints/<seed>/<variant>-<renderer version>/…  – the PDFs Lulu downloads
import { put, head } from '@vercel/blob';

const opts = { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 }; // 60 s is the shortest the Blob CDN allows; it ignores query strings, so a longer age served yesterday's status for a month
// Order JSON holds no address (that stays on the Stripe session); it is stored under the session id and read back only by id or by the admin list.

export async function getJSON(path) {
  try { const h = await head(path); const r = await fetch(h.url + '?t=' + Date.now(), { cache: 'no-store' }); return r.ok ? r.json() : null; }
  catch { return null; }
}
export async function putJSON(path, obj) { await put(path, JSON.stringify(obj, null, 1), opts); return obj; }

export const getOrder = id => getJSON(`orders/${id}.json`);
// a run is under way when the order is rendering or rendered and was touched in the last ten minutes (a render takes about a minute)
export const inProgress = o => !!o && (o.status === 'rendering' || o.status === 'rendered') && Date.now() - Date.parse(o.updated || 0) < 10 * 60 * 1000;
export async function saveOrder(id, patch, known) {
  const cur = known || (await getOrder(id)) || { id, created: new Date().toISOString(), log: [] };
  const next = { ...cur, ...patch, updated: new Date().toISOString(), log: [...(cur.log || []), { at: new Date().toISOString(), status: patch.status || cur.status }] };
  return putJSON(`orders/${id}.json`, next);
}

export const getLink = job => getJSON(`lulu/${job}.json`);
// the order as shown: Lulu's status and tracking come from the job's own file, and a placed order whose job shipped reads as shipped
export async function withLulu(o) {
  if (!o || !o.luluJobId) return o;
  const link = (await getLink(o.luluJobId)) || {};
  const luluStatus = link.status || o.luluStatus || null, tracking = link.tracking || o.tracking || [];
  return { ...o, luluStatus, tracking, status: o.status === 'placed' && luluStatus === 'SHIPPED' ? 'shipped' : o.status };
}

export async function putPDF(path, bytes) {
  const b = await put(path, bytes, { access: 'public', contentType: 'application/pdf', addRandomSuffix: true });
  return b.url;
}
