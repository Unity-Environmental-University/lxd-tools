import { verifySavedPortrait } from "@publish/fixesAndUpdates/portrait";
import React, { useEffect, useReducer, useState } from "react";
import { useEffectAsync } from "@/ui/utils";
import { Button } from "react-bootstrap";
import Modal from "@/ui/widgets/Modal/index";
import { SectionDetails } from "./sectionDetails/SectionDetails";
import { IUserData } from "@ueu/ueu-canvas/canvasDataDefs";
import { Temporal } from "temporal-polyfill";
import { EmailLink } from "./EmailLink";
import { SectionRows } from "./SectionRows";
import { ProfileTemplateHelp } from "./ProfileTemplateHelp";
import { MakeBp } from "./MakeBp";
import { Course } from "@ueu/ueu-canvas/course/Course";
import { Term } from "@ueu/ueu-canvas/term/Term";
import { getStartDateAssignments, NoAssignmentsWithDueDatesError, NoOverviewModuleFoundError } from "@ueu/ueu-canvas/course/changeStartDate";
import { lutDispatcher, LutSetAction } from "@/ui/reducerDispatchers";
import { sectionDataGenerator } from "@ueu/ueu-canvas/course/blueprint";
import { batchGen } from "@ueu/ueu-canvas/canvasUtils";
import { getCourseData } from "@ueu/ueu-canvas/course";
import { sleep } from "@/utils/toolbox";
import { IProfile, IProfileWithUser } from "@ueu/ueu-canvas/type";
import {
  findProfilePageSlug,
  getProfilePage,
  ProfilePageResult,
  restrictBlueprintPage,
} from "@publish/fixesAndUpdates/courseDataStore";
import { FacultyBiosCourseNotFoundError } from "@ueu/ueu-canvas/profile";
import { profileFromFacultyPage, readTargetProfile, renderProfileVerified } from "@publish/fixesAndUpdates/profileRenderer";
import { ProfileWriteWarning } from "./ProfileWriteWarning";
import { sectionKey, SectionKey } from "./sectionKey";

export interface IPublishInterfaceProps {
  course?: Course;
  user: IUserData;
}

