import { useContext, useId, useState } from 'react';
import { ChevronDown, ClipboardCheck, FileText, UsersRound } from 'lucide-react';
import { AccountDirectory } from './AccountDirectory';
import { readAccounts } from './accounts';
import type { DemoAccount } from './accounts';
import { LiquidGlassSurface } from './components/ui/liquid-glass';
import type { Inspection } from './model';
import { Avatar } from './Avatar';
import { areaDisplayName } from './organization';
import { organizationLabel } from './organization-label';
import { closingRemarksOf } from './registration';

type SummaryPerson = { id: string; personId?: string; name: string; jobTitle?: string; area?: string; management?: string };

export function FollowUpSummary({ inspection, actorId }: { inspection: Inspection; actorId: string }) {
  const directory = useContext(AccountDirectory) || readAccounts();
  const inspectors = [...new Map<string, SummaryPerson>([
    { id: inspection.ownerId, personId: inspection.ownerId, name: inspection.inspector },
    ...(inspection.additionalInspectors || []),
  ].map(person => [person.personId || person.id, person] as const)).values()];
  return <div className="followup-context liquid-glass-card">
    <LiquidGlassSurface/>
    <div className="followup-people-grid">
      <PeopleGroup label={inspectors.length === 1 ? 'Responsable de la Inspección' : 'Responsables de la Inspección'} people={inspectors} directory={directory} inspection={inspection} actorId={actorId} kind="inspection"/>
      <PeopleGroup label={inspection.responsibles.length === 1 ? 'Responsable del Levantamiento' : 'Responsables del Levantamiento'} people={inspection.responsibles} directory={directory} inspection={inspection} actorId={actorId} kind="correction"/>
    </div>
    <InspectionDetails key={inspection.id} inspection={inspection}/>
  </div>;
}

function InspectionDetails({ inspection }: { inspection: Inspection }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  return <div className="followup-report-details">
    <button type="button" className="followup-details-toggle" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(value => !value)}>
      <FileText size={16} aria-hidden="true"/>
      <span>Detalles de la Inspección</span>
      <small aria-hidden="true">Objetivo, Causa y Conclusiones</small>
      <ChevronDown size={16} className="followup-details-chevron" aria-hidden="true"/>
    </button>
    <div id={detailsId} className="followup-details-panel" data-expanded={expanded} inert={!expanded}>
      <div className="followup-details-clip">
        <div className="followup-report-texts">
          <section><h3>Objetivo</h3><p>{inspection.objective || 'Sin indicar'}</p></section>
          <section><h3>Descripción de la Causa</h3><p>{inspection.unfavorableCause || 'Sin indicar'}</p></section>
          <section><h3>Conclusiones y Recomendaciones</h3><p>{closingRemarksOf(inspection)}</p></section>
        </div>
      </div>
    </div>
  </div>;
}

function PeopleGroup({ label, people, directory, inspection, actorId, kind }: { label: string; people: SummaryPerson[]; directory: DemoAccount[]; inspection: Inspection; actorId: string; kind: 'inspection' | 'correction' }) {
  const headingId = useId();
  const Icon = kind === 'inspection' ? ClipboardCheck : UsersRound;
  return <section className="followup-people-section" aria-labelledby={headingId}>
    <h2 id={headingId} className="followup-people-role"><Icon size={16} aria-hidden="true"/><span>{label}</span><small aria-hidden="true">{people.length}</small></h2>
    <ul className="followup-people-list">
      {people.map(person => <li className="followup-person" key={person.personId || person.id}>
        <Avatar className="followup-person-avatar" name={person.name} userId={person.personId||person.id}/>
        <div className="followup-person-info"><strong>{person.name || 'Sin nombre registrado'}{(person.personId || person.id) === actorId && <> <span className="followup-person-self">(Tu)</span></>}</strong><span>{personRoleDetails(person, directory, inspection)}</span></div>
      </li>)}
    </ul>
  </section>;
}

function personRoleDetails(person: SummaryPerson, directory: DemoAccount[], inspection: Inspection) {
  const current = directory.find(account => account.id === (person.personId || person.id));
  const job = inspection.registrationDetails?.[person.personId || person.id]?.jobTitle || person.jobTitle || current?.jobTitle;
  const area = areaDisplayName(person.area ? person : current || {});
  return [organizationLabel(job), area].filter(Boolean).join(' - ') || 'Puesto y área no registrados';
}
