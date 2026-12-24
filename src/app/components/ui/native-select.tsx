import * as React from "react";

import { cn } from "./utils";

// The browser's own select, for long or simple lists inside forms. Same look as SelectTrigger.
function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn("omvra-field omvra-field--select", className)}
      {...props}
    />
  );
}

export { NativeSelect };
