import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db";
import { financeAccess } from "@/lib/finance/access";
import { FinanceProof, PROOF_RE } from "@/lib/finance/models";

export const dynamic = "force-dynamic";

/** Serve a proof file to finance staff only. Opened from the website or from the link in the Treasurer's Sheet. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ proofNo: string }> },
) {
  const { proofNo } = await params;
  if (!PROOF_RE.test(proofNo))
    return new NextResponse("Not found", { status: 404 });
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.redirect(
      new URL(
        `/signin?next=${encodeURIComponent(req.nextUrl.pathname)}`,
        req.url,
      ),
    );
  if (!financeAccess(user).read)
    return new NextResponse("You need finance access to open this.", {
      status: 403,
    });
  await connectDb();
  const p = await FinanceProof.findOne({ proofNo }).select("+data");
  if (!p) return new NextResponse("Not found", { status: 404 });
  const ext = p.contentType === "application/pdf" ? "pdf" : "webp";
  const download = req.nextUrl.searchParams.get("download") === "1";
  const body = new Uint8Array(p.data.length);
  body.set(p.data);
  return new NextResponse(body.buffer, {
    headers: {
      "Content-Type": p.contentType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${proofNo}.${ext}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
