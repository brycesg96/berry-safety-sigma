import { Brand } from './components';
import { HortifrutLogo } from './HortifrutLogo';
import { Pattern } from './components/ui/v-skeleton-8';
import type { SkeletonLayout } from './components/ui/v-skeleton-8';

export function LoadingState({ label, layout = 'inspections', chrome = false, fullPage = false }: { label: string; layout?: SkeletonLayout; chrome?: boolean; fullPage?: boolean }) {
 return <section className={`berry-loading-state${fullPage ? ' is-full-page' : ''}`} aria-busy="true">
  {fullPage && <header className="berry-loading-header"><Brand dark/><HortifrutLogo/></header>}
  <div className="berry-loading-content"><p className="berry-loading-status" role="status" aria-live="polite" aria-atomic="true">{label}</p><Pattern layout={layout} chrome={chrome}/></div>
 </section>;
}
