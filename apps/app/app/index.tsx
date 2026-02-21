import { Redirect } from "expo-router";
import { useAuth } from "@/providers/auth-provider";

/**
 * Root index — redirects to the correct group based on auth state.
 */
const Index = () => {
  const { session, isLoading } = useAuth();

  if (isLoading) return null;

  if (session) {
    return <Redirect href="/(app)" />;
  }

  return <Redirect href="/(auth)/sign-in" />;
};

export default Index;
