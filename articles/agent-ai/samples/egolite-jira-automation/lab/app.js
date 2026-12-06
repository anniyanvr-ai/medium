const COLUMNS = ["To Do", "In Progress", "In Review", "Done"];

const ISSUES = [
  {
    key: "ABC-101",
    summary: "Fix SSO redirect loop on login",
    status: "In Progress",
    assignee: "arun",
    priority: "High",
    type: "Bug",
    description:
      "Users with an expired session bounce between /login and /dashboard. Reproduced with a stale session cookie and a bookmarked deep link.",
    acceptance: [
      "Expired session redirects once to the IdP.",
      "After login, the user lands on the original deep link.",
      "Add a regression test for the redirect chain.",
    ],
    comments: [
      {
        author: "maya",
        body: "I can reproduce this with the staging tenant. The redirect chain is login -> dashboard -> login.",
      },
    ],
  },
  {
    key: "ABC-102",
    summary: "Add CSV export to usage report",
    status: "To Do",
    assignee: "unassigned",
    priority: "Medium",
    type: "Story",
    description:
      "The usage report only exports JSON. Support teams need CSV for spreadsheet reconciliation.",
    acceptance: [
      "A Download CSV button appears on the usage report.",
      "The CSV includes date, workspace, requests, and errors.",
      "Large exports stream instead of buffering the whole file.",
    ],
    comments: [],
  },
  {
    key: "ABC-103",
    summary: "Upgrade Node runtime to 22",
    status: "In Review",
    assignee: "maya",
    priority: "Medium",
    type: "Task",
    description:
      "Move the service and CI images from Node 20 to Node 22. Check native dependencies and the OpenSSL flags.",
    acceptance: [
      "CI runs on Node 22.",
      "Docker images build and pass the smoke test.",
      "No deprecated runtime warnings in the build log.",
    ],
    comments: [
      {
        author: "lee",
        body: "The image builds. I am waiting on the load test before approving.",
      },
    ],
  },
  {
    key: "ABC-104",
    summary: "Flaky test: checkout retry path",
    status: "In Progress",
    assignee: "lee",
    priority: "High",
    type: "Bug",
    description:
      "The checkout retry test fails about one in twenty runs on CI. It passes locally. Suspect a shared clock or a leaked mock.",
    acceptance: [
      "The test passes 100 consecutive runs on CI.",
      "The fix explains the root cause in the commit message.",
      "No arbitrary sleeps are added.",
    ],
    comments: [],
  },
  {
    key: "ABC-105",
    summary: "Document incident rollback runbook",
    status: "Done",
    assignee: "arun",
    priority: "Low",
    type: "Task",
    description:
      "Write the rollback steps for the billing service, including the database migration guard.",
    acceptance: [
      "Runbook lives next to the service README.",
      "A new engineer can follow it in staging.",
      "It lists the person to page when the rollback fails.",
    ],
    comments: [
      {
        author: "arun",
        body: "Merged. Tested the runbook in staging with the on-call rotation.",
      },
    ],
  },
  {
    key: "ABC-106",
    summary: "Rate-limit password reset endpoint",
    status: "To Do",
    assignee: "unassigned",
    priority: "High",
    type: "Bug",
    description:
      "The password reset endpoint accepts unlimited requests. Add a per-email and per-IP limit and log throttled attempts.",
    acceptance: [
      "Five requests per email per hour.",
      "Twenty requests per IP per hour.",
      "Throttled attempts are logged without the email address.",
    ],
    comments: [],
  },
];

const STORAGE_KEY = "egolite-jira-lab-v1";

function loadIssues() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(ISSUES);
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return structuredClone(ISSUES);
    return ISSUES.map((base) => {
      const previous = saved.find((item) => item?.key === base.key);
      if (!previous) return structuredClone(base);
      return {
        ...structuredClone(base),
        status: typeof previous.status === "string" ? previous.status : base.status,
        comments: Array.isArray(previous.comments)
          ? previous.comments
          : structuredClone(base.comments),
      };
    });
  } catch {
    return structuredClone(ISSUES);
  }
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        state.issues.map(({ key, status, comments }) => ({
          key,
          status,
          comments,
        })),
      ),
    );
  } catch {
    // Storage can be unavailable in a private window; the lab still works.
  }
}

