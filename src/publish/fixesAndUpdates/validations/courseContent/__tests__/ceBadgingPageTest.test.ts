import { Course } from "@ueu/ueu-canvas";
import {
    ceBadgingPageTest,
    fixBadgingPageBody,
    newBadgesUrl,
    oldBadgesUrl,
} from "@publish/fixesAndUpdates/validations/courseContent/ceBadgingPageTest";

const OLD_API_URL = "https://unity.instructure.com/api/v1/courses/3266650/pages/about-badges-at-unity-de";
const NEW_API_URL = "https://careeredge.instructure.com/api/v1/courses/220/pages/about-badges-at-unity-ce";

function linkTo(
    href: string,
    { label = "DE", api, text }: { label?: string; api?: string; text?: string } = {},
) {
    return (
        `<p>Learn more on <a title="About Badges at Unity ${label}" href="${href}"` +
        (api ? ` data-api-endpoint="${api}" data-api-returntype="Page"` : "") +
        `>${text ?? `About Badges at Unity ${label}`}</a>.</p>`
    );
}

const pageBody = (label: string, href: string, api: string) =>
    `<h2>How do I earn it?</h2><p>This badge is part of the ${label} program.</p>${linkTo(href, { label, api })}`;

const OLD_BODY = pageBody("DE", oldBadgesUrl, OLD_API_URL);
const NEW_BODY = pageBody("CE", newBadgesUrl, NEW_API_URL);

function makePage(slug: string, body: string, title = slug) {
    return {
        title,
        body,
        rawData: { url: slug },
        htmlContentUrl: `/courses/123/pages/${slug}`,
        updateContent: jest.fn().mockResolvedValue({}),
    };
}

type FakePage = ReturnType<typeof makePage>;

function makeCourse({ careerInstitute = true, pages = [] as FakePage[] } = {}) {
    return {
        id: 123,
        isCareerInstitute: () => careerInstitute,
        getPages: jest.fn().mockResolvedValue(pages),
    } as unknown as Course & { getPages: jest.Mock };
}

beforeEach(() => {
    jest.clearAllMocks();
});

describe("fixBadgingPageBody", () => {
    it("swaps the link, the Canvas API endpoint, and DE for CE in the page text, link text, and title", () => {
        expect(fixBadgingPageBody(OLD_BODY)).toBe(NEW_BODY);
    });

    it("replaces every link", () => {
        const body = linkTo(oldBadgesUrl) + linkTo(oldBadgesUrl);
        const expected = linkTo(newBadgesUrl, { label: "CE" }) + linkTo(newBadgesUrl, { label: "CE" });
        expect(fixBadgingPageBody(body)).toBe(expected);
    });

    it("keeps anything after the slug, like a query string", () => {
        const body = linkTo(`${oldBadgesUrl}?module_item_id=5`);
        expect(fixBadgingPageBody(body)).toBe(linkTo(`${newBadgesUrl}?module_item_id=5`, { label: "CE" }));
    });

    it("leaves links with a longer slug alone", () => {
        const body = linkTo(`${oldBadgesUrl}-archive`, { label: "CE" });
        expect(fixBadgingPageBody(body)).toBe(body);
    });

    it("leaves the same slug in another course alone", () => {
        const body = linkTo("https://unity.instructure.com/courses/999/pages/about-badges-at-unity-de", { label: "CE" });
        expect(fixBadgingPageBody(body)).toBe(body);
    });

    it("updates link text that is the URL itself", () => {
        const body = linkTo(oldBadgesUrl, { text: oldBadgesUrl });
        expect(fixBadgingPageBody(body)).toBe(linkTo(newBadgesUrl, { label: "CE", text: newBadgesUrl }));
    });

    it("relabels DE next to punctuation and inside formatting", () => {
        const body = "<p>Earn your (DE) badge. Unity DE, <strong>DE</strong></p><p>DE</p>";
        expect(fixBadgingPageBody(body)).toBe("<p>Earn your (CE) badge. Unity CE, <strong>CE</strong></p><p>CE</p>");
    });

    it("relabels DE between non-breaking spaces", () => {
        expect(fixBadgingPageBody("<p>Unity&nbsp;DE&nbsp;badges</p>")).toBe("<p>Unity&nbsp;CE&nbsp;badges</p>");
    });

    it("only relabels whole-word, uppercase DE", () => {
        const body = "<p>DEI, DEs, and de badges</p>";
        expect(fixBadgingPageBody(body)).toBe(body);
    });

    it("leaves DE in URLs and other attributes alone", () => {
        const body = '<p><img src="https://example.com/DE/badge.png" alt="badge"><a href="https://example.com/DE">CE badges</a></p>';
        expect(fixBadgingPageBody(body)).toBe(body);
    });
});

