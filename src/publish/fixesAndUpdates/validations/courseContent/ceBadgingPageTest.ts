import { Course, Page } from "@ueu/ueu-canvas";
import { parseHtmlInert } from "@/utils/html";
import { CourseFixValidation } from "../types";
import {
	errorMessageResult,
	matchHighlights,
	MessageResult,
	testResult,
	ValidationResult,
} from "../utils";

const slugSuffix = "how-do-i-earn-it";

export const oldBadgesUrl =
	"https://unity.instructure.com/courses/3266650/pages/about-badges-at-unity-de";
export const newBadgesUrl =
	"https://careeredge.instructure.com/courses/220/pages/about-badges-at-unity-ce";

// Matches the page link, plus the /api/v1/ form Canvas puts in data-api-endpoint, so the
// whole anchor moves to the new course. The lookahead keeps longer slugs from matching.
const oldBadgesUrlRegex =
	/https:\/\/unity\.instructure\.com\/(api\/v1\/)?courses\/3266650\/pages\/about-badges-at-unity-de(?![\w-])/g;
const newBadgesReplace =
	"https://careeredge.instructure.com/$1courses/220/pages/about-badges-at-unity-ce";

// Whole word, uppercase only, so "DE." and "(DE)" match but "DEI" and other languages' "de" don't.
const deWordRegex = /\bDE\b/g;

export const ceBadgingPageTest: CourseFixValidation<Course> = {
	name: `CE "How do I earn it" pages`,
	description: `In career institute courses, "How do I earn it" pages link to the CE badges page instead of the DE one, and say CE instead of DE.`,
	run,
	fix,
};

function hasOldLink(body: string | null | undefined): boolean {
	oldBadgesUrlRegex.lastIndex = 0;
	const found = !!body && oldBadgesUrlRegex.test(body);
	oldBadgesUrlRegex.lastIndex = 0;
	return found;
}

/**
 * Changes whole-word "DE" to "CE" in the text a reader sees: text nodes and link titles.
 * URLs and other attributes are left alone. The body is only re-serialized when
 * something changes, so other markup stays as Canvas stored it.
 */
function relabelDe(body: string): { body: string; mentions: string[] } {
	const container = parseHtmlInert(body);
	const mentions: string[] = [];

	const relabel = (text: string) => {
		const found = matchHighlights(text, deWordRegex);
		if (found.length === 0) return text;
		mentions.push(...found);
		return text.replace(deWordRegex, "CE");
	};

	const walker = container.ownerDocument.createTreeWalker(container, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node.textContent ?? "";
		const relabeled = relabel(text);
		if (relabeled !== text) node.textContent = relabeled;
	}

	for (const link of Array.from(container.querySelectorAll("a[title]"))) {
		const title = link.getAttribute("title") ?? "";
		const relabeled = relabel(title);
		if (relabeled !== title) link.setAttribute("title", relabeled);
	}

	return { body: mentions.length > 0 ? container.innerHTML : body, mentions };
}

export function fixBadgingPageBody(body: string): string {
	const relabeled = relabelDe(body).body;
	oldBadgesUrlRegex.lastIndex = 0;
	return relabeled.replaceAll(oldBadgesUrlRegex, newBadgesReplace);
}

function findProblems(body: string): string[] {
	const problems: string[] = [];
	if (hasOldLink(body)) {
		problems.push("Links to the DE badges page:", ...matchHighlights(body, oldBadgesUrlRegex));
	}
	const { mentions } = relabelDe(body);
	if (mentions.length > 0) problems.push(`Says "DE":`, ...mentions);
	return problems;
}

async function getBadgingPages(course: Course): Promise<Page[]> {
	const pages = await course.getPages({ queryParams: { include: ["body"] } });
	return pages.filter((page) =>
		(page.rawData.url ?? "").toLowerCase().endsWith(slugSuffix),
	);
}

async function run(course: Course): Promise<ValidationResult> {
	if (!course.isCareerInstitute()) {
		return testResult("not run", {
			notFailureMessage: "Not run because course isn't a career institute course.",
		});
	}

	const badgingPages = await getBadgingPages(course);
	if (badgingPages.length === 0) {
		return testResult("not run", {
			notFailureMessage: `No pages with a slug ending in "${slugSuffix}" found.`,
		});
	}

	const failureMessage: MessageResult[] = [];
	const links: string[] = [];
	for (const page of badgingPages) {
		const problems = findProblems(page.body ?? "");
		if (problems.length === 0) continue;
		failureMessage.push({
			bodyLines: [`${page.title}:`, ...problems],
			links: [page.htmlContentUrl],
		});
		links.push(page.htmlContentUrl);
	}

	return testResult(failureMessage.length === 0, {
		failureMessage,
		notFailureMessage: `No "${slugSuffix}" pages link to the DE badges page or say DE.`,
		links,
	});
}

async function fix(course: Course): Promise<ValidationResult> {
	if (!course.isCareerInstitute()) {
		return testResult("not run", {
			notFailureMessage: "Fix not run because course isn't a career institute course.",
		});
	}

	// Re-fetch instead of using the run result: page objects don't survive
	// serialization through the UI state layer.
	const badPages = (await getBadgingPages(course)).filter(
		(page) => findProblems(page.body ?? "").length > 0,
	);

	if (badPages.length === 0) {
		return testResult("not run", {
			notFailureMessage: "Fix not run because no pages need changes.",
		});
	}

	let success = true;
	const messages: MessageResult[] = [];

	for (const page of badPages) {
		const newBody = fixBadgingPageBody(page.body ?? "");

		if (findProblems(newBody).length > 0) {
			success = false;
			messages.push({
				bodyLines: [`Fix broken for ${page.title}`],
				links: [page.htmlContentUrl],
			});
			continue;
		}

		try {
			await page.updateContent(newBody);
		} catch (e) {
			return errorMessageResult(e, [page.htmlContentUrl]);
		}

		messages.push({
			bodyLines: [`Updated ${page.title}`],
			links: [page.htmlContentUrl],
		});
	}

	return { success, messages };
}
