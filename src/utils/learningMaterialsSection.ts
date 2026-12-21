// Finds the "Week 1 Learning Materials" section of a syllabus. Used by Syllabus Sync and by the Week 1 import buttons,
// so they agree on what the section is.

export const LEARNING_MATERIALS_PHRASE = "week 1 learning materials";

/**
 * The section comes in three shapes:
 *  - "callout": a `.cbt-callout-box` holding the heading, the lecture video and the accordions.
 *  - "content": a `<div class="content">` (heading + lecture video), optionally inside a wrapper that holds nothing else,
 *    followed by sibling `.scaffold-media-box` blocks (Assigned Materials, accordions).
 *  - "heading": no container at all, just a heading followed by sibling paragraphs, lists and so on, up to the
 *    "Learning materials for Weeks 2 forward" note.
 */
export type LearningMaterialsSection = {
	kind: "callout" | "content" | "heading";
	/** Every top-level element of the section, in document order. The first is the section's outermost element. */
	nodes: Element[];
	/** The element that directly holds the heading and its content, for the callout and content shapes. */
	scope: Element | null;
};

const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
// The note that closes the Week 1 section and starts the template's general text
const SECTION_END_NOTE = /learning materials for weeks? 2/i;

const hasPhrase = (el: Element) =>
	el.textContent?.toLowerCase().includes(LEARNING_MATERIALS_PHRASE) ?? false;

const headingLevel = (el: Element) => (/^H[1-6]$/.test(el.tagName) ? Number(el.tagName[1]) : null);

// The blocks that follow a lecture in the "content" shape
function followingMaterialBlocks(el: Element): Element[] {
	const blocks: Element[] = [];
	for (
		let next = el.nextElementSibling;
		next?.tagName === "DIV" && next.classList.contains("scaffold-media-box");
		next = next.nextElementSibling
	) {
		blocks.push(next);
	}
	return blocks;
}

// The "heading" shape: everything after the heading until the Weeks 2 note, a heading of the same or higher level, a
// table or rule, or the end of the parent.
function followingHeadingContent(heading: Element): Element[] {
	const level = headingLevel(heading) ?? 6;
	const rest: Element[] = [];
	for (let next = heading.nextElementSibling; next; next = next.nextElementSibling) {
		const nextLevel = headingLevel(next);
		if (
			SECTION_END_NOTE.test(next.textContent ?? "") ||
			(nextLevel !== null && nextLevel <= level) ||
			next.tagName === "TABLE" ||
			next.tagName === "HR"
		) {
			break;
		}
		rest.push(next);
	}
	return rest;
}

export function findLearningMaterialsSection(
	root: Document | Element,
): LearningMaterialsSection | null {
	const callout = Array.from(root.querySelectorAll(".cbt-callout-box")).find(hasPhrase);
	if (callout) {
		return {
			kind: "callout",
			nodes: [callout],
			scope: callout.querySelector(".content") ?? callout,
		};
	}

	const heading = Array.from(root.querySelectorAll(HEADING_SELECTOR)).find(hasPhrase);
	if (!heading) return null;

	const content = heading.closest(".content");
	if (content && root.contains(content)) {
		// Take the wrapper along when the .content is all it holds
		const parent = content.parentElement;
		const first =
			parent?.tagName === "DIV" &&
			parent.classList.contains("scaffold-media-box") &&
			parent.childElementCount === 1
				? parent
				: content;
		// Assigned Materials follows the lecture, either after it or, when the lecture shares a larger container, after
		// that container.
		const nodes = [first, ...followingMaterialBlocks(first)];
		if (nodes.length === 1 && first.parentElement?.tagName === "DIV") {
			nodes.push(...followingMaterialBlocks(first.parentElement));
		}
		return { kind: "content", nodes, scope: content };
	}

	return { kind: "heading", nodes: [heading, ...followingHeadingContent(heading)], scope: null };
}
