import { hasDataProfileAttributes } from "./profileRenderer";
import { parseHtmlInert } from "@/utils/html";
import { create } from "zustand";
import { Course } from "@ueu/ueu-canvas/course/Course";
import { Page } from "@ueu/ueu-canvas/content/pages/Page";
import { getCourseData } from "@ueu/ueu-canvas/course";
import { IPageData } from "@ueu/ueu-canvas/content/pages/types";
import { fetchJson } from "@ueu/ueu-canvas/fetch/fetchJson";
import apiWriteConfig from "@ueu/ueu-canvas/fetch/apiWriteConfig";

/**
 * Per-course cached data. Fetched once per course, reused by profile application,
 * validations, and anything else that reads course content.
 *
 * Pages are cached with bodies included — the body is needed for data-attribute
 * scanning and profile rendering. For courses with many pages this is the expensive
 * call; the cache is what makes it a one-time cost.
 *
 * Keyed by "{instance}:{courseId}" to support multiple Canvas instances.
 * The default instance covers the current browser context.
 */
interface CourseCacheEntry {
  course: Course;
  pages?: Page[];
  syllabus?: string;
  frontPage?: Page | null;
}

const DEFAULT_INSTANCE = "default";

type CourseKey = `${string}:${number}`;

function courseKey(courseId: number, instance: string = DEFAULT_INSTANCE): CourseKey {
  return `${instance}:${courseId}`;
}

interface CourseDataState {
  cache: Record<CourseKey, CourseCacheEntry>;

  getOrLoadCourse: (courseId: number, instance?: string) => Promise<CourseCacheEntry>;
  getPages: (courseId: number, instance?: string) => Promise<Page[]>;
  getSyllabus: (courseId: number, instance?: string) => Promise<string>;
  getFrontPage: (courseId: number, instance?: string) => Promise<Page | null>;
  getPageBySlug: (courseId: number, slug: string, instance?: string) => Promise<Page | null>;
  invalidate: (courseId: number, instance?: string) => void;
  clear: () => void;
}

export const useCourseDataStore = create<CourseDataState>((set, get) => ({
  cache: {},

  getOrLoadCourse: async (courseId: number, instance?: string) => {
    const key = courseKey(courseId, instance);
    const existing = get().cache[key];
    if (existing) return existing;

    const data = await getCourseData(courseId, {
      queryParams: { include: ["total_students"] },
    });
    const course = new Course(data);
    const entry: CourseCacheEntry = { course };
    set((s) => ({ cache: { ...s.cache, [key]: entry } }));
    return entry;
  },

  getPages: async (courseId: number, instance?: string) => {
    const key = courseKey(courseId, instance);
    const entry = await get().getOrLoadCourse(courseId, instance);
    if (entry.pages) return entry.pages;

    const pages = await entry.course.getPages({
      queryParams: { include: ["body"] },
    });
    const updated = { ...entry, pages };
    set((s) => ({ cache: { ...s.cache, [key]: updated } }));
    return pages;
  },

  getSyllabus: async (courseId: number, instance?: string) => {
    const key = courseKey(courseId, instance);
    const entry = await get().getOrLoadCourse(courseId, instance);
    if (entry.syllabus !== undefined) return entry.syllabus;

    const syllabus = await entry.course.getSyllabus();
    const updated = { ...entry, syllabus };
    set((s) => ({ cache: { ...s.cache, [key]: updated } }));
    return syllabus;
  },

  getFrontPage: async (courseId: number, instance?: string) => {
    const key = courseKey(courseId, instance);
    const entry = await get().getOrLoadCourse(courseId, instance);
    if (entry.frontPage !== undefined) return entry.frontPage;

    const frontPage = await entry.course.getFrontPage();
    const updated = { ...entry, frontPage };
    set((s) => ({ cache: { ...s.cache, [key]: updated } }));
    return frontPage;
  },

  getPageBySlug: async (courseId: number, slug: string, instance?: string) => {
    const pages = await get().getPages(courseId, instance);
    return pages.find((p) => (p.rawData as IPageData).url === slug) ?? null;
  },

  invalidate: (courseId: number, instance?: string) => {
    const key = courseKey(courseId, instance);
    set((s) => {
      const { [key]: _, ...rest } = s.cache;
      return { cache: rest };
    });
  },

  clear: () => set({ cache: {} }),
}));

/**
 * The data-attribute convention for profile-bearing pages.
 * A page whose body contains any of these is a profile target.
 */
