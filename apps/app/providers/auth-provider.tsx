import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type JSX,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import type { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { setAccessToken } from "@/lib/api";
import {
  startGoogleOAuth as _startGoogleOAuth,
  extractSessionFromUrl,
} from "@/lib/oauth";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type AuthState = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  /** Email awaiting OTP verification (set after sendOtp succeeds). */
  pendingEmail: string | null;
};

type AuthActions = {
  /** Send a one-time code to the given email (works for new + existing users). */
  sendOtp: (email: string) => Promise<{ error: Error | null }>;
  /** Verify the one-time code and create a session. */
  verifyOtp: (
    email: string,
    token: string,
  ) => Promise<{ error: Error | null }>;
  /** Start the Google OAuth flow (opens browser, handles redirect). */
  startGoogleOAuth: () => Promise<{ error: Error | null }>;
  /** Clear pendingEmail (e.g. when user navigates back). */
  clearPendingEmail: () => void;
  signOut: () => Promise<void>;
};

type AuthContextValue = AuthState & AuthActions;

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export const AuthProvider = ({ children }: PropsWithChildren): JSX.Element => {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  // Bootstrap: restore persisted session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAccessToken(session?.access_token ?? null);
      setIsLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setAccessToken(session?.access_token ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Native deep-link listener: catch OAuth callback URLs that arrive via
  // the OS deep-link handler (fallback for when openAuthSessionAsync
  // doesn't return the URL itself).
  useEffect(() => {
    if (Platform.OS === "web") return;

    const handleUrl = ({ url }: { url: string }) => {
      if (!url.includes("auth/callback")) return;
      console.log("[AuthProvider] OAuth deep link received:", url);
      extractSessionFromUrl(url);
    };

    const sub = Linking.addEventListener("url", handleUrl);
    return () => sub.remove();
  }, []);

  // ---- actions ------------------------------------------------------------

  const sendOtp = useCallback(async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });

    if (error) {
      // "User already exists" is non-fatal for OTP — Supabase still sends
      // the code in most configurations. Only surface truly blocking errors.
      const isUserExists =
        error.message?.toLowerCase().includes("user already exists");
      if (!isUserExists) {
        return { error: error as Error | null };
      }
    }

    setPendingEmail(email);
    return { error: null };
  }, []);

  const verifyOtp = useCallback(async (email: string, token: string) => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });

    if (error) {
      return { error: error as Error | null };
    }

    // On success the onAuthStateChange listener updates the session
    // automatically. Clear pendingEmail since the flow is complete.
    setPendingEmail(null);
    return { error: null };
  }, []);

  const startGoogleOAuth = useCallback(
    () => _startGoogleOAuth(),
    [],
  );

  const clearPendingEmail = useCallback(() => {
    setPendingEmail(null);
  }, []);

  const signOut = useCallback(async () => {
    queryClient.clear();
    await supabase.auth.signOut();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isLoading,
        pendingEmail,
        sendOtp,
        verifyOtp,
        startGoogleOAuth,
        clearPendingEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (ctx === undefined) {
    throw new Error("useAuth must be used within an <AuthProvider>");
  }
  return ctx;
};
