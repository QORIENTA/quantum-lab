# QORIENTA · Quantum Lab

[![CI](https://github.com/QORIENTA/quantum-lab/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/QORIENTA/quantum-lab/actions/workflows/ci.yml) · [Usage terms](LICENSE) · [Support](https://github.com/QORIENTA/.github/blob/main/SUPPORT.md)

Two short browser exercises explore when access to an encrypted message ends and how random bytes look in binary. Try the wider [QORIENTA Lab](https://qorienta.com/lab) for more experiments.

## Run locally

Download the project, extract it and open `index.html` in a current desktop browser. Keep the HTML, CSS and JavaScript files together. No package installation or API key is required. If the browser restricts Web Crypto on local files, use an HTTPS or localhost static preview.

1. **Key lifetime.** Select 10 seconds, start the experiment and choose **Decrypt sample**. Wait for **Expired** and try again. The ciphertext remains visible, but the app refuses to decrypt it. Repeat with **End early**.
2. **Random bits.** Generate a new 16-byte sample. Compare the grid to its hexadecimal representation. Each row contains two bytes. The count of ones can change on every run.

## What the exercises show

The first exercise creates a fresh non-extractable AES-256-GCM key with Web Crypto and encrypts one fixed sample using a random 12-byte IV. The lifetime starts when encryption completes. The app checks its deadline before and after decryption and drops its key reference when it observes expiry. Inactive tabs may delay the visible countdown.

Expiry is an application rule. There is no guarantee of physical memory erasure, and previously read text cannot be recalled. The lab never requests or imports your own keys or messages. Neither exercise stores data or calls a remote API. Only following the link to the full lab leaves the local page.

The grid uses `crypto.getRandomValues` separately from the key exercise. It does not show key bytes or measure randomness quality. These are classical browser exercises. They do not use quantum hardware, provide a quantum random source or implement a post-quantum protocol.

## Test

With Node.js 22 or 24, run from the project folder

```sh
node --test
```

Tests use Node’s Web Crypto API and controlled clocks to cover the deadline, early termination, asynchronous operations, provider failures and binary display. They do not need network access.
