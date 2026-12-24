import * as React from "react";

import { cn } from "./utils";

function Input({
  className,
  density = "default",
  ...props
}: React.ComponentProps<"input"> & { density?: "default" | "sm" }) {
  return (
    <input
      data-slot="input"
      className={cn("omvra-field", density === "sm" && "omvra-field--sm", className)}
      {...props}
    />
  );
}

export { Input };
