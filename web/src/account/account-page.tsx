import { createRoot } from "react-dom/client";
import { AccountPage } from "./AccountPage";
import "./keep.css";
import "./account.css";

createRoot(document.querySelector("[data-page]")!).render(<AccountPage />);
