const cfg = window.PARISH_CONFIG || {};
const client = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseUrl.startsWith("COLE")
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
const day = 86400000;
const demo = [
  { id: "d1", title: "Avisos da semana", category: "Avisos", body: "Confira os comunicados apresentados nas celebrações desta semana. A secretaria paroquial está à disposição para mais informações.", created_at: new Date().toISOString(), featured: true },
  { id: "d2", title: "Celebrações e vida comunitária", category: "Celebrações", body: "Acompanhe nossa programação litúrgica e participe dos momentos de oração e encontro da comunidade.", created_at: new Date(Date.now() - day).toISOString() },
  { id: "d3", title: "Encontros e atividades paroquiais", category: "Eventos", body: "Fique atento à agenda da paróquia e convide sua família para participar das próximas atividades.", created_at: new Date(Date.now() - 2 * day).toISOString() }
];
let all = [...demo], filter = "Todos", query = "";
let loaded = false;


/* cores personalizadas */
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
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t.ink);
}
try { applyTheme(JSON.parse(localStorage.getItem("parishTheme") || "null")); } catch (e) {}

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
const safeUrl = u => { u = (u || "").trim(); return /^https:\/\//i.test(u) ? u : null; };
const fmt = d => new Date(d || Date.now()).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const snippet = (t, n) => (t || "").length > n ? t.slice(0, n).trim() + "..." : (t || "");
const isVideo = u => /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(u || "");
function media(url, thumb) {
  if (!url) return null;
  if (!isVideo(url)) return h("img", { src: url, alt: "", loading: thumb ? "lazy" : null });
  const v = h("video", { src: url + "#t=0.1", preload: "metadata", playsinline: "", controls: thumb ? null : "", muted: thumb ? "" : null });
  return thumb ? h("div", { class: "vthumb" }, v) : v;
}

/* contatos e horarios */
function setLink(id, url) {
  const el = $(id); if (!el) return false;
  const u = safeUrl(url);
  if (!u) { el.hidden = true; el.style.display = "none"; return false; }
  el.href = u; el.hidden = false; el.style.display = ""; return true;
}
function fixUrl(u, label) {
  u = (u || "").trim(); if (!u) return null;
  if (/^(https:\/\/|mailto:|tel:)/i.test(u)) return u;
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(u)) return "mailto:" + u;
  if (/^@[\w.]+$/.test(u)) return /insta/i.test(label || "") ? "https://instagram.com/" + u.slice(1) : null;
  const d = u.replace(/\D/g, "");
  if (/^[\d\s()+-]+$/.test(u) && d.length >= 8) {
    const n = d.length <= 11 ? "55" + d : d;
    return /whats|zap/i.test(label || "") ? "https://wa.me/" + n : "tel:+" + n;
  }
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) return "https://" + u;
  return null;
}
function normSettings(s) {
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
function fillList(id, emptyId, items) {
  const made = items.map(i => {
    const u = fixUrl(i.url, i.label);
    return u && i.label ? h("a", { class: "btn fx-lift", href: u, target: u.startsWith("https") ? "_blank" : null, rel: "noopener" }, i.label) : null;
  }).filter(Boolean);
  $(id).replaceChildren(...made);
  $(emptyId).hidden = made.length > 0;
}
function setSettings(s = {}) {
  const n = normSettings(s);
  setLink("examLink", n.exame);
  fillList("socialList", "noSocial", n.social);
  if (n.schedule) {
    const lines = String(n.schedule).split("\n").map(x => x.trim()).filter(Boolean);
    $("massSchedule").replaceChildren(...lines.map(x => h("li", {}, x)));
  }
}

/* leitura do aviso */
function open(p) {
  const l = safeUrl(p.external_url);
  /* contato: o número não aparece, só o botão de WhatsApp, com o nome da pessoa ao lado */
  const raw = (p.contact || "").trim();
  const pm = raw.match(/[+(]?\d[\d\s().+-]{7,}\d/);
  const phoneTxt = pm ? pm[0] : raw;
  let d = phoneTxt.replace(/\D/g, "");
  if (d.length === 9 && d[0] === "9") d = "21" + d; /* sem DDD: assume 21 (Rio) */
  const wa = d.length >= 10 && d.length <= 13 ? "https://wa.me/" + (d.length <= 11 ? "55" + d : d) : null;
  const name = (p.contact_name || "").trim() || (pm ? raw.replace(pm[0], "").replace(/^[\s,:;\-\u2013]+|[\s,:;\-\u2013]+$/g, "") : "");
  const shown = wa ? name : (name ? name + (raw ? " \u00b7 " + raw : "") : raw);
  const kids = [
    h("p", { class: "kick" }, p.category || "Avisos"),
    h("h2", {}, p.title),
    h("p", { class: "meta" }, fmt(p.created_at)),
    media(p.image_url),
    h("div", { class: "full" }, p.body || ""),
    shown || wa ? h("div", { class: "contact ncontact" },
        shown ? h("div", { class: "cname" }, h("span", {}, "Contato"), h("b", {}, shown)) : null,
        wa ? h("a", { class: "btn fx-lift", href: wa, target: "_blank", rel: "noopener" }, "Chamar no WhatsApp") : null) : null,
    l ? h("a", { class: "btn red fx-lift", href: l, target: "_blank", rel: "noopener" }, "Abrir link") : null
  ].filter(Boolean);
  $("readerBody").replaceChildren(...kids);
  $("reader").hidden = false; document.body.style.overflow = "hidden";
}
function close() { $("readerBody").replaceChildren(); $("reader").hidden = true; document.body.style.overflow = ""; }
const clickable = (e, p) => { e.addEventListener("click", () => open(p)); return e; };

/* destaques e avisos */
function render() {
  const searching = filter !== "Todos" || !!query;
  const hasFeat = all.some(p => p.featured);
  const feat = searching ? [] : all.filter(p => p.featured);
  const q = norm(query);
  const list = all.filter(p => (searching || !p.featured)
    && (filter === "Todos" || p.category === filter)
    && (!q || norm((p.title || "") + " " + (p.body || "")).includes(q)));

  $("destaque").hidden = !feat.length;
  document.querySelectorAll('#mainNav a[href="#destaque"]').forEach(a => { a.style.display = hasFeat ? "" : "none"; });
  const row = $("lead");
  row.className = "feat-row" + (feat.length === 1 ? " solo" : "");
  const many = feat.length > 1; /* com mais de um destaque, o cartão mostra só foto, título e botão */
  row.replaceChildren(...feat.map(p => clickable(h("article", { class: "fcard" + (p.image_url ? "" : " noimg") + (many ? " compact" : "") },
    media(p.image_url, true),
    h("div", { class: "fbody" },
      many ? null : h("p", { class: "kick" }, p.category || "Avisos"),
      h("h3", {}, p.title),
      many ? null : h("p", { class: "meta" }, fmt(p.created_at)),
      many ? null : h("p", { class: "txt" }, snippet(p.body, 200)),
      h("span", { class: "btn red fx-lift" }, "Ler aviso completo"))), p)));

  $("newsCount").textContent = list.length + (list.length === 1 ? " publicação" : " publicações");
  $("tickerText").textContent = (feat[0] || all[0] || {}).title || "Sem avisos no momento";
  if (loaded) { try { localStorage.setItem("parishTicker", $("tickerText").textContent); } catch (e) {} }
  $("emptyState").hidden = list.length > 0;
  $("newsGrid").replaceChildren(...list.map(p => clickable(h("article", { class: "post rv" },
    media(p.image_url, true),
    h("p", { class: "kick" }, p.category || "Avisos"),
    h("h3", {}, p.title),
    h("p", { class: "meta" }, fmt(p.created_at)),
    h("p", { class: "txt" }, snippet(p.body, 170)),
    h("span", { class: "more" }, "Ler mais")), p)));
  reveal();
}

function reveal() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .08 });
  document.querySelectorAll(".rv:not(.in)").forEach(e => io.observe(e));
}

