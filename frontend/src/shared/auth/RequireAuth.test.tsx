import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RequireAuth } from "./RequireAuth";

const authState = vi.hoisted(() => ({
  isLoading: false,
  user: null as { email?: string } | null,
}));

vi.mock("./useAuth", () => ({
  useAuth: () => authState,
}));

function LoginProbe() {
  const location = useLocation();
  const from = (location.state as { from?: Location } | null)?.from?.pathname ?? "none";

  return <div>Login Page from {from}</div>;
}

function Harness() {
  return (
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route element={<LoginProbe />} path="/login" />
        <Route
          element={
            <RequireAuth>
              <div>Secret Dashboard</div>
            </RequireAuth>
          }
          path="/dashboard"
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("RequireAuth", () => {
  beforeEach(() => {
    authState.isLoading = false;
    authState.user = null;
  });

  it("redirects unauthenticated users to login with the current location", () => {
    render(<Harness />);

    expect(screen.getByText("Login Page from /dashboard")).toBeInTheDocument();
  });

  it("renders children for authenticated users", () => {
    authState.user = { email: "admin@example.com" };

    render(<Harness />);

    expect(screen.getByText("Secret Dashboard")).toBeInTheDocument();
  });
});
