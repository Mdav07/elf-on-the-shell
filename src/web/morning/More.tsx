import { useId, useState } from "react";
import { Arrow } from "./Art";

/** State for one small "More" toggle and the panel it opens. */
export function useMore() {
  const id = useId();
  const [open, setOpen] = useState(false);
  return { open, panel: { id, hidden: !open }, button: { open, controls: id, onToggle: () => setOpen(!open) } };
}

interface MoreButtonProps { open: boolean; controls: string; onToggle: () => void; about: string }

export function MoreButton({ open, controls, onToggle, about }: MoreButtonProps) {
  return (
    <button type="button" className="m-more" aria-expanded={open} aria-controls={controls} onClick={onToggle}>
      {open ? <Arrow kind="up" /> : <span aria-hidden="true">⋯</span>}<span className="m-hidden">{open ? "Less" : "More"} about {about}</span>
    </button>
  );
}
