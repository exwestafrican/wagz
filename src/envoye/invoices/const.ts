export const INVOICES_FEATURE_KEY = 'can-use-invoices';

export const INVOICE_CURRENCY = 'NGN';
export const MAX_ATTACHMENTS_PER_INVOICE = 10;
// A teammate can hold this many uploaded-but-not-yet-submitted files at a time.
export const MAX_DRAFT_ATTACHMENTS_PER_TEAMMATE = 20;
export const DRAFT_ATTACHMENT_LIFETIME_HOURS = 24;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const InvoicesEndpoints = {
  INVOICES: '/invoices',
  MINE: '/invoices/mine',
  PENDING: '/invoices/pending',
  SUMMARY: '/invoices/summary',
  ATTACHMENTS: '/invoices/attachments',
  attachment: (attachmentId: string) => `/invoices/attachments/${attachmentId}`,
  attachmentContent: (attachmentId: string) =>
    `/invoices/attachments/${attachmentId}/content`,
  invoice: (invoiceId: number) => `/invoices/${invoiceId}`,
  approve: (invoiceId: number) => `/invoices/${invoiceId}/approve`,
  reject: (invoiceId: number) => `/invoices/${invoiceId}/reject`,
  markPaid: (invoiceId: number) => `/invoices/${invoiceId}/mark-paid`,
};
