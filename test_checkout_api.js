const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const originalLoad = Module._load;
let mockState;

class StripeMock {
  constructor() {
    this.checkout = {
      sessions: {
        create: async config => {
          mockState.sessionConfig = config;
          return { id: 'cs_test_checkout123', url: 'https://checkout.example/session' };
        }
      }
    };
  }
}

Module._load = function (request, parent, isMain) {
  if (request === 'stripe') return StripeMock;
  if (request === '@supabase/supabase-js') {
    return { createClient: () => mockState.supabase };
  }
  return originalLoad.call(this, request, parent, isMain);
};

function makeSupabase(product, productError = null) {
  return {
    from(table) {
      if (table === 'products') {
        const query = {
          select() { return this; },
          eq() { return this; },
          async maybeSingle() { return { data: product, error: productError }; }
        };
        return query;
      }
      if (table === 'checkout_intents') {
        return {
          async insert(value) { mockState.intent = value; return { error: null }; },
          update(value) { return { eq: async () => { mockState.intentLink = value; return { error: null }; } }; }
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }
  };
}

function makeResponse() {
  return {
    code: null,
    body: null,
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
    end() { return this; }
  };
}

async function runCheckout({ product, productError, items, configureSupabase = true }) {
  process.env.STRIPE_SECRET_KEY = 'sk_test_mock';
  process.env.STOREFRONT_URL = 'https://offdahookhairsalon.com';
  if (configureSupabase) {
    process.env.SUPABASE_URL = 'https://supabase.example';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test';
  } else {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
  mockState = { supabase: makeSupabase(product, productError) };
  const modulePath = path.resolve(__dirname, 'api/checkout.js');
  delete require.cache[modulePath];
  const handler = require(modulePath);
  const response = makeResponse();
  await handler({ method: 'POST', headers: { origin: 'https://offdahookhairsalon.com' }, body: { items } }, response);
  return { response, state: mockState };
}

(async () => {
  const product = {
    id: 'xxxtra-strength-regrowth-serum',
    title: 'Xxxtra Strength Regrowth Serum',
    price: 25,
    stock: 10,
    image: 'assets/shop/xxxtra-strength-regrowth-serum-enhanced.jpg',
    is_active: true,
    track_inventory: true,
    variants: [
      { name: 'Small (4 oz)', price: 25 },
      { name: 'Large (8 oz)', price: 40 }
    ]
  };
  const { response, state } = await runCheckout({
    product,
    items: [{ id: product.id, title: product.title, variant: 'Large (8 oz)', price: '$0.01', quantity: 1 }]
  });
  assert.equal(response.code, 200);
  assert.equal(state.sessionConfig.line_items[0].price_data.unit_amount, 4000, 'Stripe uses the selected catalog variant price, not the client price');
  assert.equal(state.sessionConfig.shipping_options[0].shipping_rate_data.fixed_amount.amount, 400, 'standard delivery is 10%');
  assert.equal(state.sessionConfig.shipping_options[1].shipping_rate_data.fixed_amount.amount, 5000, 'express delivery is $50');
  assert.equal(state.intent.subtotal_cents, 4000);
  assert.equal(state.intent.shipping_cents, 400);
  console.log('PASS: Checkout prices variants and both delivery options from authoritative server data.');

  const duplicateCart = await runCheckout({
    product,
    items: [
      { id: product.id, variant: 'Small (4 oz)', quantity: 6 },
      { id: product.id, variant: 'Small (4 oz)', quantity: 6 }
    ]
  });
  assert.equal(duplicateCart.response.code, 400, 'duplicate cart lines aggregate for stock validation');
  assert.equal(duplicateCart.state.sessionConfig, undefined, 'Stripe session is not created when combined stock is insufficient');
  console.log('PASS: Duplicate product lines cannot bypass the inventory check.');

  const lookupFailure = await runCheckout({
    product: null,
    productError: { message: 'database unavailable' },
    items: [{ id: product.id, quantity: 1 }]
  });
  assert.equal(lookupFailure.response.code, 503, 'database lookup failures fail closed');
  assert.equal(lookupFailure.state.sessionConfig, undefined);
  console.log('PASS: Catalog database failures cannot fall back to stale stock or create a Stripe session.');

  const noDatabase = await runCheckout({
    product,
    items: [{ id: product.id, quantity: 1 }],
    configureSupabase: false
  });
  assert.equal(noDatabase.response.code, 503, 'checkout refuses to operate without Supabase');
  assert.equal(noDatabase.state.sessionConfig, undefined);
  console.log('PASS: Checkout stays disabled until the inventory database is configured.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  Module._load = originalLoad;
});
