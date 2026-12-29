import { IUserData } from "@ueu/ueu-canvas/canvasDataDefs";
import { Temporal } from "temporal-polyfill";
import React, { useState, useMemo, useCallback } from "react";
import { Course } from "@ueu/ueu-canvas/course/Course";
import { useEffectAsync } from "@/ui/utils";
import { Alert } from "react-bootstrap";
import { ITermData } from "@ueu/ueu-canvas/term/Term";
import { getInstances, getInstanceFromUrl } from "@/canvasInstances";
import { IPageData } from "@ueu/ueu-canvas/content/pages/types";
import PageKind from "@ueu/ueu-canvas/content/pages/PageKind";

export async function notificationTemplateId(course: Course, origin: string) {
	const config = getInstanceFromUrl(origin, await getInstances())?.notificationTemplates;
	if (origin.startsWith("https://careeredge.")) return config?.career;
	const unity = ["https://unity.instructure.com", "https://unity.test.instructure.com"].includes(origin);
	if (course.isUndergrad()) return config?.undergraduate ?? (unity ? 7775658 : undefined);
	if (course.isGrad()) return config?.graduate ?? (unity ? 7773747 : undefined);
	return course.isCareerInstitute() ? config?.career : undefined;
}

type EmailLinkProps = {
	user: IUserData;
	emails: string[];
	course: Course;
	sectionStart: Temporal.PlainDateTime | undefined;
	termData?: ITermData;
};

export async function getAdditionsTemplate(course: Course) {
	const devCourse = await course.getParentCourse();

	const additionPage = await getAdditionPage(course, devCourse);

	async function getAdditionPage(
		course: Course,
		devCourse: Course | undefined,
	) {
		try {
			const bpAdditionPage = await PageKind.getByString(
				course.id,
				"publish-form-email-addition",
			);
			if (PageKind.dataIsThisKind(bpAdditionPage)) return bpAdditionPage;
		} catch (e: any) {
			const notFound =
				e?.status === 404 ||
				(e?.name === "FetchJsonError" && /404/.test(String(e?.message || "")));
			if (!notFound) throw e;
		}
		if (devCourse) {
			try {
				const devAdditionPage = await PageKind.getByString(
					devCourse.id,
					"publish-form-email-addition",
				);
				if (PageKind.dataIsThisKind(devAdditionPage)) return devAdditionPage;
			} catch (e: any) {
				const notFound =
					e?.status === 404 ||
					(e?.name === "FetchJsonError" &&
						/404/.test(String(e?.message || "")));
				if (!notFound) throw e;
			}
		}
		return null;
	}

	console.log("Addendum page: ", additionPage);

	if (additionPage) {
		console.log("Returning: ", additionPage.body);
		return additionPage.body;
	}
}

/**
 * Section start needed because the data-based term start in Canvas is frustratingly wrong
 * @param user
 * @param emails
 * @param course
 * @param termData
 * @param termActualStart
 * @constructor
 */
