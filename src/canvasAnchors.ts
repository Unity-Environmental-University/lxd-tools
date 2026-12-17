/**
 * Every place the extension attaches to, or depends on, an element it did not create.
 *
 * Canvas redesigns pages without telling us, so a selector that worked last month can
 * quietly match nothing. Keeping them here gives each one a name, a page, and a note
 * on why it was chosen, so that when something breaks there is one place to look and
 * one place to fix.
 *
 * Add an entry when code needs a specific element to exist. Leave inner lookups
 * (`row.querySelector("td")`) and anything built from runtime values in the feature code.
 *
 * `owner` says who to blame when an anchor stops matching:
 *  - `canvas`: Canvas itself changed. Expect this on Instructure's release cadence.
 *  - `unity-content`: the element comes from our own course templates/custom theme, not Canvas.
 */

import {reportMissingAnchor} from "@/canvasAnchorNotice";

export interface Anchor {
    readonly selector: string;
    /** Where it is expected to appear, as comma-separated Canvas path patterns (`*` is one segment, `**` any number). A pattern starting with `!` excludes matching paths. Shown in the console when a lookup misses. */
    readonly page: string;
    readonly owner: "canvas" | "unity-content";
    /** Which part of the extension needs it. */
    readonly feature: string;
    /** Why this selector, and what to try if it stops matching. */
    readonly note: string;
}

// Rubric editor pieces are nested, so build the longer selectors from the shorter ones.
const RUBRIC_EDITING = ".rubric_container.rubric.editing";
const RUBRIC_TABLE = `${RUBRIC_EDITING} .rubric_table`;

export const ANCHORS = {
    // --- Course pages ---------------------------------------------------------------------------
    courseHeaderButtons: {
        selector: ".right-of-crumbs",
        page: "/courses/**, !/courses/*/gradebook/speed_grader",
        owner: "canvas",
        feature: "course header buttons (dev, blueprint, sections, rubrics, open links)",
        note: "Container to the right of the breadcrumbs. Every course page button mounts here. Not present on SpeedGrader, which has its own header.",
    },
    moduleHeaderButtons: {
        selector: ".header-bar-right__buttons",
        page: "/courses/*/modules",
        owner: "canvas",
        feature: "modules page lock/unlock buttons",
        note: "Button group in the modules page header bar. Only rendered for users who can edit modules, which is everyone who uses the extension.",
    },
    courseSidebar: {
        selector: "#right-side",
        page: "/**/settings, /**/details",
        owner: "canvas",
        feature: "publish panel (fallback mount)",
        note: "Used only when courseStatus is missing; the panel goes first inside the sidebar.",
    },
    courseStatus: {
        selector: "#course_status",
        page: "/courses/*/settings, /courses/*/details",
        owner: "canvas",
        feature: "publish panel",
        note: "Publish/unpublish status block that the panel is appended to. Course settings only; account settings use the sidebar instead.",
    },
    courseNavTabs: {
        selector: "#left-side #section-tabs",
        page: "/accounts/**",
        owner: "canvas",
        feature: "reporting nav entry",
        note: "The left-hand navigation list. We prepend an <li> to it.",
    },
    pagesNavLink: {
        selector: '[aria-label="Pages. Disabled. Not visible to students"]',
        page: "/courses/**, !/courses/*/gradebook/speed_grader",
        owner: "canvas",
        feature: "pageFixes (repoint the Pages link)",
        note: "Matches the exact accessible label, so a wording change in Canvas breaks it. Not present on SpeedGrader, which has no course navigation.",
    },

    // --- Unity course template content ----------------------------------------------------------
    homeTileHost: {
        selector: "#Modules-anchor",
        page: "/courses/*",
        owner: "unity-content",
        feature: "home tile regenerate button",
        note: "An id in the course home page template, not part of Canvas. Home page only.",
    },
    homeTileImages: {
        selector: ".cbt-module-card-img img",
        page: "/courses/*",
        owner: "unity-content",
        feature: "home tile regenerate (cache refresh)",
        note: "Tile images in the course home page template. Home page only.",
    },
    bannerImage: {
        selector: "div.cbt-banner-image",
        page: "/courses/*, /courses/*/pages/*, /courses/*/assignments/*, /courses/*/discussion_topics/*",
        owner: "unity-content",
        feature: "banner image resizer",
        note: "Banner container in the course home page, wiki page, assignment and discussion templates.",
    },

    // --- Syllabus -------------------------------------------------------------------------------
    syllabusPageContent: {
        selector: "#content",
        page: "/courses/*/assignments/syllabus",
        owner: "canvas",
        feature: "syllabus sync undo banner",
        note: "Main content region. The banner is prepended; falls back to document.body.",
    },
    syllabusContentBlock: {
        selector: ".content",
        page: "/courses/*/assignments/syllabus",
        owner: "unity-content",
        feature: "syllabus import button and import helpers",
        note: "Section blocks inside the syllabus body, then narrowed by their text. Every syllabus uses the standard template.",
    },

    // --- Rubrics --------------------------------------------------------------------------------
    rubricsRoot: {
        selector: "#rubrics",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer",
        note: "Stable parent we watch for the editor opening and delegate clicks from.",
    },
    rubricEditing: {
        selector: RUBRIC_EDITING,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer",
        note: "Present only while a rubric is in edit mode; this is how we detect it.",
    },
    rubricTable: {
        selector: RUBRIC_TABLE,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer",
        note: "Criteria table inside the open editor. Our own markup is queried relative to it.",
    },
    rubricTableBody: {
        selector: `${RUBRIC_TABLE} tbody`,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer",
        note: "Criteria rows we make draggable.",
    },
    rubricTableHead: {
        selector: `${RUBRIC_TABLE} thead`,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer",
        note: "Header row where the Sort column is added.",
    },
    rubricSaveButton: {
        selector: ".save_button",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer (update click)",
        note: "Matched with element.matches() during click delegation from #rubrics.",
    },
    rubricCancelButton: {
        selector: ".cancel_button",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer (cancel click)",
        note: "Matched with element.matches() during click delegation from #rubrics.",
    },
    rubricCriterionSaveButton: {
        selector: ".btn.save_button.btn-primary",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        feature: "rubric organizer (criterion dialog)",
        note: "Primary save button in the criterion dialog; we wait for it to appear.",
    },

    // --- SpeedGrader ----------------------------------------------------------------------------
    speedGraderStats: {
        selector: '[data-testid="stats-container"]',
        page: "/courses/*/gradebook/speed_grader",
        owner: "canvas",
        feature: "SpeedGrader export buttons",
        note: "Header stats row. SpeedGrader hashes its class names, so we anchor on the data-testid. "
            + "Replaced #gradebook_header div.statsMetric, which stopped matching.",
    },
} as const satisfies Record<string, Anchor>;

