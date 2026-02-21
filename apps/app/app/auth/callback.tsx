import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useURL } from "expo-linking";
import { useAuth } from "@/providers/auth-provider";
import { extractSessionFromUrl } from "@/lib/oauth";

/**
 * OAuth callback route — `/auth/callback`.
 *
 * **Web**: Supabase redirects here after Google sign-in.
 * `detectSessionInUrl: true` automatically picks up the tokens from the
 * URL hash and fires `onAuthStateChange` in AuthProvider.
 *
 * **Native (fallback)**: If the deep link fires (instead of
 * `openAuthSessionAsync` returning the URL), this screen extracts the
 * session tokens from the incoming URL.
 */
const OAuthCallbackScreen = () => {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const url = useURL();
  const extractionAttempted = useRef(false);

  // Native fallback: extract session from the deep-link URL
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!url || session || extractionAttempted.current) return;
    if (!url.includes("auth/callback")) return;

    extractionAttempted.current = true;
    console.log("[OAuth callback] Deep link received, extracting session…");

    extractSessionFromUrl(url).then(({ error }) => {
      if (error) {
        console.error("[OAuth callback] Extraction failed:", error.message);
      }
    });
  }, [url, session]);

  // Redirect once session is available (or back to sign-in on failure)
  useEffect(() => {
    if (isLoading) return;

    if (session) {
      console.log("[OAuth callback] Session found, navigating to app");
      router.replace("/(app)");
      return;
    }

    // On web, give Supabase a moment to parse the hash and fire
    // onAuthStateChange before giving up.
    const timer = setTimeout(() => {
      console.warn(
        "[OAuth callback] No session after timeout, returning to sign-in",
      );
      router.replace("/(auth)/sign-in");
    }, 3000);

    return () => clearTimeout(timer);
  }, [session, isLoading, router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#111" />
      <Text style={styles.text}>Completing sign-in…</Text>
    </View>
  );
};

export default OAuthCallbackScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  text: {
    marginTop: 16,
    fontSize: 16,
    color: "#555",
  },
});
