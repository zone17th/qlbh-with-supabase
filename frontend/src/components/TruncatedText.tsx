import type { ReactNode } from "react";

type TruncatedTextElement = "span" | "p" | "div" | "td";

type Props = {
  as?: TruncatedTextElement;
  children: ReactNode;
  className?: string;
  tooltip?: string | number | null;
};

export function TruncatedText({
  as: Component = "span",
  children,
  className = "",
  tooltip,
}: Props) {
  const inferredTooltip =
    tooltip === undefined && (typeof children === "string" || typeof children === "number")
      ? String(children)
      : tooltip == null
        ? undefined
        : String(tooltip);

  return (
    <Component className={`truncate ${className}`.trim()} title={inferredTooltip}>
      {children}
    </Component>
  );
}
