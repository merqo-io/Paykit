// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import AdminLoading from "./(overview)/loading";

describe("AdminLoading", () => {
  it("keeps the main landmark and announces loading to assistive tech", () => {
    render(<AdminLoading />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    const statuses = screen.getAllByRole("status");
    expect(statuses).toHaveLength(9);
    for (const status of statuses) {
      expect(status).toHaveAttribute("aria-busy", "true");
      expect(status).toHaveTextContent("Loading");
    }
  });

  it("draws the shared overview outline under its real heading", () => {
    render(<AdminLoading />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Overview" }),
    ).toBeInTheDocument();
  });
});
