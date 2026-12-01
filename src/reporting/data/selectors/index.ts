import {RootReportingState} from "@/reporting/data/reportingStore";
import {createSelector} from "@reduxjs/toolkit";

export * from './courseSelectors';
export * from './enrollmentSelectors';
export * from './instructorSelectors';


const termStateSelector = (state:RootReportingState) => state.terms;

const termsByIdSelector = createSelector([termStateSelector], (state) => state.termsById);
/** @lintignore */
export const termsSelector = createSelector([termsByIdSelector], termsById => Object.values(termsById));