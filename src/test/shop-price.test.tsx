import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The card links to a product route; a plain anchor keeps the test free of router context.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: ComponentProps<"a">) => <a {...rest}>{children}</a>,
}));

vi.mock("@/lib/catalogue", () => ({
  cldUrl: (url: string | null | undefined) => url ?? null,
}));

const { Price, ProductCard } = await import("@/components/shop/ProductCard");
import type { Product } from "@/lib/types";

const product = (over: Partial<Product> = {}): Product => ({
  id: "p1",
  category_id: null,
  title: "Cinnamon Powder",
  slug: "cinnamon-powder",
  tagline: null,
  price: 45,
  compare_at_price: 60,
  weight_grams: 100,
  stock: 8,
  is_featured: true,
  images: [{ url: "https://res.cloudinary.com/demo/image/upload/a.jpg", alt: "Cinnamon Powder" }],
  category: null,
  ...over,
});

describe("price line", () => {
  it("writes the currency, then the struck old price, then the new price beside it", () => {
    const { container } = render(<Price price={45} compareAt={60} />);

    const visual = container.querySelector("[aria-hidden]") as HTMLElement;
    const parts = Array.from(visual.querySelectorAll("span, s")).map((n) => n.textContent);

    expect(parts).toEqual(["GH₵", "60.00", "45.00"]);
    expect(visual.querySelector("s")?.textContent).toBe("60.00");
  });

  it("says the same thing to a screen reader without strikethrough", () => {
    render(<Price price={45} compareAt={60} />);

    expect(screen.getByText("Price GH₵ 45.00, was GH₵ 60.00")).toBeInTheDocument();
  });

  it("shows only the current price when there is no old price", () => {
    const { container } = render(<Price price={45} compareAt={null} />);

    expect(container.querySelector("s")).toBeNull();
    const visual = container.querySelector("[aria-hidden]") as HTMLElement;
    expect(Array.from(visual.querySelectorAll("span, s")).map((n) => n.textContent)).toEqual(["GH₵", "45.00"]);
  });

  it("keeps the old price plain when it is not actually higher", () => {
    const { container } = render(<Price price={45} compareAt={45} />);

    expect(container.querySelector("s")).toBeNull();
  });
});

describe("product card tags", () => {
  it("shows no Sale or Bestseller tag, even for a featured product on sale", () => {
    render(<ProductCard product={product()} />);

    expect(screen.queryByText("Sale")).toBeNull();
    expect(screen.queryByText("Bestseller")).toBeNull();
    expect(screen.getByText("Cinnamon Powder")).toBeInTheDocument();
  });

  it("still says Sold out when the product has no stock", () => {
    render(<ProductCard product={product({ stock: 0 })} />);

    // The badge and the disabled button's label both carry the phrase.
    expect(screen.getAllByText("Sold out").length).toBeGreaterThan(0);
    expect(screen.queryByText("Sale")).toBeNull();
  });
});
