import type { ReactNode } from 'react';

export function HeroTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className="sdk-hero-title-row"><h1 className={className}>{children}</h1></div>;
}
