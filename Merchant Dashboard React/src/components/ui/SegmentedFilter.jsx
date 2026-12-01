/** Segmented tab filter (`.seg`). `options`: [{ value, label }] — label may be a node. */
export default function SegmentedFilter({ id, ariaLabel, options, value, onChange }) {
  return (
    <div className="seg" role="tablist" aria-label={ariaLabel} id={id}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button key={option.value} role="tab" className={"seg__btn" + (active ? " is-active" : "")} aria-selected={active ? "true" : "false"} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
