import { useState } from "react";
import { Icon } from "../parts/Icon";

/** Copies a link. Where the browser of a chat app does not allow it, the link shows, to press and hold. */
export function Copy({ link, children, className = "btn wide" }: { link: string; children: string; className?: string }) {
  const [how, setHow] = useState<"" | "done" | "show">("");
  const copy = () => navigator.clipboard?.writeText(link).then(() => setHow("done"), () => setHow("show")) ?? setHow("show");
  return (
    <>
      <button type="button" className={className} onClick={copy}>
        <Icon name={how === "done" ? "check" : "share"} size={20} />
        <span aria-live="polite">{how === "done" ? "Copied" : children}</span>
      </button>
      {how === "show" && <p className="rm-link">Press and hold to copy: <b>{link}</b></p>}
    </>
  );
}
