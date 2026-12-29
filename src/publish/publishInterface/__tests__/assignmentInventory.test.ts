import { verifyAssignmentCopy } from "../assignmentInventory";

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

function fixture(mode: string) {
  global.fetch = jest.fn(async (input) => {
    const url = new URL(String(input));
    const bp = url.pathname.includes("/2/");
    const group = bp ? 20 : 10;
    const groups = url.pathname.endsWith("assignment_groups");
    const second = url.searchParams.has("page");
    const more = !groups && !second;
    const broken = bp && second;
    return {
      ok: !(broken && mode === "failed"),
      headers: { get: () => more ? `<${url.href}&page=2>; rel="next"` : null },
      json: async () => groups ? [
        { id: group, name: "Assignments", group_weight: 0 },
        { id: group + 1, name: "Projects", group_weight: 50 },
        { id: group + 2, name: "Empty", group_weight: 0 },
      ] : broken && mode === "missing" ? [] : [{
        id: group + Number(second), name: "Essay",
        assignment_group_id: broken && mode === "moved" ? group : group + Number(second),
      }],
    } as unknown as Response;
  });
}

it("compares both pages by group and assignment names across new Canvas IDs", async () => {
  fixture("valid");
  await verifyAssignmentCopy(1, 2);
  expect(fetch).toHaveBeenCalledTimes(6);
});

it.each(["failed", "missing", "moved"])("blocks a %s second page or assignment", async mode => {
  fixture(mode);
  await expect(verifyAssignmentCopy(1, 2)).rejects.toThrow();
});
