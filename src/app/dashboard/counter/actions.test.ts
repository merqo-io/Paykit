import { beforeEach, describe, expect, it, vi } from "vitest";

const { sessionMock } = vi.hoisted(() => ({ sessionMock: vi.fn() }));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession: sessionMock }));

import { counterStatusAction } from "./actions";

const TX_ID = "11111111-1111-4111-8111-111111111111";

function supabase(data: unknown) {
  const eqs: [string, unknown][] = [];
  const chain = {
    select: () => chain,
    eq: (c: string, v: unknown) => {
      eqs.push([c, v]);
      return chain;
    },
    maybeSingle: async () => ({ data }),
  };
  return { client: { from: () => chain }, eqs };
}

beforeEach(() => sessionMock.mockReset());

describe("counterStatusAction", () => {
  it("returns the status of the vendor's own transaction", async () => {
    const { client, eqs } = supabase({ status: "claimed" });
    sessionMock.mockResolvedValue({ supabase: client, user: { id: "v1" } });
    expect(await counterStatusAction(TX_ID)).toBe("claimed");
    expect(eqs).toContainEqual(["vendor_id", "v1"]);
  });

  it("returns null for another vendor's transaction", async () => {
    sessionMock.mockResolvedValue({
      supabase: supabase(null).client,
      user: { id: "v2" },
    });
    expect(await counterStatusAction(TX_ID)).toBeNull();
  });

  it("returns null for a malformed id without querying", async () => {
    sessionMock.mockResolvedValue({ supabase: {}, user: { id: "v1" } });
    expect(await counterStatusAction("nope")).toBeNull();
  });
});
