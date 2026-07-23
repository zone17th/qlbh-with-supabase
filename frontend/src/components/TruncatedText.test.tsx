import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TruncatedText } from "./TruncatedText";

describe("TruncatedText", () => {
  it("adds truncation styling and exposes the full value as a tooltip", () => {
    render(<TruncatedText>Ten san pham rat dai</TruncatedText>);

    const text = screen.getByText("Ten san pham rat dai");
    expect(text).toHaveClass("truncate");
    expect(text).toHaveAttribute("title", "Ten san pham rat dai");
  });

  it("uses an explicit tooltip when the rendered text is shortened", () => {
    render(<TruncatedText tooltip="mtruong.dev@gmail.com">mtruong...</TruncatedText>);

    expect(screen.getByText("mtruong...")).toHaveAttribute("title", "mtruong.dev@gmail.com");
  });
});
