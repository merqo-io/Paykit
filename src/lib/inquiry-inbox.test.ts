import { describe, it, expect, vi, beforeEach } from "vitest";

const { createServerClientMock } = vi.hoisted(() => ({
  createServerClientMock: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerClient: createServerClientMock,
}));

import {
  getInquiry,
  getInquiryForBooking,
  getInquiryForm,
  listOpenInquiries,
} from "./inquiry-inbox";

type Result = { data: unknown; error: { message: string } | null };

function client(result: Result) {
  const calls: unknown[][] = [];
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "order", "limit"]) {
    q[m] = (...args: unknown[]) => {
      calls.push([m, ...args]);
      return q;
    };
  }
  q.maybeSingle = () => Promise.resolve(result);
  q.then = (resolve: (r: Result) => unknown) => resolve(result);
  const from = vi.fn(() => q);
  createServerClientMock.mockResolvedValue({ from });
  return { calls, from };
}

const OK = { data: { id: "x" }, error: null };
const FAIL = { data: null, error: { message: "boom" } };

/** Answers each of the two list reads by the statuses it asks for. */
function inquiryRows({
  open,
  declined,
  failing,
}: {
  open: { id: string; created_at: string }[];
  declined: { id: string; created_at: string }[];
  failing?: "open" | "declined";
}) {
  const calls: unknown[][] = [];
  const from = () => {
    let wanted: "open" | "declined" = "open";
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order", "limit"]) {
      q[m] = (...args: unknown[]) => {
        calls.push([m, ...args]);
        if (m === "in" && (args[1] as string[]).includes("declined")) {
          wanted = "declined";
        }
        return q;
      };
    }
    q.then = (resolve: (r: Result) => unknown) =>
      resolve(
        wanted === failing
          ? FAIL
          : { data: wanted === "open" ? open : declined, error: null },
      );
    return q;
  };
  createServerClientMock.mockResolvedValue({ from });
  return { calls };
}

beforeEach(() => createServerClientMock.mockReset());

describe("inquiry inbox reads", () => {
  it("reads the vendor's form", async () => {
    const { calls, from } = client(OK);
    expect(await getInquiryForm("v1")).toEqual({ id: "x" });
    expect(from).toHaveBeenCalledWith("inquiry_forms");
    expect(calls).toContainEqual(["eq", "vendor_id", "v1"]);
  });

  it("lists open and declined inquiries together, newest first", async () => {
    const { calls } = inquiryRows({
      open: [{ id: "i2", created_at: "2026-08-02T00:00:00Z" }],
      declined: [
        { id: "i3", created_at: "2026-08-03T00:00:00Z" },
        { id: "i1", created_at: "2026-08-01T00:00:00Z" },
      ],
    });
    const rows = await listOpenInquiries("v1");
    expect(rows?.map((row) => row.id)).toEqual(["i3", "i2", "i1"]);
    expect(calls).toContainEqual(["eq", "vendor_id", "v1"]);
    expect(calls).toContainEqual(["order", "created_at", { ascending: false }]);
  });

  it("caps open and declined apart, so declined rows cannot crowd open ones out", async () => {
    const { calls } = inquiryRows({ open: [], declined: [] });
    await listOpenInquiries("v1");
    expect(calls.filter(([method]) => method === "in")).toEqual([
      ["in", "status", ["new", "contacted"]],
      ["in", "status", ["declined"]],
    ]);
    expect(calls.filter(([method]) => method === "limit")).toEqual([
      ["limit", 200],
      ["limit", 200],
    ]);
  });

  it.each(["open", "declined"] as const)(
    "returns null when the %s read fails",
    async (failing) => {
      inquiryRows({ open: [], declined: [], failing });
      expect(await listOpenInquiries("v1")).toBeNull();
    },
  );

  it("reads one inquiry, and the one behind a booking, by vendor", async () => {
    let { calls } = client(OK);
    await getInquiry("v1", "i1");
    expect(calls).toEqual(
      expect.arrayContaining([
        ["eq", "vendor_id", "v1"],
        ["eq", "id", "i1"],
      ]),
    );
    ({ calls } = client(OK));
    await getInquiryForBooking("v1", "b1");
    expect(calls).toContainEqual(["eq", "booking_id", "b1"]);
  });

  it("falls back to empty on a read error", async () => {
    client(FAIL);
    expect(await getInquiryForm("v1")).toBeNull();
    expect(await listOpenInquiries("v1")).toBeNull();
    expect(await getInquiry("v1", "i1")).toBeNull();
    expect(await getInquiryForBooking("v1", "b1")).toBeNull();
  });
});
