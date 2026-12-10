import {createSelector} from "@reduxjs/toolkit";

import {IUserData} from "@ueu/ueu-canvas/canvasDataDefs";
import {InstructorsState} from "@/reporting/data/instructorsSlice";


type RootStateInstructors = {
    instructors: InstructorsState;
}


const selectInstructorState = (state: RootStateInstructors) => state.instructors;
const selectInstructorsById = createSelector(
    [selectInstructorState], (instructors) => instructors.instructorsById)

/** @lintignore */
export const selectInstructorsStatus = createSelector([selectInstructorState], (instructors) => instructors.status);
/** @lintignore */
export const selectInstructors = createSelector([selectInstructorState], (state) =>
    Object.values(state.instructorsById))
// Selector to get instructors for a specific course
const selectInstructorIdsByCourseId = createSelector([selectInstructorState], (instructors) => instructors.instructorsByCourseId)
export const selectInstructorsByCourseId = createSelector([selectInstructorIdsByCourseId, selectInstructorsById], (userIdByCourseId, userById) => {
    const output: Record<number, IUserData[] | undefined> = {};
    for (const courseId in userIdByCourseId) {
        output[courseId] = userIdByCourseId[courseId].map(id => userById[id]);
    }
    return output;
})

export const createInstructorSelector = (id: number) => createSelector(
    [selectInstructorsById],
    (instructorsById) => instructorsById[id]
);