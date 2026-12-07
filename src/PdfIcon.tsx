export function PdfIcon({ size = 27 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
      <path d="M8 2h15l7 7v19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#d1d5d8" />
      <path d="M8 2h15l6 7v13a7 7 0 0 1-7 7H6V4a2 2 0 0 1 2-2Z" fill="#eef0f2" />
      <path d="M23 2l7 7h-5a2 2 0 0 1-2-2Z" fill="#f53d47" />
      <path
        d="M17.7 7.2c-1.9 0-1 3.6.2 6 1.6 3.2 3.9 6.1 5.2 6.2 1.7.1.8-1.5-1.4-1.9-3.7-.7-8.1-.4-9.8.7-1.5 1-.1 2 1.3.8 2-1.7 4.3-5.5 5-8.4.5-2.1.4-3.4-.5-3.4Z"
        fill="none"
        stroke="#ed3743"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <rect x="2" y="21" width="17" height="7.5" rx="1.4" fill="#cc2435" />
      <rect x="2" y="21" width="17" height="6.9" rx="1.4" fill="#e83140" />
      <path
        d="M5.3 26.2v-3.4h1.35a.95.95 0 0 1 0 1.9H5.3m4.15 1.5v-3.4h1.05a1.7 1.7 0 0 1 0 3.4H9.45Zm5.15 0v-3.4h1.8m-1.8 1.55h1.5"
        fill="none"
        stroke="#fff"
        strokeWidth=".95"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
