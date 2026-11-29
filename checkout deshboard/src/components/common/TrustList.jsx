/** "Encrypted & Secure · PCI DSS · Instant Processing" strip. */
export default function TrustList({ small = false }) {
  return (
    <ul className={"trust" + (small ? " trust--sm" : "")}>
      <li><svg className="trust__ok"><use href="#i-check-badge" /></svg>Encrypted &amp; Secure</li>
      <li><svg className="trust__ok trust__ok--green"><use href="#i-check-badge" /></svg>PCI DSS Compliant</li>
      <li><svg className="trust__bolt"><use href="#i-bolt" /></svg>Instant Processing</li>
    </ul>
  );
}
