// A classic script keeps the exercises usable from file:// without a server.
(function () {
  "use strict";

  const message = "Meet at the observatory at 19:00.";
  const durations = Object.freeze([10, 30, 60]);

  function hex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function sampleBits(provider = globalThis.crypto) {
    const bytes = provider.getRandomValues(new Uint8Array(16));
    const bits = Array.from(bytes, byte => byte.toString(2).padStart(8, "0")).join("");
    const ones = bits.split("1").length - 1;
    return Object.freeze({ bits, hex: hex(bytes), ones, zeros: bits.length - ones });
  }

  // One key, one encryption. The UI gets only public display data.
  function createSession({
    provider = globalThis.crypto,
    monotonic = () => performance.now(),
    wall = () => Date.now()
  } = {}) {
    let generation = 0;
    let state = "ready";
    let seconds = 30;
    let started = 0;
    let startedWall = 0;
    let key = null;
    let iv = null;
    let ciphertext = null;

    function close(reason) {
      generation += 1;
      key = null;
      state = reason;
    }

    // Timer callbacks can arrive late in background tabs. Enforce the limit
    // on every operation, including completion of asynchronous Web Crypto calls.
    function remaining() {
      if (state !== "active") return 0;
      const elapsed = Math.max(0, monotonic() - started, wall() - startedWall);
      const ms = Math.max(0, seconds * 1000 - elapsed);
      if (ms === 0) close("expired");
      return ms;
    }

    function inspect() {
      const remainingMs = remaining();
      return Object.freeze({
        state, seconds, remainingMs,
        iv: iv && hex(iv),
        ciphertext: ciphertext && hex(ciphertext)
      });
    }

    async function start(duration = 30) {
      if (!durations.includes(duration)) throw new RangeError("Select 10, 30 or 60 seconds.");
      close("creating");
      const current = generation;
      seconds = duration;
      iv = ciphertext = null;
      try {
        const generated = await provider.subtle.generateKey(
          { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
        );
        if (generation !== current) return;
        const nonce = provider.getRandomValues(new Uint8Array(12));
        const sealed = await provider.subtle.encrypt(
          { name: "AES-GCM", iv: nonce }, generated, new TextEncoder().encode(message)
        );
        if (generation !== current) return;
        iv = nonce;
        ciphertext = new Uint8Array(sealed);
        key = generated;
        started = monotonic();
        startedWall = wall();
        state = "active";
      } catch (error) {
        if (generation !== current) return;
        close("error");
        throw error;
      }
    }

    async function read() {
      if (!remaining()) return null;
      const current = generation;
      const plain = await provider.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
      if (generation !== current || !remaining()) return null;
      return new TextDecoder().decode(plain);
    }

    function end() {
      remaining();
      if (state === "active" || state === "creating") close("ended");
    }

    return Object.freeze({ start, read, end, inspect });
  }

  const lab = Object.freeze({ createSession, sampleBits, durations, message });
  if (typeof module === "object" && module.exports) module.exports = lab;
  else globalThis.QorientaLab = lab;
})();
