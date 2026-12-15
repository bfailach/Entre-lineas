export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="1" y="1" width="32" height="32" />
      <path d="M7 10h20M7 17h13M7 24h20" />
    </svg>
  );
}
