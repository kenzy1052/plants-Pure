import { BookOpen, House, MessageCircle, PackageSearch, ShoppingBag, type LucideIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { isStaffRole, myProfileQuery } from "@/lib/profile";

export type PrimaryDestination = {
  to: "/" | "/shop" | "/about" | "/track" | "/contact";
  label: string;
  icon: LucideIcon;
  exact?: boolean;
};

/** The five primary destinations, in reading order. Every navigation mode uses this list. */
export const PRIMARY_NAV: PrimaryDestination[] = [
  { to: "/", label: "Home", icon: House, exact: true },
  { to: "/shop", label: "Shop", icon: ShoppingBag },
  { to: "/about", label: "Our Story", icon: BookOpen },
  { to: "/track", label: "Track Order", icon: PackageSearch },
  { to: "/contact", label: "Contact", icon: MessageCircle },
];

/** Where the account icon leads: admin for staff, account when signed in, sign-in otherwise. */
export function useAccountTarget() {
  const { user } = useAuth();
  const me = useQuery(myProfileQuery(user?.id));
  const staff = isStaffRole(me.data?.role);
  return {
    to: (user ? (staff ? "/admin" : "/account") : "/auth/sign-in") as "/admin" | "/account" | "/auth/sign-in",
    label: user ? (staff ? "Admin" : "My account") : "Sign in",
  };
}
