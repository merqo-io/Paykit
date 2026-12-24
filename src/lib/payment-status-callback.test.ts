import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  notifyKitPaymentStatus,
  schedulePaymentStatusCallback,
} from "./payment-status-callback";

const {
  maybeSingleMock,
  eqMock,
  selectMock,
  fromMock,
  txMaybeSingleMock,
  txEqMock,
  txSelectMock,
  afterMock,
  recordOpsEventMock,
} = vi.hoisted(() => {
  const maybeSingleMock = vi.fn();
  const eqMock = vi.fn((..._args: unknown[]) => ({
    maybeSingle: maybeSingleMock,
  }));
  const selectMock = vi.fn((..._args: unknown[]) => ({ eq: eqMock }));
  const txMaybeSingleMock = vi.fn();
  const txEqMock = vi.fn((..._args: unknown[]) => ({
    maybeSingle: txMaybeSingleMock,
  }));
  const txSelectMock = vi.fn((..._args: unknown[]) => ({ eq: txEqMock }));
  const fromMock = vi.fn((table: string) => ({
    select: table === "transactions" ? txSelectMock : selectMock,
  }));
  return {
    txMaybeSingleMock,
    txEqMock,
    txSelectMock,
    maybeSingleMock,
    eqMock,
    selectMock,
    fromMock,
    afterMock: vi.fn(),
    recordOpsEventMock: vi.fn(),
  };
});
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => Promise.resolve({ from: fromMock }),
}));
vi.mock("next/server", () => ({ after: afterMock }));
vi.mock("@/lib/ops-events", () => ({ recordOpsEvent: recordOpsEventMock }));

const TX = {
  id: "22222222-2222-2222-8222-222222222222",
  vendor_id: "11111111-1111-4111-8111-111111111111",
  kit_slug: "qkit",
  order_ref: "A-001",
  status: "claimed",
};
const CALLBACK_URL = "https://qkit.test/api/paykit/payment-status";
const NO_CALLBACK: {
  callback_url: string | null;
  callback_secret: string | null;
} = { callback_url: null, callback_secret: null };
const originalFetch = global.fetch;
let fetchMock: ReturnType<typeof vi.fn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

function configured(
  row: { callback_url: string | null; callback_secret: string | null } = {
    callback_url: CALLBACK_URL,
    callback_secret: "shared-secret",
  },
) {
  maybeSingleMock.mockResolvedValue({ data: row, error: null });
}

/** Runs the callback to completion, skipping the waits between attempts. */
async function notifyAndSettle(): Promise<void> {
  vi.useFakeTimers();
  const done = notifyKitPaymentStatus(TX);
  await vi.runAllTimersAsync();
  await done;
}

function currentStatus(status: string) {
  txMaybeSingleMock.mockResolvedValue({ data: { status }, error: null });
}

const sentStatuses = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).status);

function hang() {
  fetchMock.mockImplementation(
    (_url: unknown, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new Error("aborted")),
        );
      }),
  );
}

beforeEach(() => {
  maybeSingleMock.mockReset();
  eqMock.mockClear();
  selectMock.mockClear();
  fromMock.mockClear();
  txMaybeSingleMock.mockReset();
  txEqMock.mockClear();
  txSelectMock.mockClear();
  currentStatus(TX.status);
  afterMock.mockReset();
  recordOpsEventMock.mockReset();
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
  global.fetch = fetchMock as unknown as typeof fetch;
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  global.fetch = originalFetch;
  errorSpy.mockRestore();
  vi.useRealTimers();
});

