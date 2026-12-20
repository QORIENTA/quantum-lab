import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import lab from "./lab.js";

function fixture(provider = webcrypto) {
  let tick = 0;
  let wall = 1000;
  const session = lab.createSession({
    provider, monotonic: () => tick, wall: () => wall
  });
  return {
    session,
    advance: ms => { tick += ms; },
    adjustClock: ms => { wall += ms; }
  };
}

function intercept(method, fn) {
  return {
    getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
    subtle: {
      generateKey: webcrypto.subtle.generateKey.bind(webcrypto.subtle),
      encrypt: webcrypto.subtle.encrypt.bind(webcrypto.subtle),
      decrypt: webcrypto.subtle.decrypt.bind(webcrypto.subtle),
      [method]: fn
    }
  };
}

test("real Web Crypto round trip with a non-extractable AES-256-GCM key", async () => {
  const { session } = fixture(intercept("encrypt", (algorithm, key, bytes) => {
    assert.equal(key.extractable, false);
    assert.equal(key.algorithm.name, "AES-GCM");
    assert.equal(key.algorithm.length, 256);
    assert.equal(algorithm.iv.length, 12);
    return webcrypto.subtle.encrypt(algorithm, key, bytes);
  }));
  assert.equal(await session.read(), null);
  await session.start();
  const record = session.inspect();
  assert.equal(record.state, "active");
  assert.equal(record.remainingMs, 30_000);
  assert.match(record.iv, /^[0-9a-f]{24}$/);
  assert.equal(record.ciphertext.length, 2 * (Buffer.byteLength(lab.message) + 16));
  assert.ok(!("key" in record));
  assert.equal(await session.read(), lab.message);
});

test("the deadline applies even without a timer callback", async () => {
  for (const seconds of [10, 30, 60]) {
    const { session, advance } = fixture();
    await session.start(seconds);
    const before = session.inspect();
    advance(seconds * 1000 - 1);
    assert.equal(await session.read(), lab.message);
    advance(1);
    assert.equal(await session.read(), null);
    const after = session.inspect();
    assert.equal(after.state, "expired");
    assert.equal(after.remainingMs, 0);
    assert.equal(after.ciphertext, before.ciphertext);
    session.end();
    assert.equal(session.inspect().state, "expired");
  }
});

test("clock rollback cannot extend the monotonic deadline, and sleep advances wall time", async () => {
  const { session, advance, adjustClock } = fixture();
  await session.start();
  adjustClock(-60_000);
  advance(30_000);
  assert.equal(await session.read(), null);
  await session.start();
  adjustClock(30_000);
  assert.equal(await session.read(), null);
});

test("end blocks access immediately and a new run creates its own record", async () => {
  const { session } = fixture();
  await session.start();
  const previous = session.inspect();
  session.end();
  assert.equal(session.inspect().state, "ended");
  assert.equal(await session.read(), null);
  await session.start(10);
  assert.notEqual(session.inspect().ciphertext, previous.ciphertext);
  assert.equal(await session.read(), lab.message);
});

test("an invalid duration does not replace a running exercise", async () => {
  const { session } = fixture();
  await session.start(10);
  for (const invalid of ["10", 0, 5, NaN, -30, 10.1, null]) {
    await assert.rejects(session.start(invalid), RangeError);
  }
  assert.equal(await session.read(), lab.message);
});

test("a late decryption cannot reveal plaintext after expiry or replacement", async () => {
  const { session, advance } = fixture();
  await session.start(10);
  const pending = session.read();
  advance(10_000);
  assert.equal(await pending, null);
  await session.start(10);
  const stale = session.read();
  await session.start(60);
  assert.equal(await stale, null);
  assert.equal(await session.read(), lab.message);
});

test("cancelling during generation cannot restore an ended key", async () => {
  const { session } = fixture();
  const creating = session.start();
  session.end();
  await creating;
  assert.equal(session.inspect().state, "ended");
  assert.equal(session.inspect().ciphertext, null);
  assert.equal(await session.read(), null);
});

test("a provider error cannot leave an earlier key accessible", async () => {
  let fail = false;
  const { session } = fixture(intercept("generateKey", (...args) => {
    if (fail) throw new Error("simulated failure");
    return webcrypto.subtle.generateKey(...args);
  }));
  await session.start();
  fail = true;
  await assert.rejects(session.start(), /simulated failure/);
  assert.equal(session.inspect().state, "error");
  assert.equal(await session.read(), null);
  assert.equal(session.inspect().ciphertext, null);
});

test("the 128-bit grid preserves leading zeros and agrees with its hex display", () => {
  const sample = lab.sampleBits({
    getRandomValues(bytes) {
      bytes.set([1, 128, 255]);
      return bytes;
    }
  });
  assert.equal(sample.bits.length, 128);
  assert.equal(sample.bits.slice(0, 24), "000000011000000011111111");
  assert.equal(sample.hex, "0180ff" + "00".repeat(13));
  assert.equal(sample.ones, 10);
  assert.equal(sample.zeros, 118);
});
