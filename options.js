const runtime = globalThis.browser?.runtime || globalThis.chrome.runtime;
const $ = (selector) => document.querySelector(selector);

function send(type, payload = {}) {
  return new Promise((resolve, reject) => runtime.sendMessage({ type, payload }, (response) => {
    const error = globalThis.chrome?.runtime?.lastError;
    if (error) return reject(new Error(error.message));
    if (!response?.ok) return reject(new Error(response?.error || "No se pudo completar la acción."));
    resolve(response.result);
  }));
}

function showStatus(message, isError = false) {
  const status = $("#status");
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.classList.toggle("hidden", !message);
}

async function requestOriginPermission(baseUrl) {
  const origin = new URL(baseUrl).origin;
  const permissions = globalThis.chrome.permissions;
  const ok = await new Promise((resolve) => permissions.request({ origins: [`${origin}/*`] }, resolve));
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
