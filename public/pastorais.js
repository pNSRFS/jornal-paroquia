const cfg = window.PARISH_CONFIG || {};
const client = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseUrl.startsWith("COLE")
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
let items = [], query = "", failed = false, lb = null, kind = "";
const ages = new Set();
const pAges = p => (Array.isArray(p.ages) ? p.ages : []).filter(Boolean);

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v; else if (k.startsWith("on")) e[k] = v; else e.setAttribute(k, v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); });
  return e;
}
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const snippet = (t, n) => (t || "").length > n ? t.slice(0, n).trim() + "..." : (t || "");
const httpsUrl = u => { u = (u || "").trim(); if (/^http:\/\//i.test(u)) u = u.replace(/^http:/i, "https:"); if (u && !/^https?:\/\//i.test(u) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) u = "https://" + u; return /^https:\/\//i.test(u) ? u : null; };
const igUrl = u => { u = (u || "").trim(); return /^@[\w.]+$/.test(u) ? "https://instagram.com/" + u.slice(1) : httpsUrl(u); };
const gallery = p => (Array.isArray(p.gallery) ? p.gallery : []).filter(Boolean);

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

/* lista */
const logoBox = (p, cls) => p.logo_url
  ? h("div", { class: cls }, h("img", { src: p.logo_url, alt: p.name, loading: "lazy" }))
  : h("div", { class: cls + " noimg" }, h("img", { src: "assets/logo-paroquia.png", alt: "" }));

function card(p) {
  const e = h("article", { class: "pcard fx-lift", tabindex: "0", role: "button", "aria-label": "Ver informações: " + p.name },
    logoBox(p, "pimg"),
    h("div", { class: "pbody" }, h("p", { class: "pkind" }, p.kind || "Pastoral"), h("h3", {}, p.name), p.description ? h("p", { class: "psum" }, snippet(p.description, 110)) : null));
  e.addEventListener("click", () => openPastoral(p));
  e.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openPastoral(p); } });
  return e;
}
const filtering = () => !!kind || ages.size > 0 || !!query;
function render() {
  const q = norm(query);
  const list = items.filter(p =>
    (!kind || (p.kind || "Pastoral") === kind)
    && (!ages.size || !pAges(p).length || pAges(p).some(a => ages.has(a)))
    && (!q || norm(p.name + " " + (p.description || "")).includes(q)));
  $("count").textContent = list.length + (list.length === 1 ? " grupo" : " grupos");
  $("empty").hidden = list.length > 0;
  $("empty").textContent = failed ? "Não foi possível carregar as pastorais agora. Tente de novo em instantes."
    : items.length ? "Nenhum resultado com esses filtros." : "As pastorais serão publicadas em breve.";
  $("grid").replaceChildren(...list.map(card));
  document.querySelectorAll("#filters .filter").forEach(b => b.classList.toggle("active", b.dataset.kind === kind));
  document.querySelectorAll("#ageFilters .filter").forEach(b => {
    const on = ages.has(b.dataset.age);
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  $("clearFilters").hidden = !filtering();
}

/* janela com as informações */
function openPastoral(p) {
  /* contato: o número não aparece, só o nome e o botão de WhatsApp */
  const raw = (p.contact || "").trim();
  const pm = raw.match(/[+(]?\d[\d\s().+-]{7,}\d/);
  const phoneTxt = pm ? pm[0] : raw;
  let d = phoneTxt.replace(/\D/g, "");
  if (d.length === 9 && d[0] === "9") d = "21" + d; /* sem DDD: assume 21 (Rio) */
  const wa = d.length >= 10 && d.length <= 13 ? "https://wa.me/" + (d.length <= 11 ? "55" + d : d) : null;
  const cname = pm ? raw.replace(pm[0], "").replace(/^[\s,:;\-\u2013]+|[\s,:;\-\u2013]+$/g, "") : "";
  const shown = wa ? cname : (cname ? cname + (raw ? " \u00b7 " + raw : "") : raw);
  const gal = gallery(p);
  const ig = igUrl(p.instagram_url), vid = httpsUrl(p.video_url);
  const kids = [
    logoBox(p, "pmodal-logo"),
    h("p", { class: "kick", style: "text-align:center" }, p.kind || "Pastoral"),
    h("h2", { style: "text-align:center" }, p.name),
    p.description ? h("div", { class: "full" }, p.description) : null,
    shown || wa ? h("div", { class: "contact ncontact" },
        shown ? h("div", { class: "cname" }, h("span", {}, "Contato"), h("b", {}, shown)) : null,
        wa ? h("a", { class: "btn fx-lift", href: wa, target: "_blank", rel: "noopener" }, "Chamar no WhatsApp") : null) : null,
    ig || vid ? h("div", { class: "plinks" },
      ig ? h("a", { class: "btn fx-lift", href: ig, target: "_blank", rel: "noopener" }, "Instagram da pastoral") : null,
      vid ? h("a", { class: "btn red fx-lift", href: vid, target: "_blank", rel: "noopener" }, "Assista ao vídeo sobre essa pastoral") : null) : null,
    gal.length ? h("div", {},
      h("h3", { class: "pgal-title" }, "Galeria de fotos"),
      h("div", { class: "pgal" }, gal.map((u, i) =>
        h("button", { type: "button", class: "pgal-item", "aria-label": "Ampliar foto " + (i + 1), onclick: () => openLightbox(gal, i) },
          h("img", { src: u, alt: "", loading: "lazy" }))))) : null
  ].filter(Boolean);
  $("readerBody").replaceChildren(...kids);
  $("reader").hidden = false;
  $("reader").querySelector(".sheet").scrollTop = 0;
  document.body.style.overflow = "hidden";
}
function closeReader() { $("readerBody").replaceChildren(); $("reader").hidden = true; document.body.style.overflow = ""; }

/* foto ampliada */
function openLightbox(list, start) {
  closeLightbox();
  let idx = start;
  const img = h("img", { alt: "" });
  const count = h("div", { class: "lb-count" });
  const step = n => { idx = (idx + n + list.length) % list.length; img.src = list[idx]; count.textContent = (idx + 1) + " / " + list.length; };
  const nav = list.length > 1;
  const el = h("div", { class: "lb", role: "dialog", "aria-modal": "true" },
    img, count,
    h("button", { type: "button", class: "lb-btn lb-close", onclick: closeLightbox }, "Fechar"),
    nav ? h("button", { type: "button", class: "lb-btn lb-nav lb-prev", "aria-label": "Foto anterior", onclick: ev => { ev.stopPropagation(); step(-1); } }, "\u2039") : null,
    nav ? h("button", { type: "button", class: "lb-btn lb-nav lb-next", "aria-label": "Próxima foto", onclick: ev => { ev.stopPropagation(); step(1); } }, "\u203A") : null);
  el.addEventListener("click", ev => { if (ev.target === el) closeLightbox(); });
  let x0 = null;
  el.addEventListener("touchstart", ev => { x0 = ev.touches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", ev => {
    if (x0 == null || !nav) return;
    const dx = ev.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });
  document.body.append(el);
  lb = { el, step };
  step(0);
}
function closeLightbox() { if (lb) { lb.el.remove(); lb = null; } }

/* carregar */
async function load() {
  if (client) {
    try {
      const { data, error } = await client.from("pastorais").select("*").order("name");
      if (error) throw error;
      items = data || [];
      const { data: s } = await client.from("site_settings").select("value").eq("id", 1).maybeSingle();
      if (s && s.value) {
        applyTheme(s.value.theme);
        try { localStorage.setItem("parishTheme", JSON.stringify(s.value.theme || null)); } catch (e) {}
      }
    } catch (e) { failed = true; console.warn("Pastorais indisponíveis.", e); }
  }
  render();
}

$("search").addEventListener("input", e => { query = e.target.value.trim(); render(); });
$("filters").addEventListener("click", e => {
  const b = e.target.closest("button[data-kind]"); if (!b) return;
  kind = b.dataset.kind && b.dataset.kind === kind ? "" : b.dataset.kind;
  render();
});
$("ageFilters").addEventListener("click", e => {
  const b = e.target.closest("button[data-age]"); if (!b) return;
  const a = b.dataset.age;
  if (ages.has(a)) ages.delete(a); else ages.add(a);
  render();
});
$("clearFilters").addEventListener("click", () => {
  kind = ""; ages.clear(); query = ""; $("search").value = "";
  render();
});
$("closeReader").addEventListener("click", closeReader);
$("reader").addEventListener("click", e => { if (e.target.id === "reader") closeReader(); });
addEventListener("keydown", e => {
  if (lb) {
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") lb.step(-1);
    else if (e.key === "ArrowRight") lb.step(1);
    return;
  }
  if (e.key === "Escape") closeReader();
});
$("today").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
load();

/* rolagem suave com inércia (mouse) */
if (matchMedia("(pointer:fine)").matches && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
  let t = scrollY, c = scrollY, raf = 0;
  const tick = () => { c += (t - c) * .09; scrollTo({ top: c, behavior: "instant" }); if (Math.abs(t - c) > .5) raf = requestAnimationFrame(tick); else { raf = 0; c = t; } };
  addEventListener("wheel", e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.target.closest(".sheet") || e.target.closest(".lb")) return;
    e.preventDefault();
    t = Math.max(0, Math.min(t + e.deltaY, document.documentElement.scrollHeight - innerHeight));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: false });
  addEventListener("scroll", () => { if (!raf) t = c = scrollY; });
}