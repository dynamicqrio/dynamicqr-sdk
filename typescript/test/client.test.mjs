import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import { DynamicQRClient, DynamicQRError, verifyWebhookSignature } from '../src/index.mjs';

test('DynamicQRClient sends Bearer auth, creates QR codes, downloads SVG, and decodes 422 errors', async () => {
  const server = http.createServer((req, res) => {
    assert.equal(req.headers.authorization, 'Bearer dqr_live_demo');

    if (req.method === 'POST' && req.url === '/api/v1/qr-codes') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const data = JSON.parse(body);
        if (!data.link) {
          res.writeHead(422, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Validation failed', errors: { link: ['Required'] } }));
          return;
        }
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ qr_code: { id: 7, link_url: 'https://dynamicqr.io/qr/demo' } }));
      });
      return;
    }

    if (req.method === 'GET' && req.url === '/api/v1/qr-codes/7/download/svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      res.end('<svg></svg>');
      return;
    }

    if (req.method === 'DELETE' && req.url === '/api/v1/webhooks/9') {
      res.writeHead(204);
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();

  const client = new DynamicQRClient({
    apiKey: 'dqr_live_demo',
    baseUrl: `http://127.0.0.1:${port}/api/v1`,
  });

  const created = await client.createQRCode({
    type: 'link',
    name: 'Demo',
    link: 'https://example.com',
  });
  assert.equal(created.qr_code.id, 7);

  const svg = await client.downloadSVG(7);
  assert.equal(svg, '<svg></svg>');

  const deleted = await client.deleteWebhook(9);
  assert.equal(deleted, undefined);

  assert.throws(() => new DynamicQRClient({ apiKey: 'dqr_live_bad\r\nX-Injected: 1' }));

  await assert.rejects(
    () => client.createQRCode({ type: 'link', name: 'Bad' }),
    (err) => err instanceof DynamicQRError && err.status === 422 && err.errors?.link?.[0] === 'Required',
  );

  await new Promise((r) => server.close(r));
});

test('verifyWebhookSignature validates valid HMAC signatures and rejects tampered or expired payloads', () => {
  const secret = 'whsec_test_secret';
  const rawBody = JSON.stringify({ event: 'qr.scanned', qr_code: { id: 42 } });
  const now = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${now}.${rawBody}`).digest('hex');

  assert.equal(verifyWebhookSignature(rawBody, `t=${now},v1=${sig}`, secret), true);
  assert.equal(verifyWebhookSignature(`${rawBody} `, `t=${now},v1=${sig}`, secret), false);
  assert.equal(verifyWebhookSignature(rawBody, `t=${now - 600},v1=${sig}`, secret), false);
});
