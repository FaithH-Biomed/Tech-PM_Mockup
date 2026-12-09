/* Sample data for testing the page. Replaced by data from Technical Update.xlsx. */
window.MOCK = {
  meta: {
    today: "2026-12-10",
    note: "Mockup for the Thu 10 Dec standup. Sample data. Nothing is saved.",
    planningRead: "sample",
    defaultViewer: "daniell"
  },
  settings: { wipLimit: 3, stuckDays: 7, liveDropDays: 7 },
  users: [
    { id: "daniell", name: "Daniell", initials: "DL", role: "lead" },
    { id: "adam", name: "Adam", initials: "AD", role: "dev" },
    { id: "weijian", name: "Wei Jian", initials: "WJ", role: "dev" },
    { id: "meishuen", name: "Mei Shuen", initials: "MS", role: "dev" },
    { id: "adamf", name: "Adam F", initials: "AF", role: "dev" },
    { id: "albert", name: "Albert", initials: "AL", role: "dev" },
    { id: "chew", name: "Chew", initials: "CH", role: "dev" },
    { id: "hamidi", name: "Hamidi", initials: "HA", role: "dev" },
    { id: "faith", name: "Faith", initials: "FA", role: "dev" }
  ],
  systems: [{ id: "sys-ffh", name: "Field Force Hub" }, { id: "sys-medidrop", name: "MediDrop" }],
  projects: [
    { id: "form-engine", name: "Form Engine", area: "build", stage: "UAT", pics: ["daniell", "weijian"],
      planning: { start: { raw: "1 Aug 2026", date: "2026-08-01" }, handshake: { raw: "15 Aug 2026", date: "2026-08-15" }, uat: { raw: "mid Oct", date: "2026-10-15", approx: true }, goLive: { raw: "11 Jan 2027", date: "2027-01-11" }, pilot: "no", quarter: "Q4 2026" } },
    { id: "admin-portal", name: "Admin Portal", area: "build", stage: "Development", pics: ["adam"],
      planning: { start: { raw: "1 Oct 2026", date: "2026-10-01" }, handshake: { raw: "6 Oct 2026", date: "2026-10-06" }, uat: { raw: "end Jan-27", date: "2027-01-31", approx: true }, goLive: { raw: "mid Feb", date: "2027-02-15", approx: true }, pilot: "yes", quarter: "Q1 2027" } },
    { id: "ffh", name: "Field Force Hub", area: "build", stage: "Live", pics: ["chew", "hamidi"],
      planning: { start: { raw: "1 Jul 2026", date: "2026-07-01" }, handshake: { raw: "1 Aug 2026", date: "2026-08-01" }, uat: { raw: "1 Nov 2026", date: "2026-11-01" }, goLive: { raw: "2 Dec 2026", date: "2026-12-02" }, pilot: "yes", quarter: "Q4 2026" } },
    { id: "risin", name: "Risin V2", area: "build", stage: "Development", pics: ["hamidi"], notInPlanning: true },
    { id: "medidrop", name: "MediDrop", area: "maintenance", stage: "Live", pics: ["meishuen"],
      planning: { start: { raw: "1 Mar 2026", date: "2026-03-01" }, goLive: { raw: "1 Jun 2026", date: "2026-06-01" }, handshake: { raw: "15 Mar 2026", date: "2026-03-15" }, pilot: "unknown", quarter: "Q2 2026" } },
    { id: "conneq", name: "Conneq", area: null, stage: "Pending Handshake", pics: ["weijian"],
      planning: { start: { raw: "15 Dec 2026", date: "2026-12-15" }, handshake: { raw: "end Dec", date: "2026-12-31", approx: true }, goLive: { raw: "4 Feb 2026", date: "2026-02-04" }, pilot: "no", quarter: "Q1 2027" } },
    { id: "fsn", name: "FSN", area: null, stage: "Pending Handshake", pics: ["adam"],
      planning: { start: { raw: "13 Mar 2027", date: "2027-03-13" }, goLive: { raw: "end Fed", date: null }, pilot: "unknown", quarter: "Q2 2027" } }
  ],
  cards: [
    { id: "c1", kind: "task", title: "Survey form", projectId: "form-engine", urgent: false, stage: "Pending Testing", owner: "weijian", helpers: [],
      date: { type: "Go-live", value: "2026-12-04" }, waitingOn: { cat: "QA", name: "" }, enteredStage: "2026-12-01", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c2", kind: "task", title: "CAPA form", projectId: "form-engine", urgent: false, stage: "Working on", owner: "weijian", helpers: [],
      date: { type: "Go-live", value: "2026-12-21" }, waitingOn: null, enteredStage: "2026-12-07", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c10", kind: "task", title: "NCR form", projectId: "form-engine", urgent: false, stage: "Working on", owner: "daniell", helpers: [],
      date: { type: "Go-live", value: "2027-01-11" }, waitingOn: null, enteredStage: "2026-12-07", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c3", kind: "task", title: "Role screens", projectId: "admin-portal", urgent: false, stage: "Working on", owner: "adam", helpers: [],
      date: null, waitingOn: null, enteredStage: "2026-12-03", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c4", kind: "task", title: "Audit log", projectId: "admin-portal", urgent: false, stage: "Working on", owner: "adam", helpers: [],
      date: null, waitingOn: null, enteredStage: "2026-12-08", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c5", kind: "task", title: "Export to Excel", projectId: "admin-portal", urgent: false, stage: "Working on", owner: "adam", helpers: [],
      date: null, waitingOn: null, enteredStage: "2026-12-09", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c6", kind: "task", title: "Sandbox sign-off", projectId: "admin-portal", urgent: false, stage: "To do", owner: "adam", helpers: [],
      date: { type: "Target", value: "2026-12-14" }, waitingOn: null, enteredStage: "2026-12-01", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c7", kind: "task", title: "Mobile app mockup", projectId: "medidrop", urgent: false, stage: "Pending Review", owner: "meishuen", helpers: [],
      date: null, waitingOn: { cat: "Owner or stakeholder", name: "" }, enteredStage: "2026-11-23", unplanned: false, notes: "", links: [], activity: [] },
    { id: "c8", kind: "task", title: "Sales Report access rights", projectId: "ffh", urgent: false, stage: "Live", owner: "chew", helpers: [],
      date: null, waitingOn: null, enteredStage: "2026-12-04", unplanned: true, notes: "", links: [], activity: [] },
    { id: "c9", kind: "task", title: "Management dashboard numbers", projectId: null, urgent: true, stage: "Working on", owner: "faith", helpers: [],
      date: { type: "Due", value: "2026-12-11" }, waitingOn: null, enteredStage: "2026-12-09", unplanned: true, notes: "", links: [], activity: [] },
    { id: "t1", kind: "ticket", title: "Login fails on handheld", systemId: "sys-ffh", jiraKey: "SLN-1801", jiraStatus: "Backlog", urgent: true, pickedUp: false,
      stage: "To do", owner: null, helpers: [], date: null, waitingOn: null, enteredStage: "2026-12-09", unplanned: true, notes: "", links: [], activity: [] },
    { id: "t2", kind: "ticket", title: "Top20 survey feedback", systemId: "sys-ffh", jiraKey: "SLN-1768", jiraStatus: "In Review", urgent: false, pickedUp: true,
      stage: "Pending Testing", owner: "chew", helpers: [], date: null, waitingOn: { cat: "Users", name: "" }, enteredStage: "2026-12-08", unplanned: true, notes: "", links: [], activity: [] }
  ]
};
