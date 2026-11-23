import React from "react";
import { Buffer } from "buffer";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles/index.css";
import "./styles/notifications.css";
import "./styles/refinements.css";
import "./styles/theme.css";
import { AuthProvider } from "./AuthContext";
import { ThemeProvider } from "./ThemeContext";

if (!("Buffer" in globalThis)) Object.assign(globalThis, { Buffer });

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
