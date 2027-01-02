import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const VENDOR = "00000000-0000-4000-8000-00000000000a";
const TX = "22222222-2222-4222-8222-222222222222";
const m = vi.hoisted(() => ({
  kit: vi.fn(),
  audit: vi.fn(),
  callback: vi.fn(),
  row: {} as Record<string, unknown>,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/kit-auth", () => ({ verifyKitAuth: m.kit }));
vi.mock("@/lib/payment-audit", () => ({ recordPaymentAudit: m.audit }));
vi.mock("@/lib/payment-status-callback", () => ({
  schedulePaymentStatusCallback: m.callback,
}));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: async () => ({
    rpc: () => ({ data: true, error: null }),
    from: () => {
      let hit = true;
      let patch = {};
      const keep = (ok: boolean) => ((hit &&= ok), q);
      const q = {
        select: () => q,
        update: (value: object) => {
          m.row = { ...m.row, ...(m.row.race as object) };
          patch = value;
          return q;
        },
        eq: (col: string, v: unknown) => keep(m.row[col] === v),
        in: (col: string, v: unknown[]) => keep(v.includes(m.row[col])),
        maybeSingle: () => ({ data: hit ? { ...m.row } : null, error: null }),
        single: () => {
          if (!hit || m.row.stuck) return { data: null };
          m.row = { ...m.row, ...patch };
          return { data: m.row };
        },
      };
      return q;
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  m.kit.mockResolvedValue({ kitSlug: "qkit" });
  m.row = { id: TX, vendor_id: VENDOR, kit_slug: "qkit", status: "claimed" };
});

const post = async (decision: string, vendor = VENDOR) => {
  const body = JSON.stringify({ vendor_id: vendor, decision });
  const request = new Request("http://localhost", { method: "POST", body });
  return (await POST(request, { params: Promise.resolve({ id: TX }) })).status;
};

it.each([
  ["pending", "confirm", 200, "confirmed"],
  ["claimed", "confirm", 200, "confirmed"],
  ["claimed", "decline", 200, "pending"],
  ["confirmed", "confirm", 200, "confirmed"],
  ["pending", "decline", 200, "pending"],
  ["confirmed", "decline", 409, "confirmed"],
  ["expired", "confirm", 409, "expired"],
  ["claimed>confirmed", "confirm", 200, "confirmed"],
  ["claimed>confirmed", "decline", 409, "confirmed"],
])("%s + %s answers %i", async (from, decision, code, to) => {
  const [status, race] = from.split(">");
  const writes = race || status === to ? 0 : 1;
  Object.assign(m.row, { status, race: race && { status: race } });
  expect(await post(decision)).toBe(code);
  expect(m.row.status).toBe(to);
  expect(m.callback).toHaveBeenCalledTimes(writes);
  expect(m.audit.mock.calls.map(([, entry]) => entry.detail)).toEqual(
    Array(writes).fill({ by: "vendor_kit" }),
  );
});

it("404s a stranger, 400s a bad body and 503s a failed write", async () => {
  expect(await post("confirm", TX)).toBe(404);
  expect(await post("refund")).toBe(400);
  m.row.stuck = true;
  expect(await post("confirm")).toBe(503);
  m.kit.mockResolvedValue({ kitSlug: "loopkit" });
  expect(await post("confirm")).toBe(404);
});
