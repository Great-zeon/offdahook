const assert = require('node:assert/strict');
const { validateStripeSession, resolveProductPrice } = require('./api/_payment-validation');

const intent = {
  id: 'ch_intent_test',
  status: 'pending',
  stripe_session_id: 'cs_test_shipping123',
  currency: 'usd',
  subtotal_cents: 12345,
  total_cents: 13580,
  items: [{ id: 'test-product', title: 'Test Product', qty: 1, price: 123.45 }]
};

function session(shippingCents, overrides = {}) {
  return {
    id: 'cs_test_shipping123',
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 12345,
    amount_total: 12345 + shippingCents,
    shipping_cost: { amount_total: shippingCents },
    total_details: { amount_shipping: shippingCents, amount_tax: 0, amount_discount: 0 },
    metadata: { checkout_intent_id: intent.id },
    ...overrides
  };
}

const standard = validateStripeSession(session(1235), { intent });
assert.equal(standard.shippingAmountCents, 1235, '10% standard delivery rounds to the nearest cent');
assert.equal(standard.amountTotalCents, 13580);

const express = validateStripeSession(session(5000), { intent });
assert.equal(express.shippingAmountCents, 5000, 'express delivery is exactly $50');
assert.equal(express.amountTotalCents, 17345);

for (const [label, candidate] of [
  ['unapproved delivery price', session(2000)],
  ['altered merchandise subtotal', session(1235, { amount_subtotal: 12344 })],
  ['altered paid total', session(1235, { amount_total: 13579 })],
  ['missing selected shipping amount', session(1235, { shipping_cost: null, total_details: { amount_shipping: null, amount_tax: 0, amount_discount: 0 } })]
]) {
  assert.throws(() => validateStripeSession(candidate, { intent }), { code: 'AMOUNT_MISMATCH' }, label);
}

console.log('PASS: Standard and express delivery prices validate; tampered totals and rates are rejected.');

const catalogProduct = {
  price: 25,
  variants: [
    { name: 'Small (4 oz)', price: 25 },
    { name: 'Large (8 oz)', price: 40 }
  ]
};
assert.equal(resolveProductPrice(catalogProduct, 'Large (8 oz)'), 40, 'variant price comes from the server catalog');
assert.equal(resolveProductPrice(catalogProduct, 'unlisted size'), null, 'unknown variants cannot be checked out');
assert.equal(resolveProductPrice(catalogProduct, ''), 25, 'base item price remains the server catalog price');
console.log('PASS: Catalog variants resolve to server prices and unknown variants are rejected.');
