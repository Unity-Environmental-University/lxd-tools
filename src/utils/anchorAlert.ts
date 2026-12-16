/**
 * An on-screen notice for when part of Canvas is missing, so the person using the extension
 * knows a feature has gone quiet and what to do about it. Lives in a shadow root so Canvas's
 * CSS cannot restyle it. One notice per page: later misses are added to the same report.
 */

export interface MissingAnchorInfo {
    id: string;
    selector: string;
    feature: string;
}

const HOST_ID = "lxd-anchor-alert";
const missing: MissingAnchorInfo[] = [];

export function buildAnchorReport(
    items: readonly MissingAnchorInfo[],
    page: {origin: string; path: string},
    extensionVersion: string | undefined,
    now: Date = new Date(),
    userAgent: string = navigator.userAgent,
): string {
    return [
        "LXD Tools could not find part of the Canvas page it needs.",
        "",
        `Page: ${page.origin}${page.path}`,
        `Extension version: ${extensionVersion ?? "unknown"}`,
        `Time: ${now.toISOString()}`,
        `Browser: ${userAgent}`,
        "",
        "Missing:",
        ...items.map((m) => `- ${m.id} (${m.feature}): ${m.selector}`),
    ].join("\n");
}

const STYLE = `
:host { all: initial; }
.box { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 380px; max-width: calc(100vw - 32px);
  box-sizing: border-box; padding: 14px 16px; background: #fff8e1; color: #2d3b45; border: 2px solid #b7791f;
  border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.3); font: 14px/1.4 system-ui, sans-serif; }
h2 { margin: 0 0 6px; font-size: 15px; }
p { margin: 0 0 8px; }
textarea { width: 100%; height: 120px; box-sizing: border-box; margin: 0 0 8px; padding: 6px; font: 12px/1.3 monospace;
  color: #2d3b45; background: #fff; border: 1px solid #8d959f; border-radius: 4px; resize: vertical; }
.row { display: flex; gap: 8px; align-items: center; }
button { font: inherit; padding: 4px 12px; border: 1px solid #2d3b45; border-radius: 4px; background: #fff; color: #2d3b45; cursor: pointer; }
button.primary { background: #2d3b45; color: #fff; }
.status { font-size: 12px; }
`;

/** Show, or update, the notice with everything that has gone missing on this page. */
export function showAnchorAlert(info: MissingAnchorInfo, extensionVersion?: string): void {
    if (!missing.some((m) => m.id === info.id)) missing.push(info);
    const report = buildAnchorReport(
        missing,
        {origin: location.origin, path: location.pathname},
        extensionVersion,
    );

    let host = document.getElementById(HOST_ID);
    if (!host) {
        host = document.createElement("div");
        host.id = HOST_ID;
        host.attachShadow({mode: "open"});
        document.body.append(host);
    }
    const shadow = host.shadowRoot!;
    shadow.replaceChildren();

    const style = document.createElement("style");
    style.textContent = STYLE;

    const box = document.createElement("div");
    box.className = "box";
    box.setAttribute("role", "alert");

    const title = document.createElement("h2");
    title.textContent = "LXD Tools: part of this page has changed";
    const intro = document.createElement("p");
    intro.textContent = "Canvas looks different from what LXD Tools expects, so some features may not appear or work "
        + "on this page. Please copy the details below and send them to Learning Technology so it can be fixed.";

    const area = document.createElement("textarea");
    area.readOnly = true;
    area.value = report;
    area.addEventListener("focus", () => area.select());

    const status = document.createElement("span");
    status.className = "status";
    status.setAttribute("aria-live", "polite");

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "primary";
    copy.textContent = "Copy details";
    copy.addEventListener("click", async () => {
        status.textContent = (await copyText(report, area)) ? "Copied." : "Copy failed. Select the text and copy it.";
    });

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = "Dismiss";
    dismiss.addEventListener("click", () => host?.remove());

    const row = document.createElement("div");
    row.className = "row";
    row.append(copy, dismiss, status);
    box.append(title, intro, area, row);
    shadow.append(style, box);
}

async function copyText(text: string, area: HTMLTextAreaElement): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Clipboard API can be blocked; fall back to selecting the text and the legacy command.
        area.select();
        try {
            return document.execCommand("copy");
        } catch {
            return false;
        }
    }
}

/** For tests: forget what this page has reported. */
export function resetAnchorAlert(): void {
    missing.length = 0;
    document.getElementById(HOST_ID)?.remove();
}
