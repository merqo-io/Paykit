import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  getUserMock,
  maybeSingleMock,
  insertMock,
  updateMock,
  createServerClientMock,
  removeMock,
  getClaimsMock,
  alertMock,
} = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  maybeSingleMock: vi.fn(),
  insertMock: vi.fn(),
  updateMock: vi.fn(),
  createServerClientMock: vi.fn(),
  removeMock: vi.fn(),
  getClaimsMock: vi.fn(),
  alertMock: vi.fn(),
}));

vi.mock("next/server", () => ({ after: (task: () => unknown) => task() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/vendor-alert", () => ({ sendVendorAlert: alertMock }));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: createServerClientMock,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

beforeEach(() => {
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: "v1" } } });
  // No existing row by default — saveConfigAction takes the insert path. Not
  // `.upsert()`: PostgREST's ON CONFLICT DO UPDATE path needs table-level
  // UPDATE privilege regardless of column grants (see actions.ts), so this
  // mock exercises the same explicit select-then-insert-or-update shape.
  maybeSingleMock.mockReset().mockResolvedValue({ data: null });
  insertMock.mockReset().mockResolvedValue({ error: null });
  updateMock.mockReset().mockReturnValue({
    eq: vi.fn().mockResolvedValue({ error: null }),
  });
  removeMock.mockReset().mockResolvedValue({ error: null });
  alertMock.mockReset().mockResolvedValue(undefined);
  signedIn(0);
  createServerClientMock.mockReset().mockResolvedValue({
    auth: { getUser: getUserMock, getClaims: getClaimsMock },
    storage: { from: () => ({ remove: removeMock }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: maybeSingleMock }) }),
      insert: insertMock,
      update: updateMock,
    }),
  });
});

/** A sign-in `secondsAgo` old, as the verified claims report it. */
function signedIn(secondsAgo: number) {
  const timestamp = Math.floor(Date.now() / 1000) - secondsAgo;
  getClaimsMock.mockReset().mockResolvedValue({
    data: { claims: { amr: [{ method: "password", timestamp }] } },
  });
}

function formData(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("saveConfigAction", () => {
  it("saves a valid UEN paynow config, nulling pointer fields", async () => {
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "paynow",
        payee_name: "Kopitiam Cart",
        uen: "53312345A",
        mobile: "",
      }),
    );
    expect(result.status).toBe("ok");
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        vendor_id: "v1",
        kind: "paynow",
        uen: "53312345A",
        mobile: null,
        payee_name: "Kopitiam Cart",
        label: null,
        url: null,
        qr_image_url: null,
      }),
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("updates an existing config instead of inserting", async () => {
    maybeSingleMock.mockResolvedValue({ data: { vendor_id: "v1" } });
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "paynow",
        payee_name: "Kopitiam Cart",
        uen: "53312345A",
        mobile: "",
      }),
    );
    expect(result.status).toBe("ok");
    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "paynow",
        uen: "53312345A",
        mobile: null,
        payee_name: "Kopitiam Cart",
        label: null,
        url: null,
        qr_image_url: null,
      }),
    );
    expect(updateMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ vendor_id: expect.anything() }),
    );
  });

  it("returns an error for an invalid paynow config (both uen and mobile)", async () => {
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "paynow",
        payee_name: "Kopitiam Cart",
        uen: "53312345A",
        mobile: "+6591234567",
      }),
    );
    expect(result.status).toBe("error");
    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("saves a valid pointer config with a link, nulling paynow fields", async () => {
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "pointer",
        label: "Pay with PayLah",
        url: "https://pay.example/kopitiam",
        qr_image_url: "",
      }),
    );
    expect(result.status).toBe("ok");
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        vendor_id: "v1",
        kind: "pointer",
        label: "Pay with PayLah",
        url: "https://pay.example/kopitiam",
        qr_image_url: null,
        payee_name: null,
        uen: null,
        mobile: null,
      }),
    );
  });

  it("returns an error for an invalid pointer config (neither url nor qr_image_url)", async () => {
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({ kind: "pointer", label: "Pay", url: "", qr_image_url: "" }),
    );
    expect(result.status).toBe("error");
    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("deletes the QR image a save replaced, once the save succeeds", async () => {
    maybeSingleMock.mockResolvedValue({
      data: { vendor_id: "v1", qr_image_url: OLD_QR },
    });
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "pointer",
        label: "Pay",
        url: "",
        qr_image_url: NEW_QR,
      }),
    );
    expect(result.status).toBe("ok");
    expect(removeMock).toHaveBeenCalledWith(["v1/old.webp"]);
  });

  it("deletes the QR image when a switch to PayNow clears it", async () => {
    maybeSingleMock.mockResolvedValue({
      data: { vendor_id: "v1", qr_image_url: OLD_QR },
    });
    const { saveConfigAction } = await import("./actions");
    await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "paynow",
        payee_name: "Kopitiam Cart",
        uen: "53312345A",
      }),
    );
    expect(removeMock).toHaveBeenCalledWith(["v1/old.webp"]);
  });

  it("keeps the old QR image when the save fails", async () => {
    maybeSingleMock.mockResolvedValue({
      data: { vendor_id: "v1", qr_image_url: OLD_QR },
    });
    updateMock.mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: { message: "nope" } }),
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { saveConfigAction } = await import("./actions");
    const result = await saveConfigAction(
      { status: "idle" },
      formData({
        kind: "pointer",
        label: "Pay",
        url: "",
        qr_image_url: NEW_QR,
      }),
    );
    expect(result.status).toBe("error");
    expect(removeMock).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