const state = {
  issues: loadIssues(),
};

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

function statusClass(status) {
  const value = String(status).toLowerCase();
  if (value.includes("done")) return "done";
  if (value.includes("review")) return "review";
  if (value.includes("todo") || value.includes("to do")) return "todo";
  return "";
}

function issueByKey(key) {
  return state.issues.find((issue) => issue.key === key);
}

function renderBoard() {
  const columns = COLUMNS.map((status) => {
    const cards = state.issues
      .filter((issue) => issue.status === status)
      .map(
        (issue) => `
        <a class="card" href="?issue=${esc(issue.key)}"
           data-testid="lab-card" data-issue-link="${esc(issue.key)}">
          <div class="card-key" data-testid="lab-card-key">${esc(issue.key)}</div>
          <div class="card-summary" data-testid="lab-card-summary">${esc(issue.summary)}</div>
          <div class="card-meta">
            <span data-testid="lab-card-assignee">${esc(issue.assignee)}</span>
            <span class="status ${statusClass(issue.status)}"
                  data-testid="lab-card-status">${esc(issue.status)}</span>
          </div>
        </a>`,
      )
      .join("");

    return `
      <section class="column" data-testid="lab-column">
        <h2 class="column-header" data-testid="lab-column-header">${esc(status)}</h2>
        ${cards || '<p class="muted">No issues</p>'}
      </section>`;
  }).join("");

  document.querySelector("#app").innerHTML = `
    <h1>Board</h1>
    <p class="muted">Synthetic project ABC. Click a card to open the issue.</p>
    <div class="board">${columns}</div>`;
}

