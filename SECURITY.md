# Security Policy

## Scope

**Jeetu Vision Lab** consists of:
1. A static, 100% client-side web application (`index.html`, `styles.css`, `app.js`, `favicon.svg`) with no backend server, no database, and no user authentication.
2. A local Python desktop application (`Upload Photo or Video.py`).

## Security Controls Implemented

- Strict Content Security Policy (`script-src 'self'`, `object-src 'none'`, `connect-src 'none'`, `frame-src 'none'`, `worker-src 'none'`).
- Runtime anti-clickjacking frame protection plus HTTP response security headers template (`_headers`).
- Binary magic-byte signature validation and strict resolution/memory bounds on uploaded images and videos.
- Zero `innerHTML` / `eval` / unsafe DOM sinks and control/BiDi/Zalgo sanitization on text & filenames.
- Atomic, symlink-safe PNG snapshot export in the desktop application.
- Automated SAST, secret-pattern scanning, and security regression testing via GitHub Actions.

## Reporting a Vulnerability

If you discover a security vulnerability in this repository:

1. **Do not** disclose the issue publicly in GitHub Issues or Pull Requests before a fix is ready.
2. Report the finding privately via GitHub **Private Vulnerability Reporting** (Security Advisories) on this repository if enabled, or contact the repository maintainer directly.
3. Include clear reproduction steps, affected file(s), and potential impact.

We aim to acknowledge reports promptly and release fixes without unnecessary delay.
