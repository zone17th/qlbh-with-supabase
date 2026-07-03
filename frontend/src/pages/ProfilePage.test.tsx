import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  profile: {
    id: "user-1",
    email: "admin@example.com",
    role: "admin",
    full_name: "Admin User",
    date_of_birth: "1990-03-15",
    permissions: {},
  },
  refreshProfile: vi.fn(),
}));

const userServiceMocks = vi.hoisted(() => ({
  updateMe: vi.fn(),
}));

const supabaseMocks = vi.hoisted(() => ({
  updateUser: vi.fn(),
}));

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => ({
    profile: authMocks.profile,
    refreshProfile: authMocks.refreshProfile,
  }),
}));

vi.mock("../services/userService", () => ({
  userService: userServiceMocks,
}));

vi.mock("../shared/auth/supabase", () => ({
  supabase: {
    auth: {
      updateUser: supabaseMocks.updateUser,
    },
  },
}));

import { calculateAge, ProfilePage } from "./ProfilePage";

beforeEach(() => {
  vi.clearAllMocks();
  userServiceMocks.updateMe.mockResolvedValue({});
  supabaseMocks.updateUser.mockResolvedValue({ error: null });
});

afterEach(() => {
  cleanup();
});

describe("calculateAge", () => {
  it("returns age when birthday already happened this year", () => {
    expect(calculateAge("1990-03-15", new Date("2026-07-03T00:00:00"))).toBe(36);
  });

  it("returns age before birthday this year", () => {
    expect(calculateAge("1990-12-15", new Date("2026-07-03T00:00:00"))).toBe(35);
  });
});

describe("ProfilePage", () => {
  it("saves profile and refreshes current profile", async () => {
    const user = userEvent.setup();
    render(<ProfilePage />);

    fireEvent.change(screen.getByLabelText("Họ và tên"), { target: { value: "Nguyễn An" } });
    fireEvent.change(screen.getByLabelText("Ngày sinh"), { target: { value: "1992-11-20" } });
    await user.click(screen.getByRole("button", { name: "Lưu hồ sơ" }));

    await waitFor(() =>
      expect(userServiceMocks.updateMe).toHaveBeenCalledWith({
        fullName: "Nguyễn An",
        dateOfBirth: "1992-11-20",
      }),
    );
    expect(authMocks.refreshProfile).toHaveBeenCalled();
  });

  it("shows password mismatch error without updating Supabase user", async () => {
    const user = userEvent.setup();
    render(<ProfilePage />);

    await user.type(screen.getByLabelText(/^Mật khẩu mới$/), "secret1");
    await user.type(screen.getByLabelText("Xác nhận mật khẩu mới"), "secret2");
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Xác nhận mật khẩu không khớp.");
    expect(supabaseMocks.updateUser).not.toHaveBeenCalled();
  });

  it("shows success and clears password inputs after password update", async () => {
    const user = userEvent.setup();
    render(<ProfilePage />);

    const passwordInput = screen.getByLabelText(/^Mật khẩu mới$/);
    const confirmInput = screen.getByLabelText("Xác nhận mật khẩu mới");
    await user.type(passwordInput, "secret1");
    await user.type(confirmInput, "secret1");
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Đã đổi mật khẩu.");
    expect(supabaseMocks.updateUser).toHaveBeenCalledWith({ password: "secret1" });
    expect(passwordInput).toHaveValue("");
    expect(confirmInput).toHaveValue("");
  });
});
