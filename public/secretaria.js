const cfg = window.PARISH_CONFIG || {};
const client = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseUrl.startsWith("COLE")
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);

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

/* texto do bloco: linha com "# " vira subtítulo */
const body = text => String(text || "").split("\n").map(l => l.trim()).filter(Boolean)
  .map(l => l.startsWith("# ") ? h("h4", { class: "ssub" }, l.slice(2)) : h("p", {}, l));

function show(s = {}) {
  const l = s.links || {};
  const contacts = Array.isArray(s.contacts) ? s.contacts : (l.whatsapp ? [{ label: "WhatsApp da secretaria", url: l.whatsapp }] : []);
  const secs = (Array.isArray(s.secretaria) ? s.secretaria : []).filter(x => x && (x.title || x.body));
  $("secEmpty").hidden = secs.length > 0;
  $("secGrid").replaceChildren(...secs.map(x => h("article", { class: "scard" }, x.title ? h("h3", {}, x.title) : null, ...body(x.body))));
  const made = contacts.map(c => {
    const u = fixUrl(c.url, c.label);
    return u && c.label ? h("a", { class: "btn fx-lift", href: u, target: u.startsWith("https") ? "_blank" : null, rel: "noopener" }, c.label) : null;
  }).filter(Boolean);
  $("contactList").replaceChildren(...made);
  $("contactBox").hidden = !made.length;
}

try { const c = JSON.parse(localStorage.getItem("parishSettings") || "null"); if (c) show(c); } catch (e) {}

async function load() {
  if (!client) return;
  try {
    const { data: s, error } = await client.from("site_settings").select("value").eq("id", 1).maybeSingle();
    if (error) throw error;
    if (s && s.value) {
      show(s.value);
      applyTheme(s.value.theme);
      try {
        localStorage.setItem("parishSettings", JSON.stringify(s.value));
        localStorage.setItem("parishTheme", JSON.stringify(s.value.theme || null));
      } catch (e) {}
    }
  } catch (e) {
    console.warn("Secretaria indisponível.", e);
    if (!$("secGrid").children.length) { $("secEmpty").textContent = "Não foi possível carregar agora. Tente de novo em instantes."; $("secEmpty").hidden = false; }
  }
}

$("today").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
load().finally(() => window.hideSplash && hideSplash());