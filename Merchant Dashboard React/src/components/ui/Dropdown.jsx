import { usePopover } from "../../context/PopoverContext.jsx";

/**
 * Listbox dropdown (date range, revenue period, analytics period).
 * `renderTrigger(label)` returns the button's inner content.
 */
export default function Dropdown({
  popKey, options, value, onSelect, renderTrigger,
  wrapperId, hidden, buttonClassName, buttonId, menuId, menuClassName = "menu", focusOnSelect = false,
}) {
  const { open, toggle, close, triggerRef, panelRef } = usePopover(popKey);
  const selected = options.find((o) => o.value === value) || options[0];

  const choose = (option) => {
    onSelect(option.value);
    close();
    if (focusOnSelect) triggerRef.current.focus();
  };

  return (
    <div className="dropdown" id={wrapperId} hidden={hidden}>
      <button className={buttonClassName} id={buttonId} ref={triggerRef} aria-haspopup="listbox" aria-expanded={open ? "true" : "false"} onClick={() => toggle()}>
        {renderTrigger(selected.label)}
      </button>
      <ul className={menuClassName} role="listbox" id={menuId} hidden={!open} ref={panelRef}>
        {options.map((option) => (
          <li key={option.value} className={"menu__item" + (option.value === value ? " is-selected" : "")} role="option" aria-selected={option.value === value ? "true" : "false"} onClick={() => choose(option)}>
            {option.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
