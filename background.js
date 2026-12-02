const API_ALARM = "zabbix-poll";
const POLL_MINUTES = 0.5;

const usesPromiseApi = Boolean(globalThis.browser?.runtime);
const api = usesPromiseApi ? globalThis.browser : globalThis.chrome;

function callApi(receiver, method, args) {
  if (usesPromiseApi) return receiver[method](...args);
  return new Promise((resolve, reject) => receiver[method](...args, (result) => {
    const error = globalThis.chrome.runtime.lastError;
    if (error) return reject(new Error(error.message));
    resolve(result);
  }));
}

function storageGet(keys) {
  return callApi(api.storage.local, "get", [keys]);
}

function storageSet(values) {
  return callApi(api.storage.local, "set", [values]);
}

function storageRemove(keys) {
  return callApi(api.storage.local, "remove", [keys]);
}

function alarmCreate(name, info) {
  return api.alarms.create(name, info);
}

function notify(id, options) {
  return callApi(api.notifications, "create", [id, options]);
}

function normalizeBaseUrl(value) {
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("La URL debe comenzar con https:// o http://.");
  }
  if (parsed.username || parsed.password) throw new Error("No incluyas credenciales dentro de la URL.");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !loopback) {
    throw new Error("Por seguridad, usa HTTPS. HTTP solo se permite en localhost para pruebas.");
  }
  parsed.hash = "";
  parsed.search = "";
  parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  return parsed.toString().replace(/\/$/, "");
}

function apiUrl(baseUrl) {
  return `${baseUrl}/api_jsonrpc.php`;
}

async function zabbixRequest(method, params, token) {
  const { baseUrl } = await storageGet(["baseUrl"]);
  if (!baseUrl) throw new Error("Configura primero la URL de Zabbix.");
  const headers = { "Content-Type": "application/json-rpc" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(apiUrl(baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", method, params, id: Date.now() }),
      cache: "no-store"
    });
  } catch {
    throw new Error("No se pudo conectar con Zabbix. Revisa la URL, la red y el certificado HTTPS.");
  }
  if (!response.ok) throw new Error(`Zabbix respondió HTTP ${response.status}.`);
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.data || payload.error.message || "Error de la API de Zabbix.");
  return payload.result;
}

async function requireSession() {
  const values = await storageGet(["sessionToken", "username"]);
  if (!values.sessionToken) throw new Error("Inicia sesión con tu cuenta de Zabbix.");
  return values;
}

async function getProblems() {
  const { sessionToken } = await requireSession();
  const problems = await zabbixRequest("problem.get", {
    output: ["eventid", "name", "severity", "clock", "acknowledged", "r_eventid", "r_clock", "objectid", "opdata", "suppressed"],
    recent: true,
    sortfield: ["eventid"],
    sortorder: "DESC",
    selectAcknowledges: "extend",
    selectTags: "extend"
  }, sessionToken);

  const triggerIds = [...new Set(problems.map((problem) => problem.objectid).filter(Boolean))];
  const { triggerHostCache = {}, userNameCache = {} } = await storageGet(["triggerHostCache", "userNameCache"]);
  const missingTriggerIds = triggerIds.filter((id) => !triggerHostCache[id]);
  let triggers = [];
  if (missingTriggerIds.length) {
    try {
      triggers = await zabbixRequest("trigger.get", {
        output: ["triggerid", "description"],
        triggerids: missingTriggerIds,
        selectHosts: ["hostid", "name"]
      }, sessionToken);
    } catch {
      // Host names are useful context but not required to show or update a problem.
    }
  }
  const triggersById = { ...triggerHostCache, ...Object.fromEntries(triggers.map((trigger) => [trigger.triggerid, trigger])) };
  for (const id of missingTriggerIds) {
    if (!triggersById[id]) triggersById[id] = { triggerid: id, hosts: [] };
  }

  const updates = problems.flatMap((problem) => problem.acknowledges || []);
  const userIds = [...new Set(updates.map((entry) => entry.userid).filter(Boolean))];
  const missingUserIds = userIds.filter((id) => !userNameCache[id]);
  let users = [];
  if (missingUserIds.length) {
    try {
      users = await zabbixRequest("user.get", {
        output: ["userid", "username", "name", "surname"],
        userids: missingUserIds
      }, sessionToken);
    } catch {
      // Some user roles cannot query the user list; retain readable ID fallbacks.
    }
  }
  const usersById = { ...userNameCache, ...Object.fromEntries(users.map((user) => [user.userid, [user.name, user.surname].filter(Boolean).join(" ") || user.username])) };
  for (const id of missingUserIds) {
    if (!usersById[id]) usersById[id] = `Operador ${id}`;
  }
  const retainedTriggerCache = Object.fromEntries(triggerIds.filter((id) => triggersById[id]).map((id) => [id, triggersById[id]]));
  const retainedUserCache = Object.fromEntries(userIds.filter((id) => usersById[id]).map((id) => [id, usersById[id]]));
  await storageSet({ triggerHostCache: retainedTriggerCache, userNameCache: retainedUserCache });
  const enriched = problems.map((problem) => ({
    ...problem,
    hosts: triggersById[problem.objectid]?.hosts || [],
    acknowledges: (problem.acknowledges || []).map((entry) => ({
      ...entry,
      displayName: usersById[entry.userid] || (entry.userid ? `Operador ${entry.userid}` : "Operador")
    }))
  }));

  const openProblems = enriched.filter((problem) => !problem.r_eventid || problem.r_eventid === "0");
  return { all: enriched, open: openProblems };
}

