/** @jest-environment-options {"url":"https://careeredge.instructure.com/courses/12/settings"} */
import { act } from "react";
import { Account } from "@ueu/ueu-canvas/Account";
import { getFacultyPages } from "@ueu/ueu-canvas/profile";

jest.mock("./PublishApp", () => () => null);

it("reports the current Canvas site when Faculty Bios discovery fails", async () => {
  document.body.innerHTML = '<div id="course_status"></div>';
  jest.spyOn(Account, "getAll").mockResolvedValue([]);
  await act(async () => { await import("./index"); });
  await expect(getFacultyPages("Instructor")).rejects.toThrow(
    'No "Faculty Bios" course found on https://careeredge.instructure.com'
  );
});
