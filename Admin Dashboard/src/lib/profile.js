/* Admin identity helpers. */

/** Returns a safe image source for an admin profile picture, or '' when none/unsafe. */
export function profilePictureSource(profile) {
  const picture = profile.avatarDataUrl || profile.avatarUrl || '';
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(picture)
    ? picture
    : (/^https:\/\//i.test(picture) || (picture.startsWith('/') && !picture.startsWith('//')) ? picture : '');
}

export const initialOf = (name, fallback = 'A') => String(name || fallback).trim().slice(0, 1).toUpperCase();

export function readProfileImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Unable to read the selected profile picture'));
    reader.readAsDataURL(file);
  });
}
