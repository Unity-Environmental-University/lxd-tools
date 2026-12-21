/**
 * @jest-environment jsdom
 */
import { findLearningMaterialsSection } from "../learningMaterialsSection";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

describe("findLearningMaterialsSection", () => {
  it("finds a callout box", () => {
    const section = findLearningMaterialsSection(
      parse(`<div class="cbt-callout-box"><div class="content"><h3>Week 1 Learning Materials Preview</h3></div></div>`),
    );
    expect(section?.kind).toBe("callout");
    expect(section?.nodes).toHaveLength(1);
    expect(section?.scope?.className).toBe("content");
  });

  it("ignores callout boxes that are not the Week 1 section", () => {
    expect(findLearningMaterialsSection(parse(`<div class="cbt-callout-box">Textbook</div>`))).toBeNull();
  });

  it("finds a .content div and the Assigned Materials blocks after its wrapper", () => {
    const section = findLearningMaterialsSection(
      parse(`<div class="wrap scaffold-media-box"><div class="content"><h2>Week 1 Learning Materials Preview</h2></div></div>
        <div class="scaffold-media-box"><h3>Assigned Materials</h3></div><p>after</p>`),
    );
    expect(section?.kind).toBe("content");
    expect(section?.nodes).toHaveLength(2);
    expect(section?.nodes[1].textContent).toContain("Assigned Materials");
  });

  it("finds a bare heading and its siblings up to the Weeks 2 note", () => {
    const section = findLearningMaterialsSection(
      parse(`<div><h3>Week 1 Learning Materials Preview</h3><p>a</p><ul><li>b</li></ul>
        <p>Learning materials for Weeks 2 forward are organized…</p><p>after</p></div>`),
    );
    expect(section?.kind).toBe("heading");
    expect(section?.nodes.map((n) => n.tagName)).toEqual(["H3", "P", "UL"]);
  });

  it("ends a bare heading section at the next heading of the same level", () => {
    const section = findLearningMaterialsSection(
      parse(`<div><h3>Week 1 Learning Materials Preview</h3><p>a</p><h3>Something else</h3><p>b</p></div>`),
    );
    expect(section?.nodes).toHaveLength(2);
  });

  it("returns null when nothing matches", () => {
    expect(findLearningMaterialsSection(parse(`<h3>Grading</h3><p>x</p>`))).toBeNull();
  });
});
