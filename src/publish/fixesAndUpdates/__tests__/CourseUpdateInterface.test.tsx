import {fireEvent, render, waitFor} from "@testing-library/react";
import "@testing-library/jest-dom"
import React from "react";
import {CourseUpdateInterface, CourseUpdateInterfaceProps} from "../CourseUpdateInterface";
import {mockCourseData} from "@ueu/ueu-canvas/course/__mocks__/mockCourseData";
import { Course } from "@ueu/ueu-canvas/course/Course"
import {mockFailedValidation, mockValidation} from "../validations/__mocks__/mockValidation";
import {UpdateStartDate} from "../UpdateStartDate";

import {screen} from "@testing-library/react";
const mockDev = new Course({...mockCourseData, name: 'DEV_TEST000', course_code: 'DEV_TEST000'});
const mockBp = new Course({...mockCourseData, name: 'BP_TEST000', course_code: 'BP_TEST000', blueprint: true});

jest.mock('../CourseValidator', () => ({
    CourseValidator: jest.fn(() => <div>validator</div>)
}))
jest.mock('../UpdateStartDate', () => ({
    UpdateStartDate: jest.fn(() => <div>startDate</div>)
}))

const renderComponent = (props: Partial<CourseUpdateInterfaceProps> = {}) => {
    const defaultProps: CourseUpdateInterfaceProps = {
        course: new Course(mockCourseData),
        parentCourse: new Course(mockCourseData),
        allValidations: [],
        refreshCourse: jest.fn(),
        ...props,
    };

    return render(<CourseUpdateInterface {...defaultProps} />);
};
it('is disabled when not a BP or DEV', async () => {
    renderComponent({
        course: new Course({...mockCourseData, name: '24_ANIM102', blueprint: false})
    })
    await waitFor(() => screen.getByRole('button'));
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
})
it('is enabled when BP', async () => {
    renderComponent({
        course: mockBp
    })
    await waitFor(() => screen.getByRole('button'));
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByRole('button')).not.toBeDisabled();
})
it('is enabled when DEV', async () => {
    renderComponent({
        course: mockDev
    })
    await waitFor(() => screen.getByRole('button'));
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByRole('button')).not.toBeDisabled();
})

it('displays validator', async () => {
    const allValidations = [mockValidation, mockFailedValidation, mockFailedValidation];
    const course = mockDev;
    const onChangeMode = jest.fn();
    renderComponent({course, allValidations, onChangeMode});
    await waitFor(() => screen.getByRole('button'));
    await waitFor(() => screen.getByRole('button').click())
    await waitFor(() => screen.getByText(/Show All Tests/));
    await waitFor(() => screen.getByText(/Show All Tests/).click());
    await waitFor(() => expect(onChangeMode).toHaveBeenCalled());
    expect(onChangeMode).toHaveBeenCalledWith('unitTest')
    await waitFor(() => expect(screen.queryByText(/validator/)))
    expect(screen.getAllByText(/validator/)).toHaveLength(1);
})

it('shows a completion message when validations finish', async () => {
    renderComponent({course: mockDev, allValidations: []});

    await waitFor(() => screen.getByText('DEV Content Changes/Fixes'));
    fireEvent.click(screen.getByText('DEV Content Changes/Fixes'));
    await waitFor(() => expect(screen.getByRole('button', {name: 'Run Validations'})).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', {name: 'Run Validations'}));

    await waitFor(() => expect(screen.getByText('Validations complete')).toBeInTheDocument());
})

it('shows the completion message again for a second run', async () => {
    renderComponent({course: mockDev, allValidations: []});

    fireEvent.click(screen.getByText('DEV Content Changes/Fixes'));
    const runButton = await waitFor(() => screen.getByRole('button', {name: 'Run Validations'}));
    fireEvent.click(runButton);
    await waitFor(() => expect(screen.getByText('Validations complete')).toBeInTheDocument());

    fireEvent.click(runButton);
    await waitFor(() => expect(screen.getByText('Validations complete')).toBeInTheDocument());
})

it('does not remount the Update Start Date panel when validations run', async () => {
    // Remounting would reset the panel's state and refetch its dates, which shows up as a flicker
    const lifecycle = {mounts: 0, unmounts: 0};
    (UpdateStartDate as jest.Mock).mockImplementation(() => {
        React.useEffect(() => {
            lifecycle.mounts++;
            return () => {
                lifecycle.unmounts++;
            };
        }, []);
        return <div>startDate</div>;
    });

    renderComponent({course: mockDev, allValidations: []});

    fireEvent.click(screen.getByText('DEV Content Changes/Fixes'));
    fireEvent.click(await screen.findByRole('button', {name: 'Update Start Date'}));
    await screen.findByText('startDate');
    expect(lifecycle).toEqual({mounts: 1, unmounts: 0});

    // Running validations changes several pieces of this component's state
    fireEvent.click(screen.getByRole('button', {name: 'Run Validations'}));
    await waitFor(() => expect(screen.getByText('Validations complete')).toBeInTheDocument());

    expect(screen.getByText('startDate')).toBeInTheDocument();
    expect(lifecycle).toEqual({mounts: 1, unmounts: 0});
})
