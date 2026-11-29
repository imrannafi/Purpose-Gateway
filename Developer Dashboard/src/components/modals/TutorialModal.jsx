import { useEffect, useRef, useState } from "react";
import Modal from "../common/Modal";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { fmtClock } from "../../lib/format";

const CHAPTER_MS = 7000;
const TICK_MS = 200;

const ICON_PREV = <svg viewBox="0 0 24 24" className="icon"><polyline points="15 18 9 12 15 6" /></svg>;
const ICON_NEXT = <svg viewBox="0 0 24 24" className="icon"><polyline points="9 18 15 12 9 6" /></svg>;
const ICON_PLAY = <svg viewBox="0 0 24 24"><polygon points="8 5 19 12 8 19" /></svg>;
const ICON_PAUSE = <svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>;

/** Step-by-step walkthrough: auto-advances every 7s, with play/pause, back/next and ←/→ keys. */
function Walkthrough({ chapters, fillKey }) {
  const n = chapters.length;
  const [pos, setPos] = useState({ i: 0, elapsed: 0 });
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return undefined;
    const t = setInterval(() => {
      setPos((p) => {
        const elapsed = p.elapsed + TICK_MS;
        if (elapsed < CHAPTER_MS) return { i: p.i, elapsed };
        if (p.i < n - 1) return { i: p.i + 1, elapsed: 0 };
        return { i: p.i, elapsed: CHAPTER_MS };
      });
    }, TICK_MS);
    return () => clearInterval(t);
  }, [playing, n]);

  // Stop at the end of the last chapter.
  useEffect(() => {
    if (pos.i === n - 1 && pos.elapsed >= CHAPTER_MS) setPlaying(false);
  }, [pos, n]);

  const step = (delta) => setPos((p) => ({ i: Math.max(0, Math.min(n - 1, p.i + delta)), elapsed: 0 }));

  const togglePlay = () => {
    if (!playing && pos.i === n - 1 && pos.elapsed >= CHAPTER_MS) setPos({ i: 0, elapsed: 0 });
    setPlaying(!playing);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === "ArrowRight" ? 1 : -1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  const c = chapters[pos.i];
  const total = n * CHAPTER_MS;
  const at = pos.i * CHAPTER_MS + pos.elapsed;

  return (
    <div className="walk">
      {/* keyed by chapter so the fade-in animation replays on every step */}
      <div className="walk__stage" key={pos.i} aria-live="polite">
        <span className="walk__step">Step {pos.i + 1} of {n}</span>
        <h4>{c.title}</h4>
        <p>{c.text}</p>
        {c.code && <pre>{fillKey(c.code)}</pre>}
      </div>
      <div className="walk__bar">
        <button type="button" className="walk__btn" data-walk="prev" aria-label="Previous step" onClick={() => step(-1)}>{ICON_PREV}</button>
        <button type="button" className="walk__btn walk__btn--play" data-walk="toggle" aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>{playing ? ICON_PAUSE : ICON_PLAY}</button>
        <button type="button" className="walk__btn" data-walk="next" aria-label="Next step" onClick={() => step(1)}>{ICON_NEXT}</button>
        <div className="walk__progress"><span style={{ width: Math.min(100, (at / total) * 100) + "%" }}></span></div>
        <span className="walk__time">{fmtClock(at) + " / " + fmtClock(total)}</span>
      </div>
    </div>
  );
}

export default function TutorialModal() {
  const { tutorialOpen, setTutorialOpen, fillKey, refs } = usePortal();
  const [tutorial, setTutorial] = useState(null);
  const [mode, setMode] = useState("idle"); // idle | walk | video
  const closeRef = useRef(null);

  useEffect(() => {
    if (!tutorialOpen) return undefined;
    let alive = true;
    setMode("idle");
    if (closeRef.current) closeRef.current.focus();
    api.getTutorial().then((t) => { if (alive) setTutorial(t); });
    return () => { alive = false; };
  }, [tutorialOpen]);

  const close = () => {
    if (!tutorialOpen) return;
    setTutorialOpen(false);
    setMode("idle");
    if (refs.tutorialBtn.current) refs.tutorialBtn.current.focus();
  };

  useEffect(() => {
    if (!tutorialOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const start = () => {
    if (!tutorial) return;
    setMode(tutorial.video_url ? "video" : "walk");
  };

  return (
    <Modal id="tutorialModal" open={tutorialOpen} titleId="tutorialTitle" title={tutorial ? tutorial.title : "Quick-start tutorial"} onClose={close} closeRef={closeRef}>
      <div className={"modal__video" + (mode === "walk" ? " is-playing" : "")} id="tutorialStage">
        {mode === "idle" && (
          <>
            <button className="play play--xl" id="tutorialPlay" aria-label="Play tutorial" onClick={start}>
              <svg viewBox="0 0 24 24"><polygon points="9 7 17 12 9 17" /></svg>
            </button>
            <p id="tutorialDesc">{tutorial ? tutorial.description : "Create keys, send a sandbox payment and handle the webhook."}</p>
          </>
        )}
        {mode === "video" && <video controls autoPlay playsInline src={tutorial.video_url}></video>}
        {mode === "walk" && <Walkthrough chapters={tutorial.chapters} fillKey={fillKey} />}
      </div>
    </Modal>
  );
}
