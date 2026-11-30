import Icon from "./Icon.jsx";

/** `.search` field with a magnifier icon. */
export default function SearchInput({ id, placeholder, ariaLabel, value, onChange }) {
  return (
    <label className="search">
      <Icon id="i-search" />
      <input type="search" id={id} placeholder={placeholder} aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