function renderFilter() {
  const rows = state.issues
    .map(
      (issue) => `
      <tr data-testid="lab-row">
        <td>
          <a href="?issue=${esc(issue.key)}" data-issue-link="${esc(issue.key)}"
             data-testid="lab-row-key">${esc(issue.key)}</a>
        </td>
        <td data-testid="lab-row-summary">${esc(issue.summary)}</td>
        <td><span class="status ${statusClass(issue.status)}"
                  data-testid="lab-row-status">${esc(issue.status)}</span></td>
        <td data-testid="lab-row-assignee">${esc(issue.assignee)}</td>
        <td>${esc(issue.priority)}</td>
      </tr>`,
    )
    .join("");

  document.querySelector("#app").innerHTML = `
    <h1>Filter</h1>
    <p class="muted">All issues in project ABC.</p>
    <table>
      <thead>
        <tr><th>Key</th><th>Summary</th><th>Status</th><th>Assignee</th><th>Priority</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function renderIssue(key) {
  const issue = issueByKey(key);
  if (!issue) {
    document.querySelector("#app").innerHTML = `
      <h1>Issue not found</h1>
      <p class="muted">No synthetic issue with key ${esc(key)}.</p>
      <a class="back" href="?view=board" data-view-link="board">Back to board</a>`;
    return;
  }

  const comments = issue.comments.length
    ? issue.comments
        .map(
          (comment) => `
        <div class="comment">
          <div class="comment-author">${esc(comment.author)}</div>
          <div data-testid="lab-comment-body">${esc(comment.body)}</div>
        </div>`,
        )
        .join("")
    : '<p class="muted">No comments yet.</p>';

  const statusOptions = COLUMNS.map(
    (status) => `
      <button type="button" role="menuitem" data-testid="lab-status-option"
              data-status="${esc(status)}" aria-label="${esc(status)}">${esc(status)}</button>`,
  ).join("");

  document.querySelector("#app").innerHTML = `
    <a class="back" href="?view=board" data-view-link="board">← Back to board</a>
    <article class="issue">
      <div class="issue-head">
        <div>
          <div class="muted" data-testid="lab-issue-key">${esc(issue.key)}</div>
          <h1 data-testid="lab-issue-title">${esc(issue.summary)}</h1>
        </div>
        <div class="status-menu">
          <button type="button" data-testid="lab-status-button" aria-haspopup="menu">
            <span class="status ${statusClass(issue.status)}"
                  data-testid="lab-issue-status">${esc(issue.status)}</span>
          </button>
          <div id="status-menu" class="menu hidden" role="menu">${statusOptions}</div>
        </div>
      </div>

      <div class="issue-meta">
        <div><span>Assignee</span><b data-testid="lab-issue-assignee">${esc(issue.assignee)}</b></div>
        <div><span>Priority</span><b data-testid="lab-issue-priority">${esc(issue.priority)}</b></div>
        <div><span>Type</span><b>${esc(issue.type)}</b></div>
      </div>

      <section class="panel">
        <h2>Description</h2>
        <div class="description" data-testid="lab-issue-description">${esc(issue.description)}</div>
      </section>

      <section class="panel">
        <h2>Acceptance criteria</h2>
        <ul class="acceptance" data-testid="lab-issue-acceptance">
          ${issue.acceptance.map((item) => `<li>${esc(item)}</li>`).join("")}
        </ul>
      </section>

      <section class="panel">
        <h2>Comments</h2>
        ${comments}
        <div class="editor" contenteditable="true" role="textbox"
             aria-label="Add a comment" data-testid="lab-comment-editor"></div>
        <div class="actions">
          <button type="button" class="primary" data-testid="lab-comment-save">Save</button>
          <span class="muted">Synthetic comment. Nothing leaves this page.</span>
        </div>
      </section>
    </article>`;
}

function render() {
  const params = new URLSearchParams(location.search);
  const issueKey = params.get("issue");
  const view = params.get("view") ?? (issueKey ? "issue" : "board");

  if (issueKey || view === "issue") {
    renderIssue(issueKey ?? state.issues[0].key);
  } else if (view === "filter") {
    renderFilter();
  } else {
    renderBoard();
  }
}

document.addEventListener("click", (event) => {
  const issueLink = event.target.closest("[data-issue-link]");
  if (issueLink) {
    event.preventDefault();
    const key = issueLink.dataset.issueLink;
    history.pushState({}, "", `?issue=${encodeURIComponent(key)}`);
    render();
    return;
  }

  const viewLink = event.target.closest("[data-view-link]");
  if (viewLink) {
    event.preventDefault();
    const view = viewLink.dataset.viewLink;
    history.pushState({}, "", `?view=${encodeURIComponent(view)}`);
    render();
    return;
  }

  const statusButton = event.target.closest("[data-testid='lab-status-button']");
  if (statusButton) {
    document.querySelector("#status-menu")?.classList.toggle("hidden");
    return;
  }

  const statusOption = event.target.closest("[data-testid='lab-status-option']");
  if (statusOption) {
    const key = new URLSearchParams(location.search).get("issue");
    const issue = issueByKey(key);
    if (issue) {
      issue.status = statusOption.dataset.status;
      saveState();
      render();
    }
    return;
  }

  const saveButton = event.target.closest("[data-testid='lab-comment-save']");
  if (saveButton) {
    const key = new URLSearchParams(location.search).get("issue");
    const issue = issueByKey(key);
    const editor = document.querySelector("[data-testid='lab-comment-editor']");
    const body = editor?.innerText?.trim();
    if (issue && body) {
      issue.comments.push({ author: "you", body });
      saveState();
      render();
    }
    return;
  }

  const reset = event.target.closest("#reset");
  if (reset) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    state.issues = structuredClone(ISSUES);
    history.pushState({}, "", "?view=board");
    render();
  }
});

window.addEventListener("popstate", render);
render();
