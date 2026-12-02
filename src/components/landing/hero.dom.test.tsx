// @vitest-environment jsdom
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Hero } from "./hero";

it("shows the qkit to paykit relationship without vendor-count claims", () => {
  const { container } = render(<Hero />);
  expect(container.textContent).toContain("QKit");
  expect(container.textContent).not.toMatch(/trusted by/i);
  expect(container.textContent).not.toMatch(/\d vendors/i);
});

it("renders no decorative glow", () => {
  const { container } = render(<Hero />);
  expect(container.querySelector('[class*="blur-"]')).toBeNull();
  expect(container.querySelector('[style*="gradient"]')).toBeNull();
});

it("does not animate in on load", () => {
  const { container } = render(<Hero />);
  expect(container.querySelector(".fade-rise")).toBeNull();
  expect(container.querySelector('[class*="animate-"]')).toBeNull();
});
