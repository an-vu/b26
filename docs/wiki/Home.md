# Start here

BlueBerry 26 (B26) is a board builder: users create pages, arrange widgets, and share a main board at `/<username>`.

**Returning after a while? Start with one of these:**

| I want to… | Read this |
|---|---|
| Run the app without installing Java, Node, or PostgreSQL | [Docker setup](Docker) |
| Edit code with the Angular development server | [Local development](Getting-Started-%28Local%29) |
| Sign in as the local admin / remember “dev mode” | [Dev login and accounts](Dev-Login-and-Accounts) |
| Find the pages and their editable URLs | [Page and editing guide](Pages-and-Editing) |
| Fix a startup or login problem | [Troubleshooting](Troubleshooting) |

## The essentials

- Open Docker Desktop and run `./setup.sh`. The website is at **http://localhost:4200**; API/database ports stay internal in this workflow.
- Application data lives in **PostgreSQL**, and backend tests run against PostgreSQL too.
- The local password-bypass switch is `APP_AUTH_REQUIRE_PASSWORD=false`; it requires a backend restart/recreation. See the dev-login page before using it.
- `/settings`, `/insights`, `/signin`, and `/` are dedicated application pages. `/<username>` displays the optional public main board or a minimal profile. Open `/<username>/<board-slug>` to edit as an owner or admin. Legacy `/b/<slug>` links still work.
- No env-file copy is needed for `./setup.sh`. The separate host-development workflow still uses `backend/.env.dev`.
- **Current release: 1.6.8,** a test-only fix on top of **1.6.7:** the rest of the known bug list, a new Berry wallpaper, SF Symbols icons, dock hover labels, text buttons in the account and board panels, and editing one widget straight from the board. See [Release roadmap](Release-Roadmap). It follows **1.6.6**, a security and bug-fix release. Security: the retired system boards are private, embeds are sandboxed and `https://` only, the site sends a Content-Security-Policy, sign-in lockout and sign-up are rate limited per address, visitor addresses are no longer stored, and Settings gains password change, sign out everywhere, and account deletion. Fixes: unsaved-change prompts on `/username`, widget and Board Settings saves, sign-out, session restore on reload, the sign-in landing page, and one visit counted per visitor per half hour. See [Release roadmap](Release-Roadmap). It follows the 1.6.5 setup and tooling fixes and 1.6.4, which brought a codebase simplification pass, rebuilt Stars and Lava patterns, boards that show their own theme, and renamed theme ids (Berry, Aero, Aqua, Omakase, Kiwi, Valencia). See [Appearance and panels](Board-Appearance-and-Panels), [Release roadmap](Release-Roadmap), and [Testing](Testing). Hosted status is tracked separately.

## Understand or maintain the project

[Architecture](Architecture-Overview) · [Project structure](Project-Structure) · [Feature status](Features) · [Tech stack](Tech-Stack) · [Why this stack](Why-This-Stack)

[Configuration](Runtime-Config-%28Dev-vs-Prod%29) · [API reference](API-Reference) · [Database and backups](Dev-Data-Safety) · [Testing](Testing) · [Deployment](Deployment) · [Phone / LAN access](How-to-Access-From-Another-Device-%28Same-Network%29)

This wiki describes how the app works and how to run it. Dated hosting audits and release journals live in the project notes, not here.
