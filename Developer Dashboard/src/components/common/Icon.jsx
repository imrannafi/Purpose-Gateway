/** References a symbol from <IconSprite />, e.g. <Icon id="i-copy" className="icon--sm" />. */
export default function Icon({ id, className }) {
  return (
    <svg className={className ? "icon " + className : "icon"}>
      <use href={"#" + id} />
    </svg>
  );
}
