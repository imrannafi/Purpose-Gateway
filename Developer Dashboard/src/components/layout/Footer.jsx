import HashLink from "../common/HashLink";

export default function Footer() {
  return (
    <footer className="footer">
      © <span id="year">{new Date().getFullYear()}</span> Purpose Gateway · <HashLink href="#docs">Docs</HashLink> · <HashLink href="#support">Support</HashLink> · <HashLink href="#status">Status</HashLink>
    </footer>
  );
}
