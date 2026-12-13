import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { AuthShell, authInput, FormMessage, GoogleButton, OrDivider, PasswordInput } from "@/components/site/AuthShell";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/lib/supabase";
import { safeNext } from "@/lib/auth";
import { loginEmail } from "@/lib/account-id";
import { registerAccount } from "@/lib/account.functions";
import { BirthdayFields } from "@/components/account/BirthdayFields";

export const Route = createFileRoute("/auth/sign-up")({
  validateSearch: (s) => z.object({ next: z.string().max(200).optional().catch(undefined) }).parse(s),
  head: () => ({
    meta: [
      { title: "Create an account | Plants & Pure" },
      { name: "description", content: "Create a Plants & Pure account to track orders and save your delivery details." },
      { property: "og:title", content: "Create an account — Plants & Pure" },
      { property: "og:description", content: "Join Plants & Pure." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SignUp,
});

function SignUp() {
  const { next } = Route.useSearch();
  const [method, setMethod] = useState<"phone" | "email">("phone");
  const [f, setF] = useState({ id: "", password: "", fullName: "", location: "", day: "", month: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const email = loginEmail(f.id);
    if (!email || f.id.includes("@") !== (method === "email")) return setError(method === "phone" ? "Enter a valid phone number, e.g. 024 123 4567." : "Enter a valid email address.");
    if (f.password.length < 8) return setError("Use at least 8 characters for your password.");
    if (!f.fullName.trim()) return setError("Please enter your name.");
    if (!f.day !== !f.month) return setError("Pick both the day and the month, or leave both empty.");
    setLoading(true);
    try {
      const res = await registerAccount({ data: { id: f.id, password: f.password, fullName: f.fullName, location: f.location || undefined, birthDay: Number(f.day) || undefined, birthMonth: Number(f.month) || undefined } });
      if (!res.ok) return setError(res.error);
      const { error } = await getSupabase().auth.signInWithPassword({ email, password: f.password });
      if (error) return setError("Your account is ready. Please sign in.");
      window.location.assign(safeNext(next));
    } catch {
      setError("We couldn't create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const field = (label: string, k: "id" | "fullName" | "location", type: string, auto: string) => (
    <label className="block">
      <span className="type-label text-muted-foreground">{label}</span>
      <input className={`${authInput} mt-2`} type={type} autoComplete={auto} value={f[k]} onChange={set(k)} />
    </label>
  );

  return (
    <AuthShell eyebrow="Account" title="Create your account" subtitle="Just a few details. No codes or verification.">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2">
          {(["phone", "email"] as const).map((m) => (
            <Button key={m} type="button" variant={method === m ? "default" : "outline"} aria-pressed={method === m} onClick={() => { setMethod(m); setError(null); setF((s) => ({ ...s, id: "" })); }}>
              {m === "phone" ? "Use phone" : "Use email"}
            </Button>
          ))}
        </div>
        <form onSubmit={submit} noValidate className="space-y-5">
          {method === "phone" ? field("Phone number", "id", "tel", "tel") : field("Email", "id", "email", "email")}
          <label className="block">
            <span className="type-label text-muted-foreground">Password</span>
            <div className="mt-2"><PasswordInput autoComplete="new-password" value={f.password} onChange={set("password")} /></div>
            <span className="type-small mt-1.5 block text-muted-foreground">At least 8 characters.</span>
          </label>
          {field("Full name", "fullName", "text", "name")}
          {field("Location (optional)", "location", "text", "address-level2")}
          <BirthdayFields day={f.day} month={f.month} onChange={(day, month) => setF((s) => ({ ...s, day, month }))} />
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading && <Loader2 className="animate-spin" />} Create account
          </Button>
        </form>
        <OrDivider />
        <GoogleButton next={next} label="Sign up with Google" />
        <p className="type-small text-center text-muted-foreground">
          Already have an account?{" "}
          <Link to="/auth/sign-in" search={{ next }} className="link-line text-foreground">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
