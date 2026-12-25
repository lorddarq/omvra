import { X } from "lucide-react";
import { Toaster as Sonner, ToasterProps } from "sonner";

const dot = <span className="omvra-toast-dot" aria-hidden="true" />;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      position="bottom-right"
      // Above the row of buttons at the bottom of a view, such as Accept in Notifications.
      offset={{ bottom: 72 }}
      mobileOffset={{ bottom: 72 }}
      theme="light"
      className="toaster group"
      icons={{ success: dot, error: dot, warning: dot, info: dot, close: <X size={16} strokeWidth={1.5} aria-hidden="true" /> }}
      style={
        {
          "--normal-bg": "var(--omvra-color-surface-default)",
          "--normal-text": "var(--omvra-color-text-primary)",
          "--normal-border": "var(--omvra-color-border-default)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