async function load() {
  if (client) {
    try {
      const { data, error } = await client.from("posts").select("*").eq("published", true).order("featured", { ascending: false }).order("created_at", { ascending: false });
      if (error) throw error;
      all = data || [];
            loaded = true;
      const { data: s } = await client.from("site_settings").select("value").eq("id", 1).maybeSingle();
           if (s && s.value) {
        setSettings(s.value);
        applyTheme(s.value.theme);
        try {
          localStorage.setItem("parishTheme", JSON.stringify(s.value.theme || null));
          localStorage.setItem("parishSettings", JSON.stringify(s.value));
        } catch (e) {}
      }
    } catch (e) { console.warn("Supabase indisponível; exibindo conteúdo de demonstração.", e); }
  }
  render();
}

/* interface */
$("filters").addEventListener("click", e => {
  const b = e.target.closest("button[data-filter]"); if (!b) return;
  filter = b.dataset.filter; document.querySelectorAll(".filter").forEach(x => x.classList.toggle("active", x === b)); render();
});
$("search").addEventListener("input", e => { query = e.target.value.trim(); render(); });
$("closeReader").addEventListener("click", close);
$("reader").addEventListener("click", e => { if (e.target.id === "reader") close(); });
addEventListener("keydown", e => { if (e.key === "Escape") close(); });
$("menuToggle").addEventListener("click", () => $("mainNav").classList.toggle("open"));
document.querySelectorAll("#mainNav a").forEach(a => a.addEventListener("click", () => $("mainNav").classList.remove("open")));
/* "Sobre nós / Redes sociais": rola e para com os dois cartões no meio da tela */
$("navSobre").addEventListener("click", e => {
  const el = $("sobre-redes"); if (!el) return;
  e.preventDefault();
  const go = () => {
    const top = 70, r = el.getBoundingClientRect();
    /* se os dois cartões couberem na tela, ficam no meio; se não couberem, começa em "Sobre nós" */
    const gap = Math.max(12, (innerHeight - top - r.height) / 2);
    scrollTo({ top: Math.max(0, r.top + scrollY - top - gap), behavior: "smooth" });
  };
  /* no celular o menu fecha primeiro (0,5s) e empurra a página para cima; mede só depois disso */
  if (matchMedia("(max-width:680px)").matches) setTimeout(go, 580); else go();
});
$("today").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
document.querySelectorAll("aside .card").forEach(c => c.classList.add("rv"));
let cachedSettings = null;
try { cachedSettings = JSON.parse(localStorage.getItem("parishSettings") || "null"); } catch (e) {}
setSettings(cachedSettings || cfg.demoSettings || {});
try { const t = localStorage.getItem("parishTicker"); if (t) $("tickerText").textContent = t; } catch (e) {}
load();
reveal();

/* rolagem suave com inércia (mouse) */
if (matchMedia("(pointer:fine)").matches && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
  let t = scrollY, c = scrollY, raf = 0;
  const tick = () => { c += (t - c) * .09; scrollTo({ top: c, behavior: "instant" }); if (Math.abs(t - c) > .5) raf = requestAnimationFrame(tick); else { raf = 0; c = t; } };
  addEventListener("wheel", e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.target.closest(".sheet")) return;
    e.preventDefault();
    t = Math.max(0, Math.min(t + e.deltaY, document.documentElement.scrollHeight - innerHeight));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: false });
  addEventListener("scroll", () => { if (!raf) t = c = scrollY; });
}