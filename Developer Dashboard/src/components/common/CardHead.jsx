import Icon from "./Icon";

/**
 * Card header: icon, title, optional action next to the title (chip/badge),
 * optional subtitle, and optional trailing controls (children).
 */
export default function CardHead({
  icon, iconTone = "blue", iconClass, titleId, title, action,
  subtitle, subtitleId, subtitleClass, children
}) {
  const heading = <h2 id={titleId}>{title}</h2>;
  return (
    <header className="card__head">
      <span className={"card__icon card__icon--" + iconTone}><Icon id={icon} className={iconClass} /></span>
      <div className="card__titles">
        {action ? <div className="card__title-row">{heading}{action}</div> : heading}
        {subtitle !== undefined && <p id={subtitleId} className={subtitleClass}>{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