describe("notifyKitPaymentStatus", () => {
  it("posts the transaction's status to the owning kit's callback", async () => {
    configured();
    await notifyKitPaymentStatus(TX);

    expect(fromMock).toHaveBeenCalledWith("kit_api_keys");
    expect(selectMock).toHaveBeenCalledWith("callback_url, callback_secret");
    expect(eqMock).toHaveBeenCalledWith("kit_slug", "qkit");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(CALLBACK_URL);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    expect(init.headers).toEqual({
      Authorization: "Bearer shared-secret",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(init.body)).toEqual({
      order_ref: "A-001",
      transaction_id: TX.id,
      status: "claimed",
    });
    expect(recordOpsEventMock).not.toHaveBeenCalled();
  });

  it("records a payment_callback_failed event on a non-2xx answer", async () => {
    configured();
    fetchMock.mockResolvedValue({ ok: false, status: 502 });
    await notifyAndSettle();
    expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
      vendorId: TX.vendor_id,
      kind: "payment_callback_failed",
      ref: TX.id,
      code: "http_502",
    });
  });

  it("records a network_error event when the request rejects", async () => {
    configured();
    fetchMock.mockRejectedValue(new Error("network down"));
    await notifyAndSettle();
    expect(recordOpsEventMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: "payment_callback_failed",
        code: "network_error",
      }),
    );
  });

  it("records nothing when the kit has no callback configured", async () => {
    maybeSingleMock.mockResolvedValue({ data: NO_CALLBACK, error: null });
    await notifyKitPaymentStatus(TX);
    expect(recordOpsEventMock).not.toHaveBeenCalled();
  });

  it.each([
    ["no row", null],
    ["a row with neither column set", NO_CALLBACK],
  ])("sends nothing, silently, when the kit has %s", async (_, row) => {
    maybeSingleMock.mockResolvedValue({ data: row, error: null });
    await expect(notifyKitPaymentStatus(TX)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["a secret but no address", { ...NO_CALLBACK, callback_secret: "hush" }],
    [
      "an address but no secret",
      { ...NO_CALLBACK, callback_url: CALLBACK_URL },
    ],
    ["an empty address", { callback_url: "", callback_secret: "hush" }],
  ])("sends nothing, and says so, when the kit has %s", async (_, row) => {
    maybeSingleMock.mockResolvedValue({ data: row, error: null });
    await expect(notifyKitPaymentStatus(TX)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("hush");
  });

  it("refuses an address that carries credentials, without logging them", async () => {
    configured({
      callback_url: "https://user:url-password@qkit.test/api/paykit",
      callback_secret: "shared-secret",
    });
    await expect(notifyKitPaymentStatus(TX)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("url-password");
  });

  it("does not log a request error's message, which can quote the secret", async () => {
    configured();
    fetchMock.mockRejectedValue(
      new TypeError(
        'Headers.append: "Bearer shared-secret" is an invalid header value.',
      ),
    );
    await expect(notifyAndSettle()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("shared-secret");
  });

  it("gives the request its full 5 seconds after a slow lookup", async () => {
    vi.useFakeTimers();
    maybeSingleMock.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                data: {
                  callback_url: CALLBACK_URL,
                  callback_secret: "shared-secret",
                },
                error: null,
              }),
            3000,
          ),
        ),
    );
    fetchMock.mockImplementation(
      (_url: unknown, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );
    const done = notifyKitPaymentStatus(TX);
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(4000);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    await vi.runAllTimersAsync();
    await expect(done).resolves.toBeUndefined();
  });

  it.each(["http://qkit.test/api/paykit/payment-status", "not a url"])(
    "sends nothing, and logs, when callback_url is %s",
    async (callback_url) => {
      configured({ callback_url, callback_secret: "shared-secret" });
      await expect(notifyKitPaymentStatus(TX)).resolves.toBeUndefined();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          `${TX.kit_slug} has an invalid callback_url (transaction ${TX.id})`,
        ),
      );
    },
  );

  it("sends nothing when the transaction's status is not a payment status", async () => {
    configured();
    await notifyKitPaymentStatus({ ...TX, status: "refunded" });
    expect(fromMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not throw when the kit_api_keys read returns an error", async () => {
    maybeSingleMock.mockResolvedValue({
      data: null,
      error: { message: "connection reset" },
    });
    await expect(notifyKitPaymentStatus(TX)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not throw when the kit_api_keys read rejects", async () => {
    maybeSingleMock.mockRejectedValue(new Error("database unavailable"));
    await expect(notifyKitPaymentStatus(TX)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not throw when the callback request rejects", async () => {
    configured();
    fetchMock.mockRejectedValue(new Error("network down"));
    await expect(notifyAndSettle()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not throw on a non-2xx answer, and never logs the secret", async () => {
    configured();
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await expect(notifyAndSettle()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("shared-secret");
  });
});

describe("notifyKitPaymentStatus retries", () => {
  it("does not read the transaction or retry when the first attempt works", async () => {
    configured();
    await notifyAndSettle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(txSelectMock).not.toHaveBeenCalled();
    expect(recordOpsEventMock).not.toHaveBeenCalled();
  });

  it.each([408, 429, 500, 503])(
    "retries after HTTP %i and records nothing once a retry works",
    async (status) => {
      configured();
      fetchMock.mockResolvedValueOnce({ ok: false, status });
      await notifyAndSettle();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(txSelectMock).toHaveBeenCalledWith("status");
      expect(txEqMock).toHaveBeenCalledWith("id", TX.id);
      expect(recordOpsEventMock).not.toHaveBeenCalled();
    },
  );

  it("retries after a network error", async () => {
    configured();
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    await notifyAndSettle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(recordOpsEventMock).not.toHaveBeenCalled();
  });

  it("retries after a timeout", async () => {
    configured();
    hang();
    fetchMock.mockImplementationOnce(fetchMock.getMockImplementation()!);
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    await notifyAndSettle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(recordOpsEventMock).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403, 404, 409])(
    "does not retry HTTP %i, and records it once",
    async (status) => {
      configured();
      fetchMock.mockResolvedValue({ ok: false, status });
      await notifyAndSettle();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(recordOpsEventMock).toHaveBeenCalledTimes(1);
      expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
        vendorId: TX.vendor_id,
        kind: "payment_callback_failed",
        ref: TX.id,
        code: `http_${status}`,
      });
    },
  );

  it("waits 1 second before the second attempt and 3 before the third", async () => {
    vi.useFakeTimers();
    configured();
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    const done = notifyKitPaymentStatus(TX);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await done;
  });

  it("sends the status the transaction has at the time of each retry", async () => {
    configured();
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    txMaybeSingleMock
      .mockResolvedValueOnce({ data: { status: "confirmed" }, error: null })
      .mockResolvedValueOnce({ data: { status: "pending" }, error: null });
    await notifyAndSettle();
    expect(sentStatuses()).toEqual(["claimed", "confirmed", "pending"]);
  });

  it("stops when the transaction is gone, and records the failure once", async () => {
    configured();
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    txMaybeSingleMock.mockResolvedValue({ data: null, error: null });
    await notifyAndSettle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(recordOpsEventMock).toHaveBeenCalledTimes(1);
    expect(recordOpsEventMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ code: "http_503" }),
    );
  });

  it.each([
    ["answers with an error", { data: null, error: { message: "reset" } }],
    ["rejects", new Error("database unavailable")],
  ])(
    "sends no stale status when the status read %s, and tries again",
    async (_, outcome) => {
      configured();
      fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });
      currentStatus("confirmed");
      if (outcome instanceof Error)
        txMaybeSingleMock.mockRejectedValueOnce(outcome);
      else txMaybeSingleMock.mockResolvedValueOnce(outcome);
      await notifyAndSettle();
      expect(sentStatuses()).toEqual(["claimed", "confirmed"]);
      expect(recordOpsEventMock).not.toHaveBeenCalled();
    },
  );

  it("records the last failure once after the last attempt", async () => {
    configured();
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValue({ ok: false, status: 502 });
    await notifyAndSettle();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(recordOpsEventMock).toHaveBeenCalledTimes(1);
    expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
      vendorId: TX.vendor_id,
      kind: "payment_callback_failed",
      ref: TX.id,
      code: "http_502",
    });
  });

  it("gives up 19 seconds after the first request when every attempt hangs", async () => {
    vi.useFakeTimers();
    configured();
    hang();
    let settled = false;
    const done = notifyKitPaymentStatus(TX).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(18_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(recordOpsEventMock).toHaveBeenCalledTimes(1);
    expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
      vendorId: TX.vendor_id,
      kind: "payment_callback_failed",
      ref: TX.id,
      code: "timeout",
    });
  });
});

