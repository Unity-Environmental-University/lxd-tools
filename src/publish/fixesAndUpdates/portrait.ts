import { parseHtmlInert } from "@/utils/html";
import { fetchJson } from "@ueu/ueu-canvas/fetch/fetchJson";

export function sourcePortrait(root: Element) {
  const wrappers = root.querySelectorAll("[data-profile-image]");
  const images = Array.from(root.querySelectorAll<HTMLImageElement>("img"));
  if (wrappers.length) {
    const marked = root.querySelectorAll<HTMLImageElement>("[data-profile-image] img");
    return wrappers.length === 1 && marked.length === 1 ? marked[0] : null;
  }
  const candidates = images.filter(img => !img.closest(".cbt-banner-image") && !/banner/i.test(img.alt));
  return candidates.length === 1 ? candidates[0] : null;
}

function targetPortrait(root: Element) {
  const wrappers = root.querySelectorAll("[data-profile-image]");
  if (wrappers.length > 1 || (!wrappers.length && root.querySelector("[data-profile-bio], [data-profile-name]"))) return null;
  const scope = wrappers[0] ?? Array.from(root.querySelectorAll("h2"))
    .find(h => /meet your instructor/i.test(h.textContent ?? ""))?.nextElementSibling;
  const images = Array.from(scope?.querySelectorAll("img") ?? [])
    .filter(img => !img.closest(".cbt-instructor-bio, [data-profile-bio]"));
  return images.length === 1 ? images[0] : null;
}

function identity(src: string) {
  const url = new URL(src, window.location.origin);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid portrait URL");
  const file = url.pathname.match(/^\/(?:api\/v1\/)?(?:courses\/\d+\/)?files\/(\d+)(?:\/|$)/);
  const endpoint = file && url.origin === window.location.origin ? url.origin + "/api/v1/files/" + file[1] : null;
  return { endpoint, key: endpoint ?? url.href };
}

export function applyPortrait(html: string, src: string, alt: string) {
  const root = parseHtmlInert(html);
  const img = targetPortrait(root);
  if (!img) throw new Error("Missing or ambiguous target portrait. Mark one image wrapper with data-profile-image.");
  const { endpoint } = identity(src);
  img.src = src;
  img.alt = alt;
  for (const attr of ["srcset", "data-api-endpoint", "data-api-returntype", "data-src"]) img.removeAttribute(attr);
  if (endpoint) {
    img.setAttribute("data-api-endpoint", endpoint);
    img.setAttribute("data-api-returntype", "File");
  }
  return root.innerHTML;
}

export async function verifySavedPortrait(courseId: number, slug: string, expected: string) {
  const page = await fetchJson(`/api/v1/courses/${courseId}/pages/${encodeURIComponent(slug)}`, {
    fetchInit: { cache: "no-store" },
  });
  const img = targetPortrait(parseHtmlInert(page.body ?? ""));
  const endpoint = img?.getAttribute("data-api-endpoint");
  if (!img?.getAttribute("src") || identity(img.src).key !== identity(expected).key ||
      (endpoint && identity(endpoint).key !== identity(expected).key)) {
    throw new Error("Saved portrait does not match the Faculty Bios photo. Check the section page.");
  }
}