const PROFILE_DATA_ATTRS = [
  "data-profile-name",
  "data-profile-bio",
  "data-profile-image",
];

export type ProfilePageResult =
  | { status: "found"; slug: string; blueprintPageId: number }
  | { status: "none" }
  | { status: "ambiguous"; candidates: string[] };

function hasBioSlot(page: Page): boolean {
  const root = parseHtmlInert(page.body ?? "");
  if (root.querySelector("[data-profile-bio]")) return true;
  if (hasDataProfileAttributes(page.body ?? "")) return false;
  const heading = Array.from(root.querySelectorAll("h2")).find((h) => /meet your instructor/i.test(h.textContent ?? ""));
  return !!heading?.nextElementSibling?.querySelector(".cbt-instructor-bio, p");
}

/**
 * Scan a blueprint's pages to find which page slug carries profile data attributes.
 *
 * CE prefers Meet Your Instructor and uses Home as a backup. When a section
 * is supplied, inspect its actual layout but retain the blueprint IDs for locks.
 */
export async function findProfilePageSlug(
  blueprintCourseId: number, instance?: string, sectionId?: number
): Promise<ProfilePageResult> {
  const pages = await useCourseDataStore.getState().getPages(blueprintCourseId, instance);

  const matches = pages.filter((page) => PROFILE_DATA_ATTRS.some((attr) => (page.body ?? "").includes(attr)));

  const origin = instance ?? window.location.origin;
  if (origin === "https://careeredge.instructure.com" || origin === "https://careeredge.test.instructure.com") {
    const candidates = sectionId === undefined ? pages : await useCourseDataStore.getState().getPages(sectionId, instance);
    const bySlug = new Map(candidates.map((page) => [(page.rawData as IPageData).url, page]));
    const homes = pages.filter((page) => {
      const data = page.rawData as IPageData;
      return data.url === "home" || data.front_page;
    });
    const dedicated = pages.filter((page) => (page.rawData as IPageData).url === "meet-your-instructor");
    const other = matches.filter((page) => !homes.includes(page) && !dedicated.includes(page));
    for (const group of [dedicated, other, homes]) {
      const usable = group.filter((page) => {
        const target = bySlug.get((page.rawData as IPageData).url);
        return target && hasBioSlot(target);
      });
      if (usable.length > 1) {
        return { status: "ambiguous", candidates: usable.map((page) => (page.rawData as IPageData).url) };
      }
      if (usable.length === 1) {
        const data = usable[0].rawData as IPageData;
        return { status: "found", slug: data.url, blueprintPageId: data.page_id };
      }
    }
    return { status: "none" };
  }

  if (matches.length === 1) {
    const rawData = matches[0].rawData as IPageData;
    return { status: "found", slug: rawData.url, blueprintPageId: rawData.page_id };
  }

  if (matches.length > 1) {
    return { status: "ambiguous", candidates: matches.map((page) => (page.rawData as IPageData).url) };
  }

  // Fallback: no tagged pages found. Try home page for legacy courses.
  // Canvas front_page_url is the slug (e.g. "home"), not a full URL.
  if (pages.length > 0) {
    const homePage = pages.find((page) => {
      const rawData = page.rawData as IPageData;
      return rawData.url === "home" || rawData.front_page === true;
    });
    if (homePage) {
      const rawData = homePage.rawData as IPageData;
      return { status: "found", slug: rawData.url, blueprintPageId: rawData.page_id };
    }
  }

  return { status: "none" };
}

/**
 * Fetch a specific page from a section by slug. Uses the store cache when the
 * section's pages are already loaded; otherwise does a targeted single-page fetch.
 */
export async function getProfilePage(courseId: number, slug: string, instance?: string): Promise<Page | null> {
  return useCourseDataStore.getState().getPageBySlug(courseId, slug, instance);
}

/**
 * Set whether a single wiki page on a blueprint is restricted (locked) from being
 * changed in associated courses. blueprintPageId is the page's id on the blueprint
 * course itself (see ProfilePageResult.blueprintPageId), not on an associated section.
 *
 * The profile page (which may be the home page) is deliberately left unlocked
 * so associated sections can write profile data.
 */
export async function restrictBlueprintPage(
  blueprintCourseId: number,
  blueprintPageId: number,
  restricted: boolean
): Promise<void> {
  const url = `/api/v1/courses/${blueprintCourseId}/blueprint_templates/default/restrict_item`;
  await fetchJson(
    url,
    apiWriteConfig("PUT", {
      content_type: "wiki_page",
      content_id: blueprintPageId,
      restricted,
    })
  );
}
