import pdfIcon from './assets/pdf-icon.webp?inline';

export function PdfIcon({ size = 18 }: { size?: number }) {
  return <img src={pdfIcon} width={size} height={size} alt="" aria-hidden="true" decoding="async" style={{ flexShrink: 0 }} />;
}