async function setBadge(problems) {
  const count = problems.length;
  const critical = problems.filter((problem) => Number(problem.severity) >= 4);
  const color = count === 0 ? "#27864a" : critical.length ? "#e12636" : "#e08a00";
  const badgeText = critical.length ? `${Math.min(critical.length, 9)}${critical.length > 9 ? "+" : "!"}` : count ? String(Math.min(count, 99)) : "";
  await callApi(api.action, "setBadgeBackgroundColor", [{ color }]);
  await callApi(api.action, "setBadgeText", [{ text: badgeText }]);
  const sorted = [...problems].sort((a, b) => Number(b.severity) - Number(a.severity) || Number(b.clock) - Number(a.clock));
  const preview = sorted.slice(0, 3).map((problem, index) => {
    const host = problem.hosts?.[0]?.name;
    const name = String(problem.name || "Problema").replace(/[\r\n]+/g, " ").slice(0, 64);
    const marker = Number(problem.severity) >= 4 ? "🔴" : "🟠";
    return `${index + 1}. ${marker} ${severityLabel(problem.severity)}${host ? ` · ${host}` : ""}\n   ${name}`;
  }).join("\n");
  const title = count
    ? `${count} activas${critical.length ? ` · ${critical.length} críticas` : ""}\n${preview}`.slice(0, 950)
    : "Zabbix Support Alerts · Sin problemas activos";
  await callApi(api.action, "setTitle", [{ title }]);
}

async function playBell() {
  const { soundEnabled } = await storageGet(["soundEnabled"]);
  if (!soundEnabled) return;

  if (api.offscreen) {
    const documentUrl = api.runtime.getURL("offscreen.html");
    const contexts = api.runtime.getContexts
      ? await api.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [documentUrl] })
      : [];
    const exists = contexts.length || (api.offscreen.hasDocument ? await api.offscreen.hasDocument() : false);
    if (!exists) {
      try {
        await api.offscreen.createDocument({
          url: "offscreen.html",
          reasons: ["AUDIO_PLAYBACK"],
          justification: "Reproducir el aviso sonoro opcional al aparecer una alerta nueva."
        });
      } catch {
        // A document may have been opened by another alert at the same time.
      }
    }
    const response = await callApi(api.runtime, "sendMessage", [{ target: "offscreen", type: "PLAY_BELL" }]);
    if (!response?.ok) throw new Error("No se pudo iniciar la campanita.");
    return;
  }

  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  if (context.state === "suspended") {
    try { await context.resume(); } catch { return false; }
  }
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
}

async function syncProblems({ alertNew = true } = {}) {
  const { open, all } = await getProblems();
  const { lastSeenIds = [] } = await storageGet(["lastSeenIds"]);
  const priorIds = new Set(lastSeenIds);
  if (alertNew) {
    let foundNewProblems = false;
    for (const problem of open) {
      if (!priorIds.has(problem.eventid)) {
        foundNewProblems = true;
        await notify(`problem-${problem.eventid}`, {
          type: "basic",
          iconUrl: "icons/icon-128.png",
          title: `${severityLabel(problem.severity)}: nuevo problema`,
          message: `${problem.name}${problem.hosts?.length ? ` · ${problem.hosts.map((host) => host.name).join(", ")}` : ""}`,
          priority: Number(problem.severity) >= 4 ? 2 : 0
        });
      }
    }
    if (foundNewProblems) playBell().catch(() => {});
    const resolvedById = new Map(all.filter((problem) => problem.r_eventid && problem.r_eventid !== "0").map((problem) => [problem.eventid, problem]));
    for (const eventid of priorIds) {
      const resolved = resolvedById.get(eventid);
      if (resolved) {
        await notify(`recovered-${eventid}`, {
          type: "basic",
          iconUrl: "icons/icon-128.png",
          title: "Problema recuperado",
          message: resolved.name || "El incidente se resolvió.",
          priority: 0
        });
      }
    }
  }
  await storageSet({
    lastSeenIds: open.map((problem) => problem.eventid),
    cachedProblems: open,
    lastSyncAt: Date.now(),
    connectionError: ""
  });
  await setBadge(open);
  return open;
}

function severityLabel(value) {
  return ["Sin clasificar", "Información", "Advertencia", "Promedio", "Alto", "Desastre"][Number(value)] || "Problema";
}

