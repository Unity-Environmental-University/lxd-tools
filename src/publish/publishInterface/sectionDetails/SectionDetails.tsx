import { verifySavedPortrait } from "@publish/fixesAndUpdates/portrait";
import React, {useState} from "react";
import { readTargetProfile, renderProfileVerified } from "@publish/fixesAndUpdates/profileRenderer";
import { ProfileWriteWarning } from "../ProfileWriteWarning";
import { findProfilePageSlug, getProfilePage, ProfilePageResult, restrictBlueprintPage } from "@publish/fixesAndUpdates/courseDataStore";
import {IModuleData, IUserData} from '@ueu/ueu-canvas/canvasDataDefs';
import {useEffectAsync} from "../../../ui/utils";
import {FacultyProfile} from "./FacultyProfile";
import {FacultyProfileSearch} from "./FacultyProfileSearch";
import {Col, Row} from "react-bootstrap";
import {Course} from '@ueu/ueu-canvas/course/Course';


import {IAssignmentGroup} from "@ueu/ueu-canvas/content/types";
import {IProfile} from "@ueu/ueu-canvas/type";

type SectionDetailsProps = {
    section?: Course | null,
    blueprintCourse?: Course | null,
    onUpdateTargetPageProfile?(profile: IProfile): void,
    facultyProfileMatches?: (IProfile & {user:IUserData})[] | null,
    onClose?: () => void,
}

