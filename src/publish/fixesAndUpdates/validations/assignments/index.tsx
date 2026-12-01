// This is where assignment validations are exported to be run in the extension.
import { Assignment } from "@ueu/ueu-canvas/content/assignments/Assignment";
import { getRubric } from "@ueu/ueu-canvas/rubrics";
import { IAssignmentsHaver } from "@ueu/ueu-canvas/course/courseTypes";
import { CourseValidation } from "../types";
import { MessageResult, testResult } from "../utils";
type AssignmentWithRubricSettings = Assignment & {
	rawData: Assignment["rawData"] & {
		rubric_settings?: { id: number };
	};
};

export type AssignmentPointsMismatch = {
	assignmentName: string;
	assignmentPoints: number;
	rubricPoints: number;
	link: string;
};

export async function findAssignmentPointsMismatches(
	course: IAssignmentsHaver,
): Promise<AssignmentPointsMismatch[]> {
	const assignments = await course.getAssignments();
	const mismatches: AssignmentPointsMismatch[] = [];

	for (const assignment of assignments as AssignmentWithRubricSettings[]) {
		const rubricId = assignment.rawData.rubric_settings?.id;
		if (!rubricId) continue;

		const rubric = await getRubric(course.id, rubricId);
		const assignmentPoints = assignment.rawData.points_possible;
		const rubricPoints = rubric.points_possible;

		if (Math.abs(assignmentPoints - rubricPoints) >= 0.001) {
			mismatches.push({
				assignmentName: assignment.rawData.name,
				assignmentPoints,
				rubricPoints,
				link: assignment.rawData.html_url,
			});
		}
	}

	return mismatches;
}

const run = async (course: IAssignmentsHaver) => {
	const mismatches = await findAssignmentPointsMismatches(course);
	const failureMessage: MessageResult[] = mismatches.map((mismatch) => ({
		bodyLines: [
			`${mismatch.assignmentName}: assignment has ${mismatch.assignmentPoints} points, but its rubric has ${mismatch.rubricPoints} points.`,
		],
		links: [mismatch.link],
	}));

	return testResult(mismatches.length === 0, {
		failureMessage,
		notFailureMessage: "All rubric-bearing assignments have matching point totals.",
		userData: mismatches,
	});
};

export const assignmentRubricPointsValidation: CourseValidation<
	IAssignmentsHaver,
	AssignmentPointsMismatch[]
> = {
	name: "Assignment and Rubric Points",
	description:
		"Checks that each rubric-bearing assignment's total points match the rubric's points.",
	run,
};

export default [assignmentRubricPointsValidation];
