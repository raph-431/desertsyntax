// Order records and print files, kept in Vercel Blob (BLOB_READ_WRITE_TOKEN is added when a Blob store is linked to the project).
// orders/<stripe session id>.json  – one record per paid order, written at each step
// lulu/<job id>.json               – points a Lulu job back to its order
// prints/<seed>/<variant>-<renderer version>/…  – the PDFs Lulu downloads
import { put, head } from '@vercel/blob';

const opts = { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true };
// Order JSON holds no address (that stays on the Stripe session); it is stored under the session id and read back only by id or by the admin list.

export async function getJSON(path) {
  try { const h = await head(path); const r = await fetch(h.url + '?t=' + Date.now(), { cache: 'no-store' }); return r.ok ? r.json() : null; }
  catch { return null; }
}
export async function putJSON(path, obj) { await put(path, JSON.stringify(obj, null, 1), opts); return obj; }

export const getOrder = id => getJSON(`orders/${id}.json`);
// a run is under way when the order is rendering or rendered and was touched in the last ten minutes (a render takes about a minute)
export const inProgress = o => !!o && (o.status === 'rendering' || o.status === 'rendered') && Date.now() - Date.parse(o.updated || 0) < 10 * 60 * 1000;
export async function saveOrder(id, patch) {
  const cur = (await getOrder(id)) || { id, created: new Date().toISOString(), log: [] };
  const next = { ...cur, ...patch, updated: new Date().toISOString(), log: [...(cur.log || []), { at: new Date().toISOString(), status: patch.status || cur.status }] };
  return putJSON(`orders/${id}.json`, next);
}

export async function putPDF(path, bytes) {
  const b = await put(path, bytes, { access: 'public', contentType: 'application/pdf', addRandomSuffix: true });
  return b.url;
}
