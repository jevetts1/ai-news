interface BrandMarkProps {
  size?: number;
}

export const BrandMark = ({ size = 31 }: BrandMarkProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M8.2 11.6a9.8 9.8 0 0 0 0 8.8" strokeWidth="2.4" />
    <path d="M4.4 8.8a15 15 0 0 0 0 14.4" strokeWidth="2.4" />
    <path d="M23.8 11.6a9.8 9.8 0 0 1 0 8.8" strokeWidth="2.4" />
    <path d="M27.6 8.8a15 15 0 0 1 0 14.4" strokeWidth="2.4" />
    <path
      d="M16 10l1.85 4.15L22 16l-4.15 1.85L16 22l-1.85-4.15L10 16l4.15-1.85L16 10Z"
      fill="currentColor"
      strokeWidth="1.8"
    />
  </svg>
);