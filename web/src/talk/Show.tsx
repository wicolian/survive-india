import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Line, OwnTalk } from "../contract";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import { Icon } from "../parts/Icon";

/** One line of the card on the whole screen, held up to the other person. A swipe, the two buttons and the arrow keys turn the lines. */
export function Show({ talk: { lang, lines }, close }: { talk: OwnTalk; close: () => void }) {
  const { game } = useGame();
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLOListElement>(null);
  /** The line that a button asked for. Until it is there, the lines that go past do not count. */
  const asked = useRef<number | null>(null);
  const line = lines[at]!;
  const last = lines.length - 1;
  useAwake();

  // The browser keeps the focus in it, and gives it back at the end.
  useLayoutEffect(() => {
    const dialog = box.current!;
    if (!dialog.open) dialog.showModal();
    dialog.focus();
    return () => {
      dialog.close();
      game.speaker.stop();
    };
  }, []);

  const turn = (n: number) => {
    if (n === at) return;
    game.speaker.stop();
    setAt(n);
  };
  const go = (by: number) => {
    const n = Math.min(last, Math.max(0, at + by));
    const row = track.current!;
    asked.current = n;
    row.scrollTo({ left: n * row.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    turn(n);
  };
  const swiped = () => {
    const { scrollLeft, clientWidth } = track.current!;
    const n = Math.round(scrollLeft / clientWidth);
    if (asked.current === null) return turn(n);
    if (Math.abs(scrollLeft - asked.current * clientWidth) < 2) asked.current = null;
  };

  return (
    <dialog
      ref={box}
      className="show"
      tabIndex={-1}
      aria-label={t("own.show")}
      onCancel={(e) => (e.preventDefault(), close())}
      // A browser can close it with no question before, and then the page follows.
      onClose={() => box.current && !box.current.open && close()}
      onKeyDown={(e) => {
        const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (by) e.preventDefault(), go(by);
      }}
    >
      <header className="show-top">
        <button type="button" className="round plain" aria-label={t("tell.close")} onClick={close}>
          <Icon name="close" />
        </button>
        <p role="status">
          {t("lines.of", { n: at + 1, of: lines.length })}
          <span className="sr" lang={htmlLang(lang)}>
            {line.text}
          </span>
        </p>
      </header>
      <ol ref={track} className="show-lines" tabIndex={-1} onScroll={swiped} onPointerDown={() => (asked.current = null)}>
        {lines.map((l, i) => (
          <li key={l.id} aria-hidden={i !== at}>
            <Big line={l} lang={htmlLang(lang)} />
            {l.meaning !== l.text && <p className="show-means">{l.meaning}</p>}
          </li>
        ))}
      </ol>
      <div className="show-dock">
        <button type="button" className="round plain" aria-label={t("own.before")} aria-disabled={at === 0} onClick={() => go(-1)}>
          <Icon name="back" />
        </button>
        {line.audio && (
          <button type="button" className="btn" onClick={() => (game.speaker.unlock(), void game.speaker.play(line.audio!))}>
            <Icon name="play" size={20} />
            {t("say.hear")}
          </button>
        )}
        <button type="button" className="round plain" aria-label={t("lines.next")} aria-disabled={at === last} onClick={() => go(1)}>
          <Icon name="ahead" />
        </button>
      </div>
    </dialog>
  );
}

const SMALLEST = 20;
/** More than this puts each word on a row of its own, and it reads as a list. A wide screen has room for more. */
const largest = (width: number) => Math.max(Math.min(88, width * 0.23), width / 10);

/** The line as large as its place allows, with no word cut in two. A long line is smaller. */
function Big({ line, lang }: { line: Line; lang: string }) {
  const words = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const p = words.current!;
    const place = p.parentElement!;
    const fit = () => {
      let [low, high] = [SMALLEST, largest(place.clientWidth)];
      while (high - low > 1) {
        const size = (low + high) / 2;
        p.style.fontSize = `${size}px`;
        if (p.offsetHeight <= place.clientHeight && p.scrollWidth <= place.clientWidth) low = size;
        else high = size;
      }
      p.style.fontSize = `${low}px`;
    };
    const watch = new ResizeObserver(fit);
    watch.observe(place);
    // The letters of the script can come after the line.
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      watch.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [line.text]);
  return (
    <div className="show-big">
      <p ref={words} lang={lang}>
        {line.text}
      </p>
    </div>
  );
}

/** The screen stays on while somebody reads. A browser that cannot do it, or a low battery, changes nothing else. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) void got.release();
        else lock = got;
      } catch {
        // The phone turns the screen off as it always does.
      }
    };
    void ask();
    // The browser drops it when the page is hidden.
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, []);
}
