/** Purpose Gateway "P" mark used on the wallet card. */
export default function BrandMark({ inner = "#1a4fe8" }) {
  return (
    <svg viewBox="0 0 48 56">
      <path d="M6 4h20a16 16 0 0 1 0 32H18v14a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="#fff" />
      <path d="M18 16h8a4 4 0 0 1 0 8h-8Z" fill={inner} />
    </svg>
  );
}
