import type { ComponentPropsWithoutRef } from "react";
import { CopyButton } from "./copy-button";

export function CodeBlock(props: ComponentPropsWithoutRef<"pre">) {
  const codeEl = props.children as React.ReactElement<{ children?: string; className?: string }>;
  const raw =
    typeof codeEl?.props?.children === "string" ? codeEl.props.children : "";
  const title = (props as Record<string, unknown>)["data-title"] as string | undefined;

  return (
    <div className="group relative my-6">
      {title && (
        <div className="rounded-t-lg border border-b-0 border-border bg-muted px-4 py-2 font-mono text-xs text-muted-foreground">
          {title}
        </div>
      )}
      <pre
        className={`overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 text-sm leading-relaxed ${title ? "rounded-t-none" : ""}`}
        {...props}
      />
      {raw && <CopyButton text={raw} />}
    </div>
  );
}
