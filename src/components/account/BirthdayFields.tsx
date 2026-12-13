import { authInput } from "@/components/site/AuthShell";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const daysIn = (month: string) => (month ? new Date(2024, Number(month), 0).getDate() : 31);

/** Day and month only. We never ask for a year or an age. */
export function BirthdayFields({ day, month, onChange }: { day: string; month: string; onChange: (day: string, month: string) => void }) {
  return (
    <fieldset>
      <legend className="type-label text-muted-foreground">When should we celebrate you? (optional)</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <select aria-label="Day" className={authInput} value={day} onChange={(e) => onChange(e.target.value, month)}>
          <option value="">Day</option>
          {Array.from({ length: daysIn(month) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label="Month" className={authInput} value={month} onChange={(e) => onChange(Number(day) > daysIn(e.target.value) ? "" : day, e.target.value)}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
      <p className="type-small mt-1.5 text-muted-foreground">We'd love to send you a birthday wish. No year needed.</p>
    </fieldset>
  );
}
