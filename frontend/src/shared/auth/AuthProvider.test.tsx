import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Session, User } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "./AuthProvider";
import { useAuth } from "./useAuth";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
}));

const userServiceMocks = vi.hoisted(() => ({
  me: vi.fn(),
}));

vi.mock("./supabase", () => ({
  supabase: {
    auth: authMocks,
  },
}));

vi.mock("../../services/userService", () => ({
  userService: userServiceMocks,
}));

function makeSession(email = "admin@example.com"): Session {
  return {
    access_token: "token",
    refresh_token: "refresh",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: { id: "user-1", email } as User,
  };
}

function makeProfile(email = "admin@example.com") {
  return {
    id: "user-1",
    email,
    role: "admin",
    full_name: "Admin User",
    date_of_birth: null,
    permissions: {},
  };
}

function Probe() {
  const auth = useAuth();

  return (
    <div>
      <div data-testid="loading">{String(auth.isLoading)}</div>
      <div data-testid="email">{auth.user?.email ?? "none"}</div>
      <div data-testid="profile-email">{auth.profile?.email ?? "none"}</div>
      <button onClick={() => auth.login("admin@example.com", "secret")}>login</button>
      <button onClick={() => auth.register("new@example.com", "secret")}>register</button>
      <button onClick={() => auth.logout()}>logout</button>
    </div>
  );
}

describe("AuthProvider", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.getSession.mockResolvedValue({ data: { session: makeSession() }, error: null });
    authMocks.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    authMocks.signInWithPassword.mockResolvedValue({ data: { session: makeSession() }, error: null });
    authMocks.signOut.mockResolvedValue({ error: null });
    authMocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    userServiceMocks.me.mockResolvedValue(makeProfile());
  });

  it("restores the current Supabase session and profile", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("email")).toHaveTextContent("admin@example.com");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com");
    expect(userServiceMocks.me).toHaveBeenCalled();
  });

  it("calls Supabase login, register, and logout", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await user.click(screen.getByRole("button", { name: "login" }));
    await user.click(screen.getByRole("button", { name: "register" }));
    await user.click(screen.getByRole("button", { name: "logout" }));

    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({
      email: "admin@example.com",
      password: "secret",
    });
    expect(authMocks.signUp).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "secret",
    });
    expect(authMocks.signOut).toHaveBeenCalled();
  });
});
