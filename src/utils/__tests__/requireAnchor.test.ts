import {requireAnchor, pageMatches, MISSING_ANCHORS_KEY} from "../requireAnchor";

const SPEED_GRADER_PATH = "/courses/12/gradebook/speed_grader";

const mockData: Record<string, unknown> = {};
const mockLocal = {
    get: jest.fn(async (key: string) => ({[key]: mockData[key]})),
    set: jest.fn(async (values: Record<string, unknown>) => { Object.assign(mockData, values); }),
};
jest.mock("webextension-polyfill", () => ({
    storage: {get local() { return mockLocal; }},
    runtime: {getManifest: () => ({version: "9.9.9"})},
}));

function seed(initial: Record<string, unknown> = {}) {
    for (const k of Object.keys(mockData)) delete mockData[k];
    Object.assign(mockData, initial);
    mockLocal.get.mockClear();
    mockLocal.set.mockClear();
    return mockLocal;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("requireAnchor", () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        document.body.innerHTML = "";
        errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
        seed();
        history.pushState({}, "", SPEED_GRADER_PATH);
    });
    afterEach(() => {
        errorSpy.mockRestore();
        // The module remembers what it reported, so isolate each test.
        jest.resetModules();
    });

    it("resolves immediately when the element is already there", async () => {
        document.body.innerHTML = '<div data-testid="stats-container"></div>';
        const el = await requireAnchor("speedGraderStats", {timeoutMs: 50});
        expect(el).toBe(document.querySelector('[data-testid="stats-container"]'));
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("resolves when the element appears later", async () => {
        const pending = requireAnchor("speedGraderStats", {timeoutMs: 500});
        setTimeout(() => { document.body.innerHTML = '<div data-testid="stats-container"></div>'; }, 10);
        expect(await pending).not.toBeNull();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("looks inside a given root only", async () => {
        document.body.innerHTML = '<div id="a"></div><div id="b"><div data-testid="stats-container"></div></div>';
        const a = document.getElementById("a")!;
        expect(await requireAnchor("speedGraderStats", {root: a, timeoutMs: 20})).toBeNull();
    });

    it("logs and records an always-present anchor that never appears", async () => {
        const storage = seed();
        const {requireAnchor: fresh} = await import("../requireAnchor");
        expect(await fresh("speedGraderStats", {timeoutMs: 20})).toBeNull();
        await flush();
        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(errorSpy.mock.calls[0][0]).toContain("speedGraderStats");
        const saved = (storage.set.mock.calls[0][0] as any)[MISSING_ANCHORS_KEY];
        expect(saved.speedGraderStats).toMatchObject({
            selector: '[data-testid="stats-container"]',
            path: location.pathname,
            extensionVersion: "9.9.9",
        });
    });

    it("keeps earlier records when recording a new one", async () => {
        const storage = seed({[MISSING_ANCHORS_KEY]: {other: {path: "/x"}}});
        const {requireAnchor: fresh} = await import("../requireAnchor");
        await fresh("speedGraderStats", {timeoutMs: 20});
        await flush();
        const saved = (storage.set.mock.calls[0][0] as any)[MISSING_ANCHORS_KEY];
        expect(Object.keys(saved).sort()).toEqual(["other", "speedGraderStats"]);
    });

    it("shows the on-screen alert for an always-present anchor, and not for a conditional one", async () => {
        const {requireAnchor: fresh} = await import("../requireAnchor");
        await fresh("homeTileHost", {timeoutMs: 10});
        expect(document.getElementById("lxd-anchor-alert")).toBeNull();
        await fresh("speedGraderStats", {timeoutMs: 10});
        expect(document.getElementById("lxd-anchor-alert")).not.toBeNull();
    });

    it("stays quiet when the page is not one the anchor belongs to", async () => {
        history.pushState({}, "", "/courses/12/pages/intro");
        const storage = seed();
        const {requireAnchor: fresh} = await import("../requireAnchor");
        expect(await fresh("speedGraderStats", {timeoutMs: 10})).toBeNull();
        await flush();
        expect(errorSpy).not.toHaveBeenCalled();
        expect(document.getElementById("lxd-anchor-alert")).toBeNull();
        expect(storage.set).not.toHaveBeenCalled();
    });

    it("reports an anchor once per page", async () => {
        const {requireAnchor: fresh} = await import("../requireAnchor");
        await fresh("speedGraderStats", {timeoutMs: 10});
        await fresh("speedGraderStats", {timeoutMs: 10});
        expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it("stays quiet for a conditional anchor", async () => {
        const storage = seed();
        const {requireAnchor: fresh} = await import("../requireAnchor");
        expect(await fresh("homeTileHost", {timeoutMs: 20})).toBeNull();
        await flush();
        expect(errorSpy).not.toHaveBeenCalled();
        expect(storage.set).not.toHaveBeenCalled();
    });

    it("still logs when storage fails", async () => {
        const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
        mockLocal.get.mockRejectedValueOnce(new Error("quota"));
        const {requireAnchor: fresh} = await import("../requireAnchor");
        await fresh("speedGraderStats", {timeoutMs: 10});
        await flush();
        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy).toHaveBeenCalled();
        warnSpy.mockRestore();
    });
});

describe("pageMatches", () => {
    it.each([
        ["/courses/*/gradebook/speed_grader", "/courses/12/gradebook/speed_grader", true],
        ["/courses/*/gradebook/speed_grader", "/courses/12/gradebook", false],
        ["/courses/*/gradebook/speed_grader", "/courses/12/34/gradebook/speed_grader", false],
        ["/courses/*/modules", "/courses/12/modules/", true],
        ["/accounts/**", "/accounts/1", true],
        ["/accounts/**", "/accounts/1/courses", true],
        ["/accounts/**", "/courses/1", false],
        ["/**/settings, /**/details", "/courses/1/settings", true],
        ["/**/settings, /**/details", "/accounts/1/details", true],
        ["/**/settings, /**/details", "/settings", true],
        ["/**/settings, /**/details", "/courses/1/settings/extra", false],
        ["/courses/*/rubrics/*", "/courses/1/rubrics/5", true],
        ["/courses/*/rubrics/*", "/courses/1/rubrics", false],
        ["/courses/**", "/courses/1/pages/a.b", true],
    ])("%s vs %s -> %s", (pattern, path, expected) => {
        expect(pageMatches(pattern, path)).toBe(expected);
    });

    it("treats regex characters in a pattern literally", () => {
        expect(pageMatches("/a.b", "/axb")).toBe(false);
        expect(pageMatches("/a.b", "/a.b")).toBe(true);
    });
});
