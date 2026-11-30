
const assert = require('assert');

// Mock external modules if not present
const Module = require('module');
const origRequire = Module.prototype.require;

Module.prototype.require = function(path) {
  if (path === '@supabase/supabase-js') {
    return {
      createClient: () => ({
        from: () => ({
          select: () => ({
            eq: () => ({ single: async () => ({ data: null, error: null }), order: () => ({ data: [], error: null }) }),
            order: () => ({ data: [], error: null }),
            is: () => ({ order: () => ({ data: [], error: null }) })
          }),
          insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'test_123' }, error: null }) }) }),
          update: () => ({ eq: () => ({ select: () => ({ single: async () => ({ data: { id: 'test_123' }, error: null }) }) }) }),
          delete: () => ({ eq: async () => ({ error: null }) })
        }),
        rpc: async () => ({ data: { success: true, order_id: 'ord_mock' }, error: null })
      })
    };
  }
  if (path === 'stripe') {
    return function() {
      return {
        checkout: {
          sessions: {
            create: async () => ({ id: 'cs_test_mock', url: 'https://checkout.stripe.com/pay/cs_test_mock' }),
            retrieve: async () => ({ id: 'cs_test_mock', payment_status: 'paid', amount_total: 10000, metadata: {} })
          }
        },
        webhooks: {
          constructEvent: (body, sig, secret) => ({ id: 'evt_mock', type: 'checkout.session.completed', data: { object: { id: 'cs_test_mock' } } })
        }
      };
    };
  }
  return origRequire.apply(this, arguments);
};

const funcs = ['auth', 'checkout', 'contact', 'orders', 'products', 'webhook', 'verify-session', 'notifications-retry', 'resend-webhook'];

async function run() {
  console.log('Testing Netlify Function handlers with mocked dependencies...');
  
  // 1. Test Products GET
  const products = require('./netlify/functions/products.js');
  const resProducts = await products.handler({ httpMethod: 'GET', queryStringParameters: {} }, {});
  assert.strictEqual(resProducts.statusCode, 200, 'Products GET should return 200');
  console.log('[PASS] products.js GET returned 200');

  // 2. Test Auth OPTIONS (CORS preflight)
  const auth = require('./netlify/functions/auth.js');
  const resAuthOptions = await auth.handler({ httpMethod: 'OPTIONS', headers: { origin: 'https://offdahookmockup.netlify.app' } }, {});
  assert.strictEqual(resAuthOptions.statusCode, 200, 'Auth OPTIONS should return 200');
  console.log('[PASS] auth.js OPTIONS preflight returned 200');

  // 3. Test Contact validation failure
  const contact = require('./netlify/functions/contact.js');
  const resContactBad = await contact.handler({ httpMethod: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}) }, {});
  assert.strictEqual(resContactBad.statusCode, 400, 'Contact empty body should return 400');
  console.log('[PASS] contact.js empty body returned 400');

  // 4. Test Orders without token
  const orders = require('./netlify/functions/orders.js');
  const resOrders = await orders.handler({ httpMethod: 'GET', headers: {} }, {});
  assert.strictEqual(resOrders.statusCode, 401, 'Orders without token should return 401');
  console.log('[PASS] orders.js unauthorized returned 401');

  // 5. Test Webhook without signature
  const webhook = require('./netlify/functions/webhook.js');
  const resWebhook = await webhook.handler({ httpMethod: 'POST', headers: {}, body: '{}' }, {});
  assert.strictEqual(resWebhook.statusCode, 400, 'Webhook without signature should return 400');
  console.log('[PASS] webhook.js missing signature returned 400');

  // 6. Test Verify-Session without session_id
  const verify = require('./netlify/functions/verify-session.js');
  const resVerify = await verify.handler({ httpMethod: 'GET', queryStringParameters: {} }, {});
  assert.strictEqual(resVerify.statusCode, 400, 'Verify without session_id should return 400');
  console.log('[PASS] verify-session.js missing session_id returned 400');

  // 7. Test Notifications-Retry without secret
  const retry = require('./netlify/functions/notifications-retry.js');
  const resRetry = await retry.handler({ httpMethod: 'POST', headers: {} }, {});
  assert.strictEqual(resRetry.statusCode, 401, 'Retry without auth should return 401');
  console.log('[PASS] notifications-retry.js unauthorized returned 401');

  // 8. Test Resend-Webhook without signature
  const resend = require('./netlify/functions/resend-webhook.js');
  const resResend = await resend.handler({ httpMethod: 'POST', headers: {}, body: '{}' }, {});
  assert.strictEqual(resResend.statusCode, 503, 'Resend webhook without secret should return 503');
  console.log('[PASS] resend-webhook.js unconfigured returned 503');

  // 9. Test Checkout with empty bag
  const checkout = require('./netlify/functions/checkout.js');
  const resCheckout = await checkout.handler({ httpMethod: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: [] }) }, {});
  assert.strictEqual(resCheckout.statusCode, 400, 'Checkout empty items should return 400');
  console.log('[PASS] checkout.js empty items returned 400');

  console.log('ALL 9 NETLIFY FUNCTION WRAPPERS VERIFIED SUCCESSFULLY!');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
