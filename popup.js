const runtime = globalThis.browser?.runtime || globalThis.chrome.runtime;
const usesPromiseApi = Boolean(globalThis.browser?.runtime);
const $ = (selector) => document.querySelector(selector);
let state = null;
let visibleLimit = 50;

async function send(type, payload = {}) {
  let response;
  if (usesPromiseApi) {
    response = await runtime.sendMessage({ type, payload });
  } else {
    response = await new Promise((resolve, reject) => runtime.sendMessage({ type, payload }, (value) => {
      const error = globalThis.chrome.runtime.lastError;
      if (error) return reject(new Error(error.message));
      resolve(value);
    }));
  }
  if (!response?.ok) throw new Error(response?.error || "No se pudo completar la acción.");
  return response.result;
}

function showStatus(message, isError = false) {
  const status = $("#status");
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.classList.toggle("hidden", !message);
}

function severityName(value) {
  return ["Sin clasificar", "Info", "Aviso", "Media", "Alta", "Crítica"][Number(value)] || "Problema";
}

function categoryFor(problem) {
  const text = `${problem.name || ""} ${(problem.tags || []).map((tag) => `${tag.tag} ${tag.value}`).join(" ")}`.toLocaleLowerCase();
  if (/(disk.{0,12}(space|free|full)|free.{0,12}space|filesystem|file system|inode|volume|partition|storage|espacio|almacenamiento)/.test(text)) return { icon: "🗄️", label: "Espacio" };
  if (/(disk|disco|sda|sdb|nvme|read\/write|i\/o|io wait|latency.*read)/.test(text)) return { icon: "💽", label: "Disco" };
  if (/(\bram\b|memory|memoria|swap|out of memory|oom)/.test(text)) return { icon: "🧠", label: "RAM" };
  if (/(network|red |interface|packet|bandwidth|latency|ping|tcp|ethernet|link down)/.test(text)) return { icon: "🌐", label: "Red" };
  if (/(\bcpu\b|processor|load average|load average|utilization)/.test(text)) return { icon: "⚡", label: "CPU" };
  if (/(database|mysql|postgres|oracle|mariadb|sql server|mongodb)/.test(text)) return { icon: "🛢️", label: "Base de datos" };
  if (/(service|systemd|daemon|process|servicio|unit is not running)/.test(text)) return { icon: "⚙️", label: "Servicio" };
  if (/(host|server|agent|unreachable|no responde)/.test(text)) return { icon: "🖥️", label: "Host" };
  return { icon: "◆", label: "Sistema" };
}

