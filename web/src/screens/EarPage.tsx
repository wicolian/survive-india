import { t } from "../i18n";
import { closePage } from "../pages";
import { Icon } from "../parts/Icon";
import { FIRST_LINE } from "../ear/samples";
import { Numbers } from "./Numbers";
import { Playground } from "./Playground";

export function EarPage() {
  return (
    <main className="page wide">
      <PageTop title={t("page.ear")} />
      <div className="lab-side">
        <h1>{t("earPage.title")}</h1>
        <p className="lead">{t("earPage.lead")}</p>
        <Playground />
      </div>
      <div className="lab-why">
        <section>
          <h2>{t("earPage.how")}</h2>
          <ol className="steps">
            {([1, 2, 3] as const).map((n) => (
              <li key={n}>
                <span aria-hidden="true">{n}</span>
                <div>
                  <h3>{t(`earPage.step${n}`)}</h3>
                  <p>{t(`earPage.step${n}Body`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <Numbers />
        <section>
          <h2>{t("earPage.api")}</h2>
          <p>{t("earPage.apiBody")}</p>
          <pre tabIndex={0}>
            {`curl ${location.origin}/v1/ear \\\n  -F lang=kn-IN \\\n  -F "text=${FIRST_LINE["kn-IN"]}" \\\n  -F audio=@line.wav`}
          </pre>
        </section>
      </div>
    </main>
  );
}

export function PageTop({ title, back = closePage }: { title: string; back?: () => void }) {
  return (
    <header className="page-top">
      <button type="button" className="round plain" aria-label={t("back")} onClick={back}>
        <Icon name="back" />
      </button>
      <span>{title}</span>
    </header>
  );
}
