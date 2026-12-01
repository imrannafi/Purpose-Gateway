import { forwardRef } from "react";
import BagSvg from "./BagSvg.jsx";

/** Floating 3D shopping bag. Tilt comes from --bx/--by set by the hero's pointer handler. */
const Bag3D = forwardRef(function Bag3D({ celebrate }, ref) {
  return (
    <div className={"summary__bag bag3d" + (celebrate ? " is-celebrate" : "")} id="bag3d" ref={ref} aria-hidden="true">
      <span className="bag3d__glow"></span>
      <span className="bag3d__shadow"></span>
      <div className="bag3d__float">
        <div className="bag3d__tilt">
          <BagSvg />
        </div>
      </div>
      <span className="bag3d__spark bag3d__spark--1"></span>
      <span className="bag3d__spark bag3d__spark--2"></span>
      <span className="bag3d__spark bag3d__spark--3"></span>
      <span className="bag3d__spark bag3d__spark--4"></span>
    </div>
  );
});

export default Bag3D;
