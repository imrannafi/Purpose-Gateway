import Icon from '../components/common/Icon.jsx';
import { PAGE_DESCRIPTIONS, PAGE_TITLES } from '../lib/labels.js';

/** Shown for routes whose module is part of a later build phase (e.g. Pending Approvals). */
export default function ModulePlaceholder({ page }) {
  return (
    <div className="card empty">
      <span className="empty__ico"><Icon name="gear" /></span>
      <h1 id="moduleTitle">{PAGE_TITLES[page]}</h1>
      <p id="moduleDescription">{PAGE_DESCRIPTIONS[page] || 'This module is part of the next build phase. Its data model is already defined in database/.'}</p>
      <a href="#dashboard" className="pill-btn">Back to Dashboard <Icon name="arrow" /></a>
    </div>
  );
}