describe("notifyKitPaymentStatus configuration failures", () => {
  it.each([
    [
      "the kit_api_keys read returns an error",
      { data: null, error: { message: "connection reset" } },
      "callback_lookup_failed",
    ],
    [
      "the kit has only a callback address",
      {
        data: { ...NO_CALLBACK, callback_url: CALLBACK_URL },
        error: null,
      },
      "callback_config_incomplete",
    ],
    [
      "the kit has only a callback secret",
      { data: { ...NO_CALLBACK, callback_secret: "hush" }, error: null },
      "callback_config_incomplete",
    ],
  ])("records an event when %s", async (_, outcome, code) => {
    maybeSingleMock.mockResolvedValue(outcome);
    await notifyKitPaymentStatus(TX);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(recordOpsEventMock).toHaveBeenCalledTimes(1);
    expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
      vendorId: TX.vendor_id,
      kind: "payment_callback_failed",
      ref: TX.id,
      code,
    });
  });

  it("records an event when the kit_api_keys read throws", async () => {
    maybeSingleMock.mockRejectedValue(new Error("shared-secret"));
    await notifyKitPaymentStatus(TX);
    expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
      vendorId: TX.vendor_id,
      kind: "payment_callback_failed",
      ref: TX.id,
      code: "callback_lookup_failed",
    });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("shared-secret");
  });

  it("records an event, without the address, when it cannot be used", async () => {
    configured({
      callback_url: "https://user:url-password@qkit.test/api/paykit",
      callback_secret: "shared-secret",
    });
    await notifyKitPaymentStatus(TX);
    expect(recordOpsEventMock).toHaveBeenCalledTimes(1);
    expect(recordOpsEventMock).toHaveBeenCalledWith(expect.anything(), {
      vendorId: TX.vendor_id,
      kind: "payment_callback_failed",
      ref: TX.id,
      code: "callback_invalid_url",
    });
  });

  it("records nothing for a kit with no callback at all", async () => {
    configured(NO_CALLBACK);
    await notifyKitPaymentStatus(TX);
    expect(recordOpsEventMock).not.toHaveBeenCalled();
  });
});

describe("schedulePaymentStatusCallback", () => {
  it("registers the callback to run after the response, without sending it yet", () => {
    configured();
    schedulePaymentStatusCallback(TX);
    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not throw when the work cannot be registered", () => {
    afterMock.mockImplementation(() => {
      throw new Error("`after` was called outside a request scope");
    });
    expect(() => schedulePaymentStatusCallback(TX)).not.toThrow();
    expect(errorSpy).toHaveBeenCalled();
  });

  it("sends the callback when the registered work runs", async () => {
    configured();
    schedulePaymentStatusCallback(TX);
    const work = afterMock.mock.calls[0][0] as () => Promise<void>;
    await work();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
