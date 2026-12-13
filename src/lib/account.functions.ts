import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { loginEmail } from "./account-id";

const input = z.object({
  id: z.string().trim().max(160),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(1).max(160),
  location: z.string().trim().max(120).optional(),
  birthMonth: z.number().int().min(1).max(12).optional(),
  birthDay: z.number().int().min(1).max(31).optional(),
});

/** Creates an already-confirmed account (no verification step, by the owner's choice). */
export const registerAccount = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => input.parse(v))
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const failed = { ok: false as const, error: "We couldn't create your account. Please try again." };
    try {
      const { allow } = await import("./server/limit.server");
      if (!allow(getRequest(), "register", 5, 10 * 60_000)) return { ok: false, error: "Too many tries. Please wait a few minutes." };
      const email = loginEmail(data.id);
      if (!email) return { ok: false, error: "Enter a valid phone number or email." };
      const [first, ...rest] = data.fullName.split(/\s+/);
      const isPhone = !data.id.includes("@");
      const phone = isPhone ? data.id.trim() : null;
      const { getAdminClient } = await import("./server/payments.server");
      const sb = getAdminClient();
      const { data: made, error } = await sb.auth.admin.createUser({
        email,
        password: data.password,
        email_confirm: true,
        user_metadata: { first_name: first, last_name: rest.join(" "), phone },
      });
      if (error) return /already|registered|exists/i.test(error.message) ? { ok: false, error: "You already have an account. Sign in instead." } : failed;
      // The profile row already exists (database trigger). Saved in two steps so sign-up
      // still works if the birthday migration has not been run yet.
      const id = made.user.id;
      if (data.location) await sb.from("profiles").update({ delivery_area: data.location }).eq("id", id);
      const extra = { birth_month: data.birthMonth ?? null, birth_day: data.birthDay ?? null, contact_email: isPhone ? null : email };
      const { error: extraError } = await sb.from("profiles").update(extra).eq("id", id);
      if (extraError) console.error("birthday not saved", extraError.message);
      return { ok: true };
    } catch (err) {
      console.error("register failed", err);
      return failed;
    }
  });
