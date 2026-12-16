import {runtime, storage} from "webextension-polyfill";
import {ANCHORS, type AnchorId} from "@/canvasAnchors";
import {showAnchorAlert} from "@/utils/anchorAlert";

export const MISSING_ANCHORS_KEY = "lxd.missingAnchors";
const DEFAULT_TIMEOUT_MS = 15_000;

export interface RequireAnchorOptions {
    /** Where to look. Defaults to the whole document. */
    root?: ParentNode;
    timeoutMs?: number;
}

interface MissingAnchorRecord {
    selector: string;
    feature: string;
    /** Path only, so no course content or query string is stored. */
    path: string;
    at: string;
    extensionVersion?: string;
}

const reported = new Set<AnchorId>();

/** Whether a path matches an anchor's `page` patterns (see Anchor.page). */
export function pageMatches(pagePatterns: string, path: string): boolean {
    return pagePatterns.split(",").some((raw) => {
        const regex = raw.trim()
            .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
            .replace(/\/\*\*\//g, "/\u0000")   // "/**/" also matches "/"
            .replace(/\*\*/g, "\u0001")
            .replace(/\*/g, "[^/]+")
            .replace(/\u0000/g, "(?:.*/)?")
            .replace(/\u0001/g, ".*");
        return new RegExp(`^${regex}/?$`).test(path);
    });
}

/**
 * Wait for a registered Canvas element to exist, because Canvas builds many pages after we run.
 *
 * Resolves to the element as soon as it appears, or to null after `timeoutMs`. When an anchor
 * that is `presence: "always"` never appears on a page matching its `page`, that is treated as Canvas drift: it is logged to the console once
 * per page, shown to the user in an on-screen notice they can copy and send to Learning Technology,
 * and recorded in extension storage. `conditional` anchors
 * just resolve to null.
 */
export function requireAnchor<T extends Element = Element>(
    id: AnchorId,
    {root = document, timeoutMs = DEFAULT_TIMEOUT_MS}: RequireAnchorOptions = {},
): Promise<T | null> {
    const {selector} = ANCHORS[id];
    const find = () => root.querySelector<T>(selector);

    const existing = find();
    if (existing) return Promise.resolve(existing);

    return new Promise((resolve) => {
        const observeTarget = root instanceof Node ? root : document;
        let timer: ReturnType<typeof setTimeout> | undefined = undefined;
        const observer = new MutationObserver(() => {
            const found = find();
            if (!found) return;
            observer.disconnect();
            clearTimeout(timer);
            resolve(found);
        });
        observer.observe(observeTarget, {childList: true, subtree: true});

        timer = setTimeout(() => {
            observer.disconnect();
            const lastChance = find();
            // Only a miss on a page the anchor is documented to be on counts as drift.
            if (!lastChance && ANCHORS[id].presence === "always" && pageMatches(ANCHORS[id].page, location.pathname)) {
                reportMissingAnchor(id);
            }
            resolve(lastChance);
        }, timeoutMs);
    });
}

function reportMissingAnchor(id: AnchorId): void {
    if (reported.has(id)) return;
    reported.add(id);
    const {selector, feature} = ANCHORS[id];
    console.error(
        `LXD Tools: Canvas element "${id}" (${selector}) was not found on ${location.pathname}. `
        + `Canvas may have changed. Affects: ${feature}.`,
    );
    try {
        showAnchorAlert({id, selector, feature}, runtime?.getManifest?.().version);
    } catch (e) {
        console.warn("LXD Tools: could not show the missing-anchor notice", e);
    }
    void recordMissingAnchor(id, {
        selector,
        feature,
        path: location.pathname,
        at: new Date().toISOString(),
        extensionVersion: runtime?.getManifest?.().version,
    });
}

async function recordMissingAnchor(id: AnchorId, record: MissingAnchorRecord): Promise<void> {
    try {
        const local = storage?.local;
        if (!local) return;
        const stored = await local.get(MISSING_ANCHORS_KEY);
        const all = {...(stored[MISSING_ANCHORS_KEY] ?? {}), [id]: record};
        await local.set({[MISSING_ANCHORS_KEY]: all});
    } catch (e) {
        // Reporting must never break the feature that asked for the anchor.
        console.warn("LXD Tools: could not record missing anchor", e);
    }
}
