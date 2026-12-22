const cfg = window.PARISH_CONFIG || {};
const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
let currentUser = null, posts = [], editingImage = null;
const $ = id => document.getElementById(id);
const F = id => $(id) || document.createElement("input");
const on = (id, ev, fn) => { const e = $(id); if (e) e.addEventListener(ev, fn); };
const msg = (id, t) => { $(id).textContent = t; };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isVideo = u => /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(u || "");

/* entrada */
function showApp(user) {
  currentUser = user;
  $("loginView").hidden = true;
  $("appView").hidden = false;
  $("userEmail").textContent = user.email || "Administrador";
  loadPosts();
  loadSettings();
  loadPastorais();
  loadFesta();
  loadCantina();
  purgeOldLogs();
}
async function init() {
  if (!db) { msg("loginMsg", "Configure a URL e a chave pública do Supabase em public/config.js."); return; }
  const { data } = await db.auth.getSession();
  if (data.session) showApp(data.session.user);
}
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return msg("loginMsg", "Configure o Supabase primeiro.");
  msg("loginMsg", "Verificando acesso...");
  const { data, error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
  if (error) return msg("loginMsg", error.message);
  showApp(data.user);
});
$("logoutBtn").addEventListener("click", async () => { await db?.auth.signOut(); location.reload(); });

/* abas */
document.querySelectorAll(".side-link").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll(".side-link").forEach(x => x.classList.toggle("selected", x === b));
  document.querySelectorAll(".tab-content").forEach(x => { x.hidden = true; });
  $(b.dataset.tab + "Tab").hidden = false;
  $("pageTitle").textContent = { posts: "Publicações", settings: "Informações do site", users: "Administradores", history: "Histórico", theme: "Personalização do site", cantina: "Cantina", festa: "Cardápio festas", secretaria: "Secretaria", clero: "Nosso Clero", paroquia: "Nossa Paróquia", pastorais: "Pastorais" }[b.dataset.tab];
}));

/* senha para abrir Administradores e Histórico (vale para as duas até sair delas) */
const USERS_HASH = "9f2b6098bd980ed32b6116cd3bc02c9dccafad5d3fa6572789225264ea60bdd3";
const LOCKED_TABS = { users: "Administradores", history: "Histórico" };
let unlocked = false, pendingBtn = null;
async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
document.querySelectorAll(".side-link").forEach(b => {
  const tab = b.dataset.tab;
  if (LOCKED_TABS[tab]) {
    b.addEventListener("click", e => {
      if (unlocked) return;
      e.stopImmediatePropagation();
      pendingBtn = b;
      $("lockTitle").textContent = LOCKED_TABS[tab];
      $("lockText").textContent = "Digite a senha para abrir esta área.";
      $("lockInput").value = ""; msg("lockMsg", ""); setEye(false);
      $("lockModal").hidden = false; $("lockInput").focus();
    }, true);
  } else {
    b.addEventListener("click", () => { unlocked = false; });
  }
});
on("lockForm", "submit", async e => {
  e.preventDefault();
  try {
    if (await sha256($("lockInput").value) === USERS_HASH) { unlocked = true; $("lockModal").hidden = true; if (pendingBtn) pendingBtn.click(); }
    else msg("lockMsg", "Senha incorreta.");
  } catch (err) { msg("lockMsg", "Não foi possível verificar a senha neste navegador."); }
});
on("lockCancel", "click", () => { $("lockModal").hidden = true; });
function setEye(show) {
  const i = $("lockInput"), b = $("lockEye"); if (!i || !b) return;
  i.type = show ? "text" : "password";
  b.classList.toggle("shown", show);
  b.setAttribute("aria-label", show ? "Esconder senha" : "Mostrar senha");
  b.title = show ? "Esconder senha" : "Mostrar senha";
}
on("lockEye", "click", () => { setEye($("lockInput").type === "password"); $("lockInput").focus(); });
on("lockClose", "click", () => { $("lockModal").hidden = true; });
$("lockModal")?.addEventListener("click", e => { if (e.target.id === "lockModal") $("lockModal").hidden = true; });

