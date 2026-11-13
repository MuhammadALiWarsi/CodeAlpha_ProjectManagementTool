export default function Logo({ large = false }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 32 32" className={large ? 'size-8' : 'size-6'} aria-hidden="true">
        <circle cx="12" cy="16" r="10" fill="#0e6b5b" />
        <circle cx="20" cy="16" r="10" fill="#e8a33d" fillOpacity="0.85" />
      </svg>
      <span className={`font-display font-bold tracking-tight ${large ? 'text-2xl' : 'text-lg'}`}>Tandem</span>
    </span>
  );
}
