import { createRoot } from "react-dom/client";
import { DevelopersPage } from "./DevelopersPage";
import "./keep.css";
import "./account.css";

createRoot(document.querySelector("[data-page]")!).render(<DevelopersPage />);
