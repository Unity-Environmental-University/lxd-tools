import React, { act } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Temporal } from "temporal-polyfill";
import { parseStartDateInput, UpdateStartDate } from "../UpdateStartDate";
import { Course } from "@ueu/ueu-canvas/course/Course";
import {
  getStartDateAssignments,
  getStartDateFromSyllabus,
  updatedDateSyllabusHtml,
} from "@ueu/ueu-canvas/course/changeStartDate";
import { updateAssignmentDueDates } from "@ueu/ueu-canvas/content/assignments";

// Mock dependencies
jest.mock("react-datepicker", () => (props: any) => (
  <input
    data-testid="date-picker"
    type="text"
    //value={props.value}
    onChange={(e) => props.onChange(new Date(e.target.value))}
  />
));

jest.mock("@ueu/ueu-canvas/course/modules", () => ({
  changeModuleLockDate: jest.fn(),
  moduleGenerator: jest.fn(),
}));

jest.mock("@/date", () => ({
  oldDateToPlainDate: jest.fn((date: Date) => Temporal.PlainDate.from(date.toISOString().split("T")[0])),
}));

jest.mock("@ueu/ueu-canvas/content/assignments", () => ({
  assignmentDataGen: jest.fn(),
  updateAssignmentDueDates: jest.fn(async () => []),
}));

jest.mock("@ueu/ueu-canvas/fetch/getPagedDataGenerator", () => ({
  getPagedDataGenerator: jest.fn(async function* () {}),
}));

jest.mock("@ueu/ueu-canvas/canvasUtils", () => ({
  ...jest.requireActual("@ueu/ueu-canvas/canvasUtils"),
  renderAsyncGen: jest.fn(async () => [{ id: 1 }]),
}));

jest.mock("@ueu/ueu-canvas/course/changeStartDate", () => ({
  getStartDateAssignments: jest.fn(),
  getStartDateFromSyllabus: jest.fn(),
  updatedDateSyllabusHtml: jest.fn(() => ({ html: "<p>updated</p>", changedText: [] })),
  MalformedSyllabusError: class MalformedSyllabusError extends Error {},
}));

jest.mock("@ueu/ueu-canvas/content/BaseContentItem", () => ({
  BaseContentItem: jest.fn(),
}));

jest.mock("@ueu/ueu-canvas/content/discussions/Discussion", () => ({
  Discussion: jest.fn().mockImplementation(() => ({
    offsetPublishDelay: jest.fn(),
  })),
}));

describe("parseStartDateInput", () => {
  test("accepts shorthand month/day input using the current year", () => {
    const parsed = parseStartDateInput("10/4");

    expect(parsed).not.toBeNull();
    expect(parsed?.getMonth()).toBe(9);
    expect(parsed?.getDate()).toBe(4);
    expect(parsed?.getFullYear()).toBe(new Date().getFullYear());
  });

  test.each(["10/45", "10/45/2026", "02/29/2025", "10/4/20", "10/"])(
    "rejects invalid or incomplete input: %s",
    (value) => {
      expect(parseStartDateInput(value)).toBeNull();
    }
  );

  test("accepts a complete valid date", () => {
    expect(parseStartDateInput("10/04/2026")).toEqual(new Date(2026, 9, 4));
  });
});

