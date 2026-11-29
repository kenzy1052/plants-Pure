import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Hero } from "@/components/site/Hero";

describe("Phase 3 Hero", () => {
  it("renders the required tagline as the single H1 headline", () => {
    render(<Hero />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Healthy Living on the Go.");
    expect(headings[0]).not.toHaveTextContent(/more than just spice/i);
  });

  it("renders the product categories indicator, supporting description, and functional Explore Our Range CTA", () => {
    render(<Hero />);
    expect(screen.getByText("Plants & Pure Presents")).toBeInTheDocument();
    expect(screen.getByText("Spices · Herbs · Oils")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Plants & Pure brings you quality natural spices, herbs and oils to make everyday living healthier, easier and more flavourful.",
      ),
    ).toBeInTheDocument();

    const cta = screen.getByRole("link", { name: /Explore Our Range/i });
    expect(cta).toHaveAttribute("href", "#discover-range");
  });

  it("shows the table photograph with a version for each screen size and no product bottles", () => {
    const { container } = render(<Hero />);
    const heroImage = screen.getByRole("img", { name: /wooden table/i });
    expect(heroImage.getAttribute("alt")).toMatch(/turmeric|peppercorns/i);
    expect(heroImage.getAttribute("alt")).toMatch(/leaves/i);
    const files = [...container.querySelectorAll("source")].map((s) => s.getAttribute("srcset"));
    for (const name of ["hero-landscape", "hero-laptop", "hero-1024", "hero-740", "hero-640", "hero-380"]) {
      expect(files.some((file) => file?.includes(name))).toBe(true);
    }
    expect(heroImage.getAttribute("src")).toContain("hero-320");
    expect(screen.queryByAltText(/pouch|jar/i)).not.toBeInTheDocument();
  });
});
