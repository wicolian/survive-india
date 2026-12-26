import { t } from "../i18n";

/** `_top`: this page can sit in a frame. */
export const YourTurn = ({ className }: { className: string }) => (
  <a className={className} href="/play/" target="_top">
    {t("watch.yourTurn")}
  </a>
);
