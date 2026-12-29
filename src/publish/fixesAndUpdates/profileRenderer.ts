import { applyPortrait, sourcePortrait } from "./portrait";
import { IProfile } from "@ueu/ueu-canvas/type";
import { IUserData } from "@ueu/ueu-canvas/canvasDataDefs";
import {
	getCurioPageFrontPageProfile,
	getProfileFromPage,
	renderProfileIntoCurioFrontPage,
} from "@ueu/ueu-canvas/profile";
import { parseHtmlInert } from "@/utils/html";

/** Any other data-profile-<key> element on the page, read as plain text under its key. */
export type TemplateProfile = IProfile & { fields: Record<string, string> };

type FacultyPage = Parameters<typeof getProfileFromPage>[0];

type ProfileWithUser = IProfile & {
	user: IUserData;
	fields?: Record<string, string>;
};

/**
 * Data-attribute convention for profile pages. Templates mark elements with
 * these attributes; the renderer finds them and fills in profile content.
 *
 * data-profile-image goes on a wrapper around the <img>, not the <img> itself:
 * Canvas's page renderer strips non-standard data-* attributes from <img> tags
 * (confirmed by inspecting the live rendered DOM vs. the API-fetched page body —
 * the attribute survives in the stored body but never reaches the rendered
 * element), so it never survives on the image element itself, and re-saving
 * through the RCE drops it again on every edit.
 *
 * data-profile-message marks an <a> whose href is set to open Canvas's Inbox
 * compose window addressed to the instructor within the page's own course, so
 * a "Message Instructor" link can be placed anywhere in the page's own layout
 * rather than being a fixed button the extension bolts on separately. Non-<a>
 * elements are left as-is: a static saved page has no JS to wire up a click
 * handler on anything else.
 *
 * data-profile-help marks an element (e.g. a setup instructions box) that
 * should be stripped out the moment a real profile is written — it's for
 * whoever is building the template, not for students viewing the finished
 * page. Any number of elements can carry it.
 *
 * Example template HTML:
 *   <h2 data-profile-name>Instructor Name</h2>
 *   <div data-profile-bio>Bio goes here</div>
 *   <div data-profile-image><img src="placeholder.png" /></div>
 *   <a data-profile-message href="#">Message Instructor</a>
 *   <div data-profile-help>Setup instructions for whoever built this page.</div>
 */
const ATTR = {
	name: "data-profile-name",
	bio: "data-profile-bio",
	image: "data-profile-image",
	message: "data-profile-message",
	help: "data-profile-help",
} as const;

/**
 * Canvas's Inbox compose view, pre-addressed to a user within a course context.
 * Matches the URL Canvas itself generates for the "Message <user> in Canvas"
 * link on a user's course page — confirmed against that link directly, not
 * guessed: plain query params (not a #compose hash), context_id as
 * "course_<id>", and user_id as the bare numeric id (no "user_" prefix).
 */
function inboxComposeUrl(courseId: number, user: IUserData): string {
	const params = new URLSearchParams({
		context_id: `course_${courseId}`,
		user_id: String(user.id),
		user_name: user.name,
	});
	return `/conversations?${params.toString()}`;
}

const ATTR_PREFIX = "data-profile-";
const RESERVED_ATTRS: ReadonlySet<string> = new Set(Object.values(ATTR));

export function hasDataProfileAttributes(html: string): boolean {
	return html.includes(ATTR_PREFIX);
}

function readExtraFields(root: Element): Record<string, string> {
	const fields: Record<string, string> = {};
	for (const node of Array.from(root.querySelectorAll("*"))) {
		for (const { name } of Array.from(node.attributes)) {
			if (!name.startsWith(ATTR_PREFIX) || RESERVED_ATTRS.has(name)) continue;
			const key = name.slice(ATTR_PREFIX.length);
			const text = node.textContent?.trim();
			if (text && !(key in fields)) fields[key] = text;
		}
	}
	return fields;
}

