// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";

const { submitMock } = vi.hoisted(() => ({ submitMock: vi.fn() }));

vi.mock("./actions", () => ({ submitInquiryAction: submitMock }));

import { InquiryForm } from "./inquiry-form";

const base = {
  publicId: "0123456789abcdef",
  businessName: "Kopi Cart Co",
  terms: null,
  startedAt: 1_700_000_000_000,
};

describe("InquiryForm", () => {
  it("shows the business, the fields and the collection notice", () => {
    render(<InquiryForm {...base} />);
    expect(
      screen.getByRole("heading", { name: "Kopi Cart Co" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Your name")).toBeRequired();
    expect(screen.getByLabelText("Phone number")).toBeRequired();
    expect(screen.getByLabelText("Event date (optional)")).not.toBeRequired();
    expect(screen.getByLabelText("About your event")).toBeRequired();
    expect(
      screen.getByText(
        /We use your phone number and name to pass your inquiry to Kopi Cart Co so they can reply/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("has no marketing consent box", () => {
    render(<InquiryForm {...base} />);
    expect(screen.queryByText(/marketing|promotion|newsletter/i)).toBeNull();
  });

  it("asks for the vendor's terms with a link and no version jargon", () => {
    render(
      <InquiryForm
        {...base}
        terms={{ url: "https://example.com/terms.pdf", version: "v2" }}
      />,
    );
    expect(screen.getByRole("checkbox")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "booking terms" })).toHaveAttribute(
      "href",
      "https://example.com/terms.pdf",
    );
    expect(screen.queryByText(/version/i)).not.toBeInTheDocument();
  });

  it("carries the render time and a hidden honeypot", () => {
    const { container } = render(<InquiryForm {...base} />);
    expect(container.querySelector('input[name="started_at"]')).toHaveAttribute(
      "value",
      "1700000000000",
    );
    expect(container.querySelector('input[name="website"]')).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });
});

describe("InquiryForm keeps typed values", () => {
  beforeEach(() => submitMock.mockReset());

  it("after a server error", async () => {
    submitMock.mockResolvedValue({
      status: "error",
      message: "Could not send your inquiry.",
    });
    const user = userEvent.setup();
    render(
      <InquiryForm
        {...base}
        terms={{ url: "https://example.com/terms.pdf", version: "v2" }}
      />,
    );
    const typed = {
      "Your name": "Jane Tan",
      "Phone number": "+6591234567",
      "Event date (optional)": "2026-12-01",
      "About your event": "Office party",
    };
    for (const [label, value] of Object.entries(typed))
      await user.type(screen.getByLabelText(label), value);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /send/i }));

    await screen.findByText("Could not send your inquiry.");
    expect(submitMock).toHaveBeenCalledTimes(1);
    for (const [label, value] of Object.entries(typed))
      expect(screen.getByLabelText(label)).toHaveValue(value);
    expect(screen.getByRole("checkbox")).toBeChecked();
    const [publicId, , sent] = submitMock.mock.calls[0] as [
      string,
      unknown,
      FormData,
    ];
    expect(publicId).toBe(base.publicId);
    expect(sent.get("customer_name")).toBe("Jane Tan");
  });
});

describe("InquiryForm before hydration", () => {
  it("carries React's action, so a submit is not a plain GET", () => {
    const html = document.createElement("div");
    html.innerHTML = renderToString(<InquiryForm {...base} />);
    // Without an `action` the browser sends the fields in the URL.
    expect(html.querySelector("form")?.getAttribute("action")).toMatch(
      /^javascript:/,
    );
  });
});
