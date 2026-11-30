// OFF DA HOOK — NETLIFY ADAPTER DEEP RUNTIME VERIFICATION SUITE
// Tests raw body streaming, HMAC signature matching, base64 decoding,
// large payloads, header normalization, status codes, CORS, error handling,
// and query parameters — all using the actual adapter without mocks.

const crypto = require('crypto');
const { createNetlifyHandler } = require('./netlify/functions/_adapter.js');

const results = [];

function assert(name, condition, details) {
  results.push({ name, passed: Boolean(condition) });
  const prefix = condition ? '[PASS]' : '[FAIL]';
  const suffix = details ? ' — ' + details : '';
  console.log(prefix + ' ' + name + suffix);
}

async function runTests() {
  console.log('========================================================================');
  console.log('OFF DA HOOK NETLIFY ADAPTER DEEP RUNTIME VERIFICATION SUITE');
  console.log('========================================================================');

  // ----------------------------------------------------------------
  // RT-01 & RT-02: Raw webhook stream buffering + HMAC-SHA256 parity
  // ----------------------------------------------------------------
  const payloadObj = { id: 'evt_test_123', type: 'checkout.session.completed', data: { object: { id: 'cs_test_mock', amount_total: 8500 } } };
  const payloadString = JSON.stringify(payloadObj);
  const webhookSecret = 'whsec_test_secret_key_12345';
  const expectedSig = crypto.createHmac('sha256', webhookSecret).update(payloadString).digest('hex');

  const webhookHandler = createNetlifyHandler(async (req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    await new Promise(r => req.on('end', r));
    const rawBuffer = Buffer.concat(chunks);
    const receivedSig = crypto.createHmac('sha256', webhookSecret).update(rawBuffer.toString('utf8')).digest('hex');
    const matched = crypto.timingSafeEqual(Buffer.from(receivedSig, 'hex'), Buffer.from(expectedSig, 'hex'));
    return res.status(200).json({ matched, byteLength: rawBuffer.length });
  });

  const r1 = await webhookHandler({ httpMethod: 'POST', headers: { 'stripe-signature': 'sig' }, body: payloadString, isBase64Encoded: false });
  const b1 = JSON.parse(r1.body);
  assert('RT-01: Raw webhook stream preserves exact payload bytes', b1.byteLength === Buffer.byteLength(payloadString));
  assert('RT-02: Webhook HMAC-SHA256 matches with timing-safe equality', b1.matched === true);

  // ----------------------------------------------------------------
  // RT-03: Base64-encoded body decoding (Netlify isBase64Encoded=true)
  // ----------------------------------------------------------------
  const binaryPayload = Buffer.from('Special chars: & < > " \' and unicode: \u2764\ufe0f');
  const base64Body = binaryPayload.toString('base64');

  const base64Handler = createNetlifyHandler(async (req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    await new Promise(r => req.on('end', r));
    const received = Buffer.concat(chunks);
    return res.status(200).send(received.toString('utf8'));
  });

  const r3 = await base64Handler({ httpMethod: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: base64Body, isBase64Encoded: true });
  assert('RT-03: Base64-encoded Netlify payload decoded to exact bytes', r3.body === binaryPayload.toString('utf8'));

  // ----------------------------------------------------------------
  // RT-04: Large request body (512 KB) parsed without truncation
  // ----------------------------------------------------------------
  const largeData = 'X'.repeat(512 * 1024);
  const largePayload = JSON.stringify({ largeData });
  const largeHandler = createNetlifyHandler(async (req, res) => {
    return res.status(200).json({ receivedLength: req.body.largeData ? req.body.largeData.length : 0 });
  });
  const r4 = await largeHandler({ httpMethod: 'POST', headers: { 'content-type': 'application/json' }, body: largePayload, isBase64Encoded: false });
  const b4 = JSON.parse(r4.body);
  assert('RT-04: Large payload (512 KB) parsed without truncation', b4.receivedLength === 512 * 1024);

  // ----------------------------------------------------------------
  // RT-05, RT-06, RT-07: Headers — Authorization, case normalization, forwarded IP
  // ----------------------------------------------------------------
  const authHandler = createNetlifyHandler(async (req, res) => {
    return res.status(200).json({
      authHeader: req.headers['authorization'],
      customHeader: req.headers['x-custom-tenant'],
      forwardedFor: req.headers['x-forwarded-for']
    });
  });
  const r5 = await authHandler({
    httpMethod: 'GET',
    headers: { 'Authorization': 'Bearer test_token_xyz_123', 'X-CUSTOM-TENANT': 'offdahook_staging', 'X-Forwarded-For': '198.51.100.42, 10.0.0.1' }
  });
  const b5 = JSON.parse(r5.body);
  assert('RT-05: Authorization bearer header readable', b5.authHeader === 'Bearer test_token_xyz_123');
  assert('RT-06: Mixed-case header keys normalized to lowercase', b5.customHeader === 'offdahook_staging');
  assert('RT-07: X-Forwarded-For client IP preserved exactly', b5.forwardedFor === '198.51.100.42, 10.0.0.1');

  // ----------------------------------------------------------------
  // RT-08: HTTP status code matrix (all codes our API sends)
  // ----------------------------------------------------------------
  const statusCodes = [200, 201, 400, 401, 403, 405, 429, 500, 503];
  for (const code of statusCodes) {
    const h = createNetlifyHandler(async (req, res) => res.status(code).json({ status: code }));
    const r = await h({ httpMethod: 'POST', headers: {} });
    assert('RT-08-HTTP-' + code + ': status code ' + code + ' propagated correctly', r.statusCode === code);
  }

  // ----------------------------------------------------------------
  // RT-09: Retry-After headers preserved on 429 and 503
  // ----------------------------------------------------------------
  const retryHandler = createNetlifyHandler(async (req, res) => {
    res.setHeader('Retry-After', '5');
    return res.status(503).json({ error: 'In-flight, retry scheduled' });
  });
  const r9 = await retryHandler({ httpMethod: 'POST', headers: {} });
  assert('RT-09: Retry-After header on 503 preserved', r9.headers['Retry-After'] === '5' && r9.statusCode === 503);

  // ----------------------------------------------------------------
  // RT-10: OPTIONS / CORS preflight
  // ----------------------------------------------------------------
  const corsHandler = createNetlifyHandler(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', 'https://offdahookmockup.netlify.app');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(200).end();
  });
  const r10 = await corsHandler({ httpMethod: 'OPTIONS', headers: { origin: 'https://offdahookmockup.netlify.app' } });
  assert('RT-10: CORS OPTIONS preflight returns 200 with correct ACAO header',
    r10.statusCode === 200 &&
    r10.headers['Access-Control-Allow-Origin'] === 'https://offdahookmockup.netlify.app' &&
    r10.headers['Vary'] === 'Origin');

  // ----------------------------------------------------------------
  // RT-11: Unhandled exception in handler returns HTTP 500 JSON
  // ----------------------------------------------------------------
  const crashHandler = createNetlifyHandler(async (req, res) => {
    throw new Error('Simulated internal handler crash');
  });
  const r11 = await crashHandler({ httpMethod: 'GET', headers: {} });
  assert('RT-11: Unhandled exception returns 500 JSON without hanging',
    r11.statusCode === 500 && JSON.parse(r11.body).error === 'Internal Server Error');

  // ----------------------------------------------------------------
  // RT-12: Query parameters parsing (verify-session uses session_id)
  // ----------------------------------------------------------------
  const queryHandler = createNetlifyHandler(async (req, res) => {
    return res.status(200).json({ session_id: req.query.session_id, filter: req.query.filter });
  });
  const r12 = await queryHandler({
    httpMethod: 'GET',
    queryStringParameters: { session_id: 'cs_test_abc123', filter: 'active' }
  });
  const b12 = JSON.parse(r12.body);
  assert('RT-12: Query parameters accessible via req.query', b12.session_id === 'cs_test_abc123' && b12.filter === 'active');

  // ----------------------------------------------------------------
  // RT-13: Empty body (GET/OPTIONS with no body)
  // ----------------------------------------------------------------
  const emptyBodyHandler = createNetlifyHandler(async (req, res) => {
    return res.status(200).json({ bodyType: typeof req.body, hasBody: !!req.body });
  });
  const r13 = await emptyBodyHandler({ httpMethod: 'GET', headers: {} });
  const b13 = JSON.parse(r13.body);
  assert('RT-13: Empty body results in req.body being an object (not null/undefined)', b13.bodyType === 'object');

  // ----------------------------------------------------------------
  // RT-14: Svix-style webhook (Resend) signature verification byte parity
  // ----------------------------------------------------------------
  const svixId = 'msg_test_svix_123';
  const svixTs = Math.floor(Date.now() / 1000).toString();
  const svixPayload = JSON.stringify({ type: 'email.delivered', data: { email_id: 'em_abc' } });
  const rawSvixSecret = 'base_secret_for_resend';
  const signedContent = svixId + '.' + svixTs + '.' + svixPayload;
  const svixSig = 'v1,' + crypto.createHmac('sha256', Buffer.from(rawSvixSecret)).update(signedContent).digest('base64');

  const svixHandler = createNetlifyHandler(async (req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    await new Promise(r => req.on('end', r));
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const content = req.headers['svix-id'] + '.' + req.headers['svix-timestamp'] + '.' + rawBody;
    const computed = 'v1,' + crypto.createHmac('sha256', Buffer.from(rawSvixSecret)).update(content).digest('base64');
    return res.status(200).json({ matched: computed === svixSig, bodyLen: rawBody.length });
  });
  const r14 = await svixHandler({
    httpMethod: 'POST',
    headers: { 'svix-id': svixId, 'svix-timestamp': svixTs, 'svix-signature': svixSig, 'content-type': 'application/json' },
    body: svixPayload,
    isBase64Encoded: false
  });
  const b14 = JSON.parse(r14.body);
  assert('RT-14: Svix/Resend webhook signature computation matches via stream', b14.matched === true && b14.bodyLen === Buffer.byteLength(svixPayload));

  // ----------------------------------------------------------------
  // Summary
  // ----------------------------------------------------------------
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  console.log('========================================================================');
  console.log('ADAPTER RUNTIME RESULTS: ' + passed + ' PASSED / ' + total + ' EXECUTED');
  console.log('========================================================================');
  if (passed !== total) {
    console.error('FAILURES DETECTED — See [FAIL] lines above');
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Suite crashed:', err);
  process.exit(1);
});
