import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "./utils";

const tertiary = "omvra-button--tertiary";

// Looks and states live in src/styles/controls.css. Buttons hug their label.
const buttonVariants = cva("omvra-button", {
  variants: {
    variant: {
      default: "omvra-button--solid omvra-button--primary",
      primary: "omvra-button--solid omvra-button--primary",
      confirm: "omvra-button--solid omvra-button--confirm",
      destructive: "omvra-button--solid omvra-button--destructive",
      "destructive-subtle": "omvra-button--danger-subtle",
      outline: tertiary,
      tertiary,
      secondary: "omvra-button--secondary",
      ghost: "omvra-button--ghost",
      link: "omvra-button--link",
      create: "omvra-button--create",
    },
    size: {
      default: "",
      sm: "omvra-button--sm",
      lg: "omvra-button--lg",
      icon: "omvra-button--icon",
      "icon-sm": "omvra-button--icon-sm",
      round: "omvra-button--round",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
