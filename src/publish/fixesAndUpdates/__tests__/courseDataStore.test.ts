import { DEFAULT_INSTANCES } from "../../../canvasInstances";
import { useCourseDataStore, findProfilePageSlug, getProfilePage } from "../courseDataStore";
import { Page } from "@ueu/ueu-canvas/content/pages/Page";
import { Course } from "@ueu/ueu-canvas/course/Course";
import { getCourseData } from "@ueu/ueu-canvas/course";
import { IPageData } from "@ueu/ueu-canvas/content/pages/types";

jest.mock("@ueu/ueu-canvas/course", () => ({
  getCourseData: jest.fn(),
}));

const mockGetCourseData = getCourseData as jest.MockedFunction<typeof getCourseData>;

function makePage(opts: { url: string; title: string; body?: string; front_page?: boolean; page_id?: number }): IPageData {
  return {
    page_id: opts.page_id ?? Math.floor(Math.random() * 100000),
    url: opts.url,
    title: opts.title,
    body: opts.body ?? "",
    updated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    front_page: opts.front_page ?? false,
  } as IPageData;
}

function mockCourseWithPages(courseId: number, pages: IPageData[]) {
  const mockCourse = {
    id: courseId,
    name: `Test Course ${courseId}`,
    getPages: jest.fn().mockResolvedValue(
      pages.map((p) => new Page(p, courseId))
    ),
    getFrontPage: jest.fn().mockResolvedValue(
      (() => {
        const fp = pages.find((p) => p.front_page);
        return fp ? new Page(fp, courseId) : null;
      })()
    ),
    getSyllabus: jest.fn().mockResolvedValue("<p>Test syllabus</p>"),
  };

  mockGetCourseData.mockResolvedValue({ id: courseId, name: `Test Course ${courseId}` } as any);
  jest.spyOn(Course.prototype, "getPages").mockImplementation(mockCourse.getPages);
  jest.spyOn(Course.prototype, "getFrontPage").mockImplementation(mockCourse.getFrontPage);
  jest.spyOn(Course.prototype, "getSyllabus").mockImplementation(mockCourse.getSyllabus);

  return mockCourse;
}

beforeEach(() => {
  useCourseDataStore.getState().clear();
  jest.restoreAllMocks();
});

describe("useCourseDataStore", () => {
  it("caches pages after first fetch", async () => {
    const pages = [makePage({ url: "front", title: "Front", front_page: true })];
    const mock = mockCourseWithPages(1001, pages);

    const first = await useCourseDataStore.getState().getPages(1001);
    const second = await useCourseDataStore.getState().getPages(1001);

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(mock.getPages).toHaveBeenCalledTimes(1);
  });

  it("caches syllabus after first fetch", async () => {
    const mock = mockCourseWithPages(1002, []);

    const first = await useCourseDataStore.getState().getSyllabus(1002);
    const _second = await useCourseDataStore.getState().getSyllabus(1002);

    expect(first).toBe("<p>Test syllabus</p>");
    expect(mock.getSyllabus).toHaveBeenCalledTimes(1);
  });

  it("keys by instance so two instances of same courseId stay separate", async () => {
    const pagesA = [makePage({ url: "home-a", title: "Home A", front_page: true, body: "Instance A" })];
    const pagesB = [makePage({ url: "home-b", title: "Home B", front_page: true, body: "Instance B" })];

    mockCourseWithPages(1003, pagesA);
    const resultA = await useCourseDataStore.getState().getPages(1003, "instance-a");

    mockCourseWithPages(1003, pagesB);
    const resultB = await useCourseDataStore.getState().getPages(1003, "instance-b");

    expect(resultA[0].body).toBe("Instance A");
    expect(resultB[0].body).toBe("Instance B");
  });

  it("invalidate clears one course", async () => {
    mockCourseWithPages(1004, [makePage({ url: "p", title: "P" })]);
    await useCourseDataStore.getState().getPages(1004);

    expect(useCourseDataStore.getState().cache["default:1004"]).toBeDefined();
    useCourseDataStore.getState().invalidate(1004);
    expect(useCourseDataStore.getState().cache["default:1004"]).toBeUndefined();
  });

  it("getPageBySlug finds a page by its Canvas slug", async () => {
    const pages = [
      makePage({ url: "instructor-profile", title: "Instructor", body: "<div data-profile-name>Hi</div>" }),
      makePage({ url: "front", title: "Front Page", front_page: true }),
    ];
    mockCourseWithPages(1005, pages);

    const found = await useCourseDataStore.getState().getPageBySlug(1005, "instructor-profile");
    expect(found).not.toBeNull();
    expect(found!.title).toBe("Instructor");

    const missing = await useCourseDataStore.getState().getPageBySlug(1005, "nonexistent");
    expect(missing).toBeNull();
  });
});