export function SectionDetails({
                                   section,
                                   blueprintCourse,
                                   onClose,
                                   onUpdateTargetPageProfile,
                                   facultyProfileMatches
                               }: SectionDetailsProps) {
    const [modules, setModules] = useState<IModuleData[]>([])
    const [assignmentGroups, setAssignmentGroups] = useState<IAssignmentGroup[]>([])
    const [instructors, setInstructors] = useState<IUserData[]>([])
    const [targetPageProfile, setTargetPageProfile] = useState<IProfile | null>(null)
    const [profileProblems, setProfileProblems] = useState<string[]>([])
    const [info, setInfo] = useState<string | null>(null)
    const [infoClass, setInfoClass] = useState<string>('alert-primary')
    // A single ProfilePageResult rather than separate slug/error/pageId
    // fields: those only ever have meaning together (see the same reasoning
    // in PublishInterface.tsx), so this keeps them from independently going
    // stale relative to each other.
    const [profileResolution, setProfileResolution] = useState<ProfilePageResult | null>(null)

    useEffectAsync(async () => {
        await onSectionChange();
        await refreshProfileSlug();
    }, [section, blueprintCourse]);

    async function refreshProfileSlug() {
        if (!section || !blueprintCourse) {
            setProfileResolution(null);
            return;
        }
        // Check the section layout while retaining the blueprint page ID for locking.
        const result = await findProfilePageSlug(blueprintCourse.id, undefined, section.id);
        setProfileResolution(result);
        if (result.status === "found") {
            const targetPage = await getProfilePage(section.id, result.slug);
            if (targetPage) {
                setTargetPageProfile(readTargetProfile(targetPage.body));
            }
        }
    }


    async function onSectionChange() {
        /* clear out values, so we don't end up rendering last window's data */
        setInstructors([]);
        setModules([]);
        setAssignmentGroups([]);
        setTargetPageProfile(null);
        setInfo(null);
        if (!section) return;

        await Promise.all([
            async () => setModules(await section.getModules()),
            async () => setInstructors(await getInstructors(section) ?? []),
            async () => setAssignmentGroups(await section.getAssignmentGroups({
                queryParams: {
                    include: ['assignments']
                }
            }))
        ].map(func => func()))
    }

    async function getInstructors(section: Course) {
        const fetchInstructors = await section.getInstructors();
        //Replaced logical-AND with IF to please linter
        if(fetchInstructors) setInstructors(fetchInstructors);
        return fetchInstructors;
    }

    function error(message: string) {
        broadcast(message, 'alert-error')
    }

    function broadcast(message: string, infoClass: string = 'alert-primary') {
        setInfo(message);
        setInfoClass(infoClass);
    }

    function message(message: string) {
        setInfo(message);
        setInfoClass('alert-primary')
    }

    function success(message: string) {
        setInfo(message);
        setInfoClass('alert-success')
    }

    async function applyProfile(profile: IProfile & {user: IUserData}) {
        if (!section) return;
        if (profileResolution?.status !== "found") {
            return error(
                profileResolution?.status === "ambiguous"
                    ? `Multiple profile pages: ${profileResolution.candidates.join(", ")}`
                    : "No profile page found"
            );
        }
        const { slug: profileSlug, blueprintPageId } = profileResolution;
        const targetPage = await getProfilePage(section.id, profileSlug);
        if (!targetPage) return error(`Profile page "${profileSlug}" not found`);

        message('Applying new profile')
        const rendered = renderProfileVerified(targetPage.body, profile, section.id);
        if (!rendered.ok) {
            setProfileProblems([`${section.name}: ${rendered.problem}`]);
            error(`Profile not written: ${rendered.problem}`);
            return;
        }
        // The profile page (which may be the home page) stays unlocked so
        // section profile writes continue to work.
        try {
            if (blueprintCourse) await restrictBlueprintPage(blueprintCourse.id, blueprintPageId, false);
            await targetPage.updateContent(rendered.html);
            if (profile.imageLink) await verifySavedPortrait(section.id, profileSlug, profile.imageLink);
        } catch (e) {
            error(e instanceof Error ? e.message : "Failed to apply profile");
            return;
        }
        setTargetPageProfile(rendered.written)
        onUpdateTargetPageProfile?.(rendered.written);
        success("Profile updated")
    }


    return (section && (<div>
        <ProfileWriteWarning problems={profileProblems} onClose={() => setProfileProblems([])}/>
        <h3>Section Details
            <button onClick={onClose}>X</button>
        </h3>
        <p><a href={section.courseUrl} target={'_blank'} className={'course-link'}>{section.name}</a></p>
        <p>
            {profileResolution?.status === "found"
                ? <em>Profile target page: {profileResolution.slug}</em>
                : <em className={'text-danger'}>
                    {profileResolution?.status === "ambiguous"
                        ? `Multiple profile pages: ${profileResolution.candidates.join(", ")}`
                        : "No profile page found"}
                  </em>}
        </p>
        {info && <div className={`alert ${infoClass}`}>{info}</div>}
        <Row>
            <div className={'col-sm-8'}>
                {targetPageProfile && <FacultyProfile profile={targetPageProfile}/>}
            </div>
            <div className={'col-sm-4'}>
                <div className={'col'}>
                    <h4>Modules</h4>
                    {modules.map((module) => (<div key={module.id} className={'row'}>
                        <div className={'col-xs-12'}>{module.name}</div>
                    </div>))}
                </div>
                <div className={'col'}>
                    <AssignmentGroups assignmentGroups={assignmentGroups}/>
                </div>
            </div>
        </Row>
        <Row><Col>
            <FacultyProfileSearch
                onProfileSelect={applyProfile}
                user={instructors && instructors[0]}
            />
        </Col></Row>
        <Row><Col>
            {facultyProfileMatches && facultyProfileMatches.map((profile, i) => (
                <FacultyProfile profile={profile}
                                key={i}
                                setProfileButton={async () => await applyProfile(profile)}/>
            ))}
        </Col></Row></div>))
}


interface IAssignmentGroupsProps {
    assignmentGroups: IAssignmentGroup[]
}

function AssignmentGroups({assignmentGroups}: IAssignmentGroupsProps) {
    return <div>
        <h4>Assignment Groups</h4>
        {
            assignmentGroups.map((group) => (
                <div key={group.id} className={'row'}>
                    <div className={'col-xs-9'}>{group.name}</div>
                    <div className={'col-xs-3'}>{group.group_weight}%</div>
                    <ul>
                        {group.assignments?.map((assignment) => (
                            <li>{assignment.name}</li>
                        ))}
                    </ul>
                </div>
            ))
        }
    </div>
}
