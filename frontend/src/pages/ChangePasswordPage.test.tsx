import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  refreshProfile: vi.fn(),
}));

const userServiceMocks = vi.hoisted(() => ({
  changeMyPassword: vi.fn(),
  completePasswordSetup: vi.fn(),
}));

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => ({
    refreshProfile: authMocks.refreshProfile,
  }),
}));

vi.mock("../services/userService", () => ({
  userService: userServiceMocks,
}));

import { ChangePasswordPage } from "./ChangePasswordPage";

beforeEach(() => {
  vi.clearAllMocks();
  userServiceMocks.changeMyPassword.mockResolvedValue({});
  userServiceMocks.completePasswordSetup.mockResolvedValue({});
});

afterEach(() => cleanup());

describe("ChangePasswordPage", () => {
  it("changes password with the new password only", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/change-password"]}>
        <ChangePasswordPage />
      </MemoryRouter>,
    );

    expect(screen.queryByLabelText("Mật khẩu cũ")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Mật khẩu mới$/), "secret1");
    await user.type(screen.getByLabelText("Xác nhận mật khẩu mới"), "secret1");
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    await waitFor(() => expect(userServiceMocks.changeMyPassword).toHaveBeenCalledWith("secret1"));
    expect(authMocks.refreshProfile).toHaveBeenCalled();
  });

  it("changes password with a one-time setup token without using the logged-in session", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/change-password?token=setup-token"]}>
        <ChangePasswordPage />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/^Mật khẩu mới$/), "secret1");
    await user.type(screen.getByLabelText("Xác nhận mật khẩu mới"), "secret1");
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    await waitFor(() => expect(userServiceMocks.completePasswordSetup).toHaveBeenCalledWith("setup-token", "secret1"));
    expect(userServiceMocks.changeMyPassword).not.toHaveBeenCalled();
  });
});