function age(clock) {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - Number(clock)));
  if (seconds < 60) return "<1 min";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h`;
  return `${Math.floor(seconds / 86400)} d`;
}

function hostNames(problem) {
  return (problem.hosts || []).map((host) => host.name).filter(Boolean).join(", ") || "Host no disponible";
}

function claimOwner(problem) {
  if (Number(problem.acknowledged) !== 1) return "";
  const claim = (problem.acknowledges || []).find((entry) => (Number(entry.action) & 2) === 2);
  return claim?.displayName || "Tomado";
}

function makeButton(label, className, handler, disabled = false, title = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.disabled = disabled;
  if (title) {
    button.setAttribute("aria-label", title);
    button.dataset.tooltip = title;
  }
  button.addEventListener("click", handler);
  return button;
}

function previewBell() {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass) return false;
  try {
    const context = new AudioContextClass();
    return context.resume().then(() => {
      if (context.state !== "running") return false;
      const startAt = context.currentTime;
      const partials = [
        { frequency: 440, volume: 0.09, decay: 0.72 },
        { frequency: 880, volume: 0.025, decay: 0.48 },
        { frequency: 1320, volume: 0.01, decay: 0.3 }
      ];
      for (const partial of partials) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = startAt;
        oscillator.type = "sine";
        oscillator.frequency.value = partial.frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(partial.volume, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + partial.decay);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + partial.decay + 0.01);
      }
      setTimeout(() => context.close().catch(() => {}), 900);
      return true;
    }).catch(() => false);
  } catch {
    return false;
  }
}

function renderProblem(problem) {
  const category = categoryFor(problem);
  const critical = Number(problem.severity) >= 4;
  const card = document.createElement("article");
  card.className = `problem-row severity-${problem.severity}${critical ? " critical" : ""}`;

  const top = document.createElement("div");
  top.className = "row-topline";
  const categoryLabel = document.createElement("span");
  categoryLabel.className = "category-label";
  const categoryIcon = document.createElement("span");
  categoryIcon.className = "category-icon";
  categoryIcon.setAttribute("aria-hidden", "true");
  categoryIcon.textContent = category.icon;
  categoryLabel.append(categoryIcon, document.createTextNode(category.label));
  const severity = document.createElement("span");
  severity.className = "severity-label";
  severity.textContent = severityName(problem.severity);
  const ageNode = document.createElement("time");
  ageNode.className = "age-label";
  ageNode.textContent = age(problem.clock);
  top.append(categoryLabel, severity, ageNode);

  const title = document.createElement("h2");
  title.className = "problem-title";
  title.textContent = problem.name || "Problema sin descripción";
  title.title = problem.name || "Problema sin descripción";
  const host = document.createElement("div");
  host.className = "host-name";
  host.textContent = hostNames(problem);
  host.title = host.textContent;

  const owner = claimOwner(problem);
  const actions = document.createElement("div");
  actions.className = "row-actions";
  actions.append(makeButton(owner ? "✓" : "⚑", owner ? "action-button taken" : "action-button take", async () => {
    try { showStatus("Tomando el caso…"); await send("CLAIM", { eventid: problem.eventid }); await refresh(); }
    catch (error) { showStatus(error.message, true); }
  }, Boolean(owner), owner ? `CASO TOMADO\nLo atiende ${owner}` : "TOMAR CASO\nAsignármelo"));

  const noteButton = makeButton("✎", "action-button note-toggle", () => {
    const form = card.querySelector(".note-form");
    form.classList.toggle("hidden");
    if (!form.classList.contains("hidden")) form.querySelector("input").focus();
  }, false, "AÑADIR NOTA\nCompartir una actualización con el equipo");
  actions.append(noteButton);
  actions.append(makeButton("↗", "action-button open-link", () => send("OPEN_PROBLEM", { eventid: problem.eventid }).catch((error) => showStatus(error.message, true)), false, "ABRIR EN ZABBIX\nVer detalle y actividad completa"));

  const messages = (problem.acknowledges || []).filter((entry) => entry.message).slice(0, 3).reverse();
  let notes = null;
  if (messages.length) {
    notes = document.createElement("div");
    notes.className = "row-notes hidden";
    for (const entry of messages) {
      const note = document.createElement("div");
      note.className = "note-line";
      const author = document.createElement("strong");
      author.textContent = entry.displayName || "Operador";
      const text = document.createElement("span");
      text.textContent = entry.message;
      const time = document.createElement("time");
      time.textContent = new Date(Number(entry.clock) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      note.append(author, text, time);
      notes.append(note);
    }
  }

  const form = document.createElement("form");
  form.className = "note-form hidden";
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 500;
  input.placeholder = "Comentario corto para todos…";
  input.setAttribute("aria-label", "Comentario para el equipo");
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = "Enviar";
  form.append(input, submit);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!input.value.trim()) return;
    submit.disabled = true;
    try { await send("ADD_NOTE", { eventid: problem.eventid, message: input.value }); await refresh(); }
    catch (error) { showStatus(error.message, true); submit.disabled = false; }
  });

  const stateLine = document.createElement("div");
  stateLine.className = owner ? "case-state owned" : "case-state unowned";
  stateLine.textContent = owner ? `Atiende ${owner}` : "Sin atender";
  const content = document.createElement("div");
  content.className = "row-content";
  content.append(top, title);
  const details = document.createElement("div");
  details.className = "row-details";
  details.append(host, stateLine);
  if (messages.length) {
    const noteCount = makeButton(`💬 ${messages.length}`, "notes-inline", () => notes.classList.toggle("hidden"), false, "Ver comentarios recientes del equipo");
    details.append(noteCount);
  }
  content.append(details);
  card.append(content, actions);
  if (notes) card.append(notes);
  card.append(form);
  return card;
}

function render() {
  const signedOut = !state?.signedIn;
  $("#signed-out").classList.toggle("hidden", !signedOut);
  $("#content").classList.toggle("hidden", signedOut);
  if (signedOut) return;
  const problems = state.cachedProblems || [];
  const criticalCount = problems.filter((problem) => Number(problem.severity) >= 4).length;
  $("#summary-count").textContent = `${problems.length} activas`;
  $("#critical-count").textContent = criticalCount ? `${criticalCount} críticas` : "Sin críticas";
  $("#critical-count").classList.toggle("hidden", criticalCount === 0);
  $("#operator").textContent = state.currentUser || state.username || "Operador";
  $("#updated-at").textContent = state.lastSyncAt ? `hace ${age(Math.floor(state.lastSyncAt / 1000))}` : "";
  const bell = $("#bell-toggle");
  bell.textContent = state.soundEnabled ? "🔔" : "🔕";
  bell.setAttribute("aria-pressed", String(Boolean(state.soundEnabled)));
  bell.setAttribute("aria-label", state.soundEnabled ? "Desactivar campanita" : "Activar campanita");
  bell.title = state.soundEnabled ? "Campanita activada" : "Campanita desactivada";

  const query = $("#search").value.trim().toLocaleLowerCase();
  const filtered = problems
    .filter((problem) => `${problem.name} ${hostNames(problem)}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => Number(b.severity) - Number(a.severity) || Number(b.clock) - Number(a.clock));
  const visible = filtered.slice(0, visibleLimit);
  $("#problem-list").replaceChildren(...visible.map(renderProblem));
  $("#no-problems").classList.toggle("hidden", filtered.length !== 0);
  const more = $("#show-more");
  more.classList.toggle("hidden", visible.length >= filtered.length);
  more.textContent = `Mostrar ${Math.min(50, filtered.length - visible.length)} más (${visible.length} de ${filtered.length})`;
  if (state.connectionError) showStatus(state.connectionError, true);
  else showStatus("");
}

