const agentAliases = new Map([
 ['PQS', 'PQS'],
 ['POLVOQUIMICOSECO', 'PQS'],
 ['PQSABC', 'PQS ABC'],
 ['PQSBC', 'PQS BC'],
 ['POLVOQUIMICOSECOABC', 'PQS ABC'],
 ['POLVOQUIMICOSECOBC', 'PQS BC'],
 ['CO2', 'CO2'],
 ['C02', 'CO2'],
 ['DIOXIDODECARBONO', 'CO2'],
 ['H2O', 'H2O'],
 ['H20', 'H2O'],
 ['AGUA', 'H2O'],
 ['AGUAAPRESION', 'H2O'],
 ['K', 'K'],
 ['CLASEK', 'K'],
]);

const agentLabels = new Map([
 ['CO2', 'CO₂'],
 ['H2O', 'H₂O'],
 ['K', 'Clase K'],
]);

export function normalizeEmergencyAgent(value: string): string {
 const label = value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es');
 const key = label.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s.‑–-]/g, '');
 return agentAliases.get(key) ?? label;
}

export function emergencyAgentLabel(value: string): string {
 const agent = normalizeEmergencyAgent(value);
 return agentLabels.get(agent) ?? agent;
}

const capacityUnits = new Map([
 ['kg', 'kg'], ['kgs', 'kg'], ['kilo', 'kg'], ['kilos', 'kg'], ['kilogramo', 'kg'], ['kilogramos', 'kg'],
 ['l', 'L'], ['lt', 'L'], ['lts', 'L'], ['litro', 'L'], ['litros', 'L'],
 ['lb', 'lb'], ['lbs', 'lb'], ['libra', 'lb'], ['libras', 'lb'],
 ['g', 'g'], ['gr', 'g'], ['grs', 'g'], ['gramo', 'g'], ['gramos', 'g'],
]);

export function normalizeEmergencyCapacity(value: string): string {
 const label = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
 const match = label.match(/^(\d+)(?:[.,](\d+))?\s*([a-z]+)\.?$/i);
 const unit = match && capacityUnits.get(match[3].toLowerCase());
 if (!match || !unit) return label;
 const whole = match[1].replace(/^0+(?=\d)/, '');
 const decimal = match[2]?.replace(/0+$/, '');
 return `${whole}${decimal ? ',' + decimal : ''} ${unit}`;
}
