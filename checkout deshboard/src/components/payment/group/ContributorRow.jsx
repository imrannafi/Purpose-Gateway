import { forwardRef } from "react";
import { cx, formatBd, initials } from "../../../lib/format.js";
import ProviderPicker from "./ProviderPicker.jsx";

/** One contributor in the group setup: name, mobile number, provider and share. */
const ContributorRow = forwardRef(function ContributorRow(
  { row, index, providers, custom, canRemove, errors = {}, pickerOpen, onChange, onRemove, onTogglePicker, onPickProvider, onClosePicker },
  nameRef
) {
  const k = row.key;
  return (
    <li className={cx("contrib", pickerOpen && "is-open")} data-key={k} style={{ "--i": index }}>
      <span className={`contrib__avatar av-${index % 6}`}>{initials(row.name)}</span>
      <div className={cx("contrib__field contrib__name", errors.name && "has-error")}>
        <label className="sr-only" htmlFor={`cn-${k}`}>{`Contributor ${index + 1} name`}</label>
        <input
          ref={nameRef} id={`cn-${k}`} type="text" data-k="name" value={row.name} placeholder="Contributor name" autoComplete="off"
          onChange={(e) => onChange(k, "name", e.target.value)}
        />
      </div>
      <div className={cx("contrib__field contrib__phone", errors.phone && "has-error")}>
        <label className="sr-only" htmlFor={`cp-${k}`}>{`Contributor ${index + 1} mobile number`}</label>
        <span className="contrib__prefix">+880</span>
        <input
          id={`cp-${k}`} type="text" inputMode="tel" data-k="phone" value={formatBd(row.digits)} placeholder="1XXX-XXXXXX" maxLength={16} autoComplete="off"
          onChange={(e) => onChange(k, "phone", e.target.value)}
        />
      </div>
      <ProviderPicker
        index={index}
        providers={providers}
        value={row.provider}
        open={pickerOpen}
        hasError={errors.provider}
        onToggle={() => onTogglePicker(k)}
        onPick={(code) => onPickProvider(k, code)}
        onClose={onClosePicker}
      />
      <div className={cx("contrib__field contrib__amount", errors.amount && "has-error")}>
        <label className="sr-only" htmlFor={`ca-${k}`}>{`Contributor ${index + 1} amount in taka`}</label>
        <span className="contrib__prefix">৳</span>
        <input
          id={`ca-${k}`} type="number" min="0" step="0.01" inputMode="decimal" data-k="share" value={row.shareText} readOnly={!custom}
          onChange={(e) => onChange(k, "share", e.target.value)}
        />
      </div>
      <button type="button" className="contrib__remove" aria-label={`Remove contributor ${index + 1}`} disabled={!canRemove} onClick={() => onRemove(k)}>
        <svg><use href="#i-x" /></svg>
      </button>
    </li>
  );
});

export default ContributorRow;
