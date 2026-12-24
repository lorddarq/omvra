import * as React from "react";

import { MagnifierIcon } from "../icons/MagnifierIcon";
import { cn } from "./utils";

function SearchInput({ className, wrapperClassName, ...props }: Omit<React.ComponentProps<"input">, "type"> & { wrapperClassName?: string }) {
  return (
    <span className={cn("relative block min-w-0", wrapperClassName)}>
      <MagnifierIcon className="pointer-events-none absolute left-1.5 top-1/2 size-4 -translate-y-1/2 text-[var(--omvra-color-icon-muted)]" />
      {/* Last, because a tooltip trigger passes type="button" to its child. */}
      <input className={cn("omvra-field omvra-field--search", className)} {...props} data-slot="input" type="search" />
    </span>
  );
}

export { SearchInput };
