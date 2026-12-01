import Icon from "../common/Icon";
import CardHead from "../common/CardHead";
import HashLink from "../common/HashLink";

export default function QuickLinksCard() {
  return (
    <article className="card" aria-labelledby="linksTitle">
      <CardHead icon="i-grid" titleId="linksTitle" title="Quick Links" subtitle="Jump to important resources" />
      <div className="quick-links">
        <HashLink href="#docs" className="tile">
          <svg className="tile__icon" viewBox="0 0 24 24"><path fill="currentColor" d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" /><path d="M8 12h8M8 16h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>
          <span>API<br />Documentation</span>
        </HashLink>
        <HashLink href="#sdks" className="tile"><Icon id="i-code" className="tile__icon tile__icon--stroke" /><span>SDK &amp;<br />Libraries</span></HashLink>
        <HashLink href="#webhooks" className="tile"><Icon id="i-webhook" className="tile__icon tile__icon--stroke" /><span>Webhooks<br />Guide</span></HashLink>
        <HashLink href="#support" className="tile">
          <svg className="tile__icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 2.6" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" /><circle cx="12" cy="17" r="1.3" fill="#fff" /></svg>
          <span>Support Center</span>
        </HashLink>
      </div>
    </article>
  );
}
