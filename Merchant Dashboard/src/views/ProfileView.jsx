import { useCallback, useRef, useState } from "react";
import api from "../services/api.js";
import { useViewLoader } from "../hooks/index.js";
import { PROFILE_PICTURE_MAX_BYTES, isValidPictureData, profilePictureKey, useAppData } from "../context/AppDataContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Avatar from "../components/ui/Avatar.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";

const EMPTY = {
  businessName: "", legalName: "", businessType: "sole_proprietorship", businessIndustry: "", businessEmail: "",
  businessPhone: "", businessWebsite: "", ownerName: "", ownerEmail: "", businessAddress: "", businessCity: "", businessPostal: "",
};

const BUSINESS_TYPES = [
  ["individual", "Individual"], ["sole_proprietorship", "Sole proprietorship"], ["partnership", "Partnership"],
  ["private_limited", "Private limited"], ["public_limited", "Public limited"], ["ngo", "NGO"], ["other", "Other"],
];

const Optional = () => <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>;

function fromSession(merchant, user) {
  return {
    businessName: merchant.business_name || "",
    legalName: merchant.legal_name || "",
    businessType: merchant.business_type || "sole_proprietorship",
    businessIndustry: merchant.industry || "",
    businessEmail: merchant.email || "",
    businessPhone: merchant.phone || "",
    businessWebsite: merchant.website_url || "",
    ownerName: user.full_name || "",
    ownerEmail: user.email || "",
    businessAddress: merchant.address_line1 || "",
    businessCity: merchant.city || "",
    businessPostal: merchant.postal_code || "",
  };
}

const trimmed = (values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, k === "businessType" ? v : v.trim()]));

