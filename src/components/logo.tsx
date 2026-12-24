export const Logo = ({ size = 30 }: { size?: number }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
    <path d="M16 1.5C10 6.5 4 9 4 16.5V30.5H28V16.5C28 9 22 6.5 16 1.5Z" fill="#1c3f94" />
    <circle cx="16" cy="18" r="7.6" fill="#fff" />
    <path d="M16 13.2V18L19.4 20" stroke="#0d7f86" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);
