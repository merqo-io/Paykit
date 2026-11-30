// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { InquiryStatusBadge } from "./inquiry-badges";

describe("InquiryStatusBadge", () => {
  it("shows a new inquiry in the warning tone", () => {
    render(<InquiryStatusBadge status="new" />);
    expect(screen.getByText("Inquiry").className).toContain("text-warning");
  });

  it("keeps other statuses out of the warning tone", () => {
    render(<InquiryStatusBadge status="contacted" />);
    expect(screen.getByText("Contacted").className).not.toContain(
      "text-warning",
    );
  });
});
