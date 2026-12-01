import { useAppData } from "../../context/AppDataContext.jsx";
import { initials } from "../../lib/format.js";

/** Merchant avatar: the saved profile picture, or the user's initials. */
export default function Avatar({ id, large = false }) {
  const { user, profilePicture } = useAppData();
  return (
    <span className={"avatar" + (large ? " avatar--large" : "")} id={id} aria-hidden="true">
      {profilePicture ? <img src={profilePicture} alt="" decoding="async" /> : user ? initials(user.full_name) : "IN"}
    </span>
  );
}
