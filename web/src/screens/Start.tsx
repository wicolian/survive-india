import type { Lang } from "../contract";
import { useGame } from "../game/live";
import { htmlLang, t, UI_LANGS, uiLangs } from "../i18n";
import { openPage } from "../pages";
import { Board } from "../parts/Board";
import { Icon } from "../parts/Icon";
import { TroubleCard } from "../parts/TroubleCard";

const languageName = (lang: Lang, ui: Lang) => {
  try {
    return new Intl.DisplayNames([htmlLang(ui)], { type: "language" }).of(htmlLang(lang)) ?? UI_LANGS[lang];
  } catch {
    return UI_LANGS[lang];
  }
};

export function Start() {
  const { game, state } = useGame();
  const { scenes, scene, ui, trouble, sounds } = state;
  return (
    <>
      <header className="top on-street">
        <p className="wordmark">{t("app.name")}</p>
        {sounds.length > 0 && (
          <button type="button" className="chip" onClick={() => openPage("sounds")}>
            <Icon name="check" size={16} />
            {t("start.sounds", { n: sounds.length })}
          </button>
        )}
      </header>
      <section className="sheet start">
        <div className="sheet-body">
          <h1>{t("start.title")}</h1>
          {trouble ? (
            <TroubleCard trouble={trouble} />
          ) : (
            <>
              <p className="lead">
                {scene ? t("start.job", { goal: scene.goal, language: languageName(scene.lang, ui) }) : t("start.loading")}
              </p>
              <div className="cities" role="radiogroup" aria-label={t("start.city")}>
                {scenes
                  ? scenes.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        role="radio"
                        aria-checked={s.id === scene?.id}
                        onClick={(e) => {
                          game.pick(s);
                          e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
                        }}
                      >
                        <Board city={s.city} lang={s.lang} />
                      </button>
                    ))
                  : [0, 1, 2].map((i) => <span key={i} className="board ghost" />)}
              </div>
              <label className="row">
                <span>{t("start.language")}</span>
                <span className="picker">
                  <select value={ui} onChange={(e) => void game.setUi(e.target.value as Lang)}>
                    {uiLangs.map((l) => (
                      <option key={l} value={l}>
                        {UI_LANGS[l]}
                      </option>
                    ))}
                  </select>
                  <Icon name="down" size={18} />
                </span>
              </label>
            </>
          )}
        </div>
        {!trouble && (
          <div className="dock stack">
            <button type="button" className="btn main wide" disabled={!scene} onClick={game.go}>
              {t("start.go")}
            </button>
            <button type="button" className="link" onClick={() => openPage("ear")}>
              {t("start.how")}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
