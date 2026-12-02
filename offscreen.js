const runtime = globalThis.browser?.runtime || globalThis.chrome.runtime;
let audioContext;

async function playBell() {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass) return false;
  if (!audioContext || audioContext.state === "closed") audioContext = new AudioContextClass();
  const context = audioContext;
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

runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target === "offscreen" && message.type === "PLAY_BELL") {
    playBell().then((ok) => sendResponse({ ok })).catch(() => sendResponse({ ok: false }));
    return true;
  }
});
