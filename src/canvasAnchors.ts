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

export interface Anchor {
    readonly selector: string;
    /**
     * Where it appears: Canvas path patterns, comma-separated for alternatives. `*` is one path
     * segment and `**` is any number of them. requireAnchor only reports a miss on matching paths.
     */
    readonly page: string;
    readonly owner: "canvas" | "unity-content";
    /**
     * `always`: on every page matching `page`, for every user. A miss means Canvas changed, so
     * requireAnchor reports it. `conditional`: depends on role, page state, or course content, so
     * a miss is normal at runtime; the live drift check can still look for it on a test course.
     */
    readonly presence: "always" | "conditional";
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
        page: "/courses/**",
        owner: "canvas",
        presence: "conditional",
        feature: "course header buttons (dev, blueprint, sections, rubrics, open links)",
        note: "Container to the right of the breadcrumbs. Every course page button mounts here. Conditional because not every course page is confirmed to have it (SpeedGrader has its own header).",
    },
    moduleHeaderButtons: {
        selector: ".header-bar-right__buttons",
        page: "/courses/*/modules",
        owner: "canvas",
        presence: "conditional",
        feature: "modules page lock/unlock buttons",
        note: "Button group in the modules page header bar. Conditional: only rendered for users who can edit modules.",
    },
    courseSidebar: {
        selector: "#right-side",
        page: "/**/settings, /**/details",
        owner: "canvas",
        presence: "always",
        feature: "publish panel (fallback mount)",
        note: "Used only when courseStatus is missing; the panel goes first inside the sidebar.",
    },
    courseStatus: {
        selector: "#course_status",
        page: "/**/settings, /**/details",
        owner: "canvas",
        presence: "conditional",
        feature: "publish panel",
        note: "Publish/unpublish status block that the panel is appended to. Conditional: course settings only; account settings fall back to the sidebar.",
    },
    courseNavTabs: {
        selector: "#left-side #section-tabs",
        page: "/accounts/**",
        owner: "canvas",
        presence: "conditional",
        feature: "reporting nav entry",
        note: "The left-hand navigation list. We prepend an <li> to it. Conditional: not yet confirmed on every account page, so promote to always once it is.",
    },
    pagesNavLink: {
        selector: '[aria-label="Pages. Disabled. Not visible to students"]',
        page: "/courses/**",
        owner: "canvas",
        presence: "conditional",
        feature: "pageFixes (repoint the Pages link)",
        note: "Matches the exact accessible label, so a wording change in Canvas breaks it. Conditional: only exists while the Pages tab is disabled.",
    },

    // --- Unity course template content ----------------------------------------------------------
    homeTileHost: {
        selector: "#Modules-anchor",
        page: "/courses/**",
        owner: "unity-content",
        presence: "conditional",
        feature: "home tile regenerate button",
        note: "An id in the course home page template, not part of Canvas.",
    },
    homeTileImages: {
        selector: ".cbt-module-card-img img",
        page: "/courses/**",
        owner: "unity-content",
        presence: "conditional",
        feature: "home tile regenerate (cache refresh)",
        note: "Tile images in the course home page template.",
    },
    bannerImage: {
        selector: "div.cbt-banner-image",
        page: "/courses/**",
        owner: "unity-content",
        presence: "conditional",
        feature: "banner image resizer",
        note: "Banner container in the course home page template.",
    },

    // --- Syllabus -------------------------------------------------------------------------------
    syllabusPageContent: {
        selector: "#content",
        page: "/courses/*/assignments/syllabus",
        owner: "canvas",
        presence: "always",
        feature: "syllabus sync undo banner",
        note: "Main content region. The banner is prepended; falls back to document.body.",
    },
    syllabusContentBlock: {
        selector: ".content",
        page: "/courses/*/assignments/syllabus",
        owner: "unity-content",
        presence: "conditional",
        feature: "syllabus import button and import helpers",
        note: "Section blocks inside the syllabus body, then narrowed by their text.",
    },

    // --- Rubrics --------------------------------------------------------------------------------
    rubricsRoot: {
        selector: "#rubrics",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer",
        note: "Stable parent we watch for the editor opening and delegate clicks from. Conditional: not yet confirmed on every rubric URL (e.g. no-access pages), so promote to always once it is.",
    },
    rubricEditing: {
        selector: RUBRIC_EDITING,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer",
        note: "Present only while a rubric is in edit mode; this is how we detect it.",
    },
    rubricTable: {
        selector: RUBRIC_TABLE,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer",
        note: "Criteria table inside the open editor. Our own markup is queried relative to it.",
    },
    rubricTableBody: {
        selector: `${RUBRIC_TABLE} tbody`,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer",
        note: "Criteria rows we make draggable.",
    },
    rubricTableHead: {
        selector: `${RUBRIC_TABLE} thead`,
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer",
        note: "Header row where the Sort column is added.",
    },
    rubricSaveButton: {
        selector: ".save_button",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer (update click)",
        note: "Matched with element.matches() during click delegation from #rubrics.",
    },
    rubricCancelButton: {
        selector: ".cancel_button",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer (cancel click)",
        note: "Matched with element.matches() during click delegation from #rubrics.",
    },
    rubricCriterionSaveButton: {
        selector: ".btn.save_button.btn-primary",
        page: "/courses/*/rubrics/*",
        owner: "canvas",
        presence: "conditional",
        feature: "rubric organizer (criterion dialog)",
        note: "Primary save button in the criterion dialog; we wait for it to appear.",
    },

    // --- SpeedGrader ----------------------------------------------------------------------------
    speedGraderStats: {
        selector: '[data-testid="stats-container"]',
        page: "/courses/*/gradebook/speed_grader",
        owner: "canvas",
        presence: "always",
        feature: "SpeedGrader export buttons",
        note: "Header stats row. SpeedGrader hashes its class names, so we anchor on the data-testid. "
            + "Replaced #gradebook_header div.statsMetric, which stopped matching.",
    },
} as const satisfies Record<string, Anchor>;

export type AnchorId = keyof typeof ANCHORS;

/** The selector for an anchor. */
export function anchor(id: AnchorId): string {
    return ANCHORS[id].selector;
}