export function PublishInterface({ course, user }: IPublishInterfaceProps) {
  type SectionInfo = { section: Course; instructors: IUserData[] | null; targetPageProfile: IProfile | null; target: ProfilePageResult };

  //-----
  // DATA
  //-----
  const [show, setShow] = useState<boolean>(false);
  const [info, setInfo] = useState<string | null | boolean>(null);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [sections, dispatchSections] = useReducer(
    lutDispatcher<SectionKey, Course>,
    {} as Record<SectionKey, Course>
  );
  const [sectionsToPublish, setSectionsToPublish] = useReducer(
    lutDispatcher<SectionKey, Course>,
    {} as Record<SectionKey, Course>
  );
  const [term, setTerm] = useState<Term | null>();
  const [sectionStart, setSectionStart] = useState<Temporal.PlainDateTime>();
  const [isBlueprint, setIsBlueprint] = useState<boolean>(false);
  const [isDev, setIsDev] = useState<boolean>(false);
  const [workingSection, setWorkingSection] = useState<Course | null>();
  const [workingCourseId, setWorkingCourseId] = useState<number | undefined>();
  const [sectionInfoCache, dispatchSectionInfoCache] = useReducer(
    lutDispatcher<number, SectionInfo | "loading">,
    {} as Record<number, SectionInfo | "loading">
  );
  const [potentialProfilesByCourseId, dispatchPotentialProfilesByCourseId] = useReducer(
    lutDispatcher<number, IProfileWithUser[]>,
    {} as Record<number, IProfileWithUser[]>
  );
  useState<Record<number, IProfileWithUser[]>>({});
  const [targetPageProfilesByCourseId, dispatchTargetPageProfilesByCourseId] = useReducer(
    lutDispatcher<number, IProfile>,
    {} as Record<number, IProfile>
  );
  const [instructorsByCourseId, dispatchInstructorsByCourseId] = useReducer(
    lutDispatcher<number, IUserData[]>,
    {} as Record<number, IUserData[]>
  );

  const [emails, setEmails] = useState<string[]>([]);
  // A single ProfilePageResult, not separate slug/error/pageId fields: those
  // three only ever have meaning together (a "found" result has slug and
  // blueprintPageId; anything else has neither), so keeping them as one
  // useState means they can't independently go stale relative to each other.
  const [profileResolution, setProfileResolution] = useState<ProfilePageResult | null>(null);

  const [errorsByCourseId, setErrorsByCourseId] = useState<Record<number, string[]>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [infoClass, setInfoClass] = useState<string>("alert-secondary");

  const [profileProblems, setProfileProblems] = useState<string[]>([]);
  const [unloadWarning, setUnloadWarning] = useState<string | null | undefined>();

  useEffectAsync(async () => {
    if (!course) return;
    setIsBlueprint(course.isBlueprint());
    setIsDev(course.isDev);
    if (course.id !== workingCourseId) {
      setWorkingCourseId(course.id);
      await getFullCourses(course);
    }
    //ONLY refresh courses if it's a new course being set.
  }, [course]);

  useEffectAsync(async () => {
    if (!course) {
      setProfileResolution(null);
      return;
    }
    setProfileResolution(await findProfilePageSlug(course.id));
  }, [course]);

  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (unloadWarning) {
        e.preventDefault();
        e.returnValue = unloadWarning; //legacy support
        return unloadWarning;
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  //-----
  // EVENTS
  //-----
  async function publishCourses(_event: React.MouseEvent, targetSections: Course[]) {
    const accountId = course?.getItem<number>("account_id");
    if (typeof accountId === "undefined") throw new Error("Course has no account Id");
    const { valid: toPublish, invalid } = splitByValidId(targetSections);
    inform("Publishing");
    setLoading(true);
    const numToPublish = toPublish.length;
    try {
      await Course.publishAll(toPublish, accountId);
    } catch (error) {
      console.error(error);
      setLoading(false);
      inform(`Publishing failed: ${errorMessage(error)}`, "alert-danger");
      return;
    }
    //Waits half a second to allow changes to propagate on the server
    window.setTimeout(async () => {
      try {
        const newAssocCourses = ((await course?.getAssociatedCourses()) as Course[] | undefined) ?? [];
        dispatchSections({ set: Object.fromEntries(newAssocCourses.map((a) => [sectionKey(a), a])) });
        const message = "Published " + numToPublish + " sections";
        if (invalid.length > 0) inform(skippedMessage(message, invalid), "alert-warning");
        else success(message);
      } catch (error) {
        console.error(error);
        inform(
          `Published ${numToPublish} sections, but the section list could not be refreshed: ${errorMessage(error)}`,
          "alert-warning"
        );
      } finally {
        setLoading(false);
      }
    }, 500);
  }

  async function readTargetPageProfile(section: Course, profileSlug: string | null): Promise<IProfile | null> {
    const targetPage = profileSlug ? await getProfilePage(section.id, profileSlug) : null;
    return targetPage ? readTargetProfile(targetPage.body) : null;
  }

  async function loadSection(courseId: number, blueprintId: number) {
    if (sectionInfoCache[courseId]) {
      if (sectionInfoCache[courseId] !== "loading") return sectionInfoCache[courseId];
      for (let i = 0; i < 10; i++) {
        await sleep(200);
        if (sectionInfoCache[courseId] !== "loading") return sectionInfoCache[courseId];
      }
      throw new Error(`Problem loading section ${courseId}`);
    }
    dispatchSectionInfoCache({ set: [courseId, "loading"] });

    const sectionData = await getCourseData(courseId, {
      queryParams: { include: ["total_students"] },
    });
    const section = new Course(sectionData);

    const target = await findProfilePageSlug(blueprintId, undefined, courseId);
    const targetPageProfile = await readTargetPageProfile(section, target.status === "found" ? target.slug : null);
    const instructors = await section.getInstructors();
    const out = { section, instructors, targetPageProfile, target };

    if (!potentialProfilesByCourseId[section.id]) {
      const matches = await section.getPotentialInstructorProfiles();
      // Use the same per-field parser as manual search.
      const profiles = matches.map((match) => {
        const page = match.sourcePage;
        if (!page) return match;
        const tagged = profileFromFacultyPage(page, match.user);
        return { ...tagged, user: match.user };
      });
      dispatchPotentialProfilesByCourseId({ set: [section.id, profiles] });
    }
    dispatchSectionInfoCache({ set: [courseId, out] });
    return out;
  }

  function openAll() {
    for (const course of Object.values(sections)) {
      window.open(course.courseUrl, "_blank");
    }
  }

  function sectionError(section: Course, error: string) {
    // Functional update: this runs several times in one pass, so building on
    // the render-time errorsByCourseId would keep only the last error.
    setErrorsByCourseId((prev) => ({
      ...prev,
      [section.id]: [...(prev[section.id] ?? []), error],
    }));
  }

  async function applySectionProfiles(targetSections: Course[]) {
    const { valid: sectionsToUpdate, invalid } = splitByValidId(targetSections);
    setLoading(true);
    inform("Updating section profiles...");
    setErrorsByCourseId({});

    if (profileResolution?.status !== "found") {
      const message =
        profileResolution?.status === "ambiguous"
          ? `Multiple profile pages: ${profileResolution.candidates.join(", ")}`
          : "No profile page found on blueprint";
      for (const section of sectionsToUpdate) {
        sectionError(section, message);
      }
      setLoading(false);
      inform(skippedMessage("No profiles updated — see errors below", invalid), "alert-danger");
      return;
    }
    const unlocked = new Set<number>();

    let updatedCount = 0;
    let unverified = 0;
    try {
      const problems: string[] = [];
      for (const section of sectionsToUpdate) {
        const profiles = potentialProfilesByCourseId[section.id] ?? [];
        if (profiles.length < 1) {
          sectionError(section, "No Profiles");
          continue;
        }
        if (profiles.length > 1) {
          sectionError(section, "Multiple Matches Found");
          continue;
        }
        const profile = profiles[0];

        const info = sectionInfoCache[section.id];
        const target = info && info !== "loading" ? info.target : null;
        if (target?.status !== "found") {
          sectionError(section, target?.status === "ambiguous"
            ? "Multiple profile pages: " + target.candidates.join(", ")
            : "No usable instructor profile found. Check Meet Your Instructor and Home.");
          continue;
        }
        const { slug: profileSlug, blueprintPageId } = target;
        const targetPage = await getProfilePage(section.id, profileSlug);
        if (!targetPage) {
          sectionError(section, `Profile page "${profileSlug}" not found`);
          continue;
        }

        const rendered = renderProfileVerified(targetPage.body, profile, section.id);
        if (!rendered.ok) {
          sectionError(section, rendered.problem);
          problems.push(`${section.name}: ${rendered.problem}`);
          continue;
        }
        if (course && !unlocked.has(blueprintPageId)) {
          await restrictBlueprintPage(course.id, blueprintPageId, false);
          unlocked.add(blueprintPageId);
        }
        try {
          await targetPage.updateContent(rendered.html);
          if (profile.imageLink) await verifySavedPortrait(section.id, profileSlug, profile.imageLink);
        } catch (error) {
          unverified++;
          const reason = error instanceof Error ? error.message : "Could not verify saved profile";
          sectionError(section, reason);
          problems.push(`${section.name}: ${reason}`);
          continue;
        }
        dispatchTargetPageProfilesByCourseId({
          set: { [section.id]: profile },
        });
        setInfo(`Updated ${profile.displayName}...`);
        updatedCount++;
      }
      setProfileProblems(problems);
    } finally {
      setLoading(false);
    }
    if (unverified) {
      inform(`${updatedCount} verified. ${unverified} save(s) unconfirmed. Check the section pages before retrying.`, "alert-warning");
    } else if (updatedCount > 0 && invalid.length === 0) {
      success(`${updatedCount} profile(s) updated`);
    } else if (updatedCount > 0) {
      inform(skippedMessage(`${updatedCount} profile(s) updated`, invalid), "alert-warning");
    } else {
      inform(skippedMessage("No profiles updated — see errors below", invalid), "alert-danger");
    }
  }

  function inform(message: string, alertClass: string = "alert-secondary") {
    setInfo(message);
    setInfoClass(alertClass);
  }

  function success(message: string) {
    inform(message, "alert-success");
  }

  async function getFullCourses(course: Course) {
    if (coursesLoading) return;
    setCoursesLoading(true);
    const sectionGen = sectionDataGenerator(course.id, { queryParams: { per_page: 5 } });
    const _allInstructors: Record<number, IUserData[]> = {};
    const allEmails = new Set<string>();
    let sectionStartSet = false;

    let tempTerm: Term | null = null;

    let actualStart: Temporal.PlainDate | null;
    try {
      for await (const sectionInfos of batchGen(sectionGen, 6)) {
        const promises = sectionInfos.map((sectionInfo) => async () => {
          const result = await loadSection(sectionInfo.id, course.id);
          console.log(result);

          const { section, instructors, targetPageProfile } = result;
          if (!sectionStartSet) {
            try {
              actualStart = await section.getStartDateFromModules();
            } catch (error) {
              if (!(error instanceof NoOverviewModuleFoundError)) throw error;
              actualStart = null;
            }
            if (!actualStart) {
              try {
                actualStart = await getStartDateAssignments(section.id);
              } catch (error) {
                if (!(error instanceof NoAssignmentsWithDueDatesError)) throw error;
                actualStart = null;
              }
            }

            sectionStartSet = true;
            if (actualStart) setSectionStart(Temporal.PlainDateTime.from(actualStart));
          }

          if (!tempTerm) {
            tempTerm = await section.getTerm();
            setTerm(tempTerm);
          }

          dispatchSections({ set: [sectionKey(section), section] });
          if (targetPageProfile)
            dispatchTargetPageProfilesByCourseId({
              set: [section.id, targetPageProfile],
            });

          setSectionsToPublish({ set: [sectionKey(section), section] });

          if (instructors) {
            dispatchInstructorsByCourseId({
              set: [section.id, instructors],
            });
          }

          if (section.data.total_students && section.data.total_students > 0) {
            const emails = instructors?.map((a) => a.email);
            emails?.forEach((email) => allEmails.add(email));
            if (emails) setEmails([...allEmails]);
          }
        });
        await Promise.all(promises.map((a) => a()));
      }
    } catch (error) {
      console.error(error);
      inform(
        error instanceof FacultyBiosCourseNotFoundError
          ? error.message + ". Check the course name and your access, then reload."
          : "Couldn't finish loading sections. Reload the page to try again.",
        "alert-danger"
      );
    } finally {
      setCoursesLoading(false);
    }
  }

  const sectionPublishToggle = (course: Course, publish: boolean) => {
    const payload: LutSetAction<SectionKey, Course> = {
      // map‐style LutSetAction: each key ∈ RecordKeyType mapped to a single Course
      [sectionKey(course)]: publish ? course : (undefined as any),
    } as LutSetAction<SectionKey, Course>;

    setSectionsToPublish({ set: payload });
  };

  //-----
  // RENDER
  //-----

  type BpSectionInterface = {
    course: Course;
    user: IUserData | undefined;
  };

  console.log(sectionsToPublish);

  // A plain function, not a component. A component declared inside this one gets a new identity on every render,
  // so React would remount it, and reset the state of everything under it, each time any state here changes.
  function renderBpInterface({ course, user }: BpSectionInterface) {
    const sectionsListIdentical = allSectionsSelected(sections, sectionsToPublish);
    const allSections = Object.values(sections);
    const selectedSections = selectedOnly(sectionsToPublish);
    const selectedSectionsEmpty = selectedSections.length === 0;
    const notBlueprint = !course.isBlueprint();

    return (
      <>
        {!workingSection && (
          <div>
            <div className="row">
              <div className={"col-xs-12"}>
                <h3>Sections</h3>
              </div>
              <div className={"col-xs-12 col-sm-12"} style={{ marginBottom: "5px" }}>
                Publish sections associated with this blueprint
              </div>
              <div className={"col-xs-2"} style={{ display: "contents" }}>
                <Button
                  className="btn"
                  disabled={loading || notBlueprint}
                  onClick={() => applySectionProfiles(allSections)}
                  style={{ marginLeft: "8px" }}
                >
                  Set Bios
                </Button>
                {!sectionsListIdentical && (
                  <Button
                    className="btn"
                    disabled={selectedSectionsEmpty || loading || notBlueprint}
                    onClick={() => applySectionProfiles(selectedSections)}
                    style={{ marginLeft: "8px" }}
                  >
                    Set Selected Bios
                  </Button>
                )}
                <Button
                  className="btn"
                  disabled={loading || notBlueprint}
                  onClick={(e) => publishCourses(e, allSections)}
                  style={{ marginLeft: "8px" }}
                >
                  Publish all
                </Button>
                {!sectionsListIdentical && (
                  <Button
                    className="btn"
                    disabled={selectedSectionsEmpty || loading || notBlueprint}
                    onClick={(e) => publishCourses(e, selectedSections)}
                    style={{ marginLeft: "8px" }}
                  >
                    Publish selected
                  </Button>
                )}
                <ProfileTemplateHelp blueprintCourse={course} />
              </div>
              <div className={"col-xs-12"} style={{ marginTop: "5px" }}>
                {user && course && (
                  <EmailLink
                    user={user}
                    emails={emails}
                    course={course}
                    sectionStart={sectionStart}
                    termData={term?.rawData}
                  />
                )}
              </div>
              <div className="col-xs-12">
                <SectionRows
                  sections={Object.values(sections /* or however you get your list */)}
                  onOpenAll={openAll}
                  instructorsByCourseId={instructorsByCourseId}
                  targetPageProfilesByCourseId={targetPageProfilesByCourseId}
                  potentialProfilesByCourseId={potentialProfilesByCourseId}
                  errorsByCourseId={errorsByCourseId}
                  profileSlug={profileResolution?.status === "found" ? profileResolution.slug : null}
                  sectionSlug={(id) => {
                    const info = sectionInfoCache[id];
                    return info && info !== "loading" && info.target.status === "found" ? info.target.slug : null;
                  }}
                  profileSlugError={
                    profileResolution?.status === "ambiguous"
                      ? `Multiple profile pages: ${profileResolution.candidates.join(", ")}`
                      : profileResolution?.status === "none"
                        ? "No profile page found on blueprint"
                        : null
                  }
                  setWorkingSection={setWorkingSection}
                  // ← HERE: pass your local variable into the prop
                  sectionPublishRecord={sectionsToPublish}
                  sectionPublishToggle={sectionPublishToggle}
                />
              </div>
            </div>
          </div>
        )}
        {info && (
          <div className={`alert ${infoClass}`} role={"alert"}>
            {info}
          </div>
        )}
        {workingSection && (
          <div>
            <SectionDetails
              onUpdateTargetPageProfile={(_newProfile) =>
                dispatchTargetPageProfilesByCourseId({
                  set: [workingSection.id, _newProfile],
                })
              }
              facultyProfileMatches={potentialProfilesByCourseId[workingSection.id]}
              onClose={() => setWorkingSection(null)}
              section={workingSection}
              blueprintCourse={course}
            ></SectionDetails>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <OpenButton isDev={isDev} isBlueprint={isBlueprint} setShow={setShow} />
      <ProfileWriteWarning problems={profileProblems} onClose={() => setProfileProblems([])} />
      <Modal
        id={"lxd-publish-interface"}
        isOpen={show}
        canClose={!loading}
        requestClose={() => {
          if (!loading) setShow(false);
        }}
      >
        {course && isBlueprint && renderBpInterface({ course, user })}
        {course && isDev && (
          <MakeBp
            devCourse={course}
            onStartMigration={() => {
              setUnloadWarning("Migration in progress. BP settings may not finish if you leave this page.");
              setLoading(true);
            }}
            onEndMigration={() => {
              setLoading(false);
              setUnloadWarning(null);
            }}
          />
        )}
      </Modal>
    </>
  );
}

/**
 * The sections the user has ticked. Unticking a section stores `undefined`
 * under its id (see sectionPublishToggle), so those entries are dropped here.
 */
export function selectedOnly(record: Record<SectionKey, Course | undefined>): Course[] {
  return Object.values(record).filter((section): section is Course => section != null);
}

/**
 * True when every section is ticked. Compares by section key rather than deep
 * equality: after a publish refresh the sections are brand-new Course objects
 * (each with its own function properties), so a deep compare reports a
 * difference even though nothing was unticked.
 */
export function allSectionsSelected(
  sections: Record<SectionKey, Course>,
  selected: Record<SectionKey, Course | undefined>
): boolean {
  return Object.keys(sections).every((key) => selected[key as SectionKey] != null);
}

/**
 * Separates sections with a usable Canvas id from ones without, so a missing
 * id is reported to the user instead of being sent to Canvas as "undefined".
 */
export function splitByValidId(courses: Course[]): { valid: Course[]; invalid: Course[] } {
  const valid: Course[] = [];
  const invalid: Course[] = [];
  for (const course of courses) {
    if (typeof course?.id === "number" && Number.isFinite(course.id)) valid.push(course);
    else invalid.push(course);
  }
  return { valid, invalid };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function skippedMessage(message: string, skipped: Course[]) {
  if (skipped.length === 0) return message;
  const names = skipped.map((section) => section?.name ?? "unnamed section").join(", ");
  return `${message}. Skipped ${skipped.length} section(s) with no course id: ${names}`;
}

type OpenButtonProps = {
  isDev: boolean;
  isBlueprint: boolean;
  setShow: (value: boolean) => any;
};

export function OpenButton({ isDev, isBlueprint, setShow }: OpenButtonProps) {
  const disabled = !(isBlueprint || isDev);
  let label = "Not BP or DEV";
  if (isBlueprint) label = "Manage Sections";
  if (isDev) label = "Manage DEV->BP";

  return (
    <Button disabled={disabled} className={disabled ? "" : "ui-button"} onClick={(_e) => setShow(true)}>
      {label}
    </Button>
  );
}