function renderProfileByDataAttributes(
	html: string,
	profile: ProfileWithUser,
	courseId: number,
): string {
	const el = parseHtmlInert(html);

	const nameEl = el.querySelector(`[${ATTR.name}]`);
	if (nameEl && profile.displayName) {
		nameEl.textContent = profile.displayName;
	}

	const bioEl = el.querySelector(`[${ATTR.bio}]`);
	if (bioEl && profile.bio) {
		bioEl.innerHTML = profile.bio;
		if (profile.user?.email) {
			const contact = document.createElement("p");
			contact.textContent = `${profile.displayName} should be contacted during the term using Canvas Inbox, but can be reached after and before the term via their email address: ${profile.user.email}`;
			bioEl.appendChild(contact);
		}
	}

	const imageEl = el.querySelector(`[${ATTR.image}] img`);
	if (imageEl instanceof HTMLImageElement) {
		if (profile.image) {
			imageEl.src = profile.image.src;
			imageEl.alt = profile.image.alt ?? profile.displayName ?? "";
		} else if (profile.imageLink) {
			imageEl.src = profile.imageLink;
		}
	}

	const messageEl = el.querySelector(`[${ATTR.message}]`);
	if (messageEl instanceof HTMLAnchorElement && profile.user) {
		messageEl.href = inboxComposeUrl(courseId, profile.user);
	}

	for (const [key, text] of Object.entries(profile.fields ?? {})) {
		const attr = ATTR_PREFIX + key;
		if (RESERVED_ATTRS.has(attr)) continue;
		for (const node of Array.from(el.querySelectorAll("*"))) {
			if (node.hasAttribute(attr)) node.textContent = text;
		}
	}

	el.querySelectorAll(`[${ATTR.help}]`).forEach((node) => node.remove());

	return el.innerHTML;
}

/**
 * Render a profile into a page's HTML. Detects the page format automatically:
 * - Pages with data-profile-* attributes use the data-attribute renderer
 * - Pages with the Curio "Meet your instructor" structure use the legacy renderer
 *
 * This is the single call site for profile rendering — the format decision
 * is made here, not by the caller.
 */
export function renderProfile(
	html: string,
	profile: ProfileWithUser,
	courseId: number,
): string {
	if (hasDataProfileAttributes(html)) {
		return renderProfileByDataAttributes(html, profile, courseId);
	}
	return renderProfileIntoCurioFrontPage(html, profile);
}

export type ProfileRenderResult =
	| { ok: true; html: string; written: IProfile }
	| { ok: false; problem: string };

const NAMED_ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: "\u00a0",
};

/**
 * Normalise a display name for comparison. The Curio renderer reads names back
 * from `innerHTML`, so they arrive HTML-escaped ("Li &amp; Co"), while data-attribute
 * pages and the requested name are plain text. Decode the character references in
 * a single pass and collapse whitespace so both forms compare equal.
 *
 * This deliberately does not parse the string as HTML: text read from the DOM is
 * never turned back into markup, and decoding once means "&amp;lt;" stays "&lt;".
 * Only the references the HTML serializer emits (plus numeric ones) are decoded.
 *
 * @internal exported for tests
 */
export function normaliseName(text: string): string {
	return text
		.replace(
			/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi,
			(match, dec?: string, hex?: string, name?: string) => {
				if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? match;
				const code = dec ? Number(dec) : parseInt(hex ?? "", 16);
				return code > 0 && code <= 0x10ffff
					? String.fromCodePoint(code)
					: match;
			},
		)
		.replace(/\s+/g, " ")
		.trim();
}

// Curio replaces a marked container or falls back to the first paragraph's parent.
function prepareLegacyTarget(html: string): string | null {
	const root = parseHtmlInert(html);
	const headings = Array.from(root.querySelectorAll("h2")).filter((h) => /meet your instructor/i.test(h.innerHTML));
	if (headings.length !== 1) return null;
	const block = headings[0].nextElementSibling;
	if (!block) return null;
	const slots = block.querySelectorAll(".cbt-instructor-bio");
	if (slots.length > 1) return null;
	if (slots.length === 1) {
		if (slots[0].innerHTML) return html;
		// A non-empty marker keeps Curio inside the explicit slot.
		slots[0].append(root.ownerDocument.createElement("br"));
	} else {
		const placeholders = Array.from(block.querySelectorAll("p")).filter((p) =>
			/^instructor bio coming soon[!.]?$/i.test(p.textContent?.trim() ?? "") && !p.querySelector("a, img, iframe")
		);
		if (placeholders.length !== 1) return null;
		// Mark the existing column so Curio overwrites it without adding a layout layer.
		// Its descendant lookup excludes the block itself, where the fallback already applies.
		const container = placeholders[0].parentElement;
		if (!container) return null;
		if (container === block) {
			if (block.querySelector("p")?.parentElement !== container) return null;
			return html;
		}
		container.classList.add("cbt-instructor-bio");
	}
	return root.innerHTML;
}

