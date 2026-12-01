import { forwardRef } from "react";
import { cx } from "../../lib/format.js";
import { useEnterClass } from "../../hooks/useEnterClass.js";

/** A switchable view: hidden when inactive, slides in (forward/back) when it becomes active. */
const View = forwardRef(function View({ as: Tag = "div", active, dir, className, children, ...rest }, ref) {
  const enter = useEnterClass(active, dir);
  return (
    <Tag ref={ref} className={cx(className, enter)} hidden={!active} {...rest}>
      {children}
    </Tag>
  );
});

export default View;
