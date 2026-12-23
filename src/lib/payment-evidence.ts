import { createHash, randomUUID } from "node:crypto";
import type { createServiceClient } from "@/lib/supabase/server";
import type { CheckoutEvidenceResponse } from "@/lib/api-schemas";
import { PROOF_BUCKET, type ProofFile } from "@/lib/proof-file";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

type EvidenceTransaction = { id: string; vendor_id: string };

const SIGNED_URL_SECONDS = 300;

// How many other rows with the same hash are checked for the same vendor.
// One vendor reusing a photo yields a handful; the cap only bounds the query.
const DUPLICATE_SCAN_LIMIT = 100;

const NO_EVIDENCE: CheckoutEvidenceResponse = {
  proof_url: null,
  signals: { duplicate_of: null, amount_match: null },
};

/** Hex digest (sha256) of the file's bytes. */
export function hashProof(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Where a transaction's screenshot lives in the proof bucket. The first
 * folder is the vendor, which the bucket's read policy keys on. Every upload
 * attempt gets its own object so a failed attempt can remove its own upload
 * without touching another attempt's live screenshot. Rows written before this
 * layout keep the older `vendor/transaction` path, so readers must use the
 * row's storage_path and never recompute it.
 */
export function proofPath(tx: EvidenceTransaction): string {
  return `${tx.vendor_id}/${tx.id}/${randomUUID()}`;
}

/**
 * Stores a payment screenshot for a transaction: the file, then its row.
 * A second screenshot for the same transaction replaces the first row; the
 * database trigger queues the superseded object for deletion. Returns
 * false on any failure and never throws; the caller must not claim the
 * transaction when this returns false.
 */
export async function storeScreenshotEvidence(
  supabase: ServiceClient,
  tx: EvidenceTransaction,
  proof: ProofFile,
): Promise<boolean> {
  const path = proofPath(tx);
  try {
    const { error: uploadError } = await supabase.storage
      .from(PROOF_BUCKET)
      .upload(path, proof.bytes, {
        upsert: false,
        contentType: proof.contentType,
      });
    if (uploadError) {
      console.error("payment_evidence: upload failed", uploadError.message);
      return false;
    }

    const { error } = await supabase.from("payment_evidence").upsert(
      {
        transaction_id: tx.id,
        kind: "screenshot",
        storage_path: path,
        content_hash: hashProof(proof.bytes),
        detail: {},
        created_at: new Date().toISOString(),
      },
      { onConflict: "transaction_id,kind" },
    );
    if (error) {
      console.error("payment_evidence: row write failed", error.message);
      await removeOrphanedUpload(supabase, path);
      return false;
    }
    return true;
  } catch {
    console.error("payment_evidence: storage unavailable");
    return false;
  }
}

// Best effort: a failed removal leaves one orphaned object, which is not worth
// failing the caller's request over.
async function removeOrphanedUpload(
  supabase: ServiceClient,
  path: string,
): Promise<void> {
  const { error } = await supabase.storage.from(PROOF_BUCKET).remove([path]);
  if (error) {
    console.error("payment_evidence: orphan cleanup failed", error.message);
  }
}

async function signedProofUrl(
  supabase: ServiceClient,
  path: string | null,
): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(PROOF_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !data) {
    console.error("payment_evidence: signing failed", error?.message);
    return null;
  }
  return data.signedUrl;
}

type DuplicateScan = {
  match: { order_ref: string; kit_slug: string } | null;
  failed: boolean;
};

const NO_DUPLICATE: DuplicateScan = { match: null, failed: false };
const SCAN_FAILED: DuplicateScan = { match: null, failed: true };

/**
 * The oldest other transaction of the same vendor, in any kit, whose
 * screenshot has the same hash. A failed lookup is logged and flagged rather
 * than thrown, so the vendor still gets the photo to judge by eye.
 */
async function findDuplicate(
  supabase: ServiceClient,
  tx: EvidenceTransaction,
  hash: string | null,
): Promise<DuplicateScan> {
  if (!hash) return NO_DUPLICATE;
  const { data: matches, error: matchError } = await supabase
    .from("payment_evidence")
    .select("transaction_id")
    .eq("kind", "screenshot")
    .eq("content_hash", hash)
    .neq("transaction_id", tx.id)
    .limit(DUPLICATE_SCAN_LIMIT);
  if (matchError) {
    console.error(
      "payment_evidence: duplicate scan failed",
      matchError.message,
    );
    return SCAN_FAILED;
  }
  const ids = (matches ?? []).map((row) => row.transaction_id);
  if (ids.length === 0) return NO_DUPLICATE;

  const { data: other, error } = await supabase
    .from("transactions")
    .select("order_ref, kit_slug")
    .in("id", ids)
    .eq("vendor_id", tx.vendor_id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("payment_evidence: duplicate lookup failed", error.message);
    return SCAN_FAILED;
  }
  return other
    ? {
        match: { order_ref: other.order_ref, kit_slug: other.kit_slug },
        failed: false,
      }
    : NO_DUPLICATE;
}

function amountMatch(detail: unknown): boolean | null {
  if (typeof detail !== "object" || detail === null) return null;
  const value = (detail as Record<string, unknown>).amount_match;
  return typeof value === "boolean" ? value : null;
}

export type CheckedEvidence = {
  evidence: CheckoutEvidenceResponse;
  /** True when "no duplicate" only means the check could not run. */
  duplicateUnchecked: boolean;
  /** True when a screenshot is stored but no link to it could be made. */
  proofUnsigned: boolean;
};

/**
 * What paykit holds as evidence for one transaction, in the wire shape of
 * `GET /api/v1/checkout/{id}/evidence`. Returns null only when the evidence
 * row itself could not be read. Never throws.
 */
export async function loadCheckoutEvidence(
  supabase: ServiceClient,
  tx: EvidenceTransaction,
): Promise<CheckoutEvidenceResponse | null> {
  return (await loadCheckedEvidence(supabase, tx))?.evidence ?? null;
}

/** `loadCheckoutEvidence` plus which of its empty answers are really failures. */
export async function loadCheckedEvidence(
  supabase: ServiceClient,
  tx: EvidenceTransaction,
): Promise<CheckedEvidence | null> {
  try {
    const { data: row, error } = await supabase
      .from("payment_evidence")
      .select("storage_path, content_hash, detail")
      .eq("transaction_id", tx.id)
      .eq("kind", "screenshot")
      .maybeSingle();
    if (error) {
      console.error("payment_evidence: read failed", error.message);
      return null;
    }
    if (!row) {
      return {
        evidence: NO_EVIDENCE,
        duplicateUnchecked: false,
        proofUnsigned: false,
      };
    }

    const [proofUrl, duplicate] = await Promise.all([
      signedProofUrl(supabase, row.storage_path),
      findDuplicate(supabase, tx, row.content_hash),
    ]);
    return {
      evidence: {
        proof_url: proofUrl,
        signals: {
          duplicate_of: duplicate.match,
          amount_match: amountMatch(row.detail),
        },
      },
      duplicateUnchecked: duplicate.failed,
      proofUnsigned: Boolean(row.storage_path) && !proofUrl,
    };
  } catch {
    console.error("payment_evidence: unavailable");
    return null;
  }
}
