import { describe, it, expect, vi, beforeEach } from "vitest";

const { loadCheckoutEvidenceMock } = vi.hoisted(() => ({
  loadCheckoutEvidenceMock: vi.fn(),
}));
vi.mock("@/lib/payment-evidence", () => ({
  loadCheckoutEvidence: loadCheckoutEvidenceMock,
}));

import { loadVendorProof, transactionIdsWithProof } from "./ledger-proof";

const EVIDENCE = {
  proof_url: "https://signed.example/p",
  signals: { duplicate_of: null, amount_match: true },
};

// Mimics the vendor filter: only vendor "v1" owns "tx1".
function vendorClient(owner: string | null, error: unknown = null) {
  return {
    from: () => {
      const filters: Record<string, string> = {};
      const q = {
        select: () => q,
        eq: (k: string, v: string) => {
          filters[k] = v;
          return q;
        },
        maybeSingle: async () => ({
          data:
            owner && filters.vendor_id === owner
              ? { id: filters.id, vendor_id: owner }
              : null,
          error,
        }),
      };
      return q;
    },
  } as never;
}

const service = {} as never;

beforeEach(() => {
  loadCheckoutEvidenceMock.mockReset().mockResolvedValue(EVIDENCE);
});

describe("loadVendorProof", () => {
  it("returns evidence for the vendor's own transaction", async () => {
    const result = await loadVendorProof(
      vendorClient("v1"),
      service,
      "v1",
      "tx1",
    );
    expect(result).toEqual({ status: "ok", evidence: EVIDENCE });
  });

  it("never signs a URL for another vendor's transaction", async () => {
    const result = await loadVendorProof(
      vendorClient("v1"),
      service,
      "v2",
      "tx1",
    );
    expect(result).toEqual({ status: "not_found" });
    expect(loadCheckoutEvidenceMock).not.toHaveBeenCalled();
  });

  it("reports not_found when the transaction has no screenshot", async () => {
    loadCheckoutEvidenceMock.mockResolvedValue({
      proof_url: null,
      signals: { duplicate_of: null, amount_match: null },
    });
    const result = await loadVendorProof(
      vendorClient("v1"),
      service,
      "v1",
      "tx1",
    );
    expect(result).toEqual({ status: "not_found" });
  });

  it("reports unavailable when the lookup fails", async () => {
    loadCheckoutEvidenceMock.mockResolvedValue(null);
    const result = await loadVendorProof(
      vendorClient("v1"),
      service,
      "v1",
      "tx1",
    );
    expect(result).toEqual({ status: "unavailable" });
  });

  it("reports unavailable when the transaction read errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadVendorProof(
      vendorClient("v1", { message: "boom" }),
      service,
      "v1",
      "tx1",
    );
    expect(result).toEqual({ status: "unavailable" });
  });
});

describe("transactionIdsWithProof", () => {
  it("skips the query for an empty page", async () => {
    const from = vi.fn();
    expect(await transactionIdsWithProof({ from } as never, [])).toEqual(
      new Set(),
    );
    expect(from).not.toHaveBeenCalled();
  });

  it("returns the ids that have a screenshot", async () => {
    const q = {
      select: () => q,
      eq: () => q,
      in: async () => ({ data: [{ transaction_id: "a" }], error: null }),
    };
    const ids = await transactionIdsWithProof({ from: () => q } as never, [
      "a",
      "b",
    ]);
    expect([...ids]).toEqual(["a"]);
  });

  it("returns an empty set when the read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const q = {
      select: () => q,
      eq: () => q,
      in: async () => ({ data: null, error: { message: "x" } }),
    };
    expect(
      await transactionIdsWithProof({ from: () => q } as never, ["a"]),
    ).toEqual(new Set());
  });
});