describe("UpdateStartDate", () => {
  const originalStart = new Temporal.PlainDate(2024, 7, 1);
  let course: Course;
  let refreshCourse: jest.Mock;
  let startLoading: jest.Mock;
  let endLoading: jest.Mock;

  beforeEach(() => {
    course = {
      id: 1,
      getSyllabus: jest.fn().mockResolvedValue("<p>syllabus</p>"),
      changeSyllabus: jest.fn(),
    } as unknown as Course;
    refreshCourse = jest.fn();
    startLoading = jest.fn();
    endLoading = jest.fn();
    // The assignments and the syllabus agree, so there is no mismatch error and the editor renders.
    (getStartDateAssignments as jest.Mock).mockResolvedValue(originalStart);
    (getStartDateFromSyllabus as jest.Mock).mockReturnValue(originalStart);
  });

  const renderComponent = async (props: { isDisabled?: boolean } = {}) => {
    await act(async () => {
      render(
        <UpdateStartDate
          course={course}
          isDisabled={props.isDisabled ?? false}
          startLoading={startLoading}
          endLoading={endLoading}
          refreshCourse={refreshCourse}
          setStartDateOutcome={jest.fn()}
          setAffectedItems={jest.fn()}
          setUnaffectedItems={jest.fn()}
          setFailedItems={jest.fn()}
        />
      );
    });
    // The component renders its controls only after the start dates have loaded.
    await screen.findByText("Change Start Date");
  };

  const pickDate = async (value: string) => {
    await act(async () => fireEvent.change(screen.getByTestId("date-picker"), { target: { value } }));
  };

  test("renders correctly", async () => {
    await renderComponent();

    expect(screen.getByText("Change Start Date")).toBeInTheDocument();
    expect(screen.getByText("Update dates of assignments, announcements, and on syllabus")).toBeInTheDocument();
  });

  test("shows a mismatch error and no editor when the syllabus and assignment dates differ", async () => {
    (getStartDateFromSyllabus as jest.Mock).mockReturnValue(new Temporal.PlainDate(2024, 8, 5));
    await act(async () => {
      render(
        <UpdateStartDate
          course={course}
          isDisabled={false}
          startLoading={startLoading}
          endLoading={endLoading}
          refreshCourse={refreshCourse}
        />
      );
    });

    expect(await screen.findByText(/Start date mismatch/)).toBeInTheDocument();
    expect(screen.queryByText("Change Start Date")).not.toBeInTheDocument();
  });

  test("change start date button is disabled until the date is changed", async () => {
    await renderComponent();

    expect(screen.getByText("Change Start Date")).toBeDisabled();
  });

  test("change start date button calls changeStartDate once the date is changed", async () => {
    await renderComponent();
    await pickDate("2024-07-08");

    await act(async () => fireEvent.click(screen.getByText("Change Start Date")));

    await waitFor(() => expect(startLoading).toHaveBeenCalled());
    await waitFor(() => expect(endLoading).toHaveBeenCalled());
  });

  test("date picker updates workingStartDate", async () => {
    await renderComponent();
    await pickDate("2024-07-08");

    expect(screen.getByText(/Target:/)).toHaveTextContent("Jul 8, 2024");
    expect(screen.getByText(/days:/)).toHaveTextContent("7");
    expect(screen.getByText("Change Start Date")).toBeEnabled();
  });

  test("disables button when isDisabled is true", async () => {
    await renderComponent({ isDisabled: true });
    await pickDate("2024-07-08");

    expect(screen.getByText("Change Start Date")).toBeDisabled();
  });

  describe("after the start date is changed", () => {
    const newStart = new Temporal.PlainDate(2024, 7, 8);
    let canvas: { syllabusHtml: string; assignmentsStart: Temporal.PlainDate };

    beforeEach(() => {
      canvas = { syllabusHtml: "<p>OLD syllabus</p>", assignmentsStart: originalStart };
      // Behave like the Course model: getSyllabus returns the current text and changeSyllabus replaces it
      (course.getSyllabus as jest.Mock).mockImplementation(async () => canvas.syllabusHtml);
      (course.changeSyllabus as jest.Mock).mockImplementation(async (html: string) => {
        canvas.syllabusHtml = html;
      });
      (getStartDateAssignments as jest.Mock).mockImplementation(async () => canvas.assignmentsStart);
      // The date the syllabus reports follows the syllabus text itself
      (getStartDateFromSyllabus as jest.Mock).mockImplementation((html: string) =>
        html.includes("NEW") ? newStart : originalStart
      );
      (updatedDateSyllabusHtml as jest.Mock).mockImplementation((html: string) => ({
        html: html.includes("synced") ? "<p>synced NEW</p>" : "<p>NEW syllabus</p>",
        changedText: [],
      }));
      (updateAssignmentDueDates as jest.Mock).mockImplementation(async () => {
        canvas.assignmentsStart = newStart;
        return [];
      });
    });

    const changeStartDate = async () => {
      await renderComponent();
      return async () => {
        await pickDate("2024-07-08");
        await act(async () => fireEvent.click(screen.getByText("Change Start Date")));
        await waitFor(() => expect(endLoading).toHaveBeenCalled());
      };
    };

    test("does not report a mismatch right after a successful change", async () => {
      const run = await changeStartDate();
      await run();

      expect(canvas.syllabusHtml).toBe("<p>NEW syllabus</p>");
      expect(screen.queryByText(/Start date mismatch/)).not.toBeInTheDocument();
      expect(screen.getByText("Change Start Date")).toBeInTheDocument();
    });

    test("builds the change from the current syllabus, not a copy loaded earlier", async () => {
      const run = await changeStartDate();
      // Something else (such as Sync Syllabus) changes the syllabus after this panel has loaded
      canvas.syllabusHtml = "<p>synced syllabus</p>";
      await run();

      expect(updatedDateSyllabusHtml).toHaveBeenCalledWith(
        "<p>synced syllabus</p>",
        expect.anything(),
        expect.anything()
      );
      expect(canvas.syllabusHtml).toBe("<p>synced NEW</p>");
    });
  });
});
