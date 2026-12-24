
  import { createRoot } from "react-dom/client";
  import App from "./app/App";
  import { followWindowAppearance } from "./app/utils/appearance";
  import "./styles/index.css";

  followWindowAppearance();

  createRoot(document.getElementById("root")!).render(<App />);
  