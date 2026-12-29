import { profileFromFacultyPage, renderProfileVerified } from "../profileRenderer";
import { verifySavedPortrait } from "../portrait";
import { fetchJson } from "@ueu/ueu-canvas/fetch/fetchJson";
import { IUserData } from "@ueu/ueu-canvas/canvasDataDefs";

jest.mock("@ueu/ueu-canvas/fetch/fetchJson", () => ({ fetchJson: jest.fn() }));
const user = { id: 7, name: "Test Teacher" } as IUserData;
const image = '<img src="/courses/5/files/42/preview">';
const tagged = '<div data-profile-image>' + image + '</div>';
const banner = '<img alt="banner" src="/files/9/preview">';
const legacy = '<strong><em>Teacher Name</em></strong><div><h4>Instructor</h4><p>Biography</p></div>';
function parse(images: string) {
  return { ...profileFromFacultyPage({ title: "Fallback", body: legacy + images } as never, user), user };
}
const old = '<img src="/files/7/preview" data-api-endpoint="/api/v1/files/7">';
const home = '<h2>Meet Your Instructor!</h2><div>' + old + '<div class="cbt-instructor-bio">Old</div></div>';
const target = '<div data-profile-name></div><div data-profile-bio></div><div data-profile-image>' + old + '</div>';

it.each([image, tagged, banner + image, tagged + banner])("resolves portrait and legacy fields: %s", images => {
  const profile = parse(images);
  expect(profile.imageLink).toContain("/files/42/");
  expect(profile.displayName).toBe("Teacher Name");
  expect(profile.bio).toContain("Biography");
});

it.each(["", tagged + tagged, image + image])("blocks unresolved portraits: %s", images => {
  expect(renderProfileVerified(home, parse(images), 1).ok).toBe(false);
});

it.each([home, target])("updates only the intended portrait and checks saved identity: %s", async html => {
  const profile = parse(tagged);
  const result = renderProfileVerified(banner + html, profile, 1);
  if (!result.ok) throw Error(result.problem);
  expect(result.html).toContain(banner);
  expect(result.html).toContain("/api/v1/files/42");
  expect(result.html).not.toContain("/files/7");
  (fetchJson as jest.Mock).mockResolvedValueOnce({ body: result.html.replace("/files/42/preview", "/files/42/download") })
    .mockResolvedValueOnce({ body: html });
  await verifySavedPortrait(1, "home", profile.imageLink!);
  await expect(verifySavedPortrait(1, "home", profile.imageLink!)).rejects.toThrow("Saved portrait");
});
