/**
 * The on-page notice shown when an anchor goes missing (see canvasAnchors.ts).
 *
 * Console warnings are invisible to most users, so a missing element also puts a small
 * panel in the corner of the page with a button that copies the details to send to
 * Learning Technology. One panel collects every miss on the page.
 */

export interface MissingAnchor {
    id: string;
    selector: string;
    page: string;
    feature: string;
    owner: string;
}

const PANEL_ID = "lxd-anchor-notice";
const misses: MissingAnchor[] = [];

function extensionVersion(): string {
    try {
        const runtime = (globalThis as {chrome?: {runtime?: {getManifest?: () => {version?: string}}}}).chrome?.runtime;
        return runtime?.getManifest?.().version ?? "unknown";
    } catch {
        return "unknown";
    }
}

/** The text a user copies and sends along. Plain text so it pastes cleanly into email or chat. */
function buildReport(items: readonly MissingAnchor[]): string {
    return [
        "LXD Tools could not find part of this Canvas page.",
        `Page: ${location.origin}${location.pathname}`,
        `Extension version: ${extensionVersion()}`,
        `Browser: ${navigator.userAgent}`,
        "",
        ...items.map((m) =>
            `- "${m.id}" (${m.selector}) was not found on ${location.pathname}. `
            + `Expected on: ${m.page}. Affects: ${m.feature}. Owner: ${m.owner}.`),
    ].join("\n");
}

async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.append(area);
        area.select();
        const ok = typeof document.execCommand === "function" && document.execCommand("copy");
        area.remove();
        return ok;
    }
}

function button(label: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = "margin-right:8px;padding:4px 10px;border:1px solid #6b7780;border-radius:4px;"
        + "background:#fff;color:#2d3b45;cursor:pointer;font:inherit";
    b.addEventListener("click", onClick);
    return b;
}

function render(): void {
    if (!document.body) return;
    document.getElementById(PANEL_ID)?.remove();

    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.setAttribute("role", "status");
    panel.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483000;max-width:380px;padding:12px 14px;"
        + "background:#fff8e1;color:#2d3b45;border:1px solid #c28a00;border-radius:6px;"
        + "box-shadow:0 2px 8px rgba(0,0,0,.25);font:13px/1.4 sans-serif";

    const title = document.createElement("strong");
    title.textContent = "LXD Tools can't find part of this page";
    const body = document.createElement("p");
    body.style.margin = "6px 0 10px";
    body.textContent = "Canvas or the course template may have changed, so "
        + [...new Set(misses.map((m) => m.feature))].join("; ")
        + " may not work here. Copy the details and send them to Learning Technology.";

    const copy = button("Copy details", async () => {
        copy.textContent = (await copyText(buildReport(misses))) ? "Copied" : "Copy failed";
    });
    const dismiss = button("Dismiss", () => panel.remove());

    panel.append(title, body, copy, dismiss);
    document.body.append(panel);
}

/** Add a miss to the page's notice, creating the notice if needed. Call once per anchor per page load. */
export function reportMissingAnchor(miss: MissingAnchor): void {
    misses.push(miss);
    render();
}
