import { PRICING } from './config.js';

// Lulu's quote → what the buyer pays, in cents: the flat book price, plus Lulu's shipping cost as postage.
export function priceFor(q, bookUsd = PRICING.bookUsd) {
  const bookCents = Math.round(bookUsd * 100);
  const shippingCents = Math.round(q.shipping * 100);
  return { totalCents: bookCents + shippingCents, shippingCents, bookCents };
}