const profileOrigins = new Set([
  ...Object.values(DEFAULT_INSTANCES).map(({ origin }) => origin),
  "https://careeredge.test.instructure.com",
]);

describe.each(Array.from(profileOrigins))("findProfilePageSlug on %s", (site) => {
  it.each([
    [true, "meet-your-instructor", 53],
    [false, "home", 51],
  ] as const)("resolves the legacy page with instructor layout %s", async (hasLayout, slug, blueprintPageId) => {
    mockCourseWithPages(2005, [
      makePage({ url: "home", title: "Home", front_page: true, page_id: 51, body: '<h2 data-profile-name></h2><div data-profile-bio></div>' }),
      makePage({
        url: "meet-your-instructor", title: "Meet Your Instructor", page_id: 53,
        body: hasLayout
          ? '<h2>Meet Your Instructor!</h2><div class="row"><div><img></div><div><p>Instructor bio coming soon!</p></div></div>'
          : "<h2>Meet Your Instructor!</h2>",
      }),
    ]);
    expect(await findProfilePageSlug(2005, site))
      .toEqual({ status: "found", slug, blueprintPageId });
  });

  it.each([
    "<div data-profile-bio></div>",
    "<h2>Meet Your Instructor!</h2><div><p>Office hours</p><a>Policies</a></div>",
    "<h2>Meet Your Instructor!</h2><div><p>Instructor bio coming soon!</p><p>Instructor bio coming soon!</p></div>",
  ])("uses Home when the dedicated page cannot safely receive a profile: %s", async (body) => {
    mockCourseWithPages(2010, [
      makePage({ url: "meet-your-instructor", title: "Instructor", body }),
      makePage({ url: "home", title: "Home", page_id: 21, body: "<h2 data-profile-name></h2><div data-profile-bio></div>" }),
    ]);
    expect(await findProfilePageSlug(2010, site))
      .toEqual({ status: "found", slug: "home", blueprintPageId: 21 });
  });

  it("uses the section layout and matching blueprint ID", async () => {
    const home = makePage({ url: "home", title: "Home", page_id: 12, body: "<h2 data-profile-name></h2><div data-profile-bio></div>" });
    const primary = makePage({ ...home, url: "meet-your-instructor", page_id: 13 });
    mockCourseWithPages(2006, [home, primary]);
    expect(await findProfilePageSlug(2006, site)).toMatchObject({ slug: primary.url, blueprintPageId: 13 });
    mockCourseWithPages(2007, [{ ...home, page_id: 99 }]);
    expect(await findProfilePageSlug(2006, site, 2007)).toEqual({ status: "found", slug: "home", blueprintPageId: 12 });
    mockCourseWithPages(2008, [{ ...home, body: "<p>Welcome</p>" }]);
    expect(await findProfilePageSlug(2006, site, 2008)).toEqual({ status: "none" });
  });

  it("finds a page with data-profile attributes", async () => {
    const pages = [
      makePage({ url: "front", title: "Front Page", front_page: true }),
      makePage({
        url: "meet-your-instructor",
        title: "Meet Your Instructor",
        page_id: 555,
        body: '<div data-profile-name>Name</div><div data-profile-bio>Bio</div>',
      }),
    ];
    mockCourseWithPages(2001, pages);

    const result = await findProfilePageSlug(2001, site);
    expect(result).toEqual({ status: "found", slug: "meet-your-instructor", blueprintPageId: 555 });
  });

  it("falls back to front page when no page has data-profile attributes", async () => {
    const pages = [
      makePage({ url: "front", title: "Front Page", front_page: true, page_id: 25101, body: "<h2>Meet Your Instructor!</h2><div><p>Instructor bio coming soon!</p></div>" }),
      makePage({ url: "other", title: "Other Page", body: "<p>Nothing here</p>" }),
    ];
    mockCourseWithPages(2002, pages);

    const result = await findProfilePageSlug(2002, site);
    expect(result).toEqual({ status: "found", slug: "front", blueprintPageId: 25101 });
  });

  it("rejects duplicate blueprint slugs even when only one copy is the front page", async () => {
    const body = "<div data-profile-name></div><div data-profile-bio></div>";
    const page = makePage({ url: "faculty", title: "Faculty", body, page_id: 30 });
    mockCourseWithPages(2013, [page, { ...page, page_id: 31, front_page: true }]);
    await useCourseDataStore.getState().getPages(2013, site);
    mockCourseWithPages(2014, [{ ...page, page_id: 40 }]);

    expect(await findProfilePageSlug(2013, site, 2014)).toEqual({
      status: "ambiguous", candidates: ["faculty"],
    });
  });

  it.each([true, false])("rejects duplicate section slugs before Home fallback (usable first: %s)", async (usableFirst) => {
    const body = "<div data-profile-name></div><div data-profile-bio></div>";
    const primary = makePage({ url: "faculty", title: "Faculty", body, page_id: 10 });
    const home = makePage({ url: "home", title: "Home", body, page_id: 11 });
    const usable = { ...primary, page_id: 20 };
    const unsafe = { ...primary, page_id: 21, body: "<p>Office hours</p>" };
    mockCourseWithPages(2011, [primary, home]);
    await useCourseDataStore.getState().getPages(2011, site);
    mockCourseWithPages(2012, [...(usableFirst ? [usable, unsafe] : [unsafe, usable]), { ...home, page_id: 22 }]);

    expect(await findProfilePageSlug(2011, site, 2012)).toEqual({
      status: "ambiguous", candidates: ["faculty"],
    });
  });

  it("rejects duplicate layouts regardless of slug", async () => {
    const body = "<div data-profile-name>Name</div><div data-profile-bio>Bio</div>";
    const first = makePage({ url: "meet-your-instructor", title: "Instructor", body });
    const copy = makePage({ url: "faculty-2", title: "Instructor", body, page_id: 77 });
    mockCourseWithPages(2004, [first, copy, makePage({ url: "home", title: "Home", body })]);
    expect(await findProfilePageSlug(2004, site)).toEqual({
      status: "ambiguous", candidates: ["meet-your-instructor", "faculty-2"],
    });
    mockCourseWithPages(2009, [{ ...first, body: "<p>Welcome</p>" }, copy]);
    expect(await findProfilePageSlug(2004, site, 2009)).toEqual({
      status: "found", slug: "faculty-2", blueprintPageId: 77,
    });
  });

  it("reports \"none\" when there are no pages at all", async () => {
    mockCourseWithPages(2003, []);
    const result = await findProfilePageSlug(2003, site);
    expect(result).toEqual({ status: "none" });
  });
});

describe("getProfilePage", () => {
  it("returns the page matching the slug", async () => {
    const pages = [
      makePage({ url: "instructor-bio", title: "Bio Page", body: "<div data-profile-bio>Hello</div>" }),
      makePage({ url: "front", title: "Front", front_page: true }),
    ];
    mockCourseWithPages(3001, pages);

    const page = await getProfilePage(3001, "instructor-bio");
    expect(page).not.toBeNull();
    expect(page!.title).toBe("Bio Page");
  });
});
