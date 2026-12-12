// Print-on-demand: everything that changes between test and live, or between products, is here.
export const CHAIN = {
  // Same contract as editionsDesSyn/index.html: Base mainnet since 2026-12-08 (switch both together).
  id: 8453, name: 'Base',
  rpc: process.env.RPC_URL || 'https://base-rpc.publicnode.com',
  token: '0x34a1E70Ce0E8dE5D3Feb931EeADF128047a775C7',
  seedKey: '0x7365656400000000000000000000000000000000000000000000000000000000', // "seed" as bytes32
};

// Print orders are closed until the editions open (decided 2026-12-08): Thursday 2026-12-10 at 12 pm Eastern, the same
// moment as the mint. The quote and the checkout refuse before then; the pages say when. Same time as CONFIG.opens in
// editionsDesSyn/index.html: change both together. Set PRINT_OPENS to 0 to open at once.
export const PRINT_OPENS = Date.UTC(2026, 11, 10, 17, 0, 0);
export const PRINT_OPENS_TEXT = 'Print orders open Thursday, December 10 at 12 pm Eastern / 9 am Pacific.';
export const printOpen = () => Date.now() >= PRINT_OPENS;

export const SITE = process.env.SITE_URL || 'http://localhost:3000';
export const ON_VERCEL = !!process.env.VERCEL;                        // set by Vercel on every deployment; the dev script never sets it
export const CONTACT = process.env.PRINT_CONTACT_EMAIL || '';        // shown to buyers on the order and thanks pages; Lulu's contact for the job

// Lulu: Pocket Book 4.25 x 6.875 in, perfect bound, matte cover. One entry per paper the order page offers.
// mode is passed to DSBook.printEdition (book/src/book-renderer.js).
export const VARIANTS = {
  cream: { label: 'Full color cover, black on cream paper inside', sku: '0425X0687BWSTDPB060UC444MXX', mode: { gray: true } },
  // Not offered for now (decided 2026-12-08): the page shows no paper choice and orders only cream; the quote
  // and checkout refuse an unoffered paper, the entry stays so an old order can still be retried.
  color: { label: 'Full color bleed on white paper', sku: '0425X0687FCSTDPB060UW444MXX', mode: { bleed: true }, offered: false },
  // The edition's inks on unprinted white paper ({ white: true }) is not offered (decided 2026-12-01).
};

// Countries the order page offers, each with a public address used only to price shipping zones.
// Stripe then collects the buyer's real address, restricted to the country that was quoted.
export const COUNTRIES = {
  US: { name: 'United States', addr: { street1: '350 5th Ave', city: 'New York', state_code: 'NY', postcode: '10118' } },
  CA: { name: 'Canada', addr: { street1: '290 Bremner Blvd', city: 'Toronto', state_code: 'ON', postcode: 'M5V 3L9' } },
  GB: { name: 'United Kingdom', addr: { street1: '10 Downing St', city: 'London', postcode: 'SW1A 2AA' } },
  FR: { name: 'France', addr: { street1: '1 Rue de Rivoli', city: 'Paris', postcode: '75001' } },
  DE: { name: 'Germany', addr: { street1: 'Pariser Platz 1', city: 'Berlin', postcode: '10117' } },
  NL: { name: 'Netherlands', addr: { street1: 'Museumstraat 1', city: 'Amsterdam', postcode: '1071 XX' } },
  IT: { name: 'Italy', addr: { street1: 'Piazza del Colosseo 1', city: 'Roma', postcode: '00184' } },
  ES: { name: 'Spain', addr: { street1: 'Calle de Alcalá 1', city: 'Madrid', postcode: '28014' } },
  CH: { name: 'Switzerland', addr: { street1: 'Bahnhofstrasse 1', city: 'Zürich', postcode: '8001' } },
  JP: { name: 'Japan', addr: { street1: '1-1 Chiyoda', city: 'Tokyo', postcode: '100-8111' } },
  AU: { name: 'Australia', addr: { street1: 'Bennelong Point', city: 'Sydney', state_code: 'NSW', postcode: '2000' } },
};
export const LEVELS = { MAIL: 'Mail', EXPEDITED: 'Expedited' }; // Lulu shipping levels offered (when Lulu has them for the country)

// Price = a flat $15 for the book, plus postage at Lulu's own shipping rate for the country and level (decided 2026-12-02).
// Lulu's printing cost (about $3.50 to $4.75 at 62 pages), its fee, the sales tax and Stripe's fee all come out of the $15.
export const PRICING = {
  bookUsd: +(process.env.PRINT_BOOK_USD ?? 15),  // what the buyer pays for the book itself, in dollars
  quotePages: 62,                                 // print editions run 44-63 pages (long chapters continue on a second page); quote the longest
};

// Studio orders (decided 2026-12-12): a print link carrying ?studio=<PRINT_STUDIO_CODE> (the author's and ae/ra's own copies)
// pays these book prices instead of PRICING.bookUsd and may choose the full-bleed paper, which nobody else is offered.
// The code is a Vercel secret; unset, no link is a studio link. Change the code if a link leaks.
export const STUDIO = { bookUsd: { cream: 6, color: 7 } };
export const isStudio = code => !!process.env.PRINT_STUDIO_CODE && code === process.env.PRINT_STUDIO_CODE;
export const paperFor = (variant, studio) => { const v = VARIANTS[variant]; return v && (v.offered !== false || studio) ? v : null; };
export const papersFor = studio => Object.fromEntries(Object.entries(VARIANTS).filter(([, x]) => x.offered !== false || studio).map(([k, x]) => [k, x.label]));
export const bookUsdFor = (variant, studio) => studio ? STUDIO.bookUsd[variant] : PRICING.bookUsd;

export const LULU_HOST = process.env.LULU_ENV === 'production' ? 'api.lulu.com' : 'api.sandbox.lulu.com';
export const PRODUCTION_DELAY_MIN = 60;          // a placed job stays cancellable at Lulu for this long
export const MAX_PER_TOKEN = +(process.env.PRINT_MAX_PER_TOKEN ?? 5);
