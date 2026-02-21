// ---------------------------------------------------------------------------
// Global mocks shared across all test files
// ---------------------------------------------------------------------------

// Supabase client — every auth method is a jest.fn() so individual tests can
// configure return values via mockResolvedValueOnce / mockRejectedValueOnce.
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      signInWithOtp: jest.fn(),
      verifyOtp: jest.fn(),
      signOut: jest.fn(),
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
  },
}));

// api module — we only need to stub setAccessToken
jest.mock("@/lib/api", () => ({
  setAccessToken: jest.fn(),
}));
