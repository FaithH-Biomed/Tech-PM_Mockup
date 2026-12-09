---
status: copied from the Tech-PM_Documentation vault, 7 Dec 2026, updated for D44 to D49 on 9 Dec 2026
---
# Tech-PM feature notes

The spec for this mockup: what each feature (Fnn) and decision (Dnn) means, and what the mockup shows of it.
Code comments cite these IDs, so keep each ID's meaning stable.

This file is a summary of the Tech-PM_Documentation vault (a sibling folder of this repo): the feature notes F01 to F21 and the Decision Log. The vault is the source of truth. If the two disagree, the vault wins and this file gets updated. If something you need isn't here, ask rather than infer it from the code.

Release: **must** or **should** for the first release, **later** for after it.

Mockup status: **Built**, **Partial**, **Not built** (yet: screens go in as they're ready), **Explained out loud** (sync or server behaviour; never mocked), **Not mocked** (not in the first release).

## Features

| ID | Feature | What it covers | Release | Mockup |
|---|---|---|---|---|
| F01 | Team board | Six task-stage columns (To do, Working on, Pending Review, Pending Testing, Pending Deploy, Live), each with an info icon. Rows: Urgent at the top, then the Build area (one row per project in Development, Pilot, UAT or Live; header shows name, PIC and project stage), then the Maintenance area (one row per live system still getting regular updates, same six columns). Pending Handshake projects in a collapsed list; Completed projects not on the board. Tickets aren't on the board unless urgent. Drag between columns in a card's own row; every move logged; dropping on another project's row is refused. Live cards drop off after 7 days but stay on the Project page. Cell order: by owner, then each owner's own order. Any dev ticks or unticks the urgent flag and drags a task into or out of the Urgent row, each flag change logged with who and when (D44). By person switch (with a row for Daniell, who also develops, D43), dev filter, "+" in a project row's To do cell. | must | Built, including D44 (marked "to confirm" on the Urgent row). Gaps: a Dropped or KIV urgent ticket can't be shown; dropped Live tasks are not listed on the Project page stub yet. |
| F02 | Project stages | Pending Handshake, Development, Pilot, UAT, Live, Completed. Changed by any dev, with the PIC doing it as the team's habit, from the row header or the Project page (D46); can move back; every change logged. Pilot only offered when the project's Pilot is Yes (offered with a note when unknown). Completed opens the Done checklist; cancelling leaves the stage. Any dev moves a Live project to or from the Maintenance area (D46) (its stage stays Live, and it becomes a system in the Tickets queue). Completed projects leave the board and become systems with the PIC as owner. Any dev sees "New project", with themselves as the default PIC. Any dev can change a project's PIC; the Planning sync sets it on first import and again only when the Lead Developer cell changes (D45). | must | Built on the mockup: changeable stage and PIC on Build/Maintenance rows and the Project page, New project, Maintenance toggle, Completed with Done checklist, changes logged and listed under Standup Project changes. Planning sync not mocked. |
| F03 | Soft WIP limit | Count per dev: cards they own in Working on in the Build area, plus their picked-up tickets while in Working on, however they got there. Urgent cards and urgent tickets don't count. Limit 3, one team setting only Daniell changes (logged). Counter "2/3" in the By person view, My work and the Standup view: amber at the limit, red over. Daniell has a limit and counter like any dev (D43). Never blocks: a 4th card goes through with "You're at 4 of 3, mention it at standup". The Standup view lists devs over the limit. | must | Built on the board and My work (notice and By person counters). Not yet in the Standup view; no setting. |
| F04 | Jira two-way status | SLN tickets assigned to Tech-PM users show within 5 minutes; others never. A ticket card sits in the stage mapped from its Jira status. Write-back to Jira is built but off by default. Jira changes move cards on the next sync, logged as "Jira": Dropped goes to Recently closed, KIV back to Waiting, Backlog back to New. A ticket reaching Work in progress in Jira counts as picked up. Moving a picked-up ticket to Live asks "User confirmed?": Yes moves it to Live (with write-back off it shows "Open in Jira to close"); No keeps it in Pending Testing, waiting on Users. Credentials stay server side. | must | Explained out loud (sync and write-back). Board moves mark pickup per D30; **User confirmed?** on Live is built. |
| F05 | Tickets queue | Systems list, each with an owner and a backup owner. Four sections: New, Waiting, Picked up (with owner and stage, until closed) and Recently closed (last 14 days). "Unlinked" for tickets matching no system. Pick up shows only on tickets assigned to the viewer; it moves the ticket to Working on, into their My work, and counts it toward their limit. An urgent ticket stays in its section and also shows in the Urgent row. Moving a project to Maintenance, or completing it, adds it as a system. Any dev edits the systems list, logged (D47). | must | Partial: thin queue screen — systems with links to the Project page, four sections and sample tickets placed. No pick-up, owner/backup on systems, or sync. |
| F06 | Planning tab sync | Reads the Planning worksheet every hour and on "Refresh", never writes. A new row becomes a Pending Handshake project with PIC = Lead Developer. Dates show as written beside a parsed date; rough dates are marked; dates before the Start Date are flagged "check date"; text that can't be parsed shows as text and stays off the Timeline. Projects created outside Planning (by any dev, D45) are labelled "Not in Planning". A row that disappears flags its project. If a read fails, the last good copy stays and the last read time shows. | must | Explained out loud. Dates as written, rough dates, check date and unparsed text show on the Timeline. |
| F07 | Done checklist | Moving a project to Completed opens the checklist. The first item is checked automatically and lists open tasks or tickets. The UAT item reads "Owner accepted" when the Planning UAT cell is blank, "-" or "N/A". Each tick records who, when and the detail typed. "Complete anyway" works with items unticked. The saved checklist shows on the Project page, and projects completed with unticked items show in the retro report. | must | Built on the mockup: opens from Completed on the board or Project page, five items, Owner accepted wording with **to confirm**, saved checklist on the Project page. Retro report (F20) not built. |
| F08 | Access | Only users on the list can open Tech-PM; no public or guest links. Roles: Dev, Lead (Daniell, who also develops, D43; he can hold Dev as well, D48) and Admin (Faith, on top of her Dev role). The users are listed under "Team" below. Any dev can tick urgent, change any card's project, change a project's stage, area or PIC, and create projects, all logged with who and when (D44 to D47). Lead adds only team settings; Admin adds Connections and removing leavers from the user list (D49). Settings has two tabs: Team settings (only Daniell changes them) and Connections (only the Admin changes them; Daniell can see them; shows whether each connection works, never a secret). Refused API calls are logged (D49). | must | Partial: on the board every dev, Daniell included, can tick urgent and change any card's project, logged (D44, D47). Login, guest links and credentials are explained out loud. Settings isn't one of the seven mockup screens. |
| F09 | Card | Face: title (required); one owner plus optional helpers (defaults below); optional date with a type (Due, Go-live or Target), with a countdown at 7 days or less and "overdue" after; "waiting on" (asked when moving into a Pending stage: Owner or stakeholder, QA, Users, Client or Management, plus an optional name; cleared on leaving the Pending stages); age in stage in days; Jira key as a link on tickets; at most one badge: Urgent, then Ticket, then Maintenance. Back: project and its area (changed only here, by any dev on any card, logged, D47), notes, links of any kind, Unplanned tick box, activity, and for tickets the Jira description and latest comments. No priority field. | must | Partial: any dev can change project, owner and helpers on a task card's back, logged (D47, F08). Task cards: optional date and links on add and on the back (logged on the back). Tickets keep a read-only owner from Jira; Jira key click shows a toast (no navigation in the mockup). |
| F10 | Work outside GitHub | Projects and cards never need a repo. A card can hold links of any kind (GitHub PR, Power Apps app, Power Automate flow, SAP transaction, sandbox URL), but none is required. Nothing in the first release depends on GitHub. | must | Built in effect: no screen depends on GitHub. Task cards can add links on add and on the back (in-memory in the mockup). |
| F11 | Standup view | Changes since the previous scheduled standup by default. Sections: Urgent (with who flagged each card and when, D44), Over the limit, Stuck, Waiting on (grouped by who), By dev (Daniell included, D43), Project changes (new projects and stage, area or PIC changes, with who, D45, D46). Each moved card shows from, to and who moved it; new cards and cards that went live are listed per dev. Picked-up tickets follow the task rules, with the Ticket badge. Tickets not yet picked up don't show, except urgent ones under Urgent (an unassigned one shows as Unassigned). Filter by dev; present mode. | should | Partial: screen in the top bar; Project changes section live from project `changeLog`; other sections stubbed until the 17 Dec retro. |
| F12 | Standup reminder | A reminder before each standup (Mon 2:30pm, Thu 10am), default 30 minutes before, changeable in settings. Goes to the whole dev team, links to the Standup view and names anyone with no card moves since the last standup. Separate from Wei Jian's reminder bot. | should | Explained out loud (no screen) |
| F13 | GitHub auto-moves | Cards with a GitHub link move automatically from PR events. Waits until the team agrees how PRs map to stages. | later | Not mocked |
| F14 | Timeline | One bar per project, from the Planning tab: Development (Handshake to the UAT date, or Handshake plus Dev Time when there's no UAT date), UAT (UAT to Go Live), Live (from Go Live). Pilot shows as a label, since Planning has no Pilot dates. Rough dates draw dashed; unparsed dates don't draw and the text shows instead. Check-date flags show as a warning. Today line. Group by quarter, filter by PIC. Projects with no dates listed below the chart. | should | Built, on the Planning tab's dates |
| F15 | My work | Every card the dev owns, across projects, Urgent and Maintenance, plus their picked-up tickets. Dragging in To do sets their order, and the board shows the same order. Limit counter matching the board. Switch to another dev; Daniell has his own list too (D43). Helper cards listed separately. | should | Built: six-column screen in the top bar, dev switch including Daniell, WIP counter, owned and helper grids, To-do reorder (My work and board when Viewing as the owner). Includes owned Live cards no longer on the board. |
| F16 | Project page | Opens from a project's row header on the board, the Timeline and the Tickets queue. Planning values as written beside the parsed dates, all tasks including Live cards no longer on the board, linked tickets, the history of stage, area and PIC changes, and the saved Done checklist for Completed projects. | should | Partial: navigation, editable stage and PIC, project history and saved Done checklist; planning dates, all tasks and linked tickets sections still stubbed. Opens from board, Timeline and Tickets; not from the top bar. |
| F17 | Stuck flag | Age in stage on every card, from the card move log; resets when a card changes column. A ticket's age, when first read, counts from its last status change in Jira. Stuck: over the threshold (default 7 days, a team setting Daniell changes) in Working on or a Pending stage, for tasks and picked-up tickets. To do and Live are never stuck; tickets not yet picked up are never stuck (the Tickets queue shows days since their last update). Stuck marker on the card, and a Stuck section in the Standup view. | should | Partial: age and the stuck marker show on cards. No Stuck section, no setting. |
| F18 | Unplanned tag | Every ticket card and every urgent card counts as unplanned automatically. Any other card has an Unplanned tick box on its back. The retro report shows each dev's unplanned share of finished cards for the last 2 weeks. Counts cards, not hours. | should | Partial: the tick box is on the back of the card. No report. |
| F19 | Written note | An optional written note per dev on days with no standup, shown in the Standup view, with no daily prompt. | later | Not mocked |
| F20 | Reports | Since the last retro by default. Cycle time per card, with the median per dev and for the team, tasks and tickets shown separately; a ticket first read after reaching Working on starts at its first move to Work in progress in Jira; cards that skipped Working on are counted but left out. Throughput per week, tasks and tickets separately. Unplanned share per dev, tasks and tickets together. Stuck cards, projects completed with unticked checklist items, and every card flagged urgent since the last retro with who flagged it and how long it stayed (D44). | should | Not built |
| F21 | Jira comments | The back of a ticket card shows its latest Jira comments with author and time, updated on each sync. The owner sees a "new comment" badge until they open the card. Comments with attachments link to Jira. Tech-PM never posts comments to Jira. | should | Not built: the back of a ticket card can show comments, but the sample data has none, and there's no "new comment" badge. |

## Team

The users, as of Dec 2026 (F08):

- **Lead:** Daniell. He also develops, so he owns cards, has a By person row and has the same soft limit (D43).
- **Devs:** Adam, Adam F, Albert, Chew, Faith (also Admin, D28), Hamidi, Mei Shuen and Wei Jian. Adam and Adam F are two people. Chew is the name the team uses for Jing Ye, who appears under that name in the vault's interview notes.

Names in `data.js` follow the sheet: a project's PIC is its Lead Developer in the Planning tab (F06).

## Mockup-only behaviour

Things the mockup does that no feature or decision asks for. Don't treat them as spec.

- In the By person view, dragging a card out of the Urgent row is refused with "Switch to By project". The spec only says where a card dropped out of Urgent goes (D32, D36, D38).
- "Viewing as" switches the person the mockup acts as, which sets who the card log names for each move or flag. On the board every dev, Daniell included, can do the same things (D44 to D47). The real app uses the signed-in user (F08).

## Open until the 17 Dec retro

The mockup shows each with its default, marked "to confirm".

- Live cards drop off the board after 7 days (F01)
- Stuck threshold of 7 days (F17)
- Whether helpers on a shared card count toward their own limit, or only the owner (F03)
- Whether Working on cards in the Maintenance area count toward the limit (F03)
- "Owner accepted" as the UAT item for projects with no UAT (F07)
- The urgent policy: what counts as urgent, and how many cards can sit in the Urgent row at once (F01, D44). Until it's written, any dev can flag urgent, to confirm with Daniell.
- "The PIC moves the project" as the team's norm, stated in the stage info icon, now that any dev can (F02, D46)

The soft limit of 3 itself is decided (D04).

## Decisions

All decisions in the vault's Decision Log, one line each. "Replaced" means a later decision changed it; the later one is what holds.

| ID | Decision | Status |
|---|---|---|
| D01 | Scope is the dev team only. BPO, Infra and management planning are out of scope. | |
| D02 | Kanban for day-to-day dev work, inside the project phases management already plans with. | |
| D03 | Standups Mon 2:30pm and Thu 10am, about 15 minutes. Retro every other Thursday after standup. | |
| D04 | Soft limit of 3 tasks per dev in Working on. Urgent doesn't count. Going over is fine, but gets mentioned at standup. | Clarified by D31, D34 |
| D05 | Phase 1 runs as a 2-week trial on the Technical Update sheet from Thu 3 Dec, reviewed at the retro on Thu 17 Dec. | |
| D06 | Tech-PM is built in-house on FrameIO. Asana and ClickUp are UI references only. | |
| D07 | Jira stays for tickets, Zoho out of scope. | Replaced by D19 |
| D08 | Automate wherever possible: anything that can fill in, carry over or remind by itself should. Separate from Wei Jian's reminder bot. | |
| D09 | The in-house build still holds after the tool comparison. Jira, Zoho Projects, Asana and ClickUp are UI and behaviour references. | |
| D10 | Tech-PM reads projects, PICs and dates from the Planning tab and never writes back. Progress lives only in Tech-PM. | |
| D11 | Two-way status with Jira. | Replaced by D20 |
| D12 | First release: F01 to F10 (must), plus the Standup view and reminder, Timeline, My work, Project page, Reports, stuck flag, unplanned tag and Jira comments. | |
| D13 | GitHub auto-moves (F13) are not in the first release. | |
| D14 | Access is the dev team and Daniell only: no access for the CTO, management or BPO. | |
| D15 | The Done checklist warns but allows: the PIC can complete with items unticked, and the checklist is saved with the project. | Adjusted by D46 |
| D16 | Card fields: title, owner, optional date with a type, and "waiting on" in Pending stages. Age in stage, Jira key and badge fill in automatically. No priority field. | |
| D17 | The stuck flag, unplanned tag and Jira comments join the first release. The optional written note (F19) waits. | |
| D18 | The docs are split into Requirements, the tools cross analysis, Decision Log, Open Questions and one note per feature. | |
| D19 | Jira stays the way tickets reach devs for now, and Tech-PM reads from it. Moving intake into Tech-PM comes later, agreed with BPO. | Replaces D07 |
| D20 | Jira status write-back is built but off until BPO provides a Jira account that can move SLN tickets. | Replaces D11 |
| D21 | The board has a Build area and a Maintenance area (live systems that still get regular updates). The PIC decides when a project moves to Maintenance. Tickets don't get a row: they stay in the Tickets queue, and a picked-up ticket counts toward its owner's limit and shows in My work. | Partly replaced by D22; Adjusted by D46 |
| D22 | Build and Maintenance rows use the same six task-stage columns. Maintenance stays a separate group of rows. | Replaces part of D21 |
| D23 | A card has no row field: it has a project and an urgent flag only Daniell can tick or untick. Flagged cards show in the Urgent row, others in their project's row and area. A project's PIC is set by Daniell or the Planning sync; devs can't change who the PIC is. | Partly replaced by D44, D45 |
| D24 | The Tickets queue has four sections: New, Waiting, Picked up (grouped by owner, with each ticket's stage) and Recently closed (last 14 days). | Partly replaced by D30 |
| D25 | Moving a picked-up ticket to Live always asks "User confirmed?". Yes moves it to Live in Tech-PM and records the answer; with write-back off the card shows "Open in Jira to close". No keeps it in Pending Testing, waiting on Users. | |
| D26 | A new card's owner defaults to its creator if they're a PIC of the project, otherwise the project's first PIC. When Daniell creates an urgent card there's no default: he picks the owner, and the project is optional. Unticking the flag on a card with no project asks for a project first. | Adjusted by D44 |
| D27 | In the Standup view, picked-up tickets follow the task rules (Waiting on, Stuck, their owner's section), with the Ticket badge. Tickets not picked up don't show. | |
| D28 | A third role, Admin, sits on top of Faith's Dev role. Settings has two tabs: Team settings and Connections. | |
| D29 | Only Daniell sees "New project", for projects not in the Planning tab, and the form requires a PIC. | Replaced by D45 |
| D30 | A ticket is picked up from the first time it reaches Working on or a later stage, whether through Pick up, a move on the card, or a status change read from Jira. It stays picked up until it's closed or goes back to Backlog or KIV. Backlog straight to Requirement Clarification stays in Waiting. | Replaces part of D24 |
| D31 | A picked-up ticket counts toward the limit only while it's in Working on, the same as a task. | Clarifies D04, D21 |
| D32 | Dragging only moves a card between columns in its own row. Daniell can also drag it into or out of the Urgent row, which ticks or unticks the flag. A card's project changes on the back of the card, and that's logged. | Partly replaced by D38, D44, D47 |
| D33 | At most one badge per card: Urgent, then Ticket, then Maintenance. The project's area shows on the back of the card. | |
| D34 | Daniell can mark an SLN ticket urgent. It then shows in the Urgent row (the only time a ticket is on the board), stays in its Tickets queue section, keeps syncing with Jira, and doesn't count toward the limit. Unticking only takes it off the board. | Clarifies D04, D21, D31; Adjusted by D44 |
| D35 | Reports include tickets that reached Live, shown separately from tasks for cycle time and throughput; the unplanned share counts both. | |
| D36 | Dropping an urgent card with no project on a project's row opens the project picker with that row's project chosen; the flag is unticked once Daniell confirms, and Cancel leaves it in Urgent. A card that has a project can only be dropped back on its own row. | Partly replaced by D38, D44 |
| D37 | The Planning sync downloads the workbook and reads the file, rather than calling the workbook API. | |
| D38 | Dragging out of the Urgent row and the project picker apply to tasks only. An urgent ticket is unticked on the card, which sends it back to the Tickets queue. The Standup view's Urgent section lists every card in the Urgent row. | Adjusted by D44 |
| D39 | An urgent ticket with no Jira assignee shows as Unassigned until the BA assigns it in Jira. Daniell picks the owner only for cards he creates. | Adjusted by D44 |
| D40 | The Urgent row shows an urgent ticket only while it's open in Jira. Dropped or KIV, it leaves the row but keeps its flag, and shows again if it's opened again. | Adjusted by D44 |
| D41 | Daniell holds the Lead role only, never Dev as well. Lead can do everything Dev can, plus tick urgent, set a project's PIC and create projects outside the Planning tab. | Replaced by D48 |
| D42 | The mockup is a clickable page in plain HTML, CSS and JavaScript, with the data in `data.js` and no build step, in its own folder under git. Claude makes the changes after each review, and Faith fine-tunes. | |
| D43 | Daniell develops too: he owns cards, has a By person row, his own My work list and a Standup view section, and the soft limit applies to him. His role stays Lead only. | Clarifies D41; Adjusted by D48 |
| D44 | Any dev can tick or untick the urgent flag, on a task or a ticket, and drag a task into or out of the Urgent row, logged. A written urgent policy, agreed at the 17 Dec retro, says what counts; the retro reviews every urgent card. To confirm with Daniell. | Replaces the urgent part of D23 |
| D45 | Any dev can change a project's PIC and create projects outside the Planning tab, with themselves as the default PIC. The sync sets a Planning project's PIC on import and when the Lead Developer cell changes. | Replaces D29 |
| D46 | Any dev can change a project's stage, complete it, or move it to or from Maintenance, logged. The PIC doing it is the team's habit, not a lock. | Adjusts D15, D21 |
| D47 | Any dev can change any card's project (on the back of the card) and edit the systems list, logged. Dragging still stays in a card's own row. | |
| D48 | Daniell can hold Lead and Dev together. Lead is Dev plus team settings. | Replaces D41 |
| D49 | Security rules, guardrails and team settings (Daniell) stay. The Admin removes leavers from the user list on the day they leave, and refused API calls are logged. | |
