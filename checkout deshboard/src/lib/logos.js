/* Provider logos: loads the provider's OFFICIAL logo file
   (<logo_url>.svg → .png → .webp). Results are cached per provider so each
   file is requested once. If no file exists the tile keeps a neutral
   initials badge — never a drawn or imitation logo. See public/assets/img/mfs/README.md. */
const promises = new Map();
const resolved = new Map();

export function resolveLogo(p) {
  if (!p || !p.logo_url) return Promise.resolve(null);
  if (promises.has(p.code)) return promises.get(p.code);
  const exts = /\.(svg|png|webp|jpe?g)$/i.test(p.logo_url) ? [""] : [".svg", ".png", ".webp"];
  const promise = new Promise((resolve) => {
    let i = 0;
    const img = new Image();
    img.onload = () => resolve(img.src);
    img.onerror = () => (++i < exts.length ? (img.src = p.logo_url + exts[i]) : resolve(null));
    img.src = p.logo_url + exts[0];
  }).then((src) => {
    resolved.set(p.code, src);
    return src;
  });
  promises.set(p.code, promise);
  return promise;
}

/** Already-resolved logo (or undefined if still loading). */
export const cachedLogo = (p) => (p ? resolved.get(p.code) : undefined);
