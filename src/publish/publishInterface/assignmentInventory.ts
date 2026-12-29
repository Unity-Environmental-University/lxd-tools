// Canvas can reuse a shell group and assigns new IDs on copy. Compare names with multiplicity.
async function inventory(courseId: number, resource: "assignments" | "assignment_groups") {
  const path = `/api/v1/courses/${courseId}/${resource}`;
  let url = new URL(path + "?per_page=100", window.location.origin);
  const seen = new Set<string>();
  const rows = new Map<number, {name: string; assignment_group_id?: number}>();
  while (true) {
    if (url.origin !== window.location.origin || url.pathname !== path || seen.has(url.href)) {
      throw new Error("Invalid Canvas pagination link");
    }
    seen.add(url.href);
    const response = await fetch(url.href, { cache: "no-store", redirect: "error" });
    if (!response.ok) throw new Error(`Cannot read ${resource} for course ${courseId} (${response.status})`);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error("Incomplete Canvas inventory");
    for (const row of page) {
      if (!Number.isInteger(row?.id) || rows.has(row.id) || typeof row.name !== "string" || !row.name.trim()) {
        throw new Error("Invalid or duplicate Canvas inventory record");
      }
      rows.set(row.id, row);
    }
    const links = response.headers.get("Link") ?? "";
    const next = links.match(/<([^>]+)>\s*;\s*rel="?next\b/i);
    if (!next) {
      if (/rel\s*=\s*"?next\b/i.test(links)) throw new Error("Incomplete Canvas pagination");
      return rows;
    }
    url = new URL(next[1], url);
  }
}

async function memberships(id: number) {
  const [groups, assignments] = await Promise.all([inventory(id, "assignment_groups"), inventory(id, "assignments")]);
  return Array.from(assignments.values(), assignment => {
    const group = groups.get(assignment.assignment_group_id ?? -1);
    if (!group) throw new Error(`Missing assignment group in course ${id}`);
    return JSON.stringify([group.name, assignment.name]);
  }).sort();
}

export async function verifyAssignmentCopy(sourceId: number, targetId: number) {
  if (sourceId === targetId) throw new Error("Cannot compare the blueprint with itself");
  const [source, target] = await Promise.all([memberships(sourceId), memberships(targetId)]);
  if (source.length !== target.length || source.some((key, i) => key !== target[i])) {
    throw new Error(`Check assignment names and groups in DEV (${source.length}) and BP (${target.length}) before retrying.`);
  }
}
