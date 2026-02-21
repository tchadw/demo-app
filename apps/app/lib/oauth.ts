import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { makeRedirectUri } from "expo-auth-session";
import Constants from "expo-constants";
import { supabase } from "@/lib/supabase";

type OAuthResult = { error: Error | null };

const isExpoGo = Constants.appOwnership === "expo";

/**
 * Kick off the Google OAuth flow via Supabase.
 *
 * - **Web**: redirects the current window to the Supabase OAuth URL.
 *   After Google authenticates, Supabase redirects back to
 *   `/auth/callback` where `detectSessionInUrl` picks up the tokens.
 *
 * - **Native**: opens an in-app auth browser (SFAuthenticationSession /
 *   Custom Tabs) and exchanges the returned URL for a Supabase session.
 *   Requires a **dev build** — Expo Go cannot register the custom scheme.
 */
export const startGoogleOAuth = async (): Promise<OAuthResult> => {
  if (Platform.OS !== "web" && isExpoGo) {
    console.warn(
      "[OAuth] Running in Expo Go — Google OAuth requires a dev build.\n" +
        "Run: npx expo run:ios  (or run:android)",
    );
  }

  const redirectTo =
    Platform.OS === "web"
      ? `${window.location.origin}/auth/callback`
      : makeRedirectUri({ path: "auth/callback" });

  console.log("[OAuth] Starting Google sign-in");
  console.log("[OAuth] redirectTo:", redirectTo);
  console.log(
    "[OAuth] ⬆ This URL must be in Supabase → Auth → URL Configuration → Redirect URLs",
  );

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    console.error("[OAuth] Failed to get OAuth URL:", error);
    return { error: error ?? new Error("No OAuth URL returned") };
  }

  console.log("[OAuth] OAuth URL obtained, opening browser…");

  if (Platform.OS === "web") {
    window.location.href = data.url;
    return { error: null };
  }

  // ---- Native: open auth browser and handle redirect ----

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  console.log("[OAuth] Auth browser result:", result.type);

  if (result.type !== "success" || !("url" in result)) {
    return { error: null }; // user cancelled — not an error
  }

  return extractSessionFromUrl(result.url);
};

// ---------------------------------------------------------------------------
// Session extraction — exported so the /auth/callback route can reuse it
// as a fallback when the deep link fires instead of openAuthSessionAsync.
// ---------------------------------------------------------------------------

/**
 * Parse a redirect URL and establish a Supabase session.
 * Handles both implicit-grant (tokens in hash) and PKCE (code in query).
 */
export const extractSessionFromUrl = async (
  url: string,
): Promise<OAuthResult> => {
  console.log("[OAuth] Extracting session from redirect URL…");

  // Implicit flow — tokens in the URL hash fragment
  const hashIndex = url.indexOf("#");
  if (hashIndex !== -1) {
    const params = new URLSearchParams(url.substring(hashIndex + 1));

    const errorParam = params.get("error");
    if (errorParam) {
      const description = params.get("error_description") ?? errorParam;
      console.error("[OAuth] Provider error:", description);
      return { error: new Error(description) };
    }

    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");

    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        console.error("[OAuth] setSession failed:", error);
        return { error };
      }
      console.log("[OAuth] Session established via implicit grant");
      return { error: null };
    }
  }

  // PKCE flow — authorization code in query string
  const qIndex = url.indexOf("?");
  if (qIndex !== -1) {
    const params = new URLSearchParams(url.substring(qIndex + 1));
    const code = params.get("code");

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error("[OAuth] exchangeCodeForSession failed:", error);
        return { error };
      }
      console.log("[OAuth] Session established via PKCE code exchange");
      return { error: null };
    }
  }

  console.error("[OAuth] Redirect URL contained no usable tokens or code");
  return { error: new Error("No tokens or code found in OAuth redirect") };
};
