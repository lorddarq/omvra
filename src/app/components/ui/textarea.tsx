import * as React from "react";

import { cn } from "./utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn("omvra-field omvra-field--textarea", className)}
      {...props}
    />
  );
}

export { Textarea };
