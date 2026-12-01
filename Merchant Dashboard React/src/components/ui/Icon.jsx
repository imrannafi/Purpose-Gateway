/** Reference a symbol from <IconSprite>. */
export default function Icon({ id, className }) {
  return (
    <svg className={className} aria-hidden="true">
      <use href={`#${id}`} />
    </svg>
  );
}
