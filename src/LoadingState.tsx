import { OperationCard } from './OperationCard';
export function LoadingState({ label }: { label: string }) {
 return <div className="operation-screen"><OperationCard title="Preparando tu información" description="La vista se abrirá en cuanto termine la consulta." steps={[label, 'Mostrar la información']} preview/></div>;
}
