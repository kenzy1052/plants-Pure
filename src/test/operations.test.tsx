import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { OperationsStages } from "@/components/site/OperationsStages";

afterEach(cleanup);

describe("Operations stages", () => {
  it("lists the five stages in order", () => {
    render(<OperationsStages />);
    const labels = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(labels).toEqual(["Sourcing", "Cleaning", "Processing", "Distributing", "Certifications"]);
  });

  it("starts on Sourcing and switches panel on click", () => {
    render(<OperationsStages />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { level: 2, name: "Sourcing" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Processing" }));
    expect(screen.getByRole("tab", { name: "Processing" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { level: 2, name: "Processing" })).toBeInTheDocument();
    for (const step of ["Preparation", "Dehydration and drying", "Grinding", "Packaging"]) {
      expect(screen.getByRole("heading", { level: 3, name: step })).toBeInTheDocument();
    }
  });

  it("moves between tabs with the arrow keys", () => {
    render(<OperationsStages />);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Cleaning" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "End" });
    expect(screen.getByRole("tab", { name: "Certifications" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows FDA APPROVED and a logo placeholder naming the file, with no invented certifications", () => {
    render(<OperationsStages />);
    fireEvent.click(screen.getByRole("tab", { name: "Certifications" }));
    expect(screen.getByText("FDA APPROVED")).toBeInTheDocument();
    expect(screen.getByText("ghana-fda-logo.webp")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").filter((li) => li.closest("ul[aria-label='Certifications']"))).toHaveLength(1);
  });
});
