interface JjkCrestProps {
  size?: number;
  className?: string;
}

/**
 * Emblema geométrico inspirado no brasão do Colégio Técnico Jujutsu.
 */
export function JjkCrest({ size = 20, className }: JjkCrestProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M12 5.5C15.59 5.5 18.5 8.41 18.5 12C18.5 15.59 15.59 18.5 12 18.5C9.24 18.5 7 16.26 7 13.5C7 11.29 8.79 9.5 11 9.5C12.66 9.5 14 10.84 14 12.5C14 13.6 13.1 14.5 12 14.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.4" fill="var(--color-accent)" />
    </svg>
  );
}
