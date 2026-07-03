import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PasswordInput } from "./PasswordInput";

describe("PasswordInput", () => {
  it("toggles password visibility without changing the typed value", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <PasswordInput
        autoComplete="current-password"
        label="Mật khẩu"
        onChange={(event) => handleChange(event.target.value)}
        value="secret1"
      />,
    );

    const input = screen.getByLabelText("Mật khẩu");
    expect(input).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Hiện mật khẩu" }));
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("secret1");

    await user.click(screen.getByRole("button", { name: "Ẩn mật khẩu" }));
    expect(input).toHaveAttribute("type", "password");
  });
});
