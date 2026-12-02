const cfg = window.PARISH_CONFIG || {};
const client = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseUrl.startsWith("COLE")
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
const CATS = ["Alimentos", "Bebidas", "Brincadeiras"];
let items = [], filter = "Todos", query = "", failed = false;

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
const money = n => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* título da festa */
function setTitle(t) {
  const title = (t || "").trim() || "Cardápio da festa";
  $("festaTitle").textContent = title;
  document.title = title + " | Paróquia Nossa Senhora do Rosário de Fátima";
}
try { const t = localStorage.getItem("festaTitle"); if (t) setTitle(t); } catch (e) {}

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

/* cardápio */
const card = i => h("article", { class: "citem fx-lift" },
  i.image_url
    ? h("img", { src: i.image_url, alt: i.name, loading: "lazy" })
    : h("div", { class: "cph" }, h("img", { src: "assets/logo-paroquia.png", alt: "" })),
  h("div", { class: "cbody" },
    h("h3", {}, i.name),
    i.note ? h("p", { class: "note" }, i.note) : null,
    i.price != null ? h("p", { class: "price" }, money(i.price)) : null));

function render() {
  const q = norm(query);
  const list = items.filter(i => (filter === "Todos" || i.category === filter) && (!q || norm(i.name + " " + i.category + " " + (i.note || "")).includes(q)));
  $("count").textContent = list.length + (list.length === 1 ? " item" : " itens");
  $("empty").hidden = list.length > 0;
  $("empty").textContent = failed ? "Não foi possível carregar o cardápio agora. Tente de novo em instantes." : "Nenhum item encontrado.";
  const box = $("menu"); box.replaceChildren();
  const cats = [...CATS, ...new Set(list.map(i => i.category).filter(c => !CATS.includes(c)))];
  cats.forEach(c => {
    const g = list.filter(i => i.category === c);
    if (!g.length) return;
    box.append(h("section", { class: "cat rv" },
      h("div", { class: "sec-head" }, h("h2", {}, c), h("span", {}, g.length + (g.length === 1 ? " item" : " itens"))),
      h("div", { class: "cgrid" }, g.map(card))));
  });
  reveal();
}
function reveal() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .05 });
  document.querySelectorAll(".rv:not(.in)").forEach(e => io.observe(e));
}
async function load() {
  if (client) {
    try {
      const { data, error } = await client.from("festa_items").select("*").order("name");
      if (error) throw error;
      items = data || [];
      const { data: s } = await client.from("site_settings").select("value").eq("id", 1).maybeSingle();
      if (s && s.value) {
        setTitle(s.value.festaTitle);
        applyTheme(s.value.theme);
        try {
          localStorage.setItem("festaTitle", s.value.festaTitle || "");
          localStorage.setItem("parishTheme", JSON.stringify(s.value.theme || null));
        } catch (e) {}
      }
    } catch (e) { failed = true; console.warn("Cardápio da festa indisponível.", e); }
  }
  render();
}

$("filters").addEventListener("click", e => {
  const b = e.target.closest("button[data-filter]"); if (!b) return;
  filter = b.dataset.filter;
  document.querySelectorAll(".filter").forEach(x => x.classList.toggle("active", x === b));
  render();
});
$("search").addEventListener("input", e => { query = e.target.value.trim(); render(); });
$("today").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
load();

/* rolagem suave com inércia (mouse) */
if (matchMedia("(pointer:fine)").matches && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
  let t = scrollY, c = scrollY, raf = 0;
  const tick = () => { c += (t - c) * .09; scrollTo({ top: c, behavior: "instant" }); if (Math.abs(t - c) > .5) raf = requestAnimationFrame(tick); else { raf = 0; c = t; } };
  addEventListener("wheel", e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    t = Math.max(0, Math.min(t + e.deltaY, document.documentElement.scrollHeight - innerHeight));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: false });
  addEventListener("scroll", () => { if (!raf) t = c = scrollY; });
}
