import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/lib/supabase";

export function SignOutButton() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const signOut = async () => {
    await getSupabase().auth.signOut({ scope: "local" });
    await navigate({ to: "/auth/sign-in" });
    qc.clear(); // nothing from this account stays behind on a shared device
  };
  return (
    <Button type="button" variant="outline" className="mt-3" onClick={signOut}>
      <LogOut className="h-4 w-4" /> Sign out
    </Button>
  );
}
