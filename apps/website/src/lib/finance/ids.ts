/**
 * Finance record and receipt numbers (pure — safe for tests and the Sheet mapping).
 * Current: SDK-FIN-2026-00012 (record), SDK-R-2026-00001 (receipt), SDK-INV-2026-0001 (invoice).
 * Old FIN- / R- / INV- numbers (before 13 Dec 2026) are renamed by migrate-ids.ts and still accepted in links and the Sheet.
 */
export const TX_ID_RE = /^SDK-FIN-\d{4}-\d{5}$/;
export const RECEIPT_RE = /^SDK-R-\d{4}-\d{5}$/;
export const normaliseTxId = (v: string) => (/^FIN-\d{4}-\d{5}$/.test(v) ? `SDK-${v}` : v);
export const INVOICE_RE = /^SDK-INV-\d{4}-\d{4}$/;
export const normaliseInvoiceNo = (v: string) => (/^INV-\d{4}-\d{4}$/.test(v) ? `SDK-${v}` : v);
/** Proof of payment (photo or PDF of a till receipt, postage receipt, etc.). */
export const PROOF_RE = /^SDK-P-\d{4}-\d{5}$/;
export const normaliseReceiptNo = (v: string) => (/^R-\d{4}-\d{5}$/.test(v) ? `SDK-${v}` : v);
