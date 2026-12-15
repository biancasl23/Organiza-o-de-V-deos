import {
  firebaseConfig, googleClientId, authorizedEmails, driveFolderName, isConfigured,
} from "./firebase-config.js";
import { DriveClient } from "./drive.js";

const $ = (id) => document.getElementById(id);
const CATEGORIES = { non_shop: "Non-Shop", tiktok_shop: "TikTok Shop" };
const STAGES = {
  para_editar: "Para editar",
  editado: "Editado",
  entregue: "Entregue",
  postado: "Postado",
};
const STAGE_ORDER = ["para_editar", "editado", "entregue", "postado"];
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Tela de configuração (sem Firebase configurado) ----------
if (!isConfigured) {
  $("setup-screen").classList.remove("hidden");
  throw new Error("Firebase ainda não configurado (veja README.md).");
}

const { initializeApp } = await import(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"
);
const {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged,
} = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
const {
  getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, setDoc,
  onSnapshot, query, orderBy, serverTimestamp, writeBatch,
} = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const drive = new DriveClient(googleClientId);

let currentUser = null;
let videos = [];        // demandas (tempo real)
let uploads = [];       // vídeos prontos no Drive (tempo real)
let driveSettings = {}; // IDs das pastas salvos
let activeTab = "todos";
let selected = new Set();
let unsubscribers = [];

// ---------- Login ----------
$("login-btn").addEventListener("click", async () => {
  $("login-error").classList.add("hidden");
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (e) {
    showLoginError("Não consegui entrar: " + e.message);
  }
});
$("logout-btn").addEventListener("click", () => signOut(auth));

function showLoginError(msg) {
  const el = $("login-error");
  el.textContent = msg;
  el.classList.remove("hidden");
}

onAuthStateChanged(auth, (user) => {
  unsubscribers.forEach((u) => u());
  unsubscribers = [];
  if (!user) {
    currentUser = null;
    $("app-screen").classList.add("hidden");
    $("login-screen").classList.remove("hidden");
    return;
  }
  if (!authorizedEmails.includes(user.email)) {
    showLoginError(
      `O e-mail ${user.email} não está autorizado neste sistema. ` +
      "Entre com um dos e-mails autorizados."
    );
    signOut(auth);
    return;
  }
  currentUser = user;
  $("user-email").textContent = user.email;
  $("login-screen").classList.add("hidden");
  $("app-screen").classList.remove("hidden");
  subscribe();
});

function subscribe() {
  unsubscribers.push(
    onSnapshot(query(collection(db, "videos"), orderBy("createdAt", "desc")), (snap) => {
      videos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    })
  );
  unsubscribers.push(
    onSnapshot(query(collection(db, "driveUploads"), orderBy("uploadedAt", "desc")), (snap) => {
      uploads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderDriveList();
      renderDriveSelect();
    })
  );
  unsubscribers.push(
    onSnapshot(doc(db, "settings", "drive"), (snap) => {
      driveSettings = snap.exists() ? snap.data() : {};
      renderDriveList();
    })
  );
}

// ---------- Contadores ----------
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}
function countIn(list, days) {
  const from = daysAgo(days);
  return list.filter((v) => (v.createdDate || "") >= from).length;
}
function renderCounters() {
  const groups = [
    ["Non-Shop", videos.filter((v) => v.category === "non_shop")],
    ["TikTok Shop", videos.filter((v) => v.category === "tiktok_shop")],
    ["Total", videos],
  ];
  $("counters").innerHTML = groups.map(([label, list]) => `
    <div class="counter-card">
      <h3>${label}</h3>
      <div class="counter-nums">
        <div><b>${countIn(list, 7)}</b><span>7 dias</span></div>
        <div><b>${countIn(list, 15)}</b><span>15 dias</span></div>
        <div><b>${countIn(list, 30)}</b><span>1 mês</span></div>
        <div><b>${list.length}</b><span>total</span></div>
      </div>
    </div>`).join("");
}