/* publicações */
async function loadPosts() {
  if (!db) return;
  const { data, error } = await db.from("posts").select("*").order("created_at", { ascending: false });
  if (error) {
    $("postsList").innerHTML = '<p class="muted">Não foi possível carregar. Verifique a configuração do banco e as políticas SQL.</p>';
    return;
  }
  posts = data || [];
  $("postTotal").textContent = posts.length;
  $("postPublished").textContent = posts.filter(p => p.published).length;
  $("postFeatured").textContent = posts.filter(p => p.featured).length;
  const thumb = p => p.image_url
    ? (isVideo(p.image_url) ? `<video src="${esc(p.image_url)}#t=0.1" preload="metadata" muted></video>` : `<img src="${esc(p.image_url)}" alt="">`)
    : `<div class="post-thumb"><img src="../public/assets/logo preta.png" alt=""></div>`;
  $("postsList").innerHTML = posts.length ? posts.map(p => `
    <article class="post-row">
      <div>${thumb(p)}</div>
      <div>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.category)} · ${p.published ? "Publicado" : "Rascunho"} · ${new Date(p.created_at).toLocaleDateString("pt-BR")}${p.featured ? " · Em destaque" : ""}</p>
      </div>
      <div class="post-actions">
        <button data-edit="${p.id}">EDITAR</button>
        <button class="delete" data-delete="${p.id}">EXCLUIR</button>
      </div>
    </article>`).join("") : '<p class="muted">Nenhuma publicação cadastrada ainda.</p>';
}
$("postsList").addEventListener("click", e => {
  const edit = e.target.dataset.edit, del = e.target.dataset.delete;
  if (edit) openEditor(posts.find(p => p.id === edit));
  if (del) deletePost(del);
});
function openEditor(p = null) {
  $("postForm").reset();
  $("postId").value = p?.id || "";
  $("modalTitle").textContent = p ? "Editar publicação" : "Nova publicação";
  $("postTitle").value = p?.title || "";
  $("postCategory").value = p?.category || "Avisos";
  $("postUrl").value = p?.external_url || "";
  {
    /* avisos antigos tinham nome e telefone no mesmo campo; separa para o formulário novo */
    const raw = (p?.contact || "").trim(), pm = raw.match(/[+(]?\d[\d\s().+-]{7,}\d/);
    const nm = pm ? raw.replace(pm[0], "").replace(/^[\s,:;\-\u2013]+|[\s,:;\-\u2013]+$/g, "") : "";
    $("postContactName").value = p?.contact_name || nm;
    $("postContact").value = p?.contact_name ? raw : (pm ? pm[0] : raw);
  }
  $("postBody").value = p?.body || "";
  $("postFeaturedCheck").checked = p?.featured ?? false;
  editingImage = p?.image_url || null;
    $("imagePreview").innerHTML = editingImage ? previewHtml(esc(editingImage), isVideo(editingImage)) : "";
  $("postMsg").textContent = "";
  $("postModal").hidden = false;
}
$("newPostBtn").addEventListener("click", () => openEditor());
$("closeModal").addEventListener("click", () => { $("postModal").hidden = true; });
$("cancelPost").addEventListener("click", () => { $("postModal").hidden = true; });
const previewHtml = (url, video) => video
  ? `<video src="${url}" controls playsinline style="max-width:260px;max-height:180px"></video>`
  : `<img src="${url}" alt="Prévia">`;
$("postImage").addEventListener("change", () => {
  const f = $("postImage").files[0];
  if (!f) return;
  if (f.size > 50 * 1024 * 1024) {
    $("postImage").value = ""; $("imagePreview").innerHTML = "";
    return msg("postMsg", "O arquivo tem mais de 50 MB. Escolha um menor ou comprima o vídeo.");
  }
  msg("postMsg", "");
  $("imagePreview").innerHTML = previewHtml(URL.createObjectURL(f), f.type.startsWith("video/"));
});
$("postForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return;
  const id = $("postId").value;
  let image_url = editingImage;
  const file = await prep($("postImage").files[0]);
  if (file) {
    msg("postMsg", "Enviando arquivo, aguarde...");
    $("savePostBtn").disabled = true;
    const ext = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${Date.now()}-${crypto.randomUUID()}.${ext || "jpg"}`;
    const up = await db.storage.from("parish-images").upload(path, file, { upsert: false });
    if (up.error) { $("savePostBtn").disabled = false; return msg("postMsg", "Erro ao enviar o arquivo: " + up.error.message); }
    image_url = db.storage.from("parish-images").getPublicUrl(path).data.publicUrl;
  }
  const row = {
    title: $("postTitle").value.trim(),
    category: $("postCategory").value,
    body: $("postBody").value.trim(),
    external_url: $("postUrl").value.trim() || null,
    contact: $("postContact").value.trim() || null,
    contact_name: $("postContactName").value.trim() || null,
    image_url,
    published: true,
    featured: $("postFeaturedCheck").checked,
    updated_at: new Date().toISOString()
  };
  const result = id ? await db.from("posts").update(row).eq("id", id) : await db.from("posts").insert(row);
  $("savePostBtn").disabled = false;
  if (result.error) return msg("postMsg", "Não foi possível salvar: " + result.error.message);
  logAct(id ? "Editou" : "Publicou", "Avisos", row.title);
  $("postModal").hidden = true;
  await loadPosts();
});
async function deletePost(id) {
  if (!confirm("Tem certeza de que deseja excluir esta publicação?")) return;
  const oldPost = posts.find(p => p.id === id);
  const { error } = await db.from("posts").delete().eq("id", id);
  if (error) alert(error.message); else { logAct("Excluiu", "Avisos", (oldPost && oldPost.title) || "aviso"); loadPosts(); }
}

/* informações do site */
function norm(s) {
  const l = s.links || {};
  const social = Array.isArray(s.social) ? s.social : [
    [l.parishInstagram, "Instagram da paróquia"],
    [l.priest1Instagram, "Instagram do padre" + (l.priest1Name ? " " + l.priest1Name : "")],
    [l.priest2Instagram, "Instagram do padre" + (l.priest2Name ? " " + l.priest2Name : "")],
    [l.facebook, "Facebook"]
  ].filter(x => x[0]).map(x => ({ label: x[1], url: x[0] }));
  const contacts = Array.isArray(s.contacts) ? s.contacts : (l.whatsapp ? [{ label: "WhatsApp da secretaria", url: l.whatsapp }] : []);
  return { social, contacts, exame: l.exame || "", schedule: s.mass_schedule || "" };
}
/* linhas que podem mudar de posição: contatos e redes sociais */
const GRIP = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="5" cy="3.5" r="1.5"/><circle cx="11" cy="3.5" r="1.5"/><circle cx="5" cy="8" r="1.5"/><circle cx="11" cy="8" r="1.5"/><circle cx="5" cy="12.5" r="1.5"/><circle cx="11" cy="12.5" r="1.5"/></svg>';
let drag = null;

function addRow(boxId, labelPh, urlPh, item = {}) {
  const box = $(boxId); if (!box) return;
  const row = document.createElement("div");
  row.className = "row sortable-row";
  row.innerHTML = `
    <button type="button" class="drag-handle" aria-label="Arrastar para mudar a posição" title="Arraste para mudar a posição">${GRIP}</button>
    <input class="r-label" placeholder="${labelPh}">
    <input class="r-url" placeholder="${urlPh}">
    <button type="button" class="secondary rm">Remover</button>`;
  row.querySelector(".r-label").value = item.label || "";
  row.querySelector(".r-url").value = item.url || "";
  row.querySelector(".rm").addEventListener("click", () => row.remove());
  sortable(row, box);
  box.append(row);
}

function moveRow(box, row, before) {
  if ((before || null) === row.nextElementSibling) return false;
  const rows = [...box.children];
  const tops = new Map(rows.map(r => [r, r.getBoundingClientRect().top]));
  box.insertBefore(row, before || null);
  rows.forEach(r => {
    const dy = tops.get(r) - r.getBoundingClientRect().top;
    if (!dy) return;
    r.style.transition = "none";
    r.style.transform = `translateY(${dy}px)`;
    r.getBoundingClientRect();
    r.style.transition = "transform .18s ease";
    r.style.transform = "";
    setTimeout(() => { r.style.transition = ""; }, 220);
  });
  msg("settingsMsg", "Ordem alterada. Clique em Salvar configurações para aplicar.");
  return true;
}

function rowAt(box, row, y) {
  const rel = y - box.getBoundingClientRect().top;
  for (const s of box.children) {
    if (s === row) continue;
    if (rel < s.offsetTop + s.offsetHeight / 2) return s;
  }
  return null;
}

function sortable(row, box) {
  const handle = row.querySelector(".drag-handle");

  handle.addEventListener("pointerdown", e => {
    if (e.button || drag) return;
    e.preventDefault();
    drag = { id: e.pointerId, y: e.clientY, raf: 0 };
    row.classList.add("is-dragging");
    document.body.classList.add("dragging-rows");

    const move = ev => { if (drag && ev.pointerId === drag.id) drag.y = ev.clientY; };
    const end = () => {
      if (!drag) return;
      cancelAnimationFrame(drag.raf);
      row.classList.remove("is-dragging");
      document.body.classList.remove("dragging-rows");
      drag = null;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);

    const tick = () => {
      if (!drag) return;
      const edge = 90;
      if (drag.y < edge) scrollBy(0, -Math.ceil((edge - drag.y) / 5));
      else if (drag.y > innerHeight - edge) scrollBy(0, Math.ceil((drag.y - (innerHeight - edge)) / 5));
      moveRow(box, row, rowAt(box, row, drag.y));
      drag.raf = requestAnimationFrame(tick);
    };
    drag.raf = requestAnimationFrame(tick);
  });

  handle.addEventListener("keydown", e => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    if (e.key === "ArrowUp" && row.previousElementSibling) moveRow(box, row, row.previousElementSibling);
    if (e.key === "ArrowDown" && row.nextElementSibling) moveRow(box, row, row.nextElementSibling.nextElementSibling);
    handle.focus();
  });
}
const readRows = boxId => [...$(boxId).querySelectorAll(".row")]
  .map(r => ({ label: r.querySelector(".r-label").value.trim(), url: r.querySelector(".r-url").value.trim() }))
  .filter(x => x.label && x.url);
const addContactRow = item => addRow("contactRows", "Nome do botão (ex: WhatsApp da secretaria)", "Link, telefone ou e-mail", item);
const addSocialRow = item => addRow("socialRows", "Nome do botão (ex: Instagram da paróquia)", "https://instagram.com/...", item);
$("addContact").addEventListener("click", () => addContactRow());
$("addSocial").addEventListener("click", () => addSocialRow());

async function loadSettings() {
  if (!db) return;
  const { data } = await db.from("site_settings").select("value").eq("id", 1).maybeSingle();
  siteValue = data?.value || {};
const n = norm(siteValue);
loadTheme();
  loadSecretaria();
  loadClero();
  loadParoquia();
  $("contactRows").replaceChildren();
  $("socialRows").replaceChildren();
  n.contacts.forEach(addContactRow);
  n.social.forEach(addSocialRow);
  $("sExame").value = n.exame;
  $("sSchedule").value = n.schedule;
}
$("settingsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const value = {
    ...siteValue,
    links: { exame: $("sExame").value.trim() },
    social: readRows("socialRows"),
    mass_schedule: $("sSchedule").value
  };
  const { error } = await db.from("site_settings").upsert({ id: 1, value });
  if (!error) { siteValue = value; logAct("Editou", "Informações do site", "Horários das missas, redes sociais e link do Exame"); }
  msg("settingsMsg", error ? error.message : "Configurações salvas com sucesso!");
});

/* administradores */
$("userForm").addEventListener("submit", async e => {
  e.preventDefault();
  msg("userMsg", "Criando conta...");
  const { data: { session } } = await db.auth.getSession();
  const { data, error } = await db.functions.invoke("smart-task", {
    body: { email: $("newUserEmail").value, password: $("newUserPassword").value },
    headers: { Authorization: `Bearer ${session.access_token}` }
  });
  if (error) {
    let t = error.message;
    try { const b = await error.context.json(); t = b.error || t; } catch (_) {}
    return msg("userMsg", t);
  }
  if (data?.error) return msg("userMsg", data.error);
  logAct("Criou", "Administradores", "Nova conta: " + $("newUserEmail").value.trim());
  msg("userMsg", "Administrador criado com sucesso.");
  $("userForm").reset();
});

/* personalização do site */
const DEFAULT_THEME = { ink: "#14110e", red: "#8e1428", paper: "#f6f1e6" };
const PRESETS = [
  { name: "Padrão", ink: "#14110e", red: "#8e1428", paper: "#f6f1e6" },
  { name: "Tempo comum", ink: "#12201a", red: "#2d6a3e", paper: "#f1f4ec" },
  { name: "Advento", ink: "#1d1630", red: "#5b2c83", paper: "#f4f0f7" },
  { name: "Quaresma", ink: "#211628", red: "#7a3b86", paper: "#f6f0e4" },
  { name: "Natal e Páscoa", ink: "#1a1712", red: "#a8791f", paper: "#faf6ea" }
];
let siteValue = {}, themes = [], activeTheme = null;
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const cur = () => ({ ink: $("cInk").value, red: $("cRed").value, paper: $("cPaper").value });
const same = (a, b) => !!a && !!b && a.ink === b.ink && a.red === b.red && a.paper === b.paper;

function drawPreview() {
  const c = cur(), p = $("themePreview");
  p.style.setProperty("--ink", c.ink); p.style.setProperty("--red", c.red); p.style.setProperty("--paper", c.paper);
  const w = [];
  if (ratio(c.ink, "#f3ecdd") < 4.5) w.push("A parte escura está clara demais para as letras do cabeçalho.");
  if (ratio(c.ink, c.paper) < 4.5) w.push("Os textos ficam difíceis de ler: a parte escura e a parte clara estão parecidas.");
  if (ratio(c.red, "#ffffff") < 3) w.push("A cor da faixa é clara demais para letras brancas.");
  $("themeWarn").textContent = w.join(" ");
}
function setColors(t) { $("cInk").value = t.ink; $("cRed").value = t.red; $("cPaper").value = t.paper; drawPreview(); }
async function persistTheme(okText) {
  const value = { ...siteValue, themes, theme: activeTheme };
  const { error } = await db.from("site_settings").upsert({ id: 1, value });
  if (!error) { siteValue = value; logAct("Editou", "Cores do site", "Cores ou temas atualizados"); }
  msg("themeMsg", error ? error.message : okText);
}
async function applyCurrent() {
  const c = cur(), hit = themes.find(t => same(t, c));
  activeTheme = { ...c, name: hit ? hit.name : "" };
  renderThemes();
  await persistTheme("Cores aplicadas. Atualize o jornal para ver.");
}
function renderThemes() {
  const box = $("themeList"); box.replaceChildren();
  if (!themes.length) { box.append(mk("p", "muted", "Nenhuma combinação salva ainda.")); return; }
  themes.forEach((t, i) => {
    const row = mk("div", "theme-row");
    const sw = mk("span", "sw");
    [t.ink, t.red, t.paper].forEach(c => { const d = mk("i"); d.style.background = c; sw.append(d); });
    row.append(sw, mk("b", null, t.name));
    if (same(t, activeTheme)) row.append(mk("em", "badge", "No site agora"));
    const acts = mk("span", "acts");
    const see = mk("button", "secondary", "Ver prévia"); see.type = "button"; see.onclick = () => setColors(t);
    const apply = mk("button", "secondary", "Aplicar"); apply.type = "button"; apply.onclick = () => { setColors(t); applyCurrent(); };
    const del = mk("button", "secondary rm", "Excluir"); del.type = "button";
    del.onclick = async () => { if (!confirm("Excluir a combinação " + t.name + "?")) return; themes.splice(i, 1); renderThemes(); await persistTheme("Combinação excluída."); };
    acts.append(see, apply, del); row.append(acts); box.append(row);
  });
}
function loadTheme() {
  themes = Array.isArray(siteValue.themes) ? siteValue.themes : [];
  const t = siteValue.theme;
  activeTheme = t && /^#[0-9a-f]{6}$/i.test(t.ink || "") ? t : null;
  setColors(activeTheme || DEFAULT_THEME);
  renderThemes();
}
["cInk", "cRed", "cPaper"].forEach(id => $(id).addEventListener("input", drawPreview));
$("applyTheme").addEventListener("click", applyCurrent);
$("resetTheme").addEventListener("click", () => setColors(DEFAULT_THEME));
$("saveTheme").addEventListener("click", async () => {
  const name = $("themeName").value.trim();
  if (!name) return msg("themeMsg", "Escreva um nome para a combinação.");
  const t = { name, ...cur() };
  const i = themes.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
  if (i >= 0) themes[i] = t; else themes.push(t);
  $("themeName").value = "";
  renderThemes();
  await persistTheme("Combinação salva. Para usar no site, clique em Aplicar.");
});
PRESETS.forEach(p => {
  const b = mk("button", "chip", p.name); b.type = "button";
  b.onclick = () => { setColors(p); $("themeName").value = p.name === "Padrão" ? "" : p.name; };
  $("presets").append(b);
});

/* cantina */
let items = [], itemImage = null, adminCat = "Todos";
const money = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const parsePrice = v => {
  v = String(v).trim().replace(/[^\d.,]/g, "");
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(v);
  return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
async function loadCantina() {
  if (!db || !$("cantinaList")) return;
  const { data, error } = await db.from("cantina_items").select("*").order("name");
  if (error) { $("cantinaList").innerHTML = '<p class="muted">Não foi possível carregar. Confira se o SQL da cantina foi executado no Supabase.</p>'; return; }
  items = data || [];
  renderCantina();
}
function renderCantina() {
  const list = items.filter(i => adminCat === "Todos" || i.category === adminCat);
  $("cantinaList").innerHTML = list.length ? list.map(i => `
    <article class="post-row">
      <div>${i.image_url ? `<img src="${esc(i.image_url)}" alt="">` : `<div class="post-thumb"><img src="../public/assets/logo preta.png" alt=""></div>`}</div>
      <div><h3>${esc(i.name)}</h3><p>${esc(i.category)} · ${money(i.price)}${i.note ? " · " + esc(i.note) : ""}${i.popular ? " · Frequente" : ""}</p></div>
      <div class="post-actions">
        <button data-ci-edit="${i.id}">EDITAR</button>
        <button class="delete" data-ci-del="${i.id}">EXCLUIR</button>
      </div>
    </article>`).join("") : '<p class="muted">Nenhum item nesta categoria.</p>';
}
on("cantinaFilters", "click", e => {
  const b = e.target.closest("button[data-cat]"); if (!b) return;
  adminCat = b.dataset.cat;
  document.querySelectorAll("#cantinaFilters .chip").forEach(x => x.classList.toggle("on", x === b));
  renderCantina();
});
on("cantinaList", "click", e => {
  const ed = e.target.dataset.ciEdit, del = e.target.dataset.ciDel;
  if (ed) openItem(items.find(i => i.id === ed));
  if (del) deleteItem(del);
});
function openItem(i = null) {
  $("itemForm").reset();
  F("itemId").value = i?.id || "";
  msg("itemModalTitle", i ? "Editar item" : "Novo item");
  F("itemName").value = i?.name || "";
  F("itemPrice").value = i ? String(i.price).replace(".", ",") : "";
  F("itemCategory").value = i?.category || "Salgados";
  F("itemNote").value = i?.note || "";
  F("itemPopular").checked = !!(i && i.popular);
  itemImage = i?.image_url || null;
 itemOriginal = itemImage;
  photoPreview("itemPreview", itemImage, () => { itemImage = null; $("itemImage").value = ""; });
  msg("itemMsg", "");
  $("itemModal").hidden = false;
}
on("newItemBtn", "click", () => openItem());
on("closeItem", "click", () => { $("itemModal").hidden = true; });
on("cancelItem", "click", () => { $("itemModal").hidden = true; });
on("itemImage", "change", () => {
  const f = $("itemImage").files[0];
  if (f) photoPreview("itemPreview", URL.createObjectURL(f), () => { itemImage = null; $("itemImage").value = ""; });
});
on("itemForm", "submit", async e => {
  e.preventDefault();
  if (!db) return;
  const price = parsePrice($("itemPrice").value);
  if (price === null) return msg("itemMsg", "Escreva o preço só com números, por exemplo 6,50.");
  const btn = $("saveItemBtn");
  let image_url = itemImage;
  const file = await prepProduct($("itemImage").files[0]);
  if (file) {
    msg("itemMsg", "Enviando foto, aguarde...");
    btn.disabled = true;
    const ext = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `cantina/${Date.now()}-${crypto.randomUUID()}.${ext || "jpg"}`;
    const up = await db.storage.from("parish-images").upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (up.error) { btn.disabled = false; return msg("itemMsg", "Erro ao enviar a foto: " + up.error.message); }
    image_url = db.storage.from("parish-images").getPublicUrl(path).data.publicUrl;
  }
  const row = { name: $("itemName").value.trim(), price, category: $("itemCategory").value, note: F("itemNote").value.trim() || null, popular: F("itemPopular").checked, image_url };
  const id = $("itemId").value;
  const result = id ? await db.from("cantina_items").update(row).eq("id", id) : await db.from("cantina_items").insert(row);
  btn.disabled = false;
  if (result.error) return msg("itemMsg", "Não foi possível salvar: " + result.error.message);
  logAct(id ? "Editou" : "Criou", "Cantina", row.name);
    if (itemOriginal && itemOriginal !== image_url) dropOldPhoto(itemOriginal);
  $("itemModal").hidden = true;
  await loadCantina();
});
async function deleteItem(id) {
  if (!confirm("Tem certeza de que deseja excluir este item?")) return;
  const { data: old } = await db.from("cantina_items").select("name").eq("id", id).maybeSingle();
  const { error } = await db.from("cantina_items").delete().eq("id", id);
  if (error) alert(error.message); else { logAct("Excluiu", "Cantina", (old && old.name) || "item"); loadCantina(); }
} 

/* cardápio festas */
let fItems = [], fImage = null, fCat = "Todos";
const festaUrl = () => new URL("../public/festa.html", location.href).href;
async function loadFesta() {
  if (!db || !$("festaList")) return;
  F("festaLink").value = festaUrl();
  const s = await db.from("site_settings").select("value").eq("id", 1).maybeSingle();
  if (s.data && s.data.value) siteValue = s.data.value;
  F("festaTitle").value = siteValue.festaTitle || "";
  const { data, error } = await db.from("festa_items").select("*").order("name");
  if (error) { $("festaList").innerHTML = '<p class="muted">Não foi possível carregar. Confira se o SQL do cardápio de festas foi executado no Supabase.</p>'; return; }
  fItems = data || [];
  renderFesta();
}
function renderFesta() {
  const list = fItems.filter(i => fCat === "Todos" || i.category === fCat);
  $("festaList").innerHTML = list.length ? list.map(i => `
    <article class="post-row">
      <div>${i.image_url ? `<img src="${esc(i.image_url)}" alt="">` : `<div class="post-thumb"><img src="../public/assets/logo preta.png" alt=""></div>`}</div>
      <div><h3>${esc(i.name)}</h3><p>${esc(i.category)}${i.price != null ? " · " + money(i.price) : ""}${i.note ? " · " + esc(i.note) : ""}</p></div>
      <div class="post-actions">
        <button data-f-edit="${i.id}">EDITAR</button>
        <button class="delete" data-f-del="${i.id}">EXCLUIR</button>
      </div>
    </article>`).join("") : '<p class="muted">Nenhum item nesta categoria.</p>';
}
on("festaFilters", "click", e => {
  const b = e.target.closest("button[data-cat]"); if (!b) return;
  fCat = b.dataset.cat;
  document.querySelectorAll("#festaFilters .chip").forEach(x => x.classList.toggle("on", x === b));
  renderFesta();
});
on("festaList", "click", e => {
  const ed = e.target.dataset.fEdit, del = e.target.dataset.fDel;
  if (ed) openFesta(fItems.find(i => i.id === ed));
  if (del) deleteFesta(del);
});
function openFesta(i = null) {
  $("festaForm").reset();
  F("festaId").value = i?.id || "";
  msg("festaModalTitle", i ? "Editar item" : "Novo item");
  F("festaName").value = i?.name || "";
  F("festaCategory").value = i?.category || "Alimentos";
  F("festaPrice").value = i && i.price != null ? String(i.price).replace(".", ",") : "";
  F("festaNote").value = i?.note || "";
  fImage = i?.image_url || null;
  festaOriginal = fImage;
  photoPreview("festaPreview", fImage, () => { fImage = null; $("festaImage").value = ""; });
  msg("festaMsg", "");
  $("festaModal").hidden = false;
}
on("newFestaBtn", "click", () => openFesta());
on("closeFesta", "click", () => { $("festaModal").hidden = true; });
on("cancelFesta", "click", () => { $("festaModal").hidden = true; });
on("festaImage", "change", () => {
  const f = $("festaImage").files[0];
  if (f) photoPreview("festaPreview", URL.createObjectURL(f), () => { fImage = null; $("festaImage").value = ""; });
});
on("festaForm", "submit", async e => {
  e.preventDefault();
  if (!db) return;
  const raw = $("festaPrice").value.trim();
  const price = raw ? parsePrice(raw) : null;
  if (raw && price === null) return msg("festaMsg", "Escreva o preço só com números, por exemplo 6,50, ou deixe em branco.");
  const btn = $("saveFestaBtn");
  let image_url = fImage;
  const file = await prepProduct($("festaImage").files[0]);
  if (file) {
    msg("festaMsg", "Enviando foto, aguarde...");
    btn.disabled = true;
    const ext = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `festa/${Date.now()}-${crypto.randomUUID()}.${ext || "jpg"}`;
    const up = await db.storage.from("parish-images").upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (up.error) { btn.disabled = false; return msg("festaMsg", "Erro ao enviar a foto: " + up.error.message); }
    image_url = db.storage.from("parish-images").getPublicUrl(path).data.publicUrl;
  }
  const row = { name: $("festaName").value.trim(), category: $("festaCategory").value, price, note: $("festaNote").value.trim() || null, image_url };
  const id = $("festaId").value;
  const result = id ? await db.from("festa_items").update(row).eq("id", id) : await db.from("festa_items").insert(row);
  btn.disabled = false;
  if (result.error) return msg("festaMsg", "Não foi possível salvar: " + result.error.message);
  logAct(id ? "Editou" : "Criou", "Cardápio da festa", row.name);
    if (festaOriginal && festaOriginal !== image_url) dropOldPhoto(festaOriginal);
  $("festaModal").hidden = true;
  await loadFesta();
});
async function deleteFesta(id) {
  if (!confirm("Tem certeza de que deseja excluir este item?")) return;
  const { data: old } = await db.from("festa_items").select("name").eq("id", id).maybeSingle();
  const { error } = await db.from("festa_items").delete().eq("id", id);
  if (error) alert(error.message); else { logAct("Excluiu", "Cardápio da festa", (old && old.name) || "item"); loadFesta(); }
}
on("festaTitleForm", "submit", async e => {
  e.preventDefault();
  const value = { ...siteValue, festaTitle: $("festaTitle").value.trim() };
  const { error } = await db.from("site_settings").upsert({ id: 1, value });
  if (!error) { siteValue = value; logAct("Editou", "Cardápio da festa", "Título: " + (value.festaTitle || "(vazio)")); }
  msg("festaTitleMsg", error ? error.message : "Título salvo. Atualize a página da festa para ver.");
});
on("copyFestaLink", "click", async () => {
  const url = festaUrl();
  try { await navigator.clipboard.writeText(url); }
  catch (err) { const t = F("festaLink"); t.select(); document.execCommand("copy"); }
  msg("festaLinkMsg", "Link copiado.");
});
on("openFesta", "click", () => window.open(festaUrl(), "_blank"));

/* secretaria */
function addSecRow(item = {}) {
  const box = $("secRows"); if (!box) return;
  const row = document.createElement("div");
  row.className = "sec-row";
  row.innerHTML = `
    <input class="s-title" maxlength="80" placeholder="Título (ex: Atendimento da secretaria)">
    <textarea class="s-body" rows="5" placeholder="Texto do bloco. Uma linha por informação. Comece a linha com # para um subtítulo."></textarea>
    <div class="sec-acts">
      <button type="button" class="secondary s-up">↑ Subir</button>
      <button type="button" class="secondary s-down">↓ Descer</button>
      <button type="button" class="secondary rm s-rm">Remover</button>
    </div>`;
  row.querySelector(".s-title").value = item.title || "";
  row.querySelector(".s-body").value = item.body || "";
  row.querySelector(".s-up").onclick = () => { if (row.previousElementSibling) box.insertBefore(row, row.previousElementSibling); };
  row.querySelector(".s-down").onclick = () => { if (row.nextElementSibling) box.insertBefore(row.nextElementSibling, row); };
  row.querySelector(".s-rm").onclick = () => row.remove();
  box.append(row);
}
function loadSecretaria() {
  const box = $("secRows"); if (!box) return;
  F("secEmail").value = siteValue.parishEmail !== undefined ? siteValue.parishEmail : "rosariofatima.taquara@arqrio.org.br";
  box.replaceChildren();
  (Array.isArray(siteValue.secretaria) ? siteValue.secretaria : []).forEach(addSecRow);
}
on("addSec", "click", () => addSecRow());
on("secForm", "submit", async e => {
  e.preventDefault();
  const secretaria = [...document.querySelectorAll("#secRows .sec-row")]
    .map(r => ({ title: r.querySelector(".s-title").value.trim(), body: r.querySelector(".s-body").value.trim() }))
    .filter(x => x.title || x.body);
  const value = { ...siteValue, secretaria, contacts: readRows("contactRows"), parishEmail: $("secEmail").value.trim() };
  const { error } = await db.from("site_settings").upsert({ id: 1, value });
  if (!error) { siteValue = value; logAct("Editou", "Secretaria", "Blocos de texto e contatos"); }
  msg("secMsg", error ? error.message : "Secretaria salva com sucesso!");
});

/* nosso clero */
const ROLES = [["paroco", "Pároco"], ["vigario", "Vigário"], ["diacono", "Diácono"], ["seminarista", "Seminarista"]];

function showPersonPhoto(row) {
  const box = row.querySelector(".c-photo"); box.innerHTML = "";
  const src = row._file ? URL.createObjectURL(row._file) : row._url;
  if (!src) return;
  const img = document.createElement("img"); img.src = src; img.alt = "Prévia";
  const b = document.createElement("button");
  b.type = "button"; b.className = "secondary photo-rm"; b.textContent = "Remover foto";
  b.addEventListener("click", () => { row._file = null; row._url = null; row.querySelector(".c-file").value = ""; showPersonPhoto(row); });
  box.append(img, b);
}
function addCleroRow(role, item = {}) {
  const box = $("clero-" + role); if (!box) return;
  const row = document.createElement("div");
  row.className = "sec-row";
  row.innerHTML = `
    <div class="c-photo"></div>
    <input type="file" class="c-file" accept="image/jpeg,image/png,image/webp">
    <input class="c-name" maxlength="100" placeholder="Nome (ex: Padre Fulano de Tal)">
    <textarea class="c-bio" rows="5" placeholder="Fale sobre ele: história, ordenação, missão..."></textarea>
    <div class="sec-acts"><button type="button" class="secondary rm c-rm">Remover</button></div>`;
  row._url = item.photo || null; row._file = null;
  row.querySelector(".c-name").value = item.name || "";
  row.querySelector(".c-bio").value = item.bio || "";
  row.querySelector(".c-file").addEventListener("change", e => { row._file = e.target.files[0] || null; showPersonPhoto(row); });
  row.querySelector(".c-rm").addEventListener("click", () => row.remove());
  box.append(row);
  showPersonPhoto(row);
}
function loadClero() {
  const c = siteValue.clero || {};
  ROLES.forEach(([k]) => {
    const box = $("clero-" + k); if (!box) return;
    box.replaceChildren();
    (Array.isArray(c[k]) ? c[k] : []).forEach(p => addCleroRow(k, p));
  });
}
document.querySelectorAll("[data-add-clero]").forEach(b => b.addEventListener("click", () => addCleroRow(b.dataset.addClero)));
async function collectPeople(role) {
  const out = [];
  for (const row of document.querySelectorAll(`#clero-${role} .sec-row`)) {
    const name = row.querySelector(".c-name").value.trim();
    const bio = row.querySelector(".c-bio").value.trim();
    let photo = row._url || null;
    if (row._file) photo = await pUpload(await prep(row._file), "clero");
    if (name || bio || photo) out.push({ name, bio, photo });
  }
  return out;
}
on("cleroForm", "submit", async e => {
  e.preventDefault();
  msg("cleroMsg", "Salvando...");
  try {
    const clero = {};
    for (const [k] of ROLES) clero[k] = await collectPeople(k);
    const value = { ...siteValue, clero };
    const { error } = await db.from("site_settings").upsert({ id: 1, value });
    if (error) throw error;
    const keep = new Set(Object.values(clero).flat().map(p => p.photo).filter(Boolean));
    const old = Object.values(siteValue.clero || {}).flat().map(p => p && p.photo).filter(u => u && !keep.has(u));
    siteValue = value;
    await pDrop(old);
    logAct("Editou", "Nosso Clero", "Pároco, vigário, diácono e seminarista");
    loadClero();
    msg("cleroMsg", "Clero salvo com sucesso!");
  } catch (err) { msg("cleroMsg", err.message || "Não foi possível salvar."); }
});

/* nossa paróquia: fotos com visor (a página de verdade dentro do painel) */
/* endereço do site público; se o seu for outro, troque aqui */
const PUBLIC_URL = "https://pnsrfs.github.io/jornal-paroquia/public/";
const PUBLIC_ORIGIN = (() => { try { return new URL(PUBLIC_URL).origin; } catch (e) { return "*"; } })();
const parClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const parNorm = f => {
  const ar = Number(f.ar);
  const arOk = ar > 0 ? parClamp(ar, .2, 5) : null;
  if (f.side) return { url: f.url, caption: f.caption || "", side: f.side, w: Number(f.w) || 40, at: Number.isFinite(Number(f.at)) ? Number(f.at) : 0, ar: arOk };
  const m = { top: ["center", 100, 0], left: ["left", 40, 0], right: ["right", 40, 0], bottom: ["center", 100, 1e6] }[f.pos || "top"] || ["center", 100, 0];
  return { url: f.url, caption: f.caption || "", side: m[0], w: m[1], at: m[2], ar: arOk };
};
const parList = p => (Array.isArray(p.photos) ? p.photos : (p.photo ? [{ url: p.photo, pos: "top" }] : [])).filter(f => f && f.url).map(parNorm);
let parState = [], parEditable = true;

function sendPreview() {
  const fr = $("parFrame"); if (!fr || !fr.contentWindow) return;
  const photos = [];
  parState.forEach((it, i) => {
    const src = it.dataUrl || it.url;
    if (src) photos.push({ i, src, caption: it.caption || "", side: it.side, w: it.w, at: it.at, ar: it.ar || null });
  });
  try { fr.contentWindow.postMessage({ type: "par-preview", text: $("paroquiaText").value, photos, editable: parEditable }, PUBLIC_ORIGIN); } catch (e) {}
}
let pvTimer;
const renderVisor = () => { clearTimeout(pvTimer); pvTimer = setTimeout(sendPreview, 120); };

window.addEventListener("message", e => {
  const fr = $("parFrame");
  if (!fr || e.source !== fr.contentWindow) return;
  if (PUBLIC_ORIGIN !== "*" && e.origin !== PUBLIC_ORIGIN) return;
  const d = e.data || {};
  if (d.type === "par-ready") sendPreview();
  else if (d.type === "par-height") fr.style.height = parClamp(Number(d.h) || 600, 400, 8000) + "px";
  else if (d.type === "par-photo") {
    const it = parState[d.i]; if (!it) return;
    if (["left", "right", "center"].includes(d.side)) it.side = d.side;
    it.w = parClamp(Number(d.w) || it.w, 15, 100);
    it.at = Math.max(0, parseInt(d.at) || 0);
    it.ar = Number(d.ar) > 0 ? parClamp(Number(d.ar), .2, 5) : null;
    if (it._side) it._side.value = it.side;
    if (it._size) it._size.value = it.w;
  }
});
on("pvDesk", "click", () => { parEditable = true; $("parFrame").style.width = "100%"; $("pvDesk").classList.add("on"); $("pvMob").classList.remove("on"); sendPreview(); });
on("pvMob", "click", () => { parEditable = false; $("parFrame").style.width = "390px"; $("pvMob").classList.add("on"); $("pvDesk").classList.remove("on"); sendPreview(); });
document.querySelector('[data-tab="paroquia"]')?.addEventListener("click", () => setTimeout(sendPreview, 80));

function addParPhoto(item = {}) {
  const box = $("parPhotos"); if (!box) return;
  const it = { url: item.url || null, file: null, prepped: null, dataUrl: null, caption: item.caption || "", side: item.side || "center", w: item.w || 100, at: item.at || 0, ar: item.ar || null };
  parState.push(it);
  const row = document.createElement("div");
  row.className = "sec-row";
  row.innerHTML = `
    <div class="c-photo"></div>
    <input type="file" class="c-file" accept="image/jpeg,image/png,image/webp">
    <input class="p-cap" maxlength="160" placeholder="Legenda (opcional)">
    <label class="p-lab">Lado
      <select class="p-side">
        <option value="left">Esquerda do texto</option>
        <option value="center">Centro (sem texto ao redor)</option>
        <option value="right">Direita do texto</option>
      </select>
    </label>
    <label class="p-lab">Tamanho <input type="range" class="p-size" min="15" max="100" step="1"></label>
    <div class="sec-acts">
      <button type="button" class="secondary p-reset">Voltar ao formato original</button>
      <button type="button" class="secondary rm p-rm">Remover foto</button>
    </div>`;
  const thumb = () => {
    const b = row.querySelector(".c-photo"); b.innerHTML = "";
    const src = it.dataUrl || it.url; if (!src) return;
    const img = document.createElement("img"); img.src = src; img.alt = "Prévia"; b.append(img);
  };
  it._side = row.querySelector(".p-side"); it._size = row.querySelector(".p-size");
  it._side.value = it.side; it._size.value = it.w;
  row.querySelector(".p-cap").value = it.caption;
  row.querySelector(".c-file").addEventListener("change", async e => {
    const f = e.target.files[0] || null;
    it.file = f; it.prepped = null; it.dataUrl = null;
    if (f) {
      try { it.prepped = await prep(f); } catch (err) { it.prepped = null; }
      try {
        it.dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(it.prepped || f); });
      } catch (err) { it.dataUrl = null; }
    }
    thumb(); renderVisor();
  });
  row.querySelector(".p-cap").addEventListener("input", e => { it.caption = e.target.value; renderVisor(); });
  it._side.addEventListener("change", () => { it.side = it._side.value; renderVisor(); });
  it._size.addEventListener("input", () => { it.w = Number(it._size.value); renderVisor(); });
  row.querySelector(".p-reset").addEventListener("click", () => { it.ar = null; renderVisor(); });
  row.querySelector(".p-rm").addEventListener("click", () => { parState = parState.filter(x => x !== it); row.remove(); renderVisor(); });
  box.append(row);
  thumb(); renderVisor();
}
function loadParoquia() {
  const p = siteValue.paroquia || {};
  F("paroquiaText").value = p.text || "";
  parState = [];
  const box = $("parPhotos"); if (!box) return;
  box.replaceChildren();
  parList(p).forEach(addParPhoto);
  const fr = $("parFrame");
  if (fr && !fr.getAttribute("src")) fr.src = PUBLIC_URL + "paroquia.html?preview=1";
  renderVisor();
}
on("addParPhoto", "click", () => addParPhoto());
on("paroquiaText", "input", renderVisor);
on("paroquiaForm", "submit", async e => {
  e.preventDefault();
  msg("paroquiaMsg", "Salvando...");
  try {
    const photos = [];
    for (const it of parState) {
      let url = it.url;
      if (it.file) url = await pUpload(it.prepped || await prep(it.file), "paroquia");
      if (url) photos.push({ url, caption: (it.caption || "").trim(), side: it.side, w: it.w, at: it.at, ar: it.ar || null });
    }
    const value = { ...siteValue, paroquia: { text: $("paroquiaText").value.trim(), photos } };
    const { error } = await db.from("site_settings").upsert({ id: 1, value });
    if (error) throw error;
    const keep = new Set(photos.map(x => x.url));
    const old = parList(siteValue.paroquia || {}).map(x => x.url).filter(u => u && !keep.has(u));
    siteValue = value;
    await pDrop(old);
    logAct("Editou", "Nossa Paróquia", "Texto e fotos da página");
    loadParoquia();
    msg("paroquiaMsg", "Nossa Paróquia salva com sucesso!");
  } catch (err) { msg("paroquiaMsg", err.message || "Não foi possível salvar."); }
});

