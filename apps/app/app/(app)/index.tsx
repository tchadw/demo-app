import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useAuth } from "@/providers/auth-provider";
import { useMe } from "@/hooks/use-me";

const HomeScreen = () => {
  const { signOut } = useAuth();
  const { data: profile, isLoading, error, refetch } = useMe();

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Home</Text>

      {isLoading && <ActivityIndicator size="large" style={styles.loader} />}

      {error && (
        <View style={styles.card}>
          <Text style={styles.errorTitle}>Error fetching /api/me</Text>
          <Text style={styles.errorBody}>{error.message}</Text>
          <Pressable style={styles.retryButton} onPress={() => refetch()}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {profile && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>GET /api/me</Text>
          <Text style={styles.json}>
            {JSON.stringify(profile, null, 2)}
          </Text>
        </View>
      )}

      <Pressable style={styles.button} onPress={signOut}>
        <Text style={styles.buttonText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 48,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 24,
  },
  loader: {
    marginVertical: 24,
  },
  card: {
    width: "100%",
    backgroundColor: "#f5f5f5",
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  json: {
    fontFamily: "monospace",
    fontSize: 13,
    color: "#222",
    lineHeight: 20,
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#d32f2f",
    marginBottom: 4,
  },
  errorBody: {
    fontSize: 13,
    color: "#d32f2f",
    marginBottom: 12,
  },
  retryButton: {
    backgroundColor: "#d32f2f",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  retryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  button: {
    backgroundColor: "#111",
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 8,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
