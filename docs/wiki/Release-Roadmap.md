# Release roadmap

**Current release: 1.6.8.** A test-only fix so CI passes again; the app is the same as 1.6.7. **1.6.7** brought the rest of the known bug list and a round of interface changes; see [1.6.7 scope](#167-scope) below. No database migrations. 1.6.6 and migrations V43–V45 are deployed. About remains Version 26.1; hosted deployment status is tracked separately in [Deployment](Deployment).

| Version | Scope | Status |
| --- | --- | --- |
| 1.0.0 | First official release | Git tag exists |
| 1.1.0 | Modularization, test split, admin UX foundation | Git tag exists |
| 1.1.1 | Board deletion and stability | Implemented; tested locally |
| 1.1.2 | Deployment and security checks | Before release |
| 1.2.0 | User-centric board URLs | Implemented; tested locally |
| 1.2.1 | Documentation and wiki cleanup I | Documentation updated |
| 1.3.0 | Username search | Implemented; tested locally |
| 1.4.0 | Board settings: core persistence | Implemented; tested locally |
| 1.5.0 | Advanced controls and release checks | Committed as `7f4d5c1` |
| 1.5.1 | Aero/Aqua themes, shared controls, Docker live reload | Committed as `e8c4105` |
| 1.5.2 | Five themes and animated backgrounds | Committed as `6d712dd` |
| 1.5.3 | Profiles, settings autosave, panels, and animation performance | Committed as `93a2e2b` |
| 1.5.4 | Board privacy and dedicated pages | Committed |
| 1.5.5 | Home feed, navigation, and appearance controls | Committed |
| 1.5.6 | Frontend consolidation, About, favicons, and responsive panels | Committed |
| 1.5.7 | Mustache (now Valencia), shared icons, pattern placeholders, and production samples | Committed |
| 1.5.8 | Widget picker, panel animations, appearance controls, and editor cleanup | Committed |
| 1.5.9 | Backend consolidation, paginated boards, widget analytics, and legacy retirement | Committed as `edbb620` |
| 1.6.0 | Public/private, owner/admin, and visitor permission enforcement | Implemented and tested locally; committed |
| 1.6.1 | Berry glass/frost materials, Social widgets, and widget editing refinements | Committed as `5d8653d` |
| 1.6.2 | Instagram follower/posts integration and visitor homepage | Committed as `e293ea9` |
| 1.6.3 | Board/editor consolidation, rendering and cache optimization, and Safari measurements | Committed as `45e471d` |
| 1.6.4 | Simplification pass, Stars and Lava rebuilds, per-board themes, and theme id rename | Committed as `ef8d1fd`; deployed |
| 1.6.5 | Local setup links, TypeScript editor config, and project map checker | Committed as `4e03f38` |
| 1.6.6 | Security hardening (system boards, embeds, Content-Security-Policy, rate limits, account security, stored addresses) and the "fix first" bug list | Committed as `98d31a6`; deployed |
| 1.6.7 | Smaller-bugs list, Berry pearl wallpaper, SF Symbols icons, dock hover labels, text panel buttons, and editing one widget from the board | Committed as `be989ef`; deployed |
| 1.6.8 | Board editor test no longer leaves an unhandled error, so CI passes | Committed |
| 1.7.0 | Widget library expansion I | Later |
| 1.8.0 | Widget library expansion II | Later |
| 1.9.0 | Insights I | Later |
| 1.9.5 | Cleanup checkpoint | Later |

A Git tag or pushed commit does not prove a hosted deployment or a published GitHub Release.

## 1.2.0 implementation notes

Owner-qualified URLs, legacy compatibility, reserved-name validation, and updated navigation are in place. Slugs stay globally unique; renames do not retain historical aliases. No schema migration is required.

See [Pages and editing](Pages-and-Editing), [API reference](API-Reference), [verification record](Testing), and [rollout/rollback](Deployment).

## 1.2.1 documentation notes

README, wiki, and Obsidian tracking now reflect the URL implementation and one-command Docker preview. Existing wiki page names remain so bookmarks work. Search and appearance persistence have since been implemented; 1.6.0 completes the current access rules, while richer insights remain planned.

## 1.6.7 scope

**Interface**

- Berry has a new wallpaper: four soft, slowly drifting color fields that adapt to the board color and to dark mode. Its theme picker preview is a small version of it.
- Icons are Apple SF Symbols, as a trial (see [Appearance and panels](Board-Appearance-and-Panels)).
- Hovering a dock dot shows its name as plain text above the dock: Home, Search, and your `@username`.
- The Account panel's Insights and board buttons are text buttons; the board button shows your main board's name. Board Settings' switcher is a **Boards** text button.
- On your own board, hovering a widget shows a "more" button that edits just that widget, with Save, Cancel, and Delete, without entering Edit mode.

**Fixes**

- Board library, old `/b/` links, the "Board deleted" notice, stuck "Unsaved board settings", buttons blinking after Save, and order gaps marking a board as changed.
- Bio is optional; messages name the Name and Bio fields. Unknown widget types are no longer turned into Embed.
- Lava repaints with reduced motion on and recovers after a lost graphics context. Old patterns no longer create invisible elements.
- The Instagram card says what state it is in. A photo that loads after a failure shows again.
- Sign-in stops on an empty password and follows `?mode=signup`. Board and user addresses are encoded in API calls. Colors in 3, 4, 6 and 8 digit hex are read correctly.
- Signup with a password over 72 bytes answers 400 instead of 500. A long view source is a 400. A taken username is a 409 in profile settings too. Errors outside the controllers use the API's own shape. `POST /api/board` answers 201. A version clash on board settings is a 409. `mine` and `by-owner` are reserved board URLs.

## 1.6.6 scope

**Security**

- Migration V43 makes the four retired system boards (Home, Insights, Settings, Sign In) private. Their rows, widgets, and events are kept, and a board that is someone's main board is left public.
- The retired `user-settings`, `admin-settings`, `signin`, and `signup` widget types cannot be added to a board; widgets already saved with them still save and can be removed.
- Embed widgets load in a sandboxed frame that cannot navigate the tab, open dialogs, or start downloads, send only the site origin as referrer, and carry a title. New embed URLs must be `https://`.
- The site sends a Content-Security-Policy, `nosniff`, and a referrer policy from `frontend/vercel.json`; see [Deployment](Deployment).
- Failed sign-ins are limited per email and address together, so guesses from elsewhere no longer lock the owner out. Sign-up is limited to 10 attempts per address per hour.
- Changing the sign-in email needs the current password and signs out other sessions. Settings gains password change, sign out everywhere, and account deletion. Password reset by email is not built.
- Visits are counted once per address and board per 30 minutes. Visitor addresses are no longer stored, and V44 erases the stored ones.
- One board owner can use at most 8 of the 20 daily Instagram fetches (V45).
- An account holds at most 50 boards and a board at most 100 widgets. Disabled widgets are not sent to board pages. The public main-board lookup no longer returns the internal user id. A write to a private board by someone who cannot manage it answers 404. New board objects are private unless made public. The backend container runs as an unprivileged user.

**Fixes**

- Leaving `/username` with unsaved edits asks first; Edit and Delete keep working after a board URL rename there.
- Pressing Save with a widget's settings open keeps that widget's edits. A failed Board Settings save offers Discard changes.
- Account settings no longer revert text typed during an autosave, and their fields are no longer squeezed into a narrow column on wide screens.
- Sign-out always ends the session in the browser. A hard reload no longer flashes the signed-out view, and a failed session check is retried.
- Sign-in opens the main board, or the most recently updated own board when there is none.
- Stars reacts to level, light/dark, and theme changes after it has loaded.

## 1.6.0 scope

- Declare access on API handlers and deny undeclared application endpoints. Resolve matched path variables so reserved-looking slugs, encoded paths, and context paths cannot skip access checks.
- Share owner/admin checks across board reads, writes, widgets, editor snapshots, and insights. Keep account preferences scoped to their owner and main-board selection restricted to owned public boards.
- Clear permissions and personal data when the account or board changes; cancel stale loads and keep edit actions disabled until authorized. Limit automatic bearer headers to same-origin API requests.
- Verify allowed and denied actions, unchanged data after denied writes, and expired/revoked sessions. See [Permissions](Permissions) and [Testing](Testing).

The old configurable page/widget permission matrix belonged to retired system boards. It is outside this release; no new admin page, migration, or permission schema is required.

## Current work and rollout

**Simplification pass (after 1.6.3, not yet released).** Pending migrations, applied at the next backend deploy:

- **V40** drops the theme, pattern, intensity, and color-mode CHECK constraints. `AppearanceRules` is now the only list of allowed values, so a new theme no longer needs a migration.
- **V41** converts `widgets.config_json` to `jsonb`. It rewrites the column (a brief lock on `widgets`), and any unparseable legacy config becomes `{}`.
- **V42** renames theme ids in boards and Home appearances (`default` → `berry`, `frutiger-aero` → `aero`, `omahakase` → `omakase`, `lofi` → `valencia`) and sets both column defaults to `berry`. The old ids are still accepted by the API and frontend and converted to the new ones.

API changes in the same pass:

- The unused `PATCH /meta`, `PATCH /url`, single-widget create/update/delete, `PUT /widgets/sync`, and `GET /api/insights/{boardId}` endpoints are removed.
- Sign-in can now return 429 after repeated failures.
- Profile saves require an email and return 409 when it's taken.
- Client IPs now come from `X-Forwarded-For`.

The 1.6.3 cleanup shares board loading, separates settings draft ownership, improves loading/retry errors, preserves widget render inputs, pauses hidden-tab Instagram polling, and adds bounded image caching. No new migration is required.

Home's local sample activity and suggested profiles are a development preview, gated to localhost outside production. A real community activity API, following, publishing, reactions, and comments remain planned. Instagram counts/recent posts are implemented; other social platforms still use URL-only detection.

The 1.6.0 implementation passed 119 backend tests (including PostgreSQL), 141 frontend tests, and both package/production builds. The release contains these verified changes; hosted rollout is tracked separately. Before the next hosted rollout, verify current provider state, pending migrations, production settings, backups, and the authenticated user journey. See [Deployment](Deployment).

Committed in 1.5.3: sidebar profile editing, settings autosave, board switching, Search/Account/About redesigns, Meteor and scroll refinements, shared panel materials, and hidden-tab animation suspension. Details: [Appearance and panels](Board-Appearance-and-Panels).
