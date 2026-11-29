import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JourneyTimeline } from "@/components/site/JourneyTimeline";
import { BUSINESS } from "@/lib/business";

afterEach(cleanup);

describe("supported company chronology", () => {
  it("preserves the six supported years in chronological order", () => {
    expect(BUSINESS.journey.map((item) => item.year)).toEqual(["2020", "2021", "2022", "2023", "2024", "2026"]);
  });
  it("does not manufacture a 2025 milestone", () => {
    const years: readonly string[] = BUSINESS.journey.map((item) => item.year);
    expect(years.includes("2025")).toBe(false);
  });
  it("selects every chapter and bounds the previous/next controls", () => {
    render(<JourneyTimeline />);
    expect(screen.getByRole("button", { name: "Previous milestone" })).toBeDisabled();
    const tabs = screen.getAllByRole("tab");
    for (const tab of tabs) {
      fireEvent.click(tab);
      expect(tab).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", tab.id);
    }
    expect(screen.getByRole("button", { name: "Next milestone" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Previous milestone" }));
    expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName("2024");
  });
  it("moves keyboard focus with selection and supports Home and End", () => {
    render(<JourneyTimeline />);
    const first = screen.getByRole("tab", { selected: true });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    const second = screen.getByRole("tab", { selected: true });
    expect(second).toHaveAccessibleName("2021");
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: "End" });
    const last = screen.getByRole("tab", { selected: true });
    expect(last).toHaveAccessibleName("2026");
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: "Home" });
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-selected", "true");
  });
  it("offers pause and play, and pauses once a visitor picks a year", () => {
    render(<JourneyTimeline />);
    expect(screen.getByRole("button", { name: "Pause journey" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "2026" }));
    fireEvent.click(screen.getByRole("button", { name: "Play journey" }));
    expect(screen.getByRole("button", { name: "Pause journey" })).toBeInTheDocument();
  });
  it("walks forward node by node, turns round at 2026 and walks back again", () => {
    let now = 0;
    let queue: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => { queue = []; });
    vi.stubGlobal("IntersectionObserver", undefined);
    try {
      render(<JourneyTimeline />);
      const seen = [screen.getByRole("tab", { selected: true }).textContent];
      for (let frame = 0; frame < 6000 && seen.length < 13; frame++) {
        const due = queue;
        queue = [];
        now += 50;
        act(() => due.forEach((cb) => cb(now)));
        const year = screen.getByRole("tab", { selected: true }).textContent;
        if (year !== seen[seen.length - 1]) seen.push(year);
      }
      expect(seen).toEqual(["2020", "2021", "2022", "2023", "2024", "2026", "2024", "2023", "2022", "2021", "2020", "2021", "2022"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
