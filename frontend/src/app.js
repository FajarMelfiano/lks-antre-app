// The dashboard talks to the backend with relative paths only.
// In AWS the Application Load Balancer routes /api/notify/* to the notifier
// service and every other /api/* request to the queue-api service.
const api = (path, opts = {}) =>
  fetch(path, { headers: { "Content-Type": "application/json" }, ...opts }).then(async (r) => {
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || data.message || r.statusText), { status: r.status });
    return data;
  });

let polis = [];

async function loadHealth() {
  const el = document.getElementById("health");
  try {
    const [a, n] = await Promise.allSettled([api("/api/health"), api("/api/notify/health")]);
    const ok = a.status === "fulfilled" && n.status === "fulfilled";
    el.textContent = ok ? "semua layanan sehat" : "ada layanan bermasalah";
    el.className = "badge " + (ok ? "ok" : "bad");
  } catch (_) { el.textContent = "tidak terhubung"; el.className = "badge bad"; }
  api("/api/info").then((i) => (document.getElementById("clinic").textContent = i.clinic)).catch(() => {});
}

async function loadPolis() {
  polis = await api("/api/polis");
  document.getElementById("poli-select").innerHTML = polis.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
  document.getElementById("call-buttons").innerHTML = polis
    .map((p) => `<button data-poli="${p.id}">Panggil ${p.name}</button>`).join("");
  document.querySelectorAll("#call-buttons button").forEach((b) =>
    b.addEventListener("click", async () => {
      try { const t = await api(`/api/queues/${b.dataset.poli}/call`, { method: "POST" }); toast(`Memanggil ${t.ticket_number}`); }
      catch (e) { toast(e.status === 404 ? "Tidak ada antrean menunggu" : e.message); }
      refresh();
    })
  );
}

function toast(msg) { document.getElementById("ticket-result").textContent = msg; }

async function refresh() {
  try {
    const tickets = await api("/api/tickets");
    document.getElementById("tickets").innerHTML = tickets
      .map((t) => `<tr><td>${t.ticket_number}</td><td>${t.poli}</td><td>${escapeHtml(t.patient_name)}</td><td>${t.status}</td><td>${new Date(t.created_at).toLocaleTimeString("id-ID")}</td></tr>`)
      .join("");
    const current = await Promise.all(polis.map((p) => api(`/api/queues/${p.id}/current`).catch(() => null)));
    document.getElementById("current").innerHTML = current.filter(Boolean)
      .map((c) => `<div class="tile"><div class="muted">${c.poli}</div><div class="num">${c.current ? c.current.ticket_number : "-"}</div><div class="muted">${c.waiting} menunggu</div></div>`)
      .join("");
  } catch (e) { console.error(e); }
  try {
    const [stats, recent] = await Promise.all([api("/api/notify/stats"), api("/api/notify/recent")]);
    document.getElementById("stats").textContent = `Total notifikasi: ${stats.total}`;
    document.getElementById("notifications").innerHTML = recent.map((n) => `<li>${escapeHtml(n.message)}</li>`).join("");
  } catch (e) { document.getElementById("stats").textContent = "Notifier belum tersedia"; }
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

document.getElementById("ticket-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = new FormData(ev.target);
  try {
    const t = await api("/api/tickets", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    toast(`Nomor antrean Anda: ${t.ticket_number}`);
    ev.target.reset();
  } catch (e) { toast(e.message); }
  refresh();
});

(async () => { await loadHealth(); await loadPolis(); await refresh(); setInterval(refresh, 5000); setInterval(loadHealth, 30000); })();