// ---------- Lista de vídeos ----------
function visibleVideos() {
  const term = $("search").value.trim().toLowerCase();
  const cat = $("filter-category").value;
  return videos.filter((v) => {
    if (activeTab !== "todos" && activeTab !== "drive" && v.stage !== activeTab) return false;
    if (cat && v.category !== cat) return false;
    if (term) {
      const hay = `${v.title} ${v.number} ${String(v.number).padStart(3, "0")}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });
}

function stageButtons(v) {
  const btns = [];
  if (v.stage === "para_editar") {
    btns.push(`<button class="btn btn-small" data-act="advance" data-id="${v.id}">Marcar editado →</button>`);
  } else if (v.stage === "editado") {
    btns.push(`<button class="btn btn-small btn-primary" data-act="send-drive" data-id="${v.id}">📁 Enviar pelo Drive</button>`);
    btns.push(`<button class="btn btn-small" data-act="back" data-id="${v.id}">← Voltar</button>`);
  } else if (v.stage === "entregue") {
    btns.push(`<button class="btn btn-small btn-primary" data-act="advance" data-id="${v.id}">Marcar postado ✓</button>`);
  } else if (v.stage === "postado") {
    btns.push(`<button class="btn btn-small" data-act="back" data-id="${v.id}">← Voltar pra Entregue</button>`);
  }
  btns.push(`<button class="btn btn-small btn-ghost" data-act="edit" data-id="${v.id}">Editar</button>`);
  return btns.join("");
}

function render() {
  renderCounters();
  renderDriveSelect();
  const list = visibleVideos();
  $("empty-msg").classList.toggle("hidden", list.length > 0);
  $("video-list").innerHTML = list.map((v) => {
    const overdue = v.deadline && v.deadline < today() &&
      v.stage !== "entregue" && v.stage !== "postado";
    const dates = STAGE_ORDER
      .filter((s) => v.stageDates?.[s])
      .map((s) => `${STAGES[s]}: ${fmtDate(v.stageDates[s])}`)
      .join(" · ");
    return `
    <article class="video-card">
      <input type="checkbox" data-select="${v.id}" ${selected.has(v.id) ? "checked" : ""} />
      <div class="video-main">
        <div class="video-title">
          <span class="badge badge-${v.category}">${CATEGORIES[v.category] || v.category}</span>
          <span class="badge badge-stage">${STAGES[v.stage] || v.stage}</span>
          Vídeo ${String(v.number).padStart(3, "0")} — ${esc(v.title)}
        </div>
        <div class="video-meta">
          ${dates ? esc(dates) : ""}
          ${v.deadline ? ` · Prazo: <span class="${overdue ? "overdue" : ""}">${fmtDate(v.deadline)}${overdue ? " (atrasado!)" : ""}</span>` : ""}
          ${v.link ? ` · <a href="${esc(v.link)}" target="_blank" rel="noopener">link</a>` : ""}
          ${v.notes ? `<br>${esc(v.notes)}` : ""}
        </div>
        <div class="video-actions">${stageButtons(v)}</div>
      </div>
    </article>`;
  }).join("");
  renderBatchBar();
}

function renderBatchBar() {
  const bar = $("batch-bar");
  bar.classList.toggle("hidden", selected.size === 0);
  $("batch-count").textContent = `${selected.size} selecionado(s)`;
}

// ---------- Mudanças de etapa ----------
// REGRA: "entregue" NUNCA é manual. Só o upload confirmado no Drive marca.
// "postado" é manual (trabalho do sócio).
async function setStage(v, newStage) {
  if (newStage === "entregue") {
    alert("Entregue é automático: acontece quando o vídeo é enviado pro Drive.");
    return;
  }
  const stageDates = { ...(v.stageDates || {}), [newStage]: today() };
  await updateDoc(doc(db, "videos", v.id), { stage: newStage, stageDates });
}

async function advance(v) {
  if (v.stage === "para_editar") return setStage(v, "editado");
  if (v.stage === "editado") { openDriveFor(v.id); return; }
  if (v.stage === "entregue") return setStage(v, "postado");
}
async function goBack(v) {
  if (v.stage === "editado") return setStage(v, "para_editar");
  if (v.stage === "postado") {
    // Volta pra entregue mantendo a data original da entrega.
    await updateDoc(doc(db, "videos", v.id), { stage: "entregue" });
  }
}

$("video-list").addEventListener("click", async (e) => {
  const check = e.target.closest("[data-select]");
  if (check) {
    check.checked ? selected.add(check.dataset.select) : selected.delete(check.dataset.select);
    renderBatchBar();
    return;
  }
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const v = videos.find((x) => x.id === btn.dataset.id);
  if (!v) return;
  if (btn.dataset.act === "advance") await advance(v);
  if (btn.dataset.act === "back") await goBack(v);
  if (btn.dataset.act === "send-drive") openDriveFor(v.id);
  if (btn.dataset.act === "edit") openEdit(v);
});

$("batch-advance").addEventListener("click", async () => {
  const chosen = videos.filter((v) => selected.has(v.id));
  let skipped = 0;
  for (const v of chosen) {
    if (v.stage === "para_editar") await setStage(v, "editado");
    else if (v.stage === "entregue") await setStage(v, "postado");
    else skipped++; // editado só avança pelo Drive; postado é o fim
  }
  selected.clear();
  render();
  if (skipped) alert(`${skipped} vídeo(s) não avançaram: "Editado" só vira "Entregue" pelo envio ao Drive.`);
});
$("batch-delete").addEventListener("click", async () => {
  if (!confirm(`Excluir ${selected.size} demanda(s) definitivamente?`)) return;
  const batch = writeBatch(db);
  selected.forEach((id) => batch.delete(doc(db, "videos", id)));
  await batch.commit();
  selected.clear();
  render();
});
$("batch-clear").addEventListener("click", () => { selected.clear(); render(); });

// ---------- Abas, busca e filtro ----------
$("tabs").addEventListener("click", (e) => {
  const tab = e.target.closest("[data-tab]");
  if (!tab) return;
  activeTab = tab.dataset.tab;
  document.querySelectorAll(".tab").forEach((t) =>
    t.classList.toggle("active", t === tab));
  $("videos-area").classList.toggle("hidden", activeTab === "drive");
  $("drive-area").classList.toggle("hidden", activeTab !== "drive");
  render();
});
$("search").addEventListener("input", render);
$("filter-category").addEventListener("change", render);

// ---------- Nova demanda (em leva, numerada) ----------
$("add-btn").addEventListener("click", () => $("add-modal").classList.remove("hidden"));
$("add-cancel").addEventListener("click", () => $("add-modal").classList.add("hidden"));
$("add-save").addEventListener("click", async () => {
  const category = $("add-category").value;
  const title = $("add-title").value.trim();
  const quantity = Math.max(1, Math.min(100, parseInt($("add-quantity").value, 10) || 1));
  const stage = $("add-stage").value; // para_editar ou editado (nunca entregue)
  const deadline = $("add-deadline").value || null;
  if (!title) { alert("Dê um título pra demanda."); return; }

  const maxNumber = videos
    .filter((v) => v.category === category)
    .reduce((max, v) => Math.max(max, v.number || 0), 0);

  const batch = writeBatch(db);
  for (let i = 1; i <= quantity; i++) {
    const ref = doc(collection(db, "videos"));
    batch.set(ref, {
      title: quantity > 1 ? `${title} ${i}` : title,
      category,
      number: maxNumber + i,
      stage,
      stageDates: { para_editar: today(), ...(stage === "editado" ? { editado: today() } : {}) },
      deadline,
      link: "",
      notes: "",
      createdDate: today(),
      createdAt: serverTimestamp(),
      createdBy: currentUser.email,
    });
  }
  await batch.commit();
  $("add-modal").classList.add("hidden");
  $("add-title").value = "";
  $("add-quantity").value = "1";
});

// ---------- Editar demanda ----------
let editingId = null;
function openEdit(v) {
  editingId = v.id;
  $("edit-title").value = v.title || "";
  $("edit-category").value = v.category;
  // Etapa: nunca oferece "entregue" como escolha manual.
  const options = ["para_editar", "editado", "postado"];
  if (v.stage === "entregue") options.splice(2, 0, "entregue");
  $("edit-stage").innerHTML = options.map((s) =>
    `<option value="${s}" ${s === v.stage ? "selected" : ""} ${s === "entregue" ? "disabled" : ""}>
       ${STAGES[s]}${s === "entregue" ? " (automático pelo Drive)" : ""}
     </option>`).join("");
  for (const s of STAGE_ORDER) {
    $(`edit-date-${s}`).value = v.stageDates?.[s] || "";
  }
  $("edit-deadline").value = v.deadline || "";
  $("edit-link").value = v.link || "";
  $("edit-notes").value = v.notes || "";
  $("edit-modal").classList.remove("hidden");
}
$("edit-cancel").addEventListener("click", () => $("edit-modal").classList.add("hidden"));
$("edit-save").addEventListener("click", async () => {
  const v = videos.find((x) => x.id === editingId);
  if (!v) return;
  const stage = $("edit-stage").value;
  if (stage === "entregue" && v.stage !== "entregue") {
    alert("Entregue é automático pelo Drive.");
    return;
  }
  const stageDates = { ...(v.stageDates || {}) };
  for (const s of ["para_editar", "editado", "postado"]) {
    const val = $(`edit-date-${s}`).value;
    if (val) stageDates[s] = val; else delete stageDates[s];
  }
  if (stage !== v.stage && !stageDates[stage]) stageDates[stage] = today();
  await updateDoc(doc(db, "videos", editingId), {
    title: $("edit-title").value.trim() || v.title,
    category: $("edit-category").value,
    stage,
    stageDates,
    deadline: $("edit-deadline").value || null,
    link: $("edit-link").value.trim(),
    notes: $("edit-notes").value.trim(),
  });
  $("edit-modal").classList.add("hidden");
});
$("edit-delete").addEventListener("click", async () => {
  if (!confirm("Excluir esta demanda definitivamente?")) return;
  await deleteDoc(doc(db, "videos", editingId));
  $("edit-modal").classList.add("hidden");
});

// ---------- Aba Drive ----------
function openDriveFor(videoId) {
  document.querySelector('[data-tab="drive"]').click();
  $("drive-video-select").value = videoId;
}

function renderDriveSelect() {
  const sel = $("drive-video-select");
  const current = sel.value;
  const pending = videos.filter((v) => v.stage === "para_editar" || v.stage === "editado");
  sel.innerHTML = pending.length
    ? pending.map((v) =>
        `<option value="${v.id}">${CATEGORIES[v.category]} — Vídeo ${String(v.number).padStart(3, "0")} — ${esc(v.title)} (${STAGES[v.stage]})</option>`
      ).join("")
    : `<option value="">Nenhuma demanda aguardando envio</option>`;
  if (current && pending.some((v) => v.id === current)) sel.value = current;
}

function renderDriveList() {
  const folderLink = driveSettings.folderLink;
  $("drive-folder-link").innerHTML = folderLink
    ? `Pasta: <a href="${esc(folderLink)}" target="_blank" rel="noopener">${esc(driveFolderName)}</a>`
    : "A pasta do Drive é criada no primeiro envio.";
  $("drive-empty").classList.toggle("hidden", uploads.length > 0);
  $("drive-list").innerHTML = uploads.map((u) => `
    <div class="drive-item">
      <span>
        <span class="badge badge-${u.category}">${CATEGORIES[u.category] || u.category}</span>
        <a href="${esc(u.webViewLink)}" target="_blank" rel="noopener">${esc(u.fileName)}</a>
        <span class="muted small"> · ${fmtDate(u.uploadedDate)} · por ${esc(u.uploadedBy || "")}</span>
      </span>
    </div>`).join("");
}

$("drive-upload-btn").addEventListener("click", async () => {
  const videoId = $("drive-video-select").value;
  const file = $("drive-file").files[0];
  const errEl = $("drive-error");
  const okEl = $("drive-success");
  errEl.classList.add("hidden");
  okEl.classList.add("hidden");

  const v = videos.find((x) => x.id === videoId);
  if (!v) { errEl.textContent = "Escolha a demanda vinculada."; errEl.classList.remove("hidden"); return; }
  if (!file) { errEl.textContent = "Escolha o arquivo do vídeo."; errEl.classList.remove("hidden"); return; }
  if (googleClientId.includes("COLE_AQUI")) {
    errEl.textContent = "Falta configurar o Client ID do Google Drive (veja o README).";
    errEl.classList.remove("hidden");
    return;
  }

  const btn = $("drive-upload-btn");
  btn.disabled = true;
  btn.textContent = "Enviando… não feche a página";
  $("drive-progress-wrap").classList.remove("hidden");
  const setProgress = (pct) => {
    $("drive-progress-bar").style.width = pct + "%";
    $("drive-progress-text").textContent = `Enviando… ${pct}%`;
  };
  setProgress(0);

  try {
    // 1) Garante pasta principal + subpastas e salva os IDs pros dois usarem.
    const { main, sub } = await drive.ensureStructure(driveFolderName, driveSettings);
    await setDoc(doc(db, "settings", "drive"), {
      folderId: main.id,
      folderLink: main.webViewLink || driveSettings.folderLink || "",
      subfolders: { non_shop: sub.non_shop.id, tiktok_shop: sub.tiktok_shop.id },
      updatedBy: currentUser.email,
    }, { merge: true });

    // 2) Envia renomeado pra subpasta da categoria.
    const ext = (file.name.match(/\.[^.]+$/) || [".mp4"])[0];
    const fileName = `${CATEGORIES[v.category]} — Vídeo ${String(v.number).padStart(3, "0")} — ${v.title}${ext}`;
    const created = await drive.uploadFile(file, sub[v.category].id, fileName, setProgress);
    const info = await drive.getFile(created.id).catch(() => created);

    // 3) Registra na lista de prontos (visível pros dois em tempo real).
    await addDoc(collection(db, "driveUploads"), {
      videoId: v.id,
      category: v.category,
      number: v.number,
      title: v.title,
      fileName,
      driveFileId: created.id,
      webViewLink: info.webViewLink || "",
      sizeBytes: Number(info.size || file.size),
      uploadedDate: today(),
      uploadedAt: serverTimestamp(),
      uploadedBy: currentUser.email,
    });

    // 4) SÓ AGORA, com o envio confirmado, marca ENTREGUE automaticamente.
    if (v.stage !== "postado") {
      await updateDoc(doc(db, "videos", v.id), {
        stage: "entregue",
        stageDates: {
          ...(v.stageDates || {}),
          editado: v.stageDates?.editado || today(),
          entregue: today(),
        },
      });
    }

    okEl.textContent = `Pronto! "${fileName}" está no Drive e a demanda foi marcada como Entregue. 🎉`;
    okEl.classList.remove("hidden");
    $("drive-file").value = "";
  } catch (e) {
    errEl.textContent = "Não consegui enviar: " + e.message;
    errEl.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Enviar pro Drive";
    setTimeout(() => $("drive-progress-wrap").classList.add("hidden"), 1500);
  }
});
