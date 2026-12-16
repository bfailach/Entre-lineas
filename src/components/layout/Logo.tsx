/**
 * The "el" monogram on a notebook page: faint ruled lines, a red margin line and
 * the letters set in Newsreader SemiBold (outlined, so it doesn't wait on the font).
 * The frame and letters follow the text colour; the margin uses --logo-accent,
 * which defaults to the sale red and is lightened on dark backgrounds.
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true" fill="none" className="shrink-0">
      <rect x="1" y="1" width="32" height="32" stroke="currentColor" strokeWidth="1.6" />
      <path d="M1 8H33M1 14.5H33M1 21H33M1 27.5H33" stroke="currentColor" strokeWidth="0.6" opacity="0.45" />
      <path d="M8 1V33" stroke="var(--logo-accent, var(--color-sale))" strokeWidth="1.2" />
      <path fill="currentColor" d="M17.96 16.5Q19.21 16.5 20.11 16.99Q21 17.49 21.51 18.44Q22.03 19.39 22.12 20.76H15.07V20H20.68L19.32 20.49Q19.23 19.25 19.03 18.52Q18.83 17.79 18.48 17.47Q18.13 17.15 17.62 17.15Q16.97 17.15 16.5 17.54Q16.03 17.92 15.79 18.77Q15.55 19.62 15.55 21Q15.55 22.67 15.96 23.7Q16.37 24.73 17.17 25.2Q17.96 25.66 19.12 25.66Q19.7 25.66 20.21 25.53Q20.73 25.39 21.2 25.09Q21.68 24.78 22.11 24.3L22.33 24.48Q21.63 25.7 20.91 26.42Q20.2 27.13 19.42 27.44Q18.64 27.75 17.7 27.75Q16.21 27.75 15.06 27.12Q13.9 26.49 13.25 25.28Q12.6 24.07 12.6 22.33Q12.6 20.76 13.22 19.43Q13.84 18.1 15.03 17.3Q16.23 16.5 17.96 16.5ZM26.94 26.85 28.18 27.18V27.5H22.62V27.18L23.87 26.85V14.34Q23.73 14.25 23.49 14.08Q23.25 13.91 22.91 13.68Q22.58 13.45 22.17 13.16V12.9L26.79 11.88H26.94V13.89Z" />
    </svg>
  );
}
