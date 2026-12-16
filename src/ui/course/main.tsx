import {Course} from "@ueu/ueu-canvas/course/Course";
import {getContentClassFromUrl} from "@ueu/ueu-canvas/content/determineContent";
import {
    addBpButton,
    addDevButton,
    addHighlightBigImageResizer,
    addHomeTileButton,
    addOpenAllLinksButton, addRubricButton,
    addSectionsButton
} from "@/ui/course/addButtons";
import {getSingleCourse} from "@ueu/ueu-canvas/course";
import {anchor} from "@/canvasAnchors";

export async function main() {
	const currentCourse = await Course.getFromUrl(document.documentURI);
	const CurrentContentClass = getContentClassFromUrl(document.documentURI);
	let currentContentItem;
	try {
		currentContentItem = await CurrentContentClass?.getFromUrl();
	} catch (e) {
		console.log("error with getFromUrl(): ", e);
	}
	if (!CurrentContentClass && /courses\/\d+/.test(document.URL)) {
		currentContentItem = await currentCourse?.getFrontPage();
	}

	if (!currentCourse) return;
	const header: HTMLElement | null = document.querySelector(anchor("courseHeaderButtons"));
    if (!header) return;

    await addDevButton(header, currentCourse);
	const bp = currentCourse.isBlueprint()
		? currentCourse
		: await getSingleCourse(
				"BP_" + currentCourse.baseCode,
				currentCourse.getAccountIds(),
			);
    await addBpButton(header, currentCourse, bp);
    if (bp) {
        await addSectionsButton(header, bp, currentCourse);
    }

    if(currentCourse.isBlueprint() || currentCourse.isDev) {
        await addRubricButton(header);
    }

    if (currentContentItem) {
        await addOpenAllLinksButton(header, currentContentItem);
        addHighlightBigImageResizer(currentContentItem);
    }
    const homeTileHost = document.querySelector(anchor("homeTileHost"));

    if (homeTileHost) {
        const buttonHolder = document.createElement('div');
        homeTileHost.append(buttonHolder);
        addHomeTileButton(buttonHolder, currentCourse);
    }

}

