(function () {
  "use strict";

  const { createSession, sampleBits, message } = globalThis.QorientaLab;
  const get = id => document.getElementById(id);
  const crypto = globalThis.crypto;
  const session = createSession();
  const selectedSeconds = () => Number(get("lifetime").querySelector(":checked").value);
  const stateText = {
    ready: "Ready",
    creating: "Creating",
    active: "Active",
    ended: "Ended",
    expired: "Expired",
    error: "Unavailable"
  };
  const instructions = {
    ready: "Start the experiment to create a new key.",
    creating: "Creating a key and encrypting the sample…",
    active: "Try decrypting now, then repeat after the key expires.",
    ended: "Session ended. Try decrypting again with the key gone.",
    expired: "Time is up. Try decrypting the same ciphertext again.",
    error: "Your browser could not create this sample. Try a secure browser context."
  };
  let previous;
  let interval;
  let run = 0;

  function draw() {
    const { state, remainingMs, seconds, ciphertext, iv } = session.inspect();
    const active = state === "active";
    const busy = state === "creating";
    const waiting = state === "ready" || busy;
    const display = waiting ? selectedSeconds() : Math.ceil(remainingMs / 1000);
    get("clock").textContent = display + " s";
    get("progress").style.strokeDashoffset = waiting ? 0 : 1 - remainingMs / (seconds * 1000);
    if (previous === state) return;
    previous = state;
    clearInterval(interval);
    if (active) interval = setInterval(draw, 125);
    get("state").textContent = stateText[state];
    get("lifetime").disabled = active || busy;
    get("start").disabled = busy;
    get("start").textContent = active ? "Restart with new key" : busy ? "Encrypting…" :
      state === "ready" ? "Start experiment" : "Start new experiment";
    get("end").disabled = !active;
    get("read").disabled = !ciphertext;
    get("sealed").textContent = ciphertext || "Start to encrypt the sample.";
    get("iv").textContent = iv || "—";
    get("result").textContent = instructions[state];
  }

  async function start() {
    run++;
    const next = session.start(selectedSeconds());
    draw();
    try {
      await next;
    } catch {
      // The session enters its error state. Show only the public guidance.
    }
    draw();
  }

  async function read() {
    const current = run;
    get("read").disabled = true;
    try {
      const plaintext = await session.read();
      if (current !== run) return;
      draw();
      get("result").textContent = plaintext !== null && session.inspect().state === "active"
        ? "Decrypted · " + plaintext
        : "Blocked · This session has no active key. Start again to encrypt a fresh sample.";
    } catch {
      if (current === run) get("result").textContent = "Decryption failed. Start a new experiment.";
    } finally {
      if (current === run) get("read").disabled = false;
    }
  }

  function end() {
    run++;
    session.end();
    draw();
  }

  function resample() {
    const sample = sampleBits();
    const cells = Array.from(sample.bits, bit => {
      const cell = document.createElement("span");
      cell.textContent = bit;
      if (bit === "1") cell.className = "one";
      return cell;
    });
    get("grid").replaceChildren(...cells);
    get("ones").textContent = sample.ones + " ones";
    get("zeros").textContent = sample.zeros + " zeros";
    get("hex").textContent = sample.hex;
  }

  get("sample").textContent = message;
  if (crypto?.subtle && crypto.getRandomValues) {
    get("start").addEventListener("click", start);
    get("read").addEventListener("click", read);
    get("end").addEventListener("click", end);
    get("lifetime").addEventListener("change", draw);
    document.addEventListener("visibilitychange", draw);
    window.addEventListener("pagehide", end);
    draw();
  } else {
    get("notice").hidden = false;
    get("notice").textContent = "The key exercise needs Web Crypto. Open this page in a current browser that allows Web Crypto on local files, or use HTTPS or localhost.";
  }

  if (crypto?.getRandomValues) {
    get("resample").disabled = false;
    get("resample").addEventListener("click", resample);
    resample();
  } else {
    get("hex").textContent = "Browser randomness is unavailable.";
  }
})();
