export default function BrandLogo() {
  return (
    <svg className="brand-logo" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="lg-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f6bff" /><stop offset=".55" stopColor="#5b3cff" /><stop offset="1" stopColor="#8a2be2" />
        </linearGradient>
      </defs>
      <path d="M14 4h16a12 12 0 0 1 0 24H22l-4 16H6L14 4z" fill="url(#lg-brand)" />
      <path d="M22 13h7a3.2 3.2 0 0 1 0 6.4h-8.6z" fill="#120d3a" />
    </svg>
  );
}
