// ========================================================================
// OFF DA HOOK SALON SUITES - HARDENED STRIPE CHECKOUT API (VERCEL SERVERLESS)
// Third-Round Zero-Trust Hardening Corrections:
//   1. Server-Authoritative Checkout Intents: Persists cart & totals in Supabase,
//      storing compact 'checkout_intent_id' in Stripe metadata (eliminates JSON truncation).
//   2. Canonical Storefront Redirect URLs: Origin header validated against strict allowlist;
//      untrusted origins fall back to canonical STOREFRONT_URL.
//   3. Strict Input & Track-Inventory Guards: Rejects non-integer or >10000 quantities.
// ========================================================================
const Stripe = require('stripe');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const { applySecureCors, STORE_CONFIG, resolveProductPrice } = require('./_payment-validation');

let stripe = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2023-10-16'
  });
}

let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const safeOrigin = applySecureCors(req, res, 'POST, OPTIONS', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const { items, customerEmail } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({ success: false, error: 'Your crown bag is empty. Please select formulas before checking out.' });
    }

    // 1. Production Gateway Verification
    if (!stripe) {
      return res.status(503).json({
        success: false,
        error: 'Online payment processing is temporarily undergoing maintenance. Please call Off Da Hook Salon Suites directly at (347) 238-1602 to complete your order.'
      });
    }

    // Orders and stock must be backed by the live catalog and atomic database
    // fulfillment path. A local JSON fallback can become stale and oversell.
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Online checkout is not available until the inventory database is configured.' });
    }

    // 2. Authoritative Server-Side Product & Inventory Verification
    // CRITICAL: Prices and stock are fetched strictly from the database; client prices ignored.
    const verifiedLineItems = [];
    const sanitizedCartMetadata = [];
    const requestedQuantities = new Map();

    for (const item of items) {
      const quantity = Number(item?.quantity);
      if (!item?.id || typeof item.id !== 'string' || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10000) {
        return res.status(400).json({ success: false, error: 'Invalid cart contents or quantity. Please clear your bag and re-add your formulas.' });
      }
      if (typeof item.variant !== 'undefined' && (typeof item.variant !== 'string' || item.variant.length > 100)) {
        return res.status(400).json({ success: false, error: 'Invalid product option. Please select an available option and try again.' });
      }
      const combined = (requestedQuantities.get(item.id) || 0) + quantity;
      if (!Number.isSafeInteger(combined) || combined > 10000) {
        return res.status(400).json({ success: false, error: 'The combined quantity for a formula exceeds the checkout limit.' });
      }
      requestedQuantities.set(item.id, combined);
    }

    for (const item of items) {
      const productId = item.id;
      const quantity = Number(item.quantity);

      if (!productId || typeof productId !== 'string' || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10000) {
        return res.status(400).json({
          success: false,
          error: 'Invalid cart contents or quantity. Please clear your bag and re-add your formulas.'
        });
      }

      let authoritativeProduct = null;

      const { data: dbProd, error: productError } = await supabase
        .from('products')
        .select('id, title, price, stock, image, is_active, track_inventory, variants')
        .eq('id', productId)
        .maybeSingle();

      if (productError) {
        console.error('Checkout catalog lookup failed:', productError.message);
        return res.status(503).json({ success: false, error: 'Inventory could not be verified. Please try checkout again shortly.' });
      }
      authoritativeProduct = dbProd;

      if (!authoritativeProduct || authoritativeProduct.is_active === false) {
        return res.status(400).json({
          success: false,
          error: `Formula "${item.title || productId}" is no longer available in our salon apothecary.`
        });
      }

      const trackInventory = authoritativeProduct.track_inventory !== false;
      if (trackInventory && authoritativeProduct.stock < requestedQuantities.get(productId)) {
        return res.status(400).json({
          success: false,
          error: `Apologies! "${authoritativeProduct.title}" only has ${authoritativeProduct.stock} unit(s) remaining in stock.`
        });
      }

      const requestedVariant = typeof item.variant === 'string' ? item.variant.trim() : '';
      const authoritativePrice = resolveProductPrice(authoritativeProduct, requestedVariant);
      if (authoritativePrice === null) {
        if (requestedVariant) {
          return res.status(400).json({ success: false, error: `The selected option for "${authoritativeProduct.title}" is unavailable. Please choose an available option.` });
        }
        console.error(`Invalid catalog price for product ${productId}`);
        return res.status(503).json({ success: false, error: 'A product price needs to be corrected before checkout can continue.' });
      }
      const unitAmountInCents = Math.round(authoritativePrice * 100);

      const imageUrl = authoritativeProduct.image && authoritativeProduct.image.startsWith('http')
        ? authoritativeProduct.image
        : `${safeOrigin}/${(authoritativeProduct.image || 'assets/shop/xxxtra-strength-regrowth-serum-enhanced.jpg').replace(/^\//, '')}`;

      verifiedLineItems.push({
        price_data: {
          currency: 'usd',
          product_data: {
            name: authoritativeProduct.title,
            description: requestedVariant ? `Variant: ${requestedVariant}` : 'Off Da Hook Signature Formula',
            images: [imageUrl],
            metadata: {
              productId: authoritativeProduct.id,
              variant: requestedVariant
            }
          },
          unit_amount: unitAmountInCents
        },
        quantity: quantity
      });

      sanitizedCartMetadata.push({
        id: authoritativeProduct.id,
        title: authoritativeProduct.title,
        qty: quantity,
        price: authoritativePrice,
        variant: requestedVariant
      });
    }

    // 3. Server-Side Checkout Intent Persistence in Supabase (Integer Cents Precision)
    // Stores full authoritative items, prices, and totals server-side.
    // Fails closed with HTTP 503 if Supabase is configured and intent cannot be persisted.
    const intentId = `ch_intent_${crypto.randomBytes(12).toString('hex')}`;
    const subtotalCents = verifiedLineItems.reduce((acc, item) => acc + (item.price_data.unit_amount * item.quantity), 0);
    const shippingCents = Math.round(subtotalCents * STORE_CONFIG.STANDARD_SHIPPING_RATE_BPS / 10000);
    const expressShippingCents = STORE_CONFIG.EXPRESS_SHIPPING_CENTS;
    const totalCents = subtotalCents + shippingCents;
    const subtotalDollars = Number((subtotalCents / 100).toFixed(2));
    const shippingDollars = Number((shippingCents / 100).toFixed(2));
    const totalDollars = Number((totalCents / 100).toFixed(2));
    const expiresAt = new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString(); // 25 hours (covers Stripe 24h TTL)

    if (supabase) {
      const { error: intentErr } = await supabase.from('checkout_intents').insert({
        id: intentId,
        items: sanitizedCartMetadata,
        subtotal: subtotalDollars,
        shipping_amount: shippingDollars,
        total_amount: totalDollars,
        subtotal_cents: subtotalCents,
        shipping_cents: shippingCents,
        total_cents: totalCents,
        currency: 'usd',
        status: 'pending',
        expires_at: expiresAt
      });

      if (intentErr) {
        console.error('CRITICAL: Failed to persist checkout_intent before Stripe redirect:', intentErr.message);
        return res.status(503).json({
          success: false,
          error: 'Checkout initialization temporarily unavailable. Please try again in a moment.'
        });
      }
    }

    const sessionMetadata = {
      checkout_intent_id: intentId,
      itemCount: String(verifiedLineItems.length)
    };

    const rawItemsJson = JSON.stringify(sanitizedCartMetadata);
    if (rawItemsJson.length <= 450) {
      sessionMetadata.itemsJson = rawItemsJson;
    }

    // 4. Create Stripe Checkout Session
    // PAYMENT METHOD ARCHITECTURE: Restricted explicitly to 'card' (credit/debit).
    const sessionConfig = {
      payment_method_types: ['card'],
      line_items: verifiedLineItems,
      mode: 'payment',
      billing_address_collection: 'required',
      shipping_address_collection: {
        allowed_countries: ['US']
      },
      phone_number_collection: {
        enabled: true
      },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: shippingCents, currency: 'usd' },
            display_name: 'Standard Delivery (10% of order subtotal)',
            delivery_estimate: {
              minimum: { unit: 'business_day', value: 2 },
              maximum: { unit: 'business_day', value: 5 }
            }
          }
        },
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: expressShippingCents, currency: 'usd' },
            display_name: 'Express Delivery',
            delivery_estimate: {
              minimum: { unit: 'business_day', value: 1 },
              maximum: { unit: 'business_day', value: 2 }
            }
          }
        }
      ],
      success_url: `${safeOrigin}/shop.html?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${safeOrigin}/shop.html?order=cancelled`,
      metadata: sessionMetadata
    };

    if (typeof customerEmail === 'string' && customerEmail.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      sessionConfig.customer_email = customerEmail;
    }

    const session = await stripe.checkout.sessions.create(sessionConfig);

    if (supabase) {
      try {
        await supabase.from('checkout_intents')
          .update({ stripe_session_id: session.id, updated_at: new Date().toISOString() })
          .eq('id', intentId);
      } catch (linkErr) {
        console.warn('Failed to link session to checkout_intent:', linkErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      url: session.url,
      sessionId: session.id
    });
  } catch (err) {
    console.error('Checkout API Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Unable to initialize checkout. Please contact the salon at (347) 238-1602.'
    });
  }
};
