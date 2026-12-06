import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Hero } from "@/components/site/Hero";

describe("Hero carousel", () => {
  it("keeps the tagline as the single H1 headline", () => {
    render(<Hero />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Healthy Living on the Go.");
  });

  it("shows four banners, each with a picture for every screen band", () => {
    const { container } = render(<Hero />);
    expect(container.querySelectorAll(".pp-hero-slide")).toHaveLength(4);
    const media = [...container.querySelectorAll("source")].map((s) => s.getAttribute("media"));
    for (const w of [640, 720, 1024, 1280, 1530]) {
      expect(media.filter((m) => m === `(min-width: ${w}px)`)).toHaveLength(4);
    }
  });

  it("serves the sideways-phone, tablet and desktop art through media-matched sources", () => {
    const { container } = render(<Hero />);
    const media = [...container.querySelectorAll("source")].map((s) => s.getAttribute("media"));
    expect(media.filter((m) => m === "(max-width: 719px) and (orientation: landscape)")).toHaveLength(4);
    expect(media.filter((m) => m === "(max-width: 719px) and (min-aspect-ratio: 27/50)")).toHaveLength(4);
  });

  it("loads only the first banner eagerly", () => {
    const { container } = render(<Hero />);
    const imgs = [...container.querySelectorAll("img")];
    expect(imgs.map((i) => i.getAttribute("loading"))).toEqual(["eager", "lazy", "lazy", "lazy"]);
    expect(imgs[0]?.getAttribute("fetchpriority")).toBe("high");
  });

  it("puts no copy or call to action over the art", () => {
    render(<Hero />);
    expect(screen.queryByRole("link", { name: /Explore Our Range/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /pause|play/i })).toBeNull();
  });

  it("has previous/next arrows with a 01 / 04 counter and a label-less scroll cue", () => {
    const { container } = render(<Hero />);
    expect(screen.getByRole("button", { name: "Previous slide" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeInTheDocument();
    expect(container.querySelector(".pp-hero-count")).toHaveTextContent("01 / 04");
    const cue = screen.getByRole("link", { name: /scroll to the next section/i });
    expect(cue).toHaveAttribute("href", "#discover-range");
    expect(cue.textContent).toBe("");
  });

  it("steps through the slides with the arrows and the keyboard, wrapping at both ends", () => {
    const { container } = render(<Hero />);
    const count = () => container.querySelector(".pp-hero-count")?.textContent ?? "";
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(count()).toContain("04 / 04");
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(count()).toContain("01 / 04");
    fireEvent.keyDown(container.querySelector("section")!, { key: "ArrowRight" });
    expect(count()).toContain("02 / 04");
    fireEvent.keyDown(container.querySelector("section")!, { key: "ArrowLeft" });
    expect(count()).toContain("01 / 04");
  });
});
