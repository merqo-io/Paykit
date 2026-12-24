// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const { loadProofMock } = vi.hoisted(() => ({ loadProofMock: vi.fn() }));
vi.mock("./actions", () => ({ loadPaymentProofAction: loadProofMock }));

import { ProofDialog } from "./proof-dialog";

function ok(amount_match: boolean | null, duplicate_of: unknown = null) {
  return {
    status: "ok",
    evidence: {
      proof_url: "https://signed.example/p.webp",
      signals: { duplicate_of, amount_match },
    },
  };
}

function open() {
  render(<ProofDialog transactionId="tx1" />);
  fireEvent.click(screen.getByRole("button", { name: "View screenshot" }));
}

beforeEach(() => loadProofMock.mockReset());

describe("ProofDialog", () => {
  it("does not load anything until opened", () => {
    render(<ProofDialog transactionId="tx1" />);
    expect(loadProofMock).not.toHaveBeenCalled();
  });

  it("shows the image and the matched hint", async () => {
    loadProofMock.mockResolvedValue(ok(true));
    open();
    expect(loadProofMock).toHaveBeenCalledWith("tx1");
    const img = await screen.findByRole("img", { name: /payment screenshot/i });
    expect(img.getAttribute("src")).toBe("https://signed.example/p.webp");
    expect(screen.getByText("Amount found in screenshot")).toBeTruthy();
  });

  it("shows the not-found hint", async () => {
    loadProofMock.mockResolvedValue(ok(false));
    open();
    expect(await screen.findByText("Amount not found")).toBeTruthy();
  });

  it("shows no amount hint when the check is unknown", async () => {
    loadProofMock.mockResolvedValue(ok(null));
    open();
    await screen.findByRole("img", { name: /payment screenshot/i });
    expect(screen.queryByText(/Amount/)).toBeNull();
  });

  it("warns about a duplicate screenshot", async () => {
    loadProofMock.mockResolvedValue(
      ok(true, { order_ref: "ORD-9", kit_slug: "qkit" }),
    );
    open();
    expect(
      await screen.findByText("Same screenshot as another payment: ORD-9"),
    ).toBeTruthy();
  });

  it("says when it could not check whether the screenshot was used before", async () => {
    loadProofMock.mockResolvedValue({ ...ok(true), duplicateUnchecked: true });
    open();
    expect(
      await screen.findByText(
        "We couldn't check whether this screenshot was used before.",
      ),
    ).toBeTruthy();
  });

  it("announces loading, then the result, from one region", async () => {
    let resolve: (value: unknown) => void = () => {};
    loadProofMock.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    open();
    const region = await screen.findByRole("status");
    await waitFor(() => expect(region.textContent).toBe("Loading…"));
    resolve({
      ...ok(false, { order_ref: "ORD-9", kit_slug: "qkit" }),
      duplicateUnchecked: true,
    });
    await waitFor(() =>
      expect(region.textContent).toBe(
        "Screenshot loaded. Amount not found. Same screenshot as another payment: ORD-9. We couldn't check whether this screenshot was used before.",
      ),
    );
    expect(screen.getByRole("status")).toBe(region);
    expect(
      screen.getByText("Amount not found").closest("[aria-hidden]"),
    ).not.toBeNull();
  });

  it("shows the error and no image on failure", async () => {
    loadProofMock.mockResolvedValue({
      status: "error",
      message: "Screenshot not found.",
    });
    open();
    expect(await screen.findByText("Screenshot not found.")).toBeTruthy();
    expect(
      screen.queryByRole("img", { name: /payment screenshot/i }),
    ).toBeNull();
  });
});
