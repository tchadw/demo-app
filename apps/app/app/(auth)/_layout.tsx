import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/providers/auth-provider";

/**
 * Auth group layout — shown only when the user is NOT signed in.
 * If the user already has a session, redirect to the main app.
 */
const AuthLayout = () => {
  const { session, isLoading } = useAuth();

  if (isLoading) return null; // splash screen still visible

  if (session) {
    return <Redirect href="/(app)" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade" }} />
  );
};

export default AuthLayout;
