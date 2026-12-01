/** Renders an icon from the inline sprite (see IconSprite.jsx). */
export default function Icon({ name, className }) {
  return <svg className={className}><use href={`#i-${name}`} /></svg>;
}
