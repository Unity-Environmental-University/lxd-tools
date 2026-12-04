
import {
    moduleElementsAreRequiredValidation
} from "@publish/fixesAndUpdates/validations/courseContent/moduleElementsAreRequired";

import { courseOverviewLanguageTest } from "@publish/fixesAndUpdates/validations/courseContent/courseOverviewTest";
import { homepageButtonsTest } from "./homepageButtonsTest";
import { courseEvalTest } from "./courseEvalTest";
import { toToTypoTest } from "./toToTypoTest";

export default [
	courseOverviewLanguageTest,
	moduleElementsAreRequiredValidation,
	homepageButtonsTest,
	courseEvalTest,
	toToTypoTest,
]
