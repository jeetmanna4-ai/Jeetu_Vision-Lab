import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const stylesCss = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const headersFile = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
const faviconSvg = fs.readFileSync(path.join(ROOT, "favicon.svg"), "utf8");

test("index.html enforces strict CSP without unsafe-inline, unsafe-eval, or data: URIs", () => {
  const cspMatch = indexHtml.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(cspMatch, "CSP meta tag missing");
  const csp = cspMatch[1];
  for (const required of [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
  ]) {
    assert.ok(csp.includes(required), `Missing CSP directive: ${required}`);
  }
  assert.ok(!csp.includes("unsafe-inline"), "CSP must not allow unsafe-inline");
  assert.ok(!csp.includes("unsafe-eval"), "CSP must not allow unsafe-eval");
  assert.ok(!csp.includes("data:"), "CSP must not allow data: URIs");
  assert.ok(!indexHtml.includes("data:image/svg+xml"), "index.html must use external favicon.svg");
  assert.ok(/<meta\s+name="referrer"\s+content="no-referrer"/i.test(indexHtml), "Referrer policy missing");
});

test("Static SAST: app.js and index.html contain zero unsafe DOM/JS sinks or secrets", () => {
  const forbiddenPatterns = [
    /\binnerHTML\b/,
    /\bouterHTML\b/,
    /\binsertAdjacentHTML\b/,
    /\bdocument\.write\b/,
    /\beval\s*\(/,
    /\bnew\s+Function\s*\(/,
    /http:\/\/(?!www\.w3\.org\/2000\/svg)/i,
    /AKIA[0-9A-Z]{16}/,
    /ghp_[0-9A-Za-z]{20,}/,
    /BEGIN (RSA|EC|OPENSSH|PRIVATE) KEY/,
  ];
  for (const re of forbiddenPatterns) {
    assert.ok(!re.test(appJs), `Forbidden pattern found in app.js: ${re}`);
  }
  assert.ok(!/\bonclick=|\bonload=|\bonerror=|\bjavascript:/i.test(indexHtml), "Inline event handlers prohibited");
  assert.ok(!/<script/i.test(faviconSvg), "favicon.svg must not contain script tags");
});

test("_headers enforces full HTTP security headers including HSTS and frame-ancestors", () => {
  for (const headerLine of [
    "Strict-Transport-Security:",
    "X-Content-Type-Options: nosniff",
    "X-Frame-Options: DENY",
    "Referrer-Policy: no-referrer",
    "Permissions-Policy:",
    "Cross-Origin-Opener-Policy: same-origin",
    "Cross-Origin-Resource-Policy: same-origin",
    "frame-ancestors 'none'",
  ]) {
    assert.ok(headersFile.includes(headerLine), `Missing header in _headers: ${headerLine}`);
  }
});

test("UI/UX uses Dark Vintage Espresso & Antique Brass palette without legacy cyan accents", () => {
  assert.ok(stylesCss.includes("--bg: #0c0a08"), "Missing vintage espresso background");
  assert.ok(stylesCss.includes("--accent: #b88940"), "Missing vintage brass accent");
  assert.ok(stylesCss.includes("--text: #f2eadc"), "Missing vintage parchment text");
  assert.ok(stylesCss.includes("Georgia"), "Missing editorial serif display typography");
  assert.ok(!stylesCss.includes("#0ea5e9") && !stylesCss.includes("#38bdf8"), "Legacy cyan accent remains in styles.css");
  assert.ok(!stylesCss.includes("#f43f5e"), "Legacy neon rose remains in styles.css");
});

function createMockElement(id) {
  const listeners = new Map();
  const children = [];
  const classes = new Set();
  const attributes = new Map();
  const styleProps = new Map();
  const stubCtx = {
    clearRect() {},
    fillRect() {},
    drawImage() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillText() {},
    strokeText() {},
    measureText(s) { return { width: String(s || "").length * 8 }; },
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() {},
  };
  return {
    id,
    tagName: id === "input-custom-shape" ? "INPUT" : "DIV",
    value: "",
    checked: id === "chk-vision",
    disabled: false,
    textContent: "",
    children,
    style: {
      setProperty(k, v) { styleProps.set(k, v); },
      getPropertyValue(k) { return styleProps.get(k) || ""; },
    },
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains(c) { return classes.has(c); },
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    dispatchEvent(evObj) {
      for (const fn of listeners.get(evObj.type) || []) fn(evObj);
    },
    getListeners(ev) { return listeners.get(ev) || []; },
    setAttribute(k, v) { attributes.set(k, String(v)); },
    getAttribute(k) { return attributes.get(k); },
    removeAttribute(k) { attributes.delete(k); },
    append(...nodes) { children.push(...nodes); },
    appendChild(n) { children.push(n); return n; },
    replaceChildren(...nodes) { children.length = 0; children.push(...nodes); },
    remove() { this._removed = true; },
    blur() {},
    click() {},
    pause() {},
    play() { return Promise.resolve(); },
    querySelector() { return createMockElement(`${id}-child`); },
    getContext() { return stubCtx; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
    contains(node) { return children.includes(node); },
  };
}

function buildAppHarness({ framed = false } = {}) {
  const byId = new Map();
  const docListeners = new Map();
  const winListeners = new Map();
  const createdObjectUrls = [];
  const createdImages = [];

  for (const id of [
    "file-input", "upload-screen", "workspace-screen", "upload-dropzone",
    "btn-choose-file", "upload-preview-wrap", "preview-img", "preview-video",
    "preview-meta", "btn-up-remove", "btn-up-replace", "btn-up-rotate",
    "btn-up-run", "ws-kind-badge", "ws-filename", "btn-mob-upload",
    "btn-mob-reset", "btn-mob-remove", "nav-upload", "btn-ws-remove",
    "btn-ws-reset-all", "viewport-wrap", "viewer-canvas", "btn-zoom-out",
    "btn-zoom-in", "zoom-slider", "btn-zoom-fit", "btn-zoom-100",
    "zoom-pct", "btn-video-playpause", "status-bar-text", "control-panel",
    "btn-sheet-close", "panel-title", "chk-blackwhite", "chk-vision",
    "btn-maximize", "input-custom-shape", "custom-shape-badge",
    "btn-apply-custom-shape", "btn-reset-custom-shape", "changes-sliders",
    "settings-sliders", "btn-rotate", "btn-reset-changes", "btn-auto-clarity",
    "btn-reset-auto-clarity", "btn-export-media", "export-btn-label",
    "btn-reset-tools", "btn-reset-settings", "hist-canvas", "analysis-metrics",
    "toast-banner", "hidden-video",
  ]) {
    byId.set(id, createMockElement(id));
  }
  const previewStage = createMockElement("preview-stage");
  const body = createMockElement("body");
  byId.forEach(el => body.appendChild(el));

  const documentMock = {
    hidden: false,
    body,
    activeElement: null,
    getElementById(id) { return byId.get(id) || null; },
    querySelector(sel) { return sel === ".preview-stage" ? previewStage : null; },
    querySelectorAll() { return []; },
    createElement(tag) {
      const m = createMockElement(tag);
      m.tagName = tag.toUpperCase();
      return m;
    },
    createElementNS(_ns, tag) { return createMockElement(tag); },
    createDocumentFragment() { return createMockElement("fragment"); },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
  };

  const selfRef = {
    location: { origin: "https://jeetmanna4-ai.github.io", href: "https://jeetmanna4-ai.github.io/Jeetu_Vision-Lab/" },
  };
  const topRef = framed
    ? { location: { origin: "https://evil.example", replace() { throw new Error("cross-origin"); } } }
    : selfRef;

  const windowMock = {
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    location: selfRef.location,
    self: selfRef,
    top: topRef,
    opener: { closed: false },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
  };

  class MockImage {
    constructor() { createdImages.push(this); }
    set src(val) { this._src = val; }
    get src() { return this._src; }
  }

  const context = {
    window: windowMock,
    document: documentMock,
    navigator: { hardwareConcurrency: 8, deviceMemory: 8 },
    performance: { now: (() => { let t = 100; return () => (t += 10); })() },
    URL: {
      createObjectURL(blob) {
        const u = `blob:mock/${createdObjectUrls.length}`;
        createdObjectUrls.push({ url: u, size: blob.size });
        return u;
      },
      revokeObjectURL() {},
    },
    Image: MockImage,
    ImageData: class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } },
    Int32Array,
    Uint8Array,
    Uint8ClampedArray,
    Uint32Array,
    Float32Array,
    Float64Array,
    Intl,
    Math,
    Number,
    String,
    Array,
    Map,
    Set,
    Boolean,
    Promise,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
  };

  vm.runInNewContext(appJs, context, { filename: "app.js" });
  return { byId, body, docListeners, createdObjectUrls, createdImages, windowMock };
}

test("Runtime Anti-Clickjacking: blocks embedded iframe execution and removes interactive screens", () => {
  const { byId, body } = buildAppHarness({ framed: true });
  assert.equal(byId.get("upload-screen")._removed, true);
  assert.equal(byId.get("workspace-screen")._removed, true);
  assert.equal(byId.get("file-input")._removed, true);
  const blockNode = body.children.find(c => c.id === "frame-block-screen");
  assert.ok(blockNode, "Clickjacking block overlay was not mounted");
});

test("Runtime File Upload Hardening: blocks spoofed SVG/HTML/EXE/AVIF and accepts genuine magic bytes", async () => {
  const { byId, docListeners, createdObjectUrls, windowMock } = buildAppHarness({ framed: false });
  assert.equal(windowMock.opener, null, "window.opener must be nulled");

  const makeMockFile = (name, type, bytes) => {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    return {
      name,
      type,
      size: arr.length,
      slice(start = 0, end = arr.length) {
        const sub = arr.slice(start, end);
        return { arrayBuffer: async () => sub.buffer.slice(sub.byteOffset, sub.byteOffset + sub.byteLength) };
      },
    };
  };

  const dropFn = docListeners.get("drop")[0];
  const dropWith = async (files) => {
    dropFn({ preventDefault() {}, dataTransfer: { files } });
    await new Promise(r => setTimeout(r, 20));
  };

  // 1. Spoofed SVG disguised as .png
  await dropWith([makeMockFile("evil.png", "image/png", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))]);
  assert.equal(createdObjectUrls.length, 0, "Spoofed SVG as PNG must not create ObjectURL");
  assert.match(byId.get("toast-banner").textContent, /signature/i);

  // 2. Spoofed HTML disguised as .jpg
  await dropWith([makeMockFile("phish.jpg", "image/jpeg", Buffer.from("  \n<!DOCTYPE html><html><script>alert(1)</script></html>"))]);
  assert.equal(createdObjectUrls.length, 0, "Spoofed HTML as JPG must not create ObjectURL");

  // 3. Spoofed PE executable disguised as .mp4
  await dropWith([makeMockFile("malware.mp4", "video/mp4", [0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])]);
  assert.equal(createdObjectUrls.length, 0, "PE executable disguised as MP4 must be rejected");

  // 4. Non-video ISO BMFF (AVIF) disguised as .mp4
  await dropWith([makeMockFile("trick.mp4", "video/mp4", Buffer.from("\x00\x00\x00\x18ftypavif\x00\x00\x00\x00"))]);
  assert.equal(createdObjectUrls.length, 0, "AVIF disguised as MP4 must be rejected");

  // 5. Multi-file drop must be rejected
  const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  await dropWith([makeMockFile("a.png", "image/png", validPng), makeMockFile("b.png", "image/png", validPng)]);
  assert.equal(createdObjectUrls.length, 0, "Multi-file drop must be blocked");

  // 6. Valid PNG magic bytes must be accepted
  await dropWith([makeMockFile("valid.png", "image/png", validPng)]);
  assert.equal(createdObjectUrls.length, 1, "Valid PNG must be accepted");

  // 7. Valid MP4 with excessive 16K dimensions must be blocked on metadata
  const validMp4 = Buffer.from("\x00\x00\x00\x18ftypisom\x00\x00\x02\x00");
  await dropWith([makeMockFile("huge.mp4", "video/mp4", validMp4)]);
  assert.equal(createdObjectUrls.length, 2);
  const pv = byId.get("preview-video");
  pv.videoWidth = 16384;
  pv.videoHeight = 16384;
  pv.onloadedmetadata();
  assert.match(byId.get("toast-banner").textContent, /dimensions/i);

  // 8. Rate-limit burst protection (9th rapid upload within 2.5s must be throttled)
  for (let i = 0; i < 6; i++) {
    await dropWith([makeMockFile(`burst${i}.png`, "image/png", validPng)]);
  }
  const beforeThrottle = createdObjectUrls.length;
  await dropWith([makeMockFile("burst-excess.png", "image/png", validPng)]);
  assert.equal(createdObjectUrls.length, beforeThrottle, "Excessive burst uploads must be throttled");
  assert.match(byId.get("toast-banner").textContent, /too many rapid/i);

  // 9. Zalgo / combining-mark + BiDi control-char sanitization in Custom Pixel Shape
  const inp = byId.get("input-custom-shape");
  const applyBtn = byId.get("btn-apply-custom-shape");
  const badge = byId.get("custom-shape-badge");
  inp.value = "A" + "\u0301".repeat(200) + "\u202e\x07B";
  applyBtn.dispatchEvent({ type: "click" });
  assert.ok(!badge.textContent.includes("\u202e") && !badge.textContent.includes("\x07"), "BiDi/control chars leaked");
  assert.ok(badge.textContent.length <= 24, `Zalgo input was not bounded: len=${badge.textContent.length}`);
});
