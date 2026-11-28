export interface RoutingRule {
  type: 'os' | 'device' | 'country';
  match: string;
  url: string;
}

export interface CreateQRCodeInput {
  type: 'link' | 'vcard' | 'email' | 'phone' | 'sms' | 'bitcoin' | 'geo' | 'wifi';
  name: string;
  link?: string;
  slug?: string;
  fg_color?: string;
  bg_color?: string;
  dot_style?: 'square' | 'rounded' | 'dots';
  logo_data?: string;
  frame_style?: 'none' | 'bottom' | 'top' | 'badge';
  frame_label?: string;
  expires_at?: string;
  fallback_url?: string;
  max_scans?: number;
  access_password?: string;
  tags?: string[];
  custom_domain_id?: number;
  routing_rules?: RoutingRule[];
  [key: string]: unknown;
}

export interface UpdateQRCodeInput {
  name: string;
  link: string;
  slug?: string;
  fg_color?: string;
  bg_color?: string;
  dot_style?: 'square' | 'rounded' | 'dots';
  logo_data?: string;
  frame_style?: 'none' | 'bottom' | 'top' | 'badge';
  frame_label?: string;
  expires_at?: string;
  fallback_url?: string;
  max_scans?: number;
  access_password?: string;
  clear_password?: boolean;
  tags?: string[];
  custom_domain_id?: number;
  routing_rules?: RoutingRule[];
}

export interface DynamicQRClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

export class DynamicQRError extends Error {
  status: number;
  errors?: Record<string, string[]>;
  constructor(status: number, message: string, errors?: Record<string, string[]>);
}

export class DynamicQRClient {
  constructor(options: DynamicQRClientOptions);
  getUsage(): Promise<Record<string, unknown>>;
  listQRCodes(query?: {
    search?: string;
    type?: string;
    tag?: string;
    sort?: string;
    direction?: 'asc' | 'desc';
    page?: number;
  }): Promise<Record<string, unknown>>;
  createQRCode(input: CreateQRCodeInput): Promise<Record<string, unknown>>;
  getQRCode(id: number): Promise<Record<string, unknown>>;
  updateQRCode(id: number, input: UpdateQRCodeInput): Promise<Record<string, unknown>>;
  updateQRCodeTags(id: number, tags: string[]): Promise<Record<string, unknown>>;
  deleteQRCode(id: number): Promise<Record<string, unknown>>;
  downloadSVG(id: number): Promise<string>;
  downloadPNG(id: number, size?: number): Promise<Buffer>;
  getStats(
    id?: number,
    query?: { range?: string; start?: string; end?: string },
  ): Promise<Record<string, unknown>>;
  exportStatsCSV(
    id?: number,
    query?: { range?: string; start?: string; end?: string },
  ): Promise<string>;
  toggleShareLink(
    id: number,
    input: { enabled: boolean; regenerate?: boolean },
  ): Promise<{ share_url: string }>;
  bulkImportCSV(csv: string): Promise<Record<string, unknown>>;
  bulkExportZIP(input: {
    ids: number[];
    format?: 'svg' | 'png';
    size?: number;
  }): Promise<Buffer>;
  generatePrintSheetPDF(input: {
    ids: number[];
    paper?: 'a4' | 'letter';
    columns?: 2 | 3 | 4;
    show_labels?: boolean;
    show_cut_guides?: boolean;
  }): Promise<Buffer>;
  listWebhooks(): Promise<Record<string, unknown>>;
  createWebhook(input: { name: string; url: string }): Promise<Record<string, unknown>>;
  testWebhook(id: number): Promise<Record<string, unknown>>;
  deleteWebhook(id: number): Promise<Record<string, unknown>>;
  listCustomDomains(): Promise<Record<string, unknown>>;
  createCustomDomain(host: string): Promise<Record<string, unknown>>;
  verifyCustomDomain(id: number): Promise<Record<string, unknown>>;
  refreshCustomDomainSSL(id: number): Promise<Record<string, unknown>>;
  deleteCustomDomain(id: number): Promise<Record<string, unknown>>;
}

export function verifyWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string,
  secret: string,
  toleranceSeconds?: number,
): boolean;