export function canReceiveProfile(html: string): boolean {
	if (!hasDataProfileAttributes(html)) return prepareLegacyTarget(html) !== null;
	const root = parseHtmlInert(html);
	const names = root.querySelectorAll(`[${ATTR.name}]`);
	const bios = root.querySelectorAll(`[${ATTR.bio}]`);
	return names.length === 1 && bios.length === 1 &&
		!names[0].contains(bios[0]) && !bios[0].contains(names[0]);
}

/** Preview the chosen page, even when it is a legacy page separate from Home. */
export function readTargetProfile(html: string): IProfile | null {
	if (hasDataProfileAttributes(html)) return readProfileFromPage(html);
	const prepared = prepareLegacyTarget(html);
	return prepared ? getCurioPageFrontPageProfile(prepared) : null;
}

/**
 * renderProfile, but reads the result back: legacy pages throw when the
 * "Meet your instructor" section is missing and silently skip the bio and
 * image when their elements are missing, so a render that returns HTML has
 * not necessarily written anything.
 */
export function renderProfileVerified(
	html: string,
	profile: ProfileWithUser,
	courseId: number,
): ProfileRenderResult {
	let rendered: string;
	try {
		const target = hasDataProfileAttributes(html) ? html : prepareLegacyTarget(html);
		if (target === null) {
			return { ok: false, problem: "No unique instructor bio slot found. Check the bio placeholder." };
		}
		if (profile.sourcePage && !profile.imageLink) {
			return { ok: false, problem: "Missing or ambiguous Faculty Bios photo. Mark one portrait wrapper with data-profile-image." };
		}
		const src = profile.imageLink ?? profile.image?.src;
		rendered = renderProfile(target, { ...profile, image: undefined, imageLink: null }, courseId);
		if (src) {
			try {
				rendered = applyPortrait(rendered, src, profile.image?.alt || profile.displayName || "");
			} catch (error) {
				return { ok: false, problem: error instanceof Error ? error.message : "Cannot apply portrait" };
			}
		}
	} catch {
		return {
			ok: false,
			problem: "Couldn't find the profile section on the page",
		};
	}
	const written = hasDataProfileAttributes(rendered)
		? readProfileFromPage(rendered)
		: getCurioPageFrontPageProfile(rendered);
	const nameLanded =
		!profile.displayName ||
		normaliseName(written?.displayName ?? "") ===
			normaliseName(profile.displayName);
	if (!written || !nameLanded) {
		return {
			ok: false,
			problem: `"${profile.displayName}" did not land on the page`,
		};
	}
	// Both renderers can append contact details after the biography.
	if (profile.bio && !written.bio?.startsWith(parseHtmlInert(profile.bio).innerHTML)) {
		return { ok: false, problem: "Biography did not land on the page. Check the instructor bio placeholder." };
	}
	return { ok: true, html: rendered, written };
}

/**
 * Read a profile from a page's HTML, if it uses the data-attribute convention.
 * Returns null for legacy Curio pages — caller should use
 * getCurioPageFrontPageProfile directly for that format instead of guessing.
 */
export function readProfileFromPage(
	html: string,
	user?: IUserData,
): TemplateProfile | null {
	if (!hasDataProfileAttributes(html)) return null;
	return readProfileByDataAttributes(html, user);
}

function readProfileByDataAttributes(
	html: string,
	user?: IUserData,
): TemplateProfile {
	const el = parseHtmlInert(html);

	const nameEl = el.querySelector(`[${ATTR.name}]`);
	const bioEl = el.querySelector(`[${ATTR.bio}]`);
	const imageEl = el.querySelector(`[${ATTR.image}] img`);

	return {
		user,
		displayName: nameEl?.textContent?.trim() || null,
		bio: bioEl?.innerHTML ?? null,
		imageLink: imageEl instanceof HTMLImageElement ? imageEl.src : null,
		fields: readExtraFields(el),
	};
}

/** Resolve each source field independently so portrait-only tags preserve legacy text. */
export function profileFromFacultyPage(
	page: FacultyPage,
	user: IUserData,
): IProfile {
	const root = parseHtmlInert(page.body ?? "");
	const tagged = readProfileFromPage(page.body ?? "", user);
	const portrait = sourcePortrait(root);
	const legacy = tagged?.bio && tagged.displayName ? null : getProfileFromPage(page, user);
	return {
		...tagged,
		user,
		sourcePage: page,
		displayName: tagged?.displayName?.trim() || legacy?.displayName?.trim() || page.title?.trim() || null,
		bio: tagged?.bio || legacy?.bio || null,
		imageLink: portrait?.getAttribute("src")?.trim() ? portrait.src : null,
	};
}
