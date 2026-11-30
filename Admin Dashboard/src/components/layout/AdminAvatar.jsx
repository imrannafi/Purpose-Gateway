import { useApp } from '../../context/AppContext.jsx';
import { initialOf, profilePictureSource } from '../../lib/profile.js';

/** Current admin's avatar (picture or initial) and display name. */
export function useAdminIdentity() {
  const { adminProfile } = useApp();
  const name = String(adminProfile?.name || 'Admin');
  const picture = adminProfile ? profilePictureSource(adminProfile) : '';
  return { name, avatar: picture ? <img src={picture} alt="" /> : initialOf(name, 'Admin') };
}
