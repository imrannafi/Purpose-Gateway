import { useApp } from '../../context/AppContext.jsx';

/** A dropdown menu panel. Clicks inside it do not close menus. */
export function Menu({ id, menuId, className = 'menu', children }) {
  const { openMenu } = useApp();
  return (
    <div className={className} id={id} hidden={openMenu?.id !== menuId} onClick={(event) => event.stopPropagation()}>
      {children}
    </div>
  );
}

/** Props for a button that toggles a menu (`trigger` distinguishes several buttons sharing one menu). */
export function useMenuTrigger(menuId, trigger = menuId) {
  const { openMenu, toggleMenu } = useApp();
  return {
    'aria-haspopup': 'true',
    'aria-expanded': openMenu?.id === menuId && openMenu.trigger === trigger ? 'true' : 'false',
    onClick: (event) => { event.stopPropagation(); toggleMenu(menuId, trigger); },
  };
}
