import { BUSINESS } from "@/lib/business";

/** Shared, complete company principles — never reduced to initials alone. */
export function BrandValues() {
  return (
    <ul className="mt-10 divide-y divide-border border-y border-border">
      {BUSINESS.values.map((value) => (
        <li key={value.letter} className="pp-value-row grid items-start gap-x-6 gap-y-2 py-7 sm:grid-cols-[4rem_1fr_1.5fr] sm:gap-x-10 sm:py-8">
          <span aria-hidden="true" className="pp-value-letter text-brand">{value.letter}</span>
          <h3 className="type-sub text-heading">{value.name}</h3>
          <p className="type-body text-muted-foreground">{value.body}</p>
        </li>
      ))}
    </ul>
  );
}
