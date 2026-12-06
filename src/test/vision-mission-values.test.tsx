import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VisionMissionValues } from "@/components/site/VisionMissionValues";

beforeAll(() => {
  // jsdom has no IntersectionObserver (the shared Reveal wrapper needs one).
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } } as unknown as typeof IntersectionObserver;
});
afterEach(cleanup);

const btn = (name: RegExp) => screen.getByRole("button", { name });

describe("Vision, Mission and Values accordion", () => {
  it("opens one item at a time and collapses the open one on a second click", () => {
    render(<VisionMissionValues />);
    const vision = btn(/our vision/i);
    const mission = btn(/our mission/i);
    const values = btn(/our values/i);
    for (const b of [vision, mission, values]) expect(b).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(vision);
    expect(vision).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(mission);
    expect(vision).toHaveAttribute("aria-expanded", "false");
    expect(mission).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(values);
    expect(mission).toHaveAttribute("aria-expanded", "false");
    expect(values).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(values);
    expect(values).toHaveAttribute("aria-expanded", "false");
  });

  it("uses the company's own statements", () => {
    render(<VisionMissionValues />);
    expect(screen.getAllByText(/We dream of a world where everyone can live beautifully/i).length).toBe(1);
    expect(screen.getAllByText(/Our mission is simple/i).length).toBe(1);
  });
});
