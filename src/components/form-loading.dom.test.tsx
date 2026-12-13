// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { FormLoading } from "./form-loading";

describe("FormLoading", () => {
  it("uses PageContainer's form width", () => {
    const { container } = render(<FormLoading />);
    expect(container.firstElementChild).toHaveClass("max-w-lg", "md:max-w-4xl");
  });
});
