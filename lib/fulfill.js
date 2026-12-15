// After payment: render the edition, store the PDFs, create the Lulu job, record each step on the order.
import { VARIANTS } from './config.js';
import { coverSize, createJob } from './lulu.js';
import { render } from './render.js';
import { getOrder, saveOrder, putPDF, putJSON, inProgress } from './orders.js';

export const RENDERER_VERSION = 'v7'; // v7 (2026-12-15): reversed print (light ink on the dark full-bleed palettes) gets a .3px text stroke and closes on a light leaf; v6 (2026-12-15): the ghost word paints under the text (it cut the text away in print); v5 (2026-12-03): back cover wording; v4 (2026-12-02): dedication page facing chapter 1; v3: one typeface per edition, text always set left, fewer palettes/motifs/plant times // bump when the print layout changes, so old and new files never mix

// `known` is the record as last written by the caller (the Stripe webhook), so the first step does not depend on a fresh read
export async function fulfill(session, known) {
  const id = session.id, m = session.metadata || {};
  const v = VARIANTS[m.variant]; if (!v) throw new Error('unknown variant ' + m.variant);
  const ship = session.collected_information?.shipping_details || session.shipping_details;
  const cust = session.customer_details || {};
  if (!ship?.address) throw new Error('no shipping address on the session');
  let cur = known || await getOrder(id);
  if (cur && (cur.status === 'placed' || cur.status === 'shipped')) return cur;  // never a second Lulu job
  if (inProgress(cur)) throw new Error('fulfilment already running');
  try {
    // the seed was fixed at checkout (read from chain then, for a minted edition)
    const seed = m.seed; if (!/^0x[0-9a-f]{64}$/.test(seed || '')) throw new Error('no seed on the session');
    cur = await saveOrder(id, { status: 'rendering', tokenId: m.tokenId, variant: m.variant, level: m.level, seed }, cur);

    const out = await render({ seed, mode: v.mode, coverPt: pages => coverSize({ sku: v.sku, pages }) });
    const base = `prints/${seed}/${m.variant}-${RENDERER_VERSION}`;
    const interiorUrl = await putPDF(`${base}/interior.pdf`, out.interior);
    const coverUrl = await putPDF(`${base}/cover.pdf`, out.cover);
    cur = await saveOrder(id, { status: 'rendered', pages: out.pages, interiorUrl, coverUrl }, cur);

    const a = ship.address;
    const job = await createJob({
      externalId: `ds-${out.editionId}-${id.slice(-10)}`,
      title: m.tokenId ? `Desert Syntax — edition #${m.tokenId} (${out.editionId})` : `Desert Syntax — edition ${out.editionId}`,
      sku: v.sku, interiorUrl, coverUrl, level: m.level, email: cust.email,
      address: { name: ship.name || cust.name, street1: a.line1, street2: a.line2 || '', city: a.city, state_code: a.state || '',
                 postcode: a.postal_code, country_code: a.country, phone_number: cust.phone || '', email: cust.email },
    });
    const status = job.status?.name || 'CREATED';
    await putJSON(`lulu/${job.id}.json`, { session: id, status, tracking: [], at: new Date().toISOString() });
    return saveOrder(id, { status: 'placed', luluJobId: job.id, luluStatus: status }, cur);
  } catch (e) {
    await saveOrder(id, { status: 'failed', error: String(e.message || e).slice(0, 500) }, cur);
    throw e;
  }
}
