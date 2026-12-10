# Project rules

Instructions for any coding agent working in this repo (Cursor, Claude Code, or others).
This is the single source of truth for this project's rules. `CLAUDE.md` imports it, `AGENTS.md` and `.cursor/rules/project-rules.mdc` point to it. Change rules here, not there.

## What this project is

A clickable mockup of Tech-PM, the Biomed Global dev team's project management tool (a Kanban board for eight devs and Daniell, who leads and also develops; names under "Team" in features.md).
It is for review, not production: the team clicks through screens as they're ready, at any standup from Thu 10 Dec 2026. The Thu 17 Dec 2026 retro decides the defaults still marked "to confirm".
The real app is built separately inside Kulify (D55); nothing here is reused as app code.

- Screens: a screen goes into the top bar (Work's tabs once the Kulify shell is in, D57) as soon as it has something to show, even if thin; it doesn't wait for the retro. Built: Team board (F01), Timeline (F14), My work (F15), Tickets queue (F05, thin) and Standup view (F11; present mode not yet). Reports (F20) stay disabled until built. The Project page (F16) opens from project names on the board, the Timeline and system names in the Tickets queue—not from the top bar.
- Feature notes (F01 to F21) and decisions (Dnn) are the spec: [features.md](features.md). Read it before planning any change, and say which feature, decision or bug the change serves.
  It summarises the Tech-PM_Documentation vault, which wins if the two disagree. If something you need isn't in it, ask rather than infer it from the code.
- Sync, login, Jira and server behaviour are not mocked. They are explained out loud, so don't build them as real features. A button that simulates one (e.g. "Simulate Jira sync") is fine.

## Stack

- Plain HTML, CSS and JavaScript. No build step, no framework, no npm packages, no CDN scripts (D42). Open `index.html` in a browser to run it. Node-only checks may live in the git-ignored `doc-temp/`; the mockup must never load them. Do not install, run or add Playwright or Chromium (or any browser automation) for this repo — browser verification is by hand only.
- `index.html`: the shell. `styles.css`: all styling. `app.js`: all behaviour, one IIFE in strict mode, grouped into `// ---------- Section ----------` blocks (Constants, State, Helpers, Projects, Dialog helper, Moves, Board, Back of the card, Timeline, Jira sync, Tickets queue, Project page, My work, Standup view, Shell). `data.js`: the mock data, as `window.MOCK`, filled from the Technical Update sheet.
- All data comes from `data.js`. `app.js` never hard-codes people, projects or cards. "Today" is `MOCK.meta.today`, never the real clock, so the mockup looks the same on any day.
- Nothing is saved: cards, projects and viewer state live in memory; "Reset the mockup" goes back to `data.js`. Don't add cookies or network calls except the DM Sans stylesheet from Google Fonts (D42 forbids CDN **scripts**, not font CSS; offline falls back to system UI fonts). The only `localStorage` use is theme preference, key `techpm.mockup.theme` (`system` | `light` | `dark`), read and written inside `try`/`catch` so a blocked store does not break the page. Reset does not clear theme.
- Look: Kulify-aligned mockup chrome (D56): tokens, spacing and component patterns come from the local Kulify web app (`apps/web/src/styles.css`, `AppShell.tsx`, `components/ui/`) as well as DESIGN.md — compact shell, flat surfaces, one teal `--accent` for primary actions and current location, status colours always with a label, card detail in a 400px right side panel with the board still visible, modals only for confirmations, no emoji as icons.
- Escape anything from data before putting it into HTML (use `esc()`).
- Check (syntax): `node --check app.js && node --check data.js`. Node.js is installed; use it only for checks, never as a runtime dependency.
- Full gate: the syntax check above and `node doc-temp/check-data.js`, then open `index.html` in a browser by hand (`index.html?verify=1` collects uncaught errors), check the console has no errors, and walk the scenarios ticked in `doc-temp/tasks.md` (or the ones the change touches). Say which were walked by hand and which weren't.
- Checks that "fail before the change": prefer a small Node script in `doc-temp/` that loads `data.js` (and, where possible, the helper being tested) and exits non-zero on failure. When only the browser can show it, write the exact click steps and the expected result instead, and label it a manual check.

## Local machine

- There is no admin access on the current development device. The tools this project needs (Node.js, Git, a browser) are already installed.
- Don't ask for admin access, and don't propose installs, "Run as administrator", elevated shells or system setting changes. Work with what is installed, as a standard user.
- If a command fails in a way that looks like missing rights or a missing tool, report the exact error instead of suggesting an admin step.

## Policy constants

Findings and changes must respect these. A change that breaks one is a bug, even if it looks fine.

- It must always read as a mockup: keep the "Mockup" strip, the sample-data note and the Reset button on every screen.
- Data from the Technical Update sheet (Planning, Development In Progress and Maintenance tabs) may be used for real project names, PICs and dates. Jira tickets in `data.js` must be neutral: none that mention bank or credit card statements, customers' personal details, or anything else sensitive. Text taken from the sheet's weekly updates leaves out links and email addresses. When unsure, rewrite or leave it out.
- `Technical Update.xlsx` stays out of git: keep it in `doc-temp/`, and `.gitignore` also ignores every `.xlsx` file. Copy values into `data.js` by hand or with the `fill-mock-data` skill.
- Mirror the app's rules as the feature notes state them: soft WIP limit 3 (a notice, never a block, D04), devs order only their own cards, any dev can flag urgent work and change any card or project, with every change logged (D44 to D47; management has no Tech-PM access and asks Daniell, D14), only Daniell changes team settings (D49), Jira stays the intake, the sheet's Planning tab is never written to.
- Defaults that are still open show on screen marked "to confirm" until the 17 Dec retro decides them, e.g. Live cards dropping off after 7 days and the 7-day stuck threshold. The full list is in [features.md](features.md), under "Open until the 17 Dec retro".

## How to work

- Plan before changing more than one file, and say which feature, decision or bug the change serves.
- Every fix or feature comes with a check that fails before the change and passes after. Run it and show the
  command and output (or the manual steps and what you saw). If you can't make it fail, say so.
- Mark each figure as observed (you ran or read it) or worked out (you inferred it).
- Don't declare your own work verified. A review in a fresh chat, ideally with a different model, does that.
- Clarifying questions: ask them as multiple choice, using your question tool if you have one, otherwise as a
  numbered list. Base each option on the existing code and industry practice.
- Never hard-code an absolute path in code, config or docs.

Shared skills in `.claude/skills/` (Cursor and Claude Code both load them): `sweep-comments`, `commit-message`, `fill-mock-data` (fills `data.js` from the Technical Update sheet).
Developers may also have personal skills and a git-ignored `CLAUDE.local.md`; those add to this file, never override it.

## Comment policy

Every comment must pass both core tests:

- DURABILITY: still true and useful after this change is merged and forgotten.
- NON-REDUNDANCY: says something the code itself does not.

Allowed types (a comment must be one of these):

1. Contract or interface docs
2. Why-rationale for a future reader
3. Warnings and invariants
4. Domain or environment knowledge
5. Actionable TODO/FIXME with an owner or trigger, and an action
6. Durable external references (specs, vendor docs). In this mockup, feature IDs (F01 to F21) and decision IDs (Dnn) count as references to the spec, e.g. `// Soft limit count (F03): ...`.

Denied types (a comment must match none of these):

1. Ticket or plan-doc citations (doc-temp plans, analysis reports, task list items)
2. Other internal short-codes (e.g. "item 4b", "bug 3")
3. History or change narration ("changed from X", "now uses Y")
4. Justification by precedent ("same as elsewhere")
5. Redundant restatement or commented-out code
6. Implementation rationale or decision defence ("we chose this because the plan said")

When a comment mixes a denied part with a real contract, why or domain explanation, strip only the denied part.

## Git

- Before changing a file that has uncommitted work, stop and ask the user to commit first.
- Commit messages use Conventional Commits with a scope, e.g. `feat(board): add owner field to the back of the card` (see the `commit-message` skill). No Co-Authored-By or AI trailers.
