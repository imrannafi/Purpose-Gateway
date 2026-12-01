import Icon from "./Icon";

/** Styled native <select> with the chevron icon. `options` is [[value, label], …]. */
export default function Select({ options, ...selectProps }) {
  return (
    <div className="select">
      <select {...selectProps}>
        {options.map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <Icon id="i-chevron-down" className="icon--sm" />
    </div>
  );
}
