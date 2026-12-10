import "./speedGrader.scss"
import React, {useRef, useState} from "react";


import SpeedGraderModalDialog from "@/ui/speedGrader/controls/SpeedGraderModalDialog";
import DateRangeExportDialog from "@/ui/speedGrader/controls/DateRangeExportDialog";

import ExportOneButton from "@/ui/speedGrader/controls/ExportOneButton";
import ExportAllButton from "@/ui/speedGrader/controls/ExportAllButton";
import ExportAcrossSectionsButton from "@/ui/speedGrader/controls/ExportAcrossSectionsButton";
import {getCourseData} from "@ueu/ueu-canvas/course";
import {useEffectAsync} from "@/ui/utils";

import getCourseIdFromUrl from "@ueu/ueu-canvas/course/getCourseIdFromUrl";
import {ICourseData} from "@ueu/ueu-canvas/courseTypes";
import AssignmentKind from "@ueu/ueu-canvas/content/assignments/AssignmentKind";
import {IAssignmentData} from "@ueu/ueu-canvas/content/types";


type ExportAppProps = {
    initialCourse?: ICourseData | undefined,
    initialAssignment?: IAssignmentData | undefined,
}




function ExportApp({initialCourse, initialAssignment}: ExportAppProps) {

    const [course, setCourse] = useState<ICourseData | null | undefined>(initialCourse);
    const [assignment, setAssignment] = useState<IAssignmentData | undefined>(initialAssignment)
    const [modalOpen, setModalOpen] = useState<boolean>(false);
    const [canClose, setCanClose] = useState<boolean>(false);
    const [message, setMessage] = useState<string>('Error');
    const [header, setHeader] = useState<string>('Alert');
    const [multiTermModal, setMultiTermModal] = useState<boolean>(false);
    // Modals render here (inside our .lxd-bs subtree) rather than on Canvas's <body>,
    // so the scoped Bootstrap CSS applies to them.
    const modalContainer = useRef<HTMLDivElement>(null);

    useEffectAsync(async () => {
        if (!course) {
            const id = getCourseIdFromUrl(document.documentURI);
            if (id) setCourse(await getCourseData(id));
        }
    }, []);

    useEffectAsync(async () => {
        if (!course) {
            setAssignment(undefined)
            return;
        }
        const urlParams = new URLSearchParams(window.location.search);
        const stringId = urlParams.get('assignment_id');
        const assignmentId = stringId? parseInt(stringId) : undefined;
        if (assignmentId && !assignment) {
            const assignment = assignmentId ? await AssignmentKind.get(course?.id, assignmentId) : undefined;
            setAssignment(assignment);
        }
    }, [course])

    function popUp(text: string, header: string = "Alert", closeButton: boolean = false) {
        setMessage(text);
        setHeader(header);
        setCanClose(closeButton);
        setModalOpen(true)
    }

    function popClose() {
        setModalOpen(false);
    }

    function showError(event: ErrorEvent) {
        popUp(event.message, "Error", true);
        window.removeEventListener("error", showError);
    }

    const handlerProps = {
        popUp, popClose, showError
    }


    return (course && <div ref={modalContainer} data-bs-theme="light" style={{display: "contents"}}>
        {assignment && <ExportOneButton {...handlerProps} {...{course, assignment}} />}
        <ExportAllButton {...handlerProps} {...{course}}/>
        <ExportAcrossSectionsButton {...handlerProps} {...{course}}/>
        <button onClick={(event) => {
            setMultiTermModal(true);
            event.preventDefault();
            return false
        }}>...
        </button>

        <SpeedGraderModalDialog container={modalContainer} canClose={canClose} show={modalOpen} header={header} message={message}>
        </SpeedGraderModalDialog>
        <DateRangeExportDialog
            container={modalContainer}
            show={multiTermModal}
            course={course}
            handleHide={() => setMultiTermModal(false)}
            handleShow={() => setMultiTermModal(true)}
            onExporting={() => {
                popUp("Exporting")
            }}
            onFinishedExporting={() => {
                popClose();
            }}
        ></DateRangeExportDialog>
    </div>)
}


export default ExportApp