import { getCourseById } from "@ueu/ueu-canvas";
import { syncSyllabusWithResult } from "../syncSyllabus";

// Mock for the external canvas module
type AnyObj = any;
let mockTemplateCourse: AnyObj;
let mockCourseInstance: AnyObj;
let templateCourseForId: (id: number) => AnyObj;

// Most of these tests only care whether the sync succeeded
const syncSyllabus = async (course: Parameters<typeof syncSyllabusWithResult>[0]) =>
	(await syncSyllabusWithResult(course)).success;

jest.mock("@ueu/ueu-canvas", () => {
	// A minimal Course class placeholder to satisfy TS types if needed
	class Course {}
	return {
		Course,
		getCourseById: jest.fn((id: number) => templateCourseForId(id)),
	};
});

describe("syncSyllabus", () => {
	beforeEach(() => {
		// Reset mocks before each test
		mockTemplateCourse = {
			getSyllabus: jest.fn(),
		};
		mockCourseInstance = {
			getSyllabus: jest.fn(),
			changeSyllabus: jest.fn(),
			isUndergrad: () => true,
			isGrad: () => false,
			isCareerInstitute: () => false,
		};

		// Default behavior: template returns templateHtml, course returns courseHtml
		// These will be overridden per test as needed
		templateCourseForId = (id: number) => {
			if (id === 7775658) {
				return mockTemplateCourse;
			}
			return mockCourseInstance;
		};
	});

	test("success path: merges course and template syllabi and calls changeSyllabus", async () => {
		// Build HTMLs that resemble realistic syllabi
		const templateHtml = `
      <html><body>
        <div class="cbt-banner-image"><img src="template-banner.jpg"/></div>
        <table data-course-meta><tr><td>Template meta</td></tr></table>
        <div class="cbt-callout-box">Week 1 Learning Materials Preview</div>
      </body></html>
    `;

		const courseHtml = `
      <html><body>
        <div class="cbt-banner-image"><img src="course-banner.jpg"/></div>
        <table data-course-meta><tr><td>Course meta</td></tr></table>
        <div class="cbt-callout-box">Week 1 Learning Materials Preview<div>LM_CONTENT</div></div>
      </body></html>
    `;

		// Attach mock implementations for this test
		mockTemplateCourse.getSyllabus = jest.fn(async () => templateHtml);
		mockCourseInstance.getSyllabus = jest.fn(async () => courseHtml);
		mockCourseInstance.changeSyllabus = jest.fn();

		// Factory must return template when the undergrad template (7775658) is requested
		templateCourseForId = (id: number) => {
			if (id === 7775658) return mockTemplateCourse;
			return mockCourseInstance;
		};

		const result = await syncSyllabus(mockCourseInstance);

		expect(result).toBe(true);
		expect(mockCourseInstance.changeSyllabus).toHaveBeenCalled();

		const args = (mockCourseInstance.changeSyllabus as jest.Mock).mock
			.calls[0][0];

		// Ensure the final syllabus contains the meta table from the course (outerHTML)
		const parser = new DOMParser();
		const courseDoc = parser.parseFromString(courseHtml, "text/html");
		const courseMetaTable = courseDoc.querySelector("table[data-course-meta]");
		const metaTableOuter = courseMetaTable ? courseMetaTable.outerHTML : "";
		expect(args).toContain(metaTableOuter);

		// Ensure LM content from course is injected into the template LM container
		expect(args).toContain("LM_CONTENT");
	});

	test("failure path: missing meta table or learning materials box returns false and does not call changeSyllabus", async () => {
		// Missing meta table triggers early return
		const courseHtmlMissingMeta = `
      <html><body>
        <div class="cbt-banner-image"><img src="course-banner.jpg"/></div>
        <div class="cbt-callout-box">Week 1 Learning Materials Preview</div>
      </body></html>
    `;

		mockCourseInstance.getSyllabus = jest.fn(async () => courseHtmlMissingMeta);
		mockCourseInstance.changeSyllabus = jest.fn();

		const result = await syncSyllabus(mockCourseInstance);

		expect(result).toBe(false);
		expect(mockCourseInstance.changeSyllabus).not.toHaveBeenCalled();
	});

	describe("Week 1 section without a callout box", () => {
		const bareWeek1 = (body: string) =>
			`<div class="content"><h2>Week 1 Learning Materials Preview</h2>${body}</div>`;
		const run = async (templateBody: string, courseBody: string) => {
			mockTemplateCourse.getSyllabus = jest.fn(async () => `<html><body>
				<table data-course-meta><tr><td>Template meta</td></tr></table>${templateBody}</body></html>`);
			mockCourseInstance.getSyllabus = jest.fn(async () => `<html><body>
				<table data-course-meta><tr><td>Course meta</td></tr></table>${courseBody}</body></html>`);
			mockCourseInstance.changeSyllabus = jest.fn();
			const result = await syncSyllabus(mockCourseInstance);
			return { result, saved: mockCourseInstance.changeSyllabus.mock.calls[0]?.[0] as string };
		};

		test("finds a bare .content section by its heading and keeps the course's version", async () => {
			const { result, saved } = await run(bareWeek1("<p>TEMPLATE_LM</p>"), bareWeek1("<p>COURSE_LM</p>"));
			expect(result).toBe(true);
			expect(saved).toContain("COURSE_LM");
			expect(saved).not.toContain("TEMPLATE_LM");
			expect(saved).toContain("Course meta");
		});

		test("swaps in the whole section when the template wraps it in a callout box", async () => {
			const { result, saved } = await run(
				`<div class="cbt-callout-box">Week 1 Learning Materials Preview<p>TEMPLATE_LM</p></div>`,
				bareWeek1("<p>COURSE_LM</p>"),
			);
			expect(result).toBe(true);
			expect(saved).toContain("COURSE_LM");
			expect(saved).not.toContain("TEMPLATE_LM");
			expect(saved).toContain('<div class="content"><h2>Week 1 Learning Materials Preview</h2>');
		});
	});

	describe("Week 1 section with sibling Assigned Materials blocks", () => {
		const bareWithSiblings = (tag: string) =>
			`<div class="cbt-media-container"><div class="content"><h2>Week 1 Learning Materials Preview</h2><p>${tag}_LECTURE</p></div></div>` +
			`<div class="scaffold-media-box cbt-content"><h3>Assigned Materials</h3><p>${tag}_ASSIGNED</p></div>` +
			`<p>WEEKS_2_NOTE_${tag}</p>`;
		const calloutBox = (tag: string) =>
			`<div class="cbt-callout-box"><div class="content"><h3>Week 1 Learning Materials Preview</h3><p>${tag}_ALL</p></div></div><p>WEEKS_2_NOTE_${tag}</p>`;
		const run = async (templateBody: string, courseBody: string) => {
			mockTemplateCourse.getSyllabus = jest.fn(async () => `<html><body>
				<table data-course-meta><tr><td>T</td></tr></table>${templateBody}</body></html>`);
			mockCourseInstance.getSyllabus = jest.fn(async () => `<html><body>
				<table data-course-meta><tr><td>C</td></tr></table>${courseBody}</body></html>`);
			mockCourseInstance.changeSyllabus = jest.fn();
			const ok = await syncSyllabus(mockCourseInstance);
			return { ok, saved: mockCourseInstance.changeSyllabus.mock.calls[0]?.[0] as string };
		};

		test("bare course section carries its Assigned Materials into a callout-box template", async () => {
			const { ok, saved } = await run(calloutBox("TEMPLATE"), bareWithSiblings("COURSE"));
			expect(ok).toBe(true);
			expect(saved).toContain("COURSE_LECTURE");
			expect(saved).toContain("COURSE_ASSIGNED");
			expect(saved).not.toContain("TEMPLATE_ALL");
			expect(saved).toContain("WEEKS_2_NOTE_TEMPLATE");
			expect(saved).not.toContain("WEEKS_2_NOTE_COURSE");
		});

		test("callout-box course section replaces a bare template section and its Assigned Materials", async () => {
			const { ok, saved } = await run(bareWithSiblings("TEMPLATE"), calloutBox("COURSE"));
			expect(ok).toBe(true);
			expect(saved).toContain("COURSE_ALL");
			expect(saved).not.toContain("TEMPLATE_LECTURE");
			expect(saved).not.toContain("TEMPLATE_ASSIGNED");
			expect(saved).toContain("WEEKS_2_NOTE_TEMPLATE");
		});

		test("keeps Assigned Materials when the wrapper has no cbt-media-container class", async () => {
			const wrapped = (tag: string) =>
				`<div class="scaffold-media-box cbt-content"><div class="content"><h2>Week 1 Learning Materials Preview</h2><p>${tag}_LECTURE</p></div></div>` +
				`<div class="scaffold-media-box cbt-content"><h3>Assigned Materials</h3><p>${tag}_ASSIGNED</p></div><p>WEEKS_2_NOTE_${tag}</p>`;
			const { ok, saved } = await run(wrapped("TEMPLATE"), wrapped("COURSE"));
			expect(ok).toBe(true);
			expect(saved).toContain("COURSE_ASSIGNED");
			expect(saved).not.toContain("TEMPLATE_ASSIGNED");
			expect(saved).toContain("WEEKS_2_NOTE_TEMPLATE");
		});

		test("keeps Assigned Materials when the lecture shares a container with other content", async () => {
			const shared = (tag: string) =>
				`<div class="cbt-table"><table><tr><td>${tag}_POLICIES</td></tr></table>` +
				`<div class="content"><h2>Week 1 Learning Materials Preview</h2><p>${tag}_LECTURE</p></div></div>` +
				`<div class="scaffold-media-box cbt-content"><h3>Assigned Materials</h3><p>${tag}_ASSIGNED</p></div><p>WEEKS_2_NOTE_${tag}</p>`;
			const { ok, saved } = await run(shared("TEMPLATE"), shared("COURSE"));
			expect(ok).toBe(true);
			expect(saved).toContain("COURSE_ASSIGNED");
			expect(saved).toContain("COURSE_LECTURE");
			expect(saved).not.toContain("TEMPLATE_ASSIGNED");
			expect(saved).not.toContain("TEMPLATE_LECTURE");
			expect(saved).toContain("TEMPLATE_POLICIES"); // the surrounding template content is untouched
			expect(saved).not.toContain("COURSE_POLICIES");
		});

		test("bare heading section (no container) in the course is carried into a callout-box template", async () => {
			const headingOnly = `<div class="cbt-table"><table><tr><td>COURSE_POLICIES</td></tr></table>
				<h3><strong>Week 1 Learning Materials Preview</strong></h3><p>COURSE_INTRO</p><ul><li>COURSE_LIST</li></ul>
				<p><strong>Learning materials for Weeks 2 forward are organized with the rest of the class.</strong></p><p>COURSE_DISCUSSION_NOTE</p></div>`;
			const { ok, saved } = await run(calloutBox("TEMPLATE"), headingOnly);
			expect(ok).toBe(true);
			expect(saved).toContain("COURSE_INTRO");
			expect(saved).toContain("COURSE_LIST");
			expect(saved).not.toContain("TEMPLATE_ALL");
			expect(saved).not.toContain("COURSE_DISCUSSION_NOTE"); // template's closing text is kept, the course's is not
			expect(saved).not.toContain("COURSE_POLICIES");
		});

		test("two bare sections: the course's lecture and assigned materials replace the template's", async () => {
			const { ok, saved } = await run(bareWithSiblings("TEMPLATE"), bareWithSiblings("COURSE"));
			expect(ok).toBe(true);
			expect(saved).toContain("COURSE_ASSIGNED");
			expect(saved).not.toContain("TEMPLATE_ASSIGNED");
			expect(saved).not.toContain("TEMPLATE_LECTURE");
		});
	});

	describe("template selection", () => {
		const html = `<html><body>
			<table data-course-meta><tr><td>m</td></tr></table>
			<div class="cbt-callout-box">Week 1 Learning Materials Preview</div>
		</body></html>`;

		const types = (u: boolean, g: boolean, ci: boolean) => ({
			isUndergrad: () => u,
			isGrad: () => g,
			isCareerInstitute: () => ci,
		});

		test.each([
			["undergrad", types(true, false, false), 7775658],
			["grad", types(false, true, false), 7773747],
			["career institute", types(false, false, true), 225],
		])("%s course uses template %i", async (_name, flags, id) => {
			(getCourseById as jest.Mock).mockClear();
			templateCourseForId = () => ({ getSyllabus: async () => html });
			const course = {
				...flags,
				getSyllabus: async () => html,
				changeSyllabus: jest.fn(),
			};

			expect(await syncSyllabus(course as any)).toBe(true);
			expect(getCourseById).toHaveBeenCalledWith(id);
		});

		test("returns false when the course matches no type", async () => {
			const course = {
				...types(false, false, false),
				getSyllabus: async () => html,
				changeSyllabus: jest.fn(),
			};

			expect(await syncSyllabus(course as any)).toBe(false);
			expect(course.changeSyllabus).not.toHaveBeenCalled();
		});
	});
});
