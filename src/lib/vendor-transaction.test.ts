import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { requireOwnTransaction } from "./vendor-transaction";

const TX_ID = "11111111-1111-4111-8111-111111111111";

function client(data: unknown) {
  const eqs: [string, unknown][] = [];
  const chain = {
    select: () => chain,
    eq: (c: string, v: unknown) => {
      eqs.push([c, v]);
      return chain;
    },
    maybeSingle: async () => ({ data, error: null }),
  };
  return { client: { from: () => chain } as never, eqs };
}

describe("requireOwnTransaction", () => {
  it("returns the row, scoped to the vendor", async () => {
    const { client: c, eqs } = client({ id: TX_ID });
    await expect(requireOwnTransaction(c, "v1", TX_ID)).resolves.toEqual({
      id: TX_ID,
    });
    expect(eqs).toContainEqual(["vendor_id", "v1"]);
  });

  it("404s for another vendor's transaction", async () => {
    await expect(
      requireOwnTransaction(client(null).client, "v2", TX_ID),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s for a malformed id", async () => {
    await expect(
      requireOwnTransaction(client({}).client, "v1", "x"),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
