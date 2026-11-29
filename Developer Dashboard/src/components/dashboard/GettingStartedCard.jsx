import Icon from "../common/Icon";
import CardHead from "../common/CardHead";
import CodePanel from "./CodePanel";
import { usePortal } from "../../context/PortalContext";

function Steps() {
  const { steps } = usePortal();
  return (
    <ol className="steps" id="stepList">
      {steps.list.map((s) => (
        <li key={s.step_key} className={"step" + (s.completed ? " is-done" : "") + (s.step_key === steps.justCompleted ? " is-new" : "")}>
          <span className="step__num">{s.position}</span>
          <div className="step__body"><strong>{s.title}</strong><span>{s.description}</span></div>
          <Icon id="i-check" className="step__check" />
        </li>
      ))}
    </ol>
  );
}

export default function GettingStartedCard() {
  return (
    <article className="card card--started" id="guide" aria-labelledby="startedTitle">
      <div className="started__left">
        <CardHead icon="i-zap" iconTone="indigo" iconClass="icon--fill" titleId="startedTitle" title="Getting Started" subtitle="Follow these steps to start integrating" subtitleClass="p-dark" />
        <Steps />
      </div>
      <CodePanel />
    </article>
  );
}
