import { useEffect, useRef, type ReactNode } from "react";

/** One question on the screen: the bar with the place, the question, and the one thing to do at the thumb. */
export function Frame({ at, of, part, title, children, action, foot }: {
  at?: number | undefined; of?: number | undefined; part?: string; title: ReactNode; children?: ReactNode; action?: ReactNode; foot?: ReactNode;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  // A new screen is read from its top, also by a screen reader. Not the first one: the page itself is read there.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) {
      scrollTo(0, 0);
      head.current?.focus({ preventScroll: true });
    }
    first.current = false;
  }, [at, part, typeof title === "string" ? title : ""]);
  return (
    <>
      <header className="rm-bar on-street">
        <span className="rm-brand"><img src="/icon.svg" alt="" width="28" height="28" />Survive India</span>
        {at !== undefined && of !== undefined && <span className="rm-place">{at} of {of}</span>}
        {at !== undefined && of !== undefined && <span className="rm-road" aria-hidden="true"><i style={{ scale: `${at / of} 1` }} /></span>}
      </header>
      <main id="main" className="rm-main">
        <div className="rm-ask">
          {part && <p className="rm-part">{part}</p>}
          <h1 ref={head} tabIndex={-1}>{title}</h1>
          {children}
        </div>
        {action && <div className="rm-do">{action}</div>}
      </main>
      {foot && <footer className="rm-foot">{foot}</footer>}
    </>
  );
}
