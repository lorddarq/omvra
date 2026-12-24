import { Button } from './ui/button';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';

interface DeferredSurfaceProps {
  load: () => Promise<{ default: ComponentType<any> }>;
  componentProps: any;
  fallback: ReactNode;
  errorLabel: string;
}

export function DeferredSurface({ load, componentProps, fallback, errorLabel }: DeferredSurfaceProps) {
  const [Component, setComponent] = useState<ComponentType<any> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    void load().then(module => {
      if (active) setComponent(() => module.default);
    }).catch(loadError => {
      if (active) setError(loadError);
    });
    return () => { active = false; };
  }, [attempt, load]);

  if (error) {
    return (
      <div className="flex items-center justify-center p-6" role="alert">
        <div className="omvra-notice omvra-tone-danger max-w-sm">
          <p>{errorLabel} could not be loaded.</p>
          <Button variant="tertiary" size="sm" className="mt-3" type="button" onClick={() => setAttempt(value => value + 1)}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (!Component) return <>{fallback}</>;
  return <Component {...componentProps} />;
}
