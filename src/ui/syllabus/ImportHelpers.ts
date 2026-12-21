import {
  findLearningMaterialsSection,
  LEARNING_MATERIALS_PHRASE,
  type LearningMaterialsSection,
} from "@/utils/learningMaterialsSection";

// helper functions for extracting & importing content into syllabus body

// takes html string, parses it, and returns the first HTMLElement with class "cbt-video-container"
export function extractContentFromHTML(html: string, query: string): HTMLElement[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const elements = Array.from(doc.querySelectorAll<HTMLElement>(query));
  elements.forEach((element) => {
    const iframe = element?.querySelector<HTMLIFrameElement>("iframe");
    // should only be one iframe in each the video container
    // resize to video to fit in syllabus if iframe found
    if (iframe) {
      iframe.removeAttribute("width");
      iframe.removeAttribute("height");
      iframe.removeAttribute("style");
      iframe.style.width = "300px";
      iframe.style.height = "200px";
    }
  });

  return elements;
}

const isHeading = (el: Element) => /^H[1-6]$/.test(el.tagName);
const hasSectionPhrase = (el: Element) =>
  el.textContent?.toLowerCase().includes(LEARNING_MATERIALS_PHRASE) ?? false;

// takes a body, removes everything but the section's heading and <p> elements in
// the bodies week 1 learning mats section. Used to clear the section
// before we import the new/current wk 1 learning mats
// if we fail to locate the section we return the same syllabus body passed
export function clearMatsSection(syllabusBody: string): string {
  const parser = new DOMParser();
  const syllabusDoc = parser.parseFromString(syllabusBody, "text/html");

  const section = findLearningMaterialsSection(syllabusDoc);

  if (!section) {
    console.error("Could not find 'Week 1 Learning Materials' section in syllabus");
    return syllabusBody;
  }

  if (section.scope) {
    const scope = section.scope;
    Array.from(scope.children).forEach((child) => {
      if (isHeading(child)) {
        if (!hasSectionPhrase(child)) child.remove(); // remove headings that aren't the section header
      } else if (child.tagName === "P") {
        child.innerHTML = ""; // clear content, keep the element - p used as reference point
      } else {
        child.remove(); // remove all other elements
      }
    });
    // Assigned Materials blocks that sit after the section's container belong to the section too
    section.nodes.filter((node) => !node.contains(scope)).forEach((node) => node.remove());

    // add a <p> if none exist so we have a reference point for where to insert the new content
    if (!scope.querySelector(":scope > p")) {
      scope.appendChild(syllabusDoc.createElement("p"));
    }
  } else {
    // Just a heading followed by loose content: keep the heading, drop the rest, and leave one empty <p> after it
    const [heading, ...rest] = section.nodes;
    rest.forEach((node) => node.remove());
    heading.insertAdjacentElement("afterend", syllabusDoc.createElement("p"));
  }

  return syllabusDoc.body.innerHTML;
}

// the section's <p>s and the first element matching the selector, whichever shape the section has
function queryLearningMaterialsSection(section: LearningMaterialsSection, selector: string) {
  const roots = section.scope ? [section.scope] : section.nodes;
  const within = (query: (root: Element) => Element[]) => roots.flatMap(query);
  return {
    paragraphs: within((root) => [
      ...(root.tagName === "P" ? [root] : []),
      ...Array.from(root.querySelectorAll("p")),
    ]),
    first: within((root) => [
      ...(root.matches(selector) ? [root] : []),
      ...Array.from(root.querySelectorAll(selector)),
    ])[0] as Element | undefined,
  };
}

// takes a syllabus, an html element, a selector string, and an insert position,
// removes the [bulleted list] placeholder from the "Week 1 Learning Materials" section,
// and inserts the provided html element into the section of the syllabus specified by the selector and position
// if we fail to locate the section we return the same syllabus body passed
export function importContentIntoSyllabus(
  syllabusBody: string,
  content: HTMLElement[],
  selector: string,
  position: InsertPosition
): string {
  const parser = new DOMParser();
  const syllabusDoc = parser.parseFromString(syllabusBody, "text/html");

  const section = findLearningMaterialsSection(syllabusDoc);

  if (!section) {
    console.error("Could not find 'Week 1 Learning Materials' section in syllabus");
    return syllabusBody;
  }

  const { paragraphs, first: insertionPoint } = queryLearningMaterialsSection(section, selector);

  // remove the [bulleted list] placeholder
  paragraphs.forEach((p) => {
    if (p.textContent?.includes("[bulleted list]")) {
      p.remove();
    }
    if (p.textContent?.includes("The following learning materials will")) {
      // TODO dropdown titles instead of this
      p.textContent = "Please watch the overview video(s) for context on the learning materials below:";
    }
  });

  // insert content
  content.reverse(); // reverse to maintain order when inserting
  if (insertionPoint) {
    content.forEach((element) => {
      insertionPoint.insertAdjacentElement(position, element);
    });
  } else {
    console.error(`Could not find insertion point with selector "${selector}"`);
  }

  const newBody = syllabusDoc.body.innerHTML;

  return newBody;
}
