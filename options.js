const runtime = globalThis.browser?.runtime || globalThis.chrome.runtime;
const usesPromiseApi = Boolean(globalThis.browser?.runtime);
const $ = (selector) => document.querySelector(selector);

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

async function requestOriginPermission(baseUrl) {
  const origin = new URL(baseUrl).origin;
  const permissions = globalThis.browser?.permissions || globalThis.chrome.permissions;
  const request = { origins: [`${origin}/*`] };
  const ok = usesPromiseApi
    ? await permissions.request(request)
    : await new Promise((resolve, reject) => permissions.request(request, (granted) => {
      const error = globalThis.chrome.runtime.lastError;
      if (error) return reject(new Error(error.message));
      resolve(granted);
    }));
  if (!ok) throw new Error("Se necesita permiso para conectar con esa instancia de Zabbix.");
}

send("GET_STATE").then((state) => {
  if (state.baseUrl) $("#base-url").value = state.baseUrl;
  if (state.username) $("#username").value = state.username;
  if (state.signedIn) showStatus(`Sesión activa como ${state.currentUser || state.username}.`);
}).catch((error) => showStatus(error.message, true));

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#login");
  button.disabled = true;
  showStatus("Conectando…");
  try {
    const baseUrl = $("#base-url").value.trim().replace(/\/+$/, "");
    await requestOriginPermission(baseUrl);
    const result = await send("LOGIN", {
      baseUrl,
      username: $("#username").value,
      password: $("#password").value
    });
    $("#password").value = "";
    showStatus(`Sesión iniciada como ${result.username}. Ya puedes cerrar esta pestaña.`);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
});
