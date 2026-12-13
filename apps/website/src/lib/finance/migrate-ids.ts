import 'server-only';
import mongoose from 'mongoose';
import { audit } from '../audit';
import { connectDb } from '../db';
import { FinanceConflict, FinanceInvoice, FinanceTransaction } from './models';

const MARKER = 'finance-ids-sdk-v1';
const MARKER_INV = 'finance-invoice-ids-sdk-v1';
const g = globalThis as unknown as { sdkFinIdsMigrated?: Promise<void> };
const Marker = (mongoose.models.SeedMarker as mongoose.Model<{ _id: string; at: Date }> | undefined) ?? mongoose.model<{ _id: string; at: Date }>('SeedMarker', new mongoose.Schema({ _id: String, at: Date }, { collection: 'seed_markers' }));

/**
 * One-off rename (approved 13 Dec 2026): FIN-YYYY-NNNNN → SDK-FIN-YYYY-NNNNN and R-YYYY-NNNNN → SDK-R-YYYY-NNNNN.
 * Numbers stay the same, only the prefix changes. Records are marked "not synced" so the next sync
 * rewrites the Sheet's SDK ID and Receipt columns with the new numbers. Audit log entries are not changed.
 */
export function migrateFinanceIds(): Promise<void> {
  g.sdkFinIdsMigrated ??= (async () => {
    await connectDb();
    if (await Marker.exists({ _id: MARKER })) return;
    const tx = FinanceTransaction.collection;
    const r1 = await tx.updateMany({ txId: /^FIN-/ }, [{ $set: { txId: { $concat: ['SDK-', '$txId'] }, sheetSyncedAt: null } }]);
    const r2 = await tx.updateMany({ receiptNo: /^R-/ }, [{ $set: { receiptNo: { $concat: ['SDK-', '$receiptNo'] }, sheetSyncedAt: null } }]);
    await FinanceInvoice.collection.updateMany({ paidTxId: /^FIN-/ }, [{ $set: { paidTxId: { $concat: ['SDK-', '$paidTxId'] } } }]);
    await FinanceConflict.collection.updateMany({ txId: /^FIN-/ }, [{ $set: { txId: { $concat: ['SDK-', '$txId'] } } }]);
    await Marker.create({ _id: MARKER, at: new Date() });
    await audit({ actorAccountId: 'system', action: 'finance.ids_renamed', targetId: MARKER, reason: `Renamed ${r1.modifiedCount} record numbers to SDK-FIN- and ${r2.modifiedCount} receipt numbers to SDK-R-` });
  })().then(migrateInvoiceNumbers).catch((err: unknown) => { g.sdkFinIdsMigrated = undefined; throw err; });
  return g.sdkFinIdsMigrated;
}

/** Second rename (13 Dec 2026): INV-YYYY-NNNN → SDK-INV-YYYY-NNNN on invoices and the records they created. */
async function migrateInvoiceNumbers(): Promise<void> {
  if (await Marker.exists({ _id: MARKER_INV })) return;
  const r1 = await FinanceInvoice.collection.updateMany({ invoiceNo: /^INV-/ }, [{ $set: { invoiceNo: { $concat: ['SDK-', '$invoiceNo'] } } }]);
  await FinanceTransaction.collection.updateMany({ invoiceNo: /^INV-/ }, [{ $set: { invoiceNo: { $concat: ['SDK-', '$invoiceNo'] }, sheetSyncedAt: null } }]);
  await Marker.create({ _id: MARKER_INV, at: new Date() });
  await audit({ actorAccountId: 'system', action: 'finance.ids_renamed', targetId: MARKER_INV, reason: `Renamed ${r1.modifiedCount} invoice numbers to SDK-INV-` });
}
