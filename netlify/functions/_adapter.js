// ========================================================================
// OFF DA HOOK SALON SUITES - NETLIFY FUNCTIONS UNIVERSAL ADAPTER
// Bridges Netlify/AWS Lambda (event, context) to Vercel/Express (req, res)
// Preserves exact payload streaming, raw body buffering, headers, and status codes.
// ========================================================================

const { Readable } = require('stream');

/**
 * Wraps a Vercel/Express-style (req, res) handler into a Netlify Function handler.
 * @param {Function} vercelHandler - async (req, res) => { ... }
 * @returns {Function} netlifyHandler - async (event, context) => { ... }
 */
function createNetlifyHandler(vercelHandler) {
  return async function netlifyHandler(event, context) {
    return new Promise(async (resolve) => {
      let isResolved = false;
      const responseHeaders = {};
      let responseStatusCode = 200;

      const finish = (statusCode, body) => {
        if (isResolved) return;
        isResolved = true;
        resolve({
          statusCode: statusCode || responseStatusCode,
          headers: responseHeaders,
          body: typeof body === 'string' ? body : JSON.stringify(body || '')
        });
      };

      try {
        const rawBuffer = event.isBase64Encoded
          ? Buffer.from(event.body || '', 'base64')
          : Buffer.from(event.body || '', 'utf8');

        // Create readable stream that mimics Node's http.IncomingMessage
        const req = Readable.from(rawBuffer);
        req.method = event.httpMethod || 'GET';
        req.headers = {};
        if (event.headers) {
          for (const [k, v] of Object.entries(event.headers)) {
            req.headers[k.toLowerCase()] = v;
          }
        }
        req.query = event.queryStringParameters || {};
        req.rawBody = rawBuffer;

        // Populate req.body
        if (rawBuffer.length > 0) {
          const contentType = req.headers['content-type'] || '';
          if (contentType.includes('application/json') || (!contentType && rawBuffer.toString('utf8').trim().startsWith('{'))) {
            try {
              req.body = JSON.parse(rawBuffer.toString('utf8'));
            } catch {
              req.body = rawBuffer.toString('utf8');
            }
          } else {
            req.body = rawBuffer.toString('utf8');
          }
        } else {
          req.body = {};
        }

        // Mock ServerResponse
        const res = {
          statusCode: 200,
          setHeader(key, value) {
            responseHeaders[key] = value;
            return this;
          },
          getHeader(key) {
            return responseHeaders[key];
          },
          writeHead(status, headers) {
            responseStatusCode = status;
            if (headers) {
              for (const [k, v] of Object.entries(headers)) {
                responseHeaders[k] = v;
              }
            }
            return this;
          },
          status(code) {
            responseStatusCode = code;
            this.statusCode = code;
            return this;
          },
          json(data) {
            if (!responseHeaders['Content-Type'] && !responseHeaders['content-type']) {
              responseHeaders['Content-Type'] = 'application/json';
            }
            finish(responseStatusCode, JSON.stringify(data));
          },
          send(data) {
            if (typeof data === 'object' && !Buffer.isBuffer(data)) {
              if (!responseHeaders['Content-Type'] && !responseHeaders['content-type']) {
                responseHeaders['Content-Type'] = 'application/json';
              }
              finish(responseStatusCode, JSON.stringify(data));
            } else {
              finish(responseStatusCode, data ? data.toString() : '');
            }
          },
          end(data) {
            finish(responseStatusCode, data ? data.toString() : '');
          }
        };

        await vercelHandler(req, res);
      } catch (err) {
        if (!isResolved) {
          isResolved = true;
          console.error('Unhandled Netlify adapter error:', err);
          resolve({
            statusCode: 500,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Internal Server Error', message: err.message })
          });
        }
      }
    });
  };
}

module.exports = { createNetlifyHandler };
