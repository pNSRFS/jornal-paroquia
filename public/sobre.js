const cfg = window.PARISH_CONFIG || {};
const client = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseUrl.startsWith("COLE")
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
const ROLES = [["paroco", "Pároco", "Párocos"], ["vigario", "Vigário", "Vigários"], ["diacono", "Diácono", "Diáconos"], ["seminarista", "Seminarista", "Seminaristas"]];
/* modo prévia: a página aberta dentro do painel, para arrumar as fotos */
const PREVIEW = new URLSearchParams(location.search).has("preview") && window.parent !== window;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v; else e.setAttribute(k, v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); });
  return e;
}

/* cores personalizadas (as mesmas do jornal) */
const HEX = /^#[0-9a-f]{6}$/i;
function mix(a, b, t) {
  const f = i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0");
  return "#" + f(1) + f(3) + f(5);
}
function applyTheme(t) {
  const r = document.documentElement.style;
  if (!t || !HEX.test(t.ink || "") || !HEX.test(t.red || "") || !HEX.test(t.paper || "")) {
    ["--ink", "--red", "--paper", "--card", "--line", "--mute"].forEach(k => r.removeProperty(k));
    return;
  }
  r.setProperty("--ink", t.ink); r.setProperty("--red", t.red); r.setProperty("--paper", t.paper);
  r.setProperty("--card", mix(t.paper, "#ffffff", .6));
  r.setProperty("--line", mix(t.paper, t.ink, .22));
  r.setProperty("--mute", mix(t.ink, t.paper, .45));
}
try { applyTheme(JSON.parse(localStorage.getItem("parishTheme") || "null")); } catch (e) {}

/* texto: linha com "# " vira subtítulo */
const body = text => String(text || "").split("\n").map(l => l.trim()).filter(Boolean)
  .map(l => l.startsWith("# ") ? h("h4", { class: "ssub" }, l.slice(2)) : h("p", {}, l));

const person = p => h("article", { class: "pessoa" },
  p.photo ? h("img", { src: p.photo, alt: p.name || "", loading: "lazy" })
          : h("div", { class: "pessoa-ph" }, h("img", { src: "assets/logo-paroquia.png", alt: "" })),
  h("div", { class: "pessoa-body" }, p.name ? h("h3", {}, p.name) : null, ...body(p.bio)));

/* ---------- Nossa Paróquia ---------- */
const LEGACY = { top: ["center", 100, 0], left: ["left", 40, 0], right: ["right", 40, 0], bottom: ["center", 100, 1e6] };
function normPhotos(p) {
  const arr = Array.isArray(p.photos) ? p.photos : (p.photo ? [{ url: p.photo, pos: "top" }] : []);
  return arr.map((f, i) => {
    if (!f || !f.url || !/^(https:\/\/|data:image\/)/.test(f.url)) return null;
    const m = f.side ? null : (LEGACY[f.pos || "top"] || LEGACY.top);
    const ar = Number(f.ar);
    return {
      i: f.i != null ? f.i : i, url: f.url, caption: f.caption || "",
      side: m ? m[0] : (["left", "right", "center"].includes(f.side) ? f.side : "center"),
      w: clamp(Number(m ? m[1] : f.w) || 40, 15, 100),
      at: Math.max(0, parseInt(m ? m[2] : f.at) || 0),
      ar: ar > 0 ? clamp(ar, .2, 5) : null
    };
  }).filter(Boolean);
}
function paroquiaNodes(photos, text, editable) {
  const fig = f => {
    const img = h("img", { src: f.url, alt: f.caption || "Nossa paróquia", loading: editable ? null : "lazy",
      style: f.ar ? "aspect-ratio:" + f.ar + ";object-fit:fill" : null });
    const e = h("figure", { class: "par-fig " + f.side, style: "width:" + f.w + "%", "data-i": f.i },
      img, f.caption ? h("figcaption", {}, f.caption) : null);
    if (editable) {
      ["se", "e", "s"].forEach(k => {
        const hd = h("span", { class: "pv-h " + k });
        hd.addEventListener("pointerdown", ev => { ev.stopPropagation(); pvResize(ev, f, e, hd, k); });
        e.append(hd);
      });
      e.addEventListener("pointerdown", ev => pvDrag(ev, f, e));
    }
    return e;
  };
  const paras = body(text), n = paras.length, kids = [];
  for (let k = 0; k <= n; k++) {
    photos.filter(f => Math.min(f.at, n) === k).forEach(f => kids.push(fig(f)));
    if (k < n) kids.push(paras[k]);
  }
  return kids.length ? [h("div", { class: "par-wrap par-text" }, ...kids)] : [];
}

/* ---------- prévia dentro do painel ---------- */
const PV = { text: "", photos: [], editable: true };
function pvRender() {
  const pb = $("paroquiaBox"); if (!pb) return;
  const nodes = paroquiaNodes(PV.photos, PV.text, PV.editable);
  pb.replaceChildren(...nodes);
  document.body.classList.toggle("pv-edit", PV.editable);
  $("sobreEmpty").hidden = nodes.length > 0;
}
const pvNotify = f => window.parent.postMessage({ type: "par-photo", i: f.i, side: f.side, w: f.w, at: f.at, ar: f.ar }, "*");

