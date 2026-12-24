// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TransactionTable } from "./transaction-table";
import type { Transaction } from "@/lib/types";

const TX: Transaction = {
  id: "tx1",
  vendor_id: "v1",
  kit_slug: "qkit",
  order_ref: "A-001",
  amount_cents: 450,
  status: "confirmed",
  qr_payload: "0002...",
  claimed_at: "2026-07-15T00:01:00Z",
  confirmed_at: "2026-07-15T00:02:00Z",
  created_at: "2026-07-15T00:00:00Z",
};

vi.mock("./actions", () => ({
  loadPaymentProofAction: vi.fn(),
  issueRefundAction: vi.fn(),
}));

describe("TransactionTable proof", () => {
  it("offers View screenshot only on rows with a proof", () => {
    const other = { ...TX, id: "tx2", order_ref: "A-002" };
    render(
      <TransactionTable
        transactions={[TX, other]}
        isPro={false}
        proofIds={["tx1"]}
      />,
    );
    expect(
      within(screen.getByRole("table")).getAllByRole("button", {
        name: "View screenshot",
      }),
    ).toHaveLength(2); // desktop Proof column + phone Actions cell
  });

  it("has no Proof column when no row has a screenshot", () => {
    render(<TransactionTable transactions={[TX]} isPro={false} />);
    expect(
      screen.queryByRole("columnheader", { name: "Proof" }),
    ).not.toBeInTheDocument();
  });
});

describe("TransactionTable", () => {
  it("renders one table row per transaction with kit, order ref, amount, status", () => {
    render(<TransactionTable transactions={[TX]} isPro={false} />);
    const table = within(screen.getByRole("table"));
    expect(table.getByText("qkit")).toBeInTheDocument();
    expect(table.getByText("A-001")).toBeInTheDocument();
    expect(table.getByText("S$4.50")).toBeInTheDocument();
    expect(table.getAllByText("Received")[0]).toBeInTheDocument();
  });

  it("hides the Kit and Created columns on phones only", () => {
    render(<TransactionTable transactions={[TX]} isPro={false} />);
    expect(screen.getByRole("columnheader", { name: "Kit" })).toHaveClass(
      "hidden",
      "sm:table-cell",
    );
    expect(screen.getByRole("columnheader", { name: "Created" })).toHaveClass(
      "hidden",
      "sm:table-cell",
    );
    expect(
      screen.getByRole("columnheader", { name: "Amount" }),
    ).not.toHaveClass("hidden");
  });

  it("shows an empty state with no transactions", () => {
    render(<TransactionTable transactions={[]} isPro={false} />);
    expect(screen.getByText(/no payments yet/i)).toBeInTheDocument();
  });

  it("hides the Refund column and button for a free-tier vendor", () => {
    render(<TransactionTable transactions={[TX]} isPro={false} />);
    expect(
      screen.queryByRole("button", { name: /refund/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: /refund/i }),
    ).not.toBeInTheDocument();
  });

  it("shows the Refund column and button for a Pro vendor's confirmed transaction", () => {
    render(<TransactionTable transactions={[TX]} isPro={true} />);
    expect(
      within(screen.getByRole("table")).getAllByRole("button", {
        name: /refund/i,
      }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("columnheader", { name: /refund/i }),
    ).toBeInTheDocument();
  });

  it("keeps Refund and Proof reachable on phones via one Actions cell", () => {
    render(
      <TransactionTable transactions={[TX]} isPro={true} proofIds={["tx1"]} />,
    );
    for (const name of ["Status", "Proof", "Refund"]) {
      expect(screen.getByRole("columnheader", { name })).toHaveClass(
        "hidden",
        "sm:table-cell",
      );
    }
    const actions = screen.getByRole("columnheader", { name: "Actions" });
    expect(actions).toHaveClass("sm:hidden");
    const cell = screen
      .getAllByRole("cell")
      .find((c) => c.className.includes("sm:hidden"));
    expect(
      within(cell as HTMLElement).getByRole("button", { name: /refund/i }),
    ).toBeInTheDocument();
    expect(
      within(cell as HTMLElement).getByRole("button", {
        name: "View screenshot",
      }),
    ).toBeInTheDocument();
  });

  it("adds no Actions column for a Free vendor without proofs", () => {
    render(<TransactionTable transactions={[TX]} isPro={false} />);
    expect(
      screen.queryByRole("columnheader", { name: "Actions" }),
    ).not.toBeInTheDocument();
  });
});

describe("TransactionTable refunds", () => {
  const refundButtons = () =>
    within(screen.getByRole("table")).queryAllByRole("button", {
      name: "Refund",
    });

  it("offers Refund on a confirmed row with no refunds", () => {
    render(<TransactionTable transactions={[TX]} isPro />);
    expect(refundButtons().length).toBeGreaterThan(0);
  });

  it("shows Refunded and drops the Refund button once fully refunded", () => {
    render(
      <TransactionTable
        transactions={[TX]}
        isPro
        refundedCents={{ tx1: 450 }}
      />,
    );
    expect(refundButtons()).toHaveLength(0);
    expect(
      within(screen.getByRole("table")).getAllByText("Refunded S$4.50").length,
    ).toBeGreaterThan(0);
  });

  it("keeps Refund on a partly refunded row", () => {
    render(
      <TransactionTable
        transactions={[TX]}
        isPro
        refundedCents={{ tx1: 100 }}
      />,
    );
    expect(refundButtons().length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole("table")).getAllByText("Partly refunded S$1.00")
        .length,
    ).toBeGreaterThan(0);
  });
});

describe("TransactionTable review link", () => {
  it.each([false, true])(
    "links claimed rows to the accept screen on desktop and phone (pro: %s)",
    (isPro) => {
      render(
        <TransactionTable
          transactions={[{ ...TX, status: "claimed" }]}
          isPro={isPro}
        />,
      );
      const links = screen.getAllByRole("link", {
        name: "Review payment A-001",
      });
      expect(links).toHaveLength(2);
      for (const link of links) {
        expect(link).toHaveAttribute("href", "/dashboard/confirm/tx1");
        expect(link).toHaveClass("min-h-11");
      }
      expect(links[1].closest("td")).toHaveClass("sm:hidden");
    },
  );

  it.each(["pending", "confirmed"] as const)(
    "offers no review link on a %s row",
    (status) => {
      render(
        <TransactionTable transactions={[{ ...TX, status }]} isPro={false} />,
      );
      expect(screen.queryByRole("link", { name: /review/i })).toBeNull();
    },
  );
});

describe("TransactionTable on Free and cancelled bookings", () => {
  it("marks a refund with its amount without offering to record one", () => {
    render(
      <TransactionTable
        transactions={[TX]}
        isPro={false}
        refundedCents={{ tx1: 100 }}
      />,
    );
    // Once in the Status column, once in the phone layout.
    expect(screen.getAllByText("Partly refunded S$1.00")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /refund/i })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: /refund/i })).toBeNull();
  });

  it.each([
    ["pending", "Booking cancelled"],
    ["claimed", "Marked paid"],
    ["confirmed", "Received"],
  ] as const)(
    "labels a %s payment of a cancelled booking %s",
    (status, label) => {
      render(
        <TransactionTable
          transactions={[{ ...TX, status }]}
          isPro={false}
          cancelledIds={["tx1"]}
        />,
      );
      expect(screen.getAllByText(label)).toHaveLength(2);
      expect(screen.queryByText("Awaiting payment")).toBeNull();
    },
  );
});
