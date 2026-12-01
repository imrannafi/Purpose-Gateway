import { useEffect, useRef, useState } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { initialOf, profilePictureSource, readProfileImage } from '../lib/profile.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Rendered once per loaded profile; owns the unsaved picture selection. */
function AdminProfileForm({ profile, onSaved }) {
  const { toast } = useApp();
  const formRef = useRef(null);
  const photoInputRef = useRef(null);
  const picture = profilePictureSource(profile);
  const [preview, setPreview] = useState(picture
    ? { src: picture, alt: `${profile.name} profile picture` }
    : { initial: initialOf(profile.name) });
  const [showRemove, setShowRemove] = useState(Boolean(picture));
  const [photoError, setPhotoError] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);

  const onPhotoChange = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type) || file.size > 2 * 1024 * 1024) {
      input.value = '';
      setPhotoError('Choose a JPEG, PNG, or WebP image no larger than 2 MB.');
      return;
    }
    try {
      const dataUrl = await readProfileImage(file);
      setSelectedAvatar(dataUrl);
      setRemoveAvatar(false);
      setPhotoError('');
      setPreview({ src: dataUrl, alt: 'Selected profile picture preview' });
      setShowRemove(false);
    } catch (error) {
      console.error(error);
      setPhotoError(error.message || 'Unable to preview this picture.');
    }
  };

  const onRemovePicture = () => {
    setSelectedAvatar('');
    setRemoveAvatar(true);
    photoInputRef.current.value = '';
    setPhotoError('');
    setPreview({ initial: initialOf(formRef.current.elements.name.value) });
    setShowRemove(false);
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const changes = {
      name: form.elements.name.value,
      email: form.elements.email.value,
      jobTitle: form.elements.jobTitle.value,
      phone: form.elements.phone.value,
    };
    if (selectedAvatar !== null || removeAvatar) changes.avatarDataUrl = selectedAvatar || '';
    try {
      await onSaved(await DataService.updateMyAdminProfile(changes));
      toast(DataService.isDemoMode() ? 'Profile saved for this demo session' : 'Profile updated');
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to save admin profile');
    }
  };

  return (
    <>
      <header className="provider-page-head admin-profile-page-head">
        <div><p className="merchant-eyebrow">ACCOUNT</p><h1>My Admin Profile</h1><p>Manage your personal information and profile picture.</p></div>
        <span className="merchant-demo-note"><Icon name="shield" /> Role and permissions are managed by an administrator</span>
      </header>
      <form id="myAdminProfileForm" className="card admin-profile-card" ref={formRef} onSubmit={onSubmit}>
        <section className="admin-profile-photo-section">
          <div className="admin-profile-photo" id="adminProfilePreview">{preview.src ? <img src={preview.src} alt={preview.alt} /> : <span>{preview.initial}</span>}</div>
          <div className="admin-profile-photo-info"><h2>Profile picture</h2><p>Use a JPEG, PNG, or WebP image up to 2 MB. Your picture is visible to dashboard administrators.</p>
            <div className="admin-profile-photo-actions">
              <label className="merchant-btn" htmlFor="adminProfilePhoto"><Icon name="user" /> Choose picture</label>
              <input id="adminProfilePhoto" ref={photoInputRef} name="avatar" type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPhotoChange} />
              {showRemove && <button type="button" className="merchant-btn merchant-btn--subtle" onClick={onRemovePicture}>Remove picture</button>}
            </div>
            <small className="admin-profile-photo-error" id="adminProfilePhotoError" role="alert">{photoError}</small>
          </div>
        </section>
        <section className="admin-settings-section admin-profile-details">
          <div className="admin-section-heading"><div><h2>Personal information</h2><p>Keep your administrator contact details up to date.</p></div></div>
          <div className="admin-form-grid">
            <label>Full name<input name="name" required maxLength={100} autoComplete="name" defaultValue={profile.name || ''} /></label>
            <label>Work email<input type="email" name="email" required maxLength={254} autoComplete="email" defaultValue={profile.email || ''} /></label>
            <label>Job title<input name="jobTitle" maxLength={100} autoComplete="organization-title" defaultValue={profile.jobTitle || ''} placeholder="e.g. Platform Administrator" /></label>
            <label>Phone number<input type="tel" name="phone" maxLength={24} autoComplete="tel" defaultValue={profile.phone || ''} placeholder="e.g. +880 1XXXXXXXXX" /></label>
            <label>Admin role<input value={profile.role} readOnly /></label>
            <label>Account status<input value={profile.status === 'active' ? 'Active' : 'Inactive'} readOnly /></label>
          </div>
        </section>
        <div className="admin-profile-save-bar"><p>Your role and permissions cannot be changed from your own profile.</p><button type="submit" className="merchant-btn merchant-btn--primary">Save profile</button></div>
      </form>
      <p className="admin-profile-footnote">{DataService.isDemoMode() ? 'Demo changes apply in memory and reset when the page is reloaded.' : 'Profile changes are saved to your administrator account.'}</p>
    </>
  );
}

export default function AdminProfile() {
  const { reportError, setAdminProfile } = useApp();
  const [profile, load] = usePageData(async () => {
    const result = await DataService.getMyAdminProfile();
    setAdminProfile(result); // keep the top bar / sidebar identity in sync
    return result;
  });

  useEffect(() => { load().catch(reportError('Failed to load admin profile')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onSaved = async (updated) => {
    setAdminProfile(updated);
    await load();
  };

  if (!profile) return <Skeleton />;
  return <AdminProfileForm profile={profile} onSaved={onSaved} />;
}
