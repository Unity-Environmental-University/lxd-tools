import {ANCHORS, anchor, findAnchor, findAnchors} from "../canvasAnchors";

describe("findAnchor / findAnchors", () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        document.body.innerHTML = "";
        history.pushState({}, "", "/courses/12/gradebook/speed_grader");
        errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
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
        find("courseNavTabs");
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
});
