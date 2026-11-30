import Icon from '../../components/common/Icon.jsx';

export default function ViewAllLink({ page }) {
  return <a href={`#${page}`} className="view-all">View All <Icon name="arrow" /></a>;
}