async function login({ baseUrl, username, password }) {
  const normalized = normalizeBaseUrl(baseUrl);
  const { sessionToken: previousToken } = await storageGet(["sessionToken"]);
  if (previousToken) await logout();
  await storageSet({ baseUrl: normalized });
  const result = await zabbixRequest("user.login", { username: username.trim(), password, userData: true }, null);
  const sessionToken = typeof result === "string" ? result : result.sessionid;
  const current = typeof result === "object" ? result : null;
  await storageSet({
    sessionToken,
    sessionKind: "user-login",
    username: current?.username || username.trim(),
    currentUser: current ? [current.name, current.surname].filter(Boolean).join(" ") || current.username : username.trim(),
    lastSeenIds: []
  });
  try {
    await syncProblems({ alertNew: false });
  } catch (error) {
    try { await zabbixRequest("user.logout", [], sessionToken); } catch { /* Expire the local session even if logout cannot reach Zabbix. */ }
    await storageRemove(["sessionToken", "sessionKind", "username", "currentUser", "cachedProblems", "lastSeenIds"]);
    throw error;
  }
  await alarmCreate(API_ALARM, { periodInMinutes: POLL_MINUTES });
  return { username: current?.username || username.trim() };
}

async function logout() {
  const { sessionToken, sessionKind } = await storageGet(["sessionToken", "sessionKind"]);
  if (sessionToken && sessionKind !== "api-token") {
    try { await zabbixRequest("user.logout", [], sessionToken); } catch { /* Clear local access even if Zabbix is offline. */ }
  }
  await storageRemove(["sessionToken", "sessionKind", "username", "currentUser", "cachedProblems", "lastSeenIds", "lastSyncAt", "connectionError", "triggerHostCache", "userNameCache"]);
  api.alarms.clear(API_ALARM);
  await setBadge([]);
  return true;
}

async function addNote({ eventid, message }) {
  const { sessionToken } = await requireSession();
  const text = String(message || "").trim();
  if (!text) throw new Error("Escribe un comentario antes de enviarlo.");
  if (text.length > 500) throw new Error("El comentario debe tener 500 caracteres o menos.");
  await zabbixRequest("event.acknowledge", { eventids: [eventid], action: 4, message: text }, sessionToken);
  return syncProblems({ alertNew: false });
}

async function claimCase({ eventid }) {
  const { sessionToken } = await requireSession();
  const { open } = await getProblems();
  const target = open.find((problem) => problem.eventid === eventid);
  if (!target) throw new Error("El problema ya no está activo; actualiza la lista.");
  if (Number(target.acknowledged) === 1) {
    const claimedBy = (target.acknowledges || []).find((entry) => (Number(entry.action) & 2) === 2);
    throw new Error(`Este caso ya fue reconocido${claimedBy?.displayName ? ` por ${claimedBy.displayName}` : " por otro operador"}.`);
  }
  await zabbixRequest("event.acknowledge", {
    eventids: [eventid],
    action: 2
  }, sessionToken);
  return syncProblems({ alertNew: false });
}

async function openProblem({ eventid }) {
  const { baseUrl } = await storageGet(["baseUrl"]);
  const url = `${baseUrl}/zabbix.php?action=problem.view&filter_set=1&filter_show=1&filter_eventids%5B%5D=${encodeURIComponent(eventid)}`;
  return callApi(api.tabs, "create", [{ url }]);
}

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target === "offscreen") return false;
  const execute = async () => {
    switch (message?.type) {
      case "LOGIN": return login(message.payload);
      case "LOGOUT": return logout();
      case "GET_STATE": {
        const data = await storageGet(["baseUrl", "username", "currentUser", "sessionToken", "cachedProblems", "lastSyncAt", "connectionError", "soundEnabled"]);
        const { sessionToken, ...safeData } = data;
        return { ...safeData, signedIn: Boolean(sessionToken) };
      }
      case "REFRESH": return syncProblems({ alertNew: false });
      case "SET_SOUND": {
        const soundEnabled = Boolean(message.payload?.enabled);
        await storageSet({ soundEnabled });
        return { soundEnabled };
      }
      case "ADD_NOTE": return addNote(message.payload);
      case "CLAIM": return claimCase(message.payload);
      case "OPEN_PROBLEM": return openProblem(message.payload);
      default: throw new Error("Acción desconocida.");
    }
  };
  execute().then((result) => sendResponse({ ok: true, result })).catch(async (error) => {
    await storageSet({ connectionError: error.message });
    sendResponse({ ok: false, error: error.message });
  });
  return true;
});

api.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === API_ALARM) syncProblems({ alertNew: true }).catch(async (error) => {
    await storageSet({ connectionError: error.message });
  });
});

api.notifications.onClicked.addListener((notificationId) => {
  const eventid = notificationId.replace(/^problem-/, "");
  if (eventid !== notificationId) openProblem({ eventid });
});

api.runtime.onStartup.addListener(async () => {
  const { sessionToken } = await storageGet(["sessionToken"]);
  if (sessionToken) alarmCreate(API_ALARM, { periodInMinutes: POLL_MINUTES });
});