export const EmailLink = React.memo(function EmailLink({
	user,
	emails,
	course,
	termData,
	sectionStart,
}: EmailLinkProps) {
	const bcc = useMemo(() => emails.join(","), [emails]);
	const subject = useMemo(
		() =>
			encodeURIComponent(
				course.name?.replace("BP_", "") + " Section(s) Ready Notification",
			),
		[course.name],
	);
	const [emailTemplate, setEmailTemplate] = useState<string | undefined>();
	const [additionsTemplate, setAdditionsTemplate] = useState<
		string | undefined
	>();
	const [errorMessages, setErrorMessages] = useState<string[]>([]);
	const [textCopied, setTextCopied] = useState(false);

	const [notice, setNotice] = useState("");
	React.useEffect(() => {
		let active = true;
		setNotice("");
		setEmailTemplate(undefined);
		setAdditionsTemplate(undefined);
		setErrorMessages([]);
		async function load() {
			const origin = window.location.origin;
			const id = await notificationTemplateId(course, origin);
			if (!active) return;
			if (!id) {
				setNotice(origin.startsWith("https://careeredge.") ? "No CE notification template configured." : "No notification template configured.");
				return;
			}
			const page = await PageKind.getByString(id, "publish-form-email") as IPageData;
			if (!page.body?.trim()) throw new Error("Missing notification template");
			if (active) setEmailTemplate(page.body);
		}
		load().catch(() => {
			if (active) setNotice("Notification template unavailable.");
		});
		return () => { active = false; };
	}, [course.id, course.courseCode]);

	useEffectAsync(async () => {
		if (!emailTemplate || additionsTemplate || !course.id) return;

		try {
			const _additionsTemplate = await getAdditionsTemplate(course);
			if (_additionsTemplate) {
				setAdditionsTemplate(_additionsTemplate);
			}
		} catch (e: any) {
			const err = e as any;
			const isNotFound =
				(err && typeof err.status === "number" && err.status === 404) ||
				(err &&
					typeof err.name === "string" &&
					err.name === "FetchJsonError" &&
					typeof err.message === "string" &&
					/404/.test(err.message));
			if (isNotFound) {
				// It's normal if there's no additions page for this course.
				return;
			}
			// Surface other errors for debugging
			console.error("Failed to load email addition template:", e);
		}
	}, [course.id, emailTemplate]);

	const copyToClipboard = useCallback(async () => {
		if (!emailTemplate && errorMessages.length > 0) {
			return;
		} else if (!emailTemplate) {
			setErrorMessages([`Can't find template email to fill.`]);
			return;
		}

		console.log(emailTemplate);
		const additionsTemplates = [] as string[];
		if (additionsTemplate) {
			additionsTemplates.push(additionsTemplate);
		} else {
			if (course.baseCode) {
				const courseSpecificTemplate = await getAdditionsTemplate(course);
				if (courseSpecificTemplate)
					additionsTemplates.push(courseSpecificTemplate);
			}
		}
		const body = renderEmailTemplate(
			emailTemplate,
			{
				userName: localStorage.getItem("USER_NAME") || user.name,
				userTitle:
					localStorage.getItem("USER_TITLE") || "Learning Experience Designer",
				courseCode:
					course.parsedCourseCode?.replace("BP_", "") ?? "[[CODE NOT FOUND]]",
				termName: termData ? termData.name : "[[TERM NAME]]",
				courseStart: getCourseStart(),
				publishDate: getPublishDate(),
			},
			additionsTemplates,
		);
		try {
			await navigator.clipboard.write([
				new ClipboardItem({
					"text/html": new Blob([body], { type: "text/html" }),
				}),
			]);
			setTextCopied(true);
			setTimeout(() => setTextCopied(false), 1150);
		} catch (e) {
			console.error(e);
			setErrorMessages((prev) => [
				...prev,
				"Unable to copy to clipboard. Please try again.",
			]);
		}
		console.log(body);
	}, [
		emailTemplate,
		additionsTemplate,
		errorMessages.length,
		course,
		user.name,
		termData,
		sectionStart,
	]);

	function getCourseStart() {
		if (!sectionStart) return "[[Start Date]]";
		return sectionStart?.toLocaleString("en-US", {
			month: "short",
			day: "numeric",
		});
	}

	function getPublishDate() {
		if (!sectionStart) return "[[publish date]]";
		const publishDate = sectionStart.add({ days: -7 });
		console.log(publishDate.toLocaleString());
		return publishDate.toLocaleString("en-US", {
			month: "short",
			day: "numeric",
		});
	}

	return (
		<>
			<a href={`mailto:${user.email}?subject=${subject}&bcc=${bcc}`}>
				{notice && "Compose email manually: "}{emails.join("; ")}
			</a>
			{notice && <div role="status">{notice}</div>}
			{termData && !notice && (
				<button disabled={!emailTemplate} onClick={copyToClipboard}>
					{!emailTemplate ? "Loading..." : "Copy Form Email to Clipboard"}
				</button>
			)}
			{errorMessages.map((msg) => (
				<Alert>{msg}</Alert>
			))}
			{textCopied && <Alert variant={"success"}>Copied to clipboard!</Alert>}
		</>
	);
});

export type EmailTextProps = {
	userName: string;
	courseCode: string;
	userTitle: string;
	termName: string;
	courseStart: string;
	publishDate: string;
};

export function renderEmailTemplate(
	emailTemplate: string,
	props: EmailTextProps,
	additions?: string[],
) {
	let renderedTemplate = emailTemplate;
	additions ??= [];
	const additionsString = additions.join("\n");
	renderedTemplate = renderedTemplate.replace("{additions}", additionsString);
	return Object.entries(props).reduce(
		(accumulator, [key, value]) => accumulator.replaceAll(`{{${key}}}`, value),
		renderedTemplate,
	);
}
