import {buildAnchorReport, resetAnchorAlert, showAnchorAlert} from "../anchorAlert";

const speedGrader = {id: "speedGraderStats", selector: '[data-testid="stats-container"]', feature: "SpeedGrader export buttons"};
const nav = {id: "courseNavTabs", selector: "#left-side #section-tabs", feature: "reporting nav entry"};

const shadow = () => document.getElementById("lxd-anchor-alert")?.shadowRoot ?? null;

describe("anchor alert", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        resetAnchorAlert();
    });

    it("builds a report with the page, version and each missing anchor, without the query string", () => {
        const text = buildAnchorReport(
            [speedGrader, nav],
            {origin: "https://unity.instructure.com", path: "/courses/1/gradebook/speed_grader"},
            "3.3.3",
            new Date("2026-12-16T12:00:00Z"),
            "TestAgent/1",
        );
        expect(text).toContain("Page: https://unity.instructure.com/courses/1/gradebook/speed_grader");
        expect(text).toContain("Extension version: 3.3.3");
        expect(text).toContain("Time: 2026-12-16T12:00:00.000Z");
        expect(text).toContain("- speedGraderStats (SpeedGrader export buttons): [data-testid=\"stats-container\"]");
        expect(text).toContain("- courseNavTabs");
    });

    it("shows an alert that tells the user to contact Learning Technology and holds the report", () => {
        showAnchorAlert(speedGrader, "3.3.3");
        const root = shadow()!;
        expect(root.querySelector('[role="alert"]')).not.toBeNull();
        expect(root.textContent).toContain("Learning Technology");
        expect((root.querySelector("textarea") as HTMLTextAreaElement).value).toContain("speedGraderStats");
    });

    it("keeps a single alert and adds later misses to its report", () => {
        showAnchorAlert(speedGrader);
        showAnchorAlert(nav);
        showAnchorAlert(nav);
        expect(document.querySelectorAll("#lxd-anchor-alert")).toHaveLength(1);
        const text = (shadow()!.querySelector("textarea") as HTMLTextAreaElement).value;
        expect(text).toContain("speedGraderStats");
        expect(text.match(/courseNavTabs/g)).toHaveLength(1);
    });

    it("copies the report to the clipboard", async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {clipboard: {writeText}});
        showAnchorAlert(speedGrader);
        const copy = shadow()!.querySelector("button.primary") as HTMLButtonElement;
        copy.click();
        await Promise.resolve();
        await Promise.resolve();
        expect(writeText).toHaveBeenCalledWith((shadow()!.querySelector("textarea") as HTMLTextAreaElement).value);
        expect(shadow()!.querySelector(".status")!.textContent).toBe("Copied.");
    });

    it("dismisses", () => {
        showAnchorAlert(speedGrader);
        const buttons = shadow()!.querySelectorAll("button");
        (buttons[1] as HTMLButtonElement).click();
        expect(shadow()).toBeNull();
    });
});