describe("ceBadgingPageTest.run", () => {
    it("does not run for courses that aren't career institute", async () => {
        const course = makeCourse({
            careerInstitute: false,
            pages: [makePage("module-1-how-do-i-earn-it", OLD_BODY)],
        });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe("not run");
        expect(course.getPages).not.toHaveBeenCalled();
    });

    it("requests page bodies", async () => {
        const course = makeCourse({ pages: [makePage("how-do-i-earn-it", NEW_BODY)] });

        await ceBadgingPageTest.run(course);

        expect(course.getPages).toHaveBeenCalledWith({ queryParams: { include: ["body"] } });
    });

    it("does not run when no page slugs end in how-do-i-earn-it", async () => {
        const course = makeCourse({ pages: [makePage("syllabus", OLD_BODY)] });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe("not run");
    });

    it("succeeds when how-do-i-earn-it pages already use the CE link and say CE", async () => {
        const course = makeCourse({ pages: [makePage("badge-1-how-do-i-earn-it", NEW_BODY)] });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe(true);
    });

    it("fails and links each how-do-i-earn-it page that needs changes", async () => {
        const course = makeCourse({
            pages: [
                makePage("badge-1-how-do-i-earn-it", OLD_BODY, "Badge 1: How do I earn it?"),
                makePage("badge-2-how-do-i-earn-it", NEW_BODY),
                makePage("badge-3-how-do-i-earn-it", OLD_BODY),
            ],
        });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe(false);
        expect(result.links).toEqual([
            "/courses/123/pages/badge-1-how-do-i-earn-it",
            "/courses/123/pages/badge-3-how-do-i-earn-it",
        ]);
        expect(result.messages).toHaveLength(2);
        expect(result.messages[0].bodyLines[0]).toContain("Badge 1: How do I earn it?");
        expect(result.messages[0].bodyLines).toContain("Links to the DE badges page:");
        expect(result.messages[0].bodyLines).toContain(`Says "DE":`);
    });

    it("fails when the page has the CE link but the text still says DE", async () => {
        const body = `<p>Part of the DE program.</p>${linkTo(newBadgesUrl, { label: "CE" })}`;
        const course = makeCourse({ pages: [makePage("how-do-i-earn-it", body)] });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe(false);
        expect(result.messages[0].bodyLines).not.toContain("Links to the DE badges page:");
        expect(result.messages[0].bodyLines).toContain(`Says "DE":`);
    });

    it("fails when the page says CE but still has the DE link", async () => {
        const body = linkTo(oldBadgesUrl, { label: "CE" });
        const course = makeCourse({ pages: [makePage("how-do-i-earn-it", body)] });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe(false);
        expect(result.messages[0].bodyLines).toContain("Links to the DE badges page:");
        expect(result.messages[0].bodyLines).not.toContain(`Says "DE":`);
    });

    it("ignores pages whose slug doesn't end in how-do-i-earn-it", async () => {
        const course = makeCourse({
            pages: [
                makePage("how-do-i-earn-it-overview", OLD_BODY),
                makePage("how-do-i-earn-it", NEW_BODY),
            ],
        });

        const result = await ceBadgingPageTest.run(course);

        expect(result.success).toBe(true);
    });
});

describe("ceBadgingPageTest.fix", () => {
    it("does not run for courses that aren't career institute", async () => {
        const page = makePage("how-do-i-earn-it", OLD_BODY);
        const course = makeCourse({ careerInstitute: false, pages: [page] });

        const result = await ceBadgingPageTest.fix!(course);

        expect(result.success).toBe("not run");
        expect(course.getPages).not.toHaveBeenCalled();
        expect(page.updateContent).not.toHaveBeenCalled();
    });

    it("does not run when no pages need changes", async () => {
        const page = makePage("how-do-i-earn-it", NEW_BODY);
        const course = makeCourse({ pages: [page] });

        const result = await ceBadgingPageTest.fix!(course);

        expect(result.success).toBe("not run");
        expect(page.updateContent).not.toHaveBeenCalled();
    });

    it("updates only how-do-i-earn-it pages that need changes", async () => {
        const bad = makePage("badge-1-how-do-i-earn-it", OLD_BODY);
        const good = makePage("badge-2-how-do-i-earn-it", NEW_BODY);
        const otherSlug = makePage("about-badges", OLD_BODY);
        const course = makeCourse({ pages: [bad, good, otherSlug] });

        const result = await ceBadgingPageTest.fix!(course);

        expect(result.success).toBe(true);
        expect(bad.updateContent).toHaveBeenCalledWith(NEW_BODY);
        expect(good.updateContent).not.toHaveBeenCalled();
        expect(otherSlug.updateContent).not.toHaveBeenCalled();
    });

    it("fixes a page that only has DE in its text", async () => {
        const page = makePage("how-do-i-earn-it", "<p>Part of the DE program.</p>");
        const course = makeCourse({ pages: [page] });

        const result = await ceBadgingPageTest.fix!(course);

        expect(result.success).toBe(true);
        expect(page.updateContent).toHaveBeenCalledWith("<p>Part of the CE program.</p>");
    });

    it("reports an error when saving a page fails", async () => {
        const page = makePage("how-do-i-earn-it", OLD_BODY);
        page.updateContent.mockRejectedValue(new Error("Request failed with 500"));
        const course = makeCourse({ pages: [page] });

        const result = await ceBadgingPageTest.fix!(course);

        expect(result.success).toBe(false);
        expect(result.messages[0].bodyLines[0]).toContain("Request failed with 500");
        expect(result.links).toEqual(["/courses/123/pages/how-do-i-earn-it"]);
    });
});
