import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { HortifrutLogo } from './HortifrutLogo';
import { Pattern } from './components/ui/v-skeleton-8';
import type { SkeletonLayout } from './components/ui/v-skeleton-8';

export function LoadingState({ label, layout = 'inspections', chrome = false, fullPage = false, headerAction }: { label: string; layout?: SkeletonLayout; chrome?: boolean; fullPage?: boolean; headerAction?: ReactNode }) {
 return <section className={`berry-loading-state${fullPage ? ' is-full-page' : ''}`} aria-busy="true">
  {fullPage && <header className="berry-loading-header"><div className="berry-loading-wordmark"><ShieldCheck size={25} strokeWidth={1.6} aria-hidden="true"/><div><span>berry<span>.</span></span><small>SAFETY WORKSPACE</small></div></div>{headerAction}<HortifrutLogo/></header>}
  <div className="berry-loading-content"><p className="berry-loading-status" role="status" aria-live="polite" aria-atomic="true">{label}</p><Pattern layout={layout} chrome={chrome}/></div>
 </section>;
}
