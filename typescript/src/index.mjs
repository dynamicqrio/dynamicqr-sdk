import crypto from 'node:crypto';

export class DynamicQRError extends Error {
  /**
   * @param {number} status
   * @param {string} message
   * @param {Record<string, string[]> | undefined} errors
   */
  constructor(status, message, errors) {
    super(message);
    this.name = 'DynamicQRError';
    this.status = status;
    this.errors = errors;
  }
}

export class DynamicQRClient {
  /**
   * @param {{ apiKey: string; baseUrl?: string; fetch?: typeof globalThis.fetch }} options
   */
  constructor(options) {
    if (!options?.apiKey || !options.apiKey.trim()) {
      throw new Error('DynamicQRClient requires a non-empty apiKey.');
    }
    const key = options.apiKey.trim();
    if (/[\r\n]/.test(key)) {
      throw new Error('DynamicQRClient apiKey must not contain newline characters.');
    }
    this.apiKey = key;
    this.baseUrl = (options.baseUrl || 'https://dynamicqr.io/api/v1').replace(/\/+$/, '');
    this.fetchImpl = options.fetch || globalThis.fetch;
  }

  /**
   * @param {string} method
   * @param {string} path
   * @param {unknown} [body]
   * @param {Record<string, string | number | undefined>} [query]
   */
  async request(method, path, body, query) {
    const url = new URL(`${this.baseUrl}${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const headers = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
    };
    const init = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    const res = await this.fetchImpl(url, init);
    if (!res.ok) {
      let msg = `DynamicQR API error (${res.status})`;
      let errors;
      try {
        const data = await res.json();
        if (data?.message) msg = data.message;
        if (data?.errors) errors = data.errors;
      } catch {
        // Non-JSON error body
      }
      throw new DynamicQRError(res.status, msg, errors);
    }

    if (res.status === 204) {
      return undefined;
    }
    const text = await res.text();
    return text ? JSON.parse(text) : undefined;
  }

  async requestBuffer(method, path, body, query) {
    const url = new URL(`${this.baseUrl}${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const headers = { Authorization: `Bearer ${this.apiKey}` };
    const init = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    const res = await this.fetchImpl(url, init);
    if (!res.ok) {
      let msg = `DynamicQR API error (${res.status})`;
      let errors;
      try {
        const data = await res.json();
        if (data?.message) msg = data.message;
        if (data?.errors) errors = data.errors;
      } catch {
        // Non-JSON error body
      }
      throw new DynamicQRError(res.status, msg, errors);
    }

    return Buffer.from(await res.arrayBuffer());
  }

  encodeID(id) {
    return encodeURIComponent(String(id));
  }

  getUsage() {
    return this.request('GET', '/usage');
  }

  listQRCodes(query) {
    return this.request('GET', '/qr-codes', undefined, query);
  }

  createQRCode(input) {
    return this.request('POST', '/qr-codes', input);
  }

  getQRCode(id) {
    return this.request('GET', `/qr-codes/${this.encodeID(id)}`);
  }

  updateQRCode(id, input) {
    return this.request('PATCH', `/qr-codes/${this.encodeID(id)}`, input);
  }

  updateQRCodeTags(id, tags) {
    return this.request('PUT', `/qr-codes/${this.encodeID(id)}/tags`, { tags });
  }

  deleteQRCode(id) {
    return this.request('DELETE', `/qr-codes/${this.encodeID(id)}`);
  }

  async downloadSVG(id) {
    const buf = await this.requestBuffer('GET', `/qr-codes/${this.encodeID(id)}/download/svg`);
    return buf.toString('utf8');
  }

  downloadPNG(id, size = 1000) {
    return this.requestBuffer('GET', `/qr-codes/${this.encodeID(id)}/download/png`, undefined, { size });
  }

  getStats(id, query) {
    const path = id ? `/qr-codes/${this.encodeID(id)}/stats` : '/qr-codes/stats';
    return this.request('GET', path, undefined, query);
  }

  async exportStatsCSV(id, query) {
    const path = id ? `/qr-codes/${this.encodeID(id)}/stats/export` : '/qr-codes/stats/export';
    const buf = await this.requestBuffer('GET', path, undefined, query);
    return buf.toString('utf8');
  }

  toggleShareLink(id, input) {
    return this.request('POST', `/qr-codes/${this.encodeID(id)}/share`, input);
  }

  bulkImportCSV(csv) {
    return this.request('POST', '/qr-codes/import', { csv });
  }

  bulkExportZIP(input) {
    return this.requestBuffer('POST', '/qr-codes/export', input);
  }

  generatePrintSheetPDF(input) {
    return this.requestBuffer('POST', '/qr-codes/print-sheet', input);
  }

  listWebhooks() {
    return this.request('GET', '/webhooks');
  }

  createWebhook(input) {
    return this.request('POST', '/webhooks', input);
  }

  testWebhook(id) {
    return this.request('POST', `/webhooks/${this.encodeID(id)}/test`);
  }

  deleteWebhook(id) {
    return this.request('DELETE', `/webhooks/${this.encodeID(id)}`);
  }

  listCustomDomains() {
    return this.request('GET', '/domains');
  }

  createCustomDomain(host) {
    return this.request('POST', '/domains', { host });
  }

  verifyCustomDomain(id) {
    return this.request('POST', `/domains/${this.encodeID(id)}/verify`);
  }

  refreshCustomDomainSSL(id) {
    return this.request('POST', `/domains/${this.encodeID(id)}/ssl`);
  }

  deleteCustomDomain(id) {
    return this.request('DELETE', `/domains/${this.encodeID(id)}`);
  }
}

/**
 * Verify the X-DynamicQR-Signature header (t=<unix>,v1=<hex>) on incoming
 * qr.scanned webhooks using constant-time HMAC-SHA256 comparison.
 *
 * @param {string | Buffer} rawBody
 * @param {string} signatureHeader
 * @param {string} secret
 * @param {number} [toleranceSeconds=300]
 * @returns {boolean}
 */
export function verifyWebhookSignature(rawBody, signatureHeader, secret, toleranceSeconds = 300) {
  if (!signatureHeader || !secret) return false;
  const parts = {};
  for (const segment of signatureHeader.split(',')) {
    const idx = segment.indexOf('=');
    if (idx > 0) {
      parts[segment.slice(0, idx).trim()] = segment.slice(idx + 1).trim();
    }
  }
  if (!parts.t || !parts.v1) return false;

  const ts = Number(parts.t);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) return false;

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${bodyStr}`).digest('hex');

  const actualBuf = Buffer.from(parts.v1, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
