import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import * as faculty from "@ueu/ueu-canvas/profile";
import { FacultyProfileSearch } from "../sectionDetails/FacultyProfileSearch";
import { IUserData } from "@ueu/ueu-canvas/canvasDataDefs";

it("passes the marked portrait and legacy fields through manual profile selection", async () => {
  const user = { id: 7, name: "Test Teacher" } as IUserData;
  const body = '<strong><em>Test Teacher</em></strong><div><h4>Instructor</h4><p>Bio</p></div>' +
    '<div data-profile-image><img src="/files/42/preview"></div><img src="/files/99/preview">';
  const search = jest.spyOn(faculty, "getFacultyPages").mockResolvedValue([{ body, title: "Fallback" } as never]);
  const select = jest.fn();
  render(<FacultyProfileSearch user={user} onProfileSelect={select} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Teacher" } });
  fireEvent.click(screen.getByText("Submit"));
  fireEvent.click(await screen.findByText("Use this for profile"));
  expect(select).toHaveBeenCalledWith(expect.objectContaining({
    displayName: "Test Teacher", bio: "<p>Bio</p>", imageLink: expect.stringContaining("/files/42/"),
  }));
  search.mockRestore();
});
