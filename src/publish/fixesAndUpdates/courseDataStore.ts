import { canReceiveProfile } from "./profileRenderer";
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

export type ProfilePageResult =
  | { status: "found"; slug: string; blueprintPageId: number }
  | { status: "none" }
  | { status: "ambiguous"; candidates: string[] };

/** Match usable section layouts to blueprint IDs for locks. Home is a fallback. */
export async function findProfilePageSlug(
  blueprintCourseId: number, instance?: string, sectionId?: number
): Promise<ProfilePageResult> {
  const pages = await useCourseDataStore.getState().getPages(blueprintCourseId, instance);

  const targets = sectionId === undefined ? pages : await useCourseDataStore.getState().getPages(sectionId, instance);
  // Check each course separately. The slug must identify both the lock and the write target.
  const duplicates = new Set<string>();
  function indexPages(coursePages: Page[]) {
    const index = new Map<string, Page>();
    for (const page of coursePages) {
      const slug = (page.rawData as IPageData).url;
      if (index.has(slug)) duplicates.add(slug);
      else index.set(slug, page);
    }
    return index;
  }
  const blueprint = indexPages(pages);
  const bySlug = targets === pages ? blueprint : indexPages(targets);
  if (duplicates.size) return { status: "ambiguous", candidates: Array.from(duplicates) };

  const usable = pages.map((page) => page.rawData as IPageData).filter(({ url }) => {
    const target = bySlug.get(url);
    return target && canReceiveProfile(target.body ?? "");
  });
  const dedicated = usable.filter((page) => !page.front_page && page.url !== "home");
  const candidates = dedicated.length ? dedicated : usable;
  if (!candidates.length) return { status: "none" };
  if (candidates.length > 1) {
    return { status: "ambiguous", candidates: candidates.map((page) => page.url) };
  }
  const [page] = candidates;
  return { status: "found", slug: page.url, blueprintPageId: page.page_id };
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
