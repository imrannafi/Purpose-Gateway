import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { copyText } from "../../lib/clipboard";
import { useToast } from "../../context/ToastContext";

/** Copies `text` (or the result of `getText()`), shows "Copied" for 1.6s and a toast. */
export default function CopyButton({
  text, getText, message = "Copied to clipboard", label = "Copy", icon,
  className = "btn btn--code", ...rest
}) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = () => {
    copyText(getText ? getText() : text).then(() => {
      setCopied(true);
      toast(message);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    }, () => toast("Couldn't access the clipboard", "error"));
  };

  return (
    <button type="button" className={className} onClick={onClick} {...rest}>
      {icon && <Icon id={icon} className="icon--sm" />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}
