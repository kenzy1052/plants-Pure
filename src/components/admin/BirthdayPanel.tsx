import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import { normalisePhone } from "@/lib/account-id";

type Row = { id: string; first_name: string | null; phone: string | null; contact_email: string | null; birth_month: number; birth_day: number };

/** Customers whose birthday falls today or in the next 7 days, with a ready-written wish. */
export function BirthdayPanel() {
  const q = useQuery({
    queryKey: ["admin-birthdays"],
    queryFn: async () => {
      const days = Array.from({ length: 8 }, (_, i) => new Date(Date.now() + i * 86_400_000));
      const { data, error } = await getSupabase()
        .from("profiles")
        .select("id, first_name, phone, contact_email, birth_month, birth_day")
        .in("birth_month", [...new Set(days.map((d) => d.getMonth() + 1))])
        .limit(1000);
      if (error) throw error;
      const rows = (data ?? []) as Row[];
      return days.flatMap((d, i) => rows.filter((r) => r.birth_month === d.getMonth() + 1 && r.birth_day === d.getDate()).map((r) => ({ ...r, when: i === 0 ? "Today" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) })));
    },
  });
  return (
    <div className="mb-10">
      <h2 className="type-product">Birthdays this week</h2>
      {q.isError && <p className="type-small mt-2 text-muted-foreground">Couldn't load birthdays. Has the birthday migration been run?</p>}
      {q.data?.length === 0 && <p className="type-small mt-2 text-muted-foreground">No birthdays in the next 7 days.</p>}
      <ul className="mt-3 divide-y divide-border">
        {q.data?.map((r) => {
          const wish = `Happy birthday${r.first_name ? ` ${r.first_name}` : ""}! Everyone at Plants & Pure wishes you a healthy, joyful year ahead.`;
          const phone = r.phone ? normalisePhone(r.phone) : null;
          return (
            <li key={r.id} className="type-small flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <span className="font-semibold">{r.first_name ?? "Customer"}</span>
              <span className="text-muted-foreground">{r.when}</span>
              {phone && <a className="link-line" href={`https://wa.me/${phone}?text=${encodeURIComponent(wish)}`} target="_blank" rel="noreferrer">WhatsApp wish</a>}
              {r.contact_email && <a className="link-line" href={`mailto:${r.contact_email}?subject=${encodeURIComponent("Happy birthday from Plants & Pure")}&body=${encodeURIComponent(wish)}`}>Email wish</a>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
