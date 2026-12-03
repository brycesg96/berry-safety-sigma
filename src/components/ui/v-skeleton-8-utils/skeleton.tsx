import type { HTMLAttributes } from 'react';

/** Decorative placeholder. Motion is shared by the containing pattern. */
export function Skeleton({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`berry-skeleton-block ${className}`} {...props}/>;
}