export type AnchorId = keyof typeof ANCHORS;

/** The selector for an anchor, for `matches()`, composing longer selectors, or parsed documents. */
export function anchor(id: AnchorId): string {
    return ANCHORS[id].selector;
}

const logged = new Set<AnchorId>();

/** Whether a path fits an anchor's comma-separated page patterns (`*` is one segment, `**` any number, `!` excludes). */
export function pageMatches(pattern: string, path: string = location.pathname): boolean {
    const clean = path.replace(/\/+$/, "") || "/";
    const fits = (part: string) => {
        const source = part.trim().replace(/\/+$/, "")
            .split("/")
            .map((seg) => (seg === "**" ? ".*" : seg === "*" ? "[^/]+" : seg.replace(/[.+?^${}()|[\]\\]/g, "\\$&")))
            .join("/");
        return new RegExp(`^${source}$`).test(clean);
    };
    const parts = pattern.split(",").map((part) => part.trim());
    const excluded = parts.some((part) => part.startsWith("!") && fits(part.slice(1)));
    return !excluded && parts.some((part) => !part.startsWith("!") && fits(part));
}

/**
 * Console warning and on-page notice for a missing anchor, once per page load per anchor so observers don't spam.
 * Stays quiet on pages the anchor was never expected on: missing there is normal, not drift.
 */
function logMissing(id: AnchorId): void {
    if (logged.has(id)) return;
    const {selector, page, feature, owner} = ANCHORS[id];
    if (!pageMatches(page)) return;
    logged.add(id);
    console.warn(
        `LXD Tools: anchor "${id}" (${selector}) was not found on ${location.pathname}. `
        + `Expected on: ${page}. Affects: ${feature}.`,
    );
    reportMissingAnchor({id, selector, page, feature, owner});
}

/** Look up an anchor's element right now. Logs a console warning if it is not there on a page that should have it. */
export function findAnchor<T extends Element = Element>(id: AnchorId, root: ParentNode = document): T | null {
    const found = root.querySelector<T>(ANCHORS[id].selector);
    if (!found) logMissing(id);
    return found;
}

/** Look up every element for an anchor. Logs a console warning if there are none on a page that should have them. */
export function findAnchors<T extends Element = Element>(id: AnchorId, root: ParentNode = document): NodeListOf<T> {
    const found = root.querySelectorAll<T>(ANCHORS[id].selector);
    if (found.length === 0) logMissing(id);
    return found;
}

/**
 * Like `findAnchor`, but for elements Canvas renders after the extension starts (page content, tiles).
 * Resolves as soon as the element shows up, and only logs if it never does within `timeoutMs`.
 * Resolves immediately, without waiting or logging, on pages the anchor is not expected on.
 */
export function waitForAnchor<T extends Element = Element>(
    id: AnchorId,
    {root = document, timeoutMs = 10_000}: {root?: Document | Element; timeoutMs?: number} = {},
): Promise<T | null> {
    const {selector, page} = ANCHORS[id];
    const now = root.querySelector<T>(selector);
    if (now || !pageMatches(page)) return Promise.resolve(now);

    return new Promise((resolve) => {
        const finish = (el: T | null) => {
            observer.disconnect();
            clearTimeout(timer);
            if (!el) logMissing(id);
            resolve(el);
        };
        const observer = new MutationObserver(() => {
            const el = root.querySelector<T>(selector);
            if (el) finish(el);
        });
        const timer = setTimeout(() => finish(root.querySelector<T>(selector)), timeoutMs);
        observer.observe(root, {childList: true, subtree: true});
    });
}
