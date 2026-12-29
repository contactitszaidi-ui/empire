// EMPIRE — real authentication and per-user project storage.
const SUPABASE_URL = "https://mvriklubjerxykzpgcyn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_eRXhs6aSPHt7iQqJDyt4Mw_YzT15BYO";
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (id) => document.getElementById(id);
let currentUser = null;
let projects = [];
let editingProjectId = null;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("visible");
  clearTimeout(window.empireToastTimer);
  window.empireToastTimer = setTimeout(() => $("toast").classList.remove("visible"), 2800);
}
function setBusy(button, busy, text) {
  button.disabled = busy;
  if (busy) { button.dataset.originalText = button.textContent; button.textContent = text; }
  else if (button.dataset.originalText) { button.textContent = button.dataset.originalText; delete button.dataset.originalText; }
}
function showAuthError(message) { $("authError").textContent = message || ""; }

async function signInWithGoogle() {
  const button = $("googleSignIn");
  showAuthError("");
  setBusy(button, true, "Connecting to Google…");
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, queryParams: { prompt: "select_account" } }
  });
  if (error) {
    showAuthError(error.message);
    setBusy(button, false);
  }
}

async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) toast(error.message);
}

function showSignedIn(user) {
  currentUser = user;
  $("authScreen").hidden = true;
  $("appShell").hidden = false;
  const metadata = user.user_metadata || {};
  const displayName = metadata.full_name || metadata.name || user.email || "Creator";
  const avatar = metadata.avatar_url || metadata.picture || "";
  $("heading").textContent = "Welcome, " + displayName.split(" ")[0] + ".";
  $("userName").textContent = displayName;
  $("userEmail").textContent = user.email || "";
  $("userAvatar").src = avatar;
  $("headerAvatar").src = avatar;
  loadProjects();
}
function showSignedOut() {
  currentUser = null;
  projects = [];
  $("appShell").hidden = true;
  $("authScreen").hidden = false;
  $("googleSignIn").disabled = false;
  $("googleSignIn").textContent = "G  Continue with Google";
}

async function loadProjects() {
  if (!currentUser) return;
  $("projects").innerHTML = '<div class="loading">Loading your projects…</div>';
  const { data, error } = await supabase.from("projects")
    .select("id,name,url,type,created_at")
    .order("created_at", { ascending: false });
  if (error) {
    $("projects").innerHTML = '<div class="empty">Could not load projects. ' + escapeHtml(error.message) + '</div>';
    $("projectFoot").textContent = "Sync error";
    return;
  }
  projects = data || [];
  renderProjects();
}

function renderProjects() {
  $("projectCount").textContent = projects.length;
  $("websiteCount").textContent = projects.filter(p => p.type === "Website").length;
  $("gameCount").textContent = projects.filter(p => p.type === "Game").length;
  $("projectFoot").textContent = projects.length + (projects.length === 1 ? " project" : " projects");
  $("projectNav").innerHTML = projects.slice(0, 8).map(p =>
    '<div class="project-nav"><span class="project-dot"></span><span>' + escapeHtml(p.name) + '</span></div>'
  ).join("");
  if (!projects.length) {
    $("projects").innerHTML = '<div class="empty-state"><div class="empty-icon">◈</div><b>Your workspace is ready.</b><p>Add your first project to start organizing what you build.</p><button class="primary" id="emptyAdd">＋ Add your first project</button></div>';
    $("emptyAdd").addEventListener("click", openAddModal);
    return;
  }
  $("projects").innerHTML = projects.map(p => {
    const date = new Date(p.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    const safeUrl = p.url ? escapeHtml(p.url) : "No URL added";
    return '<div class="project-row">' +
      '<div class="project-title"><div class="project-icon">' + (p.type === "Game" ? "⌘" : "◈") + '</div><div><b>' + escapeHtml(p.name) + '</b><small>' + safeUrl + '</small></div></div>' +
      '<span class="type-chip">' + escapeHtml(p.type) + '</span><span class="date-chip">' + date + '</span>' +
      '<div class="row-actions"><button class="row-action edit-project" data-id="' + p.id + '">Edit</button><button class="row-action delete-project" data-id="' + p.id + '">Delete</button></div></div>';
  }).join("");
}

function openAddModal() {
  editingProjectId = null;
  $("projectForm").reset();
  $("modalTitle").textContent = "Add a project";
  $("saveProject").textContent = "Save project →";
  $("formError").textContent = "";
  $("modal").classList.add("show");
  $("name").focus();
}
function openEditModal(project) {
  editingProjectId = project.id;
  $("projectForm").reset();
  $("modalTitle").textContent = "Edit project";
  $("saveProject").textContent = "Save changes →";
  $("name").value = project.name;
  $("url").value = project.url || "";
  $("type").value = project.type;
  $("formError").textContent = "";
  $("modal").classList.add("show");
}
function closeModal() { $("modal").classList.remove("show"); }

async function saveProject(event) {
  event.preventDefault();
  if (!currentUser) return;
  const button = $("saveProject");
  const payload = {
    name: $("name").value.trim(),
    url: $("url").value.trim() || null,
    type: $("type").value
  };
  if (!payload.name) return;
  setBusy(button, true, "Saving…");
  $("formError").textContent = "";
  let result;
  if (editingProjectId) {
    result = await supabase.from("projects").update(payload).eq("id", editingProjectId).select().single();
  } else {
    result = await supabase.from("projects").insert({ ...payload, user_id: currentUser.id }).select().single();
  }
  setBusy(button, false);
  if (result.error) {
    $("formError").textContent = result.error.message;
    return;
  }
  closeModal();
  toast(editingProjectId ? "Project updated." : "Project saved.");
  await loadProjects();
}
async function deleteProject(id) {
  const project = projects.find(p => p.id === id);
  if (!project || !window.confirm('Delete "' + project.name + '" from your workspace?')) return;
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) { toast("Could not delete project: " + error.message); return; }
  toast("Project deleted.");
  await loadProjects();
}

$("googleSignIn").addEventListener("click", signInWithGoogle);
$("signOut").addEventListener("click", signOut);
$("addProject").addEventListener("click", openAddModal);
$("addProject2").addEventListener("click", openAddModal);
$("sideAdd").addEventListener("click", openAddModal);
$("closeModal").addEventListener("click", closeModal);
$("modal").addEventListener("click", e => { if (e.target === $("modal")) closeModal(); });
$("projectForm").addEventListener("submit", saveProject);
$("refreshProjects").addEventListener("click", loadProjects);
$("projects").addEventListener("click", e => {
  const edit = e.target.closest(".edit-project");
  const remove = e.target.closest(".delete-project");
  if (edit) {
    const project = projects.find(p => p.id === edit.dataset.id);
    if (project) openEditModal(project);
  }
  if (remove) deleteProject(remove.dataset.id);
});

supabase.auth.onAuthStateChange((event, session) => {
  if (session?.user) showSignedIn(session.user);
  else if (event === "SIGNED_OUT") showSignedOut();
});
(async function init() {
  const { data, error } = await supabase.auth.getSession();
  if (error) showAuthError(error.message);
  if (data.session?.user) showSignedIn(data.session.user);
  else showSignedOut();
})();
