import React from "react";
import ReactDOM from "react-dom/client";
import PublishApp from "./PublishApp";
import {findAnchor} from "@/canvasAnchors";
//comment for publish test
const root = document.createElement("div");
const courseStatusEl = findAnchor("courseStatus");
if (courseStatusEl) {
  courseStatusEl.append(root);
} else {
  // Account settings pages have no course status block, so mount at the top of the sidebar.
  const sidebarEl = findAnchor("courseSidebar");
  sidebarEl?.insertBefore(root, sidebarEl.firstElementChild);
}

const rootDiv = ReactDOM.createRoot(root);
rootDiv.render(
  <React.StrictMode>
    <PublishApp />
  </React.StrictMode>
);
