// ========================================================================
// OFF DA HOOK SALON SUITES - HARDENED PRODUCTS & INVENTORY API (VERCEL SERVERLESS)
// Cryptographic Token Verification for Catalog & Stock Modifications
// ========================================================================
const { createClient } = require('@supabase/supabase-js');
const { verifyToken } = require('./auth');
const { applySecureCors } = require('./_payment-validation');
const fs = require('fs');
const path = require('path');

let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

function validateVariants(value) {
  if (!Array.isArray(value) || value.length > 20) return null;
  const seenNames = new Set();
  const normalized = [];
  for (const option of value) {
    if (!option || typeof option.name !== 'string' || !option.name.trim() || option.name.trim().length > 100) return null;
    const name = option.name.trim();
    const price = Number(option.price);
    if (seenNames.has(name) || !Number.isFinite(price) || price <= 0 || price > 99999999.99) return null;
    seenNames.add(name);
    normalized.push({ name, price: Number(price.toFixed(2)) });
  }
  return normalized;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  applySecureCors(req, res, 'GET, POST, PUT, DELETE, OPTIONS', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Helper: Secure Cryptographic Session Token Verification
  const isAuthorized = () => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;

    const token = authHeader.substring(7).trim();
    const masterPin = process.env.ADMIN_PIN;
    if (!masterPin) return false;

    return verifyToken(token, masterPin) !== null;
  };

  try {
    // GET: Fetch all products with authoritative stock (Public Access)
    if (req.method === 'GET') {
      if (supabase) {
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .eq('is_active', true)
          .order('title', { ascending: true });
        
        if (error) {
          console.error('Supabase products fetch error:', error);
          throw error;
        }
        return res.status(200).json({ success: true, products: data });
      }

      // Catalog file fallback if database is offline
      const filePath = path.join(process.cwd(), 'assets', 'shop', 'products.json');
      if (fs.existsSync(filePath)) {
        const fileData = fs.readFileSync(filePath, 'utf8');
        const prods = JSON.parse(fileData).map(p => ({
          id: p.id,
          title: p.title,
          price: parseFloat((p.price || '0').replace(/[^0-9.]/g, '')),
          stock: p.stock || 12,
          category: p.category,
          volume: p.volume,
          image: p.mainImage || p.image,
          description: p.description
        }));
        return res.status(200).json({ success: true, products: prods });
      }

      return res.status(503).json({ success: false, error: 'Product catalog unavailable' });
    }

    // PUT: Update stock quantity or product details (Restricted to Admin)
    if (req.method === 'PUT') {
      if (!isAuthorized()) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Session expired or invalid' });
      }

      const { id, stock, price, title, category, description, image, is_active, track_inventory } = req.body || {};
      if (!id) return res.status(400).json({ success: false, error: 'Missing product ID' });

      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database service unavailable' });
      }

      const updates = { updated_at: new Date().toISOString() };
      if (typeof stock !== 'undefined') {
        const parsedStock = Number(stock);
        if (!Number.isSafeInteger(parsedStock) || parsedStock < 0 || parsedStock > 2147483647) return res.status(400).json({ success: false, error: 'Stock must be a non-negative 32-bit integer' });
        updates.stock = parsedStock;
      }
      if (typeof price !== 'undefined') {
        const parsedPrice = Number(price);
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 99999999.99) return res.status(400).json({ success: false, error: 'Price must be greater than $0 and at most $99,999,999.99' });
        updates.price = Number(parsedPrice.toFixed(2));
      }
      if (typeof title !== 'undefined') {
        if (typeof title !== 'string' || !title.trim() || title.trim().length > 200) return res.status(400).json({ success: false, error: 'Title must contain 1 to 200 characters' });
        updates.title = title.trim();
      }
      if (typeof category !== 'undefined') updates.category = category;
      if (typeof description !== 'undefined') updates.description = description;
      if (typeof image !== 'undefined') updates.image = image;
      if (typeof is_active === 'boolean') updates.is_active = is_active;
      if (typeof track_inventory === 'boolean') updates.track_inventory = track_inventory;
      if (typeof req.body?.variants !== 'undefined') {
        const variants = validateVariants(req.body.variants);
        if (!variants) return res.status(400).json({ success: false, error: 'Variants must be a list of up to 20 unique names with positive prices.' });
        updates.variants = variants;
      }

      const { data, error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', id)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) return res.status(404).json({ success: false, error: 'Product not found' });
      return res.status(200).json({ success: true, product: data[0] });
    }

    // POST: Add new product (Restricted to Admin)
    if (req.method === 'POST') {
      if (!isAuthorized()) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Session expired or invalid' });
      }

      const { id, title, price, stock, category, volume, image, description, track_inventory, variants: rawVariants } = req.body || {};
      const parsedPrice = Number(price);
      if (typeof title !== 'string' || !title.trim() || title.trim().length > 200 || !Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 99999999.99) {
        return res.status(400).json({ success: false, error: 'Valid title and positive price are required' });
      }

      const parsedStockNumber = stock !== undefined && stock !== null ? Number(stock) : 10;
      if (!Number.isSafeInteger(parsedStockNumber) || parsedStockNumber < 0 || parsedStockNumber > 2147483647) {
        return res.status(400).json({ success: false, error: 'Stock must be a non-negative 32-bit integer' });
      }
      const parsedStock = stock !== undefined && stock !== null
        ? parsedStockNumber
        : 10;

      const prodId = id || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      if (typeof prodId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(prodId)) {
        return res.status(400).json({ success: false, error: 'Product ID must use lowercase letters, numbers, and hyphens (max 100 characters)' });
      }

      const variants = typeof rawVariants === 'undefined' ? [] : validateVariants(rawVariants);
      if (!variants) return res.status(400).json({ success: false, error: 'Variants must be a list of up to 20 unique names with positive prices.' });

      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database service unavailable' });
      }

      const { data, error } = await supabase
        .from('products')
        .insert([{
          id: prodId,
          title: String(title).trim(),
          price: Number(parsedPrice.toFixed(2)),
          stock: parsedStock,
          track_inventory: typeof track_inventory === 'boolean' ? track_inventory : true,
          variants,
          is_active: true,
          category: category || 'general',
          volume: volume || 'Standard Size',
          image: image || 'assets/shop/xxxtra-strength-regrowth-serum-enhanced.jpg',
          description: description || ''
        }])
        .select();

      if (error) throw error;
      return res.status(201).json({ success: true, product: data[0] });
    }

    // DELETE: Archive product (Restricted to Admin)
    if (req.method === 'DELETE') {
      if (!isAuthorized()) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Session expired or invalid' });
      }

      const id = req.body?.id || req.query?.id;
      if (!id) return res.status(400).json({ success: false, error: 'Missing product ID' });

      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database service unavailable' });
      }

      const { error } = await supabase.from('products').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
      return res.status(200).json({ success: true, message: 'Product archived successfully' });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('Products API Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
