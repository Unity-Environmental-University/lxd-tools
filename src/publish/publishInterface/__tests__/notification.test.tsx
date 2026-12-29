/** @jest-environment-options {"url":"https://careeredge.instructure.com"} */
import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { EmailLink, notificationTemplateId } from "../EmailLink";
import PageKind from "@ueu/ueu-canvas/content/pages/PageKind";

const course = { id: 7, name: "BP_TEST", isUndergrad: () => true, isGrad: () => false } as any;
const props = { course, user: { email: "test@example.invalid" }, emails: ["teacher@example.invalid"], termData: {} } as any;
afterEach(() => { localStorage.clear(); jest.restoreAllMocks(); });

it("keeps standard templates separate", async () => {
  const origin = "https://unity.instructure.com";
  expect(await notificationTemplateId(course, origin)).toBe(7775658);
  expect(await notificationTemplateId({ ...course, isUndergrad: () => false, isGrad: () => true }, origin)).toBe(7773747);
});

it.each([true, false])("ends loading and keeps manual composition (CE configured: %s)", async configured => {
  if (configured) localStorage.setItem("CANVAS_INSTANCES", JSON.stringify({
    ce: { origin: window.location.origin, notificationTemplates: { career: 321 } },
  }));
  const get = jest.spyOn(PageKind, "getByString").mockRejectedValue(new Error("404"));
  render(<EmailLink {...props} />);
  expect(await screen.findByRole("status")).toHaveTextContent(configured ? "unavailable" : "No CE notification template configured");
  expect(screen.queryByText("Loading...")).toBeNull();
  expect(screen.getByRole("link")).toHaveAttribute("href", expect.stringContaining("mailto:"));
  if (configured) expect(get).toHaveBeenCalledWith(321, "publish-form-email");
  else expect(get).not.toHaveBeenCalled();
});