/* reduz o tamanho das fotos antes de enviar */
async function prep(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (e) { return file; }
}

/* fotos de produto: recorta o branco em volta e centraliza em um quadrado */
async function prepProduct(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const i = (y * w + xx) * 4;
      if (d[i] < 244 || d[i + 1] < 244 || d[i + 2] < 244) {
        if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 <= x0 || y1 <= y0) return file;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const side = Math.round(Math.max(bw, bh) * 1.16);
    const out = document.createElement("canvas"); out.width = out.height = Math.min(side, 900);
    const o = out.getContext("2d"), s = out.width / side;
    o.fillStyle = "#fff"; o.fillRect(0, 0, out.width, out.height);
    o.drawImage(c, x0, y0, bw, bh, (side - bw) / 2 * s, (side - bh) / 2 * s, bw * s, bh * s);
    const blob = await new Promise(r => out.toBlob(r, "image/jpeg", .88));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (e) { return file; }
}
/* foto do item: prévia com botão de remover e limpeza do arquivo antigo */
let itemOriginal = null, festaOriginal = null;
function photoPreview(boxId, url, onRemove) {
  const box = $(boxId); if (!box) return;
  box.innerHTML = "";
  if (!url) return;
  const img = document.createElement("img");
  img.src = url; img.alt = "Prévia";
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "secondary photo-rm"; btn.textContent = "Remover foto";
  btn.addEventListener("click", () => { box.innerHTML = ""; onRemove(); });
  box.append(img, btn);
}
async function dropOldPhoto(url) {
  try {
    const part = String(url || "").split("/parish-images/")[1];
    if (part) await db.storage.from("parish-images").remove([decodeURIComponent(part.split("?")[0])]);
  } catch (e) {}
}

