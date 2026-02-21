import { useState, useEffect, useRef } from "react";
import {
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/providers/auth-provider";

const RESEND_COOLDOWN_SECONDS = 10;

/**
 * OTP code verification screen.
 *
 * Reads the `pendingEmail` from auth context (set when the code was sent)
 * and lets the user enter the OTP code. Includes a "Resend code"
 * action with a 10-second cooldown.
 */
const VerifyOtpScreen = () => {
  const { pendingEmail, verifyOtp, sendOtp, clearPendingEmail } = useAuth();
  const router = useRouter();

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // If user lands here without a pendingEmail, go back to sign-in.
  useEffect(() => {
    if (!pendingEmail) {
      router.replace("/(auth)/sign-in");
    }
  }, [pendingEmail, router]);

  // Manage the resend cooldown timer.
  useEffect(() => {
    if (resendCooldown <= 0) {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
      return;
    }

    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [resendCooldown]);

  const handleVerify = async (): Promise<void> => {
    if (!pendingEmail) return;
    if (!code.trim()) {
      setError("Please enter the code from your email.");
      return;
    }

    setError("");
    setLoading(true);

    const { error } = await verifyOtp(pendingEmail, code);

    if (error) {
      setError("Invalid or expired code. Please try again.");
      setLoading(false);
      return;
    }

    // On success, onAuthStateChange fires -> session updates -> redirect to (app).
    setLoading(false);
  };

  const handleResend = async (): Promise<void> => {
    if (!pendingEmail || resendCooldown > 0) return;

    setError("");
    const { error } = await sendOtp(pendingEmail);

    if (error) {
      setError("Unable to resend code. Please try again.");
      return;
    }

    setResendCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const handleBack = (): void => {
    clearPendingEmail();
    router.replace("/(auth)/sign-in");
  };

  if (!pendingEmail) return null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.title}>Enter Code</Text>
      <Text style={styles.subtitle}>
        We sent a verification code to{" "}
        <Text style={styles.emailHighlight}>{pendingEmail}</Text>.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Enter code"
        keyboardType="number-pad"
        autoFocus
        value={code}
        onChangeText={setCode}
        editable={!loading}
      />

      {!!error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleVerify}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Verify</Text>
        )}
      </Pressable>

      <View style={styles.footer}>
        <Pressable
          onPress={handleResend}
          disabled={resendCooldown > 0}
          style={styles.secondaryAction}
        >
          <Text
            style={[
              styles.secondaryText,
              resendCooldown > 0 && styles.secondaryTextDisabled,
            ]}
          >
            {resendCooldown > 0
              ? `Resend code (${resendCooldown}s)`
              : "Resend code"}
          </Text>
        </Pressable>

        <Pressable onPress={handleBack} style={styles.secondaryAction}>
          <Text style={styles.backText}>Use a different email</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
};

export default VerifyOtpScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    color: "#555",
    marginBottom: 32,
    textAlign: "center",
  },
  emailHighlight: {
    fontWeight: "600",
    color: "#111",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 14,
    marginBottom: 12,
    fontSize: 20,
    textAlign: "center",
    letterSpacing: 8,
  },
  button: {
    backgroundColor: "#111",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  error: { color: "#d32f2f", marginBottom: 8, textAlign: "center" },
  footer: {
    alignItems: "center",
    marginTop: 24,
    gap: 12,
  },
  secondaryAction: {
    padding: 8,
  },
  secondaryText: {
    color: "#111",
    fontSize: 14,
    fontWeight: "600",
  },
  secondaryTextDisabled: {
    color: "#999",
  },
  backText: {
    color: "#555",
    fontSize: 14,
  },
});
