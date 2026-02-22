import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";

export type Account = {
  id: string;
  workspace_id: string;
  email: string | null;
  account_type: "staff" | "customer";
  staff_role: "owner" | "admin" | "staff" | null;
  membership_tier: "free" | "premium" | null;
  premium_expires_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

/**
 * Fetches the authenticated user's account from ``GET /api/me``.
 *
 * Only enabled when a Supabase session exists so we don't fire
 * unauthenticated requests.
 */
export const useMe = (): UseQueryResult<Account> => {
  const { session } = useAuth();

  return useQuery<Account>({
    queryKey: ["me"],
    queryFn: async ({ signal }) => {
      const res = await api.get("/api/me", { signal });
      if (!res.ok) {
        throw new Error(`GET /api/me failed: ${res.status}`);
      }
      return res.json();
    },
    enabled: !!session,
  });
};
