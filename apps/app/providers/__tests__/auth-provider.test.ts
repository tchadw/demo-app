/**
 * Tests for the passwordless OTP auth flow exposed by AuthProvider.
 *
 * Supabase is fully mocked (see jest.setup.ts) so no network calls are made.
 * We render the hook inside the provider and exercise each action.
 */

import { renderHook, act } from "@testing-library/react-native";
import type { PropsWithChildren, JSX } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "../auth-provider";
import { supabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Typed references to the mocked Supabase auth methods
// ---------------------------------------------------------------------------

const mockSignInWithOtp = supabase.auth.signInWithOtp as jest.Mock;
const mockVerifyOtp = supabase.auth.verifyOtp as jest.Mock;
const mockGetSession = supabase.auth.getSession as jest.Mock;
const mockOnAuthStateChange =
  supabase.auth.onAuthStateChange as jest.Mock;

// ---------------------------------------------------------------------------
// Helper — render useAuth inside the AuthProvider wrapper
// ---------------------------------------------------------------------------

const renderAuthHook = () => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren): JSX.Element =>
    QueryClientProvider({
      client: queryClient,
      children: AuthProvider({ children }),
    }) as JSX.Element;

  return renderHook(() => useAuth(), { wrapper });
};

// ---------------------------------------------------------------------------
// Ensure the bootstrap mocks the AuthProvider useEffect relies on are
// always in place, even after jest.clearAllMocks() runs between tests.
// ---------------------------------------------------------------------------

beforeEach(() => {
  mockGetSession.mockResolvedValue({ data: { session: null } });
  mockOnAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: jest.fn() } },
  });
});

afterEach(() => jest.clearAllMocks());

// ---------------------------------------------------------------------------
// sendOtp
// ---------------------------------------------------------------------------

describe("sendOtp", () => {
  it("sends OTP and sets pendingEmail on success", async () => {
    mockSignInWithOtp.mockResolvedValueOnce({
      data: { messageId: "msg-123" },
      error: null,
    });

    const { result } = renderAuthHook();

    let response: { error: Error | null } | undefined;
    await act(async () => {
      response = await result.current.sendOtp("user@example.com");
    });

    expect(response?.error).toBeNull();
    expect(result.current.pendingEmail).toBe("user@example.com");
    expect(mockSignInWithOtp).toHaveBeenCalledWith({
      email: "user@example.com",
      options: { shouldCreateUser: true },
    });
  });

  it("treats 'user already exists' as non-fatal and still sets pendingEmail", async () => {
    mockSignInWithOtp.mockResolvedValueOnce({
      data: null,
      error: new Error("User already exists"),
    });

    const { result } = renderAuthHook();

    let response: { error: Error | null } | undefined;
    await act(async () => {
      response = await result.current.sendOtp("existing@example.com");
    });

    // Should NOT surface error to caller
    expect(response?.error).toBeNull();
    expect(result.current.pendingEmail).toBe("existing@example.com");
  });

  it("returns a real error when OTP send fails for other reasons", async () => {
    mockSignInWithOtp.mockResolvedValueOnce({
      data: null,
      error: new Error("Rate limit exceeded"),
    });

    const { result } = renderAuthHook();

    let response: { error: Error | null } | undefined;
    await act(async () => {
      response = await result.current.sendOtp("any@example.com");
    });

    expect(response?.error).toBeInstanceOf(Error);
    expect(response?.error?.message).toBe("Rate limit exceeded");
    // pendingEmail should NOT be set on real errors
    expect(result.current.pendingEmail).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// verifyOtp
// ---------------------------------------------------------------------------

describe("verifyOtp", () => {
  it("returns no error on successful verification", async () => {
    mockVerifyOtp.mockResolvedValueOnce({
      data: {
        user: { id: "user-uuid" },
        session: { access_token: "tok" },
      },
      error: null,
    });

    const { result } = renderAuthHook();

    let response: { error: Error | null } | undefined;
    await act(async () => {
      response = await result.current.verifyOtp(
        "user@example.com",
        "123456",
      );
    });

    expect(response?.error).toBeNull();
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: "user@example.com",
      token: "123456",
      type: "email",
    });
  });

  it("returns an error for invalid/expired code", async () => {
    mockVerifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: new Error("Token has expired or is invalid"),
    });

    const { result } = renderAuthHook();

    let response: { error: Error | null } | undefined;
    await act(async () => {
      response = await result.current.verifyOtp(
        "user@example.com",
        "000000",
      );
    });

    expect(response?.error).toBeInstanceOf(Error);
    expect(response?.error?.message).toBe(
      "Token has expired or is invalid",
    );
  });
});

// ---------------------------------------------------------------------------
// clearPendingEmail
// ---------------------------------------------------------------------------

describe("clearPendingEmail", () => {
  it("resets pendingEmail to null", async () => {
    mockSignInWithOtp.mockResolvedValueOnce({
      data: { messageId: "msg-123" },
      error: null,
    });

    const { result } = renderAuthHook();

    await act(async () => {
      await result.current.sendOtp("user@example.com");
    });
    expect(result.current.pendingEmail).toBe("user@example.com");

    act(() => {
      result.current.clearPendingEmail();
    });
    expect(result.current.pendingEmail).toBeNull();
  });
});
