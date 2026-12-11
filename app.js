/* Tech-PM mockup: Team board (F01), My work (F15), Standup view (F11), Timeline (F14), Tickets queue (F05),
   Project page (F16) and project controls (F02, F07; D45, D46).
   Plain JavaScript, no build step (D42). All data comes from data.js.
   Nothing is saved: "Reset the mockup" goes back to data.js. */

(function () {
  "use strict";

  // ---------- Constants from the feature notes ----------

  var STAGES = ["To do", "Working on", "Pending Review", "Pending Testing", "Pending Deploy", "Live"];
  var PENDING = ["Pending Review", "Pending Testing", "Pending Deploy"];
  var COUNTED_FOR_STUCK = ["Working on", "Pending Review", "Pending Testing", "Pending Deploy"];
  var BUILD_STAGES = ["Development", "Pilot", "UAT", "Live"];
  var TOP_NAV_SCREENS = ["board", "timeline", "my-work", "standup", "tickets", "reports"];
  var PROJECT_STAGES = ["Pending Handshake", "Development", "Pilot", "UAT", "Live", "Completed"];
  var PROJECT_STAGE_NORM = "The PIC usually moves their own project (to confirm at the 17 Dec retro).";
  var PROJECT_STAGE_INFO = {
    "Pending Handshake": "Waiting to start. Projects from the Planning tab land here first.",
    "Development": "Active build work on the board.",
    "Pilot": "Limited rollout before full UAT. Only offered when Planning says Pilot is Yes, or Yes is unknown.",
    "UAT": "User acceptance testing.",
    "Live": "Released. Live projects in the Build area can move to Maintenance when they need ongoing updates.",
    "Completed": "Done. Opens the Done checklist (F07). Leaves the board and appears as a system in the Tickets queue."
  };
  var DATE_TYPES = ["Due", "Go-live", "Target"];
  var WAIT_CATS = ["Owner or stakeholder", "QA", "Users", "Client", "Management"];
  var RECENTLY_CLOSED_DAYS = 14; // Tickets queue Recently closed (F05)

  // Stage meanings, from Requirements > Task stages
  var STAGE_INFO = {
    "To do": "Each dev's own list of tasks, in the order they choose. Each dev orders only their own cards. Assigned Jira tickets wait in the Tickets queue instead.",
    "Working on": "Soft limit of 3 tasks per dev. Going over is fine, but mention it at standup.",
    "Pending Review": "Waiting for owner or stakeholder feedback, e.g. on a mockup or a demo.",
    "Pending Testing": "Waiting for testing, including UAT by users or QA. Finished but not live yet.",
    "Pending Deploy": "Approved and waiting to be deployed.",
    "Live": "Went live. Shown for 7 days, then dropped from the board (7 days: to confirm at the 17 Dec retro)."
  };

  // Jira status → board stage on sync (F04). KIV and Dropped are queue-only, not mapped here.
  var JIRA_STATUS_STAGE = {
    "Backlog": "To do",
    "In Review": "Pending Testing",
    "In Progress": "Working on",
    "Work in progress": "Working on"
  };

  // ---------- State ----------

  var ORIGINAL = JSON.parse(JSON.stringify(window.MOCK));
  var S; // working copy
  var ui = {
    screen: "board",
    byPerson: false,
    devFilter: "",
    viewer: "",
    tlGroupBy: "quarter",
    tlPic: "",
    collapsedTlGroups: {},
    dragId: null,
    projectId: "",
    projectReturn: "board",
    jiraSyncStep: 0,
    drawerCardId: "",
    myWorkDev: "",
    standupDevFilter: "",
    standupSinceOverride: "",
    reportsSinceOverride: "",
    standupPresent: false,
    themeMode: "system",
    buildRowSort: "default",
    attentionExpanded: false,
    attentionCollapsed: false,
    comingUpExpanded: false,
    comingUpCollapsed: false,
    collapsedRows: {},
    ticketFilter: "all",
    ticketSystemFilter: "",
    ticketOwnerFilter: "",
    drawerSystemId: "",
    jiraLastSyncedAt: "",
    jiraSyncMockMinutes: 0
  };

  var tlWire = { onScroll: null, onResize: null, raf: 0, rangeStart: 0 };

  function reset() {
    S = JSON.parse(JSON.stringify(ORIGINAL));
    if (!ui.viewer) ui.viewer = S.meta.defaultViewer || leadId();
    ui.jiraSyncStep = 0;
    ui.jiraLastSyncedAt = "";
    ui.jiraSyncMockMinutes = 0;
  }

  function resetBoardViewState() {
    ui.buildRowSort = "default";
    ui.attentionExpanded = false;
    ui.attentionCollapsed = false;
    ui.comingUpExpanded = false;
    ui.comingUpCollapsed = false;
    ui.collapsedRows = {};
  }

  // ---------- Helpers ----------

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // ---------- Kulify shell helpers (D56, D57) ----------

  var WORK_SCREENS = ["board", "my-work", "tickets", "timeline", "standup", "reports"];
  var WORK_TAB_DESC = {
    board: "Team Kanban and project rows (F01)",
    "my-work": "Your cards across stages (F15)",
    tickets: "Sample Jira queue and systems (F05)",
    timeline: "Planning dates from the Technical Update sheet (F14)",
    standup: "Snapshot since the last standup (F11)",
    reports: "Retro metrics since the last retro (F20)"
  };
  var pendingDeleteUndo = null;

  var ICONS = {
    "arrow-left": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>',
    "chevron-right": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    "chevron-down": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    x: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    info: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
    trash: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
    undo: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    alert: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    clock: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    plus: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    "layout-dashboard": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>',
    briefcase: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>',
    folder: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
    "app-window": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/></svg>',
    rocket: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>',
    map: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/></svg>',
    users: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    terminal: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19h8"/><path d="m6 17 4-4-4-4"/><rect width="20" height="16" x="2" y="4" rx="2"/></svg>',
    settings: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
    shield: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>',
    "message-circle": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>'
  };

  function icon(name) { return ICONS[name] || ""; }

  function setHeader(title, description, actionsHtml) {
    $("#header-title").textContent = title;
    var descEl = $("#header-desc");
    if (description) {
      descEl.textContent = description;
      descEl.hidden = false;
    } else {
      descEl.textContent = "";
      descEl.hidden = true;
    }
    $("#header-actions").innerHTML = actionsHtml || "";
  }

  function avatarHtml(userId, sizeClass) {
    var u = user(userId);
    var ini = u ? u.initials : "?";
    return '<span class="avatar ' + esc(sizeClass || "avatar-20") + '">' + esc(ini) + "</span>";
  }

  function parseHashQuery(raw) {
    var present = false;
    var q = raw.indexOf("?");
    if (q !== -1) {
      raw.slice(q + 1).split("&").forEach(function (pair) {
        var kv = pair.split("=");
        if (decodeURIComponent(kv[0] || "") === "present" && kv[1] === "1") present = true;
      });
      raw = raw.slice(0, q);
    }
    return { path: raw, present: present };
  }

  function parseHash() {
    var raw = (location.hash || "").replace(/^#\/?/, "");
    if (!raw) raw = "work/board";
    var pq = parseHashQuery(raw);
    raw = pq.path;
    var parts = raw.split("/").filter(Boolean);
    if (parts[0] === "overview") return { rail: "overview", tab: "", projectId: "", present: false };
    if (parts[0] === "work") {
      if (parts[1] === "project" && parts[2]) return { rail: "work", tab: "", projectId: parts[2], present: false };
      var tab = parts[1] || "board";
      if (WORK_SCREENS.indexOf(tab) === -1) tab = "board";
      return {
        rail: "work",
        tab: tab,
        projectId: "",
        present: pq.present && tab === "standup"
      };
    }
    return { rail: "work", tab: "board", projectId: "", present: false };
  }

  function hashForScreen(screen, projectId, opts) {
    opts = opts || {};
    var hash;
    if (screen === "overview") hash = "#/overview";
    else if (screen === "project" && projectId) hash = "#/work/project/" + projectId;
    else if (WORK_SCREENS.indexOf(screen) !== -1) hash = "#/work/" + screen;
    else hash = "#/work/board";
    if (opts.present && screen === "standup") hash += "?present=1";
    return hash;
  }

  // Kulify rail: 16px icon in the button, label in data-tip (D56).
  function wireRailIcons() {
    $all(".rail-item[data-icon]").forEach(function (b) {
      if (b.dataset.railIconWired) return;
      b.dataset.railIconWired = "1";
      var label = (b.textContent || "").trim();
      if (label && !b.getAttribute("aria-label")) b.setAttribute("aria-label", label);
      var tip = b.getAttribute("data-tip");
      if (!tip && label) b.setAttribute("data-tip", label);
      var name = b.getAttribute("data-icon");
      b.innerHTML = icon(name);
    });
  }

  function syncShellChrome(route) {
    var shell = $(".app-shell");
    if (shell) shell.classList.toggle("standup-present", !!ui.standupPresent);
    var rail = $(".app-rail");
    var header = $(".app-header");
    var tabs = $("#work-tabs");
    if (ui.standupPresent) {
      if (rail) rail.hidden = true;
      if (header) header.hidden = true;
      if (tabs) tabs.hidden = true;
    } else {
      if (rail) rail.hidden = false;
      if (header) header.hidden = false;
      if (tabs) tabs.hidden = route.rail !== "work";
    }
    $all(".rail-item[data-rail]").forEach(function (b) {
      b.classList.toggle("rail-active", b.getAttribute("data-rail") === route.rail);
    });
    $all(".work-tab[data-tab]").forEach(function (a) {
      var active = route.rail === "work" && !route.projectId && route.tab === a.getAttribute("data-tab");
      a.classList.toggle("work-tab-active", active);
    });
    var badge = $("#tab-badge-tickets");
    if (badge && S) {
      var n = S.cards.filter(function (c) {
        return c.kind === "ticket" && c.jiraStatus === "Backlog" && !c.pickedUp;
      }).length;
      if (n > 0) { badge.hidden = false; badge.textContent = String(n); }
      else badge.hidden = true;
    }
    var vu = user(ui.viewer);
    var ab = $("#account-btn");
    if (ab && vu) ab.textContent = vu.initials;
  }

  function applyRoute(route) {
    closePopover();
    if (route.projectId) {
      if (!project(route.projectId)) {
        toast("That project isn’t in the mockup data.");
        navigate(hashForScreen(ui.projectReturn || "board"));
        return;
      }
      ui.projectId = route.projectId;
      ui.screen = "project";
    } else if (route.rail === "overview") {
      ui.screen = "overview";
      ui.projectId = "";
    } else {
      ui.screen = route.tab;
      ui.projectId = "";
    }
    ui.standupPresent = !!route.present;
    syncShellChrome(route);
    render();
  }

  function navigate(hash) {
    if (!hash) hash = "#/work/board";
    if (hash.charAt(0) !== "#") hash = "#" + hash;
    if (location.hash !== hash) location.hash = hash;
    else applyRoute(parseHash());
  }

  function readThemePref() {
    return ui.themeMode || "system";
  }

  function writeThemePref(mode) {
    ui.themeMode = mode;
  }

  function applyThemeMode(mode) {
    var root = document.documentElement;
    if (mode === "light" || mode === "dark") root.dataset.theme = mode;
    else delete root.dataset.theme;
    writeThemePref(mode);
    $all(".theme-seg button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-theme-mode") === mode);
    });
  }

  function isIsoDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }

  function dateControlHtml(opts) {
    opts = opts || {};
    var id = opts.id || "date-val";
    var val = opts.value || "";
    return '<div class="date-control" data-date-control>' +
      (opts.label ? '<span class="text-12">' + esc(opts.label) + "</span>" : "") +
      '<div class="date-control-row">' +
      '<input type="text" id="' + esc(id) + '" name="' + esc(opts.name || "dateValue") + '" value="' + esc(val) + '" placeholder="YYYY-MM-DD" pattern="\\d{4}-\\d{2}-\\d{2}" inputmode="numeric" autocomplete="off">' +
      "</div></div>";
  }

  function wireDateControl(root, onChange) {
    if (!root) return;
    $all("[data-date-control] input[type=\"text\"]", root).forEach(function (inp) {
      inp.addEventListener("change", function () {
        var v = inp.value.trim();
        if (v && !isIsoDate(v)) {
          toast("Use YYYY-MM-DD.", "warn");
          inp.value = "";
          return;
        }
        if (onChange) onChange(v, inp);
      });
    });
  }

  function closePanel() {
    var root = $("#panel-root");
    if (root) root.innerHTML = "";
    ui.drawerCardId = "";
    ui.drawerSystemId = "";
  }

  function openPanel(spec) {
    closePanel();
    var sub = spec.subtitle ? '<p class="hint">' + spec.subtitle + "</p>" : "";
    $("#panel-root").innerHTML =
      '<aside class="side-panel" role="dialog" aria-labelledby="panel-title">' +
      '<header class="side-panel-header"><button type="button" class="btn btn-ghost btn-icon" id="panel-close" aria-label="Close">' + icon("x") + "</button>" +
      "<div><h2 id=\"panel-title\">" + esc(spec.title) + "</h2>" + sub + "</div></header>" +
      '<div class="side-panel-body" id="panel-body">' + (spec.body || "") + "</div>" +
      (spec.footer ? '<footer class="side-panel-footer" id="panel-footer">' + spec.footer + "</footer>" : "") +
      "</aside>";
    $("#panel-close").addEventListener("click", closePanel);
    if (spec.wire) spec.wire($("#panel-root"));
    var focusEl = $("#panel-body input, #panel-body select, #panel-body textarea", $("#panel-root"));
    if (focusEl) focusEl.focus();
  }

  function openPopoverAt(anchor, html, className) {
    closePopover();
    var pop = document.createElement("div");
    pop.className = "popover" + (className ? " " + className : "");
    pop.id = "popover";
    pop.innerHTML = html;
    document.body.appendChild(pop);
    var r = anchor.getBoundingClientRect();
    var top = window.scrollY + r.bottom + 6;
    var left = window.scrollX + r.left;
    var maxLeft = window.innerWidth - pop.offsetWidth - 8;
    pop.style.top = top + "px";
    pop.style.left = Math.max(8, Math.min(maxLeft, left)) + "px";
    return pop;
  }

  function anchorForCard(c, hint) {
    if (hint && hint.getBoundingClientRect) return hint;
    var cardEl = document.querySelector('[data-card="' + c.id + '"]');
    if (cardEl) return cardEl;
    if (ui.drawerCardId === c.id) {
      var st = $("#f-stage");
      if (st) return st;
      var panel = $("#panel-body");
      if (panel) return panel;
    }
    var screen = $("#screen");
    return screen || document.body;
  }

  // D59: pickers and waiting-on use popovers, not the confirm modal.
  function openFormPopover(anchor, spec) {
    var html = '<form class="popover-form">' +
      "<strong>" + esc(spec.title) + "</strong>" +
      (spec.body || "") +
      '<div class="popover-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm popover-cancel">' + esc(spec.cancel || "Cancel") + "</button>" +
      '<button type="submit" class="btn btn-primary btn-sm popover-ok">' + esc(spec.ok || "OK") + "</button>" +
      "</div></form>";
    openPopoverAt(anchor, html, spec.className);
    var pop = $("#popover");
    var form = $("form", pop);
    var okBtn = $(".popover-ok", pop);
    function check() { if (spec.validate) okBtn.disabled = !spec.validate(form); }
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    check();
    $(".popover-cancel", pop).addEventListener("click", function () {
      closePopover();
      if (spec.onCancel) spec.onCancel();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (spec.validate && !spec.validate(form)) return;
      closePopover();
      if (spec.onOk) spec.onOk(form);
    });
    return pop;
  }

  function wireTooltips() {
    var tip = $("#tooltip");
    if (!tip) return;
    function show(el) {
      var text = el.getAttribute("data-tip");
      if (!text) return;
      tip.textContent = text;
      tip.hidden = false;
      var r = el.getBoundingClientRect();
      tip.style.top = (window.scrollY + r.bottom + 6) + "px";
      tip.style.left = Math.max(8, Math.min(window.innerWidth - 200, window.scrollX + r.left)) + "px";
    }
    function hide() { tip.hidden = true; }
    document.addEventListener("mouseover", function (e) {
      var el = e.target.closest("[data-tip]");
      if (el) show(el);
      else hide();
    });
    document.addEventListener("focusin", function (e) {
      var el = e.target.closest("[data-tip]");
      if (el) show(el);
    });
    document.addEventListener("focusout", hide);
  }

  function deleteCardConfirmed(c) {
    if (!c || c.kind !== "task") return;
    var idx = S.cards.indexOf(c);
    if (idx === -1) return;
    var snap = JSON.parse(JSON.stringify(c));
    var snapIdx = idx;
    S.cards.splice(idx, 1);
    var p = c.projectId && project(c.projectId);
    if (p) {
      p.changeLog = p.changeLog || [];
      p.changeLog.unshift({
        when: S.meta.today,
        who: ui.viewer,
        kind: "card-deleted",
        text: userName(ui.viewer) + " deleted card " + c.title
      });
    }
    closePanel();
    render();
    if (pendingDeleteUndo && pendingDeleteUndo.timer) clearTimeout(pendingDeleteUndo.timer);
    pendingDeleteUndo = {
      card: snap,
      index: snapIdx,
      timer: setTimeout(function () { pendingDeleteUndo = null; }, 5000)
    };
    toast("Card deleted.", "danger", {
      label: "Undo",
      onClick: function () {
        if (!pendingDeleteUndo) return;
        clearTimeout(pendingDeleteUndo.timer);
        var u = pendingDeleteUndo;
        pendingDeleteUndo = null;
        S.cards.splice(Math.min(u.index, S.cards.length), 0, u.card);
        render();
        toast("Card restored.");
      }
    });
  }

  function confirmDeleteCard(c) {
    openDialog({
      title: "Delete this card?",
      body: "<p>Remove <strong>" + esc(c.title) + "</strong> from the mockup? This is logged on the project.</p>",
      ok: "Delete card",
      cancel: "Cancel",
      onOk: function () { deleteCardConfirmed(c); }
    });
  }

  function deleteProjectConfirmed(p) {
    if (!p || !p.notInPlanning) return;
    var name = p.name;
    var delEntry = { when: S.meta.today, who: ui.viewer, text: userName(ui.viewer) + " deleted project " + name };
    S.meta.deletedProjectChanges = S.meta.deletedProjectChanges || [];
    S.meta.deletedProjectChanges.unshift({ name: name, entry: delEntry });
    logProject(p, { kind: "deleted", text: delEntry.text });
    S.cards = S.cards.filter(function (c) { return !(c.kind === "task" && c.projectId === p.id); });
    S.cards.forEach(function (c) {
      if (c.kind === "ticket" && c.systemId) {
        var sys = system(c.systemId);
        if (sys && sys.projectId === p.id) c.systemId = null;
      }
    });
  S.systems = (S.systems || []).filter(function (s) { return s.projectId !== p.id; });
    S.projects = S.projects.filter(function (x) { return x.id !== p.id; });
    ui.projectId = "";
    ui.screen = ui.projectReturn || "board";
    closePanel();
    navigate(hashForScreen(ui.screen));
    toast(name + " deleted.");
  }

  function confirmDeleteProject(p) {
    openDialog({
      title: "Delete project?",
      body: '<p>Type the project name <strong>' + esc(p.name) + '</strong> to confirm.</p>' +
        '<label class="field"><span>Project name</span><input type="text" name="confirmName" required></label>',
      ok: "Delete project",
      validate: function (f) { return f.confirmName.value.trim() === p.name; },
      onOk: function () { deleteProjectConfirmed(p); }
    });
  }


  function isoDateOnly(iso) {
    var s = String(iso == null ? "" : iso);
    return s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s;
  }

  function toDay(iso) {
    var p = isoDateOnly(iso).split("-");
    return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
  }
  function fromDay(d) {
    var dt = new Date(d * 86400000);
    return dt.toISOString().slice(0, 10);
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmt(iso, withYear) {
    var p = isoDateOnly(iso).split("-");
    return (+p[2]) + " " + MONTHS[+p[1] - 1] + (withYear ? " " + p[0] : "");
  }
  function today() { return toDay(S.meta.today); }

  function user(id) { return S.users.find(function (u) { return u.id === id; }); }
  function userName(id) { var u = user(id); return u ? u.name : "Unassigned"; }
  function leadId() { var l = (S || ORIGINAL).users.find(function (u) { return u.role === "lead"; }); return l ? l.id : ""; }
  // Everyone who owns and works cards. Daniell is included: he develops as well as leading,
  // so he has a By person row and the same soft limit (D43). On the board every dev can do
  // the same things (D44 to D47); only team settings are his, and they aren't mocked (D49).
  // Synthetic Jira user (F04 activity) is not a dev on the board (F08).
  function people() { return S.users.filter(function (u) { return u.id !== "jira"; }); }
  function project(id) { return S.projects.find(function (p) { return p.id === id; }); }
  function system(id) { return (S.systems || []).find(function (s) { return s.id === id; }); }
  function card(id) { return S.cards.find(function (c) { return c.id === id; }); }

  // F01/F02: Completed projects leave the board; don't offer them in project pickers.
  function pickerProject(p) {
    return !!p.area && p.stage !== "Completed";
  }

  function picNames(p) {
    return (p.pics || []).map(userName).join(", ") || "No PIC";
  }

  // F16: project drill-down from the board, Timeline or Tickets queue.
  function projectOpenBtn(p) {
    return '<button type="button" class="proj-open" data-open-project="' + esc(p.id) + '">' + esc(p.name) + "</button>";
  }

  function systemProjectBtn(s) {
    if (!s.projectId || !project(s.projectId)) return "<span>" + esc(s.name) + "</span>";
    return '<button type="button" class="proj-open" data-open-project="' + esc(s.projectId) + '">' + esc(s.name) + "</button>";
  }

  function isPending(stage) { return PENDING.indexOf(stage) !== -1; }

  function ageDays(c) { return today() - toDay(c.enteredStage); }

  // F18 / F20: tickets and urgent cards count as unplanned; others use the tick box.
  function cardIsAutoUnplanned(c) {
    return c.kind === "ticket" || !!c.urgent;
  }
  function cardIsUnplanned(c) {
    return cardIsAutoUnplanned(c) || !!c.unplanned;
  }
  function isStuck(c) {
    if (COUNTED_FOR_STUCK.indexOf(c.stage) === -1) return false;
    if (c.kind === "ticket" && !c.pickedUp) return false;
    return ageDays(c) > S.settings.stuckDays;
  }

  // An urgent ticket shows in the Urgent row only while it's open in Jira (D40)
  function ticketOpen(c) { return ["KIV", "Dropped"].indexOf(c.jiraStatus) === -1; }

  function onBoard(c) {
    if (c.kind === "ticket" && !(c.urgent && ticketOpen(c))) return false; // D21, D34, D40
    if (c.stage === "Live" && today() - toDay(c.enteredStage) > S.settings.liveDropDays) return false;
    return true;
  }

  // Which row a card sits in: "urgent", "p:<project>" or, by person, "u:<owner>"
  function rowOf(c) {
    if (c.urgent) return "urgent";
    var p = project(c.projectId);
    if (ui.byPerson && p && p.area === "build") return "u:" + (c.owner || "none");
    return "p:" + c.projectId;
  }

  // Soft limit count (F03): owned cards in Working on in the Build area, not urgent,
  // plus picked-up tickets in Working on that aren't urgent (D21, D31, D34).
  function wipCount(uid) {
    return S.cards.filter(function (c) {
      if (c.owner !== uid || c.stage !== "Working on" || c.urgent) return false;
      if (c.kind === "ticket") return !!c.pickedUp;
      var p = project(c.projectId);
      return p && p.area === "build";
    }).length;
  }
  function counterClass(n) {
    var lim = S.settings.wipLimit;
    return n > lim ? "over" : n === lim ? "at" : "";
  }

  // My work lists (F15): owned cards and helper cards, not filtered by onBoard (F01).
  function myWorkSubject() {
    return ui.myWorkDev || ui.viewer;
  }

  function cardsOwnedByMyWork(uid) {
    return S.cards.filter(function (c) { return c.owner === uid; });
  }

  function cardsHelpingMyWork(uid) {
    return S.cards.filter(function (c) {
      return c.owner !== uid && (c.helpers || []).indexOf(uid) !== -1;
    });
  }

  function sortMyWorkColumn(cards, stage) {
    return cards.slice().sort(function (a, b) {
      if (stage === "To do") return (a.order || 0) - (b.order || 0);
      var d = (a.order || 0) - (b.order || 0);
      if (d !== 0) return d;
      return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
    });
  }

  // To-do order is one sequence per owner across all their To-do cards (F01, F15).
  function reorderTodo(ownerId, draggedId, beforeId) {
    if (ownerId !== ui.viewer) return false;
    var list = S.cards.filter(function (c) {
      return c.owner === ownerId && c.stage === "To do";
    });
    list.sort(function (a, b) {
      var d = (a.order || 0) - (b.order || 0);
      if (d !== 0) return d;
      return a.id < b.id ? -1 : 1;
    });
    var fromIdx = -1;
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].id === draggedId) { fromIdx = i; break; }
    }
    if (fromIdx === -1) return false;
    var moved = list.splice(fromIdx, 1)[0];
    var toIdx = beforeId
      ? list.findIndex(function (c) { return c.id === beforeId; })
      : list.length;
    if (toIdx < 0) toIdx = list.length;
    list.splice(toIdx, 0, moved);
    for (i = 0; i < list.length; i++) list[i].order = i;
    return true;
  }

  function log(c, text, opts) {
    c.activity = c.activity || [];
    var entry = { when: S.meta.today, who: ui.viewer, text: text };
    if (opts) {
      if (opts.when) entry.when = opts.when;
      if (opts.who) entry.who = opts.who;
      if (opts.from != null) entry.from = opts.from;
      if (opts.to != null) entry.to = opts.to;
    }
    c.activity.unshift(entry);
  }

  // ---------- Projects (F02, F07, D45, D46) ----------

  function pilotFlag(p) {
    var pl = p && p.planning;
    if (!pl || !pl.pilot) return "unknown";
    return pl.pilot;
  }

  // Planning Type column (F06): Int/Ext as stored; Internal/External for display.
  function projectType(p) {
    var t = p && p.planning && p.planning.type;
    if (!t) return "";
    if (t === "Int") return "Internal";
    if (t === "Ext") return "External";
    return t;
  }

  function planningCellDisplay(val) {
    if (val === undefined || val === null || val === "") return "—";
    return String(val);
  }

  function allowedProjectStages(p) {
    return PROJECT_STAGES.filter(function (st) {
      if (st !== "Pilot") return true;
      var pf = pilotFlag(p);
      return pf === "yes" || pf === "unknown";
    });
  }

  function projectStageOptionsHTML(p) {
    return allowedProjectStages(p).map(function (st) {
      return "<option" + (st === p.stage ? " selected" : "") + ">" + esc(st) + "</option>";
    }).join("");
  }

  function ensureSystemsList() {
    if (!S.systems) S.systems = [];
  }

  function ensureSystemForProject(p) {
    ensureSystemsList();
    if (S.systems.some(function (s) { return s.projectId === p.id; })) return;
    var pics = p.pics || [];
    S.systems.push({
      id: "sys-" + p.id,
      name: p.name,
      projectId: p.id,
      ownerId: pics[0] || null,
      backupOwnerId: pics[1] || null,
      changeLog: []
    });
  }

  function systemOwnerName(s) {
    return s.ownerId ? userName(s.ownerId) : "—";
  }

  function systemBackupName(s) {
    return s.backupOwnerId ? userName(s.backupOwnerId) : "—";
  }

  function systemNameKey(name) {
    return String(name || "").trim().toLowerCase();
  }

  function systemNameTaken(name, exceptId) {
    var key = systemNameKey(name);
    return (S.systems || []).some(function (s) {
      return s.id !== exceptId && systemNameKey(s.name) === key;
    });
  }

  function logSystem(s, text) {
    s.changeLog = s.changeLog || [];
    s.changeLog.unshift({ when: S.meta.today, who: ui.viewer, text: text });
  }

  function isRecentlyClosedTicket(c) {
    if (!c || !c.closedAt) return false;
    return today() - toDay(c.closedAt) <= RECENTLY_CLOSED_DAYS;
  }

  function ticketDisplayOwner(c) {
    return c.owner ? userName(c.owner) : "Unassigned";
  }

  function ticketQueueAgeLabel(c) {
    if (!c.pickedUp) {
      var base = c.jiraUpdated ? today() - toDay(c.jiraUpdated) : ageDays(c);
      return base + "d since update";
    }
    return ageDays(c) + "d in stage";
  }

  function ticketPassesToolbarFilters(c) {
    var sysF = ui.ticketSystemFilter || "";
    if (sysF) {
      if (sysF === "__unlinked__") { if (c.systemId) return false; }
      else if (c.systemId !== sysF) return false;
    }
    var ownF = ui.ticketOwnerFilter || "";
    if (ownF) {
      if (ownF === "__unassigned__") { if (c.owner) return false; }
      else if (c.owner !== ownF) return false;
    }
    return true;
  }

  function jiraSyncHeaderActions() {
    var last = ui.jiraLastSyncedAt
      ? '<span class="hint jira-last-synced">Last synced ' + esc(ui.jiraLastSyncedAt) + "</span>"
      : "";
    return '<button type="button" class="btn btn-ghost sync-now" data-tip="Mockup only: runs sample Jira status steps from data.js (F04).">Sync now</button>' +
      last + '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>';
  }

  // Last Mon or Thu before today (D03, F11 default window).
  function previousStandupDate(todayIso) {
    var d = toDay(todayIso);
    for (var i = 1; i <= 10; i++) {
      var day = fromDay(d - i);
      var dow = new Date(toDay(day) * 86400000).getUTCDay();
      if (dow === 1 || dow === 4) return day;
    }
    return fromDay(d - 7);
  }

  // Default since-day for standup deltas and project history (D03, F11).
  function standupSinceIso() {
    return previousStandupDate(S.meta.today);
  }

  function standupSinceDay() {
    return toDay(standupSinceIso());
  }

  function effectiveStandupSinceIso() {
    var o = (ui.standupSinceOverride || "").trim();
    if (o && isIsoDate(o)) return o;
    return standupSinceIso();
  }

  function effectiveStandupSinceDay() {
    return toDay(effectiveStandupSinceIso());
  }

  function openWorkForProject(projectId) {
    var tasks = S.cards.filter(function (c) {
      return c.kind === "task" && c.projectId === projectId && c.stage !== "Live";
    });
    var sysIds = (S.systems || []).filter(function (s) { return s.projectId === projectId; })
      .map(function (s) { return s.id; });
    var tickets = S.cards.filter(function (c) {
      return c.kind === "ticket" && c.systemId && sysIds.indexOf(c.systemId) !== -1 && !c.closedAt;
    });
    return { tasks: tasks, tickets: tickets };
  }

  function uatChecklistLabel(p) {
    var uat = p.planning && p.planning.uat;
    if (!uat || uat.none || !uat.raw) {
      return 'Owner accepted <span class="tbc">to confirm</span>';
    }
    var raw = String(uat.raw).trim();
    if (raw === "-" || raw === "N/A") {
      return 'Owner accepted <span class="tbc">to confirm</span>';
    }
    return "UAT sign-off";
  }

  function DONE_CHECKLIST_TEMPLATE(p) {
    var open = openWorkForProject(p.id);
    var openLines = open.tasks.map(function (c) { return c.title; })
      .concat(open.tickets.map(function (c) { return (c.jiraKey ? c.jiraKey + ": " : "") + c.title; }));
    var openHtml = openLines.length
      ? "<ul>" + openLines.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"
      : "<p class=\"hint\">No open tasks or tickets in the mockup data.</p>";
    return [
      { id: "open", label: "Open tasks and tickets closed or handed off", detailHtml: openHtml, auto: true },
      { id: "uat", label: uatChecklistLabel(p), needsDetail: true },
      { id: "live", label: "Live", needsDetail: true },
      { id: "production", label: "Checked in production with a real user", needsDetail: true }
    ];
  }

  function formatProjectChangeText(p, entry) {
    var who = userName(entry.who || ui.viewer);
    if (entry.kind === "created") return who + " created the project";
    if (entry.kind === "stage") {
      return who + " changed stage from " + entry.from + " to " + entry.to;
    }
    if (entry.kind === "area") {
      return who + " moved " + p.name + " from " + entry.from + " to " + entry.to;
    }
    if (entry.kind === "pics") {
      return who + " changed PICs from " + entry.from + " to " + entry.to;
    }
    if (entry.kind === "deleted") return entry.text || who + " deleted the project";
    return who + " updated the project";
  }

  function logProject(p, entry) {
    p.changeLog = p.changeLog || [];
    p.changeLog.unshift({
      when: S.meta.today,
      who: ui.viewer,
      kind: entry.kind,
      from: entry.from,
      to: entry.to,
      text: entry.text || formatProjectChangeText(p, entry)
    });
  }

  function slugProjectId(name) {
    var base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
    var id = base;
    var n = 2;
    while (project(id)) { id = base + "-" + n; n += 1; }
    return id;
  }

  function applyProjectStage(p, nextStage) {
    var prev = p.stage;
    if (prev === nextStage) return;
    p.stage = nextStage;
    if (nextStage === "Completed") {
      p.area = null;
      ensureSystemForProject(p);
    } else if (nextStage === "Pending Handshake") {
      p.area = null;
    } else if (BUILD_STAGES.indexOf(nextStage) !== -1) {
      if (!p.area || p.area === null) p.area = "build";
      if (p.area === "maintenance" && nextStage !== "Live") p.area = "build";
    }
    logProject(p, { kind: "stage", from: prev, to: nextStage });
  }

  function setProjectStage(p, nextStage, opts) {
    opts = opts || {};
    if (nextStage === "Completed" && !opts.fromChecklist) {
      return { needsChecklist: true };
    }
    applyProjectStage(p, nextStage);
    return { ok: true };
  }

  function setProjectPics(p, ids) {
    var uniq = [];
    ids.forEach(function (id) { if (id && uniq.indexOf(id) === -1) uniq.push(id); });
    if (!uniq.length) return false;
    var before = picNames(p);
    p.pics = uniq;
    logProject(p, { kind: "pics", from: before, to: picNames(p) });
    return true;
  }

  function toggleProjectMaintenance(p) {
    if (p.stage !== "Live" || (p.area !== "build" && p.area !== "maintenance")) return;
    var from = p.area === "maintenance" ? "Maintenance" : "Build";
    var to = p.area === "maintenance" ? "Build" : "Maintenance";
    p.area = p.area === "maintenance" ? "build" : "maintenance";
    logProject(p, { kind: "area", from: from, to: to });
    if (p.area === "maintenance") ensureSystemForProject(p);
  }

  function createProject(name, picIds) {
    var p = {
      id: slugProjectId(name),
      name: name,
      area: "build",
      stage: "Development",
      pics: picIds && picIds.length ? picIds : [ui.viewer],
      notInPlanning: true,
      changeLog: []
    };
    S.projects.push(p);
    logProject(p, { kind: "created", text: userName(ui.viewer) + " created the project" });
    return p;
  }

  function projectChangesSinceStandup() {
    var since = effectiveStandupSinceIso();
    var sinceDay = toDay(since);
    var rows = [];
    S.projects.forEach(function (p) {
      (p.changeLog || []).forEach(function (e) {
        if (toDay(e.when) >= sinceDay) rows.push({ project: p, entry: e });
      });
    });
    (S.meta.deletedProjectChanges || []).forEach(function (d) {
      if (toDay(d.entry.when) >= sinceDay) {
        rows.push({ project: { name: d.name }, entry: d.entry });
      }
    });
    rows.sort(function (a, b) {
      if (a.entry.when !== b.entry.when) return a.entry.when < b.entry.when ? 1 : -1;
      return a.project.name.localeCompare(b.project.name);
    });
    return { since: since, rows: rows };
  }

  function projectControlsHTML(p, opts) {
    opts = opts || {};
    var ctx = opts.context || "row";
    var pilotNote = pilotFlag(p) === "unknown"
      ? ' <span class="pilot-note">Pilot offered: Planning Pilot unknown</span>' : "";
    var stageRow = '<label class="project-stage-wrap">Project stage <select class="project-stage" data-project-stage data-project-id="' +
      esc(p.id) + '">' + projectStageOptionsHTML(p) + "</select>" +
      '<button type="button" class="info" data-project-stage-info="' + esc(p.id) +
      '" aria-label="Project stage meanings">i</button>' + pilotNote + "</label>";
    var maint = "";
    if (p.stage === "Live" && (p.area === "build" || p.area === "maintenance")) {
      var label = p.area === "maintenance" ? "Move to Build" : "Move to Maintenance";
      maint = '<button type="button" class="btn btn-ghost btn-sm" data-maint-toggle="' + esc(p.id) + '">' +
        esc(label) + "</button>";
    }
    var picsBlock;
    if (ctx === "page") {
      picsBlock = '<fieldset class="field project-pics"><legend>PICs</legend>' +
        people().map(function (u) {
          var on = (p.pics || []).indexOf(u.id) !== -1;
          return '<label class="chk"><input type="checkbox" name="pic" value="' + esc(u.id) + '"' +
            (on ? " checked" : "") + "> " + esc(u.name) + "</label>";
        }).join("") + "</fieldset>";
    } else {
      picsBlock = '<button type="button" class="btn btn-ghost btn-sm" data-project-pics="' + esc(p.id) +
        '">Change PICs</button>';
    }
    return '<div class="project-controls">' + stageRow + maint + picsBlock + "</div>";
  }

  function showProjectStageInfo(btn) {
    var body = "<p>" + esc(PROJECT_STAGE_NORM) + "</p><ul>" +
      PROJECT_STAGES.map(function (st) {
        return "<li><strong>" + esc(st) + "</strong> — " + esc(PROJECT_STAGE_INFO[st]) + "</li>";
      }).join("") + "</ul>";
    openPopoverAt(btn, "<strong>Project stages (F02)</strong>" + body, "popover-wide");
  }

  function openProjectPicsDialog(p) {
    var body = '<p class="hint">At least one PIC (D45).</p><fieldset class="field">' +
      people().map(function (u) {
        var on = (p.pics || []).indexOf(u.id) !== -1;
        return '<label class="chk"><input type="checkbox" name="pic" value="' + esc(u.id) + '"' +
          (on ? " checked" : "") + "> " + esc(u.name) + "</label>";
      }).join("") + "</fieldset>";
    openPanel({
      title: "PICs for " + p.name,
      body: body,
      footer: '<button type="button" class="btn btn-ghost" id="panel-pics-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="panel-pics-save">Save</button>',
      wire: function () {
        $("#panel-pics-cancel").addEventListener("click", closePanel);
        $("#panel-pics-save").addEventListener("click", function () {
          var ids = $all('#panel-root input[name="pic"]:checked').map(function (inp) { return inp.value; });
          if (!ids.length) { toast("At least one PIC is required.", "warn"); return; }
          setProjectPics(p, ids);
          closePanel();
          render();
        });
      }
    });
  }

  function openNewProjectDialog() {
    var body = '<label class="field"><span>Project name (required)</span><input type="text" name="name" required></label>' +
      '<p class="hint">Labelled <span class="tbc" style="border-style:solid">Not in Planning</span> (F06, D45).</p>' +
      '<fieldset class="field"><legend>PICs (default you)</legend>' +
      people().map(function (u) {
        var on = u.id === ui.viewer;
        return '<label class="chk"><input type="checkbox" name="pic" value="' + esc(u.id) + '"' +
          (on ? " checked" : "") + "> " + esc(u.name) + "</label>";
      }).join("") + "</fieldset>";
    openPanel({
      title: "New project",
      body: body,
      footer: '<button type="button" class="btn btn-ghost" id="panel-proj-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="panel-proj-create">Create</button>',
      wire: function () {
        $("#panel-proj-cancel").addEventListener("click", closePanel);
        $("#panel-proj-create").addEventListener("click", function () {
          var nameInp = $("#panel-root input[name=\"name\"]");
          var name = nameInp && nameInp.value.trim();
          var pics = $all('#panel-root input[name="pic"]:checked').map(function (inp) { return inp.value; });
          if (!name || !pics.length) return;
          createProject(name, pics);
          closePanel();
          render();
        });
      }
    });
  }

  function openDoneChecklist(p) {
    var tpl = DONE_CHECKLIST_TEMPLATE(p);
    var body = tpl.map(function (item, idx) {
      if (item.auto) {
        return '<div class="checklist-item">' +
          '<label class="chk"><input type="checkbox" name="chk-' + esc(item.id) + '" checked disabled> ' +
          item.label + "</label>" + item.detailHtml + "</div>";
      }
      return '<div class="checklist-item"><label class="chk"><input type="checkbox" name="chk-' +
        esc(item.id) + '"> <span>' + item.label + '</span></label>' +
        '<label class="field"><span>Detail</span><input type="text" name="detail-' + esc(item.id) +
        '" placeholder="Optional"></label></div>';
    }).join("");
    body = '<p class="hint">You can complete with items unticked (D15). Owner accepted wording: to confirm at the retro.</p>' + body;
    openPanel({
      title: "Done checklist — " + p.name,
      body: body,
      footer: '<button type="button" class="btn btn-ghost" id="panel-done-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="panel-done-ok">Complete anyway</button>',
      wire: function () {
        $("#panel-done-cancel").addEventListener("click", closePanel);
        $("#panel-done-ok").addEventListener("click", function () {
          var root = $("#panel-root");
          var items = tpl.map(function (item) {
            var chk = $("input[name=\"chk-" + item.id + "\"]", root);
            var checked = item.auto || (chk && chk.checked);
            var detailInp = $("input[name=\"detail-" + item.id + "\"]", root);
            var detail = detailInp ? detailInp.value.trim() : "";
            return {
              id: item.id,
              label: item.label.replace(/<[^>]+>/g, ""),
              checked: checked,
              who: checked && !item.auto ? ui.viewer : (item.auto ? ui.viewer : ""),
              when: checked ? S.meta.today : "",
              detail: detail
            };
          });
          p.doneChecklist = {
            completedAt: S.meta.today,
            completedBy: ui.viewer,
            items: items
          };
          setProjectStage(p, "Completed", { fromChecklist: true });
          closePanel();
          render();
        });
      }
    });
  }

  function wireProjectControls(root) {
    if (!root) return;
    $all(".project-stage", root).forEach(function (sel) {
      sel.addEventListener("click", function (e) { e.stopPropagation(); });
      sel.addEventListener("change", function (e) {
        e.stopPropagation();
        var p = project(sel.getAttribute("data-project-id"));
        if (!p) return;
        var next = sel.value;
        if (next === p.stage) return;
        if (next === "Completed") {
          sel.value = p.stage;
          openDoneChecklist(p);
          return;
        }
        setProjectStage(p, next);
        render();
      });
    });
    $all("[data-maint-toggle]", root).forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var p = project(btn.getAttribute("data-maint-toggle"));
        if (!p) return;
        toggleProjectMaintenance(p);
        render();
      });
    });
    $all("[data-project-pics]", root).forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var p = project(btn.getAttribute("data-project-pics"));
        if (p) openProjectPicsDialog(p);
      });
    });
    $all("[data-project-stage-info]", root).forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        showProjectStageInfo(btn);
      });
    });
    var picsField = $(".project-pics", root);
    if (picsField) {
      picsField.addEventListener("change", function () {
        var p = project(ui.projectId);
        if (!p) return;
        var ids = $all('input[name="pic"]:checked', picsField).map(function (inp) { return inp.value; });
        if (!ids.length) {
          $all('input[name="pic"]', picsField).forEach(function (inp) {
            if ((p.pics || []).indexOf(inp.value) !== -1) inp.checked = true;
          });
          toast("At least one PIC is required.", "warn");
          return;
        }
        if (setProjectPics(p, ids)) {
          render();
        }
      });
    }
  }

  // Card date (F09): optional type + YYYY-MM-DD.
  function datePairValid(form) {
    var t = form.dateType ? form.dateType.value : "";
    var v = form.dateValue ? form.dateValue.value : "";
    if (!t && !v) return true;
    return !!(t && v);
  }

  function readOptionalDate(form) {
    if (!form.dateType || !form.dateValue || !form.dateValue.value) return null;
    if (!form.dateType.value) return null;
    return { type: form.dateType.value, value: form.dateValue.value };
  }

  function collectDialogLinks(form) {
    return $all('input[name="cardLink"]', form).map(function (inp) { return inp.value; });
  }

  function safeHttpUrl(text) {
    var s = String(text || "").trim();
    if (!/^https?:\/\//i.test(s)) return null;
    return s;
  }

  function linkDisplayHtml(text) {
    var url = safeHttpUrl(text);
    if (url) {
      return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + "</a>";
    }
    return esc(text);
  }

  // Span, not a button: the card face is already a <button> (F09 ticket key).
  function jiraKeyControl(key) {
    return '<span class="key" data-jira-key="' + esc(key) + '" data-tip="Open in Jira">' + esc(key) + "</span>";
  }

  function jiraCommentTimeMs(at) {
    var s = String(at == null ? "" : at);
    if (!s) return NaN;
    if (s.length <= 10) return Date.parse(s + "T23:59:59.000Z");
    if (s.indexOf("T") === -1) return Date.parse(s + "T12:00:00.000Z");
    return Date.parse(s);
  }

  function jiraNewestCommentAt(c) {
    if (!c.jira || !c.jira.comments || !c.jira.comments.length) return null;
    var best = null;
    var bestMs = -Infinity;
    c.jira.comments.forEach(function (m) {
      var ms = jiraCommentTimeMs(m.at);
      if (!isNaN(ms) && ms > bestMs) {
        bestMs = ms;
        best = m.at;
      }
    });
    return best;
  }

  // Unread Jira comments use jira.ownerLastReadAt (F21). Only the ticket owner clears it by opening the card.
  function ticketHasUnreadJiraComments(c) {
    if (c.kind !== "ticket" || !c.owner || !c.jira) return false;
    var comments = c.jira.comments || [];
    if (!comments.length) return false;
    var newest = jiraNewestCommentAt(c);
    if (!newest) return false;
    var readAt = c.jira.ownerLastReadAt;
    if (readAt == null || readAt === "") return true;
    return jiraCommentTimeMs(newest) > jiraCommentTimeMs(readAt);
  }

  function showNewJiraCommentMarker(c) {
    return ticketHasUnreadJiraComments(c) && c.owner === ui.viewer;
  }

  function markJiraCommentsReadByOwner(c) {
    if (c.kind !== "ticket" || !c.jira || c.owner !== ui.viewer) return;
    c.jira.ownerLastReadAt = jiraNewestCommentAt(c) || S.meta.today;
  }

  function jiraCommentTimeLabel(at) {
    var s = String(at == null ? "" : at);
    var datePart = fmt(at, true);
    if (s.length > 10 && s.indexOf("T") !== -1) {
      var m = /T(\d{2}):(\d{2})/.exec(s);
      if (m) return datePart + " " + m[1] + ":" + m[2];
    }
    return datePart;
  }

  function jiraNewCommentMarkerHtml() {
    return '<span class="jira-new-marker" role="status" aria-label="New comment in Jira">' +
      icon("message-circle") + " New</span>";
  }

  function jiraKeyLineHtml(c) {
    if (!c.jiraKey) return "";
    var html = jiraKeyControl(c.jiraKey);
    if (showNewJiraCommentMarker(c)) html += jiraNewCommentMarkerHtml();
    return html;
  }

  function jiraFromJiraFieldHtml(c) {
    var j = c.jira;
    if (!j) return "";
    var parts = [];
    parts.push("<p>" + esc(j.description || "") + "</p>");
    var comments = (j.comments || []).slice().sort(function (a, b) {
      return jiraCommentTimeMs(b.at) - jiraCommentTimeMs(a.at);
    });
    if (!comments.length) {
      parts.push('<p class="hint">No comments in Jira yet.</p>');
    } else {
      parts.push('<ul class="jira-comments">');
      comments.slice(0, 5).forEach(function (m) {
        var row = '<span class="jira-comment-meta">' + esc(m.author) + " · " + esc(jiraCommentTimeLabel(m.at)) +
          "</span><p>" + esc(m.body) + "</p>";
        if (m.attachment && c.jiraKey) {
          row += '<button type="button" class="btn btn-ghost jira-attach key" data-jira-key="' + esc(c.jiraKey) +
            '">View attachment in Jira</button>';
        }
        parts.push("<li>" + row + "</li>");
      });
      parts.push("</ul>");
      if (comments.length > 5 && c.jiraKey) {
        parts.push('<p class="hint"><span class="key" data-jira-key="' + esc(c.jiraKey) +
          '" data-tip="Open in Jira">Open in Jira</span> for older comments.</p>');
      }
    }
    return '<div class="field"><span>From Jira</span><div class="ro">' + parts.join("") + "</div></div>";
  }

  function addCardDateLinksFields() {
    var typeOpts = '<option value="">No date</option>' + DATE_TYPES.map(function (t) {
      return '<option value="' + esc(t) + '">' + esc(t) + "</option>";
    }).join("");
    return '<fieldset class="field"><legend>Date (optional)</legend>' +
      '<label class="field"><span>Type</span><select name="dateType">' + typeOpts + "</select></label>" +
      dateControlHtml({ name: "dateValue", label: "Date" }) + "</fieldset>" +
      '<fieldset class="field"><legend>Links (optional)</legend>' +
      '<ul id="add-links-list" class="links"></ul>' +
      '<input type="text" name="newLink" placeholder="URL or label">' +
      '<button type="button" class="btn btn-ghost" id="add-link-btn">Add link</button></fieldset>';
  }

  function wireAddCardLinks(form) {
    var list = $("#add-links-list", form);
    var addBtn = $("#add-link-btn", form);
    if (!list || !addBtn) return;
    addBtn.addEventListener("click", function () {
      var v = form.newLink.value.trim();
      if (!v) return;
      var li = document.createElement("li");
      li.appendChild(document.createTextNode(v + " "));
      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn btn-ghost link-rm";
      rm.textContent = "Remove";
      var hidden = document.createElement("input");
      hidden.type = "hidden";
      hidden.name = "cardLink";
      hidden.value = v;
      li.appendChild(rm);
      li.appendChild(hidden);
      rm.addEventListener("click", function () {
        li.remove();
        form.dispatchEvent(new Event("input", { bubbles: true }));
      });
      list.appendChild(li);
      form.newLink.value = "";
      form.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  function toast(msg, kind, undoOpts) {
    var t = document.createElement("div");
    t.className = "toast" + (kind ? " " + kind : "");
    var iconName = kind === "warn" ? "alert" : kind === "danger" || kind === "no" ? "alert" : kind === "success" ? "check" : "info";
    var html = icon(iconName) + '<span class="toast-inner">' + esc(msg) + "</span>";
    if (undoOpts && undoOpts.onClick) {
      t.setAttribute("role", "alert");
      html += '<button type="button" class="btn btn-ghost btn-sm toast-undo" aria-label="' + esc(undoOpts.label || "Undo") + '">' +
        icon("undo") + " " + esc(undoOpts.label || "Undo") + "</button>";
    }
    t.innerHTML = html;
    var undoBtn = $(".toast-undo", t);
    if (undoBtn) undoBtn.addEventListener("click", function () { t.remove(); undoOpts.onClick(); });
    $("#toasts").appendChild(t);
    var ms = undoOpts ? 5000 : 4200;
    setTimeout(function () { if (t.parentNode) t.remove(); }, ms);
  }

  // ---------- Dialog helper ----------

  // spec: { title, body (HTML), ok, cancel, validate(form) -> bool, onOk(form) }
  function openDialog(spec) {
    var dlg = $("#dialog");
    dlg.innerHTML =
      '<form method="dialog">' +
      "<h2>" + esc(spec.title) + "</h2>" +
      (spec.body || "") +
      '<div class="actions">' +
      '<button class="btn" value="cancel" formnovalidate>' + esc(spec.cancel || "Cancel") + "</button>" +
      '<button class="btn primary" value="ok" id="dlg-ok">' + esc(spec.ok || "OK") + "</button>" +
      "</div></form>";
    var form = $("form", dlg);
    var okBtn = $("#dlg-ok", dlg);
    function check() { if (spec.validate) okBtn.disabled = !spec.validate(form); }
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    if (spec.wireForm) spec.wireForm(form);
    check();
    // Double-submit guard (F07): do not disable OK on click — that blocks <form method="dialog"> submit.
    var okArmed = false;
    okBtn.addEventListener("click", function (e) {
      if (okBtn.disabled) return;
      if (okArmed) {
        e.preventDefault();
        return;
      }
      okArmed = true;
    });
    dlg.onclose = function () {
      okArmed = false;
      if (dlg.returnValue === "ok") spec.onOk && spec.onOk(form);
      else spec.onCancel && spec.onCancel();
      dlg.innerHTML = "";
    };
    dlg.returnValue = "";
    dlg.showModal();
    var first = $("input, select", form);
    if (first) first.focus();
  }

  // ---------- Moves ----------

  // Ticket is picked up on first move to Working on or a later stage (D30, F04).
  function isPickupStage(stage) {
    var i = STAGES.indexOf(stage);
    return i > 0;
  }

  function maybePickUpTicket(c, stage) {
    if (c.kind !== "ticket" || c.pickedUp || !isPickupStage(stage)) return;
    c.pickedUp = true;
    log(c, userName(ui.viewer) + " picked up the ticket");
  }

  function canPickUp(c) {
    return c.kind === "ticket" && !c.pickedUp && c.owner === ui.viewer && ticketOpen(c);
  }

  function pickUpTicket(c) {
    if (!canPickUp(c)) return;
    c.pickedUp = true;
    c.stage = "Working on";
    c.enteredStage = S.meta.today;
    c.waitingOn = null;
    log(c, userName(ui.viewer) + " picked up the ticket");
    afterMove(c);
    openCard(c.id);
  }

  // Ask "waiting on" when a card moves into a Pending stage (F09, D59 popover)
  function askWaiting(c, stage, done, anchor) {
    var cur = c.waitingOn || {};
    var opts = WAIT_CATS.map(function (cat) {
      return '<label><input type="radio" name="cat" value="' + esc(cat) + '"' +
        (cur.cat === cat ? " checked" : "") + " required> " + esc(cat) + "</label>";
    }).join("");
    openFormPopover(anchorForCard(c, anchor), {
      title: "Who is “" + c.title + "” waiting on?",
      body:
        '<p class="hint">Moving it to ' + esc(stage) + ".</p>" +
        '<fieldset class="opts"><legend>Waiting on (required)</legend>' + opts + "</fieldset>" +
        '<label class="field"><span>Name (optional)</span><input type="text" name="name" value="' +
        esc(cur.name || "") + '" placeholder="e.g. Shin, or the QA team"></label>',
      ok: "Move card",
      validate: function (f) { return !!f.querySelector("input[name=cat]:checked"); },
      onOk: function (f) {
        done({ cat: f.querySelector("input[name=cat]:checked").value, name: f.name.value.trim() });
      }
    });
  }

  // "User confirmed?" before a ticket moves to Live (F04, D25)
  function askUserConfirmed(c, done) {
    openDialog({
      title: "User confirmed?",
      body: '<p>Has the user confirmed the fix for ' + esc(c.jiraKey) + "? BPO usually posts this as a Jira comment.</p>" +
        '<label class="field"><span>Link to BPO’s comment (optional)</span><input type="text" name="link"></label>' +
        '<p class="hint">Write-back to Jira is off, so you’ll still close ' + esc(c.jiraKey) + " in Jira yourself.</p>",
      ok: "Yes, move to Live",
      cancel: "No, keep in Pending Testing",
      onOk: function () { done(true); },
      onCancel: function () { done(false); }
    });
  }

  function setStage(c, stage, waiting) {
    maybePickUpTicket(c, stage);
    var from = c.stage;
    c.stage = stage;
    c.enteredStage = S.meta.today;
    if (c.kind === "ticket" && stage === "Live" && !c.closedAt) c.closedAt = S.meta.today;
    if (isPending(stage)) c.waitingOn = waiting;
    else c.waitingOn = null;
    var mover = userName(ui.viewer);
    log(c, mover + " moved it from " + from + " to " + stage +
      (c.owner && c.owner !== ui.viewer ? " (" + userName(c.owner) + "’s card)" : ""),
      { from: from, to: stage });
  }

  function afterMove(c) {
    if (c.stage === "Working on" && c.owner && !c.urgent) {
      var n = wipCount(c.owner);
      if (n > S.settings.wipLimit) {
        var who = c.owner === ui.viewer ? "You’re" : userName(c.owner) + " is";
        toast(who + " at " + n + " of " + S.settings.wipLimit + ", mention it at standup.", "warn");
      }
    }
    render();
  }

  // Change a card's stage, asking what the notes say to ask. cb(true) when it moved.
  function moveStage(c, stage, cb, anchor) {
    cb = cb || function () {};
    if (stage === c.stage) { cb(false); return; }
    if (c.kind === "ticket" && stage === "Live") {
      askUserConfirmed(c, function (yes) {
        if (yes) {
          setStage(c, "Live");
          c.openInJira = true;
          log(c, userName(ui.viewer) + " answered User confirmed: yes");
          toast(c.jiraKey + " is Live here. Open it in Jira to close it.");
        } else if (c.stage !== "Pending Testing") {
          setStage(c, "Pending Testing", { cat: "Users", name: "" });
        } else {
          c.waitingOn = { cat: "Users", name: "" };
        }
        afterMove(c); cb(yes);
      });
      return;
    }
    if (isPending(stage)) {
      askWaiting(c, stage, function (w) { setStage(c, stage, w); afterMove(c); cb(true); }, anchor);
      return;
    }
    setStage(c, stage);
    afterMove(c);
    cb(true);
  }

  function refuse(cell, msg) {
    if (cell) {
      cell.classList.remove("refused");
      void cell.offsetWidth;
      cell.classList.add("refused");
    }
    toast(msg, "no");
  }

  // The drop rules: F01, D32, D36, D38. Any dev moves cards into or out of Urgent (D44).
  function dropRule(c, targetRow) {
    var from = rowOf(c);
    if (targetRow === from) return { ok: true };
    if (targetRow === "urgent") return { ok: true, tick: true };
    if (from === "urgent") {
      if (c.kind === "ticket") return { ok: false, msg: "An urgent ticket isn’t dragged out. Untick Urgent on the card to send it back to the Tickets queue." };
      if (targetRow.indexOf("u:") === 0) return { ok: false, msg: "Switch to By project to take a card out of Urgent." };
      var targetProject = targetRow.slice(2);
      if (!c.projectId) return { ok: true, untick: true, pick: targetProject };
      if (c.projectId === targetProject) return { ok: true, untick: true };
      return { ok: false, msg: "This card belongs to " + project(c.projectId).name + ". Drop it on that row." };
    }
    if (targetRow.indexOf("u:") === 0) return { ok: false, msg: "The owner changes on the back of the card, not by dragging." };
    return { ok: false, msg: "Cards stay in their project’s row. To change the project, open the card." };
  }

  function handleDrop(c, targetRow, stage, cell) {
    var rule = dropRule(c, targetRow);
    if (!rule.ok) { refuse(cell, rule.msg); return; }
    if (rule.tick) {
      c.urgent = true;
      log(c, userName(ui.viewer) + " ticked Urgent");
      if (stage !== c.stage) moveStage(c, stage, undefined, cell); else render();
      return;
    }
    if (rule.untick) {
      var finish = function () {
        c.urgent = false;
        log(c, userName(ui.viewer) + " unticked Urgent");
        if (stage !== c.stage) moveStage(c, stage, undefined, cell); else render();
      };
      if (rule.pick) {
        pickProject(c, rule.pick, finish, cell);
      } else finish();
      return;
    }
    moveStage(c, stage, undefined, cell);
  }

  function handleMyWorkDrop(c, targetStage, cell) {
    if (targetStage === c.stage) return;
    moveStage(c, targetStage, undefined, cell);
  }

  function canReorderTodoCard(c, opts) {
    opts = opts || {};
    if (!c || c.stage !== "To do" || c.owner !== ui.viewer) return false;
    if (opts.requireMyWorkSubject && myWorkSubject() !== ui.viewer) return false;
    return true;
  }

  function wireTodoInserts(root, opts) {
    if (!root) return;
    $all(".todo-insert", root).forEach(function (ins) {
      ins.addEventListener("dragover", function (e) {
        var c = card(ui.dragId);
        if (!canReorderTodoCard(c, opts)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        ins.classList.add("todo-insert-active");
      });
      ins.addEventListener("dragleave", function () { ins.classList.remove("todo-insert-active"); });
      ins.addEventListener("drop", function (e) {
        e.preventDefault();
        e.stopPropagation();
        ins.classList.remove("todo-insert-active");
        var c = card(ui.dragId);
        if (!canReorderTodoCard(c, opts)) return;
        var before = ins.dataset.before;
        if (before === "") before = null;
        if (reorderTodo(c.owner, c.id, before)) render();
      });
    });
  }

  function wireMyWorkStageDrop(root) {
    if (!root) return;
    $all(".my-work-board .cell[data-stage]", root).forEach(function (cell) {
      cell.addEventListener("dragover", function (e) {
        if (!ui.dragId) return;
        var c = card(ui.dragId);
        if (!c) return;
        e.preventDefault();
        var ok = cell.dataset.stage !== c.stage;
        cell.classList.toggle("drop-ok", ok);
        cell.classList.toggle("drop-no", !ok);
        e.dataTransfer.dropEffect = "move";
      });
      cell.addEventListener("dragleave", function () { cell.classList.remove("drop-ok", "drop-no"); });
      cell.addEventListener("drop", function (e) {
        if (e.target.closest(".todo-insert")) return;
        e.preventDefault();
        cell.classList.remove("drop-ok", "drop-no");
        var c = card(ui.dragId || e.dataTransfer.getData("text/plain"));
        if (c) handleMyWorkDrop(c, cell.dataset.stage, cell);
      });
    });
  }

  // Project picker for an urgent task with no project (D26, D36, D59 popover)
  function pickProject(c, preselect, done, anchor) {
    var opts = S.projects.filter(function (p) {
      return pickerProject(p) && (p.area === "build" || p.area === "maintenance");
    })
      .map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === preselect ? " selected" : "") + ">" + esc(p.name) + "</option>";
      }).join("");
    openFormPopover(anchorForCard(c, anchor), {
      title: "Which project is “" + c.title + "” for?",
      body: '<p class="hint">It leaves Urgent and goes to that project’s row.</p>' +
        '<label class="field"><span>Project</span><select name="proj" required>' +
        (preselect ? "" : '<option value="">Choose a project</option>') + opts + "</select></label>",
      ok: "Move to project",
      validate: function (f) { return !!f.proj.value; },
      onOk: function (f) {
        c.projectId = f.proj.value;
        log(c, userName(ui.viewer) + " set the project to " + project(c.projectId).name);
        done();
      }
    });
  }

  // ---------- Board ----------

  var BUILD_STAGE_RANK = { Live: 0, UAT: 1, Pilot: 2, Development: 3 };
  var ATTENTION_STRIP_LIMIT = 5;
  var COMING_UP_STRIP_LIMIT = 5;
  var COMING_UP_DAYS = 7;
  var ATTENTION_KIND_ICON = {
    overdue: "icon-overdue",
    stuck: "icon-stuck",
    overlimit: "icon-overlimit",
    "check-date": "icon-checkdate"
  };

  function firstPicInitials(p) {
    var id = p && p.pics && p.pics[0];
    return id ? user(id).initials : "?";
  }

  function cardDateOverdueDays(c) {
    if (!c.date) return 0;
    var d = today() - toDay(c.date.value);
    return d > 0 ? d : 0;
  }

  function stuckDetailPhrase(c) {
    var s = ageDays(c) + "d · stuck";
    if (c.waitingOn && isPending(c.stage)) {
      s += ", waiting on " + c.waitingOn.cat;
    }
    return s;
  }

  function cardDateContextPhrase(c) {
    if (!c.date) return "";
    return c.date.type + " " + fmt(c.date.value);
  }

  // F09 / D50: same middot phrasing on the card face and Needs attention strip.
  function cardAttentionParts(c) {
    var stuck = isStuck(c);
    var od = cardDateOverdueDays(c);
    if (od > 0) {
      var ctx = [];
      if (stuck) ctx.push(stuckDetailPhrase(c));
      ctx.push(cardDateContextPhrase(c));
      return {
        kind: "overdue",
        severity: 1,
        daysLate: od,
        problem: od + "d overdue",
        context: ctx.join(" · ")
      };
    }
    if (stuck) {
      return {
        kind: "stuck",
        severity: 2,
        daysLate: ageDays(c),
        problem: stuckDetailPhrase(c),
        context: c.stage
      };
    }
    return null;
  }

  function stripDateLabel(iso, approx) {
    return (approx ? "~" : "") + fmt(iso);
  }

  function comingUpDayHeading(iso) {
    var d = toDay(iso);
    var t = today();
    if (d === t) return "Today";
    if (d === t + 1) return "Tomorrow";
    return fmt(iso);
  }

  function sortAttentionItems(items) {
    items.sort(function (a, b) {
      if (a.severity !== b.severity) return a.severity - b.severity;
      if (a.daysLate !== b.daysLate) return b.daysLate - a.daysLate;
      var ta = (a.title || a.projectName || "").toLowerCase();
      var tb = (b.title || b.projectName || "").toLowerCase();
      if (ta !== tb) return ta < tb ? -1 : 1;
      return 0;
    });
    return items;
  }

  function attentionActionLabel(it) {
    if (it.kind === "overdue") return "Update date";
    if (it.kind === "stuck") return "Open card";
    if (it.kind === "overlimit") return "Open My work";
    if (it.kind === "check-date") return "Check in sheet";
    return "Open";
  }

  function attentionRowHTML(it) {
    var sevCls = it.severity === 1 ? "sev-overdue" : "sev-amber";
    var icon = ATTENTION_KIND_ICON[it.kind] || "icon-stuck";
    var attrs = ' data-attention-action="' + esc(it.action) + '"';
    if (it.cardId) attrs += ' data-card-id="' + esc(it.cardId) + '"';
    if (it.userId) attrs += ' data-user-id="' + esc(it.userId) + '"';
    if (it.projectId) attrs += ' data-project-id="' + esc(it.projectId) + '"';
    if (it.toastText) attrs += ' data-toast="' + esc(it.toastText) + '"';
    var titleLine = '<div class="strip-title-line"><span class="strip-title-inline">' + esc(it.title) + "</span>";
    if (it.projectName) {
      titleLine += '<span class="strip-project-inline"> · ' + esc(it.projectName) + "</span>";
    }
    titleLine += "</div>";
    var ctx = it.context ? '<span class="strip-context">' + esc(it.context) + "</span>" : "";
    return '<li class="strip-row">' +
      '<span class="strip-initials" data-tip="Owner">' + esc(it.initials) + "</span>" +
      '<div class="strip-body">' + titleLine +
      '<div class="strip-detail"><span class="strip-icon ' + icon + '" aria-hidden="true"></span>' +
      '<span class="strip-problem ' + sevCls + '">' + esc(it.problem) + "</span> " + ctx + "</div></div>" +
      '<button type="button" class="strip-action ' + sevCls + '"' + attrs + ">" + esc(attentionActionLabel(it)) + "</button></li>";
  }

  function goLiveDay(p) {
    var gl = p.planning && p.planning.goLive;
    return gl && gl.date ? toDay(gl.date) : Infinity;
  }

  function buildStageRank(stage) {
    return BUILD_STAGE_RANK[stage] != null ? BUILD_STAGE_RANK[stage] : 9;
  }

  function compareBuildProjectsDefault(a, b) {
    var ra = buildStageRank(a.stage);
    var rb = buildStageRank(b.stage);
    if (ra !== rb) return ra - rb;
    var ga = goLiveDay(a);
    var gb = goLiveDay(b);
    if (ga !== gb) return ga - gb;
    return a.name.localeCompare(b.name);
  }

  function buildProjectsForBoard() {
    var list = S.projects.filter(function (p) {
      return p.area === "build" && BUILD_STAGES.indexOf(p.stage) !== -1;
    });
    list.sort(function (a, b) {
      if (ui.buildRowSort === "name") return a.name.localeCompare(b.name);
      if (ui.buildRowSort === "goLive") {
        var d = goLiveDay(a) - goLiveDay(b);
        if (d !== 0) return d;
        return a.name.localeCompare(b.name);
      }
      if (ui.buildRowSort === "pic") {
        var pa = picNames(a);
        var pb = picNames(b);
        if (pa !== pb) return pa < pb ? -1 : 1;
        return a.name.localeCompare(b.name);
      }
      return compareBuildProjectsDefault(a, b);
    });
    return list;
  }

  function maintenanceProjectsForBoard() {
    return S.projects.filter(function (p) {
      return p.area === "maintenance" && p.stage !== "Completed";
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  function peopleForBoard() {
    return people().slice().sort(function (a, b) {
      return userName(a.id).localeCompare(userName(b.id));
    });
  }

  function projectVisibleForDevFilter(p) {
    if (!ui.devFilter) return true;
    if ((p.pics || []).indexOf(ui.devFilter) !== -1) return true;
    return S.cards.some(function (c) {
      return c.projectId === p.id && onBoard(c) && visibleByFilter(c);
    });
  }

  function hiddenLiveCount(projectId) {
    return S.cards.filter(function (c) {
      return c.projectId === projectId && c.stage === "Live" && !onBoard(c);
    }).length;
  }

  function goLiveChipLabel(pl) {
    var gl = pl && pl.goLive;
    if (!gl) return "";
    if (gl.approx && gl.raw) return "Go-live " + gl.raw;
    if (gl.date) return "Go-live " + stripDateLabel(gl.date, !!gl.approx);
    return "Go-live " + (gl.raw || "");
  }

  function goLiveIsUpcoming(p) {
    var gl = p.planning && p.planning.goLive;
    return !!(gl && gl.date && toDay(gl.date) > today());
  }

  function rowheadMetaText(rowCards, area) {
    var stuckN = rowCards.filter(isStuck).length;
    var parts = [rowCards.length + " cards"];
    if (stuckN > 0) parts.push(stuckN + " stuck");
    if (area === "maintenance") parts.push("Maintenance");
    return parts.join(" · ");
  }

  function projectPicChipsHTML(p) {
    var chips = (p.pics || []).map(function (id) {
      var u = user(id);
      if (!u) return "";
      return '<span data-tip="' + esc(u.name) + '">' + esc(u.initials) + "</span>";
    }).join("");
    return chips ? '<span class="who rowhead-who">' + chips + "</span>" : "";
  }

  function goLiveChipHTML(p) {
    if (!goLiveIsUpcoming(p)) return "";
    var label = goLiveChipLabel(p.planning);
    if (!label) return "";
    return '<span class="go-live-chip" data-tip="Planning go-live">' + esc(label) + "</span>";
  }

  function rowheadBandHTML(innerLine, extraCls) {
    return '<div class="rowhead-band' + (extraCls ? " " + extraCls : "") + '">' +
      '<div class="rowhead-sticky"><div class="rowhead-line">' + innerLine + "</div></div></div>";
  }

  function collectAttentionItems() {
    var items = [];
    var lim = S.settings.wipLimit;
    people().forEach(function (u) {
      if (ui.devFilter && ui.devFilter !== u.id) return;
      var n = wipCount(u.id);
      if (n > lim) {
        items.push({
          kind: "overlimit",
          severity: 2,
          daysLate: n - lim,
          initials: user(u.id).initials,
          title: userName(u.id),
          projectName: "",
          problem: "Over limit",
          context: n + " of " + lim + " in Working on",
          action: "my-work",
          userId: u.id
        });
      }
    });
    S.cards.filter(function (c) { return onBoard(c) && visibleByFilter(c); }).forEach(function (c) {
      var parts = cardAttentionParts(c);
      if (!parts) return;
      var p = project(c.projectId);
      items.push({
        kind: parts.kind,
        severity: parts.severity,
        daysLate: parts.daysLate,
        initials: c.owner ? user(c.owner).initials : "?",
        title: c.title,
        projectName: p ? p.name : "",
        problem: parts.problem,
        context: parts.context,
        action: "card",
        cardId: c.id
      });
    });
    S.projects.forEach(function (p) {
      if (!p.planning) return;
      var issues = checkDate(p.planning);
      if (!issues.length || !projectVisibleForDevFilter(p)) return;
      items.push({
        kind: "check-date",
        severity: 2,
        daysLate: 0,
        initials: firstPicInitials(p),
        title: p.name,
        projectName: "",
        problem: "Check date",
        context: issues.join(" · "),
        action: "check-sheet",
        projectId: p.id,
        toastText: "Check " + p.name + " in the Planning sheet — " + issues[0]
      });
    });
    return sortAttentionItems(items);
  }

  function comingUpInWindow(iso) {
    var d = toDay(iso);
    var t = today();
    return d >= t && d <= t + COMING_UP_DAYS;
  }

  function collectComingUpItems() {
    var items = [];
    var seen = {};
    function add(item) {
      var key = item.key;
      if (seen[key]) return;
      seen[key] = true;
      items.push(item);
    }
    var kindLabels = { handshake: "Handshake", uat: "UAT", goLive: "Go-live" };
    S.projects.forEach(function (p) {
      if (!projectVisibleForDevFilter(p)) return;
      var pl = p.planning;
      if (!pl) return;
      [["handshake", "handshake"], ["uat", "uat"], ["goLive", "goLive"]].forEach(function (pair) {
        var d = pl[pair[0]];
        if (!d || !d.date || !comingUpInWindow(d.date)) return;
        var kindKey = pair[1];
        add({
          key: p.id + "-" + pair[0] + "-" + d.date,
          sort: d.date + p.name,
          day: d.date,
          kind: kindLabels[kindKey],
          kindKey: kindKey,
          approx: !!d.approx,
          initials: firstPicInitials(p),
          title: p.name,
          sub: kindKey === "handshake" ? "starts" : "",
          dateLabel: stripDateLabel(d.date, !!d.approx),
          open: "project",
          projectId: p.id
        });
      });
    });
    S.cards.filter(function (c) { return onBoard(c) && visibleByFilter(c) && c.date; }).forEach(function (c) {
      if (!comingUpInWindow(c.date.value)) return;
      var p = project(c.projectId);
      var kind = c.date.type;
      add({
        key: c.id + "-card-" + c.date.value,
        sort: c.date.value + c.title,
        day: c.date.value,
        kind: kind,
        kindKey: kind.toLowerCase().replace(/\s+/g, ""),
        approx: false,
        initials: c.owner ? user(c.owner).initials : "?",
        title: c.title,
        sub: p ? p.name : "",
        dateLabel: stripDateLabel(c.date.value, false),
        open: "card",
        cardId: c.id
      });
    });
    items.sort(function (a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; });
    return items;
  }

  function comingUpListHTML(coming, expanded) {
    if (!coming.length) {
      return '<li class="empty">Nothing in the next ' + COMING_UP_DAYS + " days.</li>";
    }
    var limit = expanded ? coming.length : COMING_UP_STRIP_LIMIT;
    var shown = 0;
    var lastDay = null;
    var html = "";
    coming.forEach(function (it) {
      if (shown >= limit) return;
      shown++;
      var dayCol = "";
      if (it.day !== lastDay) {
        var dayCls = "strip-day-col" + (toDay(it.day) === today() ? " strip-day-col-today" : "");
        dayCol = '<span class="' + dayCls + '">' + esc(comingUpDayHeading(it.day)) + "</span>";
        lastDay = it.day;
      } else {
        dayCol = '<span class="strip-day-col strip-day-col-empty" aria-hidden="true"></span>';
      }
      var chipCls = "coming-kind-chip kind-" + it.kindKey.replace(/[^a-z0-9-]/gi, "");
      var main = '<span class="strip-title-inline">' + esc(it.title) + "</span>";
      if (it.sub) main += '<span class="strip-project-inline"> · ' + esc(it.sub) + "</span>";
      var attrs = ' data-coming-open="' + esc(it.open) + '"';
      if (it.projectId) attrs += ' data-project-id="' + esc(it.projectId) + '"';
      if (it.cardId) attrs += ' data-card-id="' + esc(it.cardId) + '"';
      html += '<li><button type="button" class="strip-row strip-row-btn coming-up-row"' + attrs + ">" +
        dayCol +
        '<span class="strip-initials">' + esc(it.initials) + "</span>" +
        '<div class="strip-body strip-body-oneline"><span class="' + chipCls + '">' + esc(it.kind) +
        "</span> " + main + "</div>" +
        '<span class="coming-date-label">' + esc(it.dateLabel) + "</span></button></li>";
    });
    return html;
  }

  function boardStripsHTML() {
    var attention = collectAttentionItems();
    var coming = collectComingUpItems();
    var attShown = ui.attentionExpanded ? attention : attention.slice(0, ATTENTION_STRIP_LIMIT);
    var attList = ui.attentionCollapsed ? "" : attShown.map(attentionRowHTML).join("");
    if (!attList && !ui.attentionCollapsed) attList = '<li class="empty">Nothing needs attention right now.</li>';
    var attMore = !ui.attentionExpanded && attention.length > ATTENTION_STRIP_LIMIT
      ? '<button type="button" class="strip-more" data-attention-expand>Show all (' + attention.length + ")</button>" : "";
    var attChevron = ui.attentionCollapsed ? icon("chevron-right") : icon("chevron-down");
    var comingList = ui.comingUpCollapsed ? "" : comingUpListHTML(coming, ui.comingUpExpanded);
    var comingMore = !ui.comingUpExpanded && coming.length > COMING_UP_STRIP_LIMIT
      ? '<button type="button" class="strip-more" data-coming-expand>Show all (' + coming.length + ")</button>" : "";
    var comingChevron = ui.comingUpCollapsed ? icon("chevron-right") : icon("chevron-down");
  return '<div class="board-strips">' +
      '<section class="board-strip needs-attention" aria-label="Needs attention">' +
      '<header class="strip-head"><button type="button" class="strip-toggle" data-strip-collapse="attention" aria-expanded="' +
      !ui.attentionCollapsed + '"><span class="strip-chevron" aria-hidden="true">' + attChevron + "</span> Needs attention · " +
      attention.length + "</button>" + attMore + "</header>" +
      (ui.attentionCollapsed ? "" : '<ul class="strip-list">' + attList + "</ul>") +
      "</section>" +
      '<section class="board-strip coming-up" aria-label="Coming up">' +
      '<header class="strip-head"><button type="button" class="strip-toggle" data-strip-collapse="coming" aria-expanded="' +
      !ui.comingUpCollapsed + '"><span class="strip-chevron" aria-hidden="true">' + comingChevron + '</span> Coming up <span class="tbc">7 days: to confirm</span></button>' +
      comingMore + "</header>" +
      (ui.comingUpCollapsed ? "" : '<ul class="strip-list">' + comingList + "</ul>") +
      "</section></div>";
  }

  function projectMenuHTML(p, opts) {
    opts = opts || {};
    var maint = "";
    if (p.stage === "Live" && (p.area === "build" || p.area === "maintenance")) {
      var label = p.area === "maintenance" ? "Move to Build" : "Move to Maintenance";
      maint = '<button type="button" class="btn btn-ghost btn-sm" data-maint-toggle="' + esc(p.id) + '">' + esc(label) + "</button>";
    }
    var pageBtn = opts.omitProjectPage ? "" :
      '<button type="button" class="btn btn-ghost btn-sm" data-open-project-menu="' + esc(p.id) + '">Project page</button>';
    return '<div class="project-menu-inner">' +
      '<label class="project-stage-wrap">Project stage <select class="project-stage" data-project-stage data-project-id="' + esc(p.id) + '">' +
      projectStageOptionsHTML(p) + "</select></label>" + maint +
      '<button type="button" class="btn btn-ghost btn-sm" data-project-pics="' + esc(p.id) + '">Change PICs</button>' +
      pageBtn + "</div>";
  }

  function showProjectMenu(btn, p, opts) {
    opts = opts || {};
    var pop = openPopoverAt(btn, "<strong>Project menu (F16)</strong>" + projectMenuHTML(p, opts), "project-menu");
    wireProjectControls(pop);
    $all("[data-open-project-menu]", pop).forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        closePopover();
        openProject(b.getAttribute("data-open-project-menu"), "board");
      });
    });
  }

  function cardHTML(c, opts) {
    opts = opts || {};
    var p = project(c.projectId);
    var sys = system(c.systemId);
    var t = today();
    var parts = [];
    parts.push('<div class="title">' + esc(c.title) + "</div>");
    if (ui.byPerson || c.urgent || opts.showWhere) {
      var where = p ? p.name : sys ? sys.name : c.kind === "ticket" ? "No system yet" : "No project";
      parts.push('<div class="proj">' + esc(where) + "</div>");
    }
    if (c.jiraKey) {
      parts.push('<div class="row jira-key-row"><span></span>' + jiraKeyLineHtml(c) + "</div>");
    }
    var attParts = cardAttentionParts(c);
    if (attParts) {
      var sevCls = attParts.severity === 1 ? "sev-overdue" : "sev-amber";
      parts.push('<div class="card-status"><span class="strip-problem ' + sevCls + '">' + esc(attParts.problem) +
        "</span>" + (attParts.context ? ' <span class="strip-context">' + esc(attParts.context) + "</span>" : "") + "</div>");
    } else if (c.date) {
      var d = toDay(c.date.value) - t;
      var rel = d === 0 ? "today" : d > 0 && d <= 7 ? "in " + d + (d === 1 ? " day" : " days") : "";
      var cls = d <= 7 && d >= 0 ? "soon" : "";
      parts.push('<div class="when ' + cls + '">' + esc(c.date.type) + " " + esc(fmt(c.date.value)) +
        (rel ? " (" + rel + ")" : "") + "</div>");
    }
    if (c.waitingOn && isPending(c.stage) && !attParts) {
      parts.push('<div class="wait">Waiting on: ' + esc(c.waitingOn.cat) +
        (c.waitingOn.name ? " (" + esc(c.waitingOn.name) + ")" : "") + "</div>");
    }
    if (c.openInJira) parts.push('<div class="wait">Open in Jira to close</div>');
    var age = ageDays(c);
    var badge = c.urgent ? '<span class="badge urgent">Urgent</span>'
      : c.kind === "ticket" ? '<span class="badge ticket">Ticket</span>'
      : p && p.area === "maintenance" ? '<span class="badge maint">Maintenance</span>' : "";
    var ageLabel = age + "d in stage";
    parts.push('<div class="row"><span class="age" data-tip="Days in this stage">' +
      ageLabel + "</span>" + badge + "</div>");
    var who = c.owner
      ? '<span data-tip="' + esc(userName(c.owner)) + '">' + esc(user(c.owner).initials) + "</span>"
      : '<span class="unassigned" data-tip="No Jira assignee yet">Unassigned</span>';
    (c.helpers || []).forEach(function (h) {
      who += '<span data-tip="Helper: ' + esc(userName(h)) + '">+' + esc(user(h).initials) + "</span>";
    });
    parts.push('<div class="who">' + who + "</div>");
    var extraCls = opts.helperCard ? " helper" : "";
    return '<button type="button" class="card' + extraCls + '" draggable="true" data-card="' + esc(c.id) + '" aria-label="' +
      esc(c.title + ", " + c.stage + ". Open the card") + '">' + parts.join("") + "</button>";
  }

  function todoCellInner(cards, cardOpts, withReorder) {
    cardOpts = cardOpts || {};
    var sorted = sortMyWorkColumn(cards, "To do");
    if (!withReorder) {
      return sorted.map(function (c) { return cardHTML(c, cardOpts); }).join("");
    }
    var html = "";
    sorted.forEach(function (c) {
      html += '<div class="todo-insert" data-before="' + esc(c.id) + '"></div>';
      html += cardHTML(c, cardOpts);
    });
    html += '<div class="todo-insert" data-before=""></div>';
    return html;
  }

  function visibleByFilter(c) {
    if (!ui.devFilter) return true;
    return c.owner === ui.devFilter || (c.helpers || []).indexOf(ui.devFilter) !== -1;
  }

  function cellsHTML(rowKey, cards, opts) {
    opts = opts || {};
    return STAGES.map(function (stage) {
      var inCell = cards.filter(function (c) { return c.stage === stage; })
        .sort(function (a, b) {
          var oa = userName(a.owner), ob = userName(b.owner);
          if (oa !== ob) return oa < ob ? -1 : 1;
          return (a.order || 0) - (b.order || 0);
        });
      var add = "";
      if (stage === "To do" && opts.canAdd) {
        add = '<button type="button" class="add" data-add="' + esc(rowKey) + '">+ Add card</button>';
      }
      var body = stage === "To do"
        ? todoCellInner(inCell, {}, true)
        : inCell.map(cardHTML).join("");
      if (stage === "Live" && opts.projectId) {
        var hid = hiddenLiveCount(opts.projectId);
        if (hid) {
          body += '<button type="button" class="went-live-earlier" data-went-live-project="' + esc(opts.projectId) + '">+' +
            hid + " went live earlier</button>";
        }
      }
      return '<div class="cell' + (opts.urgent ? " urgent" : "") + '" data-row="' + esc(rowKey) + '" data-stage="' + esc(stage) + '">' +
        body + add + "</div>";
    }).join("");
  }

  function boardHTML() {
    var cards = S.cards.filter(onBoard).filter(visibleByFilter);
    var html = [];

    STAGES.forEach(function (st) {
      html.push('<div class="colhead"><span>' + esc(st) + '</span><button type="button" class="info" data-info="' +
        esc(st) + '" aria-label="What ' + esc(st) + ' means">i</button></div>');
    });

    // Urgent
    var urgent = cards.filter(function (c) { return rowOf(c) === "urgent"; });
    html.push('<div class="area"><span class="stick">Urgent <small>Any dev can flag work urgent, following the team’s urgent policy. ' +
      "Every flag is logged. Doesn’t count toward the limit.</small>" +
      '<span class="tbc" data-tip="D44: Daniell still to confirm. The urgent policy is agreed at the 17 Dec retro.">Any dev flags urgent: to confirm</span></span></div>');
    html.push('<div class="board-row">' + rowheadBandHTML(
      '<div class="name urgent-name">Urgent</div><span class="rowhead-meta">' +
      urgent.length + (urgent.length === 1 ? " card" : " cards") + "</span>",
      "rowhead-band-urgent"
    ) + cellsHTML("urgent", urgent, { urgent: true, canAdd: true }) + "</div>");

    // Build area
    html.push('<div class="area"><span class="stick">Build <small>' +
      (ui.byPerson ? "Grouped by owner. Counter: cards in Working on against the soft limit of " + S.settings.wipLimit + "."
        : "One row per project in Development, Pilot, UAT or Live.") + "</small></span></div>");
    if (ui.byPerson) {
      peopleForBoard().forEach(function (u) {
        var key = "u:" + u.id;
        var mine = cards.filter(function (c) { return rowOf(c) === key; });
        if (ui.devFilter && ui.devFilter !== u.id) return;
        var n = wipCount(u.id);
        html.push('<div class="board-row">' + rowheadBandHTML(
          '<div class="name">' + esc(u.name) +
          '<span class="counter ' + counterClass(n) + '" data-tip="Working on, against the soft limit">' + n + "/" + S.settings.wipLimit + "</span></div>" +
          '<span class="rowhead-meta">' + mine.length + (mine.length === 1 ? " card" : " cards") + "</span>"
        ) + cellsHTML(key, mine, {}) + "</div>");
      });
    } else {
      buildProjectsForBoard().forEach(function (p) {
        var key = "p:" + p.id;
        var mine = cards.filter(function (c) { return rowOf(c) === key; });
        if (ui.devFilter && !projectVisibleForDevFilter(p)) return;
        html.push('<div class="board-row">' + projectHead(p, mine) +
          (ui.collapsedRows[key] ? "" : cellsHTML(key, mine, { canAdd: true, projectId: p.id })) + "</div>");
      });
    }

    // Maintenance area
    html.push('<div class="area"><span class="stick">Maintenance <small>Live systems that still get regular updates.</small>' +
      '<span class="tbc" data-tip="F03 open question">Whether Working on here counts toward the limit: to confirm</span></span></div>');
    maintenanceProjectsForBoard().forEach(function (p) {
      var key = "p:" + p.id;
      var mine = cards.filter(function (c) { return rowOf(c) === key; });
      if (ui.devFilter && !projectVisibleForDevFilter(p)) return;
      html.push('<div class="board-row">' + projectHead(p, mine, ui.byPerson ? { link: false } : {}) +
        (ui.collapsedRows[key] ? "" : cellsHTML(key, mine, { canAdd: true, projectId: p.id })) + "</div>");
    });

    // Pending Handshake
    var hs = S.projects.filter(function (p) { return p.stage === "Pending Handshake"; });
    html.push('<details class="handshake"><summary>Pending Handshake (' + hs.length + " projects)</summary><ul>" +
      hs.map(function (p) {
        return "<li>" + projectOpenBtn(p) + " <small>" + esc(picNames(p)) + "</small></li>";
      }).join("") + "</ul></details>");

    return '<div class="board" id="board">' + html.join("") + "</div>";
  }

  function projectHead(p, rowCards, opts) {
    opts = opts || {};
    rowCards = rowCards || [];
    var key = "p:" + p.id;
    var collapsed = !!ui.collapsedRows[key];
    var flags = p.notInPlanning ? ' <span class="tbc" style="border-style:solid">Not in Planning</span>' : "";
    var nameCell = opts.link === false ? esc(p.name) : projectOpenBtn(p);
    var meta = rowheadMetaText(rowCards, p.area);
    var line = '<button type="button" class="row-collapse" data-row-collapse="' + esc(key) + '" aria-expanded="' + !collapsed +
      '" data-tip="Collapse row">' + (collapsed ? icon("chevron-right") : icon("chevron-down")) + "</button>" +
      '<div class="name">' + nameCell + flags + "</div>" +
      projectPicChipsHTML(p) +
      '<span class="rowhead-stage">' + esc(p.stage) + "</span>" +
      '<span class="rowhead-meta">' + esc(meta) + "</span>" +
      goLiveChipHTML(p) +
      '<button type="button" class="btn btn-ghost btn-sm project-menu-btn" data-project-menu-btn="' + esc(p.id) + '">Project menu</button>';
    return rowheadBandHTML(line, collapsed ? "row-collapsed" : "");
  }

  function renderBoard() {
    var devOpts = '<option value="">All devs</option>' + people().map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (ui.devFilter === u.id ? " selected" : "") + ">" + esc(u.name) + "</option>";
    }).join("");
    setHeader("Work", WORK_TAB_DESC.board, jiraSyncHeaderActions());
  wireResetButton();
    $("#screen").innerHTML =
      '<div class="toolbar">' +
      '<div class="segmented" role="group" aria-label="Group rows">' +
      '<button type="button" data-group="project" aria-pressed="' + !ui.byPerson + '">By project</button>' +
      '<button type="button" data-group="person" aria-pressed="' + ui.byPerson + '">By person</button></div>' +
      '<label>Dev <select id="dev-filter">' + devOpts + "</select></label>" +
      '<label>Build order <select id="build-row-sort">' +
      '<option value="default"' + (ui.buildRowSort === "default" ? " selected" : "") + ">Default</option>" +
      '<option value="name"' + (ui.buildRowSort === "name" ? " selected" : "") + ">Project name</option>" +
      '<option value="goLive"' + (ui.buildRowSort === "goLive" ? " selected" : "") + ">Soonest go-live</option>" +
      '<option value="pic"' + (ui.buildRowSort === "pic" ? " selected" : "") + ">PIC</option></select></label>" +
      '<button type="button" class="btn btn-ghost" id="new-project">New project</button>' +
      '<span class="note">Stuck after ' + S.settings.stuckDays + ' days in a stage <span class="tbc">7 days: to confirm</span></span>' +
      "</div>" +
      '<div class="board-wrap">' + boardStripsHTML() + boardHTML() + "</div>";
    wireBoard();
  }

  function wireBoard() {
    $all("[data-group]").forEach(function (b) {
      b.addEventListener("click", function () { ui.byPerson = b.dataset.group === "person"; render(); });
    });
    $("#dev-filter").addEventListener("change", function (e) { ui.devFilter = e.target.value; render(); });
    var sortSel = $("#build-row-sort");
    if (sortSel) sortSel.addEventListener("change", function (e) { ui.buildRowSort = e.target.value; render(); });

    wireBoardStrips();

    $all("[data-row-collapse]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var key = btn.getAttribute("data-row-collapse");
        if (ui.collapsedRows[key]) delete ui.collapsedRows[key];
        else ui.collapsedRows[key] = true;
        render();
      });
    });
    $all("[data-project-menu-btn]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var p = project(btn.getAttribute("data-project-menu-btn"));
        if (p) showProjectMenu(btn, p);
      });
    });
    $all(".went-live-earlier").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        openProject(btn.getAttribute("data-went-live-project"), "board");
      });
    });

    $all(".card").forEach(function (el) {
      el.addEventListener("click", function (e) {
        if (e.target.closest(".key[data-jira-key]")) return;
        openCard(el.dataset.card);
      });
      el.addEventListener("dragstart", function (e) {
        ui.dragId = el.dataset.card;
        el.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", ui.dragId);
      });
      el.addEventListener("dragend", function () {
        el.classList.remove("dragging");
        ui.dragId = null;
        $all(".cell").forEach(function (c) { c.classList.remove("drop-ok", "drop-no"); });
      });
    });

    $all(".cell").forEach(function (cell) {
      cell.addEventListener("dragover", function (e) {
        if (!ui.dragId) return;
        e.preventDefault();
        var ok = dropRule(card(ui.dragId), cell.dataset.row).ok;
        cell.classList.toggle("drop-ok", ok);
        cell.classList.toggle("drop-no", !ok);
        // Keep "move" even when refused, so the drop fires and the reason shows
        e.dataTransfer.dropEffect = "move";
      });
      cell.addEventListener("dragleave", function () { cell.classList.remove("drop-ok", "drop-no"); });
      cell.addEventListener("drop", function (e) {
        if (e.target.closest(".todo-insert")) return;
        e.preventDefault();
        cell.classList.remove("drop-ok", "drop-no");
        var c = card(ui.dragId || e.dataTransfer.getData("text/plain"));
        if (c) handleDrop(c, cell.dataset.row, cell.dataset.stage, cell);
      });
    });

    $all("[data-add]").forEach(function (b) {
      b.addEventListener("click", function () { addCard(b.dataset.add); });
    });
    $all("[data-info]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.stopPropagation(); showInfo(b); });
    });
    var np = $("#new-project");
    if (np) np.addEventListener("click", openNewProjectDialog);
    wireProjectControls($("#board"));
    wireTodoInserts($(".board-wrap"));
  }

  function wireBoardStrips() {
    $all("[data-attention-expand]").forEach(function (btn) {
      btn.addEventListener("click", function () { ui.attentionExpanded = true; render(); });
    });
    $all("[data-coming-expand]").forEach(function (btn) {
      btn.addEventListener("click", function () { ui.comingUpExpanded = true; render(); });
    });
    $all("[data-strip-collapse]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var which = btn.getAttribute("data-strip-collapse");
        if (which === "attention") ui.attentionCollapsed = !ui.attentionCollapsed;
        if (which === "coming") ui.comingUpCollapsed = !ui.comingUpCollapsed;
        render();
      });
    });
    $all(".strip-action").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var act = btn.getAttribute("data-attention-action");
        if (act === "card") openCard(btn.getAttribute("data-card-id"));
        else if (act === "my-work") {
          ui.myWorkDev = btn.getAttribute("data-user-id");
          navigate("#/work/my-work");
        } else if (act === "check-sheet") {
          toast(btn.getAttribute("data-toast") || "Check this project in the Planning sheet.", "warn");
        }
      });
    });
    $all(".strip-row-btn[data-coming-open]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("data-coming-open");
        if (open === "project") openProject(btn.getAttribute("data-project-id"), "board");
        else if (open === "card") openCard(btn.getAttribute("data-card-id"));
      });
    });
  }

  function showInfo(btn) {
    var st = btn.dataset.info;
    openPopoverAt(btn, "<strong>" + esc(st) + "</strong><p>" + esc(STAGE_INFO[st]) + "</p>");
  }
  function closePopover() { var p = $("#popover"); if (p) p.remove(); }

  // Add a card (F01, F09, D26)
  function addCard(rowKey) {
    var urgent = rowKey === "urgent";
    var p = urgent ? null : project(rowKey.slice(2));
    var defOwner = p ? (p.pics.indexOf(ui.viewer) !== -1 ? ui.viewer : p.pics[0]) : "";
    var body = '<label class="field"><span>Title (required)</span><input type="text" name="title" required></label>';
    if (urgent) {
      body += '<label class="field"><span>Owner (required)</span><select name="owner"><option value="">Choose who does it</option>' +
        people().map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.name) + "</option>"; }).join("") +
        "</select></label>" +
        '<label class="field"><span>Project (optional)</span><select name="proj"><option value="">No project</option>' +
        S.projects.filter(pickerProject).map(function (x) {
          return '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>";
        }).join("") + "</select></label>";
    } else {
      body += '<p class="hint">Owner: ' + esc(userName(defOwner)) +
        (defOwner === ui.viewer ? " (you, as a PIC of " + esc(p.name) + ")" : " (first PIC of " + esc(p.name) + ")") +
        ". You can change it on the card.</p>";
    }
    body += addCardDateLinksFields();
    openPanel({
      title: urgent ? "New urgent card" : "New card for " + p.name,
      body: '<form id="add-card-form">' + body + "</form>",
      footer: '<button type="button" class="btn btn-ghost" id="panel-add-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="panel-add-save">Add card</button>',
      wire: function () {
        var form = $("#add-card-form");
        wireAddCardLinks(form);
        $("#panel-add-cancel").addEventListener("click", closePanel);
        $("#panel-add-save").addEventListener("click", function () {
          if (!form.title.value.trim() || (urgent && !form.owner.value) || !datePairValid(form)) return;
          var c = {
            id: "new-" + Date.now(),
            kind: "task",
            title: form.title.value.trim(),
            projectId: urgent ? (form.proj.value || null) : p.id,
            urgent: urgent,
            stage: "To do",
            owner: urgent ? form.owner.value : defOwner,
            helpers: [],
            date: readOptionalDate(form),
            waitingOn: null,
            enteredStage: S.meta.today,
            unplanned: urgent,
            order: 999,
            notes: "",
            links: collectDialogLinks(form),
            activity: []
          };
          log(c, userName(ui.viewer) + " added it");
          S.cards.push(c);
          closePanel();
          render();
        });
      }
    });
  }

  // ---------- Back of the card (F09) ----------

  function openCard(id) {
    var c = card(id);
    if (!c) return;
    if (c.kind === "ticket") markJiraCommentsReadByOwner(c);
    ui.drawerSystemId = "";
    ui.drawerCardId = id;
    var p = project(c.projectId);
    var sys = system(c.systemId);

    var projField;
    var jiraStatusField = "";
    if (c.kind === "ticket") {
      var sysOpts = '<option value="">Unlinked</option>' + (S.systems || []).map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (c.systemId === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>";
      }).join("");
      projField = '<label class="field"><span>System</span><select id="f-system">' + sysOpts + "</select>" +
        '<span class="hint">Any dev can link an unlinked ticket to a system, and the change is logged.</span></label>';
      jiraStatusField = '<div class="field"><span>Jira status</span><div class="ro">' + esc(c.jiraStatus) + "</div></div>";
    } else {
      var opts = (c.urgent ? '<option value="">No project</option>' : "") +
        S.projects.filter(pickerProject).map(function (x) {
          return '<option value="' + esc(x.id) + '"' + (x.id === c.projectId ? " selected" : "") + ">" + esc(x.name) + "</option>";
        }).join("");
      projField = '<label class="field"><span>Project' + (p ? " (" + (p.area === "maintenance" ? "Maintenance" : "Build") + " area)" : "") +
        '</span><select id="f-project">' + opts + "</select>" +
        '<span class="hint">Any dev can change it, and the change is logged. Cards don’t change project by dragging.</span></label>';
    }

    var stageOpts = STAGES.map(function (s) {
      return "<option" + (s === c.stage ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("");

    var ownerHelpersField;
    if (c.kind === "ticket") {
      var ownerRo = c.owner ? esc(userName(c.owner))
        : 'Unassigned <span class="hint">(the BA assigns it in Jira)</span>';
      if (c.owner) ownerRo += ' <span class="hint">(from the Jira assignee)</span>';
      ownerHelpersField = '<div class="field"><span>Owner</span><div class="ro">' + ownerRo + "</div></div>";
    } else {
      var ownerOpts = people().map(function (u) {
        return '<option value="' + esc(u.id) + '"' + (u.id === c.owner ? " selected" : "") + ">" + esc(u.name) + "</option>";
      }).join("");
      var helpers = c.helpers || [];
      var helperBoxes = people().filter(function (u) { return u.id !== c.owner; }).map(function (u) {
        return '<label><input type="checkbox" name="helper" value="' + esc(u.id) + '"' +
          (helpers.indexOf(u.id) !== -1 ? " checked" : "") + "> " + esc(u.name) + "</label>";
      }).join("");
      ownerHelpersField =
        '<label class="field"><span>Owner</span><select id="f-owner">' + ownerOpts + "</select>" +
        '<span class="hint">Any dev can change it, and the change is logged.</span></label>' +
        '<fieldset class="field opts" id="f-helpers"><legend>Helpers (optional)</legend>' + helperBoxes + "</fieldset>";
    }

    var autoUnplanned = cardIsAutoUnplanned(c);
    var dateField;
    if (c.kind === "ticket") {
      dateField = c.date ? '<div class="field"><span>Date</span><div class="ro">' + esc(c.date.type) + " " +
        esc(fmt(c.date.value, true)) + "</div></div>" : "";
    } else {
      var dateTypeOpts = '<option value="">No date</option>' + DATE_TYPES.map(function (t) {
        return '<option value="' + esc(t) + '"' + (c.date && c.date.type === t ? " selected" : "") + ">" + esc(t) + "</option>";
      }).join("");
      var dateVal = c.date ? c.date.value : "";
      dateField =
        '<fieldset class="field"><legend>Date (optional)</legend>' +
        '<label class="field"><span>Type</span><select id="f-date-type">' + dateTypeOpts + "</select></label>" +
        dateControlHtml({ id: "f-date-value", value: dateVal, label: "Date" }) +
        '<button type="button" class="btn btn-ghost" id="f-date-clear">Clear date</button></fieldset>';
    }

    var linksField;
    if (c.kind === "ticket") {
      linksField = (c.links || []).length ? '<div class="field"><span>Links</span><ul class="links">' +
        c.links.map(function (l) { return "<li>" + linkDisplayHtml(l) + "</li>"; }).join("") + "</ul></div>" : "";
    } else {
      var linkLis = (c.links || []).map(function (l, i) {
        return '<li><span class="link-text">' + linkDisplayHtml(l) + '</span> ' +
          '<button type="button" class="btn btn-ghost link-rm" data-link-idx="' + i + '">Remove</button></li>';
      }).join("");
      linksField =
        '<fieldset class="field"><legend>Links</legend>' +
        '<ul class="links" id="f-links-list">' + linkLis + "</ul>" +
        '<input type="text" id="f-card-link" placeholder="URL or label">' +
        '<button type="button" class="btn btn-ghost" id="f-link-add">Add link</button></fieldset>';
    }

    var panelBody =
      (c.jiraKey ? '<p class="hint">' + jiraKeyControl(c.jiraKey) + "</p>" : "") +
      projField +
      jiraStatusField +
      '<label class="field"><span>Stage</span><select id="f-stage">' + stageOpts + "</select></label>" +
      ownerHelpersField +
      dateField +
      (c.waitingOn && isPending(c.stage) ? '<div class="field"><span>Waiting on</span><div class="ro">' + esc(c.waitingOn.cat) +
        (c.waitingOn.name ? " (" + esc(c.waitingOn.name) + ")" : "") + "</div></div>" : "") +
      '<label class="check"><input type="checkbox" id="f-urgent"' + (c.urgent ? " checked" : "") + "> Urgent" +
      ' <span class="hint">(any dev, logged, following the urgent policy)</span></label>' +
      '<label class="check"><input type="checkbox" id="f-unplanned"' + (cardIsUnplanned(c) ? " checked" : "") +
      (autoUnplanned ? " disabled" : "") + "> Unplanned" +
      (autoUnplanned ? ' <span class="hint">(automatic for tickets and urgent cards)</span>' : "") + "</label>" +
      '<label class="field"><span>Notes</span><textarea id="f-notes">' + esc(c.notes || "") + "</textarea></label>" +
      linksField +
      (c.kind === "ticket" ? jiraFromJiraFieldHtml(c) : "") +
      '<div class="field"><span>Activity</span><ul class="activity">' + (c.activity || []).map(function (a) {
        return "<li><time>" + esc(fmt(a.when)) + "</time>" + esc(a.text) + "</li>";
      }).join("") + "</ul></div>";
    var panelFooter = c.kind === "task"
      ? '<button type="button" class="btn btn-ghost" id="panel-delete">' + icon("trash") + " Delete card</button>"
      : (canPickUp(c) ? '<button type="button" class="btn btn-primary" id="panel-pick-up">Pick up</button>' : "");
    openPanel({
      title: c.title,
      subtitle: c.kind === "ticket" ? "Ticket" : "Task",
      body: panelBody,
      footer: panelFooter,
      wire: function () {}
    });
    var delBtn = $("#panel-delete");
    if (delBtn) delBtn.addEventListener("click", function () { confirmDeleteCard(c); });
    var pickBtn = $("#panel-pick-up");
    if (pickBtn) pickBtn.addEventListener("click", function () { pickUpTicket(c); });
    var fsys = $("#f-system");
    if (fsys) fsys.addEventListener("change", function (e) {
      var v = e.target.value || null;
      var before = sys ? sys.name : "Unlinked";
      c.systemId = v;
      var after = v && system(v) ? system(v).name : "Unlinked";
      log(c, userName(ui.viewer) + " changed system from " + before + " to " + after);
      render();
      openCard(c.id);
    });
    $("#f-notes").addEventListener("change", function (e) { c.notes = e.target.value; });
    $("#f-unplanned").addEventListener("change", function (e) { c.unplanned = e.target.checked; });

    function applyDrawerDate() {
      var typeEl = $("#f-date-type");
      var valEl = $("#f-date-value");
      if (!typeEl || !valEl) return;
      var t = typeEl.value;
      var v = valEl.value;
      if (!t && !v) {
        if (!c.date) return;
        c.date = null;
        log(c, userName(ui.viewer) + " cleared the date");
        render();
        openCard(c.id);
        return;
      }
      if (!t || !v) return;
      if (c.date && c.date.type === t && c.date.value === v) return;
      c.date = { type: t, value: v };
      log(c, userName(ui.viewer) + " set the date to " + t + " " + fmt(v, true));
      render();
      openCard(c.id);
    }

    var fdt = $("#f-date-type");
    if (fdt) fdt.addEventListener("change", applyDrawerDate);
    var fdv = $("#f-date-value");
    if (fdv) fdv.addEventListener("change", applyDrawerDate);
    var fdc = $("#f-date-clear");
    if (fdc) fdc.addEventListener("click", function () {
      c.date = null;
      log(c, userName(ui.viewer) + " cleared the date");
      render();
      openCard(c.id);
    });

    var fla = $("#f-link-add");
    if (fla) fla.addEventListener("click", function () {
      var inp = $("#f-card-link");
      var v = inp && inp.value.trim();
      if (!v) return;
      c.links = c.links || [];
      c.links.push(v);
      log(c, userName(ui.viewer) + " added link " + v);
      render();
      openCard(c.id);
    });

    var fll = $("#f-links-list");
    if (fll) fll.addEventListener("click", function (e) {
      var btn = e.target.closest(".link-rm");
      if (!btn) return;
      var i = +btn.dataset.linkIdx;
      if (!(c.links || [])[i]) return;
      var removed = c.links[i];
      c.links.splice(i, 1);
      log(c, userName(ui.viewer) + " removed link " + removed);
      render();
      openCard(c.id);
    });

    $("#f-stage").addEventListener("change", function (e) {
      var sel = e.target;
      var target = sel.value;
      if (target === c.stage) return;
      sel.value = c.stage;
      moveStage(c, target, function () { openCard(c.id); }, sel);
    });

    var fp = $("#f-project");
    if (fp) fp.addEventListener("change", function (e) {
      var before = p ? p.name : "no project";
      var v = e.target.value || null;
      if (!v && !c.urgent) { e.target.value = c.projectId; return; }
      c.projectId = v;
      log(c, userName(ui.viewer) + " changed the project from " + before + " to " + (v ? project(v).name : "no project"));
      render();
      openCard(c.id);
    });

    var fo = $("#f-owner");
    if (fo) fo.addEventListener("change", function (e) {
      var newId = e.target.value;
      if (!newId || newId === c.owner) {
        e.target.value = c.owner;
        return;
      }
      var before = userName(c.owner);
      c.owner = newId;
      c.helpers = (c.helpers || []).filter(function (h) { return h !== newId; });
      log(c, userName(ui.viewer) + " changed the owner from " + before + " to " + userName(newId));
      render();
      openCard(c.id);
    });

    var fh = $("#f-helpers");
    if (fh) fh.addEventListener("change", function () {
      var checked = {};
      $all('input[name="helper"]', fh).forEach(function (inp) {
        if (inp.checked) checked[inp.value] = true;
      });
      var picked = people().map(function (u) { return u.id; }).filter(function (id) {
        return id !== c.owner && checked[id];
      });
      var prev = c.helpers || [];
      if (picked.length === prev.length && picked.every(function (id, i) { return id === prev[i]; })) return;
      c.helpers = picked;
      var msg = picked.length
        ? userName(ui.viewer) + " changed helpers to " + picked.map(userName).join(", ")
        : userName(ui.viewer) + " cleared helpers";
      log(c, msg);
      render();
      openCard(c.id);
    });

    $("#f-urgent").addEventListener("change", function (e) {
      if (e.target.checked) {
        c.urgent = true;
        log(c, userName(ui.viewer) + " ticked Urgent");
        render(); openCard(c.id);
        return;
      }
      if (c.kind === "ticket") {
        c.urgent = false;
        log(c, userName(ui.viewer) + " unticked Urgent");
        toast(c.jiraKey + " is back in the Tickets queue only.");
        closePanel(); render();
        return;
      }
      if (!c.projectId) {
        e.target.checked = true;
        pickProject(c, "", function () {
          c.urgent = false;
          log(c, userName(ui.viewer) + " unticked Urgent");
          render(); openCard(c.id);
        }, e.target);
        return;
      }
      c.urgent = false;
      log(c, userName(ui.viewer) + " unticked Urgent");
      render(); openCard(c.id);
    });
    render();
  }

  // ---------- Timeline (F14) ----------

  var PX_PER_DAY = 3.2;
  var TL_NAME_W = 260;
  var TL_NO_PIC = "__none__";

  function stageCountSummary(projects) {
    var counts = {};
    projects.forEach(function (p) {
      var st = p.stage || "";
      counts[st] = (counts[st] || 0) + 1;
    });
    var parts = [];
    PROJECT_STAGES.forEach(function (st) {
      if (counts[st]) parts.push(counts[st] + " " + st);
    });
    return parts.join(" · ");
  }

  // Group headers and row layout: quarter, PIC or none (F14, D63). Shared projects repeat under each PIC.
  function timelineProjectsForRender(drawn) {
    var mode = ui.tlGroupBy;
    var out = [];
    if (mode === "none") {
      var flat = drawn.slice().sort(function (a, b) { return firstDay(a.planning) - firstDay(b.planning); });
      out.push({ groupKey: "all", groupKind: "none", showHeader: false, projects: flat });
      return out;
    }
    if (mode === "quarter") {
      var groups = {};
      var order = [];
      drawn.forEach(function (p) {
        var g = p.planning.quarter || "No quarter";
        if (!groups[g]) { groups[g] = []; order.push(g); }
        groups[g].push(p);
      });
      order.sort(quarterSort);
      order.forEach(function (g) {
        var list = groups[g].slice().sort(function (a, b) { return firstDay(a.planning) - firstDay(b.planning); });
        out.push({
          groupKey: "quarter:" + g,
          groupKind: "quarter",
          showHeader: true,
          groupLabel: g,
          projects: list,
          summary: stageCountSummary(list)
        });
      });
      return out;
    }
    var byPic = {};
    drawn.forEach(function (p) {
      var pics = (p.pics && p.pics.length) ? p.pics : [TL_NO_PIC];
      pics.forEach(function (pid) {
        if (!byPic[pid]) byPic[pid] = [];
        if (byPic[pid].indexOf(p) === -1) byPic[pid].push(p);
      });
    });
    var picIds = Object.keys(byPic).filter(function (id) { return id !== TL_NO_PIC; })
      .sort(function (a, b) { return userName(a).localeCompare(userName(b)); });
    if (byPic[TL_NO_PIC]) picIds.push(TL_NO_PIC);
    picIds.forEach(function (pid) {
      var list = byPic[pid].slice().sort(function (a, b) { return firstDay(a.planning) - firstDay(b.planning); });
      out.push({
        groupKey: "pic:" + pid,
        groupKind: "pic",
        showHeader: true,
        picId: pid === TL_NO_PIC ? "" : pid,
        groupLabel: pid === TL_NO_PIC ? "No PIC" : userName(pid),
        projects: list,
        summary: stageCountSummary(list)
      });
    });
    return out;
  }

  function timelineRowPicHTML(p, contextPicId) {
    var pics = p.pics || [];
    var showId = contextPicId || pics[0];
    var html = "";
    if (showId && user(showId)) {
      var u = user(showId);
      html += '<span class="tl-pic-avatar" data-tip="' + esc(u.name) + '">' + esc(u.initials) + "</span>";
    }
    var others = pics.filter(function (id) { return id !== showId; });
    if (others.length) {
      html += ' <span class="tl-shared">Shared with ' + esc(others.map(userName).join(", ")) + "</span>";
    } else if (!pics.length) html += '<span class="tl-shared">No PIC</span>';
    return html;
  }

  function timelineStageBadgeHTML(p) {
    if (PROJECT_STAGES.indexOf(p.stage) === -1) return "";
    return '<span class="tl-stage-badge">' + esc(p.stage) + "</span>";
  }

  function tlGroupHeaderHTML(grp) {
    var collapsed = !!ui.collapsedTlGroups[grp.groupKey];
    var chevron = collapsed ? icon("chevron-right") : icon("chevron-down");
    if (grp.groupKind === "quarter") {
      var n = grp.projects.length;
      return '<div class="tl-group tl-group-header"><button type="button" class="tl-group-collapse" data-tl-group-collapse="' +
        esc(grp.groupKey) + '" aria-expanded="' + !collapsed + '"><span aria-hidden="true">' + chevron +
        "</span></button> <span class=\"tl-group-title\">" + esc(grp.groupLabel) + '</span> <span class="tl-group-meta">' +
        n + (n === 1 ? " project" : " projects") + '</span> <span class="tl-group-summary">' + esc(grp.summary) + "</span></div>";
    }
    if (grp.groupKind === "pic") {
      var picId = grp.picId;
      var avatar = picId && user(picId)
        ? '<span class="tl-pic-avatar tl-group-avatar" data-tip="' + esc(userName(picId)) + '">' + esc(user(picId).initials) + "</span> "
        : "";
      var n2 = grp.projects.length;
      var myWork = picId
        ? ' <button type="button" class="btn btn-ghost btn-sm" data-tl-my-work="' + esc(picId) + '">Open My work</button>' : "";
      return '<div class="tl-group tl-group-header"><button type="button" class="tl-group-collapse" data-tl-group-collapse="' +
        esc(grp.groupKey) + '" aria-expanded="' + !collapsed + '"><span aria-hidden="true">' + chevron +
        "</span></button> " + avatar + '<span class="tl-group-title">' + esc(grp.groupLabel) +
        '</span> <span class="tl-group-meta">' + n2 + (n2 === 1 ? " project" : " projects") +
        '</span> <span class="tl-group-summary">' + esc(grp.summary) + "</span>" + myWork + "</div>";
    }
    return "";
  }

  function timelineProjectRowsHTML(p, width, x, gridLines, contextPicId) {
    var pl = p.planning;
    var segs = segments(pl);
    var bars = segs.map(function (s) {
      var left = x(s.from.date), w = Math.max(6, x(s.to.date) - left);
      var cls = "seg-bar " + s.cls + (s.from.approx ? " approx-start" : "") + (s.to.approx && s.cls !== "live" ? " approx-end" : "");
      var tip = s.label + ": " + (s.from.raw || fmt(s.from.date, true)) + (s.cls === "live" ? "" : " to " + (s.to.raw || fmt(s.to.date, true)));
      return '<div class="' + cls + '" style="left:' + left + "px;width:" + w + 'px" data-tip="' + esc(tip) + '">' + (w > 60 ? esc(s.label) : "") + "</div>";
    }).join("");
    var endX = segs.length ? x(segs[segs.length - 1].cls === "live" ? segs[segs.length - 1].from.date : segs[segs.length - 1].to.date) : 0;
    var tags = "";
    var tagX = endX + (segs.length && segs[segs.length - 1].cls === "live" ? 150 : 8);
    if (pl.pilot === "yes") { tags += '<span class="tl-tag pilot" style="left:' + tagX + 'px">Pilot</span>'; tagX += 52; }
    var checks = checkDate(pl);
    unparsed(pl).forEach(function (u) { tags += '<span class="tl-tag text" style="left:' + tagX + 'px">' + esc(u) + "</span>"; tagX += 140; });
    var goMarker = "";
    if (pl.goLive && pl.goLive.date) {
      var gx = x(pl.goLive.date);
      var glTip = goLiveMarkerLabel(pl);
      var gDay = toDay(pl.goLive.date);
      goMarker = '<div class="tl-go-live-marker" data-tl-golive-day="' + gDay + '" style="left:' + gx + 'px" data-tip="' +
        esc(glTip) + '"><span>' + esc(glTip) + "</span></div>";
    }
    var extent = projectRowExtent(pl);
    var minDay = extent ? extent.min : "";
    var maxDay = extent ? extent.max : "";
    var checkMeta = checks.length
      ? ' <span class="tbc tl-check-date" data-tip="' + esc(checks.join(". ")) + '">Check date</span>' : "";
    var picCtx = ui.tlGroupBy === "pic" ? contextPicId : null;
    var meta = timelineRowPicHTML(p, picCtx) + " " + timelineStageBadgeHTML(p) + checkMeta;
    var nameRow = '<div class="tl-name" data-tl-project-id="' + esc(p.id) + '" data-tl-min-day="' + minDay +
      '" data-tl-max-day="' + maxDay + '"><div class="name">' + projectOpenBtn(p) +
      '</div><div class="meta">' + meta +
      '<button type="button" class="tl-edge-note" hidden data-tl-scroll-day="0" data-tl-project-id="' + esc(p.id) +
      '"></button></div></div>';
    var trackRow = '<div class="tl-track" data-tl-project-id="' + esc(p.id) + '" style="width:' + width + 'px">' +
      gridLines + bars + goMarker + tags + "</div>";
    return nameRow + trackRow;
  }

  function tlRange(rows) {
    var min = Infinity, max = -Infinity;
    rows.forEach(function (r) {
      ["start", "handshake", "uat", "goLive"].forEach(function (k) {
        var d = r.planning[k];
        if (d && d.date) { min = Math.min(min, toDay(d.date)); max = Math.max(max, toDay(d.date)); }
      });
    });
    var t = today();
    min = Math.min(min, t - 30);
    max = Math.max(max, t + 60) + 60;
    var a = fromDay(min).split("-"), b = fromDay(max).split("-");
    var start = toDay(a[0] + "-" + a[1] + "-01");
    var endMonth = new Date(Date.UTC(+b[0], +b[1], 1));
    return { start: start, end: Math.round(endMonth.getTime() / 86400000) };
  }

  function segments(pl) {
    var segs = [];
    var hs = pl.handshake && pl.handshake.date ? pl.handshake : null;
    var uat = pl.uat && pl.uat.date ? pl.uat : null;
    var gl = pl.goLive && pl.goLive.date ? pl.goLive : null;
    if (hs) {
      var devEnd = uat ? uat : (pl.devTimeDays ? { date: fromDay(toDay(hs.date) + pl.devTimeDays), approx: true } : null);
      if (!devEnd && gl) devEnd = gl;
      if (devEnd) segs.push({ cls: "dev", from: hs, to: devEnd, label: "Development" });
    }
    if (uat && gl) segs.push({ cls: "uat", from: uat, to: gl, label: "UAT" });
    if (gl) segs.push({ cls: "live", from: gl, to: { date: fromDay(toDay(gl.date) + 45) }, label: "Live" });
    // A date before the one it follows (a "check date" case) can't draw a segment
    return segs.filter(function (s) { return toDay(s.to.date) > toDay(s.from.date); });
  }

  // Check date (F06): a UAT or Go Live before the Start Date, usually a wrong year.
  // The Handshake isn't checked: in the Planning tab it often comes a few days before the start.
  function checkDate(pl) {
    if (!pl.start || !pl.start.date) return [];
    var s = toDay(pl.start.date);
    var out = [];
    [["uat", "UAT"], ["goLive", "Go Live"]].forEach(function (k) {
      var d = pl[k[0]];
      if (d && d.date && toDay(d.date) < s) out.push(k[1] + " " + fmt(d.date, true) + " is before the Start Date " + fmt(pl.start.date, true));
    });
    return out;
  }

  function unparsed(pl) {
    var out = [];
    [["handshake", "Handshake"], ["uat", "UAT"], ["goLive", "Go Live"]].forEach(function (k) {
      var d = pl[k[0]];
      if (d && d.raw && !d.date && !d.none) out.push(k[1] + ": “" + d.raw + "”");
    });
    return out;
  }

  function projectRowExtent(pl) {
    var segs = segments(pl);
    var min = Infinity;
    var max = -Infinity;
    segs.forEach(function (s) {
      min = Math.min(min, toDay(s.from.date));
      max = Math.max(max, toDay(s.to.date));
    });
    if (pl.goLive && pl.goLive.date) {
      var g = toDay(pl.goLive.date);
      min = Math.min(min, g);
      max = Math.max(max, g);
    }
    if (min === Infinity) return null;
    return { min: min, max: max };
  }

  function monthLabel(iso) {
    var p = iso.split("-");
    return MONTHS[+p[1] - 1];
  }

  function goLiveMarkerLabel(pl) {
    return goLiveChipLabel(pl);
  }

  function timelineEdgeNoteText(pl, side) {
    if (side === "left") {
      if (pl.goLive && pl.goLive.date) return "\u2039 Live since " + monthLabel(pl.goLive.date);
      var segsL = segments(pl);
      if (!segsL.length) return "";
      var lastEnd = segsL.reduce(function (best, s) {
        var d = toDay(s.to.date);
        return d > best ? d : best;
      }, -Infinity);
      return "\u2039 Ended " + monthLabel(fromDay(lastEnd));
    }
    if (side === "right") {
      var start = pl.handshake && pl.handshake.date ? pl.handshake.date
        : pl.start && pl.start.date ? pl.start.date : null;
      if (!start) {
        var segsR = segments(pl);
        if (segsR.length) start = segsR[0].from.date;
      }
      if (!start) return "";
      return "Starts " + monthLabel(start) + " \u203a";
    }
    return "";
  }

  function updateTimelineViewport() {
    var wrap = $(".tl-wrap");
    if (!wrap) return;
    var rangeStart = tlWire.rangeStart;
    var trackW = Math.max(0, wrap.clientWidth - TL_NAME_W);
    var viewStart = rangeStart + wrap.scrollLeft / PX_PER_DAY;
    var viewEnd = rangeStart + (wrap.scrollLeft + trackW) / PX_PER_DAY;

    $all(".tl-name[data-tl-min-day]").forEach(function (nameEl) {
      var minDay = +nameEl.getAttribute("data-tl-min-day");
      var maxDay = +nameEl.getAttribute("data-tl-max-day");
      var projectId = nameEl.getAttribute("data-tl-project-id");
      var pl = project(projectId) && project(projectId).planning;
      var noteBtn = nameEl.querySelector(".tl-edge-note");
      var track = nameEl.nextElementSibling;
      if (!track || !track.classList.contains("tl-track")) track = null;
      var marker = track && track.querySelector(".tl-go-live-marker");
      if (!noteBtn || !pl) return;

      var whollyLeft = maxDay < viewStart;
      var whollyRight = minDay > viewEnd;
      if (whollyLeft) {
        var txtL = timelineEdgeNoteText(pl, "left");
        if (txtL) {
          noteBtn.textContent = txtL;
          noteBtn.hidden = false;
          noteBtn.setAttribute("data-tl-scroll-day", String(minDay));
        } else noteBtn.hidden = true;
      } else if (whollyRight) {
        var txtR = timelineEdgeNoteText(pl, "right");
        if (txtR) {
          noteBtn.textContent = txtR;
          noteBtn.hidden = false;
          noteBtn.setAttribute("data-tl-scroll-day", String(maxDay));
        } else noteBtn.hidden = true;
      } else {
        noteBtn.hidden = true;
      }

      if (marker) {
        var gDay = +marker.getAttribute("data-tl-golive-day");
        if (gDay < viewStart || gDay > viewEnd) marker.classList.add("tl-off-view");
        else marker.classList.remove("tl-off-view");
      }
    });
  }

  function scheduleTimelineViewport() {
    if (tlWire.raf) return;
    tlWire.raf = requestAnimationFrame(function () {
      tlWire.raf = 0;
      updateTimelineViewport();
    });
  }

  function wireTimeline(rangeStart) {
    var wrap = $(".tl-wrap");
    if (!wrap) return;
    tlWire.rangeStart = rangeStart;
    if (tlWire.onScroll) {
      wrap.removeEventListener("scroll", tlWire.onScroll);
      window.removeEventListener("resize", tlWire.onResize);
    }
    tlWire.onScroll = scheduleTimelineViewport;
    tlWire.onResize = scheduleTimelineViewport;
    wrap.addEventListener("scroll", tlWire.onScroll);
    window.addEventListener("resize", tlWire.onResize);

    if (!wrap.dataset.tlEdgeClick) {
      wrap.dataset.tlEdgeClick = "1";
      wrap.addEventListener("click", function (e) {
        var btn = e.target.closest(".tl-edge-note");
        if (!btn || btn.hidden) return;
        var day = +btn.getAttribute("data-tl-scroll-day");
        var scrollX = (day - tlWire.rangeStart) * PX_PER_DAY - 80;
        wrap.scrollLeft = Math.max(0, Math.min(scrollX, wrap.scrollWidth - wrap.clientWidth));
        scheduleTimelineViewport();
      });
    }

    scheduleTimelineViewport();
  }

  function renderTimeline() {
    var withPlanning = S.projects.filter(function (p) { return p.planning; });
    var filtered = withPlanning.filter(function (p) { return !ui.tlPic || (p.pics || []).indexOf(ui.tlPic) !== -1; });
    var drawn = filtered.filter(function (p) { return segments(p.planning).length; });
    var noDates = filtered.filter(function (p) { return !segments(p.planning).length; })
      .concat(S.projects.filter(function (p) { return !p.planning && (!ui.tlPic || (p.pics || []).indexOf(ui.tlPic) !== -1); }));

    var range = tlRange(drawn.length ? drawn : withPlanning);
    var width = (range.end - range.start) * PX_PER_DAY;
    function x(iso) { return (toDay(iso) - range.start) * PX_PER_DAY; }

    // Month ticks
    var months = [];
    var d = new Date(range.start * 86400000);
    while (Math.round(d.getTime() / 86400000) < range.end) {
      var iso = d.toISOString().slice(0, 10);
      months.push({ iso: iso, label: MONTHS[d.getUTCMonth()] + (d.getUTCMonth() === 0 ? " " + d.getUTCFullYear() : "") });
      d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    }
    var gridLines = months.map(function (m) { return '<div class="tl-grid-line" style="left:' + x(m.iso) + 'px"></div>'; }).join("");

    var groupList = timelineProjectsForRender(drawn);

    var rows = [];
    rows.push('<div class="tl-axis"><div class="corner">Project</div><div class="months" style="width:' + width + 'px">' +
      months.map(function (m) { return '<div class="month" style="left:' + x(m.iso) + 'px">' + esc(m.label) + "</div>"; }).join("") +
      "</div></div>");

    groupList.forEach(function (grp) {
      if (grp.showHeader) rows.push(tlGroupHeaderHTML(grp));
      if (grp.showHeader && ui.collapsedTlGroups[grp.groupKey]) return;
      grp.projects.forEach(function (p) {
        rows.push(timelineProjectRowsHTML(p, width, x, gridLines, grp.picId || ""));
      });
    });

    var todayLine = '<div class="today" style="left:' + (TL_NAME_W + x(S.meta.today)) + 'px"><span>Today ' + esc(fmt(S.meta.today)) + "</span></div>";

    var picOpts = '<option value="">All PICs</option>' + people()
      .map(function (u) { return '<option value="' + esc(u.id) + '"' + (ui.tlPic === u.id ? " selected" : "") + ">" + esc(u.name) + "</option>"; }).join("");

    setHeader("Work", WORK_TAB_DESC.timeline, '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>');
    wireResetButton();
    $("#screen").innerHTML =
      '<div class="toolbar">' +
      '<span class="toolbar-label">Group by</span>' +
      '<div class="segmented" role="group" aria-label="Group by">' +
      '<button type="button" data-tl-group-by="quarter" aria-pressed="' + (ui.tlGroupBy === "quarter") + '">Quarter</button>' +
      '<button type="button" data-tl-group-by="pic" aria-pressed="' + (ui.tlGroupBy === "pic") + '">PIC</button>' +
      '<button type="button" data-tl-group-by="none" aria-pressed="' + (ui.tlGroupBy === "none") + '">None</button></div>' +
      '<label>PIC <select id="tl-pic">' + picOpts + "</select></label>" +
      '<div class="legend"><span><i class="l-dev"></i>Development</span><span><i class="l-uat"></i>UAT</span>' +
      '<span><i class="l-live"></i>Live</span><span><i class="l-approx"></i>Rough date, like “mid Jan”</span></div>' +
      "</div>" +
      '<p class="toolbar note" style="padding-top:0;margin:0">From the Planning tab, ' + esc(S.meta.planningRead || "") +
      ". Pilot has no dates in the Planning tab, so it shows as a label.</p>" +
      '<div class="tl-wrap"><div class="tl" style="width:' + (TL_NAME_W + width) + 'px">' + rows.join("") + todayLine + "</div></div>" +
      '<section class="nodates"><h2>No dates to draw (' + noDates.length + ")</h2><ul>" +
      noDates.map(function (p) {
        var why = p.planning ? unparsed(p.planning).join(", ") : "Not in Planning";
        return "<li>" + projectOpenBtn(p) + (why ? ' <span class="hint">' + esc(why) + "</span>" : "") + "</li>";
      }).join("") + "</ul></section>";

    $all("[data-tl-group-by]").forEach(function (b) {
      b.addEventListener("click", function () {
        ui.tlGroupBy = b.getAttribute("data-tl-group-by");
        render();
      });
    });
    $("#tl-pic").addEventListener("change", function (e) { ui.tlPic = e.target.value; render(); });
    $all("[data-tl-group-collapse]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-tl-group-collapse");
        if (ui.collapsedTlGroups[key]) delete ui.collapsedTlGroups[key];
        else ui.collapsedTlGroups[key] = true;
        render();
      });
    });
    $all("[data-tl-my-work]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        ui.myWorkDev = btn.getAttribute("data-tl-my-work");
        navigate("#/work/my-work");
      });
    });

    // Per-row edge notes read scrollLeft; open near today, then wireTimeline (D51).
    var wrap = $(".tl-wrap");
    wrap.scrollLeft = Math.max(0, x(S.meta.today) - 200);
    wireTimeline(range.start);
    requestAnimationFrame(function () {
      requestAnimationFrame(scheduleTimelineViewport);
    });
  }

  function firstDay(pl) {
    var ds = ["handshake", "uat", "goLive"].map(function (k) { return pl[k] && pl[k].date ? toDay(pl[k].date) : Infinity; });
    return Math.min.apply(null, ds);
  }
  // The Planning tab writes quarters of the current financial year as "Q1" to "Q4",
  // and later years as "FY2028". Anything else, "No quarter" included, sorts last.
  function quarterSort(a, b) {
    function key(q) {
      var m = /^Q([1-4])$/i.exec(q);
      if (m) return +m[1];
      m = /^FY\s*(\d{4})$/i.exec(q);
      if (m) return +m[1];
      return 1e6;
    }
    return key(a) - key(b);
  }

  // ---------- Jira sync (mockup demo, F04, D40) ----------

  function logJira(c, text, opts) {
    c.activity = c.activity || [];
    var entry = { when: S.meta.today, who: "jira", text: text };
    if (opts) {
      if (opts.from != null) entry.from = opts.from;
      if (opts.to != null) entry.to = opts.to;
    }
    c.activity.unshift(entry);
  }

  function applyJiraPickupRules(c, nextStatus) {
    if (nextStatus === "KIV" || nextStatus === "Backlog" || nextStatus === "Dropped") c.pickedUp = false;
    if (JIRA_STATUS_STAGE[nextStatus] === "Working on") c.pickedUp = true;
  }

  function applyJiraStageFromStatus(c) {
    var stage = JIRA_STATUS_STAGE[c.jiraStatus];
    if (!stage || stage === c.stage) return null;
    var from = c.stage;
    c.stage = stage;
    c.enteredStage = S.meta.today;
    return { from: from, to: stage };
  }

  function applyJiraStatus(c, nextStatus, label) {
    if (c.kind !== "ticket") return;
    c.jiraStatus = nextStatus;
    c.jiraUpdated = S.meta.today;
    if (nextStatus === "Dropped" && !c.closedAt) c.closedAt = S.meta.today;
    applyJiraPickupRules(c, nextStatus);
    var move = applyJiraStageFromStatus(c);
    var logOpts = move ? { from: move.from, to: move.to } : null;
    logJira(c, label || ("Status → " + nextStatus), logOpts);
  }

  function applyJiraComment(c, comment, label) {
    if (c.kind !== "ticket" || !comment || !comment.id) return;
    if (!c.jira) c.jira = { description: "", comments: [], ownerLastReadAt: null };
    c.jira.comments = c.jira.comments || [];
    if (c.jira.comments.some(function (m) { return m.id === comment.id; })) return;
    c.jira.comments.push(comment);
    c.jiraUpdated = S.meta.today;
    logJira(c, label || "New Jira comment");
  }

  function simulateJiraSync() {
    var demo = S.meta && S.meta.jiraSyncDemo;
    var steps = demo && demo.steps;
    if (!steps || !steps.length) {
      toast("No Jira sync demo steps in the sample data.");
      return;
    }
    var step = steps[ui.jiraSyncStep % steps.length];
    var c = card(step.cardId);
    if (!c || c.kind !== "ticket") {
      toast("Sync demo ticket isn’t in the mockup data.");
      return;
    }
    if (step.comment) applyJiraComment(c, step.comment, step.label);
    else if (step.jiraStatus) applyJiraStatus(c, step.jiraStatus, step.label);
    else {
      toast("Sync demo step has nothing to apply.");
      return;
    }
    ui.jiraSyncStep++;
    ui.jiraSyncMockMinutes += 1;
    var mins = 10 * 60 + 32 + ui.jiraSyncMockMinutes;
    ui.jiraLastSyncedAt = (Math.floor(mins / 60) < 10 ? "0" : "") + Math.floor(mins / 60) + ":" +
      (mins % 60 < 10 ? "0" : "") + (mins % 60);
    if (ui.drawerCardId === c.id) closePanel();
    toast(step.label);
    render();
  }

  // ---------- Tickets queue (F05) ----------

  // Queue section from Jira status (F05, D30). Recent closedAt before Picked up.
  function ticketQueueSection(c) {
    if (c.kind !== "ticket") return null;
    if (!c.systemId) return "unlinked";
    if (c.closedAt) return isRecentlyClosedTicket(c) ? "closed" : null;
    if (c.jiraStatus === "Dropped") return isRecentlyClosedTicket(c) ? "closed" : null;
    if (c.pickedUp) return "picked";
    if (c.jiraStatus === "KIV") return "waiting";
    if (c.jiraStatus === "Backlog") return "new";
    return "waiting";
  }

  function ticketSectionLabel(c) {
    var sec = ticketQueueSection(c);
    return sec || "";
  }

  function ticketRowHTML(c, opts) {
    opts = opts || {};
    var sys = c.systemId && system(c.systemId) ? system(c.systemId).name : "Unlinked";
    var urg = c.urgent ? '<span class="badge urgent">' + icon("alert") + " Urgent</span>" : "";
    var key = jiraKeyLineHtml(c);
    var cells = "<td>" + esc(c.title) + " " + urg + "</td><td>" + key + "</td><td>" + esc(sys) + "</td>";
    if (opts.showSection) cells += "<td>" + esc(ticketSectionLabel(c)) + "</td>";
    if (opts.showOwner) cells += "<td>" + esc(ticketDisplayOwner(c)) + "</td>";
    cells += "<td>" + esc(c.stage) + "</td><td>" + esc(ticketQueueAgeLabel(c)) + "</td>";
    return "<tr class=\"dt-row-click\" data-card=\"" + esc(c.id) + "\">" + cells + "</tr>";
  }

  function buildTicketTableRows(list, filt) {
    var showSection = filt === "all";
    var showOwner = filt !== "picked";
    var stageIdx = function (st) { var i = STAGES.indexOf(st); return i < 0 ? 99 : i; };
  var sorted = list.slice();
    if (filt === "picked") {
      sorted.sort(function (a, b) {
        var ao = a.owner || "\uffff";
        var bo = b.owner || "\uffff";
        if (ao !== bo) return ao < bo ? -1 : 1;
        var sd = stageIdx(a.stage) - stageIdx(b.stage);
        if (sd) return sd;
        return ageDays(b) - ageDays(a);
      });
      var html = "";
      var curOwner = "\0";
      sorted.forEach(function (c) {
        var ok = c.owner || "\uffff";
        if (ok !== curOwner) {
          curOwner = ok;
          var label = c.owner ? userName(c.owner) : "Unassigned";
          var ini = c.owner ? esc(user(c.owner).initials) : "—";
          var cnt = sorted.filter(function (x) { return (x.owner || "\uffff") === ok; }).length;
          html += "<tr class=\"dt-group-row\"><td colspan=\"5\"><span class=\"who\"><span>" + ini +
            "</span></span> " + esc(label) + " <span class=\"hint\">(" + cnt + ")</span></td></tr>";
        }
        html += ticketRowHTML(c, { showSection: false, showOwner: false });
      });
      return { html: html, showSection: false, showOwner: false, colspan: 5 };
    }
    sorted.sort(function (a, b) {
      var secA = ticketQueueSection(a) || "zzz";
      var secB = ticketQueueSection(b) || "zzz";
      if (secA !== secB) return secA < secB ? -1 : 1;
      return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
    });
    var colspan = 3 + (showSection ? 1 : 0) + (showOwner ? 1 : 0) + 2;
    return {
      html: sorted.map(function (c) {
        return ticketRowHTML(c, { showSection: showSection, showOwner: showOwner });
      }).join(""),
      showSection: showSection,
      showOwner: showOwner,
      colspan: colspan
    };
  }

  function openSystemPanel(id) {
    var s = system(id);
    if (!s) return;
    ui.drawerSystemId = id;
    ui.drawerCardId = "";
    var p = s.projectId ? project(s.projectId) : null;
    var devOpts = people().map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === s.ownerId ? " selected" : "") + ">" + esc(u.name) + "</option>";
    }).join("");
    var backupOpts = '<option value="">None</option>' + people().map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === s.backupOwnerId ? " selected" : "") + ">" + esc(u.name) + "</option>";
    }).join("");
    var projLine = p
      ? '<div class="field"><span>Linked project</span><div class="ro">' + projectOpenBtn(p) + "</div></div>"
      : '<div class="field"><span>Linked project</span><div class="ro hint">No linked project</div></div>';
    var picLine = p && p.pics && p.pics.length
      ? '<div class="field"><span>Project PIC(s)</span><div class="ro hint">' + esc(picNames(p)) + " (read-only)</div></div>"
      : "";
    var logHtml = (s.changeLog || []).length
      ? "<ul class=\"activity\">" + s.changeLog.map(function (e) {
        return "<li><time>" + esc(fmt(e.when)) + "</time> " + esc(e.text) + "</li>";
      }).join("") + "</ul>"
      : '<p class="hint">No changes logged yet.</p>';
    openPanel({
      title: "System",
      subtitle: s.name,
      body:
        '<label class="field"><span>Name</span><input type="text" id="sys-name" value="' + esc(s.name) + '" required></label>' +
        '<label class="field"><span>Owner</span><select id="sys-owner">' + devOpts + "</select></label>" +
        '<label class="field"><span>Backup owner</span><select id="sys-backup">' + backupOpts + "</select></label>" +
        projLine + picLine +
        '<div class="field"><span>Activity</span>' + logHtml + "</div>",
      footer: '<button type="button" class="btn btn-primary" id="sys-save">Save</button>',
      wire: function () {
        $("#sys-save").addEventListener("click", function () {
          var nameEl = $("#sys-name");
          var name = nameEl && nameEl.value.trim();
          if (!name) { toast("System name is required.", "warn"); return; }
          if (systemNameTaken(name, s.id)) { toast("Another system already uses that name.", "warn"); return; }
          var ownerId = $("#sys-owner").value;
          var backupOwnerId = $("#sys-backup").value || null;
          var who = userName(ui.viewer);
          if (name !== s.name) {
            var old = s.name;
            s.name = name;
            logSystem(s, who + " renamed " + old + " to " + name);
          }
          if (ownerId !== s.ownerId) {
            var prevOwner = s.ownerId;
            s.ownerId = ownerId;
            logSystem(s, who + " changed owner from " + (prevOwner ? userName(prevOwner) : "none") + " to " + userName(ownerId));
          }
          if (backupOwnerId !== s.backupOwnerId) {
            logSystem(s, who + " changed backup owner to " + (backupOwnerId ? userName(backupOwnerId) : "none"));
            s.backupOwnerId = backupOwnerId;
          }
          toast("System saved.");
          render();
          openSystemPanel(s.id);
        });
      }
    });
  }

  function renderTickets() {
    setHeader("Work", WORK_TAB_DESC.tickets, jiraSyncHeaderActions());
    wireResetButton();
    var tickets = S.cards.filter(function (c) { return c.kind === "ticket"; });
    var buckets = { new: [], waiting: [], picked: [], closed: [], unlinked: [] };
    tickets.forEach(function (c) {
      var s = ticketQueueSection(c);
      if (s && buckets[s]) buckets[s].push(c);
    });
    var filt = ui.ticketFilter || "all";
    // Section option counts are global; table body respects section + system + owner filters (F05).
    var shown = tickets.filter(function (c) {
      if (!ticketPassesToolbarFilters(c)) return false;
      var sec = ticketQueueSection(c);
      if (!sec) return false;
      if (filt === "all") return true;
      return sec === filt;
    });
    var sectionOpts = [
      ["all", "All sections"],
      ["new", "New (" + buckets.new.length + ")"],
      ["waiting", "Waiting (" + buckets.waiting.length + ")"],
      ["picked", "Picked up (" + buckets.picked.length + ")"],
      ["closed", "Recently closed (" + buckets.closed.length + ")"],
      ["unlinked", "Unlinked (" + buckets.unlinked.length + ")"]
    ].map(function (pair) {
      return '<option value="' + pair[0] + '"' + (filt === pair[0] ? " selected" : "") + ">" + esc(pair[1]) + "</option>";
    }).join("");
    var sysFilt = ui.ticketSystemFilter || "";
    var sysOpts = '<option value="">All systems</option><option value="__unlinked__"' +
      (sysFilt === "__unlinked__" ? " selected" : "") + ">Unlinked</option>" +
      (S.systems || []).map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (sysFilt === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>";
      }).join("");
    var ownFilt = ui.ticketOwnerFilter || "";
    var ownOpts = '<option value="">All owners</option><option value="__unassigned__"' +
      (ownFilt === "__unassigned__" ? " selected" : "") + ">Unassigned</option>" +
      people().map(function (u) {
        return '<option value="' + esc(u.id) + '"' + (ownFilt === u.id ? " selected" : "") + ">" + esc(u.name) + "</option>";
      }).join("");
    var built = buildTicketTableRows(shown, filt);
    var ticketRows = built.html;
    if (!ticketRows) {
      ticketRows = '<tr><td colspan="' + built.colspan + '" class="hint">None in the sample data for this filter.</td></tr>';
    }
    var head = "<th>Title</th><th>Key</th><th>System</th>";
    if (built.showSection) head += "<th>Section</th>";
    if (built.showOwner) head += "<th>Owner</th>";
    head += "<th>Stage</th><th>Age</th>";
    var systemRows = (S.systems || []).map(function (s) {
      return "<tr class=\"dt-row-click\" data-system=\"" + esc(s.id) + "\"><td>" + esc(s.name) + "</td><td>" +
        esc(systemOwnerName(s)) + "</td><td>" + esc(systemBackupName(s)) + "</td><td><span class=\"hint\">Edit</span></td></tr>";
    }).join("");
    $("#screen").innerHTML =
      '<p class="note" style="padding:12px 16px 0;margin:0">Use Sync now for sample Jira steps. Real sync is explained out loud in the review.</p>' +
      '<div class="dt-wrap"><div class="dt-toolbar">' +
      '<label>Section <select id="ticket-filter">' + sectionOpts + "</select></label>" +
      '<label>System <select id="ticket-sys-filter">' + sysOpts + "</select></label>" +
      '<label>Owner <select id="ticket-own-filter">' + ownOpts + "</select></label></div>" +
      '<table class="data-table"><thead><tr>' + head + "</tr></thead><tbody>" +
      ticketRows + "</tbody></table></div>" +
      '<div class="dt-wrap"><div class="dt-toolbar"><strong>Systems</strong></div>' +
      '<table class="data-table"><thead><tr><th>Name</th><th>Owner</th><th>Backup</th><th></th></tr></thead><tbody>' +
      systemRows + "</tbody></table></div>";
    $("#ticket-filter").addEventListener("change", function (e) {
      ui.ticketFilter = e.target.value;
      render();
    });
    $("#ticket-sys-filter").addEventListener("change", function (e) {
      ui.ticketSystemFilter = e.target.value;
      render();
    });
    $("#ticket-own-filter").addEventListener("change", function (e) {
      ui.ticketOwnerFilter = e.target.value;
      render();
    });
  }

  // ---------- Project page (F16) ----------

  function openProject(id, fromScreen) {
    if (!project(id)) {
      toast("That project isn’t in the mockup data.");
      if (ui.screen === "project") closeProject();
      return;
    }
    if (TOP_NAV_SCREENS.indexOf(fromScreen) !== -1) ui.projectReturn = fromScreen;
    closePanel();
    navigate("#/work/project/" + id);
  }

  function closeProject() {
    navigate(hashForScreen(ui.projectReturn || "board"));
  }

  function projectPageStripHTML(p) {
    var pl = p.planning || {};
    var typeLbl = !p.notInPlanning && projectType(p)
      ? '<span class="project-strip-type">' + esc(projectType(p)) + "</span>" : "";
    var pilot = pilotFlag(p);
    var pilotLbl = "";
    if (pilot === "yes") pilotLbl = '<span class="tl-tag pilot project-strip-pilot">Pilot</span>';
    else if (pilot === "unknown" && p.planning) pilotLbl = '<span class="pilot-note">Pilot unknown</span>';
    var flags = p.notInPlanning ? ' <span class="tbc" style="border-style:solid">Not in Planning</span>' : "";
    var checks = checkDate(pl);
    var checkMeta = checks.length
      ? ' <span class="tbc tl-check-date" data-tip="' + esc(checks.join(". ")) + '">Check date</span>' : "";
    var line = projectPicChipsHTML(p) + typeLbl +
      '<span class="rowhead-stage">' + esc(p.stage) + "</span>" + pilotLbl + flags + checkMeta +
      '<button type="button" class="btn btn-ghost btn-sm project-menu-btn" data-project-menu-btn="' + esc(p.id) + '">Project menu</button>';
    return rowheadBandHTML(line, "project-page-strip");
  }

  function planningDateWritten(d) {
    if (!d) return "—";
    if (d.none) return "—";
    return d.raw != null && d.raw !== "" ? d.raw : "—";
  }

  function planningDateReadAs(d) {
    if (!d) return "—";
    if (d.none) return "—";
    if (d.raw && !d.date) return "Not on the Timeline";
    if (d.date) return stripDateLabel(d.date, !!d.approx);
    return "—";
  }

  function planningFieldCheckChip(pl, field) {
    var checks = checkDate(pl);
    if (!checks.length) return "";
    var label = field === "uat" ? "UAT" : field === "goLive" ? "Go Live" : "";
    if (!label) return "";
    if (!checks.some(function (msg) { return msg.indexOf(label) === 0; })) return "";
    return ' <span class="tbc tl-check-date">Check date</span>';
  }

  function planningFieldRowsHTML(p) {
    var pl = p.planning;
    if (!pl) return '<p class="hint">No Planning row in the mockup data.</p>';
    var rows = [];
    function row(field, written, read, chip) {
      rows.push("<tr><th scope=\"row\">" + esc(field) + "</th><td>" + written + "</td><td>" + read + chip + "</td></tr>");
    }
    row("Start", esc(planningDateWritten(pl.start)), esc(planningDateReadAs(pl.start)), "");
    row("Handshake", esc(planningDateWritten(pl.handshake)), esc(planningDateReadAs(pl.handshake)), "");
    var devW = pl.devTimeDays != null ? String(pl.devTimeDays) + " days" : "—";
    row("Dev time", esc(devW), esc(devW), "");
    row("UAT", esc(planningDateWritten(pl.uat)), esc(planningDateReadAs(pl.uat)), planningFieldCheckChip(pl, "uat"));
    row("Go Live", esc(planningDateWritten(pl.goLive)), esc(planningDateReadAs(pl.goLive)), planningFieldCheckChip(pl, "goLive"));
    row("Quarter", esc(planningCellDisplay(pl.quarter)), esc(planningCellDisplay(pl.quarter)), "");
    row("Pilot", esc(planningCellDisplay(pl.pilot)), esc(planningCellDisplay(pl.pilot)), "");
  if (!p.notInPlanning) {
      row("Type", esc(planningCellDisplay(pl.type)), esc(planningCellDisplay(projectType(p))), "");
      row("Dept", esc(planningCellDisplay(pl.dept)), esc(planningCellDisplay(pl.dept)), "");
      row("Scale", esc(planningCellDisplay(pl.scale)), esc(planningCellDisplay(pl.scale)), "");
      var remCell = pl.remark ? '<span class="planning-remark">' + esc(pl.remark) + "</span>" : "—";
      rows.push("<tr><th scope=\"row\">Remark</th><td class=\"planning-remark\">" + remCell +
        "</td><td class=\"planning-remark\">" + remCell + "</td></tr>");
    }
    return '<table class="data-table planning-fields"><thead><tr><th>Field</th><th>As written</th><th>Read as</th></tr></thead><tbody>' +
      rows.join("") + "</tbody></table>";
  }

  function projectPlanningBarHTML(p) {
    var pl = p.planning;
    if (!pl) return "";
    var extent = projectRowExtent(pl);
    if (!extent) return "";
    var segs = segments(pl);
    var span = Math.max(1, extent.max - extent.min);
    function xPct(iso) { return ((toDay(iso) - extent.min) / span) * 100; }
    var bars = segs.map(function (s) {
      var left = xPct(s.from.date);
      var w = Math.max(2, xPct(s.to.date) - left);
      var cls = "seg-bar " + s.cls + (s.from.approx ? " approx-start" : "") + (s.to.approx && s.cls !== "live" ? " approx-end" : "");
      var tip = s.label + ": " + (s.from.raw || fmt(s.from.date, true));
      return '<div class="' + cls + '" style="left:' + left + "%;width:" + w + '%" data-tip="' + esc(tip) + '"></div>';
    }).join("");
    var goMarker = "";
    if (pl.goLive && pl.goLive.date) {
      var gx = xPct(pl.goLive.date);
      var glTip = goLiveMarkerLabel(pl);
      goMarker = '<div class="tl-go-live-marker" style="left:' + gx + '%" data-tip="' + esc(glTip) + '"><span>' +
        esc(glTip) + "</span></div>";
    }
    return '<div class="project-planning-bar"><div class="tl-track project-planning-track">' + bars + goMarker + "</div></div>";
  }

  function projectTaskAgeLabel(c, p) {
    if (c.stage === "Live") {
      if (c.date && c.date.value) return fmt(c.date.value);
      var gl = p.planning && p.planning.goLive;
      if (gl && gl.date) return stripDateLabel(gl.date, !!gl.approx);
    }
    return ageDays(c) + "d in stage";
  }

  function projectTasksTableHTML(p) {
    var tasks = S.cards.filter(function (c) { return c.kind === "task" && c.projectId === p.id; });
    if (!tasks.length) return '<p class="hint">No task cards for this project.</p>';
    var html = "";
    STAGES.forEach(function (st) {
      var inStage = tasks.filter(function (c) { return c.stage === st; });
      if (!inStage.length) return;
      if (st === "Live") inStage.sort(function (a, b) { return toDay(b.enteredStage) - toDay(a.enteredStage); });
      var body = '<tr class="dt-group-row"><td colspan="3">' + esc(st) + ' <span class="hint">(' + inStage.length + ")</span></td></tr>" +
        inStage.map(function (c) {
          return '<tr class="dt-row-click" data-card="' + esc(c.id) + '"><td>' + esc(c.title) + "</td><td>" +
            esc(userName(c.owner)) + "</td><td>" + esc(projectTaskAgeLabel(c, p)) + "</td></tr>";
        }).join("");
      if (st === "Live") {
        html += '<details class="project-stage-fold"><summary>Live (' + inStage.length + ")</summary>" +
          '<table class="data-table"><tbody>' + body + "</tbody></table></details>";
      } else {
        html += '<table class="data-table"><tbody>' + body + "</tbody></table>";
      }
    });
    return html;
  }

  function projectLinkedTicketsHTML(p) {
    var sysIds = (S.systems || []).filter(function (s) { return s.projectId === p.id; }).map(function (s) { return s.id; });
    if (!sysIds.length) return '<p class="hint">No system linked yet.</p>';
    var linked = S.cards.filter(function (c) {
      return c.kind === "ticket" && c.systemId && sysIds.indexOf(c.systemId) !== -1;
    });
    if (!linked.length) return '<p class="hint">No linked tickets in the mockup data.</p>';
    var open = linked.filter(function (c) { return !c.closedAt; });
    var closed = linked.filter(function (c) { return c.closedAt; });
    open.sort(function (a, b) { return (a.jiraKey || a.title).localeCompare(b.jiraKey || b.title); });
    closed.sort(function (a, b) { return toDay(b.closedAt) - toDay(a.closedAt); });
    var openRows = open.map(function (c) {
      var key = c.jiraKey ? jiraKeyLineHtml(c) : "—";
      return '<tr class="dt-row-click" data-card="' + esc(c.id) + '"><td>' + key + "</td><td>" + esc(c.title) +
        "</td><td>" + esc(c.jiraStatus) + "</td><td>" + esc(ticketDisplayOwner(c)) + "</td><td>" +
        esc(ticketQueueAgeLabel(c)) + "</td></tr>";
    }).join("");
    var openTbl = open.length
      ? '<table class="data-table"><thead><tr><th>Key</th><th>Title</th><th>Jira status</th><th>Owner</th><th>Age</th></tr></thead><tbody>' +
        openRows + "</tbody></table>"
      : '<p class="hint">No open linked tickets.</p>';
    var closedRows = closed.map(function (c) {
      var key = c.jiraKey ? jiraKeyLineHtml(c) : "—";
      return '<tr class="dt-row-click" data-card="' + esc(c.id) + '"><td>' + key + "</td><td>" +
        esc(c.title) + "</td><td>" + esc(fmt(c.closedAt)) + "</td></tr>";
    }).join("");
    var closedBlk = closed.length
      ? '<details class="project-stage-fold"><summary>Closed (' + closed.length + ")</summary>" +
        '<table class="data-table"><thead><tr><th>Key</th><th>Title</th><th>Closed</th></tr></thead><tbody>' +
        closedRows + "</tbody></table></details>"
      : "";
    return openTbl + closedBlk;
  }

  function wireProjectPageStrip(p, root) {
    wireProjectControls(root);
    $all("[data-project-menu-btn]", root).forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        showProjectMenu(btn, p, { omitProjectPage: true });
      });
    });
  }

  function renderProject() {
    var p = project(ui.projectId);
    if (!p) {
      toast("That project isn’t in the mockup data.");
      ui.projectId = "";
      ui.screen = ui.projectReturn || "board";
      render();
      return;
    }
    var history = (p.changeLog || []);
    var historyHtml = history.length
      ? "<ul class=\"project-history\">" + history.map(function (e) {
        return "<li><small>" + esc(fmt(e.when, true)) + " · " + esc(userName(e.who)) + "</small> " +
          esc(e.text) + "</li>";
      }).join("") + "</ul>"
      : '<p class="hint">No changes logged yet.</p>';
    var checklistHtml = "";
    if (p.doneChecklist && p.doneChecklist.items) {
      checklistHtml = "<ul>" + p.doneChecklist.items.map(function (it) {
        return "<li>" + (it.checked ? "✓" : "○") + " " + esc(it.label) +
          (it.detail ? " — " + esc(it.detail) : "") +
          (it.checked && it.when ? " <small>(" + esc(userName(it.who)) + ", " + esc(fmt(it.when)) + ")</small>" : "") +
          "</li>";
      }).join("") + "</ul>";
    } else if (p.stage === "Completed") {
      checklistHtml = '<p class="hint">No checklist saved.</p>';
    }

    setHeader(p.name, "Project page (F16)",
      '<button type="button" class="btn btn-ghost btn-icon" id="project-back" data-tip="Back to Work">' + icon("arrow-left") + "</button>" +
      '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>');
    wireResetButton();
    var pl = p.planning;
    var planningBody = '<p class="hint">No Planning row in the mockup data.</p>';
    if (pl) {
      var hasBar = !!projectRowExtent(pl);
      planningBody = (hasBar ? "" : '<p class="hint">No dates in Planning yet.</p>') +
        planningFieldRowsHTML(p) + (hasBar ? projectPlanningBarHTML(p) : "");
    }
    var danger = "";
    if (p.notInPlanning) {
      danger = '<section class="settings-card danger-zone"><h2>Danger zone</h2><p class="hint">Delete removes the project and its task cards from the mockup. Tickets return to the unlinked queue.</p>' +
        '<button type="button" class="btn btn-ghost" id="project-delete">' + icon("trash") + " Delete project</button></section>";
    }
    $("#screen").innerHTML =
      '<div class="project-page">' +
      projectPageStripHTML(p) +
      '<section class="settings-card"><h2>Planning dates</h2>' + planningBody + "</section>" +
      '<section class="settings-card"><h2>All tasks</h2>' + projectTasksTableHTML(p) + "</section>" +
      '<section class="settings-card"><h2>Linked tickets</h2>' + projectLinkedTicketsHTML(p) + "</section>" +
      '<section class="settings-card"><h2>Project history</h2>' + historyHtml + "</section>" +
      (p.doneChecklist || p.stage === "Completed"
        ? '<section class="settings-card"><h2>Done checklist</h2>' + checklistHtml + "</section>"
        : '<section class="settings-card project-stub"><h2>Done checklist</h2><p class="hint">Shows here after completion (F07).</p></section>') +
      danger + "</div>";

    $("#project-back").addEventListener("click", closeProject);
    var pd = $("#project-delete");
    if (pd) pd.addEventListener("click", function () { confirmDeleteProject(p); });
    wireProjectPageStrip(p, $(".project-page"));
  }

  // ---------- My work (F15) ----------

  function myWorkGridHTML(cards, gridId, gridOpts) {
    gridOpts = gridOpts || {};
    var html = ['<div class="my-work-board board" data-mw-grid="' + esc(gridId) + '">'];
    var st;
    for (var i = 0; i < STAGES.length; i++) {
      st = STAGES[i];
      html.push('<div class="colhead"><span>' + esc(st) + "</span></div>");
    }
    for (i = 0; i < STAGES.length; i++) {
      st = STAGES[i];
      var inCol = cards.filter(function (c) { return c.stage === st; });
      var body;
      var cardOpts = gridOpts.cardOpts || { showWhere: true };
      if (st === "To do" && gridOpts.todoReorder) {
        body = todoCellInner(inCol, cardOpts, true);
      } else {
        inCol = sortMyWorkColumn(inCol, st);
        body = inCol.map(function (c) { return cardHTML(c, cardOpts); }).join("");
      }
      html.push('<div class="cell" data-mw-grid="' + esc(gridId) + '" data-stage="' + esc(st) + '">' + body + "</div>");
    }
    html.push("</div>");
    return html.join("");
  }

  function renderMyWork() {
    var subject = myWorkSubject();
    var owned = cardsOwnedByMyWork(subject);
    var helping = cardsHelpingMyWork(subject);
    var n = wipCount(subject);
    var devOpts = people().map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (subject === u.id ? " selected" : "") + ">" +
        esc(u.name) + (u.role === "lead" ? " (Lead)" : "") + "</option>";
    }).join("");
    var reorderHint = subject !== ui.viewer
      ? '<p class="hint my-work-readonly">Viewing ' + esc(userName(subject)) +
        "'s list. To-do order changes only when Viewing as matches this dev.</p>"
      : "";
    var todoReorder = subject === ui.viewer;
    setHeader("Work", WORK_TAB_DESC["my-work"], '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>');
    wireResetButton();
    $("#screen").innerHTML =
      '<div class="toolbar my-work-toolbar">' +
      '<label>Show list for <select id="my-work-dev">' + devOpts + "</select></label>" +
      '<span class="counter ' + counterClass(n) + '" data-tip="Working on, against the soft limit">' +
      n + "/" + S.settings.wipLimit + '</span>' +
      '<span class="hint">Includes picked-up tickets in Working on</span></div>' +
      reorderHint +
      '<div class="my-work-wrap">' + myWorkGridHTML(owned, "owned", {
        todoReorder: todoReorder,
        cardOpts: { showWhere: true }
      }) + "</div>" +
      '<section class="my-work-helpers"><h2>Helpers</h2>' +
      (helping.length ? "" : '<p class="hint">No cards you help on in the sample data.</p>') +
      myWorkGridHTML(helping, "helpers", {
        todoReorder: false,
        cardOpts: { showWhere: true, helperCard: true }
      }) +
      "</section>";
    wireMyWork();
  }

  function wireMyWork() {
    var root = $("#screen");
    $("#my-work-dev").addEventListener("change", function (e) {
      ui.myWorkDev = e.target.value;
      render();
    });
    wireTodoInserts(root, { requireMyWorkSubject: true });
    wireMyWorkStageDrop(root);
    $all(".my-work-board .card", root).forEach(function (el) {
      el.addEventListener("click", function (e) {
        if (e.target.closest(".key[data-jira-key]")) return;
        openCard(el.dataset.card);
      });
      el.addEventListener("dragstart", function (e) {
        ui.dragId = el.dataset.card;
        el.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", ui.dragId);
      });
      el.addEventListener("dragend", function () {
        el.classList.remove("dragging");
        ui.dragId = null;
        $all(".cell, .todo-insert", root).forEach(function (node) {
          node.classList.remove("drop-ok", "drop-no", "todo-insert-active");
        });
      });
    });
  }

  // ---------- Standup view (F11) ----------

  // Tasks and picked-up tickets follow task rules; unpicked tickets only if urgent (D27, F11).
  function standupTaskLike(c) {
    if (c.kind === "task") return true;
    return c.kind === "ticket" && !!c.pickedUp;
  }

  function standupUrgentRow(c) {
    if (!c.urgent) return false;
    if (c.kind === "ticket") return ticketOpen(c);
    return true;
  }

  function standupOwnerMatchesFilter(c) {
    if (!ui.standupDevFilter) return true;
    return c.owner === ui.standupDevFilter;
  }

  function standupSnapshotCards() {
    return S.cards.filter(function (c) {
      if (!standupTaskLike(c)) return false;
      return standupOwnerMatchesFilter(c);
    });
  }

  function standupCardPlace(c) {
    var p = project(c.projectId);
    var sys = system(c.systemId);
    return p ? p.name : sys ? sys.name : c.kind === "ticket" ? "No system yet" : "No project";
  }

  function standupCardInitials(c) {
    if (c.owner && user(c.owner)) return user(c.owner).initials;
    return "?";
  }

  function standupStripRow(opts) {
    var sevCls = opts.sevCls || "sev-amber";
    var ctx = opts.context ? '<span class="strip-context">' + esc(opts.context) + "</span>" : "";
    var badge = opts.badge ? " " + opts.badge : "";
    var titleLine = '<div class="strip-title-line"><span class="strip-title-inline">' + esc(opts.title) + badge + "</span>";
    if (opts.projectName) {
      titleLine += '<span class="strip-project-inline"> · ' + esc(opts.projectName) + "</span>";
    }
    titleLine += "</div>";
    var attrs = ' data-attention-action="card" data-card-id="' + esc(opts.cardId) + '"';
    return '<li class="strip-row">' +
      '<span class="strip-initials" data-tip="Owner">' + esc(opts.initials) + "</span>" +
      '<div class="strip-body">' + titleLine +
      '<div class="strip-detail"><span class="strip-problem ' + sevCls + '">' + esc(opts.problem) + "</span> " +
      ctx + "</div></div>" +
      '<button type="button" class="strip-action ' + sevCls + '"' + attrs + ">Open card</button></li>";
  }

  function urgentFlagInfo(c) {
    var acts = c.activity || [];
    var i;
    for (i = 0; i < acts.length; i++) {
      if (/ticked Urgent/i.test(acts[i].text)) return acts[i];
    }
    return null;
  }

  function standupCardBadgeHTML(c) {
    if (c.urgent) return '<span class="badge urgent">Urgent</span>';
    if (c.kind === "ticket") return '<span class="badge ticket">Ticket</span>';
    return "";
  }

  function standupActivitySince(c, sinceDay) {
    return (c.activity || []).filter(function (e) {
      return toDay(e.when) >= sinceDay;
    });
  }

  var MOVE_RE = /moved it from (.+) to (.+)/;

  function standupByDevDigest() {
    var sinceDay = effectiveStandupSinceDay();
    var byDev = {};
    function ensure(uid) {
      if (!byDev[uid]) byDev[uid] = { moves: [], newCards: [], wentLive: [] };
    }
    S.cards.forEach(function (c) {
      if (!standupTaskLike(c) || !c.owner) return;
      if (ui.standupDevFilter && c.owner !== ui.standupDevFilter) return;
      ensure(c.owner);
      standupActivitySince(c, sinceDay).forEach(function (e) {
        var move = MOVE_RE.exec(e.text);
        if (move) {
          var row = {
            card: c,
            when: e.when,
            who: userName(e.who),
            from: move[1],
            to: move[2]
          };
          byDev[c.owner].moves.push(row);
          if (move[2] === "Live") byDev[c.owner].wentLive.push(row);
        } else if (/added it/.test(e.text)) {
          byDev[c.owner].newCards.push({
            card: c,
            when: e.when,
            who: userName(e.who)
          });
        }
      });
    });
    return byDev;
  }

  function standupUrgentSectionHTML() {
    var cards = S.cards.filter(function (c) {
      return standupUrgentRow(c) && standupOwnerMatchesFilter(c);
    });
    if (!cards.length) {
      return '<p class="hint">No urgent cards in the Urgent row.</p>';
    }
    var rows = cards.map(function (c) {
      var flag = urgentFlagInfo(c);
      var flagLine = flag
        ? "Flagged by " + userName(flag.who) + " on " + fmt(flag.when, true)
        : "Urgent (no flag entry in activity)";
      return standupStripRow({
        cardId: c.id,
        initials: standupCardInitials(c),
        title: c.title,
        projectName: standupCardPlace(c) + " · " + userName(c.owner),
        problem: flagLine,
        context: c.stage,
        sevCls: "sev-overdue",
        badge: ""
      });
    }).join("");
    return '<ul class="strip-list standup-strip">' + rows + "</ul>";
  }

  function standupOverLimitSectionHTML() {
    var lim = S.settings.wipLimit;
    var devs = people().filter(function (u) {
      if (ui.standupDevFilter && u.id !== ui.standupDevFilter) return false;
      return wipCount(u.id) > lim;
    });
    if (!devs.length) {
      return '<p class="hint">No devs over the soft limit (' + lim + ") in Working on.</p>";
    }
    var rows = devs.map(function (u) {
      var n = wipCount(u.id);
      return "<li><strong>" + esc(userName(u.id)) + '</strong> <span class="counter ' +
        counterClass(n) + '">' + n + "/" + lim + "</span> in Working on</li>";
    }).join("");
    return "<ul>" + rows + "</ul>";
  }

  function standupStuckSectionHTML() {
    var cards = standupSnapshotCards().filter(isStuck);
    if (!cards.length) {
      return '<p class="hint">No stuck cards.</p>';
    }
    cards.sort(function (a, b) { return ageDays(b) - ageDays(a); });
    var rows = cards.map(function (c) {
      return standupStripRow({
        cardId: c.id,
        initials: standupCardInitials(c),
        title: c.title,
        projectName: standupCardPlace(c),
        problem: stuckDetailPhrase(c),
        context: c.stage,
        badge: standupCardBadgeHTML(c)
      });
    }).join("");
    return '<ul class="strip-list standup-strip">' + rows + "</ul>";
  }

  function standupWaitingSectionHTML() {
    var cards = standupSnapshotCards().filter(function (c) {
      return isPending(c.stage) && c.waitingOn;
    });
    if (!cards.length) {
      return '<p class="hint">No cards waiting on someone.</p>';
    }
    var html = "";
    WAIT_CATS.forEach(function (cat) {
      var group = cards.filter(function (c) { return c.waitingOn.cat === cat; });
      if (!group.length) return;
      html += "<h3>" + esc(cat) + "</h3>";
      html += '<ul class="strip-list standup-strip">' + group.map(function (c) {
        var wait = c.waitingOn.name ? " (" + c.waitingOn.name + ")" : "";
        return standupStripRow({
          cardId: c.id,
          initials: standupCardInitials(c),
          title: c.title,
          projectName: standupCardPlace(c),
          problem: "Waiting on " + c.waitingOn.cat + wait,
          context: c.stage,
          badge: standupCardBadgeHTML(c)
        });
      }).join("") + "</ul>";
    });
    return html;
  }

  function standupByDevSectionHTML() {
    var digest = standupByDevDigest();
    var devs = people().slice().sort(function (a, b) {
      return userName(a.id).localeCompare(userName(b.id));
    });
    if (ui.standupDevFilter) {
      devs = devs.filter(function (u) { return u.id === ui.standupDevFilter; });
    }
    var any = false;
    var html = "";
    devs.forEach(function (u) {
      var block = digest[u.id] || { moves: [], newCards: [], wentLive: [] };
      var has = block.moves.length || block.newCards.length || block.wentLive.length;
      if (!has && ui.standupDevFilter) {
        html += "<h3>" + esc(userName(u.id)) + '</h3><p class="hint">No card moves since ' +
          esc(fmt(effectiveStandupSinceIso(), true)) + ".</p>";
        return;
      }
      if (!has) return;
      any = true;
      var n = wipCount(u.id);
      html += '<div class="standup-dev-block"><h3>' + esc(userName(u.id)) +
        ' <span class="counter ' + counterClass(n) + '" data-tip="Working on WIP">' + n + "/" +
        S.settings.wipLimit + "</span></h3>";
      if (block.moves.length) {
        html += "<h4>Moved</h4><ul>";
        block.moves.forEach(function (m) {
          html += "<li><strong>" + esc(m.card.title) + "</strong> — " + esc(m.from) + " → " +
            esc(m.to) + " <small>(" + esc(m.who) + ", " + esc(fmt(m.when, true)) + ")</small></li>";
        });
        html += "</ul>";
      }
      if (block.newCards.length) {
        html += "<h4>New cards</h4><ul>";
        block.newCards.forEach(function (m) {
          html += "<li><strong>" + esc(m.card.title) + "</strong> <small>(" +
            esc(m.who) + ", " + esc(fmt(m.when, true)) + ")</small></li>";
        });
        html += "</ul>";
      }
      if (block.wentLive.length) {
        html += "<h4>Went live</h4><ul>";
        block.wentLive.forEach(function (m) {
          html += "<li><strong>" + esc(m.card.title) + "</strong> <small>(" +
            esc(m.who) + ", " + esc(fmt(m.when, true)) + ")</small></li>";
        });
        html += "</ul>";
      }
      html += "</div>";
    });
    if (!any && !ui.standupDevFilter) {
      return '<p class="hint">No card moves since ' + esc(fmt(effectiveStandupSinceIso(), true)) + ".</p>";
    }
    return '<div class="standup-by-dev">' + html + "</div>";
  }

  function userGithubLogins(userId) {
    var u = user(userId);
    return (u && u.githubLogins && u.githubLogins.length) ? u.githubLogins : [];
  }

  function anyLinkedGithubLogins() {
    return people().some(function (u) { return userGithubLogins(u.id).length > 0; });
  }

  function githubLoginOwnerMap() {
    var map = {};
    people().forEach(function (u) {
      userGithubLogins(u.id).forEach(function (login) {
        map[String(login).toLowerCase()] = u.id;
      });
    });
    return map;
  }

  function standupCommitsDigest() {
    var loginMap = githubLoginOwnerMap();
    var sinceDay = effectiveStandupSinceDay();
    var byUser = {};
    (S.githubCommits || []).forEach(function (row) {
      if (toDay(row.when) < sinceDay) return;
      var uid = loginMap[String(row.login || "").toLowerCase()];
      if (!uid) return;
      if (!byUser[uid]) byUser[uid] = [];
      byUser[uid].push(row);
    });
    Object.keys(byUser).forEach(function (uid) {
      byUser[uid].sort(function (a, b) {
        if (a.when !== b.when) return a.when < b.when ? 1 : -1;
        return 0;
      });
    });
    var out = [];
    people().forEach(function (u) {
      if (!byUser[u.id] || !byUser[u.id].length) return;
      if (ui.standupDevFilter && u.id !== ui.standupDevFilter) return;
      out.push({ user: u, commits: byUser[u.id] });
    });
    return out;
  }

  function standupFilteredDevHasGithub(userId) {
    return userGithubLogins(userId).length > 0;
  }

  // Kulify GitHub sample data (D58); not ranked and no empty-dev placeholder (F10).
  function standupCommitsSectionHTML() {
    if (!anyLinkedGithubLogins()) return "";
    if (ui.standupDevFilter) {
      if (!standupFilteredDevHasGithub(ui.standupDevFilter)) return "";
      if (!standupCommitsDigest().length) return "";
    }
    var since = effectiveStandupSinceIso();
    var blocks = standupCommitsDigest();
    var inner;
    if (!blocks.length) {
      inner = '<p class="hint">No commits in sample data since ' + esc(fmt(since, true)) + ".</p>";
    } else {
      inner = '<div class="standup-commits standup-by-dev">' + blocks.map(function (block) {
        var rows = block.commits.map(function (c) {
          return "<li><strong>" + esc(c.message) + "</strong> — " + esc(c.owner + "/" + c.repo) +
            " <small>(" + esc(fmt(c.when, true)) + ")</small></li>";
        }).join("");
        return '<div class="standup-dev-block"><h3>' + esc(block.user.name) +
          '</h3><ul class="standup-commit-list">' + rows + "</ul></div>";
      }).join("") + "</div>";
    }
    return '<section class="settings-card standup-block" data-standup="commits"><h2>Commits</h2>' + inner + "</section>";
  }

  function standupProjectChangesHTML(digest) {
    var rows = digest.rows;
    if (ui.standupDevFilter) {
      rows = rows.filter(function (row) { return row.entry.who === ui.standupDevFilter; });
    }
    if (!rows.length) {
      return '<p class="hint">No project changes since ' + esc(fmt(digest.since, true)) + ".</p>";
    }
    return "<ul>" + rows.map(function (row) {
      return "<li><strong>" + esc(row.project.name) + "</strong> — " + esc(row.entry.text) +
        " <small>(" + esc(userName(row.entry.who)) + ", " + esc(fmt(row.entry.when, true)) + ")</small></li>";
    }).join("") + "</ul>";
  }

  function wireStandup() {
    var root = $("#screen");
    var sel = $("#standup-dev-filter");
    if (sel) {
      sel.addEventListener("change", function (e) {
        ui.standupDevFilter = e.target.value;
        render();
      });
    }
    if (!ui.standupPresent) {
      wireDateControl(root, function (v) {
        ui.standupSinceOverride = v;
        render();
      });
    }
    var enterPresent = $("#standup-present-toggle");
    if (enterPresent) {
      enterPresent.addEventListener("click", function () {
        navigate("#/work/standup?present=1");
      });
    }
    var exitPresent = $("#standup-exit-present");
    if (exitPresent) {
      exitPresent.addEventListener("click", function () {
        navigate("#/work/standup");
      });
    }
    wireResetButton();
    $all(".standup-strip .strip-action[data-card-id]", root).forEach(function (btn) {
      btn.addEventListener("click", function () {
        openCard(btn.getAttribute("data-card-id"));
      });
    });
  }

  function renderStandup() {
    var since = effectiveStandupSinceIso();
    var digest = projectChangesSinceStandup();
    var devOpts = '<option value="">All devs</option>' + people().map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (ui.standupDevFilter === u.id ? " selected" : "") +
        ">" + esc(u.name) + (u.role === "lead" ? " (Lead)" : "") + "</option>";
    }).join("");
    var resetBtn = '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>';
    if (ui.standupPresent) {
      setHeader("Work", WORK_TAB_DESC.standup, "");
    } else {
      setHeader("Work", WORK_TAB_DESC.standup, resetBtn);
    }
    var toolbar;
    if (ui.standupPresent) {
      toolbar =
        '<div class="toolbar standup-present-toolbar">' +
        '<p class="note">Since ' + esc(fmt(since, true)) +
        (ui.standupSinceOverride ? " (custom range)" : " (last scheduled standup)") + ".</p>" +
        '<label>Dev <select id="standup-dev-filter">' + devOpts + "</select></label> " +
        '<button type="button" class="btn btn-secondary" id="standup-exit-present">Exit present</button> ' +
        resetBtn +
        "</div>";
    } else {
      toolbar =
        '<div class="toolbar"><p class="note">Since ' + esc(fmt(since, true)) +
        (ui.standupSinceOverride ? " (custom range)" : " (last scheduled standup)") + ".</p>" +
        '<label>Dev <select id="standup-dev-filter">' + devOpts + "</select></label> " +
        dateControlHtml({ id: "standup-since", value: ui.standupSinceOverride || "", label: "Since (optional)" }) +
        ' <button type="button" class="btn btn-secondary" id="standup-present-toggle">Present</button>' +
        "</div>";
    }
    $("#screen").innerHTML =
      '<div class="standup">' + toolbar +
      '<section class="settings-card standup-block" data-standup="urgent"><h2>Urgent</h2>' + standupUrgentSectionHTML() + "</section>" +
      '<section class="settings-card standup-block" data-standup="over-limit"><h2>Over the limit</h2>' +
      standupOverLimitSectionHTML() + "</section>" +
      '<section class="settings-card standup-block" data-standup="stuck"><h2>Stuck</h2>' + standupStuckSectionHTML() + "</section>" +
      '<section class="settings-card standup-block" data-standup="waiting"><h2>Waiting on</h2>' +
      standupWaitingSectionHTML() + "</section>" +
      '<section class="settings-card standup-block" data-standup="by-dev"><h2>By dev</h2>' +
      standupByDevSectionHTML() + "</section>" +
      '<section class="settings-card standup-block" data-standup="project-changes"><h2>Project changes</h2>' +
      standupProjectChangesHTML(digest) + "</section>" +
      standupCommitsSectionHTML() +
      "</div>";
    wireStandup();
  }

  // ---------- Reports (F20) ----------

  function reportsSinceIso() {
    return (S.meta && S.meta.lastRetro) ? S.meta.lastRetro : S.meta.today;
  }

  function effectiveReportsSinceIso() {
    var o = (ui.reportsSinceOverride || "").trim();
    if (o && isIsoDate(o)) return o;
    return reportsSinceIso();
  }

  function effectiveReportsSinceDay() {
    return toDay(effectiveReportsSinceIso());
  }

  function reportsPeriodEndDay() {
    return toDay(S.meta.today);
  }

  function reportsPeriodCaption() {
    var since = effectiveReportsSinceIso();
    var end = S.meta.today;
    var custom = (ui.reportsSinceOverride || "").trim();
    if (custom && isIsoDate(custom)) {
      return "From " + fmt(since, true) + " to " + fmt(end, true);
    }
    return fmt(since, true) + " to " + fmt(end, true) + " (since last retro)";
  }

  function activityEntriesChrono(c) {
    return (c.activity || []).slice().reverse();
  }

  function activityMoveTo(e) {
    if (e.to) return e.to;
    var m = MOVE_RE.exec(e.text || "");
    return m ? m[2].trim() : null;
  }

  // F20: Live completion day — earliest activity move to Live, else enteredStage.
  function liveCompletedDay(c) {
    if (c.stage !== "Live") return null;
    var chrono = activityEntriesChrono(c);
    var liveDay = null;
    var i;
    for (i = 0; i < chrono.length; i++) {
      if (activityMoveTo(chrono[i]) === "Live") {
        var d = toDay(chrono[i].when);
        if (liveDay === null || d < liveDay) liveDay = d;
      }
    }
    if (liveDay !== null) return liveDay;
    return toDay(c.enteredStage);
  }

  function workingOnStartDay(c) {
    var chrono = activityEntriesChrono(c);
    var start = null;
    var i;
    for (i = 0; i < chrono.length; i++) {
      if (activityMoveTo(chrono[i]) === "Working on") {
        var d = toDay(chrono[i].when);
        if (start === null || d < start) start = d;
      }
    }
    return start;
  }

  function finishedInReportsPeriod(c) {
    if (c.stage !== "Live") return false;
    var since = effectiveReportsSinceDay();
    var end = reportsPeriodEndDay();
    var d = liveCompletedDay(c);
    return d !== null && d >= since && d <= end;
  }

  function droppedInReportsPeriod(c) {
    if (c.kind !== "ticket" || c.stage === "Live") return false;
    if (!c.closedAt) return false;
    var since = effectiveReportsSinceDay();
    var end = reportsPeriodEndDay();
    var d = toDay(c.closedAt);
    return d >= since && d <= end;
  }

  function medianOf(nums) {
    if (!nums.length) return null;
    var s = nums.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    if (s.length % 2) return s[mid];
    return (s[mid - 1] + s[mid]) / 2;
  }

  function isoWeekKey(dayNum) {
    var iso = fromDay(dayNum);
    var d = new Date(iso + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    var year = d.getUTCFullYear();
    var jan1 = new Date(Date.UTC(year, 0, 1));
    var week = Math.ceil((((d - jan1) / 86400000) + 1) / 7);
    return year + "-W" + (week < 10 ? "0" : "") + week;
  }

  function reportsUrgentRows() {
    var since = effectiveReportsSinceDay();
    var endDay = reportsPeriodEndDay();
    var rows = [];
    S.cards.forEach(function (c) {
      var chrono = activityEntriesChrono(c);
      var flagAt = null;
      var flagWho = null;
      var i;
      for (i = 0; i < chrono.length; i++) {
        var e = chrono[i];
        if (/ticked Urgent/i.test(e.text)) {
          flagAt = toDay(e.when);
          flagWho = e.who;
        } else if (/unticked Urgent/i.test(e.text) && flagAt !== null) {
          if (flagAt >= since) {
            rows.push({
              card: c,
              who: flagWho,
              start: fromDay(flagAt),
              end: e.when,
              days: toDay(e.when) - flagAt
            });
          }
          flagAt = null;
        }
      }
      if (flagAt !== null && flagAt >= since) {
        rows.push({
          card: c,
          who: flagWho,
          start: fromDay(flagAt),
          end: fromDay(endDay),
          days: endDay - flagAt,
          open: true
        });
      }
    });
    rows.sort(function (a, b) { return toDay(b.start) - toDay(a.start); });
    return rows;
  }

  function reportsDoneGapProjects() {
    var since = effectiveReportsSinceDay();
    var end = reportsPeriodEndDay();
    return S.projects.filter(function (p) {
      var cl = p.doneChecklist;
      if (!cl || !cl.completedAt) return false;
      var d = toDay(cl.completedAt);
      if (d < since || d > end) return false;
      return (cl.items || []).some(function (it) { return !it.checked; });
    });
  }

  function reportsCycleBuild(kind) {
    var cards = S.cards.filter(function (c) {
      return c.kind === kind && finishedInReportsPeriod(c);
    });
    var skipped = 0;
    var timed = [];
    var list = [];
    cards.forEach(function (c) {
      var endD = liveCompletedDay(c);
      var wip = workingOnStartDay(c);
      if (wip === null) {
        skipped++;
        list.push({ card: c, skipped: true, days: null });
      } else {
        var days = endD - wip;
        timed.push({ card: c, days: days, owner: c.owner });
        list.push({ card: c, skipped: false, days: days });
      }
    });
    return { cards: cards, skipped: skipped, timed: timed, list: list };
  }

  function reportsCycleMedianFor(timed, ownerId) {
    var nums = timed.filter(function (r) {
      return ownerId ? r.owner === ownerId : true;
    }).map(function (r) { return r.days; });
    return medianOf(nums);
  }

  function reportsCycleMediansHtml(kind, label) {
    var built = reportsCycleBuild(kind);
    var teamMed = reportsCycleMedianFor(built.timed, null);
    var teamN = built.timed.length;
    var devRows = people().map(function (u) {
      var n = built.timed.filter(function (r) { return r.owner === u.id; }).length;
      if (!n) return "";
      var med = reportsCycleMedianFor(built.timed, u.id);
      return "<li><strong>" + esc(u.name) + "</strong> <span class=\"tabular-nums\">" +
        (med != null ? med + "d" : "—") + " (n=" + n + ")</span></li>";
    }).join("");
    var listRows = built.list.map(function (row) {
      var c = row.card;
      var sub = c.jiraKey ? c.jiraKey + " · " : "";
      var daysTxt = row.skipped ? "skipped Working on" : row.days + "d";
      return "<tr><td>" + esc(sub + c.title) + "</td><td>" + esc(userName(c.owner)) +
        '</td><td class="tabular-nums">' + esc(daysTxt) + "</td></tr>";
    }).join("");
    var teamTxt = teamMed != null ? teamMed + "d (n=" + teamN + ")" : "— (n=0)";
    return '<h3>' + esc(label) + "</h3>" +
      '<p class="hint">Team median: <span class="tabular-nums">' + esc(teamTxt) + "</span>. " +
      'Skipped Working on: <span class="tabular-nums">' + built.skipped + "</span>.</p>" +
      (devRows ? "<ul>" + devRows + "</ul>" : '<p class="hint">No medians per dev.</p>') +
      '<details class="reports-details"><summary>Per-card cycle times (' + built.cards.length + ")</summary>" +
      '<table class="reports-table"><thead><tr><th>Card</th><th>Owner</th><th>Days</th></tr></thead><tbody>' +
      (listRows || '<tr><td colspan="3">None finished in this period.</td></tr>') + "</tbody></table></details>";
  }

  function reportsUnplannedHtml() {
    var rows = people().map(function (u) {
      var finished = S.cards.filter(function (c) {
        return c.owner === u.id && finishedInReportsPeriod(c);
      });
      var unpl = finished.filter(cardIsUnplanned);
      var pct = finished.length ? Math.round((unpl.length / finished.length) * 100) : null;
      return "<tr><td>" + esc(u.name) + '</td><td class="tabular-nums">' + finished.length +
        '</td><td class="tabular-nums">' + unpl.length + '</td><td class="tabular-nums">' +
        (pct === null ? "—" : pct + "%") + "</td></tr>";
    }).join("");
    return '<table class="reports-table"><thead><tr><th>Dev</th><th>Finished</th><th>Unplanned</th><th>Share</th></tr></thead><tbody>' +
      rows + "</tbody></table>";
  }

  function reportsThroughputHtml() {
    var weeks = {};
    S.cards.forEach(function (c) {
      if (!finishedInReportsPeriod(c)) return;
      var wk = isoWeekKey(liveCompletedDay(c));
      if (!weeks[wk]) weeks[wk] = { task: 0, ticket: 0 };
      if (c.kind === "task") weeks[wk].task++;
      else weeks[wk].ticket++;
    });
    var keys = Object.keys(weeks).sort();
    if (!keys.length) {
      return '<p class="hint">No cards reached Live in this period.</p>';
    }
    var body = keys.map(function (k) {
      return "<tr><td>" + esc(k) + '</td><td class="tabular-nums">' + weeks[k].task +
        '</td><td class="tabular-nums">' + weeks[k].ticket + "</td></tr>";
    }).join("");
    return '<table class="reports-table"><thead><tr><th>Week</th><th>Tasks</th><th>Tickets</th></tr></thead><tbody>' +
      body + "</tbody></table>";
  }

  function reportsUrgentHtml() {
    var rows = reportsUrgentRows();
    if (!rows.length) {
      return '<p class="hint">No urgent flags in this period.</p>';
    }
    return "<ul>" + rows.map(function (r) {
      var c = r.card;
      var title = esc(c.title) + (c.jiraKey ? " <small>(" + esc(c.jiraKey) + ")</small>" : "");
      var dur = r.days + "d" + (r.open ? " (still urgent)" : "");
      return "<li>" + title + " — flagged by " + esc(userName(r.who)) + " on " + esc(fmt(r.start, true)) +
        ", " + esc(dur) + "</li>";
    }).join("") + "</ul>";
  }

  function reportsStuckHtml() {
    var cards = S.cards.filter(isStuck);
    if (!cards.length) {
      return '<p class="hint">No stuck cards right now.</p>';
    }
    return "<ul>" + cards.map(function (c) {
      return "<li><strong>" + esc(c.title) + "</strong> — " + esc(userName(c.owner)) + ", " +
        esc(c.stage) + ", " + ageDays(c) + "d</li>";
    }).join("") + "</ul>";
  }

  function reportsDoneGapsHtml() {
    var gaps = reportsDoneGapProjects();
    var since = effectiveReportsSinceIso();
    if (!gaps.length) {
      return '<p class="hint">No projects completed with unticked items since ' + esc(fmt(since, true)) + ".</p>" +
        '<p class="hint">To see one, set From to 1 Oct (EV Charger) or complete Stock Take (Old) via the Done checklist (F07).</p>';
    }
    return "<ul>" + gaps.map(function (p) {
      var unticked = (p.doneChecklist.items || []).filter(function (it) { return !it.checked; })
        .map(function (it) { return it.label; }).join("; ");
      return '<li><a href="#/work/project/' + esc(p.id) + '">' + esc(p.name) + "</a> — " + esc(unticked) + "</li>";
    }).join("") + "</ul>";
  }

  function reportsDroppedCount() {
    return S.cards.filter(droppedInReportsPeriod).length;
  }

  function wireReports() {
    var root = $("#screen");
    wireDateControl(root, function (v) {
      ui.reportsSinceOverride = v;
      render();
    });
  }

  // ---------- Overview placeholder ----------

  function renderOverview() {
    setHeader("Overview", "Placeholder dashboard — metrics come from Kulify in the real app.",
      '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>');
    wireResetButton();
    var cardCount = S.cards.filter(function (c) { return c.kind === "task"; }).length;
    var urgent = S.cards.filter(function (c) { return c.urgent; }).length;
    $("#screen").innerHTML =
      '<div class="overview-grid">' +
      '<div class="overview-card"><h2>Open tasks</h2><p class="overview-metric tabular-nums">' + cardCount + "</p></div>" +
      '<div class="overview-card"><h2>Urgent now</h2><p class="overview-metric tabular-nums">' + urgent + "</p></div>" +
      '<div class="overview-card"><h2>Standup</h2><p class="hint">Open the standup snapshot for this period (D58 links here in Kulify).</p>' +
      '<a class="btn btn-primary" href="#/work/standup">Open Standup view</a></div>' +
      '<div class="overview-card"><h2>Work board</h2><p class="hint">Delivery views live under Work.</p>' +
      '<a class="btn btn-secondary" href="#/work/board">Open board</a></div></div>';
  }

  function renderReports() {
    setHeader("Work", WORK_TAB_DESC.reports, '<button type="button" class="btn btn-ghost" id="reset">Reset the mockup</button>');
    wireResetButton();
    var droppedN = reportsDroppedCount();
    $("#screen").innerHTML =
      '<div class="reports-page">' +
      '<div class="settings-card reports-period">' +
      "<h2>Reports (F20)</h2>" +
      '<p class="hint">' + esc(reportsPeriodCaption()) + ".</p>" +
      dateControlHtml({ id: "reports-since", value: ui.reportsSinceOverride || "", label: "From (optional)" }) +
      "</div>" +
      '<section class="settings-card reports-block" data-report="urgent"><h2>Urgent since this period</h2>' +
      reportsUrgentHtml() + "</section>" +
      '<section class="settings-card reports-block" data-report="stuck"><h2>Stuck cards</h2>' +
      reportsStuckHtml() + "</section>" +
      '<section class="settings-card reports-block" data-report="done-gaps"><h2>Done checklist gaps</h2>' +
      reportsDoneGapsHtml() + "</section>" +
      '<section class="settings-card reports-block" data-report="unplanned"><h2>Unplanned share</h2>' +
      '<p class="hint">Share of finished cards (tasks and tickets together) that count as unplanned (F18).</p>' +
      reportsUnplannedHtml() + "</section>" +
      '<section class="settings-card reports-block" data-report="cycle-time"><h2>Cycle time</h2>' +
      reportsCycleMediansHtml("task", "Tasks") +
      reportsCycleMediansHtml("ticket", "Tickets") +
      "</section>" +
      '<section class="settings-card reports-block" data-report="throughput"><h2>Throughput per week</h2>' +
      reportsThroughputHtml() +
      '<p class="hint tabular-nums">Dropped in the period: ' + droppedN + " (excluded from cycle time and throughput).</p>" +
      "</section></div>";
    wireReports();
  }

  function wireResetButton() {
    var btn = $("#reset");
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", function () {
      var stayPresent = ui.standupPresent && ui.screen === "standup";
      reset();
      resetBoardViewState();
      ui.projectId = "";
      ui.projectReturn = "board";
      ui.myWorkDev = "";
      if (stayPresent) ui.standupPresent = true;
      closePanel();
      navigate(stayPresent ? "#/work/standup?present=1" : "#/work/board");
      toast("Back to the starting data.");
    });
  }

  // ---------- Shell ----------

  function render() {
    syncShellChrome(parseHash());
    if (ui.screen === "overview") renderOverview();
    else if (ui.screen === "board") renderBoard();
    else if (ui.screen === "timeline") renderTimeline();
    else if (ui.screen === "my-work") renderMyWork();
    else if (ui.screen === "standup") renderStandup();
    else if (ui.screen === "tickets") renderTickets();
    else if (ui.screen === "reports") renderReports();
    else if (ui.screen === "project") renderProject();
    else renderBoard();
  }

  function init() {
    reset();
    $("#mock-note").textContent = S.meta.note;
    wireRailIcons();
    wireTooltips();
    wireResetButton();
    $all(".rail-item[data-hash]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.getAttribute("aria-disabled") === "true") return;
        closePanel();
        navigate(b.getAttribute("data-hash"));
      });
    });
    $("#account-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      closePopover();
      var vu = user(ui.viewer);
      var theme = readThemePref();
      var html = "<h3>" + esc(vu ? vu.name : "Viewer") + "</h3><p>" + esc(vu && vu.role === "lead" ? "Lead" : "Developer") + "</p>" +
        "<label>Viewing as<select id=\"account-viewer\">" +
        S.users.filter(function (u) { return u.id !== "jira"; }).map(function (u) {
          return '<option value="' + esc(u.id) + '"' + (ui.viewer === u.id ? " selected" : "") + ">" + esc(u.name) + "</option>";
        }).join("") + "</select></label>" +
        '<p class="text-12" style="margin:10px 0 4px">Theme</p><div class="theme-seg">' +
        ["system", "light", "dark"].map(function (m) {
          return '<button type="button" data-theme-mode="' + m + '"' + (theme === m ? ' class="active"' : "") + ">" + m + "</button>";
        }).join("") + "</div>";
      openPopoverAt($("#account-btn"), html, "account-popover");
      $("#account-viewer").addEventListener("change", function (ev) {
        ui.viewer = ev.target.value;
        ui.myWorkDev = "";
        closePanel();
        render();
      });
      $all(".theme-seg button").forEach(function (tb) {
        tb.addEventListener("click", function () { applyThemeMode(tb.getAttribute("data-theme-mode")); });
      });
    });
    document.addEventListener("click", function (e) {
      if (e.target.closest(".popover") || e.target.closest("#account-btn")) return;
      closePopover();
    });
    window.addEventListener("hashchange", function () { applyRoute(parseHash()); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (ui.standupPresent) {
          navigate("#/work/standup");
          return;
        }
        closePopover();
        closePanel();
      }
    });
    document.addEventListener("click", function (e) {
      if (e.target.closest(".sync-now")) {
        e.preventDefault();
        simulateJiraSync();
        return;
      }
      var sysRow = e.target.closest("tr[data-system]");
      if (sysRow) {
        openSystemPanel(sysRow.getAttribute("data-system"));
        return;
      }
      var tqEl = e.target.closest(".tq-ticket[data-card], tr[data-card]");
      if (tqEl && !e.target.closest(".key[data-jira-key]")) {
        openCard(tqEl.getAttribute("data-card"));
        return;
      }
      var openEl = e.target.closest("[data-open-project]");
      if (openEl) {
        e.preventDefault();
        var pid = openEl.getAttribute("data-open-project");
        if (pid) {
          var from = ui.screen === "project" ? (ui.projectReturn || "board")
            : (TOP_NAV_SCREENS.indexOf(ui.screen) !== -1 ? ui.screen : (ui.projectReturn || "board"));
          openProject(pid, from);
        }
        return;
      }
      var keyEl = e.target.closest(".key[data-jira-key]");
      if (!keyEl) return;
      e.preventDefault();
      e.stopPropagation();
      var key = keyEl.getAttribute("data-jira-key");
      toast(key + ": open this ticket in Jira yourself. Write-back isn't connected in the mockup.");
    });
    if (!location.hash) location.replace("#/work/board");
    else applyRoute(parseHash());
  }

  // ?verify=1: probe empty jiraSyncDemo steps and invalid demo ticket ids; failures append to __mockupVerify.errors.
  if (/[?&]verify=1(?:&|$)/.test(location.search)) {
    window.__mockupVerify = window.__mockupVerify || { errors: [] };
    window.__mockupVerify.runJiraSyncGuardProbes = function () {
      var results = [];
      function toastText() {
        var el = document.querySelector("#toasts .toast");
        return el ? el.textContent : "";
      }
      function clearToasts() {
        var root = $("#toasts");
        while (root.firstChild) root.removeChild(root.firstChild);
      }

      reset();
      clearToasts();
      var savedDemo = S.meta.jiraSyncDemo;
      S.meta.jiraSyncDemo = { steps: [] };
      ui.jiraSyncStep = 3;
      simulateJiraSync();
      results.push({ id: "empty-steps", step: ui.jiraSyncStep, toast: toastText() });
      S.meta.jiraSyncDemo = savedDemo;

      reset();
      clearToasts();
      S.meta.jiraSyncDemo = { steps: [{ cardId: "bad-id", jiraStatus: "KIV", label: "x" }] };
      ui.jiraSyncStep = 0;
      simulateJiraSync();
      results.push({ id: "bad-card", step: ui.jiraSyncStep, toast: toastText() });

      reset();
      clearToasts();
      var t3 = card("t3");
      var before = t3 && t3.jira ? t3.jira.comments.length : 0;
      ui.jiraSyncStep = 4;
      simulateJiraSync();
      var afterFirst = t3.jira.comments.length;
      simulateJiraSync();
      var afterSecond = t3.jira.comments.length;
      results.push({
        id: "comment-step",
        before: before,
        afterFirst: afterFirst,
        afterSecond: afterSecond,
        toast: toastText()
      });

      reset();
      clearToasts();
      return results;
    };

    function assertJiraSyncProbeResults(results) {
      results.forEach(function (r) {
        if (r.id === "empty-steps" && r.toast.indexOf("No Jira sync demo steps") === -1) {
          window.__mockupVerify.errors.push("jira-sync-guard empty-steps: unexpected toast");
        }
        if (r.id === "bad-card" && r.toast.indexOf("isn\u2019t in the mockup data") === -1) {
          window.__mockupVerify.errors.push("jira-sync-guard bad-card: unexpected toast");
        }
        if (r.id === "comment-step") {
          if (r.afterFirst !== r.before + 1) {
            window.__mockupVerify.errors.push("jira-sync-guard comment-step: expected one new comment");
          }
          if (r.afterSecond !== r.afterFirst) {
            window.__mockupVerify.errors.push("jira-sync-guard comment-step: duplicate comment on repeat");
          }
        }
      });
    }

    queueMicrotask(function () {
      try {
        assertJiraSyncProbeResults(window.__mockupVerify.runJiraSyncGuardProbes());
      } catch (err) {
        window.__mockupVerify.errors.push("jira-sync-guard threw: " + (err && err.message ? err.message : String(err)));
      }
    });
  }

  init();
})();
