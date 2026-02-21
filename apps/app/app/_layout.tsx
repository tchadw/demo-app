import { Slot } from "expo-router";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";

/**
 * Root layout — wraps the entire app in providers.
 *
 * Route protection is handled at the group level:
 *   (auth)/_layout.tsx redirects to (app) if signed in
 *   (app)/_layout.tsx  redirects to (auth) if signed out
 */
const RootLayout = () => {
  return (
    <QueryProvider>
      <AuthProvider>
        <Slot />
      </AuthProvider>
    </QueryProvider>
  );
};

export default RootLayout;
