import { cx } from "../../lib/format.js";

/**
 * Form field wrapper with label and inline error.
 * `error` = { msg, valid } as produced by fieldState(); undefined before first validation.
 */
export default function Field({ id, label, labelId, full = false, error, children }) {
  return (
    <div className={cx("field", full && "field--full", error?.msg && "has-error", error?.valid && "is-valid")}>
      <label htmlFor={id} id={labelId}>{label}</label>
      {children}
      <small className="field__error" data-error-for={id} id={error ? "err-" + id : undefined}>{error?.msg || ""}</small>
    </div>
  );
}

/** Field state after validating: error message + "valid" when no error and the input has a value. */
export const fieldState = (msg, value) => ({ msg: msg || "", valid: !msg && !!value });

/** aria attributes for an input once its field has been validated. */
export const fieldAria = (id, error) =>
  error ? { "aria-describedby": "err-" + id, "aria-invalid": error.msg ? "true" : "false" } : {};
