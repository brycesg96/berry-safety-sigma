import { Brand } from '../../components';
import { Skeleton } from './v-skeleton-8-utils/skeleton';
import './v-skeleton-8.css';

export type SkeletonLayout = 'inspections' | 'editor' | 'access' | 'hub' | 'documents';
const widths = [72, 54, 64, 48, 58];
function Lines({ wide = false }: { wide?: boolean }) {
  return <div className="berry-skeleton-lines"><Skeleton style={{ width: wide ? '82%' : '60%' }}/><Skeleton style={{ width: wide ? '64%' : '42%' }}/></div>;
}
function Fields() {
  return <div className="berry-skeleton-fields">{widths.slice(0, 4).map((width, index) => <div className="berry-skeleton-field" key={index}><Skeleton className="berry-skeleton-label" style={{ width: `${width}%` }}/><Skeleton className="berry-skeleton-input"/></div>)}</div>;
}
function Heading() {
  return <div className="berry-skeleton-heading"><div><Skeleton className="berry-skeleton-eyebrow"/><Skeleton className="berry-skeleton-title"/><Skeleton className="berry-skeleton-subtitle"/></div><Skeleton className="berry-skeleton-action"/></div>;
}
function List({ documents = false }: { documents?: boolean }) {
  return <><Heading/>{!documents && <div className="berry-skeleton-stats">{widths.map((_, index) => <div key={index}><Skeleton className="berry-skeleton-stat-icon"/><Lines/></div>)}</div>}
    <div className="berry-skeleton-surface"><div className="berry-skeleton-toolbar"><Skeleton className="berry-skeleton-search"/><Skeleton className="berry-skeleton-filter"/></div><div className="berry-skeleton-rows">{widths.slice(0, 3).map((_, index) => <div className="berry-skeleton-row" key={index}><Skeleton className={documents ? 'berry-skeleton-avatar' : 'berry-skeleton-row-icon'}/><Lines wide/><Skeleton className="berry-skeleton-badge"/></div>)}</div></div>
  </>;
}
function Editor() {
  return <><Heading/><div className="berry-skeleton-wizard">{widths.map((width, index) => <div key={index}><Skeleton className="berry-skeleton-avatar"/><Skeleton style={{ width: `${width}%` }}/></div>)}</div><div className="berry-skeleton-surface berry-skeleton-form"><Lines/><Fields/><Skeleton className="berry-skeleton-textarea"/><div className="berry-skeleton-form-actions"><Skeleton className="berry-skeleton-action"/></div></div></>;
}
function Hub() {
  return <><div className="berry-skeleton-hub-hero"><Skeleton className="berry-skeleton-eyebrow"/><Skeleton className="berry-skeleton-title"/><Lines wide/></div><div className="berry-skeleton-modules">{[0, 1].map(index => <div className="berry-skeleton-surface berry-skeleton-module" key={index}><Skeleton className="berry-skeleton-module-icon"/><Lines wide/><Skeleton className="berry-skeleton-module-action"/></div>)}</div></>;
}
function Access() {
  return <div className="berry-skeleton-access"><div className="berry-skeleton-welcome"><Skeleton className="berry-skeleton-eyebrow"/><div className="berry-skeleton-headline"><Skeleton/><Skeleton/></div><Lines wide/><div className="berry-skeleton-home-modules">{[0, 1].map(index => <div className="berry-skeleton-surface berry-skeleton-module" key={index}><Skeleton className="berry-skeleton-module-icon"/><Lines wide/><Skeleton className="berry-skeleton-module-action"/></div>)}</div></div><div className="berry-skeleton-surface berry-skeleton-sign-in"><Skeleton className="berry-skeleton-module-icon"/><Lines/><div className="berry-skeleton-field"><Skeleton className="berry-skeleton-label"/><Skeleton className="berry-skeleton-input"/></div><div className="berry-skeleton-field"><Skeleton className="berry-skeleton-label"/><Skeleton className="berry-skeleton-input"/></div><Skeleton className="berry-skeleton-subtitle"/><Skeleton className="berry-skeleton-input"/><Skeleton className="berry-skeleton-label"/></div></div>;
}

/** v-skeleton-8 adapted to Berry's real page shapes; never a simulated record. */
export function Pattern({ layout = 'inspections', chrome = false }: { layout?: SkeletonLayout; chrome?: boolean }) {
  return <div aria-hidden="true" className={`berry-skeleton-frame${chrome ? ' berry-skeleton-chrome' : ''}`} data-skeleton-layout={layout}>
    {chrome && <aside className="berry-skeleton-sidebar"><Brand/><div className="berry-skeleton-nav">{widths.map((width, index) => <div key={index}><Skeleton className="berry-skeleton-nav-icon"/><Skeleton style={{ width: `${width}%` }}/></div>)}</div><div className="berry-skeleton-person"><Skeleton className="berry-skeleton-avatar"/><Lines/></div></aside>}
    <div className="berry-skeleton-body">{chrome && <div className="berry-skeleton-topbar"><Skeleton className="berry-skeleton-subtitle"/><Skeleton className="berry-skeleton-avatar"/></div>}<div className="berry-skeleton-content">{layout === 'access' ? <Access/> : layout === 'editor' ? <Editor/> : layout === 'hub' ? <Hub/> : <List documents={layout === 'documents'}/>}</div></div>
  </div>;
}
export default Pattern;
