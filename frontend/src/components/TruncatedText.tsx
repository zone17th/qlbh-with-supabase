import type { ReactNode } from "react";

type TruncatedTextElement = "span" | "p" | "div" | "td";

type Props = {
  as?: TruncatedTextElement;
  children: ReactNode;
  className?: string;
  clampLines?: 1 | 2;
  tooltip?: string | number | null;
};

export function TruncatedText({
  as: Component = "span",
  children,
  className = "",
  clampLines = 1,
  tooltip,
}: Props) {
  const inferredTooltip =
    tooltip === undefined && (typeof children === "string" || typeof children === "number")
      ? String(children)
      : tooltip == null
        ? undefined
        : String(tooltip);

  const clampClass = clampLines === 2 ? "line-clamp-2" : "truncate";

  return (
    <Component className={`${clampClass} ${className}`.trim()} title={inferredTooltip}>
      {children}
    </Component>
  );
}
