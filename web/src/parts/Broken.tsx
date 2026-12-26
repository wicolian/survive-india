import { Component, type ReactNode } from "react";
import { t } from "../i18n";

/** When a page breaks, React takes everything away and the player looks at nothing. This stays, with one way on. */
export class Broken extends Component<{ children: ReactNode }, { broke: boolean }> {
  override state = { broke: false };
  static getDerivedStateFromError = () => ({ broke: true });
  override render() {
    if (!this.state.broke) return this.props.children;
    return (
      <main className="page" role="alert">
        <h1>{t("trouble.server.title")}</h1>
        <button type="button" className="btn main wide" onClick={() => location.reload()}>
          {t("trouble.again")}
        </button>
      </main>
    );
  }
}