const PUBLIC = "https://abc.supabase.co/storage/v1/object/public";
const OLD_QR = `${PUBLIC}/vendor-images/v1/old.webp`;
const NEW_QR = `${PUBLIC}/vendor-images/v1/new.webp`;

describe("saveConfigAction changing saved payment details", () => {
  const saved = {
    vendor_id: "v1",
    kind: "paynow",
    payee_name: "Kopitiam Cart",
    uen: "53312345A",
    mobile: null,
    label: null,
    url: null,
    qr_image_url: null,
  };
  const fields = {
    kind: "paynow",
    payee_name: "Kopitiam Cart",
    uen: "53312345A",
  };
  const changed = { ...fields, uen: "99999999Z" };

  async function save(input: Record<string, string>) {
    const { saveConfigAction } = await import("./actions");
    return saveConfigAction({ status: "idle" }, formData(input));
  }

  beforeEach(() => {
    maybeSingleMock.mockResolvedValue({ data: saved });
  });

  it("asks for a new sign-in, writing and sending nothing, when it is stale", async () => {
    signedIn(16 * 60);
    await expect(save(changed)).resolves.toEqual({
      status: "error",
      signInAgain: true,
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(alertMock).not.toHaveBeenCalled();
  });

  it("asks for a new sign-in when the claims cannot be read", async () => {
    getClaimsMock.mockRejectedValue(new Error("down"));
    await expect(save(changed)).resolves.toMatchObject({ signInAgain: true });
  });

  it("does the same when only the database finds the sign-in stale", async () => {
    updateMock.mockReturnValue({
      eq: vi.fn().mockResolvedValue({
        error: { code: "PKR01", message: "recent sign-in required" },
      }),
    });
    await expect(save(changed)).resolves.toEqual({
      status: "error",
      signInAgain: true,
    });
    expect(alertMock).not.toHaveBeenCalled();
  });

  it("saves and alerts the vendor, masked, after a recent sign-in", async () => {
    await expect(save(changed)).resolves.toEqual({ status: "ok" });
    expect(alertMock).toHaveBeenCalledExactlyOnceWith(
      "v1",
      "Your PayKit payment details were changed to PayNow ending 999Z. If this wasn't you, sign in to PayKit and check them.",
    );
  });

  it("saves unchanged details with a stale sign-in and sends no alert", async () => {
    signedIn(86400);
    await expect(save(fields)).resolves.toEqual({ status: "ok" });
    expect(alertMock).not.toHaveBeenCalled();
  });

  it("sends no alert for the first set-up, and needs no recent sign-in", async () => {
    signedIn(86400);
    maybeSingleMock.mockResolvedValue({ data: null });
    await expect(save(fields)).resolves.toEqual({ status: "ok" });
    expect(alertMock).not.toHaveBeenCalled();
  });

  it("sends no alert when the save fails", async () => {
    updateMock.mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: { message: "nope" } }),
    });
    await expect(save(changed)).resolves.toMatchObject({ status: "error" });
    expect(alertMock).not.toHaveBeenCalled();
  });
});
