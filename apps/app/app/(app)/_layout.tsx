import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/providers/auth-provider";

/**
 * App group layout — protected routes.
 * If the user has no session, redirect to sign-in.
 */
const AppLayout = () => {
  const { session, isLoading } = useAuth();

  if (isLoading) return null; // splash screen still visible

  if (!session) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  return <Stack />;
};

export default AppLayout;
