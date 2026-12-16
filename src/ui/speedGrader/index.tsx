// This implementation modified from https://github.com/UCBoulder/canvas-userscripts

import ExportApp from "./ExportApp"
import ReactDOM from "react-dom/client";
import React from "react";
import {anchor} from "@/canvasAnchors";
import {requireAnchor} from "@/utils/requireAnchor";

// SpeedGrader is a React app that builds its header after document_end, and its
// class names are hashed, so we anchor on the stable data-testid and wait for it.
const CONTAINER_SELECTOR = anchor("speedGraderStats");
const MOUNT_TIMEOUT_MS = 30_000;

const root = document.createElement("span")
root.className = "lxd-bs lxd-export-buttons"
const rootDiv = ReactDOM.createRoot(root);
let rendered = false;

function attach(): boolean {
    const container = document.querySelector(CONTAINER_SELECTOR);
    if (!container) return false;
    // Placed first, so the buttons sit to the left of the "Graded" count.
    // The container is a block element; make it a row so the buttons sit beside the stats.
    container.classList.add("lxd-stats-row");
    if (root.parentElement !== container) container.prepend(root);
    if (!rendered) {
        rendered = true;
        rootDiv.render(
            <React.StrictMode>
                <ExportApp/>
            </React.StrictMode>
        )
    }
    return true;
}

attach();

// Keep watching: SpeedGrader may rebuild the header (e.g. when switching students),
// which would drop our node. Re-attach whenever that happens.
const observer = new MutationObserver(() => {
    if (!root.isConnected || !root.parentElement?.matches(CONTAINER_SELECTOR)) attach();
});
observer.observe(document.body, {childList: true, subtree: true});

// Reports (console + extension storage) if the header never shows up; attach() itself is
// driven by the observer above.
void requireAnchor("speedGraderStats", {timeoutMs: MOUNT_TIMEOUT_MS});
