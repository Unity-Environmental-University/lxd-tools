import React from "react";
import ReactDOM from "react-dom/client";
import PublishApp from "./PublishApp";
import {anchor} from "@/canvasAnchors";
import {requireAnchor} from "@/utils/requireAnchor";
//comment for publish test
const root = document.createElement("div");
const courseStatusEl = document.body.querySelector(anchor("courseStatus"));
let _rootAnchor: Element;
if (courseStatusEl) {
  courseStatusEl.append(root);
} else {
  // Account settings pages have no course status block, so mount at the top of the sidebar.
  void requireAnchor("courseSidebar").then((sidebarEl) => {
    sidebarEl?.insertBefore(root, sidebarEl.firstElementChild);
  });
}

const rootDiv = ReactDOM.createRoot(root);
rootDiv.render(
  <React.StrictMode>
    <PublishApp />
  </React.StrictMode>
);
