import { Course } from "@ueu/ueu-canvas";
import { fixToToBody, toToTypoTest } from "@publish/fixesAndUpdates/validations/courseContent/toToTypoTest";

const TYPO_BODY = "<h2>How do I earn it?</h2><p>You will need to to complete the final project.</p>";
const FIXED_BODY = "<h2>How do I earn it?</h2><p>You will need to complete the final project.</p>";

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

function makeCourse(pages: FakePage[] = []) {
    return {
        id: 123,
        getPages: jest.fn().mockResolvedValue(pages),
    } as unknown as Course & { getPages: jest.Mock };
}

beforeEach(() => {
    jest.clearAllMocks();
});

describe("fixToToBody", () => {
    it("removes the doubled to", () => {
        expect(fixToToBody(TYPO_BODY)).toBe(FIXED_BODY);
    });

    it("fixes every occurrence", () => {
        expect(fixToToBody("<p>Go to to class.</p><p>Talk to to them.</p>")).toBe(
            "<p>Go to class.</p><p>Talk to them.</p>",
        );
    });

    it("keeps the capital on the first word", () => {
        expect(fixToToBody("<p>To to earn it, finish.</p>")).toBe("<p>To earn it, finish.</p>");
        expect(fixToToBody("<p>TO TO earn it.</p>")).toBe("<p>TO earn it.</p>");
    });

    it("handles line breaks and non-breaking spaces between the words", () => {
        expect(fixToToBody("<p>need to\n to finish</p>")).toBe("<p>need to finish</p>");
        expect(fixToToBody("<p>need to&nbsp;to finish</p>")).toBe("<p>need to finish</p>");
    });

    it("handles to to inside formatting", () => {
        expect(fixToToBody("<p><strong>need to to finish</strong></p>")).toBe("<p><strong>need to finish</strong></p>");
    });

    it("leaves to-do and longer words alone", () => {
        const body = "<p>Add it to to-do lists. Go to tomorrow's class. Into tour.</p>";
        expect(fixToToBody(body)).toBe(body);
    });

    it("leaves URLs and attributes alone", () => {
        const body = '<p><a href="https://example.com/to to" title="to to">a link</a></p>';
        expect(fixToToBody(body)).toBe(body);
    });
});

describe("toToTypoTest.run", () => {
    it("requests page bodies", async () => {
        const course = makeCourse([makePage("how-do-i-earn-it", FIXED_BODY)]);

        await toToTypoTest.run(course);

        expect(course.getPages).toHaveBeenCalledWith({ queryParams: { include: ["body"] } });
    });

    it("does not run when no page slugs end in how-do-i-earn-it", async () => {
        const course = makeCourse([makePage("syllabus", TYPO_BODY)]);

        const result = await toToTypoTest.run(course);

        expect(result.success).toBe("not run");
    });

    it("succeeds when how-do-i-earn-it pages don't have to to", async () => {
        const course = makeCourse([makePage("badge-1-how-do-i-earn-it", FIXED_BODY)]);

        const result = await toToTypoTest.run(course);

        expect(result.success).toBe(true);
    });

    it("fails and links each how-do-i-earn-it page that has to to", async () => {
        const course = makeCourse([
            makePage("badge-1-how-do-i-earn-it", TYPO_BODY, "Badge 1: How do I earn it?"),
            makePage("badge-2-how-do-i-earn-it", FIXED_BODY),
            makePage("badge-3-how-do-i-earn-it", TYPO_BODY),
        ]);

        const result = await toToTypoTest.run(course);

        expect(result.success).toBe(false);
        expect(result.links).toEqual([
            "/courses/123/pages/badge-1-how-do-i-earn-it",
            "/courses/123/pages/badge-3-how-do-i-earn-it",
        ]);
        expect(result.messages).toHaveLength(2);
        expect(result.messages[0].bodyLines[0]).toContain("Badge 1: How do I earn it?");
        expect(result.messages[0].bodyLines[1]).toContain("need to to complete");
    });

    it("ignores pages whose slug doesn't end in how-do-i-earn-it", async () => {
        const course = makeCourse([
            makePage("how-do-i-earn-it-overview", TYPO_BODY),
            makePage("how-do-i-earn-it", FIXED_BODY),
        ]);

        const result = await toToTypoTest.run(course);

        expect(result.success).toBe(true);
    });
});

describe("toToTypoTest.fix", () => {
    it("does not run when no pages have to to", async () => {
        const page = makePage("how-do-i-earn-it", FIXED_BODY);
        const course = makeCourse([page]);

        const result = await toToTypoTest.fix!(course);

        expect(result.success).toBe("not run");
        expect(page.updateContent).not.toHaveBeenCalled();
    });

    it("updates only how-do-i-earn-it pages that have to to", async () => {
        const bad = makePage("badge-1-how-do-i-earn-it", TYPO_BODY);
        const good = makePage("badge-2-how-do-i-earn-it", FIXED_BODY);
        const otherSlug = makePage("about-badges", TYPO_BODY);
        const course = makeCourse([bad, good, otherSlug]);

        const result = await toToTypoTest.fix!(course);

        expect(result.success).toBe(true);
        expect(bad.updateContent).toHaveBeenCalledWith(FIXED_BODY);
        expect(good.updateContent).not.toHaveBeenCalled();
        expect(otherSlug.updateContent).not.toHaveBeenCalled();
    });

    it("reports an error when saving a page fails", async () => {
        const page = makePage("how-do-i-earn-it", TYPO_BODY);
        page.updateContent.mockRejectedValue(new Error("Request failed with 500"));
        const course = makeCourse([page]);

        const result = await toToTypoTest.fix!(course);

        expect(result.success).toBe(false);
        expect(result.messages[0].bodyLines[0]).toContain("Request failed with 500");
        expect(result.links).toEqual(["/courses/123/pages/how-do-i-earn-it"]);
    });
});