async function refresh() {
  const button = $("#refresh");
  if (button.disabled) return;
  button.disabled = true;
  button.classList.add("refreshing");
  button.title = "Actualizando alertas…";
  showStatus("Consultando alertas en Zabbix…");
  try {
    await send("REFRESH");
    state = await send("GET_STATE");
    render();
    showStatus("Lista actualizada.");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
    button.classList.remove("refreshing");
    button.title = "Actualizar alertas ahora";
  }
}

$("#refresh").addEventListener("click", refresh);
$("#search").addEventListener("input", () => { visibleLimit = 50; render(); });
$("#show-more").addEventListener("click", () => { visibleLimit += 50; render(); });
$("#bell-toggle").addEventListener("click", async () => {
  try {
    const enabled = !state?.soundEnabled;
    const previewPromise = enabled ? previewBell() : Promise.resolve(true);
    const result = await send("SET_SOUND", { enabled });
    state = { ...state, soundEnabled: result.soundEnabled };
    render();
    const previewStarted = await previewPromise;
    if (enabled && !previewStarted) showStatus("Campanita activada, pero este navegador no permitió reproducir la prueba de sonido.", true);
  } catch (error) { showStatus(error.message, true); }
});
$("#open-options").addEventListener("click", () => runtime.openOptionsPage());
$("#settings").addEventListener("click", () => runtime.openOptionsPage());
$("#logout").addEventListener("click", async () => { await send("LOGOUT"); state = await send("GET_STATE"); render(); });

send("GET_STATE").then((value) => { state = value; render(); }).catch((error) => showStatus(error.message, true));
