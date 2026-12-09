# Reviewing links after a DEV course is copied to a blueprint

A read-only first version fits the extension’s existing Make BP workflow. It already knows which DEV was copied, the exact ID of the newly created BP, and when Canvas finishes the import. The smallest useful addition is a **Review copied links** action that answers “Which course will this link open for someone in the new BP?”

## What the rehearsal established

In a local Canvas LMS instance we edited a notebook in BP, transferred that edit back to DEV against the shared revision, then used Canvas’s course-copy importer to make a fresh BP. We followed both links in Chrome under the authoring account.

| Link in DEV | Result after copying | Review finding |
| --- | --- | --- |
| The notebook linked to DEV’s field guide | Canvas rewrote the address and the API reference. Clicking opened the field guide inside the new BP. | Equivalent in this pair |
| A second page explicitly linked to the prior BP’s field guide | Both page bodies contained the same address. Clicking from the fresh BP opened the prior BP. Canvas reported zero migration issues. | References another course |

A third-course reference can be an intentional shared resource. Show its actual course ID and retain the finding even when identical rows are hidden. The rehearsal established where the author landed. Student access and propagation from a blueprint to its associated teaching sections need separate tests.

## Where to put it

1. Offer the action at the completed migration in `src/publish/publishInterface/MakeBp.tsx` and its `DevToBpMigrationBar.tsx` component. Pass the DEV, new BP, and migration IDs from the operation. Keep the report accessible independently of finishing and locking the BP. A future rerun should read fresh pages.
2. Start with wiki pages. Use the extension’s existing Canvas session and page reader. `src/publish/fixesAndUpdates/courseDataStore.ts` already requests pages with bodies and caches them. Bypass or refresh cached inventories for this check. Follow pagination and show unreadable pages as unknown. Pair pages by unique title, with explicit selection for renamed or ambiguous pairs.
3. Use `parseHtmlInert` in `src/utils/html.ts`. Resolve relative links against the containing page and inspect both the learner-facing address and Canvas’s `data-api-endpoint`. For a file or image, include its source address. Compare the exact Canvas origin and course path. Display the owning course without fetching third-course content.
4. Separate page differences from target evidence. A changed course ID is expected when both targets resolve to counterparts. An unchanged address into the prior BP still deserves review. Reserve “Equivalent in this pair” for verified targets, matching title and publication state, and matching page HTML after substituting those targets. Show unverified cases explicitly. Let staff open the finding in context.
5. Test by copying a DEV with both links from the table into a fresh local BP. Follow the links, rerun the report, and assert the prior-BP reference stays visible under **Needs review**. Include duplicate titles and insufficient permissions. Use a student test account for any separate claim about student access.

## Reuse and effort

Page inventory, the completion hook, session authentication, and inert parsing already exist. A page-only ownership report is a small extension feature. Verified equivalence is a larger second step. Page slugs, numeric IDs, file bytes, access settings, and ambiguous matches all affect the result. Two files with the same name can contain different materials. The browser extension can reuse the comparison rules and fixtures from Penelope. Its Node-based Canvas client and offline report renderer serve different environments.

Selective write-back is a separate feature. The Penelope prototype uses a known shared revision, shows a proposed change, checks for intervening edits, maps references, and reads the destination back. Start a BP hotfix review before the old BP is retired if the goal is to preserve edits made there. A comparison made after copying DEV only tells us what reached the new BP.

Penelope implementation references are [the page and file transfer](https://github.com/Unity-Environmental-University/penelope-course/pull/29) and [the visual comparison and its tests](https://github.com/Unity-Environmental-University/penelope-course/pull/30).
