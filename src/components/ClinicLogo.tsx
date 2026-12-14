export function ClinicLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#0284C7" />
      <path
        d="M17 10C17 9.44772 17.4477 9 18 9H22C22.5523 9 23 9.44772 23 10V17H30C30.5523 17 31 17.4477 31 18V22C31 22.5523 30.5523 23 30 23H23V30C23 30.5523 22.5523 31 22 31H18C17.4477 31 17 30.5523 17 30V23H10C9.44772 23 9 22.5523 9 22V18C9 17.4477 9.44772 17 10 17H17V10Z"
        fill="white"
      />
      <circle cx="29" cy="11" r="3" fill="#38BDF8" />
    </svg>
  );
}

export function EmrEmptyIllustration() {
  return (
    <svg
      viewBox="0 0 180 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-40 h-28 mx-auto"
      aria-hidden="true"
    >
      <rect x="28" y="42" width="44" height="50" rx="10" fill="#E2E8F0" />
      <rect x="34" y="48" width="32" height="34" rx="6" fill="#FFFFFF" />
      <rect x="24" y="84" width="52" height="10" rx="5" fill="#94A3B8" />
      <path d="M36 94V106M64 94V106" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />

      <rect x="92" y="42" width="44" height="50" rx="10" fill="#E2E8F0" />
      <rect x="98" y="48" width="32" height="34" rx="6" fill="#FFFFFF" />
      <rect x="88" y="84" width="52" height="10" rx="5" fill="#94A3B8" />
      <path d="M100 94V106M128 94V106" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />

      <circle cx="144" cy="34" r="18" fill="#0284C7" />
      <path d="M144 26V42M136 34H152" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M22 28L30 34M16 40L24 42M32 18L36 26" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
