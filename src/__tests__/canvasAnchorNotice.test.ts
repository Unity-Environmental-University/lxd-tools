import {reportMissingAnchor} from "../canvasAnchorNotice";

const miss = {id: "homeTileHost", selector: "#Modules-anchor", page: "/courses/*", feature: "home tile regenerate button", owner: "unity-content"};

describe("anchor notice", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        history.pushState({}, "", "/courses/12");
    });

    it("shows one panel that lists every miss, naming the affected features", () => {
        reportMissingAnchor(miss);
        reportMissingAnchor({...miss, id: "bannerImage", feature: "banner image resizer"});
        const panels = document.querySelectorAll("#lxd-anchor-notice");
        expect(panels).toHaveLength(1);
        expect(panels[0].textContent).toContain("home tile regenerate button");
        expect(panels[0].textContent).toContain("banner image resizer");
    });

    it("copies a report with the page, selector and feature", async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {clipboard: {writeText}});
        reportMissingAnchor(miss);
        const copy = [...document.querySelectorAll("button")].find((b) => b.textContent === "Copy details")!;
        copy.click();
        await Promise.resolve();
        expect(writeText).toHaveBeenCalledTimes(1);
        const text = writeText.mock.calls[0][0] as string;
        expect(text).toContain("#Modules-anchor");
        expect(text).toContain("/courses/12");
        expect(text).toContain("home tile regenerate button");
    });

    it("can be dismissed", () => {
        reportMissingAnchor(miss);
        [...document.querySelectorAll("button")].find((b) => b.textContent === "Dismiss")!.click();
        expect(document.getElementById("lxd-anchor-notice")).toBeNull();
    });
});
