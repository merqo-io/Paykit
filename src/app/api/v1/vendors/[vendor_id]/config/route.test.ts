import { describe, it, expect, vi, beforeEach } from "vitest";
import * as route from "./route";

const { GET } = route;

const { verifyKitAuthMock, maybeSingleMock, createServiceClientMock } =
  vi.hoisted(() => ({
    verifyKitAuthMock: vi.fn(),
    maybeSingleMock: vi.fn(),
    createServiceClientMock: vi.fn(),
  }));

vi.mock("@/lib/kit-auth", () => ({ verifyKitAuth: verifyKitAuthMock }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: createServiceClientMock,
}));

beforeEach(() => {
  verifyKitAuthMock.mockReset().mockResolvedValue({ kitSlug: "qkit" });
  createServiceClientMock.mockReset().mockResolvedValue({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: maybeSingleMock }) }),
    }),
  });
  maybeSingleMock.mockReset().mockResolvedValue({ data: null, error: null });
});

const VENDOR_ID = "11111111-1111-1111-8111-111111111111";

function getReq() {
  return new Request(`http://localhost/api/v1/vendors/${VENDOR_ID}/config`, {
    headers: { authorization: "Bearer qkit:secret" },
  });
}
function ctx(vendor_id: string = VENDOR_ID) {
  return { params: Promise.resolve({ vendor_id }) };
}

describe("vendor config route methods", () => {
  it("exports no write handler, so POST is 405", () => {
    expect("POST" in route).toBe(false);
    expect("PUT" in route).toBe(false);
    expect("PATCH" in route).toBe(false);
    expect("DELETE" in route).toBe(false);
  });
});

describe("GET /api/v1/vendors/[vendor_id]/config", () => {
  it("returns the full editable config for a paynow config", async () => {
    maybeSingleMock.mockResolvedValue({
      data: {
        kind: "paynow",
        payee_name: "Kopitiam Cart",
        uen: "53312345A",
        mobile: null,
        label: null,
        url: null,
        qr_image_url: null,
      },
      error: null,
    });
    const res = await GET(getReq(), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      has_config: true,
      display_name: "Kopitiam Cart",
      kind: "paynow",
      payee_name: "Kopitiam Cart",
      uen: "53312345A",
      mobile: null,
      label: null,
      url: null,
      qr_image_url: null,
    });
  });
  it("returns the full editable config for a pointer config", async () => {
    maybeSingleMock.mockResolvedValue({
      data: {
        kind: "pointer",
        payee_name: null,
        uen: null,
        mobile: null,
        label: "Pay with PayLah",
        url: "https://pay.example/kopitiam",
        qr_image_url: null,
      },
      error: null,
    });
    const res = await GET(getReq(), ctx());
    expect(await res.json()).toEqual({
      has_config: true,
      display_name: "Pay with PayLah",
      kind: "pointer",
      payee_name: null,
      uen: null,
      mobile: null,
      label: "Pay with PayLah",
      url: "https://pay.example/kopitiam",
      qr_image_url: null,
    });
  });
  it("reports has_config false and all-null fields when unconfigured", async () => {
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    const res = await GET(getReq(), ctx());
    expect(await res.json()).toEqual({
      has_config: false,
      display_name: null,
      kind: null,
      payee_name: null,
      uen: null,
      mobile: null,
      label: null,
      url: null,
      qr_image_url: null,
    });
  });
  it("401s when unauthorized", async () => {
    verifyKitAuthMock.mockResolvedValue(null);
    expect((await GET(getReq(), ctx())).status).toBe(401);
  });
  it("403s a valid key from a non-reader kit, without querying or leaking data", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    verifyKitAuthMock.mockResolvedValue({ kitSlug: "loopkit" });
    const res = await GET(getReq(), ctx());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
    expect(maybeSingleMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("vendor config: read denied", {
      kit_slug: "loopkit",
      vendor_id: VENDOR_ID,
    });
    warn.mockRestore();
  });
  it("400s for a malformed (non-uuid) vendor_id, without querying the DB", async () => {
    const res = await GET(getReq(), ctx("not-a-uuid"));
    expect(res.status).toBe(400);
    expect(maybeSingleMock).not.toHaveBeenCalled();
  });
  it("400s a non-reader kit with a malformed id and never logs the raw id", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    verifyKitAuthMock.mockResolvedValue({ kitSlug: "loopkit" });
    const res = await GET(getReq(), ctx("bad%0Aid"));
    expect(res.status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
    expect(maybeSingleMock).not.toHaveBeenCalled();
    warn.mockRestore();
  });
  it("503s when the DB read fails", async () => {
    maybeSingleMock.mockResolvedValue({
      data: null,
      error: { message: "connection reset" },
    });
    const res = await GET(getReq(), ctx());
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).not.toMatch(/connection reset/);
  });
});
