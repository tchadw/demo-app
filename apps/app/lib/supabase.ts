import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// ---------------------------------------------------------------------------
// Secure token storage adapter
// On native we use expo-secure-store; on web we fall back to localStorage.
// ---------------------------------------------------------------------------
/**
 * Check at call-time whether a usable localStorage exists.
 * Node.js v22+ exposes a `localStorage` global when started with
 * --localstorage-file, but Expo's SSR passes no valid path so the
 * object exists yet its methods are broken.  We therefore verify
 * that `getItem` is actually callable.
 */
const canUseLocalStorage = (): boolean => {
  try {
    return (
      typeof localStorage !== "undefined" &&
      typeof localStorage.getItem === "function"
    );
  } catch {
    return false;
  }
};

const ExpoSecureStoreAdapter = {
  getItem: (key: string): string | null => {
    if (Platform.OS === "web") {
      return canUseLocalStorage() ? localStorage.getItem(key) : null;
    }
    return SecureStore.getItem(key);
  },
  setItem: (key: string, value: string): void => {
    if (Platform.OS === "web") {
      if (canUseLocalStorage()) localStorage.setItem(key, value);
      return;
    }
    SecureStore.setItem(key, value);
  },
  removeItem: (key: string): void => {
    if (Platform.OS === "web") {
      if (canUseLocalStorage()) localStorage.removeItem(key);
      return;
    }
    SecureStore.deleteItemAsync(key);
  },
};

// ---------------------------------------------------------------------------
// Supabase client — used for authentication ONLY.
// All application data goes through the Django API (see lib/api.ts).
// ---------------------------------------------------------------------------

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    // On web, let Supabase auto-detect OAuth tokens in the URL hash after
    // redirect. On native, we handle the redirect URL manually via
    // WebBrowser.openAuthSessionAsync in lib/oauth.ts.
    detectSessionInUrl: Platform.OS === "web",
  },
});
