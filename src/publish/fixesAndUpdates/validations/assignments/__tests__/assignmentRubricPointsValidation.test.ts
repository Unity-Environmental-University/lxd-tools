jest.mock("@ueu/ueu-canvas/rubrics", () => ({
	getRubric: jest.fn(),
}));

import { getRubric } from "@ueu/ueu-canvas/rubrics";
import {
	assignmentRubricPointsValidation,
	findAssignmentPointsMismatches,
} from "../assignmentRubricPointsValidation";

const mockGetRubric = getRubric as jest.Mock;

function assignment(
	id: number,
	name: string,
	assignmentPoints: number,
	rubricId?: number,
) {
	return {
		rawData: {
			id,
			name,
			points_possible: assignmentPoints,
			html_url: `/courses/42/assignments/${id}`,
			rubric_settings: rubricId ? { id: rubricId } : undefined,
		},
	};
}

beforeEach(() => {
	jest.resetAllMocks();
});

test("reports an assignment whose points differ from the rubric", async () => {
	mockGetRubric.mockResolvedValue({ id: 100, points_possible: 20 });
	const course = {
		id: 42,
		getAssignments: jest.fn().mockResolvedValue([
			assignment(1, "Essay", 10, 100),
		]),
	};

	const mismatches = await findAssignmentPointsMismatches(course);

	expect(mismatches).toEqual([
		{
			assignmentName: "Essay",
			assignmentPoints: 10,
			rubricPoints: 20,
			link: "/courses/42/assignments/1",
		},
	]);

	const result = await assignmentRubricPointsValidation.run(course);
	expect(result.success).toBe(false);
	expect(result.userData).toEqual(mismatches);
});

test("passes when assignment and rubric points match", async () => {
	mockGetRubric.mockResolvedValue({ id: 100, points_possible: 10 });
	const course = {
		id: 42,
		getAssignments: jest.fn().mockResolvedValue([
			assignment(1, "Essay", 10, 100),
		]),
	};

	const result = await assignmentRubricPointsValidation.run(course);
	expect(result.success).toBe(true);
});

test("ignores assignments that do not have rubrics", async () => {
	const course = {
		id: 42,
		getAssignments: jest.fn().mockResolvedValue([
			assignment(1, "Discussion", 10),
		]),
	};

	const result = await assignmentRubricPointsValidation.run(course);
	expect(result.success).toBe(true);
	expect(mockGetRubric).not.toHaveBeenCalled();
});
