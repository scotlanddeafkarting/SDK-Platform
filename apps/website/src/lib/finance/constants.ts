/** Finance vocabularies — shared by the website, the Google Sheet and CSV exports. */
export const TX_TYPES = ['income', 'expense'] as const;
export type TxType = (typeof TX_TYPES)[number];

export const TX_CATEGORIES = [
  { key: 'membership_new', label: 'Membership (new)', type: 'income' },
  { key: 'membership_renewal', label: 'Membership renewal', type: 'income' },
  { key: 'event_fee', label: 'Event fee', type: 'income' },
  { key: 'merchandise', label: 'Merchandise', type: 'income' },
  { key: 'donation', label: 'Donation', type: 'income' },
  { key: 'fundraising', label: 'Fundraising', type: 'income' },
  { key: 'grant', label: 'Grant / funding', type: 'income' },
  { key: 'sponsorship', label: 'Sponsorship', type: 'income' },
  { key: 'other_income', label: 'Other income', type: 'income' },
  { key: 'venue_booking', label: 'Venue / circuit booking', type: 'expense' },
  { key: 'equipment', label: 'Equipment', type: 'expense' },
  { key: 'stationery', label: 'Stationery & postage', type: 'expense' },
  { key: 'merchandise_stock', label: 'Merchandise costs', type: 'expense' },
  { key: 'insurance', label: 'Insurance', type: 'expense' },
  { key: 'trophies_awards', label: 'Trophies & awards', type: 'expense' },
  { key: 'interpreting', label: 'BSL interpreting & access', type: 'expense' },
  { key: 'software_web', label: 'Software & website', type: 'expense' },
  { key: 'refund', label: 'Refund to member', type: 'expense' },
  { key: 'other_expense', label: 'Other expense', type: 'expense' },
] as const;
export type TxCategory = (typeof TX_CATEGORIES)[number]['key'];
export const CATEGORY_KEYS = TX_CATEGORIES.map((c) => c.key) as [TxCategory, ...TxCategory[]];
export const CATEGORY_LABEL_MAP = Object.fromEntries(TX_CATEGORIES.map((c) => [c.key, c.label])) as Record<TxCategory, string>;
export const categoryLabel = (k: string) => TX_CATEGORIES.find((c) => c.key === k)?.label ?? k;
export const categoryType = (k: string): TxType | null => TX_CATEGORIES.find((c) => c.key === k)?.type ?? null;

export const TX_STATUSES = ['paid', 'outstanding', 'refunded', 'void'] as const;
export type TxStatus = (typeof TX_STATUSES)[number];
export const STATUS_LABEL: Record<TxStatus, string> = { paid: 'Paid', outstanding: 'Outstanding', refunded: 'Refunded', void: 'Void' };

export const TX_METHODS = ['bank_transfer', 'cash', 'card_via_provider', 'cheque', 'other'] as const;
export type TxMethod = (typeof TX_METHODS)[number];
export const METHOD_LABEL: Record<TxMethod, string> = {
  bank_transfer: 'Bank transfer', cash: 'Cash', card_via_provider: 'Card (via payment provider)', cheque: 'Cheque', other: 'Other',
};

export const INVOICE_STATUSES = ['draft', 'issued', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
