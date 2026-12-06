import { BookOpen, ChefHat, Factory, House, MessageCircle, Newspaper, PackageSearch, type LucideIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { isStaffRole, myProfileQuery } from "@/lib/profile";

export type PrimaryDestination = {
  to: "/" | "/about" | "/recipes" | "/news-events" | "/operations" | "/track" | "/contact";
  label: string;
  icon: LucideIcon;
  exact?: boolean;
};

/**
 * The primary destinations, in reading order. Every navigation mode uses this list.
 * Shop is deliberately not here: it lives in the fixed "Shop now" button (ShopNowButton).
 */
export const PRIMARY_NAV: PrimaryDestination[] = [
  { to: "/", label: "Home", icon: House, exact: true },
  { to: "/about", label: "Our Story", icon: BookOpen },
  { to: "/recipes", label: "Recipes", icon: ChefHat },
  { to: "/news-events", label: "News & Events", icon: Newspaper },
  { to: "/operations", label: "Operations", icon: Factory },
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
