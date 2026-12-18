import {ANCHORS, anchor, findAnchor, findAnchors, pageMatches} from "../canvasAnchors";

describe("findAnchor / findAnchors", () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        document.body.innerHTML = "";
        history.pushState({}, "", "/courses/12/gradebook/speed_grader");
        errorSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
        jest.resetModules();
    });
    afterEach(() => errorSpy.mockRestore());

    // The module remembers what it has logged for the page, so each test loads a fresh copy.
    const load = () => import("../canvasAnchors");

    it("returns the element and stays quiet when it is there", async () => {
        document.body.innerHTML = '<div data-testid="stats-container"></div>';
        const {findAnchor: find} = await load();
        expect(find("speedGraderStats")).toBe(document.querySelector('[data-testid="stats-container"]'));
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("logs the anchor id, selector, current path and expected page when it is missing", async () => {
        const {findAnchor: find} = await load();
        expect(find("speedGraderStats")).toBeNull();
        expect(errorSpy).toHaveBeenCalledTimes(1);
        const message = errorSpy.mock.calls[0][0] as string;
        expect(message).toContain("speedGraderStats");
        expect(message).toContain('[data-testid="stats-container"]');
        expect(message).toContain("/courses/12/gradebook/speed_grader");
        expect(message).toContain(ANCHORS.speedGraderStats.page);
    });

    it("logs a given anchor once per page load, however often it is looked up", async () => {
        const {findAnchor: find} = await load();
        find("speedGraderStats");
        find("speedGraderStats");
        history.pushState({}, "", "/courses/12");
        find("homeTileImages");
        expect(errorSpy).toHaveBeenCalledTimes(2);
    });

    it("searches inside a given root only", async () => {
        document.body.innerHTML = '<div id="a"></div><div id="b"><div data-testid="stats-container"></div></div>';
        const {findAnchor: find} = await load();
        expect(find("speedGraderStats", document.getElementById("a")!)).toBeNull();
        expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it("findAnchors returns every match, and logs only when there are none", async () => {
        document.body.innerHTML = '<div class="cbt-module-card-img"><img></div><div class="cbt-module-card-img"><img></div>';
        history.pushState({}, "", "/courses/12");
        const {findAnchors: findAll} = await load();
        expect(findAll("homeTileImages")).toHaveLength(2);
        expect(errorSpy).not.toHaveBeenCalled();
        document.body.innerHTML = "";
        expect(findAll("homeTileImages")).toHaveLength(0);
        expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it("anchor() still returns the bare selector", () => {
        expect(anchor("speedGraderStats")).toBe('[data-testid="stats-container"]');
        expect(typeof findAnchor).toBe("function");
        expect(typeof findAnchors).toBe("function");
    });

    it("stays quiet when the page is not one the anchor is expected on", async () => {
        history.pushState({}, "", "/courses/12/modules");
        const {findAnchor: find} = await load();
        expect(find("homeTileHost")).toBeNull();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("waitForAnchor resolves when the element arrives late, without logging", async () => {
        history.pushState({}, "", "/courses/12");
        const {waitForAnchor: wait} = await load();
        const pending = wait("homeTileHost");
        setTimeout(() => document.body.insertAdjacentHTML("beforeend", '<div id="Modules-anchor"></div>'), 20);
        expect(await pending).toBe(document.getElementById("Modules-anchor"));
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("waitForAnchor logs once if the element never arrives", async () => {
        history.pushState({}, "", "/courses/12");
        const {waitForAnchor: wait} = await load();
        expect(await wait("homeTileHost", {timeoutMs: 30})).toBeNull();
        expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it("expects the banner on assignments and discussions too", () => {
        for (const path of ["/courses/12/assignments/5", "/courses/12/discussion_topics/27351722"]) {
            expect(pageMatches(ANCHORS.bannerImage.page, path)).toBe(true);
        }
        expect(pageMatches(ANCHORS.bannerImage.page, "/courses/12/modules")).toBe(false);
    });

    it("never matches the theme editor", () => {
        expect(pageMatches("/accounts/**", "/accounts/1/theme_editor")).toBe(false);
        expect(pageMatches("/**/settings", "/accounts/self/theme_editor/")).toBe(false);
    });

    it("pageMatches handles *, ** and comma-separated alternatives", () => {
        expect(pageMatches("/courses/*", "/courses/12")).toBe(true);
        expect(pageMatches("/courses/*", "/courses/12/modules")).toBe(false);
        expect(pageMatches("/courses/**", "/courses/12/modules")).toBe(true);
        expect(pageMatches("/**/settings, /**/details", "/accounts/1/settings")).toBe(true);
        expect(pageMatches("/courses/*, /courses/*/pages/*", "/courses/12/pages/week-1/")).toBe(true);
    });

    it("keeps the course header and Pages link quiet on SpeedGrader, which has neither", () => {
        const path = "/courses/12/gradebook/speed_grader";
        expect(pageMatches(ANCHORS.courseHeaderButtons.page, path)).toBe(false);
        expect(pageMatches(ANCHORS.pagesNavLink.page, path)).toBe(false);
        expect(pageMatches(ANCHORS.courseHeaderButtons.page, "/courses/12/modules")).toBe(true);
    });

    it("also puts a notice on the page for a real miss, but not on pages it is not expected on", async () => {
        history.pushState({}, "", "/courses/12/modules");
        const {findAnchor: find} = await load();
        find("homeTileHost");
        expect(document.getElementById("lxd-anchor-notice")).toBeNull();
        history.pushState({}, "", "/courses/12");
        find("homeTileHost");
        expect(document.getElementById("lxd-anchor-notice")?.textContent).toContain("home tile regenerate button");
    });
});