export default function ProfileView({ active }) {
  const { ready, merchant, applySession, profilePicture, setProfilePicture } = useAppData();
  const { toast } = useToast();
  const [values, setValues] = useState(EMPTY);
  const [snapshot, setSnapshot] = useState(null); // { profile, picture }
  const [pictureError, setPictureError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const { merchant: m, user: u } = await api.getSession();
      applySession(m, u);
      const next = fromSession(m, u);
      setValues(next);
      setSnapshot({ profile: trimmed(next), picture: profilePicture });
    } catch (err) {
      console.error(err);
      toast("Couldn't load your business profile.", "error");
    }
  }, [applySession, profilePicture, toast]);

  useViewLoader(active, load, ready);

  const field = (key) => ({ value: values[key], onChange: (e) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  const profileChanged = snapshot && JSON.stringify(trimmed(values)) !== JSON.stringify(snapshot.profile);
  const pictureChanged = snapshot && profilePicture !== snapshot.picture;
  const canSave = Boolean(profileChanged || pictureChanged) && !saving;

  const onPicture = () => {
    const input = fileRef.current;
    const file = input.files && input.files[0];
    if (!file) return;
    setPictureError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPictureError("Choose a JPG, PNG or WebP image.");
      input.value = "";
      return;
    }
    if (file.size > PROFILE_PICTURE_MAX_BYTES) {
      setPictureError("The image must be 1 MB or smaller.");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (!isValidPictureData(reader.result)) {
        setPictureError("Couldn't read this image. Please choose another file.");
        return;
      }
      setProfilePicture(reader.result);
    });
    reader.addEventListener("error", () => {
      console.error(reader.error);
      setPictureError("Couldn't read this image. Please choose another file.");
    });
    reader.readAsDataURL(file);
  };

  const removePicture = () => {
    setProfilePicture(null);
    fileRef.current.value = "";
    setPictureError("");
  };

  const onReset = (e) => {
    e.preventDefault();
    if (!snapshot) return;
    setValues({ ...values, ...snapshot.profile });
    setProfilePicture(snapshot.picture);
    fileRef.current.value = "";
    setPictureError("");
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setSaving(true);
    try {
      const result = await api.updateProfile({
        business_name: values.businessName,
        legal_name: values.legalName,
        business_type: values.businessType,
        industry: values.businessIndustry,
        business_email: values.businessEmail,
        full_name: values.ownerName,
        email: values.ownerEmail,
        phone: values.businessPhone,
        website_url: values.businessWebsite,
        address_line1: values.businessAddress,
        city: values.businessCity,
        postal_code: values.businessPostal,
      });
      applySession(result.merchant, result.user);
      let pictureSaved = true;
      let savedPicture = snapshot ? snapshot.picture : null;
      try {
        const key = profilePictureKey(result.user);
        if (profilePicture) localStorage.setItem(key, profilePicture);
        else localStorage.removeItem(key);
        savedPicture = profilePicture;
        setPictureError("");
      } catch (err) {
        console.error(err);
        pictureSaved = false;
        setPictureError("Profile details saved, but the photo couldn't be saved in this browser.");
      }
      setSnapshot({ profile: trimmed(values), picture: savedPicture });
      toast(pictureSaved ? "Business profile saved" : "Business details saved; profile picture not saved", pictureSaved ? "ok" : "error");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't save your profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  const verified = merchant && merchant.kyc_status === "verified";
  const kycText = !snapshot || !merchant ? "Verified" : verified ? "Verified" : merchant.kyc_status.replace(/_/g, " ");

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="profile" aria-label="Business profile">
      <article className="card section-card">
        <div className="card__head">
          <div><h2 className="card__title">Business profile</h2><p className="muted section-hint">Add and update the business information shown to your customers.</p></div>
          <StatusBadge id="kycStatus" tone={!snapshot || verified ? "success" : "pending"}>{kycText}</StatusBadge>
        </div>
        <form id="profileForm" className="settings-form" onSubmit={onSubmit} onReset={onReset}>
          <div className="profile-picture-field">
            <Avatar id="profilePicturePreview" large />
            <div className="profile-picture-controls">
              <strong>Profile picture</strong>
              <span className="field__hint">JPG, PNG or WebP, up to 1 MB. Saved in this browser.</span>
              <div className="profile-picture-actions">
                <button className="btn btn--ghost btn--sm" id="chooseProfilePicture" type="button" onClick={() => fileRef.current.click()}>Choose photo</button>
                <input id="profilePictureInput" type="file" accept="image/jpeg,image/png,image/webp" hidden ref={fileRef} onChange={onPicture} />
                <button className="link-btn" id="removeProfilePicture" type="button" onClick={removePicture}>Remove photo</button>
              </div>
              <span className="field__error" id="profilePictureError" role="status" aria-live="polite">{pictureError}</span>
            </div>
          </div>
          <div className="settings-form__grid">
            <div className="field"><label htmlFor="businessName">Business name</label><input id="businessName" name="business_name" required maxLength={120} {...field("businessName")} /></div>
            <div className="field"><label htmlFor="legalName">Legal business name <Optional /></label><input id="legalName" name="legal_name" maxLength={200} {...field("legalName")} /></div>
            <div className="field"><label htmlFor="businessType">Business type</label>
              <select id="businessType" name="business_type" {...field("businessType")}>
                {BUSINESS_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="businessIndustry">Industry <Optional /></label><input id="businessIndustry" name="industry" maxLength={80} placeholder="e.g. Retail, education, services" {...field("businessIndustry")} /></div>
            <div className="field"><label htmlFor="businessEmail">Business email</label><input id="businessEmail" name="business_email" type="email" required maxLength={254} {...field("businessEmail")} /></div>
            <div className="field"><label htmlFor="businessPhone">Business phone</label><input id="businessPhone" name="phone" type="tel" maxLength={20} placeholder="+880 1XXXXXXXXX" {...field("businessPhone")} /></div>
            <div className="field"><label htmlFor="businessWebsite">Website</label><input id="businessWebsite" name="website_url" type="url" maxLength={300} placeholder="https://example.com" {...field("businessWebsite")} /></div>
            <div className="field"><label htmlFor="ownerName">Account owner</label><input id="ownerName" name="full_name" required maxLength={100} {...field("ownerName")} /></div>
            <div className="field"><label htmlFor="ownerEmail">Account email</label><input id="ownerEmail" name="email" type="email" required maxLength={254} {...field("ownerEmail")} /></div>
            <div className="field"><label htmlFor="businessAddress">Business address</label><input id="businessAddress" name="address_line1" maxLength={200} placeholder="Street address" {...field("businessAddress")} /></div>
            <div className="field"><label htmlFor="businessCity">City</label><input id="businessCity" name="city" maxLength={100} {...field("businessCity")} /></div>
            <div className="field"><label htmlFor="businessPostal">Postal code</label><input id="businessPostal" name="postal_code" maxLength={12} {...field("businessPostal")} /></div>
          </div>
          <div className="settings-readonly" id="businessMeta">
            {snapshot && merchant && <>
              <span><small>Country</small><strong>{merchant.country_code || "—"}</strong></span>
              <span><small>Currency</small><strong>{merchant.default_currency || "BDT"}</strong></span>
              <span><small>Timezone</small><strong>{merchant.timezone || "Asia/Dhaka"}</strong></span>
              <span><small>Merchant status</small><strong>{merchant.status || "active"}</strong></span>
            </>}
          </div>
          <div className="form-actions"><button className="btn btn--primary" type="submit" disabled={!canSave}>Save profile</button><button className="btn btn--ghost" type="reset">Discard</button></div>
        </form>
      </article>
    </section>
  );
}
