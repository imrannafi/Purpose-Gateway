import { useState } from "react";
import { ViewLoading, ViewSection, submitWith } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";

export default function AccountView() {
  const { setUser } = usePortal();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const { data: u, error } = useAsyncData(() => api.getCurrentUser());
  if (!u) return <ViewLoading error={error} />;

  const onSubmit = submitWith(setSaving, (form) => {
    const f = form.elements;
    return api.updateCurrentUser({ full_name: f.full_name.value, email: f.email.value, role_label: f.role_label.value })
      .then((user) => { setUser(user); toast("Profile updated"); })
      .catch((err) => toast(err.message, "error"));
  });

  return (
    <ViewSection description="This is how you appear to teammates and on support tickets.">
      <form className="v-form" data-form="account" noValidate onSubmit={onSubmit}>
        <div className="v-row">
          <label className="v-field">Full name<input name="full_name" maxLength={120} defaultValue={u.full_name} required autoComplete="name" /></label>
          <label className="v-field">Email<input name="email" type="email" maxLength={254} defaultValue={u.email} required autoComplete="email" /></label>
        </div>
        <div className="v-row">
          <label className="v-field">Job title<input name="role_label" maxLength={80} defaultValue={u.role_label} /></label>
          <label className="v-field">Organization<input defaultValue={u.organization ? u.organization.name : ""} readOnly /></label>
        </div>
        <div className="v-form__foot"><button type="submit" className="btn btn--blue btn--sm" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
      </form>
    </ViewSection>
  );
}
