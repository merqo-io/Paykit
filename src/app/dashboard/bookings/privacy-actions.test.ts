import { describe, it, expect, vi, beforeEach } from "vitest";

const { rpcMock, revalidatePathMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("@/lib/vendor-session", () => ({
  getVendorSession: async () => ({
    supabase: { rpc: rpcMock },
    user: { id: "v1" },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

import { removeCustomerDetailsAction } from "./privacy-actions";

const ID = "3f1c9a52-6c1e-4a57-9a3b-6f0f0c1d2e3a";

beforeEach(() => {
  rpcMock.mockReset().mockResolvedValue({ error: null });
  revalidatePathMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("removeCustomerDetailsAction", () => {
  it("calls the database function with the vendor's session and revalidates", async () => {
    expect(await removeCustomerDetailsAction(ID)).toEqual({ status: "ok" });
    expect(rpcMock).toHaveBeenCalledWith("remove_booking_customer_details", {
      p_booking_id: ID,
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard", "layout");
  });

  it("rejects an id that is not a uuid without calling the database", async () => {
    const result = await removeCustomerDetailsAction("nope");
    expect(result.status).toBe("error");
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it.each([
    ["booking_not_found", /could not find that booking/i],
    ["booking_not_finished", /cancelled or fully paid/i],
    ["payment_claimed", /waiting to be checked/i],
    ["connection reset", /could not remove the details/i],
  ])("maps %s to plain copy", async (message, copy) => {
    rpcMock.mockResolvedValue({ error: { message, code: "P0001" } });
    const result = await removeCustomerDetailsAction(ID);
    expect(result.status).toBe("error");
    expect(result.message).toMatch(copy);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
