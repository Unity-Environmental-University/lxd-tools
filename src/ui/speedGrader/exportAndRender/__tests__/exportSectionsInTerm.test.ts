import {mockCourseData} from "@ueu/ueu-canvas/course/__mocks__/mockCourseData";
import {mockTermData} from "@ueu/ueu-canvas/__mocks__/mockTermData";
jest.mock('@ueu/ueu-canvas/course/getCourseIdFromUrl', () => jest.fn(() => 1))
jest.mock('@/ui/speedGrader/saveDataGenFunc')
jest.mock('@/ui/speedGrader/getData/getRowsForSections')
jest.mock('@ueu/ueu-canvas/Account')
jest.mock('@ueu/ueu-canvas/course/blueprint');
jest.mock('@ueu/ueu-canvas/course/getSections', () => ({ getSections: jest.fn() }))
jest.mock('@ueu/ueu-canvas/course/index', () => ({
    getCourseData: jest.fn(),
    getCourseById: jest.fn(),
    getWorkingCourseData: jest.fn(() => ({
        ...mockCourseData,
        term: mockTermData,
    })),
}))


import {saveDataGenFunc} from "@/ui/speedGrader/saveDataGenFunc";
import {Course} from "@ueu/ueu-canvas/course/Course";
import {Term} from "@ueu/ueu-canvas/term/Term";
import {exportSectionsInTerm} from "@/ui/speedGrader/exportAndRender/exportSectionsInTerm";
import {getRowsForSections} from "@/ui/speedGrader/getData/getRowsForSections";
import getCourseIdFromUrl from "@ueu/ueu-canvas/course/getCourseIdFromUrl";
import {getCourseData} from "@ueu/ueu-canvas/course";

import {getSections} from "@ueu/ueu-canvas/course/getSections";

describe('exportSectionsInTerm', () => {
    let mockCourse = new Course(mockCourseData)
    const mockTerm = new Term(mockTermData);
    const mockSections = [
        {...mockCourseData, id: 100},
        {...mockCourseData, id: 101},
        {...mockCourseData, id: 102},
    ].map(a => new Course(a));
    const getTermByIdSpy = jest.spyOn(Term, 'getTermById')
    getTermByIdSpy.mockResolvedValue(mockTerm);

    beforeEach(() => {
        jest.clearAllMocks();
        Course.getFromUrl = jest.fn(async () => mockCourse);
        Term.getTermById = jest.fn(async () => mockTerm)
        mockCourse = new Course(mockCourseData);
        mockCourse.getTerm = jest.fn(async () => mockTerm);
    });

    (getSections as jest.Mock).mockResolvedValue(mockSections)
    const mockRows = ['row1', 'row2', "row3"];
    const generatedSaveFunc = jest.fn();
    (saveDataGenFunc as jest.Mock).mockReturnValue(generatedSaveFunc);
    (getRowsForSections as jest.Mock).mockReturnValue(mockRows);

    it("Gets the course from Url if not provided", async() => {
        (getCourseData as jest.Mock).mockResolvedValue(mockCourseData);
        const rows = await exportSectionsInTerm();
        expect(getCourseIdFromUrl as jest.Mock).toHaveBeenCalled();
        expect(rows).toEqual(mockRows)
    })
    it("Does not get course from Url if course with term is provided", async() => {
        const rows = await exportSectionsInTerm({...mockCourseData, term: mockTermData});
        expect(getCourseIdFromUrl as jest.Mock).not.toHaveBeenCalled();
        expect(rows).toEqual(mockRows)
    })

    it("Fetches the course with its term if the provided course has no term", async() => {
        (getCourseData as jest.Mock).mockResolvedValue({...mockCourseData, term: mockTermData});
        const rows = await exportSectionsInTerm({...mockCourseData, id: 5, term: undefined});
        expect(getCourseData).toHaveBeenCalledWith(5, {queryParams: {include: ["term"]}});
        expect(rows).toEqual(mockRows)
    })

    it("Works if term is provided in various forms", async() => {
        expect(await exportSectionsInTerm({...mockCourseData, term: mockTermData})).toEqual(mockRows);
        expect(await exportSectionsInTerm({...mockCourseData, term: mockTermData}, 1)).toEqual(mockRows);
        expect(await exportSectionsInTerm({...mockCourseData, term: mockTermData}, mockTerm)).toEqual(mockRows);
    })

})
