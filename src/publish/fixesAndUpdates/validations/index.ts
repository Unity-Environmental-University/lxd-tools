//import {dontUseThisValidation} from "@publish/fixesAndUpdates/dontUseThis";

import { kalturaSizeTests } from "./kalturaSizeFix";
import courseContent from "./courseContent";
import assignmentValidations from "./assignments";

export default [
	kalturaSizeTests,
	...courseContent,
	...assignmentValidations,
  //...references,
  //   dontUseThisValidation
];
