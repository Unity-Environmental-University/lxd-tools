import React from "react";
import ReactDOM from "react-dom/client";
import PublishApp from "./PublishApp";
import { setInstance } from "@ueu/ueu-canvas/instance";

// Faculty Bios discovery uses this origin for its cache key and diagnostics.
setInstance({ baseUrl: window.location.origin });
const root = document.createElement("div");
const courseStatusEl = document.body.querySelector("#course_status");
const sidebarEl = document.getElementById("right-side");
let _rootAnchor: Element;
if (courseStatusEl) {
  courseStatusEl.append(root);
} else if (sidebarEl) {
  sidebarEl.insertBefore(root, sidebarEl.firstElementChild);
}

const rootDiv = ReactDOM.createRoot(root);
rootDiv.render(
  <React.StrictMode>
    <PublishApp />
  </React.StrictMode>
);
