import "server-only";
import sharp from "sharp";
import { audit } from "../audit";
import { connectDb } from "../db";
import { FinanceProof, FinanceTransaction, nextNumber } from "./models";
import type { Actor } from "./service";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 2 * 1024 * 1024;
const isPdf = (b: Buffer) =>
  b.length > 5 && b.subarray(0, 5).toString("latin1") === "%PDF-";

/**
 * Attach a proof (photo or PDF) to a record. Photos are checked by their real content, turned the right way up,
 * shrunk to max 1600px and saved as WebP (~150 KB). PDFs are kept as they are (max 2 MB).
 * The record is marked "changed" so the next sync puts the proof link in the Sheet's Receipt / Ref column.
 */
export async function addProof(
  txId: string,
  file: File,
  actor: Actor,
): Promise<string> {
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES)
    throw new Error("Choose a photo or PDF under 5 MB.");
  const input = Buffer.from(await file.arrayBuffer());
  let data: Buffer;
  let contentType: "image/webp" | "application/pdf";
  if (isPdf(input)) {
    if (input.length > MAX_PDF_BYTES)
      throw new Error("PDFs must be under 2 MB.");
    data = input;
    contentType = "application/pdf";
  } else {
    try {
      const img = sharp(input, { limitInputPixels: 40_000_000 });
      const meta = await img.metadata();
      if (
        !["jpeg", "png", "webp", "heif", "gif", "tiff"].includes(
          meta.format ?? "",
        )
      )
        throw new Error("format");
      data = await img
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 70 })
        .toBuffer();
      contentType = "image/webp";
    } catch {
      throw new Error(
        "That file could not be read as a photo. Use JPG, PNG or PDF (on iPhone: Settings → Camera → Formats → Most Compatible).",
      );
    }
  }
  await connectDb();
  const tx = await FinanceTransaction.findOne(
    { txId },
    { txId: 1, date: 1 },
  ).lean();
  if (!tx) throw new Error("Record not found");
  const proofNo = await nextNumber("P", new Date(tx.date).getUTCFullYear(), 5);
  await FinanceProof.create({
    proofNo,
    txId,
    contentType,
    size: data.length,
    fileName: file.name.slice(0, 120),
    data,
    uploadedBy: actor.accountId,
    uploadedByName: actor.label,
  });
  await FinanceTransaction.updateOne(
    { txId },
    { $push: { proofNos: proofNo }, $set: { sheetSyncedAt: null } },
    { timestamps: false },
  );
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: "finance.proof_added",
    targetId: txId,
    after: { proofNo, contentType, size: data.length },
  });
  return proofNo;
}

export async function removeProof(
  proofNo: string,
  actor: Actor,
): Promise<void> {
  await connectDb();
  const p = await FinanceProof.findOneAndDelete(
    { proofNo },
    { projection: { proofNo: 1, txId: 1, contentType: 1, size: 1 } },
  ).lean();
  if (!p) return;
  await FinanceTransaction.updateOne(
    { txId: p.txId },
    { $pull: { proofNos: proofNo }, $set: { sheetSyncedAt: null } },
    { timestamps: false },
  );
  await audit({
    actorAccountId: actor.accountId,
    actorDiscordId: actor.discordId,
    action: "finance.proof_removed",
    targetId: p.txId,
    before: { proofNo, contentType: p.contentType, size: p.size },
  });
}
