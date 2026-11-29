/** <svg><use href="#i-…"/></svg> from the icon sprite. */
export default function Icon({ name, className }) {
  return <svg className={className}><use href={"#" + name} /></svg>;
}
