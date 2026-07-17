import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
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
    must_change_password: false,
    permissions: {},
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function Probe() {
  const auth = useAuth();

  return (
    <div>
      <div data-testid="loading">{String(auth.isLoading)}</div>
      <div data-testid="email">{auth.user?.email ?? "none"}</div>
      <div data-testid="profile-email">{auth.profile?.email ?? "none"}</div>
      <button onClick={() => auth.login("admin@example.com", "secret")}>login</button>
      <button onClick={() => auth.logout()}>logout</button>
      <button onClick={() => auth.refreshProfile()}>refresh</button>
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

  it("does not expose restored session before profile loads", async () => {
    const restore = deferred<ReturnType<typeof makeProfile>>();
    userServiceMocks.me.mockReturnValueOnce(restore.promise);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(userServiceMocks.me).toHaveBeenCalled());
    expect(screen.getByTestId("loading")).toHaveTextContent("true");
    expect(screen.getByTestId("email")).toHaveTextContent("none");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("none");

    await act(async () => {
      restore.resolve(makeProfile());
      await restore.promise;
    });

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("email")).toHaveTextContent("admin@example.com");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com");
  });

  it("signs out and clears restored session when profile loading fails", async () => {
    userServiceMocks.me.mockRejectedValueOnce(new Error("profile failed"));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("email")).toHaveTextContent("none");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("none");
    expect(authMocks.signOut).toHaveBeenCalled();
  });

  it("does not let a slow refresh overwrite profile after logout", async () => {
    const user = userEvent.setup();
    const refresh = deferred<ReturnType<typeof makeProfile>>();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com"));
    userServiceMocks.me.mockReturnValueOnce(refresh.promise);

    await user.click(screen.getByRole("button", { name: "refresh" }));
    await user.click(screen.getByRole("button", { name: "logout" }));
    await act(async () => {
      refresh.resolve(makeProfile("stale@example.com"));
      await refresh.promise;
    });

    expect(screen.getByTestId("email")).toHaveTextContent("none");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("none");
  });

  it("keeps profile loaded when Supabase emits USER_UPDATED for the same user", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com"));
    expect(userServiceMocks.me).toHaveBeenCalledTimes(1);

    const callback = authMocks.onAuthStateChange.mock.calls[0][0];
    await act(async () => {
      callback("USER_UPDATED", makeSession("updated@example.com"));
    });

    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("email")).toHaveTextContent("updated@example.com");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com");
    expect(userServiceMocks.me).toHaveBeenCalledTimes(1);
  });

  it("keeps the current user visible while refreshing the same session", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com"));

    const refresh = deferred<ReturnType<typeof makeProfile>>();
    userServiceMocks.me.mockReturnValueOnce(refresh.promise);
    const callback = authMocks.onAuthStateChange.mock.calls[0][0];

    await act(async () => {
      callback("TOKEN_REFRESHED", makeSession("admin@example.com"));
    });

    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("email")).toHaveTextContent("admin@example.com");
    expect(screen.getByTestId("profile-email")).toHaveTextContent("admin@example.com");

    await act(async () => {
      refresh.resolve(makeProfile("admin@example.com"));
      await refresh.promise;
    });

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
  });

  it("calls Supabase login and logout", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await user.click(screen.getByRole("button", { name: "login" }));
    await user.click(screen.getByRole("button", { name: "logout" }));

    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({
      email: "admin@example.com",
      password: "secret",
    });
    expect(authMocks.signOut).toHaveBeenCalled();
  });
});
