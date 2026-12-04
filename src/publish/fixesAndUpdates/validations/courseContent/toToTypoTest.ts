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

// "to to" with any whitespace between, in any case. The lookahead skips "to to-do".
// The first word is kept, so "To to" becomes "To".
const toToRegex = /\b(to)\s+to(?![\w-])/gi;

export const toToTypoTest: CourseFixValidation<Course> = {
	name: `"to to" typo`,
	description: `"How do I earn it" pages don't have the doubled word "to to".`,
	run,
	fix,
};

/**
 * Removes the doubled "to" from the page's text nodes. Markup is left alone, and the
 * body is only re-serialized when something changes, so it stays as Canvas stored it.
 */
function removeToTo(body: string): { body: string; mentions: string[] } {
	const container = parseHtmlInert(body);
	const mentions: string[] = [];

	const walker = container.ownerDocument.createTreeWalker(container, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node.textContent ?? "";
		const found = matchHighlights(text, toToRegex);
		if (found.length === 0) continue;
		mentions.push(...found);
		node.textContent = text.replace(toToRegex, "$1");
	}

	return { body: mentions.length > 0 ? container.innerHTML : body, mentions };
}

export function fixToToBody(body: string): string {
	return removeToTo(body).body;
}

function findToTo(body: string): string[] {
	return removeToTo(body).mentions;
}

async function getBadgingPages(course: Course): Promise<Page[]> {
	const pages = await course.getPages({ queryParams: { include: ["body"] } });
	return pages.filter((page) =>
		(page.rawData.url ?? "").toLowerCase().endsWith(slugSuffix),
	);
}

async function run(course: Course): Promise<ValidationResult> {
	const badgingPages = await getBadgingPages(course);
	if (badgingPages.length === 0) {
		return testResult("not run", {
			notFailureMessage: `No pages with a slug ending in "${slugSuffix}" found.`,
		});
	}

	const failureMessage: MessageResult[] = [];
	const links: string[] = [];
	for (const page of badgingPages) {
		const mentions = findToTo(page.body ?? "");
		if (mentions.length === 0) continue;
		failureMessage.push({
			bodyLines: [`${page.title} has "to to":`, ...mentions],
			links: [page.htmlContentUrl],
		});
		links.push(page.htmlContentUrl);
	}

	return testResult(failureMessage.length === 0, {
		failureMessage,
		notFailureMessage: `No "${slugSuffix}" pages have "to to".`,
		links,
	});
}

async function fix(course: Course): Promise<ValidationResult> {
	// Re-fetch instead of using the run result: page objects don't survive
	// serialization through the UI state layer.
	const badPages = (await getBadgingPages(course)).filter(
		(page) => findToTo(page.body ?? "").length > 0,
	);

	if (badPages.length === 0) {
		return testResult("not run", {
			notFailureMessage: `Fix not run because no pages have "to to".`,
		});
	}

	let success = true;
	const messages: MessageResult[] = [];

	for (const page of badPages) {
		const newBody = fixToToBody(page.body ?? "");

		if (findToTo(newBody).length > 0) {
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
			bodyLines: [`Fixed "to to" on ${page.title}`],
			links: [page.htmlContentUrl],
		});
	}

	return { success, messages };
}
