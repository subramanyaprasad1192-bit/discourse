import React from "react";
import { createRoot } from "react-dom/client";
import DeletedPostsDashboard from "./DeletedPostsDashboard.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <DeletedPostsDashboard />
  </React.StrictMode>,
);
