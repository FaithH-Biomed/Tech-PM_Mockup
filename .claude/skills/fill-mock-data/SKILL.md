---
name: fill-mock-data
description: Fill or refresh data.js from the Technical Update sheet (Planning, Development In Progress, Maintenance tabs), keeping the mockup's data shape and leaving out sensitive text. Use when asked to update the mockup's data.
disable-model-invocation: true
---

# Fill the mockup data

Input: $ARGUMENTS
(Which tabs or projects to fill. If empty or shown literally, fill all three tabs.)

Read `docs/project-rules.md` first, especially "Policy constants", and `docs/features.md` for what each field means.

## Before starting

Stop and report, without changing anything, if any of these fail:

- `doc-temp/Technical Update.xlsx` exists. If not, ask the user to copy it there.
- `git status --porcelain -- data.js` is empty. If not, ask the user to commit first, or to confirm going ahead without a commit.
- `git check-ignore "doc-temp/Technical Update.xlsx"` prints the path, so it can't be committed by mistake.

## Steps

1. Read the sheet. If you can't open `.xlsx` with what's installed, say so and ask the user to save the needed tabs as CSV into `doc-temp/`. Don't propose installing anything.
2. Read `data.js` and list its shape: `meta`, `settings`, `users`, `systems`, `projects` (with `planning` dates as `{ raw, date, approx }`), `cards`. Keep that shape and every field `app.js` reads (search `app.js` for `S.` and `MOCK.` to check).
3. Map the sheet:
   - **Planning tab** → `projects[].planning`, from the columns Projects, Lead Developer, Start Date, Handshake, Dev Time, Pilot, UAT, Go Live and Quarter. Keep the cell text as `raw`, the parsed date as `date` (YYYY-MM-DD), and `approx: true` for anything like "mid Oct" or "end Jan-27". Leave `date` out when the cell can't be parsed, and list it in the report. The Status column is mostly empty: don't take a project's stage from it.
   - **Development In Progress tab** → each project's `stage` (from the Stage column) and `pics` (from the PIC column). Report any stage that isn't one of Pending Handshake, Development, Pilot, UAT, Live or Completed, and ask what it should be.
   - **Maintenance tab** → projects with `area: "maintenance"` and stage Live, leaving out Completed ones.
   - **Cards** (both tabs): the weekly columns are dated. Use the newest column that has more than the empty template (the six headings To do, Working on, Pending Review, Pending Testing, Pending Deploy and Live (this week) with nothing under them). Under each heading, each item is one card in that stage; "Live (this week)" is Live. Set `enteredStage` from the column's date, or from an earlier column if the same item already sat in that stage there.
   - **Planning rows with no Development In Progress or Maintenance row** → projects at Pending Handshake with no cards (F06).
   - **Completed tab** (only if asked) → Completed projects, which later become systems in the Tickets queue (F02, F05).
4. People: map every PIC and owner to a `users` id. Report any name that matches no user, any name that looks like a second spelling of a user, and any placeholder such as "TBD". Don't invent users; ask.
5. Tickets: the sheet has no Jira tickets. Write the few the scenarios need by hand, with neutral summaries.
6. Sensitive text: from the sheet's weekly updates, leave out links, email addresses and anything about customers' personal details. Shorten long update text to a card title. List what you left out or reworded (the project and column, not the text).
7. Keep the scenario cards the task list depends on (MediDrop's mockup in Pending Review for over a week, Wei Jian's SLN ticket, Adam with three cards in Working on, Stock Take (Old) with one unticked checklist item, and a production fault that isn't flagged urgent yet, for a dev other than Daniell to flag: a task in a Maintenance row, such as Field Force Hub, with a neutral title). If the real data breaks one, for example because the item already moved on in the sheet, keep or adapt the sample card and say so.
8. Keep `meta.today` on the review date unless the user gives another.

## Checks

- `node --check data.js` passes.
- A Node script in `doc-temp/` that loads `data.js` and checks every `pics`, `owner` and `helpers` id is in `users`, every card's `projectId` is in `projects` and every `systemId` is in `systems`, and every `date` is a valid YYYY-MM-DD. Show the command and output.
- Open `index.html`, check the console has no errors, and look at both screens. Say what you looked at.

## Report

What was filled from which tab and column, what was left out and why, any unparsed dates, unknown names or odd stages, and check results. Don't commit.