/* pastorais */
let pastorais = [], pLogo = null, pGal = [], pOrig = { logo: null, gallery: [] };
const pArr = v => Array.isArray(v) ? v.filter(Boolean) : [];

async function pUpload(file, folder) {
  const ext = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext || "jpg"}`;
  const up = await db.storage.from("parish-images").upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (up.error) throw new Error("Erro ao enviar a foto: " + up.error.message);
  return db.storage.from("parish-images").getPublicUrl(path).data.publicUrl;
}
async function pDrop(urls) {
  const paths = urls.map(u => String(u || "").split("/parish-images/")[1]).filter(Boolean).map(p => decodeURIComponent(p.split("?")[0]));
  if (!paths.length) return;
  try { await db.storage.from("parish-images").remove(paths); } catch (e) {}
}

async function loadPastorais() {
  if (!db || !$("pastoraisList")) return;
  const { data, error } = await db.from("pastorais").select("*").order("name");
  if (error) { $("pastoraisList").innerHTML = '<p class="muted">Não foi possível carregar. Confira se o SQL das pastorais foi executado no Supabase.</p>'; return; }
  pastorais = data || [];
  $("pastoraisList").innerHTML = pastorais.length ? pastorais.map(p => {
    const n = pArr(p.gallery).length;
    return `<article class="post-row pastoral">
      <div>${p.logo_url ? `<img src="${esc(p.logo_url)}" alt="">` : `<div class="post-thumb"><img src="../public/assets/logo preta.png" alt=""></div>`}</div>
      <div><h3>${esc(p.name)}</h3><p>${esc(p.kind || "Pastoral")}${pArr(p.ages).length ? " · " + esc(pArr(p.ages).join(", ")) : ""} · ${n} ${n === 1 ? "foto" : "fotos"}${p.contact ? " · " + esc(p.contact) : ""}</p></div>
      <div class="post-actions">
        <button data-p-edit="${p.id}">EDITAR</button>
        <button class="delete" data-p-del="${p.id}">EXCLUIR</button>
      </div>
    </article>`;
  }).join("") : '<p class="muted">Nenhuma pastoral cadastrada ainda.</p>';
}
on("pastoraisList", "click", e => {
  const ed = e.target.dataset.pEdit, del = e.target.dataset.pDel;
  if (ed) openPastoral(pastorais.find(p => p.id === ed));
  if (del) deletePastoral(del);
});

function pLogoShow(url) {
  const box = F("pastoralLogoPreview"); box.innerHTML = "";
  if (!url) return;
  const img = document.createElement("img"); img.src = url; img.alt = "Prévia";
  const b = document.createElement("button");
  b.type = "button"; b.className = "secondary photo-rm"; b.textContent = "Remover logo";
  b.addEventListener("click", () => { pLogo = null; $("pastoralLogo").value = ""; box.innerHTML = ""; });
  box.append(img, b);
}
function pGalRender() {
  const box = F("pastoralGallery"); box.innerHTML = "";
  pGal.forEach((g, i) => {
    const w = document.createElement("div"); w.className = "gal-item";
    const img = document.createElement("img"); img.src = g.url || g.preview; img.alt = "";
    const b = document.createElement("button");
    b.type = "button"; b.className = "gal-x"; b.setAttribute("aria-label", "Remover esta foto"); b.textContent = "×";
    b.addEventListener("click", () => { if (g.preview) URL.revokeObjectURL(g.preview); pGal.splice(i, 1); pGalRender(); });
    w.append(img, b); box.append(w);
  });
}

function openPastoral(p = null) {
  $("pastoralForm").reset();
  F("pastoralId").value = p?.id || "";
  msg("pastoralModalTitle", p ? "Editar pastoral" : "Nova pastoral");
  F("pastoralName").value = p?.name || "";
  F("pastoralDesc").value = p?.description || "";
  F("pastoralContact").value = p?.contact || "";
  F("pastoralKind").value = p?.kind || "Pastoral";
  F("pastoralInstagram").value = p?.instagram_url || "";
  F("pastoralVideo").value = p?.video_url || "";
  const agesSel = pArr(p?.ages);
  document.querySelectorAll("#pastoralAges input").forEach(c => { c.checked = agesSel.includes(c.value); });
  pLogo = p?.logo_url || null;
  pGal = pArr(p?.gallery).map(url => ({ url }));
  pOrig = { logo: pLogo, gallery: pGal.map(g => g.url) };
  pLogoShow(pLogo); pGalRender();
  msg("pastoralMsg", "");
  $("pastoralModal").hidden = false;
}
on("newPastoralBtn", "click", () => openPastoral());
on("closePastoral", "click", () => { $("pastoralModal").hidden = true; });
on("cancelPastoral", "click", () => { $("pastoralModal").hidden = true; });
on("pastoralLogo", "change", () => {
  const f = $("pastoralLogo").files[0];
  if (f) pLogoShow(URL.createObjectURL(f));
});
on("pastoralGalleryInput", "change", e => {
  [...e.target.files].forEach(f => pGal.push({ file: f, preview: URL.createObjectURL(f) }));
  e.target.value = "";
  pGalRender();
});

on("pastoralForm", "submit", async e => {
  e.preventDefault();
  if (!db) return;
  const btn = $("savePastoralBtn");
  btn.disabled = true;
  try {
    let logo_url = pLogo;
    const lf = $("pastoralLogo").files[0];
    if (lf) { msg("pastoralMsg", "Enviando a logo..."); logo_url = await pUpload(await prepProduct(lf), "pastorais/logo"); }
    const gallery = [];
    let n = 0;
    for (const g of pGal) {
      if (g.url) { gallery.push(g.url); continue; }
      n++;
      msg("pastoralMsg", "Enviando foto " + n + " da galeria...");
      gallery.push(await pUpload(await prep(g.file), "pastorais/galeria"));
    }
    const row = {
      name: $("pastoralName").value.trim(),
      description: $("pastoralDesc").value.trim() || null,
      contact: $("pastoralContact").value.trim() || null,
      kind: $("pastoralKind").value,
      instagram_url: $("pastoralInstagram").value.trim() || null,
      video_url: $("pastoralVideo").value.trim() || null,
      ages: [...document.querySelectorAll("#pastoralAges input:checked")].map(c => c.value),
      logo_url, gallery
    };
    const id = $("pastoralId").value;
    const r = id ? await db.from("pastorais").update(row).eq("id", id) : await db.from("pastorais").insert(row);
    if (r.error) throw new Error("Não foi possível salvar: " + r.error.message);
    logAct(id ? "Editou" : "Criou", "Pastorais", row.name);
    const keep = new Set([logo_url, ...gallery]);
    pDrop([pOrig.logo, ...pOrig.gallery].filter(u => u && !keep.has(u)));
    pGal.forEach(g => { if (g.preview) URL.revokeObjectURL(g.preview); });
    $("pastoralModal").hidden = true;
    await loadPastorais();
  } catch (err) { msg("pastoralMsg", err.message || "Erro ao salvar."); }
  btn.disabled = false;
});

async function deletePastoral(id) {
  const p = pastorais.find(x => x.id === id);
  if (!confirm("Tem certeza de que deseja excluir esta pastoral e as fotos dela?")) return;
  const { error } = await db.from("pastorais").delete().eq("id", id);
  if (error) return alert(error.message);
  logAct("Excluiu", "Pastorais", (p && p.name) || "pastoral");
  if (p) pDrop([p.logo_url, ...pArr(p.gallery)]);
  loadPastorais();
}
/* histórico: quem mexeu, quando e no quê (apaga sozinho depois de 20 dias) */
const LOG_DAYS = 20;
async function logAct(action, area, detail) {
  try {
    await db.from("activity_log").insert({
      user_email: (currentUser && currentUser.email) || "desconhecido",
      action, area, detail: String(detail || "").slice(0, 300)
    });
  } catch (e) { console.warn("histórico", e); }
}
async function purgeOldLogs() {
  try { await db.from("activity_log").delete().lt("created_at", new Date(Date.now() - LOG_DAYS * 86400000).toISOString()); } catch (e) {}
}
const histWhen = d => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
async function loadHistory() {
  const box = $("histList"); if (!box) return;
  box.innerHTML = '<p class="muted">Carregando...</p>';
  await purgeOldLogs();
  const { data, error } = await db.from("activity_log").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) { box.innerHTML = '<p class="muted">Não foi possível carregar o histórico. Confira se o SQL do histórico foi rodado no Supabase.</p>'; return; }
  if (!data.length) { box.innerHTML = '<p class="muted">Nenhum registro nos últimos ' + LOG_DAYS + ' dias.</p>'; return; }
  box.replaceChildren(...data.map(r => {
    const row = document.createElement("div"); row.className = "hist-row";
    const when = document.createElement("div"); when.className = "hist-when"; when.textContent = histWhen(r.created_at);
    const what = document.createElement("div"); what.className = "hist-what";
    const tag = document.createElement("span"); tag.className = "hist-tag" + (r.action === "Excluiu" ? " del" : ""); tag.textContent = r.action;
    const area = document.createElement("b"); area.textContent = r.area;
    what.append(tag, area);
    if (r.detail) { const d = document.createElement("div"); d.className = "hist-detail"; d.textContent = r.detail; what.append(d); }
    const who = document.createElement("div"); who.className = "hist-who"; who.textContent = "por " + (r.user_email || "desconhecido"); what.append(who);
    const del = document.createElement("button"); del.type = "button"; del.className = "secondary rm"; del.textContent = "Apagar";
    del.addEventListener("click", async () => {
      const { error: e } = await db.from("activity_log").delete().eq("id", r.id);
      if (e) return msg("histMsg", e.message);
      row.remove();
    });
    row.append(when, what, del);
    return row;
  }));
}
on("histRefresh", "click", loadHistory);
on("histClear", "click", async () => {
  if (!confirm("Apagar todo o histórico? Isso não pode ser desfeito.")) return;
  const { error } = await db.from("activity_log").delete().gte("created_at", "1970-01-01");
  if (error) return msg("histMsg", error.message);
  await logAct("Apagou", "Histórico", "Todo o histórico foi apagado");
  loadHistory();
});
document.querySelector('.side-link[data-tab="history"]')?.addEventListener("click", loadHistory);

init();