function pvDrag(e, f, fig) {
  if (e.button > 0) return;
  e.preventDefault();
  const box = fig.closest(".par-wrap");
  fig.setPointerCapture(e.pointerId);
  fig.classList.add("dragging");
  const drop = h("div", { class: "pv-drop" }); box.append(drop);
  let t = { side: f.side, at: f.at };
  const move = ev => {
    const r = box.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width;
    const side = x < .33 ? "left" : x > .67 ? "right" : "center";
    const ps = [...box.querySelectorAll(":scope > p, :scope > h4")];
    const at = ps.filter(p => { const b = p.getBoundingClientRect(); return (b.top + b.bottom) / 2 < ev.clientY; }).length;
    t = { side, at };
    let y;
    if (!ps.length) y = r.top + 4;
    else if (at === 0) y = ps[0].getBoundingClientRect().top;
    else if (at >= ps.length) y = ps[ps.length - 1].getBoundingClientRect().bottom;
    else y = (ps[at - 1].getBoundingClientRect().bottom + ps[at].getBoundingClientRect().top) / 2;
    const wpx = r.width * f.w / 100;
    drop.style.top = (y - r.top) + "px";
    drop.style.width = wpx + "px";
    drop.style.left = (side === "left" ? 0 : side === "right" ? r.width - wpx : (r.width - wpx) / 2) + "px";
  };
  const end = () => {
    fig.removeEventListener("pointermove", move);
    fig.removeEventListener("pointerup", end);
    fig.removeEventListener("pointercancel", end);
    f.side = t.side; f.at = t.at;
    pvRender(); pvNotify(f);
  };
  fig.addEventListener("pointermove", move);
  fig.addEventListener("pointerup", end);
  fig.addEventListener("pointercancel", end);
  move(e);
}
/* bolinha do canto: muda o tamanho mantendo a proporção.
   bolinha do meio do lado: estica só na largura. bolinha de baixo: estica só na altura. */
function pvResize(e, f, fig, hd, kind) {
  e.preventDefault();
  hd.setPointerCapture(e.pointerId);
  const box = fig.closest(".par-wrap"), img = fig.querySelector("img");
  const cw = box.clientWidth, startX = e.clientX, startY = e.clientY;
  const ir = img.getBoundingClientRect(), sw = ir.width, sh = ir.height;
  const dirX = f.side === "right" ? -1 : f.side === "center" ? 2 : 1;
  const move = ev => {
    const dx = dirX * (ev.clientX - startX), dy = ev.clientY - startY;
    if (kind !== "s") f.w = clamp(Math.round((sw + dx) / cw * 100), 15, 100);
    if (kind === "e") f.ar = clamp((f.w / 100 * cw) / sh, .2, 5);
    if (kind === "s") f.ar = clamp(sw / Math.max(20, sh + dy), .2, 5);
    fig.style.width = f.w + "%";
    img.style.aspectRatio = f.ar ? String(f.ar) : "";
    img.style.objectFit = f.ar ? "fill" : "";
  };
  const end = () => {
    hd.removeEventListener("pointermove", move);
    hd.removeEventListener("pointerup", end);
    hd.removeEventListener("pointercancel", end);
    pvNotify(f);
  };
  hd.addEventListener("pointermove", move);
  hd.addEventListener("pointerup", end);
  hd.addEventListener("pointercancel", end);
}
if (PREVIEW) {
  addEventListener("message", e => {
    if (e.source !== window.parent) return;
    const d = e.data || {};
    if (d.type !== "par-preview") return;
    PV.text = String(d.text || "");
    PV.editable = !!d.editable;
    PV.photos = normPhotos({ photos: (Array.isArray(d.photos) ? d.photos : []).map(f => ({ ...f, url: f.src })) });
    pvRender();
  });
  const postH = () => {
    const ft = document.querySelector("footer");
    const hh = Math.ceil((ft ? ft.getBoundingClientRect().bottom : document.body.scrollHeight) + window.scrollY);
    window.parent.postMessage({ type: "par-height", h: hh }, "*");
  };
  new ResizeObserver(postH).observe(document.body);
  addEventListener("load", postH);
  window.parent.postMessage({ type: "par-ready" }, "*");
}

/* ---------- página pública ---------- */
function show(s = {}) {
  const cb = $("cleroBox");
  if (cb) {
    const c = s.clero || {};
    const secs = ROLES.map(([k, one, many]) => {
      const g = (Array.isArray(c[k]) ? c[k] : []).filter(p => p && (p.name || p.bio || p.photo));
      return g.length ? h("section", { class: "cat" },
        h("div", { class: "sec-head" }, h("h2", {}, g.length > 1 ? many : one)),
        h("div", { class: "pgrid2" }, g.map(person))) : null;
    }).filter(Boolean);
    cb.replaceChildren(...secs);
    $("sobreEmpty").hidden = secs.length > 0;
  }
  const pb = $("paroquiaBox");
  if (pb) {
    const p = s.paroquia || {};
    const nodes = paroquiaNodes(normPhotos(p), p.text, false);
    pb.replaceChildren(...nodes);
    $("sobreEmpty").hidden = nodes.length > 0;
  }
}

if (!PREVIEW) { try { const c = JSON.parse(localStorage.getItem("parishSettings") || "null"); if (c) show(c); } catch (e) {} }

async function load() {
  if (!client) return;
  try {
    const { data: s, error } = await client.from("site_settings").select("value").eq("id", 1).maybeSingle();
    if (error) throw error;
    if (s && s.value) {
      if (!PREVIEW) show(s.value);
      applyTheme(s.value.theme);
      try {
        localStorage.setItem("parishSettings", JSON.stringify(s.value));
        localStorage.setItem("parishTheme", JSON.stringify(s.value.theme || null));
      } catch (e) {}
    }
  } catch (e) {
    console.warn("Página indisponível.", e);
    const box = $("cleroBox") || $("paroquiaBox");
    if (!PREVIEW && box && !box.children.length) { $("sobreEmpty").textContent = "Não foi possível carregar agora. Tente de novo em instantes."; $("sobreEmpty").hidden = false; }
  }
}
$("today").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
load();