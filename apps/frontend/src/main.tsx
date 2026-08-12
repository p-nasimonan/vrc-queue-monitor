import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import { ChartSettingsProvider } from "@/contexts/ChartSettings";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ChartSettingsProvider>
        <App />
      </ChartSettingsProvider>
    </BrowserRouter>
  </StrictMode>,
);
