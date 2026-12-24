import * as React from "react";

import { cn } from "./utils";

// A native checkbox, for labels that wrap it and code that reads event.target.checked.
function NativeCheckbox({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      className={cn("omvra-checkbox", className)}
      {...props}
      data-slot="native-checkbox"
      type="checkbox"
    />
  );
}

export { NativeCheckbox };
