/* Jeetu Vision Lab — Responsive Mobile & Laptop Engine */
(() => {
  "use strict";

  const TARGET_VIDEO_FPS = 160;
  const VISION_CHARS = " .:-=+*#%@";
  const EMOJI_FONT_SIZE = 5;
  const EMOJI_AUTO_BRIGHTNESS = -20;
  const DEFAULT_ZOOM = 1.00;
  const MIN_ZOOM = 1.00;
  const MAX_ZOOM = 5000.0;
  const Z_TEX_RENDER = 12.0;
  const Z_TEX_START = 64.0;
  const ZOOM_STEP = 1.22;
  const ZOOM_LOG_RATIO = Math.log(MAX_ZOOM / MIN_ZOOM);
  const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
  const MAX_IMAGE_DIM = 16384;
  const MAX_IMAGE_PIXELS = 100000000;
  const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"]);
  const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/pjpeg", "image/webp", "image/bmp", "image/x-ms-bmp", "image/gif", "image/tiff"]);
  const ALLOWED_VIDEO_EXTS = new Set([".mp4", ".mov", ".avi", ".mkv", ".webm", ".m4v"]);
  const ALLOWED_VIDEO_MIMES = new Set(["video/mp4", "video/quicktime", "video/x-msvideo", "video/x-matroska", "video/webm", "video/x-m4v"]);
  const BLOCKED_EXTS = new Set([".svg", ".svgz", ".html", ".htm", ".xhtml", ".xml", ".js", ".mjs"]);

  function stripUnsafeControlChars(str) {
    return String(str || "").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "");
  }

  function sanitizeDisplayFilename(raw) {
    const baseOnly = String(raw || "MEDIA_FILE").split(/[/\\]/).pop() || "MEDIA_FILE";
    const cleaned = stripUnsafeControlChars(baseOnly).trim().slice(0, 120);
    return cleaned || "MEDIA_FILE";
  }

  function sanitizeDownloadBase(raw) {
    const baseOnly = sanitizeDisplayFilename(raw).replace(/\.[^.]+$/, "");
    const safe = baseOnly
      .replace(/[<>:"/\\|?*]+/g, "_")
      .replace(/\.{2,}/g, "_")
      .replace(/^[.\s_]+|[.\s_]+$/g, "")
      .slice(0, 80);
    return safe || "JEETU_VISION";
  }

  function createSvgIconUse(iconId) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    const use = document.createElementNS(svgNS, "use");
    use.setAttribute("href", iconId);
    svg.appendChild(use);
    return svg;
  }

  let activeMediaLoadId = 0;

  function zoomToSliderT(z) {
    const c = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
    return Math.log(c / MIN_ZOOM) / ZOOM_LOG_RATIO;
  }

  function sliderTToZoom(t) {
    const c = Math.max(0, Math.min(1, t));
    return MIN_ZOOM * Math.exp(c * ZOOM_LOG_RATIO);
  }

  // Adaptive performance & thermal profile based on device hardware tier
  function getPerfProfile() {
    const cores = Number(navigator.hardwareConcurrency || 4);
    const mem = Number(navigator.deviceMemory || 4);
    const mobile = window.innerWidth < 960;
    const tier = (!mobile && cores >= 8 && mem >= 8) ? "high" : ((mobile || cores <= 3 || mem <= 2) ? "low" : "medium");
    if (tier === "low") {
      return {
        tier,
        sampleVisionFast: 240,
        sampleVisionStill: 340,
        sampleDirectFast: 520,
        sampleDirectStill: 860,
      };
    }
    if (tier === "high") {
      return {
        tier,
        sampleVisionFast: 360,
        sampleVisionStill: 520,
        sampleDirectFast: 680,
        sampleDirectStill: 1080,
      };
    }
    return {
      tier,
      sampleVisionFast: 300,
      sampleVisionStill: 440,
      sampleDirectFast: 600,
      sampleDirectStill: 960,
    };
  }

  let PERF = getPerfProfile();

  const DEFAULTS = {
    blackWhite: false,
    speed: 1.0,
    brightness: 30.0,
    contrast: 1.0,
    sharpness: 0.20,
    clarity: 0.20,
    rotationSteps: 0,
    visionMode: true,
    customPixelChars: "",
    visionCols: 120,
    visionFontSize: 4,
    brightnessBoost: 1.25,
    colorGamma: 0.82,
    saturationBoost: 1.12,
  };

  // Precomputed 256-entry High-Contrast Black & White LUT (deep blacks + crisp bright whites)
  const BW_TONE_LUT = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const u = i / 255.0;
    const up = Math.pow(u, 2.2);
    const vp = Math.pow(1.0 - u, 2.2);
    const bw = Math.max(0, Math.min(1, up / Math.max(1e-8, up + vp)));
    BW_TONE_LUT[i] = Math.round(bw * 255.0);
  }

  const CHANGES_SLIDERS = [
    {
      key: "speed",
      label: "Playback Speed",
      min: 0.5,
      max: 3.0,
      step: 0.5,
      fmt: v => `${Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : v.toFixed(1)}x`,
      videoOnly: true,
    },
    { key: "brightness", label: "Brightness", min: -100, max: 100, step: 1, fmt: v => `${v >= 0 ? "+" : ""}${Math.round(v)}` },
    { key: "contrast", label: "Contrast", min: 0.2, max: 2.5, step: 0.01, fmt: v => (Math.abs(v - 1.0) < 0.005 ? "1.0x" : `${v.toFixed(2)}x`) },
    { key: "sharpness", label: "Sharpness", min: 0, max: 2.0, step: 0.01, fmt: v => `${Math.round(v * 50)}%` },
    { key: "clarity", label: "Clarity", min: 0, max: 2.0, step: 0.01, fmt: v => `${Math.round(v * 50)}%` },
  ];

  const SETTINGS_SLIDERS = [
    { key: "visionCols", label: "Vision Grid Columns", min: 40, max: 200, step: 1, fmt: v => `${Math.round(v)}` },
    { key: "visionFontSize", label: "Vision Font Size", min: -10, max: 18, step: 1, fmt: v => `${Math.round(v)}pt` },
    { key: "brightnessBoost", label: "Vision Color Boost", min: 0.6, max: 2.0, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
    { key: "colorGamma", label: "Vision Gamma", min: 0.4, max: 1.4, step: 0.01, fmt: v => `${v.toFixed(2)}` },
    { key: "saturationBoost", label: "Vision Saturation", min: 0.4, max: 1.8, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
  ];

  const ALL_SLIDER_SPECS = [...CHANGES_SLIDERS, ...SETTINGS_SLIDERS];

  const state = {
    mode: "upload", // "upload" | "workspace"
    tab: "changes",
    sheetOpen: false,
    isMaximized: false,
    isImage: true,
    filename: "",
    objectUrl: null,
    srcWidth: 0,
    srcHeight: 0,
    zoom: DEFAULT_ZOOM,
    targetZoom: DEFAULT_ZOOM,
    panX: 0.0,
    panY: 0.0,
    targetPanX: 0.0,
    targetPanY: 0.0,
    wheelFastUntil: 0,
    lastZoomAnimMs: 0,
    activeSlider: null,
    settings: { ...DEFAULTS },
    statusText: "",
    analysisDirty: true,
    rafId: null,
    lastVideoTime: -1,
    prevVideoCanvas: null,
    curVideoCanvas: null,
    videoUserPaused: false,
    wasPlayingBeforeHidden: false,
    mediaCacheDirty: true,
    cachedFit: null,
    frameEmaMs: 8.0,
    introAnim: {
      active: false,
      startMs: 0,
      prevStatus: "",
      dirty: true,
      fitKey: "",
    },
  };

  // Offscreen canvases for fast proxy processing & Vision engine
  const origCanvas = document.createElement("canvas");
  const rotCanvas = document.createElement("canvas");
  const workCanvas = document.createElement("canvas");
  const outCanvas = document.createElement("canvas");
  const visionCanvas = document.createElement("canvas");
  const mediaCacheCanvas = document.createElement("canvas");
  const animOrigCanvas = document.createElement("canvas");
  const origCtx = origCanvas.getContext("2d", { willReadFrequently: true });
  const rotCtx = rotCanvas.getContext("2d", { willReadFrequently: true });
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  const outCtx = outCanvas.getContext("2d", { willReadFrequently: true });
  const visionCtx = visionCanvas.getContext("2d");
  const mediaCacheCtx = mediaCacheCanvas.getContext("2d");
  const animOrigCtx = animOrigCanvas.getContext("2d");
  const glyphAtlasCache = new Map();
  const sliderDom = new Map();

  function ensureCanvasSize(canvas, w, h) {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  // DOM Refs
  const el = {
    fileInput: document.getElementById("file-input"),
    uploadScreen: document.getElementById("upload-screen"),
    workspaceScreen: document.getElementById("workspace-screen"),
    dropzone: document.getElementById("upload-dropzone"),
    chooseBtn: document.getElementById("btn-choose-file"),
    previewWrap: document.getElementById("upload-preview-wrap"),
    previewStage: document.querySelector(".preview-stage"),
    previewImg: document.getElementById("preview-img"),
    previewVid: document.getElementById("preview-video"),
    previewMeta: document.getElementById("preview-meta"),
    upRemove: document.getElementById("btn-up-remove"),
    upReplace: document.getElementById("btn-up-replace"),
    upRotate: document.getElementById("btn-up-rotate"),
    upRun: document.getElementById("btn-up-run"),
    wsKind: document.getElementById("ws-kind-badge"),
    wsFilename: document.getElementById("ws-filename"),
    mobUpload: document.getElementById("btn-mob-upload"),
    mobReset: document.getElementById("btn-mob-reset"),
    mobRemove: document.getElementById("btn-mob-remove"),
    navUpload: document.getElementById("nav-upload"),
    wsRemove: document.getElementById("btn-ws-remove"),
    wsResetAll: document.getElementById("btn-ws-reset-all"),
    viewportWrap: document.getElementById("viewport-wrap"),
    viewerCanvas: document.getElementById("viewer-canvas"),
    zoomOut: document.getElementById("btn-zoom-out"),
    zoomIn: document.getElementById("btn-zoom-in"),
    zoomSlider: document.getElementById("zoom-slider"),
    zoomFit: document.getElementById("btn-zoom-fit"),
    zoom100: document.getElementById("btn-zoom-100"),
    zoomPct: document.getElementById("zoom-pct"),
    playPauseBtn: document.getElementById("btn-video-playpause"),
    statusText: document.getElementById("status-bar-text"),
    controlPanel: document.getElementById("control-panel"),
    sheetClose: document.getElementById("btn-sheet-close"),
    panelTitle: document.getElementById("panel-title"),
    chkBW: document.getElementById("chk-blackwhite"),
    chkVision: document.getElementById("chk-vision"),
    btnMaximize: document.getElementById("btn-maximize"),
    inputCustomShape: document.getElementById("input-custom-shape"),
    customShapeBadge: document.getElementById("custom-shape-badge"),
    btnApplyCustomShape: document.getElementById("btn-apply-custom-shape"),
    btnResetCustomShape: document.getElementById("btn-reset-custom-shape"),
    changesSliders: document.getElementById("changes-sliders"),
    settingsSliders: document.getElementById("settings-sliders"),
    btnRotate: document.getElementById("btn-rotate"),
    btnResetChanges: document.getElementById("btn-reset-changes"),
    btnAutoClarity: document.getElementById("btn-auto-clarity"),
    btnResetAutoClarity: document.getElementById("btn-reset-auto-clarity"),
    btnExportMedia: document.getElementById("btn-export-media"),
    exportLabel: document.getElementById("export-btn-label"),
    btnResetTools: document.getElementById("btn-reset-tools"),
    btnResetSettings: document.getElementById("btn-reset-settings"),
    histCanvas: document.getElementById("hist-canvas"),
    metricsList: document.getElementById("analysis-metrics"),
    toast: document.getElementById("toast-banner"),
    hiddenVideo: document.getElementById("hidden-video"),
  };

  let toastTimer = null;
  function showToast(msg, kind = "error") {
    el.toast.textContent = msg;
    el.toast.classList.toggle("toast-success", kind === "success");
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add("hidden"), kind === "success" ? 4200 : 3800);
  }

  function isMobileLayout() {
    return window.innerWidth < 960;
  }

  function sliderIsModified(key) {
    return Math.abs(Number(state.settings[key]) - Number(DEFAULTS[key])) > 1e-4;
  }

  function hasChangesModified() {
    return (
      state.settings.blackWhite !== DEFAULTS.blackWhite ||
      state.settings.rotationSteps % 4 !== 0 ||
      CHANGES_SLIDERS.some(s => sliderIsModified(s.key))
    );
  }

  function hasToolsModified() {
    return (
      state.settings.visionMode !== DEFAULTS.visionMode ||
      state.settings.customPixelChars !== DEFAULTS.customPixelChars
    );
  }

  function isAutoClarityModified() {
    return (
      Math.abs(state.settings.clarity - DEFAULTS.clarity) > 0.01 ||
      Math.abs(state.settings.sharpness - DEFAULTS.sharpness) > 0.01 ||
      Math.abs(state.settings.contrast - DEFAULTS.contrast) > 0.01 ||
      Math.abs(state.settings.brightness - DEFAULTS.brightness) > 0.5
    );
  }

  function hasSettingsModified() {
    return SETTINGS_SLIDERS.some(s => sliderIsModified(s.key));
  }

  function hasAnyActiveChange() {
    return hasChangesModified() || hasToolsModified() || hasSettingsModified() || Math.abs(state.targetZoom - DEFAULT_ZOOM) > 0.005;
  }

  function setSliderFill(inp, val, min, max) {
    if (!inp) return;
    const span = Math.max(1e-6, Number(max) - Number(min));
    const pct = Math.max(0, Math.min(100, ((Number(val) - Number(min)) / span) * 100));
    inp.style.setProperty("--range-pct", `${pct.toFixed(2)}%`);
  }

  function buildSlidersUI(container, specs) {
    container.replaceChildren();
    for (const s of specs) {
      const wrap = document.createElement("div");
      wrap.className = "slider-item";
      wrap.id = `slider-wrap-${s.key}`;

      const head = document.createElement("div");
      head.className = "slider-head";
      const lbl = document.createElement("span");
      lbl.className = "slider-label";
      lbl.id = `lbl-${s.key}`;
      lbl.textContent = s.label;
      const val = document.createElement("span");
      val.className = "slider-val";
      val.id = `val-${s.key}`;
      val.textContent = s.fmt(state.settings[s.key]);
      head.append(lbl, val);

      const row = document.createElement("div");
      row.className = "slider-row";

      const input = document.createElement("input");
      input.type = "range";
      input.className = "slider-range";
      input.id = `slider-${s.key}`;
      input.min = s.min;
      input.max = s.max;
      input.step = s.step;
      input.value = state.settings[s.key];
      setSliderFill(input, state.settings[s.key], s.min, s.max);

      input.addEventListener("pointerdown", () => { state.activeSlider = s.key; });
      input.addEventListener("input", () => {
        if (s.videoOnly && state.isImage) return;
        state.settings[s.key] = parseFloat(input.value);
        setSliderFill(input, state.settings[s.key], s.min, s.max);
        val.textContent = s.fmt(state.settings[s.key]);
        if (s.key === "speed") {
          if (!state.isImage) {
            el.hiddenVideo.playbackRate = state.settings.speed;
            state.statusText = `Playback Speed: ${s.fmt(state.settings.speed)}`;
          }
          syncUIState();
          return;
        }
        if (["brightness", "contrast", "sharpness", "clarity"].includes(s.key)) {
          state.analysisDirty = true;
        }
        syncActionButtonsState();
        resetBtn.classList.toggle("modified", sliderIsModified(s.key));
        requestRender();
      });
      const finishDrag = () => {
        const wasActive = state.activeSlider === s.key;
        if (wasActive) state.activeSlider = null;
        if (s.key === "speed") return;
        syncUIState();
        requestRender(true);
      };
      input.addEventListener("pointerup", finishDrag);
      input.addEventListener("pointercancel", finishDrag);
      input.addEventListener("change", finishDrag);

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "mini-reset-btn";
      resetBtn.id = `reset-${s.key}`;
      resetBtn.title = `Reset ${s.label} to default`;
      resetBtn.appendChild(createSvgIconUse("#icon-reset"));
      resetBtn.addEventListener("click", () => {
        if (s.videoOnly && state.isImage) return;
        state.settings[s.key] = DEFAULTS[s.key];
        input.value = DEFAULTS[s.key];
        if (s.key === "speed") {
          if (!state.isImage) el.hiddenVideo.playbackRate = DEFAULTS.speed;
          state.statusText = "Reset Playback Speed to 1x";
          syncUIState();
          return;
        }
        state.analysisDirty = true;
        state.statusText = `Reset ${s.label} to default`;
        syncUIState();
        requestRender(true);
      });

      row.append(input, resetBtn);
      wrap.append(head, row);
      container.appendChild(wrap);
      sliderDom.set(s.key, { spec: s, wrap, lbl, input, val, resetBtn });
    }
  }

  function syncPlaybackButton() {
    if (!el.playPauseBtn) return;
    if (state.isImage || state.mode !== "workspace") {
      el.playPauseBtn.classList.add("hidden");
      return;
    }
    el.playPauseBtn.classList.remove("hidden");
    const paused = Boolean(el.hiddenVideo.paused || el.hiddenVideo.ended);
    const useEl = el.playPauseBtn.querySelector("use");
    const lblEl = el.playPauseBtn.querySelector("span");
    if (paused) {
      if (useEl) useEl.setAttribute("href", "#icon-play");
      if (lblEl) lblEl.textContent = "Resume";
      el.playPauseBtn.setAttribute("aria-label", "Resume video");
      el.playPauseBtn.classList.remove("is-playing");
      el.playPauseBtn.classList.add("is-paused");
    } else {
      if (useEl) useEl.setAttribute("href", "#icon-pause");
      if (lblEl) lblEl.textContent = "Pause";
      el.playPauseBtn.setAttribute("aria-label", "Pause video");
      el.playPauseBtn.classList.remove("is-paused");
      el.playPauseBtn.classList.add("is-playing");
    }
  }

  const uiLast = {
    isMaximized: null,
    activeShape: null,
    canResetShape: null,
    zoomOutDis: null,
    zoomInDis: null,
    zoomPctStr: "",
    statusStr: "",
    lastSpeedApplied: null,
  };

  function syncActionButtonsState() {
    el.btnResetChanges.disabled = !(hasChangesModified() || Math.abs(state.targetZoom - DEFAULT_ZOOM) > 0.005);
    if (el.btnResetAutoClarity) el.btnResetAutoClarity.disabled = !isAutoClarityModified();
    el.btnResetTools.disabled = !hasToolsModified();
    el.btnResetSettings.disabled = !hasSettingsModified();
    const anyCh = hasAnyActiveChange();
    el.wsResetAll.disabled = !anyCh;
    el.mobReset.disabled = !anyCh;
  }

  function syncZoomUIOnly() {
    const zOutDis = state.targetZoom <= MIN_ZOOM + 1e-4;
    const zInDis = state.targetZoom >= MAX_ZOOM - 1e-3;
    if (el.zoomOut && uiLast.zoomOutDis !== zOutDis) {
      el.zoomOut.disabled = zOutDis;
      uiLast.zoomOutDis = zOutDis;
    }
    if (el.zoomIn && uiLast.zoomInDis !== zInDis) {
      el.zoomIn.disabled = zInDis;
      uiLast.zoomInDis = zInDis;
    }
    const pctStr = `${Math.round(state.zoom * 100).toLocaleString()}%`;
    if (pctStr !== uiLast.zoomPctStr) {
      el.zoomPct.textContent = pctStr;
      uiLast.zoomPctStr = pctStr;
    }
    if (el.zoomSlider && state.activeSlider !== "zoom") {
      const zv = Math.round(zoomToSliderT(state.targetZoom) * 1000);
      if (Number(el.zoomSlider.value) !== zv) {
        el.zoomSlider.value = String(zv);
        setSliderFill(el.zoomSlider, zv, 0, 1000);
      }
    }
    if (state.statusText !== uiLast.statusStr) {
      el.statusText.textContent = state.statusText;
      uiLast.statusStr = state.statusText;
    }
    syncActionButtonsState();
  }

  function syncUIState() {
    if (el.chkBW) el.chkBW.checked = state.settings.blackWhite;
    el.chkVision.checked = state.settings.visionMode;
    if (uiLast.isMaximized !== state.isMaximized) {
      uiLast.isMaximized = state.isMaximized;
      if (el.workspaceScreen) el.workspaceScreen.classList.toggle("is-maximized", state.isMaximized);
      if (el.btnMaximize) {
        el.btnMaximize.classList.toggle("active", state.isMaximized);
        const u = el.btnMaximize.querySelector("use");
        const sp = el.btnMaximize.querySelector("span");
        if (u) u.setAttribute("href", state.isMaximized ? "#icon-restore" : "#icon-maximize");
        if (sp) sp.textContent = state.isMaximized ? "Restore" : "Maximize";
        el.btnMaximize.title = state.isMaximized ? "Restore Workspace" : "Maximize Viewport";
        el.btnMaximize.setAttribute("aria-label", state.isMaximized ? "Restore Workspace" : "Maximize Viewport");
      }
    }
    if (el.customShapeBadge && uiLast.activeShape !== state.settings.customPixelChars) {
      const activeShape = state.settings.customPixelChars;
      uiLast.activeShape = activeShape;
      el.customShapeBadge.textContent = activeShape ? activeShape : "Default";
      el.customShapeBadge.classList.toggle("custom-active", Boolean(activeShape));
    }
    if (el.btnResetCustomShape) {
      const typed = el.inputCustomShape ? el.inputCustomShape.value.trim() : "";
      const dis = !state.settings.customPixelChars && !typed;
      if (uiLast.canResetShape !== dis) {
        el.btnResetCustomShape.disabled = dis;
        uiLast.canResetShape = dis;
      }
    }
    syncPlaybackButton();

    for (const s of ALL_SLIDER_SPECS) {
      const dom = sliderDom.get(s.key);
      if (!dom) continue;
      const isDisabled = Boolean(s.videoOnly && state.isImage);
      if (isDisabled) state.settings[s.key] = DEFAULTS[s.key];
      dom.wrap.classList.toggle("slider-disabled", isDisabled);
      const nextLbl = isDisabled ? `${s.label} (Video Only)` : s.label;
      if (dom.lbl.textContent !== nextLbl) dom.lbl.textContent = nextLbl;
      dom.input.disabled = isDisabled;
      if (Number(dom.input.value) !== Number(state.settings[s.key])) {
        dom.input.value = state.settings[s.key];
      }
      setSliderFill(dom.input, state.settings[s.key], s.min, s.max);
      const fval = s.fmt(state.settings[s.key]);
      if (dom.val.textContent !== fval) dom.val.textContent = fval;
      dom.resetBtn.disabled = isDisabled;
      dom.resetBtn.classList.toggle("modified", !isDisabled && sliderIsModified(s.key));
    }
    if (!state.isImage && el.hiddenVideo && uiLast.lastSpeedApplied !== state.settings.speed) {
      el.hiddenVideo.playbackRate = state.settings.speed;
      uiLast.lastSpeedApplied = state.settings.speed;
    }

    syncZoomUIOnly();
    if (el.btnExportMedia) {
      el.btnExportMedia.classList.toggle("hidden", !state.isImage);
    }
    if (el.exportLabel) {
      el.exportLabel.textContent = "Download Snapshot PNG";
    }
  }

  function switchTab(tab, openSheetOnMobile = true) {
    state.tab = tab;
    const titles = {
      changes: "Changes & Controls",
      tools: "Processing Tools",
      analysis: "Media Analysis",
      settings: "Engine Settings",
    };
    el.panelTitle.textContent = titles[tab] || "Controls";

    document.querySelectorAll(".nav-btn[data-tab]").forEach(b => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    document.querySelectorAll(".mob-nav-btn[data-mob-tab]").forEach(b => {
      b.classList.toggle("active", b.dataset.mobTab === tab);
    });
    document.querySelectorAll(".tab-section").forEach(sec => {
      sec.classList.toggle("active", sec.id === `tab-${tab}`);
    });

    if (isMobileLayout() && openSheetOnMobile) {
      state.sheetOpen = true;
      el.controlPanel.classList.add("sheet-open");
    }
    if (tab === "analysis") {
      state.analysisDirty = true;
      requestRender(true);
      renderFrame();
    }
  }

  // ---------------- Media Loading & Rotation ----------------
  function updateUploadPreviewTransform() {
    if (!state.srcWidth || !state.srcHeight) return;
    const mediaEl = state.isImage ? el.previewImg : el.previewVid;
    if (!mediaEl) return;
    const steps = ((state.settings.rotationSteps % 4) + 4) % 4;
    const deg = steps * 90;
    const rotW = (steps % 2 === 1) ? state.srcHeight : state.srcWidth;
    const rotH = (steps % 2 === 1) ? state.srcWidth : state.srcHeight;

    if (el.previewMeta && state.filename) {
      const baseMeta = state.isImage
        ? `${state.filename}  (${rotW}x${rotH})  —  IMAGE`
        : `${state.filename}  (${rotW}x${rotH})  —  VIDEO • ${TARGET_VIDEO_FPS} FPS TARGET`;
      el.previewMeta.textContent = steps > 0 ? `${baseMeta}  •  ROTATED ${deg}°` : baseMeta;
    }

    if (steps === 0 || steps === 2) {
      mediaEl.style.width = "";
      mediaEl.style.height = "";
      mediaEl.style.maxWidth = "";
      mediaEl.style.maxHeight = "";
      mediaEl.style.transform = steps === 2 ? "rotate(180deg)" : "";
      return;
    }

    const stageRect = el.previewStage ? el.previewStage.getBoundingClientRect() : null;
    if (!stageRect || stageRect.width < 20 || stageRect.height < 20) {
      mediaEl.style.transform = `rotate(${deg}deg)`;
      return;
    }
    const availW = Math.max(80, stageRect.width - 16);
    const availH = Math.max(80, stageRect.height - 16);
    const scale = Math.min(availW / Math.max(1, rotW), availH / Math.max(1, rotH));
    const wBox = Math.max(16, state.srcWidth * scale);
    const hBox = Math.max(16, state.srcHeight * scale);
    mediaEl.style.maxWidth = "none";
    mediaEl.style.maxHeight = "none";
    mediaEl.style.width = `${Math.round(wBox)}px`;
    mediaEl.style.height = `${Math.round(hBox)}px`;
    mediaEl.style.transform = `rotate(${deg}deg)`;
  }

  function refreshRotatedCanvas() {
    if (!state.srcWidth || !state.srcHeight) return;
    const steps = ((state.settings.rotationSteps % 4) + 4) % 4;
    const sw = state.srcWidth;
    const sh = state.srcHeight;
    const dw = steps % 2 === 1 ? sh : sw;
    const dh = steps % 2 === 1 ? sw : sh;
    ensureCanvasSize(rotCanvas, dw, dh);
    rotCtx.save();
    rotCtx.clearRect(0, 0, dw, dh);
    rotCtx.translate(dw / 2, dh / 2);
    rotCtx.rotate((steps * Math.PI) / 2);
    rotCtx.drawImage(origCanvas, -sw / 2, -sh / 2);
    rotCtx.restore();
    state.rotVersion = (state.rotVersion || 0) + 1;
    procCache.key = "";
    procCache.data = null;
  }

  function resetZoom(immediate = false) {
    const fw = rotCanvas.width || state.srcWidth;
    const fh = rotCanvas.height || state.srcHeight;
    const cx = fw ? Math.max(0, (fw - fw / DEFAULT_ZOOM) * 0.5) : 0.0;
    const cy = fh ? Math.max(0, (fh - fh / DEFAULT_ZOOM) * 0.5) : 0.0;
    state.targetZoom = DEFAULT_ZOOM;
    state.targetPanX = cx;
    state.targetPanY = cy;
    if (immediate) {
      state.zoom = DEFAULT_ZOOM;
      state.panX = cx;
      state.panY = cy;
    }
    syncUIState();
    requestRender();
  }

  function resetAllSettings() {
    state.settings = { ...DEFAULTS };
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    state.videoUserPaused = false;
    if (!state.isImage) {
      el.hiddenVideo.currentTime = 0;
      el.hiddenVideo.playbackRate = DEFAULTS.speed;
      el.hiddenVideo.play().catch(() => {});
    }
    refreshRotatedCanvas();
    resetZoom();
    state.analysisDirty = true;
    state.mediaCacheDirty = true;
    state.statusText = "RESET ALL SETTINGS TO DEFAULT";
    syncUIState();
    requestRender(true);
  }

  function handleFile(file) {
    if (!file) return;
    if (typeof file.size === "number" && (file.size <= 0 || file.size > MAX_UPLOAD_BYTES)) {
      showToast("File is empty or exceeds the 250 MB safety limit.", "error");
      return;
    }

    const cleanName = sanitizeDisplayFilename(file.name);
    const ext = cleanName.includes(".") ? cleanName.slice(cleanName.lastIndexOf(".")).toLowerCase() : "";
    const mime = String(file.type || "").toLowerCase().trim();
    if (BLOCKED_EXTS.has(ext) || mime.includes("svg") || mime.includes("html") || mime.includes("xml") || mime.includes("javascript")) {
      showToast("Active vector/document formats (such as SVG or HTML) are blocked for security.", "error");
      return;
    }

    const isImg = (ALLOWED_IMAGE_MIMES.has(mime) || (!mime && ALLOWED_IMAGE_EXTS.has(ext)) || (mime.startsWith("image/") && ALLOWED_IMAGE_EXTS.has(ext))) && !ALLOWED_VIDEO_EXTS.has(ext);
    const isVid = !isImg && (ALLOWED_VIDEO_MIMES.has(mime) || (!mime && ALLOWED_VIDEO_EXTS.has(ext)) || (mime.startsWith("video/") && ALLOWED_VIDEO_EXTS.has(ext)));

    if (!isImg && !isVid) {
      showToast("Unsupported format. Please select PNG, JPG, WEBP, GIF, MP4, AVI, MOV, or WEBM.");
      return;
    }

    cleanupMediaUrls();
    const loadId = activeMediaLoadId;
    state.filename = cleanName.toUpperCase();
    state.objectUrl = URL.createObjectURL(file);
    state.settings = { ...DEFAULTS };
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    state.isImage = isImg;

    if (isImg) {
      const img = new Image();
      img.onload = () => {
        if (loadId !== activeMediaLoadId) return;
        const nw = Number(img.naturalWidth) || 0;
        const nh = Number(img.naturalHeight) || 0;
        if (nw <= 0 || nh <= 0 || nw > MAX_IMAGE_DIM || nh > MAX_IMAGE_DIM || (nw * nh) > MAX_IMAGE_PIXELS) {
          cleanupMediaUrls();
          showToast("Image dimensions exceed safe memory bounds (max 16384px / 100MP).", "error");
          return;
        }
        state.srcWidth = nw;
        state.srcHeight = nh;
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCtx.drawImage(img, 0, 0);
        refreshRotatedCanvas();

        el.previewImg.src = state.objectUrl;
        el.previewImg.classList.remove("hidden");
        el.previewVid.classList.add("hidden");
        el.previewVid.removeAttribute("src");
        el.dropzone.classList.add("hidden");
        el.previewWrap.classList.remove("hidden");
        updateUploadPreviewTransform();
        state.statusText = `LOADED IMAGE: ${state.filename}`;
        if (state.mode === "workspace") enterWorkspace();
      };
      img.onerror = () => {
        if (loadId !== activeMediaLoadId) return;
        cleanupMediaUrls();
        showToast("Failed to decode the selected image.");
      };
      img.src = state.objectUrl;
    } else {
      el.previewVid.src = state.objectUrl;
      el.previewVid.onloadedmetadata = () => {
        if (loadId !== activeMediaLoadId) return;
        state.srcWidth = el.previewVid.videoWidth || 640;
        state.srcHeight = el.previewVid.videoHeight || 360;
        el.previewVid.classList.remove("hidden");
        el.previewImg.classList.add("hidden");
        el.previewImg.removeAttribute("src");
        el.dropzone.classList.add("hidden");
        el.previewWrap.classList.remove("hidden");
        updateUploadPreviewTransform();
        el.previewVid.playbackRate = DEFAULTS.speed;
        el.previewVid.play().catch(() => {});
        state.statusText = `LOADED VIDEO (1x • ${TARGET_VIDEO_FPS} FPS): ${state.filename}`;
        if (state.mode === "workspace") enterWorkspace();
      };
      el.previewVid.onerror = () => {
        if (loadId !== activeMediaLoadId) return;
        cleanupMediaUrls();
        showToast("Unsupported or unreadable video file in this browser.");
      };
    }
  }

  function cleanupMediaUrls() {
    activeMediaLoadId += 1;
    el.hiddenVideo.pause();
    el.hiddenVideo.removeAttribute("src");
    el.previewVid.pause();
    el.previewVid.removeAttribute("src");
    for (const mEl of [el.previewImg, el.previewVid]) {
      if (mEl) {
        mEl.style.width = "";
        mEl.style.height = "";
        mEl.style.maxWidth = "";
        mEl.style.maxHeight = "";
        mEl.style.transform = "";
      }
    }
    state.videoUserPaused = false;
    state.wasPlayingBeforeHidden = false;
    state.mediaCacheDirty = true;
    procCache.key = "";
    procCache.data = null;
    _procScratch = null;
    _sharpScratch = null;
    mediaCacheCanvas.width = 0;
    mediaCacheCanvas.height = 0;
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
  }

  function unloadMedia() {
    cleanupMediaUrls();
    state.isMaximized = false;
    state.mode = "upload";
    state.introAnim.active = false;
    state.filename = "";
    state.srcWidth = 0;
    state.srcHeight = 0;
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    el.uploadScreen.classList.add("active");
    el.workspaceScreen.classList.remove("active");
    el.dropzone.classList.remove("hidden");
    el.previewWrap.classList.add("hidden");
    syncPlaybackButton();
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function enterWorkspace() {
    state.mode = "workspace";
    el.uploadScreen.classList.remove("active");
    el.workspaceScreen.classList.add("active");
    el.wsKind.textContent = state.isImage ? "IMAGE" : "VIDEO";
    el.wsFilename.textContent = state.filename;
    el.previewVid.pause();
    state.settings.speed = DEFAULTS.speed;
    state.videoUserPaused = false;
    state.lastVideoTime = -1;
    state.mediaCacheDirty = true;
    state.introAnim.active = Boolean(state.settings.visionMode);
    state.introAnim.startMs = performance.now();
    state.introAnim.dirty = true;
    state.introAnim.fitKey = "";
    animGlStaticKey = "";

    if (state.isImage) {
      refreshRotatedCanvas();
    } else if (state.objectUrl) {
      el.hiddenVideo.src = state.objectUrl;
      el.hiddenVideo.loop = true;
      el.hiddenVideo.muted = true;
      el.hiddenVideo.playbackRate = DEFAULTS.speed;
      ensureCanvasSize(origCanvas, state.srcWidth, state.srcHeight);
      if (el.previewVid.readyState >= 2 && el.previewVid.videoWidth > 0) {
        origCtx.drawImage(el.previewVid, 0, 0, state.srcWidth, state.srcHeight);
      }
      refreshRotatedCanvas();
      el.hiddenVideo.play().catch(() => {});
    }
    const rSteps = ((state.settings.rotationSteps % 4) + 4) % 4;
    if (rSteps > 0) {
      state.statusText = `Opened in Rotate Mode (${rSteps * 90}°)`;
    }

    resetZoom(true);
    state.analysisDirty = true;
    state.sheetOpen = false;
    el.controlPanel.classList.remove("sheet-open");
    syncUIState();
    resizeCanvasToViewport();
    requestRender(true);
    renderFrame(performance.now());
    startRenderLoop();
  }

  // ---------------- Zoom & Pan Math ----------------
  function getFitRect(fw, fh, cw, ch) {
    const pad = isMobileLayout() ? 12 : 26;
    const bw = Math.max(40, cw - pad);
    const bh = Math.max(40, ch - pad);
    const scale = Math.min(bw / Math.max(1, fw), bh / Math.max(1, fh));
    const dw = Math.max(1, Math.round(fw * scale));
    const dh = Math.max(1, Math.round(fh * scale));
    return { x: Math.floor((cw - dw) / 2), y: Math.floor((ch - dh) / 2), w: dw, h: dh };
  }

  function clampPan(px, py, z, fw, fh) {
    if (z <= 1.0001) return [0, 0];
    const vw = fw / z;
    const vh = fh / z;
    return [
      Math.max(0, Math.min(Math.max(0, fw - vw), px)),
      Math.max(0, Math.min(Math.max(0, fh - vh), py)),
    ];
  }

  function applyZoomAt(factor, clientX, clientY, immediate = false) {
    const dw = rotCanvas.width || state.srcWidth;
    const dh = rotCanvas.height || state.srcHeight;
    if (!dw || !dh) return;
    const rect = el.viewerCanvas.getBoundingClientRect();
    const baseFit = getFitRect(dw, dh, rect.width, rect.height);
    const curFit = state.targetZoom < 0.999
      ? {
          x: Math.floor((rect.width - baseFit.w * state.targetZoom) / 2),
          y: Math.floor((rect.height - baseFit.h * state.targetZoom) / 2),
          w: Math.max(16, baseFit.w * state.targetZoom),
          h: Math.max(16, baseFit.h * state.targetZoom),
        }
      : baseFit;
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.targetZoom * factor));
    const rx = Math.max(0, Math.min(1, (clientX - rect.left - curFit.x) / Math.max(1, curFit.w)));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top - curFit.y) / Math.max(1, curFit.h)));

    if (newZoom <= 1.0001) {
      state.targetZoom = newZoom;
      state.targetPanX = 0;
      state.targetPanY = 0;
    } else {
      const oldVw = dw / Math.max(1, state.targetZoom);
      const oldVh = dh / Math.max(1, state.targetZoom);
      const imgX = state.targetZoom <= 1.0001 ? rx * dw : state.targetPanX + rx * oldVw;
      const imgY = state.targetZoom <= 1.0001 ? ry * dh : state.targetPanY + ry * oldVh;
      const newVw = dw / newZoom;
      const newVh = dh / newZoom;
      const [npx, npy] = clampPan(imgX - rx * newVw, imgY - ry * newVh, newZoom, dw, dh);
      state.targetZoom = newZoom;
      state.targetPanX = npx;
      state.targetPanY = npy;
    }
    if (immediate) {
      state.zoom = state.targetZoom;
      state.panX = state.targetPanX;
      state.panY = state.targetPanY;
    }
    state.mediaCacheDirty = true;
    syncZoomUIOnly();
    requestRender();
  }

  function setZoomCentered(newZoom, immediate = false) {
    const dw = rotCanvas.width || state.srcWidth;
    const dh = rotCanvas.height || state.srcHeight;
    if (!dw || !dh) return;
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom));
    if (clamped <= 1.0001) {
      state.targetZoom = clamped;
      state.targetPanX = 0;
      state.targetPanY = 0;
    } else {
      const oldVw = dw / Math.max(1, state.targetZoom);
      const oldVh = dh / Math.max(1, state.targetZoom);
      const cx = state.targetZoom <= 1.0001 ? dw * 0.5 : state.targetPanX + oldVw * 0.5;
      const cy = state.targetZoom <= 1.0001 ? dh * 0.5 : state.targetPanY + oldVh * 0.5;
      const newVw = dw / clamped;
      const newVh = dh / clamped;
      const [npx, npy] = clampPan(cx - newVw * 0.5, cy - newVh * 0.5, clamped, dw, dh);
      state.targetZoom = clamped;
      state.targetPanX = npx;
      state.targetPanY = npy;
    }
    if (immediate) {
      state.zoom = state.targetZoom;
      state.panX = state.targetPanX;
      state.panY = state.targetPanY;
    }
    syncUIState();
    requestRender(immediate);
  }

  function zoomTo100() {
    const dw = rotCanvas.width || state.srcWidth;
    const dh = rotCanvas.height || state.srcHeight;
    if (!dw || !dh) return;
    const rect = el.viewerCanvas.getBoundingClientRect();
    const fit = getFitRect(dw, dh, rect.width, rect.height);
    const naturalZoom = Math.max(1.0, Math.min(MAX_ZOOM, dw / Math.max(1, fit.w)));
    const vw = dw / naturalZoom;
    const vh = dh / naturalZoom;
    const [npx, npy] = clampPan((dw - vw) / 2, (dh - vh) / 2, naturalZoom, dw, dh);
    state.targetZoom = naturalZoom;
    state.targetPanX = npx;
    state.targetPanY = npy;
    state.statusText = "100% Original Resolution";
    syncUIState();
    requestRender(true);
  }

  // ---------------- Pixel Processing & Vision Engine ----------------
  let _procScratch = null;
  let _sharpScratch = null;
  const _boostOut = [0, 0, 0];
  const procCache = { key: "", data: null };

  function processPixels(srcImageData, copyOut = true) {
    const { data, width, height } = srcImageData;
    const s = state.settings;
    if (
      !s.blackWhite &&
      Math.abs(s.brightness) < 0.5 &&
      Math.abs(s.contrast - 1.0) < 0.01 &&
      s.sharpness < 0.01 &&
      s.clarity < 0.01
    ) {
      return srcImageData;
    }

    const len = data.length;
    const sharpAmt = Math.min(1.6, s.sharpness * 0.55 + s.clarity * 0.30);
    const needSharp = sharpAmt > 0.04 && width > 4 && height > 4;
    if (!_procScratch || _procScratch.length !== len) {
      _procScratch = new Uint8ClampedArray(len);
    }
    const out = (needSharp || !copyOut) ? _procScratch : new Uint8ClampedArray(len);
    const bri = s.brightness;
    const con = s.contrast;
    const clarBoost = s.clarity * 0.22;
    const hasClarity = clarBoost > 0.002;

    // Precomputed linear Brightness/Contrast LUT avoids 3 float muls + adds per pixel
    const bcLut = new Float64Array(256);
    for (let v = 0; v < 256; v++) {
      bcLut[v] = (v - 128) * con + 128 + bri;
    }

    // 1. Contrast + Brightness + Adaptive Clarity S-curve (direct 100% pass)
    for (let i = 0; i < len; i += 4) {
      let nr = bcLut[data[i]];
      let ng = bcLut[data[i + 1]];
      let nb = bcLut[data[i + 2]];

      if (hasClarity) {
        const lum = (0.299 * nr + 0.587 * ng + 0.114 * nb) / 255.0;
        const clampedL = lum < 0 ? 0 : lum > 1 ? 1 : lum;
        const sCurve = clampedL + clarBoost * Math.sin(Math.PI * clampedL * 2 - Math.PI) * 0.28;
        const delta = (sCurve - lum) * 195.0;
        nr += delta;
        ng += delta;
        nb += delta;
      }

      if (s.blackWhite && !needSharp) {
        const li = Math.max(0, Math.min(255, Math.round(0.299 * nr + 0.587 * ng + 0.114 * nb)));
        const mv = BW_TONE_LUT[li];
        out[i] = out[i + 1] = out[i + 2] = mv;
      } else {
        out[i] = nr < 0 ? 0 : nr > 255 ? 255 : nr;
        out[i + 1] = ng < 0 ? 0 : ng > 255 ? 255 : ng;
        out[i + 2] = nb < 0 ? 0 : nb > 255 ? 255 : nb;
      }
      out[i + 3] = 255;
    }

    // 2. Fast Unsharp Clarity / Sharpness Detail Pass
    if (needSharp) {
      if (copyOut) {
        _sharpScratch = null;
      }
      if (!_sharpScratch || _sharpScratch.length !== len) {
        _sharpScratch = new Uint8ClampedArray(len);
      }
      const sharpOut = copyOut ? new Uint8ClampedArray(out) : _sharpScratch;
      if (!copyOut) sharpOut.set(out);
      const stride = width * 4;
      for (let y = 1; y < height - 1; y++) {
        const rowOff = y * stride;
        for (let x = 1; x < width - 1; x++) {
          const idx = rowOff + x * 4;
          for (let c = 0; c < 3; c++) {
            const center = out[idx + c];
            const blurAvg = (
              out[idx - 4 + c] +
              out[idx + 4 + c] +
              out[idx - stride + c] +
              out[idx + stride + c]
            ) * 0.25;
            const v = center + (center - blurAvg) * sharpAmt;
            sharpOut[idx + c] = v < 0 ? 0 : v > 255 ? 255 : v;
          }
          if (s.blackWhite) {
            const li = Math.max(0, Math.min(255, Math.round(0.299 * sharpOut[idx] + 0.587 * sharpOut[idx + 1] + 0.114 * sharpOut[idx + 2])));
            const mv = BW_TONE_LUT[li];
            sharpOut[idx] = sharpOut[idx + 1] = sharpOut[idx + 2] = mv;
          }
        }
      }
      if (s.blackWhite) {
        for (let x = 0; x < width; x++) {
          for (const y of [0, height - 1]) {
            const idx = (y * width + x) * 4;
            const li = Math.max(0, Math.min(255, Math.round(0.299 * sharpOut[idx] + 0.587 * sharpOut[idx + 1] + 0.114 * sharpOut[idx + 2])));
            sharpOut[idx] = sharpOut[idx + 1] = sharpOut[idx + 2] = BW_TONE_LUT[li];
          }
        }
        for (let y = 1; y < height - 1; y++) {
          for (const x of [0, width - 1]) {
            const idx = (y * width + x) * 4;
            const li = Math.max(0, Math.min(255, Math.round(0.299 * sharpOut[idx] + 0.587 * sharpOut[idx + 1] + 0.114 * sharpOut[idx + 2])));
            sharpOut[idx] = sharpOut[idx + 1] = sharpOut[idx + 2] = BW_TONE_LUT[li];
          }
        }
      }
      return new ImageData(sharpOut, width, height);
    }

    return new ImageData(out, width, height);
  }

  function boostRGB(r, g, b, bBoost, gamma, satBoost) {
    const rf = r / 255, gf = g / 255, bf = b / 255;
    const maxc = Math.max(rf, gf, bf);
    if (maxc <= 0.0001) {
      _boostOut[0] = 0; _boostOut[1] = 0; _boostOut[2] = 0;
      return _boostOut;
    }
    const valNew = Math.min(1.0, Math.pow(maxc, gamma) * bBoost);
    const l = maxc;
    const dr = (rf - l) * satBoost + l;
    const dg = (gf - l) * satBoost + l;
    const db = (bf - l) * satBoost + l;
    const mult = valNew / maxc;
    _boostOut[0] = Math.max(0, Math.min(255, Math.round(dr * mult * 255)));
    _boostOut[1] = Math.max(0, Math.min(255, Math.round(dg * mult * 255)));
    _boostOut[2] = Math.max(0, Math.min(255, Math.round(db * mult * 255)));
    return _boostOut;
  }

  function normalizeCustomPhrase(raw) {
    return stripUnsafeControlChars(raw).trim().replace(/\s+/g, " ").slice(0, 64);
  }

  function parseCustomGlyphTokens(raw) {
    const clean = normalizeCustomPhrase(raw);
    if (!clean) return [];
    let segs;
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
      segs = [...seg.segment(clean)].map(s => s.segment);
    } else {
      segs = Array.from(clean);
    }
    return segs.filter(t => t.trim().length > 0).slice(0, 48);
  }

  function isWordCustomInput(raw) {
    const tokens = parseCustomGlyphTokens(raw);
    return tokens.length >= 2 && !hasAnyEmojiToken(tokens);
  }

  function isEmojiToken(tok) {
    if (!tok) return false;
    if (tok.includes("\ufe0f") || tok.includes("\u200d")) return true;
    for (const ch of tok) {
      const cp = ch.codePointAt(0) || 0;
      if (
        cp >= 0x1f000 ||
        cp === 0x2b50 ||
        cp === 0x2764 ||
        cp === 0x2728 ||
        cp === 0x26a1 ||
        cp === 0x2600 ||
        cp === 0x2615 ||
        cp === 0x26bd ||
        cp === 0x26be ||
        cp === 0x2705 ||
        cp === 0x274c
      ) {
        return true;
      }
    }
    return false;
  }

  function hasAnyEmojiToken(tokens) {
    return Array.isArray(tokens) && tokens.some(isEmojiToken);
  }

  function hasWideOrEmojiToken(tokens) {
    for (const tok of tokens) {
      if (isEmojiToken(tok)) return true;
      for (const ch of tok) {
        const cp = ch.codePointAt(0) || 0;
        if (cp >= 0x2000) return true;
      }
    }
    return false;
  }

  function computeEmojiRevealAlpha(zoom) {
    const z = Math.max(0.0, zoom);
    return Math.min(1.0, 0.025 + 0.975 * (1.0 - Math.exp(-Math.pow(z / 52.0, 0.78))));
  }

  const hiResAtlasCache = new Map();
  let hiTmpCanvas = null;
  let hiWorkMaskCanvas = null;
  let tileTintCanvas = null;

  function getHighResGlyphSprite(tok, wideMode, blackWhite = false) {
    const cacheKey = `${wideMode ? 1 : 0}:${blackWhite ? 1 : 0}:${tok}`;
    if (hiResAtlasCache.has(cacheKey)) return hiResAtlasCache.get(cacheKey);

    const texH = 768;
    const texW = wideMode ? texH : Math.round((texH * 0.80) / 1.18);
    const hiFont = Math.round(texH * 0.90);
    const tmpSize = Math.round(texH * 1.5);
    if (!hiTmpCanvas) hiTmpCanvas = document.createElement("canvas");
    hiTmpCanvas.width = tmpSize;
    hiTmpCanvas.height = tmpSize;
    const tctx = hiTmpCanvas.getContext("2d", { willReadFrequently: true });
    tctx.clearRect(0, 0, tmpSize, tmpSize);

    const tokIsEmoji = isEmojiToken(tok);
    tctx.font = tokIsEmoji
      ? `${hiFont}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Symbol", sans-serif`
      : `bold ${hiFont}px "Segoe UI Symbol", Consolas, "Courier New", "Segoe UI", sans-serif`;
    tctx.textAlign = "center";
    tctx.textBaseline = "middle";
    tctx.fillStyle = "#ffffff";
    tctx.fillText(tok, tmpSize * 0.5, tmpSize * 0.5);

    const td = tctx.getImageData(0, 0, tmpSize, tmpSize).data;
    let minX = tmpSize, minY = tmpSize, maxX = -1, maxY = -1;
    let maxLum = 0, minLum = 255, maxDiff = 0;
    for (let y = 0; y < tmpSize; y++) {
      for (let x = 0; x < tmpSize; x++) {
        const p = (y * tmpSize + x) * 4;
        const a = td[p + 3];
        if (a > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (a > 180) {
            const r = td[p], g = td[p + 1], b = td[p + 2];
            const diff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
            if (diff > maxDiff) maxDiff = diff;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum > maxLum) maxLum = lum;
            if (lum < minLum) minLum = lum;
          }
        }
      }
    }

    const hiColorCanvas = document.createElement("canvas");
    hiColorCanvas.width = texW;
    hiColorCanvas.height = texH;
    const hiMaskCanvas = document.createElement("canvas");
    hiMaskCanvas.width = texW;
    hiMaskCanvas.height = texH;

    let isColorTex = tokIsEmoji || maxDiff > 12;
    const hiAlpha = new Uint8Array(texW * texH);
    let hiColorRgba = new Uint8ClampedArray(texW * texH * 4);
    if (maxX >= minX && maxY >= minY) {
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const padX = Math.max(2, texW * 0.08);
      const padY = Math.max(2, texH * 0.08);
      const scale = Math.min((texW - padX * 2) / bw, (texH - padY * 2) / bh);
      const dw = Math.max(1, bw * scale);
      const dh = Math.max(1, bh * scale);
      const dx = (texW - dw) * 0.5;
      const dy = (texH - dh) * 0.5;

      const cctx = hiColorCanvas.getContext("2d", { willReadFrequently: true });
      cctx.clearRect(0, 0, texW, texH);
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = "high";
      cctx.drawImage(hiTmpCanvas, minX, minY, bw, bh, dx, dy, dw, dh);

      const srcImg = cctx.getImageData(0, 0, texW, texH);
      const sd = srcImg.data;
      const mctx = hiMaskCanvas.getContext("2d", { willReadFrequently: true });
      const mImg = mctx.createImageData(texW, texH);
      const md = mImg.data;
      const hasDarkInterior = (maxLum > 85 && minLum < 45);
      for (let p = 0; p < texW * texH; p++) {
        const p4 = p * 4;
        const a = sd[p4 + 3];
        if (blackWhite && a > 0) {
          const li = Math.max(0, Math.min(255, Math.round(0.299 * sd[p4] + 0.587 * sd[p4 + 1] + 0.114 * sd[p4 + 2])));
          const mv = BW_TONE_LUT[li];
          sd[p4] = sd[p4 + 1] = sd[p4 + 2] = mv;
        }
        md[p4] = 255;
        md[p4 + 1] = 255;
        md[p4 + 2] = 255;
        let ma;
        if (a === 0) {
          ma = 0;
        } else if (hasDarkInterior) {
          const lum = 0.299 * sd[p4] + 0.587 * sd[p4 + 1] + 0.114 * sd[p4 + 2];
          ma = Math.min(255, Math.round(a * (0.32 + 0.68 * Math.min(1, lum / Math.max(1, maxLum)))));
        } else {
          ma = a;
        }
        md[p4 + 3] = ma;
        hiAlpha[p] = ma;
      }
      if (blackWhite) cctx.putImageData(srcImg, 0, 0);
      hiColorRgba = sd;
      mctx.putImageData(mImg, 0, 0);
    }

    const sp = { texW, texH, isEmoji: isColorTex, hiColorCanvas, hiMaskCanvas, hiAlpha, hiColorRgba };
    if (texH > 128) {
      const midH = 128;
      const midW = Math.max(32, Math.round(midH * (texW / texH)));
      const midColorCanvas = document.createElement("canvas");
      midColorCanvas.width = midW;
      midColorCanvas.height = midH;
      const mcctx = midColorCanvas.getContext("2d", { willReadFrequently: true });
      mcctx.imageSmoothingEnabled = true;
      mcctx.imageSmoothingQuality = "high";
      mcctx.drawImage(hiColorCanvas, 0, 0, texW, texH, 0, 0, midW, midH);
      const midMaskCanvas = document.createElement("canvas");
      midMaskCanvas.width = midW;
      midMaskCanvas.height = midH;
      const mmctx = midMaskCanvas.getContext("2d", { willReadFrequently: true });
      mmctx.imageSmoothingEnabled = true;
      mmctx.imageSmoothingQuality = "high";
      mmctx.drawImage(hiMaskCanvas, 0, 0, texW, texH, 0, 0, midW, midH);
      const midMd = mmctx.getImageData(0, 0, midW, midH).data;
      const midAlpha = new Uint8Array(midW * midH);
      for (let p = 0; p < midW * midH; p++) midAlpha[p] = midMd[p * 4 + 3];
      sp.midW = midW;
      sp.midH = midH;
      sp.midColorCanvas = midColorCanvas;
      sp.midMaskCanvas = midMaskCanvas;
      sp.midAlpha = midAlpha;
      sp.midColorRgba = mcctx.getImageData(0, 0, midW, midH).data;
    }
    if (hiResAtlasCache.size > 48) hiResAtlasCache.clear();
    hiResAtlasCache.set(cacheKey, sp);
    return sp;
  }

  const defaultRefFillsCache = new Map();

  function getDefaultRefFills() {
    if (defaultRefFillsCache.has("v1")) return defaultRefFillsCache.get("v1");
    const refPx = 16;
    const probe = document.createElement("canvas").getContext("2d");
    probe.font = `bold ${refPx}px Consolas, "Courier New", monospace`;
    const rw = Math.max(8, Math.ceil(probe.measureText("A").width));
    const rh = Math.max(10, Math.ceil(refPx * 1.15));
    const rc = document.createElement("canvas");
    rc.width = rw;
    rc.height = rh;
    const rctx = rc.getContext("2d", { willReadFrequently: true });
    rctx.font = `bold ${refPx}px Consolas, "Courier New", monospace`;
    rctx.textBaseline = "top";
    const fills = [];
    for (let i = 0; i < VISION_CHARS.length; i++) {
      if (VISION_CHARS[i] === " ") { fills.push(0.0); continue; }
      rctx.fillStyle = "#000";
      rctx.fillRect(0, 0, rw, rh);
      rctx.fillStyle = "#fff";
      rctx.fillText(VISION_CHARS[i], 0, 0);
      const d = rctx.getImageData(0, 0, rw, rh).data;
      let sum = 0;
      for (let p = 0; p < rw * rh; p++) sum += d[p * 4];
      fills.push(sum / (255.0 * rw * rh));
    }
    defaultRefFillsCache.set("v1", fills);
    return fills;
  }

  function calibrateGlyphMaskAlpha(alpha, targetFill) {
    const len = alpha.length;
    let sum = 0;
    let nonZero = 0;
    let maxV = 0;
    for (let p = 0; p < len; p++) {
      const v = alpha[p];
      sum += v;
      if (v > 0) nonZero++;
      if (v > maxV) maxV = v;
    }
    if (maxV <= 2 || nonZero === 0 || targetFill <= 0) return alpha;

    const targetSum = targetFill * 255.0 * len;
    const scale = targetSum / Math.max(1, sum);
    if (scale <= 1.0) {
      for (let p = 0; p < len; p++) {
        alpha[p] = Math.min(255, Math.max(0, Math.round(alpha[p] * scale)));
      }
      return alpha;
    }

    let linSum = 0;
    for (let p = 0; p < len; p++) linSum += Math.min(255, alpha[p] * scale);
    if (linSum >= targetSum * 0.96) {
      for (let p = 0; p < len; p++) {
        alpha[p] = Math.min(255, Math.round(alpha[p] * scale));
      }
      return alpha;
    }

    const invMax = 1.0 / maxV;
    let lo = 0.08, hi = 1.0, bestG = 1.0;
    for (let it = 0; it < 12; it++) {
      const mid = 0.5 * (lo + hi);
      let testSum = 0;
      for (let p = 0; p < len; p++) {
        if (alpha[p] > 0) testSum += Math.pow(alpha[p] * invMax, mid) * 255.0;
      }
      if (testSum < targetSum) hi = mid;
      else { lo = mid; bestG = mid; }
    }
    for (let p = 0; p < len; p++) {
      if (alpha[p] > 0) {
        alpha[p] = Math.min(255, Math.max(1, Math.round(Math.pow(alpha[p] * invMax, bestG) * 255.0)));
      }
    }
    return alpha;
  }

  function visionFontToEffectivePt(fontPt) {
    const f = Math.max(-10, Number(fontPt));
    if (f >= 4) return f;
    // Smooth scale below 4pt down to -10pt: 4pt -> 4.00, 0pt -> 3.34, -6pt -> 2.34 (3px fine emoji), -10pt -> 1.68 (2px ultra-fine)
    return 1.68 + ((f + 10.0) / 14.0) * 2.32;
  }

  function computeVisionGridSpec(targetW, targetH, fontPt, visionCols, zoom, customRaw, forceCols = null, forceFontPt = null) {
    const tokens = parseCustomGlyphTokens(customRaw);
    const isCustom = tokens.length > 0;
    const wideMode = isCustom ? hasWideOrEmojiToken(tokens) : false;
    const wordMode = isWordCustomInput(customRaw);
    const effBase = forceFontPt != null
      ? Math.max(1.5, Number(forceFontPt))
      : visionFontToEffectivePt(fontPt);
    const vCols = Math.max(40, Math.min(200, Math.round(visionCols || DEFAULTS.visionCols)));
    const z = Math.max(1.0, Number(zoom || 1.0));
    const max1xCols = Math.min(320, Math.max(24, Math.floor(targetW / 2)));

    let cols1x;
    if (forceCols != null && Number(forceCols) > 0) {
      cols1x = Math.max(16, Math.min(320, Math.round(forceCols)));
    } else {
      cols1x = Math.max(12, Math.min(max1xCols, Math.round(vCols * (6.0 / Math.max(1.0, effBase)))));
    }

    const zScale = Math.pow(z, 0.42);
    let cols = Math.max(6, Math.round(cols1x / zScale));
    const cw = Math.max(2, Math.min(96, Math.round(targetW / Math.max(1, cols))));
    if (forceCols == null && cols * cw > targetW) {
      cols = Math.max(4, Math.floor(targetW / cw));
    }
    const ch = wideMode
      ? cw
      : Math.max(wordMode ? 4 : 2, Math.round(cw * 1.45));
    let rows = Math.max(4, Math.round(cols * (Math.max(1, targetH) / Math.max(1, targetW)) * (cw / Math.max(1, ch))));
    if (forceCols == null && rows * ch > targetH) {
      rows = Math.max(4, Math.floor(targetH / ch));
    }
    return { cols1x, cols, rows, cw, ch, tokens, isCustom, wideMode, wordMode };
  }

  function computeDeepWorldGrid(refW, fw, fh, fontPt, visionCols, customRaw, zoom = Z_TEX_START) {
    const tokens = parseCustomGlyphTokens(customRaw);
    const isCustom = tokens.length > 0;
    const wideMode = isCustom ? hasWideOrEmojiToken(tokens) : false;
    const wordMode = isWordCustomInput(customRaw);
    const effBase = visionFontToEffectivePt(fontPt);
    const vCols = Math.max(40, Math.min(200, Math.round(visionCols || DEFAULTS.visionCols)));
    const max1xCols = Math.min(320, Math.max(24, Math.floor(refW / 2)));
    const cols1x = Math.max(12, Math.min(max1xCols, Math.round(vCols * (6.0 / Math.max(1.0, effBase)))));
    const zTexScale = Math.pow(Z_TEX_START, 0.42);
    const colsAtTex = Math.max(6, cols1x / zTexScale);
    const z = Math.max(1.0, Number(zoom || Z_TEX_START));
    const visCols = z < Z_TEX_START
      ? Math.max(4.0, cols1x / Math.pow(z, 0.42))
      : Math.max(0.05, (Z_TEX_START * colsAtTex) / z);
    const worldCols = z < Z_TEX_START
      ? Math.max(64.0, z * visCols)
      : Math.max(64.0, Z_TEX_START * colsAtTex);
    const refCw = Math.max(4, Math.round(refW / Math.max(1, colsAtTex)));
    const refCh = wideMode ? refCw : Math.max(wordMode ? 6 : 4, Math.round(refCw * 1.45));
    const worldRows = Math.max(64.0, worldCols * (fh / Math.max(1, fw)) * (refCw / Math.max(1, refCh)));
    const visRows = worldRows / Math.max(1.0, z);
    return { refCw, refCh, worldCols, worldRows, visCols, visRows, tokens, isCustom, wideMode, wordMode };
  }

  const wordStripCache = new Map();

  function buildProportionalWordStrip(phrase, cw, ch) {
    const wordStr = normalizeCustomPhrase(phrase);
    const cacheKey = `w:${cw}x${ch}:${wordStr}`;
    if (glyphAtlasCache.has(cacheKey)) return glyphAtlasCache.get(cacheKey);

    const hiFont = Math.max(72, Math.round(ch * 6.0));
    const hiCanvas = document.createElement("canvas");
    const mctx = hiCanvas.getContext("2d", { willReadFrequently: true });
    const fontStr = `bold ${hiFont}px "Segoe UI", "Helvetica Neue", Arial, "Segoe UI Symbol", sans-serif`;
    mctx.font = fontStr;
    const measW = Math.ceil(mctx.measureText(wordStr).width);
    const tmpW = Math.max(128, measW + hiFont * 2);
    const tmpH = Math.max(128, Math.round(hiFont * 2.2));
    hiCanvas.width = tmpW;
    hiCanvas.height = tmpH;
    const tctx = hiCanvas.getContext("2d", { willReadFrequently: true });
    tctx.clearRect(0, 0, tmpW, tmpH);
    tctx.font = fontStr;
    tctx.textAlign = "center";
    tctx.textBaseline = "middle";
    tctx.fillStyle = "#ffffff";
    tctx.fillText(wordStr, tmpW * 0.5, tmpH * 0.5);

    const td = tctx.getImageData(0, 0, tmpW, tmpH).data;
    let minX = tmpW, minY = tmpH, maxX = -1, maxY = -1;
    let sumAlpha = 0;
    for (let y = 0; y < tmpH; y++) {
      for (let x = 0; x < tmpW; x++) {
        const a = td[(y * tmpW + x) * 4 + 3];
        if (a > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          sumAlpha += a;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      const empty = new Uint8Array(cw * ch);
      const entry = { cw, ch, masks: [empty], sprites: [{ isEmoji: false, alpha: empty, colorRgba: null }] };
      glyphAtlasCache.set(cacheKey, entry);
      return entry;
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const padY = ch <= 5 ? 0.0 : Math.max(0.3, ch * 0.08);
    const scaleY = Math.max(0.01, (ch - padY * 2) / bh);
    const naturalWordW = bw * scaleY;
    const minGap = Math.max(1, Math.round(ch * 0.08));

    let slices = Math.max(1, Math.round((naturalWordW + minGap) / Math.max(1, cw)));
    let blockW = slices * cw;
    if (blockW - minGap < naturalWordW * 0.88) {
      slices += 1;
      blockW = slices * cw;
    }
    const maxMicroGap = Math.max(1, Math.round(ch * 0.14));
    const gapW = Math.max(1, Math.min(maxMicroGap, Math.max(minGap, Math.round(blockW - naturalWordW * 0.96))));
    const drawW = Math.max(2, blockW - gapW);
    const drawH = Math.max(1, bh * scaleY);
    const dx = gapW <= 2 ? 0 : Math.max(0, Math.floor(gapW * 0.2));
    const dy = (ch - drawH) * 0.5;

    const stripCanvas = document.createElement("canvas");
    stripCanvas.width = blockW;
    stripCanvas.height = ch;
    const sctx = stripCanvas.getContext("2d", { willReadFrequently: true });
    sctx.clearRect(0, 0, blockW, ch);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(hiCanvas, minX, minY, bw, bh, dx, dy, drawW, drawH);

    const sd = sctx.getImageData(0, 0, blockW, ch).data;
    const fullAlpha = new Uint8Array(blockW * ch);
    for (let p = 0; p < blockW * ch; p++) {
      fullAlpha[p] = sd[p * 4 + 3];
    }

    const refCropFill = (sumAlpha / (255.0 * bw * bh)) * ((drawW * drawH) / Math.max(1, blockW * ch));
    calibrateGlyphMaskAlpha(fullAlpha, Math.max(0.26, refCropFill));

    const masks = [];
    const sprites = [];
    for (let sIdx = 0; sIdx < slices; sIdx++) {
      const m = new Uint8Array(cw * ch);
      const sxOff = sIdx * cw;
      for (let yy = 0; yy < ch; yy++) {
        const srcRow = yy * blockW + sxOff;
        const dstRow = yy * cw;
        for (let xx = 0; xx < cw; xx++) {
          m[dstRow + xx] = fullAlpha[srcRow + xx];
        }
      }
      masks.push(m);
      sprites.push({ isEmoji: false, alpha: m, colorRgba: null });
    }

    const entry = { cw, ch, masks, sprites, isWordStrip: true, slices };
    if (glyphAtlasCache.size > 80) glyphAtlasCache.clear();
    glyphAtlasCache.set(cacheKey, entry);
    return entry;
  }

  function getHighResWordStrip(phrase, slices, cw, ch) {
    const wordStr = normalizeCustomPhrase(phrase);
    const cacheKey = `hiword:${slices}:${cw}x${ch}:${wordStr}`;
    if (wordStripCache.has(cacheKey)) return wordStripCache.get(cacheKey);

    const texH = 768;
    const sliceW = Math.max(64, Math.round(texH * (cw / Math.max(1, ch))));
    const blockW = Math.max(sliceW, slices * sliceW);

    const tmpH = Math.round(texH * 1.6);
    const hiFont = Math.round(texH * 0.90);
    const fontStr = `bold ${hiFont}px "Segoe UI", "Helvetica Neue", Arial, "Segoe UI Symbol", sans-serif`;
    const hiCanvas = document.createElement("canvas");
    const mctx = hiCanvas.getContext("2d", { willReadFrequently: true });
    mctx.font = fontStr;
    const measW = Math.ceil(mctx.measureText(wordStr).width);
    const tmpW = Math.max(256, measW + hiFont * 2);
    hiCanvas.width = tmpW;
    hiCanvas.height = tmpH;
    const tctx = hiCanvas.getContext("2d", { willReadFrequently: true });
    tctx.clearRect(0, 0, tmpW, tmpH);
    tctx.font = fontStr;
    tctx.textAlign = "center";
    tctx.textBaseline = "middle";
    tctx.fillStyle = "#ffffff";
    tctx.fillText(wordStr, tmpW * 0.5, tmpH * 0.5);

    const td = tctx.getImageData(0, 0, tmpW, tmpH).data;
    let minX = tmpW, minY = tmpH, maxX = -1, maxY = -1;
    for (let y = 0; y < tmpH; y++) {
      for (let x = 0; x < tmpW; x++) {
        if (td[(y * tmpW + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const hiWordCanvas = document.createElement("canvas");
    hiWordCanvas.width = blockW;
    hiWordCanvas.height = texH;
    const hctx = hiWordCanvas.getContext("2d", { willReadFrequently: true });
    hctx.clearRect(0, 0, blockW, texH);

    if (maxX >= minX && maxY >= minY) {
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const padY = Math.round(texH * 0.08);
      const scaleY = (texH - padY * 2) / Math.max(1, bh);
      const natW = bw * scaleY;
      const minGap = Math.max(8, Math.round(texH * 0.08));
      const maxMicroGap = Math.max(10, Math.round(texH * 0.14));
      const gapW = Math.max(minGap, Math.min(maxMicroGap, Math.max(minGap, Math.round(blockW - natW * 0.96))));
      const drawW = Math.max(16, blockW - gapW);
      const drawH = Math.max(16, bh * scaleY);
      const dx = Math.max(2, Math.floor(gapW * 0.25));
      const dy = (texH - drawH) * 0.5;
      hctx.imageSmoothingEnabled = true;
      hctx.imageSmoothingQuality = "high";
      hctx.drawImage(hiCanvas, minX, minY, bw, bh, dx, dy, drawW, drawH);
    }

    const hd = hctx.getImageData(0, 0, blockW, texH).data;
    const hiAlpha = new Uint8Array(blockW * texH);
    for (let p = 0; p < blockW * texH; p++) hiAlpha[p] = hd[p * 4 + 3];

    const midH = 128;
    const midSliceW = Math.max(16, Math.round(midH * (sliceW / texH)));
    const midBlockW = Math.max(midSliceW, slices * midSliceW);
    const midWordCanvas = document.createElement("canvas");
    midWordCanvas.width = midBlockW;
    midWordCanvas.height = midH;
    const mwc = midWordCanvas.getContext("2d", { willReadFrequently: true });
    mwc.imageSmoothingEnabled = true;
    mwc.imageSmoothingQuality = "high";
    mwc.drawImage(hiWordCanvas, 0, 0, blockW, texH, 0, 0, midBlockW, midH);
    const md = mwc.getImageData(0, 0, midBlockW, midH).data;
    const midAlpha = new Uint8Array(midBlockW * midH);
    for (let p = 0; p < midBlockW * midH; p++) midAlpha[p] = md[p * 4 + 3];

    const res = { slices, sliceW, texH, blockW, hiWordCanvas, hiAlpha, midSliceW, midH, midBlockW, midWordCanvas, midAlpha };
    if (wordStripCache.size > 32) wordStripCache.clear();
    wordStripCache.set(cacheKey, res);
    return res;
  }

  const _atlasProbeCtx = document.createElement("canvas").getContext("2d");

  function getGlyphAtlas(fontSize, customTokens = null, reqCw = null, reqCh = null, rawPhrase = "") {
    const hasCustom = Boolean(customTokens && customTokens.length > 0);
    const wideMode = hasCustom ? hasWideOrEmojiToken(customTokens) : false;

    if (hasCustom && rawPhrase && isWordCustomInput(rawPhrase) && reqCw && reqCh) {
      return buildProportionalWordStrip(rawPhrase, reqCw, reqCh);
    }

    if (!hasCustom) {
      const effSize = Math.max(1.5, Number(fontSize));
      const useHiDownsample = effSize < 5.0 || reqCw != null;
      const cw = reqCw != null
        ? Math.max(2, Math.round(reqCw))
        : (useHiDownsample
            ? Math.max(2, Math.round(effSize * 0.80))
            : (() => {
                _atlasProbeCtx.font = `bold ${Math.round(effSize)}px Consolas, "Courier New", monospace`;
                return Math.max(3, Math.ceil(_atlasProbeCtx.measureText("A").width));
              })());
      const ch = reqCh != null
        ? Math.max(2, Math.round(reqCh))
        : (useHiDownsample
            ? Math.max(2, Math.round(effSize * 1.15))
            : Math.max(4, Math.ceil(Math.round(effSize) * 1.15)));
      const cacheKey = reqCw != null
        ? `default_sz:${cw}x${ch}`
        : (useHiDownsample ? `default_sm:${Math.round(effSize * 10)}` : `default:${Math.round(effSize)}`);
      if (glyphAtlasCache.has(cacheKey)) return glyphAtlasCache.get(cacheKey);

      const masks = [];
      const sprites = [];
      const gc = document.createElement("canvas");
      gc.width = cw;
      gc.height = ch;
      const gctx = gc.getContext("2d", { willReadFrequently: true });

      const refFills = getDefaultRefFills();
      if (useHiDownsample) {
        const hiScale = Math.max(3, Math.min(24, Math.max(Math.ceil(56 / Math.max(1, cw)), Math.ceil(72 / Math.max(1, ch)))));
        const hiW = Math.max(24, cw * hiScale);
        const hiH = Math.max(32, ch * hiScale);
        const hiFontPx = Math.round(hiH * 0.86);
        const hiSrc = document.createElement("canvas");
        hiSrc.width = hiW;
        hiSrc.height = hiH;
        const hctx = hiSrc.getContext("2d", { willReadFrequently: true });
        hctx.font = `bold ${hiFontPx}px Consolas, "Courier New", monospace`;
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        const refAdv = Math.max(1, hctx.measureText("A").width);
        const xStretch = Math.min(1.5, Math.max(1.0, (hiW * 0.82) / refAdv));
        const strokeW = Math.max(1.0, hiH * 0.045);
        const invBlock = 1.0 / (hiScale * hiScale);
        for (let i = 0; i < VISION_CHARS.length; i++) {
          hctx.fillStyle = "#000";
          hctx.fillRect(0, 0, hiW, hiH);
          if (VISION_CHARS[i] !== " ") {
            hctx.save();
            hctx.translate(hiW * 0.5, hiH * 0.5);
            hctx.scale(xStretch, 1.0);
            hctx.lineJoin = "round";
            hctx.lineWidth = strokeW;
            hctx.strokeStyle = "#fff";
            hctx.strokeText(VISION_CHARS[i], 0, 0);
            hctx.fillStyle = "#fff";
            hctx.fillText(VISION_CHARS[i], 0, 0);
            hctx.restore();
          }
          const hd = hctx.getImageData(0, 0, hiW, hiH).data;
          const alpha = new Uint8Array(cw * ch);
          for (let cy = 0; cy < ch; cy++) {
            const sy0 = cy * hiScale;
            for (let cx = 0; cx < cw; cx++) {
              const sx0 = cx * hiScale;
              let acc = 0;
              for (let by = 0; by < hiScale; by++) {
                const rowOff = ((sy0 + by) * hiW + sx0) * 4;
                for (let bx = 0; bx < hiScale; bx++) {
                  acc += hd[rowOff + bx * 4];
                }
              }
              alpha[cy * cw + cx] = Math.min(255, Math.round(acc * invBlock));
            }
          }
          if (VISION_CHARS[i] !== " ") calibrateGlyphMaskAlpha(alpha, refFills[i]);
          masks.push(alpha);
          sprites.push(null);
        }
      } else {
        gctx.font = `bold ${Math.round(effSize)}px Consolas, "Courier New", monospace`;
        gctx.textBaseline = "top";
        for (let i = 0; i < VISION_CHARS.length; i++) {
          gctx.fillStyle = "#000";
          gctx.fillRect(0, 0, cw, ch);
          if (VISION_CHARS[i] !== " ") {
            gctx.fillStyle = "#fff";
            gctx.fillText(VISION_CHARS[i], 0, 0);
          }
          const d = gctx.getImageData(0, 0, cw, ch).data;
          const alpha = new Uint8Array(cw * ch);
          for (let p = 0; p < cw * ch; p++) alpha[p] = d[p * 4];
          if (VISION_CHARS[i] !== " ") calibrateGlyphMaskAlpha(alpha, refFills[i]);
          masks.push(alpha);
          sprites.push(null);
        }
      }

      const entry = { cw, ch, masks, sprites };
      glyphAtlasCache.set(cacheKey, entry);
      return entry;
    }

    // Custom characters, numbers, symbols, or emojis: crisp tight-bounded proportional silhouette masks + aligned emoji texture
    const effSize = Math.max(1.5, Number(fontSize));
    const ch = reqCh != null
      ? Math.max(2, Math.round(reqCh))
      : (effSize >= 4.0 ? Math.max(5, Math.ceil(effSize * 1.18)) : Math.max(2, Math.round(effSize * 1.18)));
    const cw = reqCw != null
      ? Math.max(2, Math.round(reqCw))
      : (wideMode
          ? ch
          : (effSize >= 4.0 ? Math.max(4, Math.ceil(effSize * 0.80)) : Math.max(2, Math.round(effSize * 0.80))));
    const cacheKey = `${cw}x${ch}:${wideMode ? 1 : 0}:${customTokens.join("\u0001")}`;
    if (glyphAtlasCache.has(cacheKey)) return glyphAtlasCache.get(cacheKey);

    const hiFont = Math.max(48, Math.round(ch * 3.0));
    const tmpSize = Math.max(96, hiFont * 2);
    const tmpCanvas = document.createElement("canvas");
    tmpCanvas.width = tmpSize;
    tmpCanvas.height = tmpSize;
    const tctx = tmpCanvas.getContext("2d", { willReadFrequently: true });
    const gc = document.createElement("canvas");
    gc.width = cw;
    gc.height = ch;
    const gctx = gc.getContext("2d", { willReadFrequently: true });

    const masks = [];
    const sprites = [];
    const seenSprites = new Map();
    for (const tok of customTokens) {
      if (seenSprites.has(tok)) {
        const sp = seenSprites.get(tok);
        masks.push(sp.alpha);
        sprites.push(sp);
        continue;
      }
      if (isEmojiToken(tok)) {
        const hiSp = getHighResGlyphSprite(tok, wideMode);
        gctx.clearRect(0, 0, cw, ch);
        gctx.imageSmoothingEnabled = true;
        gctx.imageSmoothingQuality = "high";
        gctx.drawImage(hiSp.hiMaskCanvas, 0, 0, hiSp.texW, hiSp.texH, 0, 0, cw, ch);
        const md = gctx.getImageData(0, 0, cw, ch).data;
        gctx.clearRect(0, 0, cw, ch);
        gctx.drawImage(hiSp.hiColorCanvas, 0, 0, hiSp.texW, hiSp.texH, 0, 0, cw, ch);
        const cd = gctx.getImageData(0, 0, cw, ch).data;
        const alpha = new Uint8Array(cw * ch);
        const colorRgba = new Uint8Array(cw * ch * 4);
        for (let p = 0; p < cw * ch; p++) {
          const p4 = p * 4;
          alpha[p] = md[p4 + 3];
          colorRgba[p4] = cd[p4];
          colorRgba[p4 + 1] = cd[p4 + 1];
          colorRgba[p4 + 2] = cd[p4 + 2];
          colorRgba[p4 + 3] = cd[p4 + 3];
        }
        let hiSum = 0;
        const hiLen = md.length / 4;
        const hm = gctx.canvas.width > 0 ? null : null;
        const hmd = hiSp.hiMaskCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, hiSp.texW, hiSp.texH).data;
        for (let p = 0; p < hmd.length; p += 4) hiSum += hmd[p + 3];
        const refEmojiFill = hiSum / (255.0 * Math.max(1, hiSp.texW * hiSp.texH));
        const sp = { isEmoji: hiSp.isEmoji, alpha, colorRgba };
        calibrateGlyphMaskAlpha(alpha, refEmojiFill);
        seenSprites.set(tok, sp);
        masks.push(alpha);
        sprites.push(sp);
        continue;
      }

      tctx.clearRect(0, 0, tmpSize, tmpSize);
      tctx.font = `bold ${hiFont}px "Segoe UI Emoji", "Segoe UI Symbol", "Apple Color Emoji", "Noto Color Emoji", Consolas, "Courier New", sans-serif`;
      tctx.textAlign = "center";
      tctx.textBaseline = "middle";
      tctx.fillStyle = "#ffffff";
      tctx.fillText(tok, tmpSize * 0.5, tmpSize * 0.5);

      const td = tctx.getImageData(0, 0, tmpSize, tmpSize).data;
      let minX = tmpSize, minY = tmpSize, maxX = -1, maxY = -1;
      let maxLum = 0, minLum = 255;
      for (let y = 0; y < tmpSize; y++) {
        for (let x = 0; x < tmpSize; x++) {
          const p = (y * tmpSize + x) * 4;
          const a = td[p + 3];
          if (a > 16) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            if (a > 180) {
              const lum = 0.299 * td[p] + 0.587 * td[p + 1] + 0.114 * td[p + 2];
              if (lum > maxLum) maxLum = lum;
              if (lum < minLum) minLum = lum;
            }
          }
        }
      }

      const alpha = new Uint8Array(cw * ch);
      if (maxX >= minX && maxY >= minY) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const padX = cw <= 4 ? 0.0 : Math.max(0.4, cw * 0.08);
        const padY = ch <= 4 ? 0.0 : Math.max(0.4, ch * 0.08);
        const scale = Math.min((cw - padX * 2) / bw, (ch - padY * 2) / bh);
        const dw = Math.max(1, bw * scale);
        const dh = Math.max(1, bh * scale);
        const dx = (cw - dw) * 0.5;
        const dy = (ch - dh) * 0.5;

        // Compute true cropped reference fill fraction from crisp tmpCanvas so small fonts keep identical brightness
        let refSum = 0;
        for (let yy = minY; yy <= maxY; yy++) {
          for (let xx = minX; xx <= maxX; xx++) {
            const p = (yy * tmpSize + xx) * 4;
            const a = td[p + 3];
            if (a > 0) {
              if (maxLum > 85 && minLum < 45) {
                const lum = 0.299 * td[p] + 0.587 * td[p + 1] + 0.114 * td[p + 2];
                refSum += a * (0.32 + 0.68 * Math.min(1, lum / Math.max(1, maxLum)));
              } else {
                refSum += a;
              }
            }
          }
        }
        const refCropFill = (refSum / (255.0 * bw * bh)) * (dw * dh) / Math.max(1, cw * ch);

        gctx.clearRect(0, 0, cw, ch);
        gctx.imageSmoothingEnabled = true;
        gctx.drawImage(tmpCanvas, minX, minY, bw, bh, dx, dy, dw, dh);
        const gd = gctx.getImageData(0, 0, cw, ch).data;
        const hasDarkInterior = (maxLum > 85 && minLum < 45);
        for (let p = 0; p < cw * ch; p++) {
          const p4 = p * 4;
          const a = gd[p4 + 3];
          if (a === 0) {
            alpha[p] = 0;
          } else if (hasDarkInterior) {
            const lum = 0.299 * gd[p4] + 0.587 * gd[p4 + 1] + 0.114 * gd[p4 + 2];
            alpha[p] = Math.min(255, Math.round(a * (0.32 + 0.68 * Math.min(1, lum / Math.max(1, maxLum)))));
          } else {
            alpha[p] = a;
          }
        }
        calibrateGlyphMaskAlpha(alpha, Math.max(0.28, refCropFill));
      }
      const sp = { isEmoji: false, alpha, colorRgba: null };
      seenSprites.set(tok, sp);
      masks.push(alpha);
      sprites.push(sp);
    }

    const entry = { cw, ch, masks, sprites };
    if (glyphAtlasCache.size > 80) glyphAtlasCache.clear();
    glyphAtlasCache.set(cacheKey, entry);
    return entry;
  }

  const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 0x04;
  let _multLutKey = "";
  let _multLut = new Float64Array(256);
  let _visionImgData = null;
  let _visionU32 = null;

  function getMultLut(bBoost, gamma) {
    const k = `${gamma.toFixed(4)}:${bBoost.toFixed(4)}`;
    if (k !== _multLutKey) {
      _multLutKey = k;
      _multLut[0] = 0.0;
      for (let m = 1; m < 256; m++) {
        const mf = m / 255.0;
        _multLut[m] = Math.min(1.0, Math.pow(mf, gamma) * bBoost) / mf;
      }
    }
    return _multLut;
  }

  function renderVisionSurface(procImageData, targetW, targetH, forceFontSize = null, forceCols = null) {
    const s = state.settings;
    const activeZoom = forceCols != null ? 1.0 : state.zoom;
    const spec = computeVisionGridSpec(
      targetW,
      targetH,
      s.visionFontSize,
      s.visionCols,
      activeZoom,
      s.customPixelChars,
      forceCols,
      forceFontSize
    );
    const customTokens = spec.tokens;
    const isCustom = spec.isCustom;
    const { cw, ch, cols, rows } = spec;
    const { masks, sprites } = getGlyphAtlas(
      forceFontSize != null ? Number(forceFontSize) : visionFontToEffectivePt(s.visionFontSize),
      customTokens,
      cw,
      ch,
      s.customPixelChars
    );
    const revealZoom = forceCols != null ? (state.zoom > 1.001 ? state.zoom : 1.0) : state.zoom;
    const revealAlpha = computeEmojiRevealAlpha(revealZoom);
    const silWeight = revealAlpha <= 0.75 ? 1.0 : Math.max(0.0, 1.0 - (revealAlpha - 0.75) / 0.25);

    const gridW = cols;
    const gridH = rows;
    ensureCanvasSize(workCanvas, procImageData.width, procImageData.height);
    workCtx.putImageData(procImageData, 0, 0);

    ensureCanvasSize(outCanvas, gridW, gridH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.drawImage(workCanvas, 0, 0, procImageData.width, procImageData.height, 0, 0, gridW, gridH);
    const gridData = outCtx.getImageData(0, 0, gridW, gridH).data;

    const outW = cols * cw;
    const outH = rows * ch;
    ensureCanvasSize(visionCanvas, outW, outH);
    if (!_visionImgData || _visionImgData.width !== outW || _visionImgData.height !== outH) {
      _visionImgData = visionCtx.createImageData(outW, outH);
      _visionU32 = IS_LITTLE_ENDIAN ? new Uint32Array(_visionImgData.data.buffer) : null;
    }
    const dst = _visionImgData.data;
    const dst32 = _visionU32;

    const maxIdx = VISION_CHARS.length - 1;
    const tokenLen = Math.max(1, masks.length);
    const isColor = !s.blackWhite;
    const satBoost = s.saturationBoost;
    const multLut = getMultLut(s.brightnessBoost, s.colorGamma);

    for (let ry = 0; ry < rows; ry++) {
      const baseY = ry * ch;
      for (let cx = 0; cx < cols; cx++) {
        const si = (ry * cols + cx) * 4;
        const r0 = gridData[si];
        const g0 = gridData[si + 1];
        const b0 = gridData[si + 2];

        let cr, cg, cb, gray;
        const maxB = r0 > g0 ? (r0 > b0 ? r0 : b0) : (g0 > b0 ? g0 : b0);
        if (maxB === 0) {
          cr = cg = cb = gray = 0;
        } else {
          const mult = multLut[maxB];
          const rf = r0 / 255.0, gf = g0 / 255.0, bf = b0 / 255.0;
          const l = maxB / 255.0;
          cr = Math.max(0, Math.min(255, Math.round(((rf - l) * satBoost + l) * mult * 255.0)));
          cg = Math.max(0, Math.min(255, Math.round(((gf - l) * satBoost + l) * mult * 255.0)));
          cb = Math.max(0, Math.min(255, Math.round(((bf - l) * satBoost + l) * mult * 255.0)));
          gray = cr > cg ? (cr > cb ? cr : cb) : (cg > cb ? cg : cb);
        }

        let mIdx;
        if (isCustom) {
          mIdx = gray <= 6 ? 255 : (cx % tokenLen);
        } else {
          const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
          mIdx = dIdx === 0 ? 255 : dIdx;
        }

        const baseX = cx * cw;
        if (mIdx === 255) {
          if (dst32) {
            for (let my = 0; my < ch; my++) {
              const row32 = (baseY + my) * outW + baseX;
              for (let mx = 0; mx < cw; mx++) dst32[row32 + mx] = 0xFF000000;
            }
          } else {
            for (let my = 0; my < ch; my++) {
              const dstRow = ((baseY + my) * outW + baseX) * 4;
              for (let mx = 0; mx < cw; mx++) {
                const di = dstRow + mx * 4;
                dst[di] = 0; dst[di + 1] = 0; dst[di + 2] = 0; dst[di + 3] = 255;
              }
            }
          }
          continue;
        }

        const mask = masks[mIdx];
        const sp = isCustom && sprites ? sprites[mIdx] : null;
        const useProgressiveEmoji = Boolean(sp && sp.isEmoji && sp.colorRgba && revealAlpha > 0.001);
        const colArr = useProgressiveEmoji ? sp.colorRgba : null;
        const solidCol32 = dst32 ? (0xFF000000 | (cb << 16) | (cg << 8) | cr) : 0;

        if (!useProgressiveEmoji && dst32) {
          for (let my = 0; my < ch; my++) {
            const row32 = (baseY + my) * outW + baseX;
            const mRow = my * cw;
            for (let mx = 0; mx < cw; mx++) {
              const m = mask[mRow + mx];
              if (m >= 255) {
                dst32[row32 + mx] = solidCol32;
              } else if (m === 0) {
                dst32[row32 + mx] = 0xFF000000;
              } else {
                const w = m / 255.0;
                const r1 = (cr * w + 0.5) | 0;
                const g1 = (cg * w + 0.5) | 0;
                const b1 = (cb * w + 0.5) | 0;
                dst32[row32 + mx] = 0xFF000000 | (b1 << 16) | (g1 << 8) | r1;
              }
            }
          }
          continue;
        }

        for (let my = 0; my < ch; my++) {
          const dstRow = ((baseY + my) * outW + baseX) * 4;
          const mRow = my * cw;
          for (let mx = 0; mx < cw; mx++) {
            const p = mRow + mx;
            const m = mask[p];
            const di = dstRow + mx * 4;
            let r1, g1, b1;
            const mEff = useProgressiveEmoji ? m * silWeight : m;
            if (mEff >= 254.9) {
              r1 = cr; g1 = cg; b1 = cb;
            } else if (mEff > 0.1) {
              const w = mEff / 255.0;
              r1 = cr * w;
              g1 = cg * w;
              b1 = cb * w;
            } else {
              r1 = 0; g1 = 0; b1 = 0;
            }
            if (useProgressiveEmoji) {
              const p4 = p * 4;
              const ea = colArr[p4 + 3];
              if (ea > 0) {
                let er = colArr[p4], eg = colArr[p4 + 1], eb = colArr[p4 + 2];
                if (!isColor) {
                  const li = Math.max(0, Math.min(255, Math.round(0.299 * er + 0.587 * eg + 0.114 * eb)));
                  er = eg = eb = BW_TONE_LUT[li];
                }
                const colA = (ea * revealAlpha) / 255.0;
                const keep = 1.0 - colA;
                r1 = r1 * keep + er * colA;
                g1 = g1 * keep + eg * colA;
                b1 = b1 * keep + eb * colA;
              }
            }
            dst[di] = Math.min(255, Math.max(0, Math.round(r1)));
            dst[di + 1] = Math.min(255, Math.max(0, Math.round(g1)));
            dst[di + 2] = Math.min(255, Math.max(0, Math.round(b1)));
            dst[di + 3] = 255;
          }
        }
      }
    }

    visionCtx.putImageData(_visionImgData, 0, 0);
    return { canvas: visionCanvas, outW, outH };
  }

  function blitVisionCanvasToMediaCache(fit, visObj) {
    const mctx = mediaCacheCanvas.getContext("2d");
    mctx.fillStyle = "#000000";
    mctx.fillRect(0, 0, fit.w, fit.h);
    if (visObj.outW <= fit.w && visObj.outH <= fit.h) {
      const dx = Math.floor((fit.w - visObj.outW) / 2);
      const dy = Math.floor((fit.h - visObj.outH) / 2);
      mctx.imageSmoothingEnabled = false;
      mctx.drawImage(visObj.canvas, dx, dy);
    } else {
      mctx.imageSmoothingEnabled = true;
      mctx.drawImage(visObj.canvas, 0, 0, visObj.outW, visObj.outH, 0, 0, fit.w, fit.h);
    }
  }

  // ---------------- ASCII Character Explosion & Reconstruction Engine ----------------
  const ANIM_STAGE_1_END = 550;   // Stage 1: Original Image/Video (0 - 550ms)
  const ANIM_STAGE_2_END = 1200;  // Stage 2: ASCII Conversion (550 - 1200ms)
  const ANIM_STAGE_3_END = 2450;  // Stage 3: Character Explosion (1200 - 2450ms)
  const ANIM_STAGE_4_END = 3750;  // Stage 4: Character Collection (2450 - 3750ms)
  const ANIM_STAGE_5_END = 4200;  // Stage 5: Final Reconstruction (3750 - 4200ms)

  function cellHash01(cx, ry, salt) {
    let h = (cx * 374761393 + ry * 668265263 + salt * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967295.0;
  }

  const animGlCanvas = document.createElement("canvas");
  let animGl = null;
  let animGlInitTried = false;
  let animGlProg = null;
  let animGlLoc = null;
  let animGlStaticBuf = null;
  let animGlDynBuf = null;
  let animGlAtlasTex = null;
  let animGlAtlasKey = "";
  let animGlStaticKey = "";
  let animGlCellCount = 0;
  let animGlStaticArr = null;
  let animGlDynArr = null;
  let animAtlasCols = 1;
  let anim2dMasks = null;
  let anim2dSprites = null;
  let anim2dCw = 0;
  let anim2dCh = 0;
  let anim2dCols = 0;
  let anim2dRows = 0;
  let anim2dHomes = null;
  let anim2dSeeds = null;
  let anim2dMIdx = null;
  let anim2dColors = null;
  let anim2dCharW = 0;
  let anim2dCharH = 0;

  function initAnimWebGL() {
    if (animGlInitTried) return Boolean(animGl);
    animGlInitTried = true;
    try {
      animGl = animGlCanvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: false,
        antialias: true,
        depth: false,
        stencil: false,
      });
    } catch (_) {
      animGl = null;
    }
    if (!animGl) return false;
    const gl = animGl;

    const vsSrc = `
      attribute vec2 a_corner;
      attribute vec2 a_home;
      attribute vec2 a_size;
      attribute vec4 a_seed;
      attribute vec2 a_uv;
      attribute vec4 a_color;

      uniform vec2 u_resolution;
      uniform vec2 u_center;
      uniform vec2 u_fitSize;
      uniform float u_phase;
      uniform float u_phaseT;

      varying vec2 v_uv;
      varying vec4 v_color;

      void main() {
        if (a_color.a <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
          v_uv = vec2(0.0);
          v_color = vec4(0.0);
          return;
        }

        vec2 dir = a_home - u_center;
        float dist = length(dir);
        vec2 unitDir = dist > 0.001 ? (dir / dist) : vec2(cos(a_seed.x * 6.2831853), sin(a_seed.x * 6.2831853));
        float jitterAng = (a_seed.x - 0.5) * 1.15;
        float ca = cos(jitterAng);
        float sa = sin(jitterAng);
        vec2 expDir = vec2(unitDir.x * ca - unitDir.y * sa, unitDir.x * sa + unitDir.y * ca);

        float maxReach = max(u_resolution.x, u_resolution.y) * 0.44;
        float explodeDist = (0.26 * maxReach + dist * 0.85) * (0.65 + 0.80 * a_seed.y);
        vec2 rawPeak = a_home + expDir * explodeDist;
        vec2 margin = max(a_size * 0.6, vec2(6.0));
        vec2 peakPos = clamp(rawPeak, margin, max(margin, u_resolution - margin));

        float halfDiag = max(1.0, length(u_fitSize) * 0.5);
        float dNorm = clamp(dist / halfDiag, 0.0, 1.0);

        vec2 pos = a_home;
        float rot = 0.0;
        float sc = 1.0;
        float alpha = a_color.a;

        if (u_phase < 0.5) {
          // Stage 2: ASCII Conversion reveal
          float startT = a_seed.w * 0.42;
          float reveal = clamp((u_phaseT - startT) / 0.58, 0.0, 1.0);
          reveal = reveal * reveal * (3.0 - 2.0 * reveal);
          sc = 0.82 + 0.18 * reveal;
          alpha *= reveal;
        } else if (u_phase < 1.5) {
          // Stage 3: Character Explosion outward
          float localT = clamp((u_phaseT - dNorm * 0.14) / 0.86, 0.0, 1.0);
          float ease = 1.0 - pow(1.0 - localT, 3.2);
          pos = mix(a_home, peakPos, ease);
          rot = (a_seed.z - 0.5) * 2.2 * ease;
          sc = 1.0 + 0.35 * sin(ease * 2.042);
        } else if (u_phase < 2.5) {
          // Stage 4: Character Collection back to original coordinates
          float localT = clamp((u_phaseT - (1.0 - dNorm) * 0.12) / 0.88, 0.0, 1.0);
          float ease = localT < 0.5
            ? 4.0 * localT * localT * localT
            : 1.0 - pow(-2.0 * localT + 2.0, 3.0) * 0.5;
          vec2 perp = vec2(-expDir.y, expDir.x);
          float arc = sin(ease * 3.14159265) * explodeDist * 0.14 * (a_seed.x - 0.5);
          pos = mix(peakPos, a_home, ease) + perp * arc;
          rot = (a_seed.z - 0.5) * 2.2 * (1.0 - ease);
          sc = 1.0 + 0.22 * sin((1.0 - ease) * 1.5707963);
        }

        float cr = cos(rot);
        float sr = sin(rot);
        vec2 localOff = a_corner * (a_size * sc);
        vec2 rotOff = vec2(localOff.x * cr - localOff.y * sr, localOff.x * sr + localOff.y * cr);
        vec2 finalPx = pos + rotOff;

        vec2 clip = (finalPx / u_resolution) * 2.0 - 1.0;
        gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
        v_uv = a_uv;
        v_color = vec4(a_color.rgb, alpha);
      }
    `;

    const fsSrc = `
      precision mediump float;
      uniform sampler2D u_atlas;
      varying vec2 v_uv;
      varying vec4 v_color;
      void main() {
        vec4 tex = texture2D(u_atlas, v_uv);
        float a = tex.a * v_color.a;
        if (a <= 0.004) discard;
        gl_FragColor = vec4(v_color.rgb * tex.rgb, a);
      }
    `;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
      animGl = null;
      return false;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      animGl = null;
      return false;
    }

    animGlProg = prog;
    animGlLoc = {
      a_corner: gl.getAttribLocation(prog, "a_corner"),
      a_home: gl.getAttribLocation(prog, "a_home"),
      a_size: gl.getAttribLocation(prog, "a_size"),
      a_seed: gl.getAttribLocation(prog, "a_seed"),
      a_uv: gl.getAttribLocation(prog, "a_uv"),
      a_color: gl.getAttribLocation(prog, "a_color"),
      u_resolution: gl.getUniformLocation(prog, "u_resolution"),
      u_center: gl.getUniformLocation(prog, "u_center"),
      u_fitSize: gl.getUniformLocation(prog, "u_fitSize"),
      u_phase: gl.getUniformLocation(prog, "u_phase"),
      u_phaseT: gl.getUniformLocation(prog, "u_phaseT"),
      u_atlas: gl.getUniformLocation(prog, "u_atlas"),
    };
    animGlStaticBuf = gl.createBuffer();
    animGlDynBuf = gl.createBuffer();
    animGlAtlasTex = gl.createTexture();
    return true;
  }

  function updateAnimAtlasTexture(masks, cw, ch, atlasKey) {
    if (!animGl || animGlAtlasKey === atlasKey) return;
    const gl = animGl;
    const count = Math.max(1, masks.length);
    animAtlasCols = count;
    const texW = count * cw;
    const texH = ch;
    const rgba = new Uint8Array(texW * texH * 4);
    for (let i = 0; i < masks.length; i++) {
      const m = masks[i];
      const ox = i * cw;
      for (let y = 0; y < ch; y++) {
        const mRow = y * cw;
        const tRow = (y * texW + ox) * 4;
        for (let x = 0; x < cw; x++) {
          const p = tRow + x * 4;
          rgba[p] = 255;
          rgba[p + 1] = 255;
          rgba[p + 2] = 255;
          rgba[p + 3] = m[mRow + x];
        }
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, animGlAtlasTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    animGlAtlasKey = atlasKey;
  }

  function syncAnimVisionCells(procImageData, fit) {
    const s = state.settings;
    const spec = computeVisionGridSpec(
      fit.w,
      fit.h,
      s.visionFontSize,
      s.visionCols,
      1.0,
      s.customPixelChars,
      null,
      null
    );
    const { cw, ch, cols, rows, tokens, isCustom } = spec;
    const { masks, sprites } = getGlyphAtlas(
      visionFontToEffectivePt(s.visionFontSize),
      tokens,
      cw,
      ch,
      s.customPixelChars
    );

    ensureCanvasSize(workCanvas, procImageData.width, procImageData.height);
    workCtx.putImageData(procImageData, 0, 0);
    ensureCanvasSize(outCanvas, cols, rows);
    outCtx.imageSmoothingEnabled = true;
    outCtx.drawImage(workCanvas, 0, 0, procImageData.width, procImageData.height, 0, 0, cols, rows);
    const gridData = outCtx.getImageData(0, 0, cols, rows).data;

    const outW = cols * cw;
    const outH = rows * ch;
    let scaleX = 1.0, scaleY = 1.0, offsetX = fit.x, offsetY = fit.y;
    if (outW <= fit.w && outH <= fit.h) {
      offsetX = fit.x + Math.floor((fit.w - outW) / 2);
      offsetY = fit.y + Math.floor((fit.h - outH) / 2);
    } else {
      scaleX = fit.w / Math.max(1, outW);
      scaleY = fit.h / Math.max(1, outH);
    }
    const charW = cw * scaleX;
    const charH = ch * scaleY;

    const totalCells = cols * rows;
    const staticKey = `${cols}x${rows}:${offsetX.toFixed(1)},${offsetY.toFixed(1)}:${charW.toFixed(2)}x${charH.toFixed(2)}`;
    const useGl = initAnimWebGL();

    if (useGl) {
      const gl = animGl;
      const atlasKey = `${cw}x${ch}:${masks.length}:${s.customPixelChars || "DEFAULT"}`;
      updateAnimAtlasTexture(masks, cw, ch, atlasKey);

      const vertCount = totalCells * 6;
      if (animGlStaticKey !== staticKey || !animGlStaticArr || animGlStaticArr.length !== vertCount * 10) {
        animGlStaticArr = new Float32Array(vertCount * 10);
        const corners = [
          [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5],
          [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5],
        ];
        let ptr = 0;
        for (let ry = 0; ry < rows; ry++) {
          const hy = offsetY + (ry + 0.5) * charH;
          for (let cx = 0; cx < cols; cx++) {
            const hx = offsetX + (cx + 0.5) * charW;
            const s0 = cellHash01(cx, ry, 1);
            const s1 = cellHash01(cx, ry, 2);
            const s2 = cellHash01(cx, ry, 3);
            const s3 = cellHash01(cx, ry, 4);
            for (let k = 0; k < 6; k++) {
              animGlStaticArr[ptr++] = corners[k][0];
              animGlStaticArr[ptr++] = corners[k][1];
              animGlStaticArr[ptr++] = hx;
              animGlStaticArr[ptr++] = hy;
              animGlStaticArr[ptr++] = charW;
              animGlStaticArr[ptr++] = charH;
              animGlStaticArr[ptr++] = s0;
              animGlStaticArr[ptr++] = s1;
              animGlStaticArr[ptr++] = s2;
              animGlStaticArr[ptr++] = s3;
            }
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, animGlStaticBuf);
        gl.bufferData(gl.ARRAY_BUFFER, animGlStaticArr, gl.STATIC_DRAW);
        animGlStaticKey = staticKey;
        animGlCellCount = totalCells;
      }

      if (!animGlDynArr || animGlDynArr.length !== vertCount * 6) {
        animGlDynArr = new Float32Array(vertCount * 6);
      }

      const maxIdx = VISION_CHARS.length - 1;
      const tokenLen = Math.max(1, masks.length);
      const satBoost = s.saturationBoost;
      const multLut = getMultLut(s.brightnessBoost, s.colorGamma);
      const invAtlasCols = 1.0 / Math.max(1, animAtlasCols);
      const uPad = 0.15 / Math.max(1, animAtlasCols * cw);
      const vPad = 0.15 / Math.max(1, ch);

      let dPtr = 0;
      for (let ry = 0; ry < rows; ry++) {
        for (let cx = 0; cx < cols; cx++) {
          const si = (ry * cols + cx) * 4;
          const r0 = gridData[si];
          const g0 = gridData[si + 1];
          const b0 = gridData[si + 2];
          let cr = 0, cg = 0, cb = 0, gray = 0;
          const maxB = r0 > g0 ? (r0 > b0 ? r0 : b0) : (g0 > b0 ? g0 : b0);
          if (maxB > 0) {
            const mult = multLut[maxB];
            const rf = r0 / 255.0, gf = g0 / 255.0, bf = b0 / 255.0;
            const l = maxB / 255.0;
            cr = Math.max(0, Math.min(255, Math.round(((rf - l) * satBoost + l) * mult * 255.0)));
            cg = Math.max(0, Math.min(255, Math.round(((gf - l) * satBoost + l) * mult * 255.0)));
            cb = Math.max(0, Math.min(255, Math.round(((bf - l) * satBoost + l) * mult * 255.0)));
            gray = cr > cg ? (cr > cb ? cr : cb) : (cg > cb ? cg : cb);
          }

          let mIdx;
          if (isCustom) {
            mIdx = gray <= 6 ? 255 : (cx % tokenLen);
          } else {
            const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
            mIdx = dIdx === 0 ? 255 : dIdx;
          }

          if (mIdx === 255) {
            for (let k = 0; k < 6; k++) {
              animGlDynArr[dPtr++] = 0;
              animGlDynArr[dPtr++] = 0;
              animGlDynArr[dPtr++] = 0;
              animGlDynArr[dPtr++] = 0;
              animGlDynArr[dPtr++] = 0;
              animGlDynArr[dPtr++] = 0;
            }
          } else {
            const u0 = mIdx * invAtlasCols + uPad;
            const u1 = (mIdx + 1) * invAtlasCols - uPad;
            const v0 = vPad;
            const v1 = 1.0 - vPad;
            const rf = cr / 255.0, gf = cg / 255.0, bf = cb / 255.0;
            const uvs = [
              [u0, v0], [u1, v0], [u0, v1],
              [u0, v1], [u1, v0], [u1, v1],
            ];
            for (let k = 0; k < 6; k++) {
              animGlDynArr[dPtr++] = uvs[k][0];
              animGlDynArr[dPtr++] = uvs[k][1];
              animGlDynArr[dPtr++] = rf;
              animGlDynArr[dPtr++] = gf;
              animGlDynArr[dPtr++] = bf;
              animGlDynArr[dPtr++] = 1.0;
            }
          }
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, animGlDynBuf);
      gl.bufferData(gl.ARRAY_BUFFER, animGlDynArr, gl.DYNAMIC_DRAW);
    } else {
      // 2D Canvas Fallback Data
      anim2dMasks = masks;
      anim2dSprites = sprites;
      anim2dCw = cw;
      anim2dCh = ch;
      anim2dCols = cols;
      anim2dRows = rows;
      anim2dCharW = charW;
      anim2dCharH = charH;
      if (!anim2dHomes || anim2dHomes.length !== totalCells * 2) {
        anim2dHomes = new Float32Array(totalCells * 2);
        anim2dSeeds = new Float32Array(totalCells * 4);
        anim2dMIdx = new Uint8Array(totalCells);
        anim2dColors = new Uint8Array(totalCells * 3);
      }
      const maxIdx = VISION_CHARS.length - 1;
      const tokenLen = Math.max(1, masks.length);
      const satBoost = s.saturationBoost;
      const multLut = getMultLut(s.brightnessBoost, s.colorGamma);
      for (let ry = 0; ry < rows; ry++) {
        const hy = offsetY + (ry + 0.5) * charH;
        for (let cx = 0; cx < cols; cx++) {
          const idx = ry * cols + cx;
          anim2dHomes[idx * 2] = offsetX + (cx + 0.5) * charW;
          anim2dHomes[idx * 2 + 1] = hy;
          anim2dSeeds[idx * 4] = cellHash01(cx, ry, 1);
          anim2dSeeds[idx * 4 + 1] = cellHash01(cx, ry, 2);
          anim2dSeeds[idx * 4 + 2] = cellHash01(cx, ry, 3);
          anim2dSeeds[idx * 4 + 3] = cellHash01(cx, ry, 4);

          const si = idx * 4;
          const r0 = gridData[si], g0 = gridData[si + 1], b0 = gridData[si + 2];
          let cr = 0, cg = 0, cb = 0, gray = 0;
          const maxB = r0 > g0 ? (r0 > b0 ? r0 : b0) : (g0 > b0 ? g0 : b0);
          if (maxB > 0) {
            const mult = multLut[maxB];
            const rf = r0 / 255.0, gf = g0 / 255.0, bf = b0 / 255.0;
            const l = maxB / 255.0;
            cr = Math.max(0, Math.min(255, Math.round(((rf - l) * satBoost + l) * mult * 255.0)));
            cg = Math.max(0, Math.min(255, Math.round(((gf - l) * satBoost + l) * mult * 255.0)));
            cb = Math.max(0, Math.min(255, Math.round(((bf - l) * satBoost + l) * mult * 255.0)));
            gray = cr > cg ? (cr > cb ? cr : cb) : (cg > cb ? cg : cb);
          }
          anim2dColors[idx * 3] = cr;
          anim2dColors[idx * 3 + 1] = cg;
          anim2dColors[idx * 3 + 2] = cb;
          if (isCustom) {
            anim2dMIdx[idx] = gray <= 6 ? 255 : (cx % tokenLen);
          } else {
            const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
            anim2dMIdx[idx] = dIdx === 0 ? 255 : dIdx;
          }
        }
      }
    }
    state.introAnim.dirty = false;
    state.introAnim.fitKey = `${fit.x},${fit.y},${fit.w},${fit.h}`;
  }

  function renderAnimCharacters(vctx, cw, ch, fit, phase, phaseT) {
    if (animGl && animGlProg && animGlCellCount > 0) {
      const gl = animGl;
      ensureCanvasSize(animGlCanvas, cw, ch);
      gl.viewport(0, 0, cw, ch);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(animGlProg);
      gl.uniform2f(animGlLoc.u_resolution, cw, ch);
      gl.uniform2f(animGlLoc.u_center, fit.x + fit.w * 0.5, fit.y + fit.h * 0.5);
      gl.uniform2f(animGlLoc.u_fitSize, fit.w, fit.h);
      gl.uniform1f(animGlLoc.u_phase, phase);
      gl.uniform1f(animGlLoc.u_phaseT, phaseT);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, animGlAtlasTex);
      gl.uniform1i(animGlLoc.u_atlas, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, animGlStaticBuf);
      const sStride = 10 * 4;
      gl.enableVertexAttribArray(animGlLoc.a_corner);
      gl.vertexAttribPointer(animGlLoc.a_corner, 2, gl.FLOAT, false, sStride, 0);
      gl.enableVertexAttribArray(animGlLoc.a_home);
      gl.vertexAttribPointer(animGlLoc.a_home, 2, gl.FLOAT, false, sStride, 8);
      gl.enableVertexAttribArray(animGlLoc.a_size);
      gl.vertexAttribPointer(animGlLoc.a_size, 2, gl.FLOAT, false, sStride, 16);
      gl.enableVertexAttribArray(animGlLoc.a_seed);
      gl.vertexAttribPointer(animGlLoc.a_seed, 4, gl.FLOAT, false, sStride, 24);

      gl.bindBuffer(gl.ARRAY_BUFFER, animGlDynBuf);
      const dStride = 6 * 4;
      gl.enableVertexAttribArray(animGlLoc.a_uv);
      gl.vertexAttribPointer(animGlLoc.a_uv, 2, gl.FLOAT, false, dStride, 0);
      gl.enableVertexAttribArray(animGlLoc.a_color);
      gl.vertexAttribPointer(animGlLoc.a_color, 4, gl.FLOAT, false, dStride, 8);

      gl.drawArrays(gl.TRIANGLES, 0, animGlCellCount * 6);
      vctx.drawImage(animGlCanvas, 0, 0);
      return;
    }

    // 2D Canvas Fallback if WebGL unavailable
    if (!anim2dMIdx || !anim2dHomes) return;
    const total = anim2dCols * anim2dRows;
    const centerX = fit.x + fit.w * 0.5;
    const centerY = fit.y + fit.h * 0.5;
    const halfDiag = Math.max(1.0, Math.hypot(fit.w, fit.h) * 0.5);
    const maxReach = Math.max(cw, ch) * 0.44;
    const chars = state.settings.customPixelChars ? parseCustomGlyphTokens(state.settings.customPixelChars) : VISION_CHARS;
    vctx.save();
    vctx.textAlign = "center";
    vctx.textBaseline = "middle";
    vctx.font = `bold ${Math.max(4, Math.round(anim2dCharH * 0.85))}px Consolas, "Courier New", monospace`;
    for (let i = 0; i < total; i++) {
      const mIdx = anim2dMIdx[i];
      if (mIdx === 255) continue;
      const hx = anim2dHomes[i * 2];
      const hy = anim2dHomes[i * 2 + 1];
      const s0 = anim2dSeeds[i * 4];
      const s1 = anim2dSeeds[i * 4 + 1];
      const s2 = anim2dSeeds[i * 4 + 2];
      const s3 = anim2dSeeds[i * 4 + 3];
      const dx = hx - centerX, dy = hy - centerY;
      const dist = Math.hypot(dx, dy);
      const ux = dist > 0.001 ? dx / dist : Math.cos(s0 * Math.PI * 2);
      const uy = dist > 0.001 ? dy / dist : Math.sin(s0 * Math.PI * 2);
      const jAng = (s0 - 0.5) * 1.15;
      const ca = Math.cos(jAng), sa = Math.sin(jAng);
      const ex = ux * ca - uy * sa, ey = ux * sa + uy * ca;
      const expDist = (0.26 * maxReach + dist * 0.85) * (0.65 + 0.80 * s1);
      const px = Math.max(8, Math.min(cw - 8, hx + ex * expDist));
      const py = Math.max(8, Math.min(ch - 8, hy + ey * expDist));
      const dNorm = Math.min(1, dist / halfDiag);

      let x = hx, y = hy, rot = 0, sc = 1, alpha = 1;
      if (phase === 0) {
        const rev = Math.max(0, Math.min(1, (phaseT - s3 * 0.42) / 0.58));
        alpha = rev * rev * (3 - 2 * rev);
        sc = 0.82 + 0.18 * alpha;
      } else if (phase === 1) {
        const lt = Math.max(0, Math.min(1, (phaseT - dNorm * 0.14) / 0.86));
        const ease = 1 - Math.pow(1 - lt, 3.2);
        x = hx + (px - hx) * ease;
        y = hy + (py - hy) * ease;
        rot = (s2 - 0.5) * 2.2 * ease;
        sc = 1 + 0.35 * Math.sin(ease * 2.042);
      } else if (phase === 2) {
        const lt = Math.max(0, Math.min(1, (phaseT - (1 - dNorm) * 0.12) / 0.88));
        const ease = lt < 0.5 ? 4 * lt * lt * lt : 1 - Math.pow(-2 * lt + 2, 3) * 0.5;
        const arc = Math.sin(ease * Math.PI) * expDist * 0.14 * (s0 - 0.5);
        x = px + (hx - px) * ease - ey * arc;
        y = py + (hy - py) * ease + ex * arc;
        rot = (s2 - 0.5) * 2.2 * (1 - ease);
        sc = 1 + 0.22 * Math.sin((1 - ease) * Math.PI * 0.5);
      }
      if (alpha <= 0.01) continue;
      vctx.save();
      vctx.globalAlpha = alpha;
      vctx.translate(x, y);
      if (rot !== 0) vctx.rotate(rot);
      if (sc !== 1) vctx.scale(sc, sc);
      vctx.fillStyle = `rgb(${anim2dColors[i * 3]},${anim2dColors[i * 3 + 1]},${anim2dColors[i * 3 + 2]})`;
      vctx.fillText(chars[mIdx] || "*", 0, 0);
      vctx.restore();
    }
    vctx.restore();
  }

  function updateAnalysis(procImageData) {
    const { data, width, height } = procImageData;
    const n = Math.max(1, width * height);
    const rHist = new Float32Array(64);
    const gHist = new Float32Array(64);
    const bHist = new Float32Array(64);
    const lHist = new Float32Array(64);
    const lumArr = new Float32Array(n);

    let sumL = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lumArr[p] = l;
      sumL += l;
      rHist[r >> 2]++;
      gHist[g >> 2]++;
      bHist[b >> 2]++;
      lHist[Math.min(63, Math.floor(l) >> 2)]++;
    }

    const meanL = sumL / n;
    let varL = 0;
    for (let p = 0; p < n; p++) {
      const d = lumArr[p] - meanL;
      varL += d * d;
    }
    const rmsContrast = Math.sqrt(varL / n);

    let lapSum = 0;
    let lapSqSum = 0;
    let edgeCount = 0;
    const interior = Math.max(1, (width - 2) * (height - 2));
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const p = y * width + x;
        const lap = lumArr[p - 1] + lumArr[p + 1] + lumArr[p - width] + lumArr[p + width] - 4 * lumArr[p];
        lapSum += lap;
        lapSqSum += lap * lap;
        const gx = Math.abs(lumArr[p + 1] - lumArr[p - 1]);
        const gy = Math.abs(lumArr[p + width] - lumArr[p - width]);
        if (gx + gy > 45) edgeCount++;
      }
    }
    const lapMean = lapSum / interior;
    const sharpness = Math.max(0, lapSqSum / interior - lapMean * lapMean);
    const edgePct = (edgeCount / interior) * 100.0;

    // Render histogram
    const hctx = el.histCanvas.getContext("2d");
    const hw = el.histCanvas.width;
    const hh = el.histCanvas.height;
    hctx.clearRect(0, 0, hw, hh);
    hctx.fillStyle = "#000000";
    hctx.fillRect(0, 0, hw, hh);
    let maxVal = 1;
    for (let i = 0; i < 64; i++) {
      maxVal = Math.max(maxVal, rHist[i], gHist[i], bHist[i]);
    }
    const pad = 8;
    const gw = hw - pad * 2;
    const gh = hh - pad * 2;
    for (const [arr, col, lw] of [
      [rHist, "#ef4444", 1.2],
      [gHist, "#22c55e", 1.2],
      [bHist, "#3b82f6", 1.2],
      [lHist, "#e2e8f0", 1.8],
    ]) {
      hctx.beginPath();
      hctx.strokeStyle = col;
      hctx.lineWidth = lw;
      for (let i = 0; i < 64; i++) {
        const x = pad + (i / 63) * gw;
        const y = hh - pad - (arr[i] / maxVal) * gh;
        if (i === 0) hctx.moveTo(x, y);
        else hctx.lineTo(x, y);
      }
      hctx.stroke();
    }

    const rw = rotCanvas.width || state.srcWidth;
    const rh = rotCanvas.height || state.srcHeight;
    const rows = [
      ["Resolution", `${rw} x ${rh} px`],
      ["Aspect Ratio", `${(rw / Math.max(1, rh)).toFixed(2)} : 1`],
      ["Mean Brightness", `${meanL.toFixed(1)} / 255`],
      ["RMS Contrast", `${rmsContrast.toFixed(1)}`],
      ["Sharpness (Laplacian)", `${sharpness.toFixed(1)}`],
      ["Edge Density", `${edgePct.toFixed(2)}%`],
      ["Media Mode", state.isImage ? "Image" : `${TARGET_VIDEO_FPS} FPS Video`],
    ];
    const frag = document.createDocumentFragment();
    for (const [k, v] of rows) {
      const card = document.createElement("div");
      card.className = "metric-card";
      const kSpan = document.createElement("span");
      kSpan.className = "metric-k";
      kSpan.textContent = k;
      const vSpan = document.createElement("span");
      vSpan.className = "metric-v";
      vSpan.textContent = v;
      card.append(kSpan, vSpan);
      frag.appendChild(card);
    }
    el.metricsList.replaceChildren(frag);
    state.analysisDirty = false;
  }

  // ---------------- Main Canvas Render Loop ----------------
  function resizeCanvasToViewport() {
    const r = el.viewportWrap.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      const dpr = PERF.tier === "low" ? Math.min(1.5, window.devicePixelRatio || 1) : Math.min(2.0, window.devicePixelRatio || 1);
      state.dpr = dpr;
      el.viewerCanvas.width = Math.floor(r.width * dpr);
      el.viewerCanvas.height = Math.floor(r.height * dpr);
    }
  }

  let renderQueued = false;
  function ensureRenderLoop() {
    if (state.mode !== "workspace" || document.hidden || state.rafId) return;
    state.rafId = requestAnimationFrame(renderTick);
  }
  function requestRender(forceHighRes = false) {
    if (forceHighRes) {
      state.lastHighResForce = true;
    }
    state.mediaCacheDirty = true;
    renderQueued = true;
    ensureRenderLoop();
  }

  function computeAdjustedTileColor(r0, g0, b0, s) {
    let r = r0, g = g0, b = b0;
    if (Math.abs(s.contrast - 1.0) >= 0.01 || Math.abs(s.brightness) >= 0.5 || s.clarity >= 0.01) {
      const con = s.contrast;
      const bri = s.brightness;
      r = (r - 128) * con + 128 + bri;
      g = (g - 128) * con + 128 + bri;
      b = (b - 128) * con + 128 + bri;
      if (s.clarity >= 0.01) {
        const clarBoost = s.clarity * 0.22;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
        const clampedL = Math.max(0, Math.min(1, lum));
        const sCurve = clampedL + clarBoost * Math.sin(Math.PI * clampedL * 2 - Math.PI) * 0.28;
        const delta = (sCurve - lum) * 195.0;
        r += delta; g += delta; b += delta;
      }
    }
    r = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    g = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    b = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);

    if (s.blackWhite) {
      const li = Math.min(255, Math.max(0, Math.round(0.299 * r + 0.587 * g + 0.114 * b)));
      r = g = b = BW_TONE_LUT[li];
    }
    const [cr, cg, cb] = boostRGB(r, g, b, s.brightnessBoost, s.colorGamma, s.saturationBoost);
    return [cr, cg, cb, Math.max(cr, cg, cb)];
  }

  let _deepImgData = null;
  let _deepU32 = null;
  let _deepSx0 = new Int32Array(256);
  let _deepSx1 = new Int32Array(256);
  let _deepWx = new Float32Array(256);
  let _deepSy0 = new Int32Array(256);
  let _deepSy1 = new Int32Array(256);
  let _deepWy = new Float32Array(256);

  function renderDeepVisionTexture(fit, fw, fh, dstCanvas = mediaCacheCanvas, refFitW = null) {
    const s = state.settings;
    const gridRefW = Math.max(1, refFitW || fit.w);
    const isInteractive = dstCanvas === mediaCacheCanvas;
    const isFastDeep = isInteractive && (
      state.zoomAnimating || state.activeSlider === "zoom" || performance.now() < state.wheelFastUntil
    );
    let outW = fit.w;
    let outH = fit.h;
    if (isFastDeep && (fit.w * fit.h) > 220000) {
      const fsc = Math.max(0.45, Math.min(0.65, Math.sqrt(220000 / Math.max(1, fit.w * fit.h))));
      outW = Math.max(32, Math.round(fit.w * fsc));
      outH = Math.max(32, Math.round(fit.h * fsc));
    }

    const deepGrid = computeDeepWorldGrid(gridRefW, fw, fh, s.visionFontSize, s.visionCols, s.customPixelChars, state.zoom);
    const { worldCols, worldRows, visCols, visRows, tokens: customTokens, isCustom, wideMode, wordMode } = deepGrid;
    const hiWordSp = wordMode
      ? (() => {
          const effBase = visionFontToEffectivePt(s.visionFontSize);
          const vCols = Math.max(40, Math.min(200, Math.round(s.visionCols || DEFAULTS.visionCols)));
          const max1xCols = Math.min(320, Math.max(24, Math.floor(gridRefW / 2)));
          const c1x = Math.max(12, Math.min(max1xCols, Math.round(vCols * (6.0 / Math.max(1.0, effBase)))));
          const cw1x = Math.max(2, Math.min(96, Math.round(gridRefW / Math.max(1, c1x))));
          const ch1x = Math.max(4, Math.round(cw1x * 1.45));
          const atlas1x = buildProportionalWordStrip(s.customPixelChars, cw1x, ch1x);
          return getHighResWordStrip(s.customPixelChars, atlas1x.slices, cw1x, ch1x);
        })()
      : null;
    const tx0 = (Math.max(0, state.panX) / Math.max(1, fw)) * worldCols;
    const ty0 = (Math.max(0, state.panY) / Math.max(1, fh)) * worldRows;
    const tx1 = tx0 + visCols;
    const ty1 = ty0 + visRows;

    const ixMax = Math.max(0, Math.ceil(worldCols) - 1);
    const iyMax = Math.max(0, Math.ceil(worldRows) - 1);
    const ixStart = Math.max(0, Math.floor(tx0));
    const ixEnd = Math.min(ixMax, Math.floor(tx1 - 1e-9));
    const iyStart = Math.max(0, Math.floor(ty0));
    const iyEnd = Math.min(iyMax, Math.floor(ty1 - 1e-9));

    const minSrcX = Math.max(0, Math.min(fw - 1, Math.floor(((ixStart + 0.5) / worldCols) * fw)));
    const maxSrcX = Math.max(minSrcX, Math.min(fw - 1, Math.floor(((ixEnd + 0.5) / worldCols) * fw)));
    const minSrcY = Math.max(0, Math.min(fh - 1, Math.floor(((iyStart + 0.5) / worldRows) * fh)));
    const maxSrcY = Math.max(minSrcY, Math.min(fh - 1, Math.floor(((iyEnd + 0.5) / worldRows) * fh)));
    const spanW = maxSrcX - minSrcX + 1;
    const spanH = maxSrcY - minSrcY + 1;
    const srcPatch = rotCanvas.getContext("2d", { willReadFrequently: true }).getImageData(minSrcX, minSrcY, spanW, spanH).data;

    ensureCanvasSize(dstCanvas, outW, outH);
    const mctx = dstCanvas.getContext("2d");
    if (!_deepImgData || _deepImgData.width !== outW || _deepImgData.height !== outH) {
      _deepImgData = mctx.createImageData(outW, outH);
      _deepU32 = IS_LITTLE_ENDIAN ? new Uint32Array(_deepImgData.data.buffer) : null;
    }
    const dst = _deepImgData.data;
    const dst32 = _deepU32;
    if (dst32) {
      dst32.fill(0xFF000000);
    } else {
      for (let p = 0; p < outW * outH; p++) {
        const p4 = p * 4;
        dst[p4] = 0; dst[p4 + 1] = 0; dst[p4 + 2] = 0; dst[p4 + 3] = 255;
      }
    }

    const tileW = outW / visCols;
    const tileH = outH / visRows;
    const maxIdx = VISION_CHARS.length - 1;
    const tokenLen = hiWordSp ? hiWordSp.slices : customTokens.length;
    const revealAlpha = computeEmojiRevealAlpha(state.zoom);
    const silFadeAlpha = revealAlpha <= 0.75 ? 1.0 : Math.max(0.0, 1.0 - (revealAlpha - 0.75) / 0.25);

    if (_deepSy0.length < outH) {
      _deepSy0 = new Int32Array(outH);
      _deepSy1 = new Int32Array(outH);
      _deepWy = new Float32Array(outH);
    }
    if (_deepSx0.length < outW) {
      _deepSx0 = new Int32Array(outW);
      _deepSx1 = new Int32Array(outW);
      _deepWx = new Float32Array(outW);
    }

    for (let ty = iyStart; ty <= iyEnd; ty++) {
      const sy = Math.min(fh - 1, Math.max(0, Math.floor(((ty + 0.5) / worldRows) * fh))) - minSrcY;
      const dy = ((ty - ty0) / visRows) * outH;
      const iy0 = Math.max(0, Math.min(outH, Math.round(dy)));
      const iy1 = Math.max(0, Math.min(outH, Math.round(dy + tileH)));
      const chDst = iy1 - iy0;
      if (chDst <= 0) continue;

      if (hiWordSp) {
        const useMid = tileH < 64 && hiWordSp.midAlpha;
        const srcAlpha = useMid ? hiWordSp.midAlpha : hiWordSp.hiAlpha;
        const srcSlW = useMid ? hiWordSp.midSliceW : hiWordSp.sliceW;
        const srcTexH = useMid ? hiWordSp.midH : hiWordSp.texH;
        const srcBlkW = useMid ? hiWordSp.midBlockW : hiWordSp.blockW;
        const invTileW = 1.0 / tileW;
        const invTileH = 1.0 / tileH;

        for (let ry = 0; ry < chDst; ry++) {
          const fy = ((iy0 + ry + 0.5 - dy) * invTileH) * srcTexH - 0.5;
          if (fy <= -0.5 || fy >= srcTexH - 0.5) {
            _deepSy0[ry] = -1;
          } else {
            const sy0 = Math.max(0, Math.min(srcTexH - 1, Math.floor(fy)));
            _deepSy0[ry] = sy0;
            _deepSy1[ry] = Math.min(srcTexH - 1, sy0 + 1);
            _deepWy[ry] = Math.max(0.0, Math.min(1.0, fy - sy0));
          }
        }

        for (let tx = ixStart; tx <= ixEnd; tx++) {
          const sxPx = Math.min(fw - 1, Math.max(0, Math.floor(((tx + 0.5) / worldCols) * fw))) - minSrcX;
          const pIdx = (sy * spanW + sxPx) * 4;
          const [cr, cg, cb, gray] = computeAdjustedTileColor(srcPatch[pIdx], srcPatch[pIdx + 1], srcPatch[pIdx + 2], s);
          if (gray <= 6) continue;

          const wordSlot = ((tx % tokenLen) + tokenLen) % tokenLen;
          const dx = ((tx - tx0) / visCols) * outW;
          const ix0 = Math.max(0, Math.min(outW, Math.round(dx)));
          const ix1 = Math.max(0, Math.min(outW, Math.round(dx + tileW)));
          const cwDst = ix1 - ix0;
          if (cwDst <= 0) continue;

          for (let rx = 0; rx < cwDst; rx++) {
            const u = (ix0 + rx + 0.5 - dx) * invTileW;
            let fx = (wordSlot + u) * srcSlW - 0.5;
            fx = ((fx % srcBlkW) + srcBlkW) % srcBlkW;
            const sx0 = Math.min(srcBlkW - 1, Math.floor(fx));
            _deepSx0[rx] = sx0;
            _deepSx1[rx] = sx0 + 1 < srcBlkW ? sx0 + 1 : 0;
            _deepWx[rx] = fx - sx0;
          }

          const solidCol32 = dst32 ? (0xFF000000 | (cb << 16) | (cg << 8) | cr) : 0;
          for (let ry = 0; ry < chDst; ry++) {
            const sy0 = _deepSy0[ry];
            if (sy0 < 0) continue;
            const sy1 = _deepSy1[ry];
            const wy = _deepWy[ry];
            const omWy = 1.0 - wy;
            const row0 = sy0 * srcBlkW;
            const row1 = sy1 * srcBlkW;
            const dstRow = (iy0 + ry) * outW + ix0;

            for (let rx = 0; rx < cwDst; rx++) {
              const sx0 = _deepSx0[rx];
              const sx1 = _deepSx1[rx];
              const wx = _deepWx[rx];
              const a00 = srcAlpha[row0 + sx0];
              const a10 = srcAlpha[row0 + sx1];
              const a01 = srcAlpha[row1 + sx0];
              const a11 = srcAlpha[row1 + sx1];
              const a = (a00 + (a10 - a00) * wx) * omWy + (a01 + (a11 - a01) * wx) * wy;
              if (a <= 0.5) continue;
              if (dst32) {
                if (a >= 254.5) {
                  dst32[dstRow + rx] = solidCol32;
                } else {
                  const w = a * (1.0 / 255.0);
                  const rr = (cr * w + 0.5) | 0;
                  const gg = (cg * w + 0.5) | 0;
                  const bb = (cb * w + 0.5) | 0;
                  dst32[dstRow + rx] = 0xFF000000 | (bb << 16) | (gg << 8) | rr;
                }
              } else {
                const di = (dstRow + rx) * 4;
                const w = a * (1.0 / 255.0);
                dst[di] = Math.round(cr * w);
                dst[di + 1] = Math.round(cg * w);
                dst[di + 2] = Math.round(cb * w);
                dst[di + 3] = 255;
              }
            }
          }
        }
        continue;
      }

      const invTileW = 1.0 / tileW;
      const invTileH = 1.0 / tileH;
      for (let tx = ixStart; tx <= ixEnd; tx++) {
        const sxPx = Math.min(fw - 1, Math.max(0, Math.floor(((tx + 0.5) / worldCols) * fw))) - minSrcX;
        const pIdx = (sy * spanW + sxPx) * 4;
        const [cr, cg, cb, gray] = computeAdjustedTileColor(srcPatch[pIdx], srcPatch[pIdx + 1], srcPatch[pIdx + 2], s);

        let tokStr = null;
        if (isCustom) {
          if (gray <= 6) continue;
          tokStr = customTokens[tx % tokenLen];
        } else {
          const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
          if (dIdx === 0) continue;
          tokStr = VISION_CHARS[dIdx];
        }

        const dx = ((tx - tx0) / visCols) * outW;
        const ix0 = Math.max(0, Math.min(outW, Math.round(dx)));
        const ix1 = Math.max(0, Math.min(outW, Math.round(dx + tileW)));
        const cwDst = ix1 - ix0;
        if (cwDst <= 0) continue;

        const sp = getHighResGlyphSprite(tokStr, isCustom ? wideMode : false, s.blackWhite);
        const useMid = tileH < 64 && sp.midAlpha;
        const srcTexW = useMid ? sp.midW : sp.texW;
        const srcTexH = useMid ? sp.midH : sp.texH;
        const srcAlpha = useMid ? sp.midAlpha : sp.hiAlpha;
        const srcCol = useMid ? sp.midColorRgba : sp.hiColorRgba;

        const tokReveal = sp.isEmoji ? revealAlpha : 0.0;
        const tokSilWeight = sp.isEmoji ? silFadeAlpha : 1.0;

        for (let ry = 0; ry < chDst; ry++) {
          const fy = ((iy0 + ry + 0.5 - dy) * invTileH) * srcTexH - 0.5;
          if (fy <= -0.5 || fy >= srcTexH - 0.5) {
            _deepSy0[ry] = -1;
          } else {
            const sy0 = Math.max(0, Math.min(srcTexH - 1, Math.floor(fy)));
            _deepSy0[ry] = sy0;
            _deepSy1[ry] = Math.min(srcTexH - 1, sy0 + 1);
            _deepWy[ry] = Math.max(0.0, Math.min(1.0, fy - sy0));
          }
        }
        for (let rx = 0; rx < cwDst; rx++) {
          const fx = ((ix0 + rx + 0.5 - dx) * invTileW) * srcTexW - 0.5;
          if (fx <= -0.5 || fx >= srcTexW - 0.5) {
            _deepSx0[rx] = -1;
          } else {
            const sx0 = Math.max(0, Math.min(srcTexW - 1, Math.floor(fx)));
            _deepSx0[rx] = sx0;
            _deepSx1[rx] = Math.min(srcTexW - 1, sx0 + 1);
            _deepWx[rx] = Math.max(0.0, Math.min(1.0, fx - sx0));
          }
        }

        const solidCol32 = dst32 ? (0xFF000000 | (cb << 16) | (cg << 8) | cr) : 0;
        if (tokReveal <= 0.002) {
          for (let ry = 0; ry < chDst; ry++) {
            const sy0 = _deepSy0[ry];
            if (sy0 < 0) continue;
            const sy1 = _deepSy1[ry];
            const wy = _deepWy[ry];
            const omWy = 1.0 - wy;
            const row0 = sy0 * srcTexW;
            const row1 = sy1 * srcTexW;
            const dstRow = (iy0 + ry) * outW + ix0;

            for (let rx = 0; rx < cwDst; rx++) {
              const sx0 = _deepSx0[rx];
              if (sx0 < 0) continue;
              const sx1 = _deepSx1[rx];
              const wx = _deepWx[rx];
              const a00 = srcAlpha[row0 + sx0];
              const a10 = srcAlpha[row0 + sx1];
              const a01 = srcAlpha[row1 + sx0];
              const a11 = srcAlpha[row1 + sx1];
              const a = ((a00 + (a10 - a00) * wx) * omWy + (a01 + (a11 - a01) * wx) * wy) * tokSilWeight;
              if (a <= 0.5) continue;
              if (dst32) {
                if (a >= 254.5) {
                  dst32[dstRow + rx] = solidCol32;
                } else {
                  const w = a * (1.0 / 255.0);
                  const rr = (cr * w + 0.5) | 0;
                  const gg = (cg * w + 0.5) | 0;
                  const bb = (cb * w + 0.5) | 0;
                  dst32[dstRow + rx] = 0xFF000000 | (bb << 16) | (gg << 8) | rr;
                }
              } else {
                const di = (dstRow + rx) * 4;
                const w = a * (1.0 / 255.0);
                dst[di] = Math.round(cr * w);
                dst[di + 1] = Math.round(cg * w);
                dst[di + 2] = Math.round(cb * w);
                dst[di + 3] = 255;
              }
            }
          }
        } else {
          for (let ry = 0; ry < chDst; ry++) {
            const sy0 = _deepSy0[ry];
            if (sy0 < 0) continue;
            const sy1 = _deepSy1[ry];
            const wy = _deepWy[ry];
            const omWy = 1.0 - wy;
            const row0 = sy0 * srcTexW;
            const row1 = sy1 * srcTexW;
            const dstRow = (iy0 + ry) * outW + ix0;

            for (let rx = 0; rx < cwDst; rx++) {
              const sx0 = _deepSx0[rx];
              if (sx0 < 0) continue;
              const sx1 = _deepSx1[rx];
              const wx = _deepWx[rx];
              let r1 = 0, g1 = 0, b1 = 0;
              if (tokSilWeight > 0.004) {
                const a00 = srcAlpha[row0 + sx0];
                const a10 = srcAlpha[row0 + sx1];
                const a01 = srcAlpha[row1 + sx0];
                const a11 = srcAlpha[row1 + sx1];
                const a = ((a00 + (a10 - a00) * wx) * omWy + (a01 + (a11 - a01) * wx) * wy) * tokSilWeight;
                if (a > 0.5) {
                  const w = a * (1.0 / 255.0);
                  r1 = cr * w; g1 = cg * w; b1 = cb * w;
                }
              }
              const p00 = (row0 + sx0) * 4;
              const p10 = (row0 + sx1) * 4;
              const p01 = (row1 + sx0) * 4;
              const p11 = (row1 + sx1) * 4;
              const omWx = 1.0 - wx;
              const w00 = omWx * omWy, w10 = wx * omWy, w01 = omWx * wy, w11 = wx * wy;
              const ea = srcCol[p00 + 3] * w00 + srcCol[p10 + 3] * w10 + srcCol[p01 + 3] * w01 + srcCol[p11 + 3] * w11;
              if (ea > 0.5) {
                const er = srcCol[p00] * w00 + srcCol[p10] * w10 + srcCol[p01] * w01 + srcCol[p11] * w11;
                const eg = srcCol[p00 + 1] * w00 + srcCol[p10 + 1] * w10 + srcCol[p01 + 1] * w01 + srcCol[p11 + 1] * w11;
                const eb = srcCol[p00 + 2] * w00 + srcCol[p10 + 2] * w10 + srcCol[p01 + 2] * w01 + srcCol[p11 + 2] * w11;
                const colA = (ea * tokReveal) * (1.0 / 255.0);
                const keep = 1.0 - colA;
                r1 = r1 * keep + er * colA;
                g1 = g1 * keep + eg * colA;
                b1 = b1 * keep + eb * colA;
              }
              const rr = Math.min(255, Math.max(0, Math.round(r1)));
              const gg = Math.min(255, Math.max(0, Math.round(g1)));
              const bb = Math.min(255, Math.max(0, Math.round(b1)));
              if (dst32) {
                dst32[dstRow + rx] = 0xFF000000 | (bb << 16) | (gg << 8) | rr;
              } else {
                const di = (dstRow + rx) * 4;
                dst[di] = rr; dst[di + 1] = gg; dst[di + 2] = bb; dst[di + 3] = 255;
              }
            }
          }
        }
      }
    }
    mctx.putImageData(_deepImgData, 0, 0);
  }

  function renderDirectExtremePixels(fit, fw, fh, dstCanvas = mediaCacheCanvas) {
    const s = state.settings;
    const vw = fw / Math.max(1.0, state.zoom);
    const vh = fh / Math.max(1.0, state.zoom);
    const sx0 = Math.max(0, state.panX);
    const sy0 = Math.max(0, state.panY);
    const sx1 = Math.min(fw, sx0 + vw);
    const sy1 = Math.min(fh, sy0 + vh);

    const ix0 = Math.max(0, Math.floor(sx0));
    const ix1 = Math.min(fw - 1, Math.floor(sx1 - 1e-9));
    const iy0 = Math.max(0, Math.floor(sy0));
    const iy1 = Math.min(fh - 1, Math.floor(sy1 - 1e-9));
    const sw = Math.max(1, ix1 - ix0 + 1);
    const sh = Math.max(1, iy1 - iy0 + 1);

    const rawPatch = rotCanvas.getContext("2d", { willReadFrequently: true }).getImageData(ix0, iy0, sw, sh);
    const procPatch = processPixels(rawPatch).data;

    dstCanvas.width = fit.w;
    dstCanvas.height = fit.h;
    const mctx = dstCanvas.getContext("2d");
    const outImg = mctx.createImageData(fit.w, fit.h);
    const dst = outImg.data;
    const outW = fit.w;
    const outH = fit.h;
    const pxScale = outW / Math.max(1e-6, vw);
    const drawGrid = pxScale >= 6.0;

    for (let iy = iy0; iy <= iy1; iy++) {
      const y0 = Math.max(0, Math.round(((iy - sy0) / vh) * outH));
      const y1 = Math.min(outH, Math.round(((iy + 1 - sy0) / vh) * outH));
      if (y1 <= y0) continue;
      for (let ix = ix0; ix <= ix1; ix++) {
        const x0 = Math.max(0, Math.round(((ix - sx0) / vw) * outW));
        const x1 = Math.min(outW, Math.round(((ix + 1 - sx0) / vw) * outW));
        if (x1 <= x0) continue;
        const si = ((iy - iy0) * sw + (ix - ix0)) * 4;
        const r = procPatch[si], g = procPatch[si + 1], b = procPatch[si + 2];
        const hasB = drawGrid && (x1 - x0) >= 6 && (y1 - y0) >= 6;
        const bdR = Math.round(r * 0.86), bdG = Math.round(g * 0.86), bdB = Math.round(b * 0.86);
        for (let py = y0; py < y1; py++) {
          const rowOff = py * outW * 4;
          const isBot = hasB && py === y1 - 1;
          for (let px = x0; px < x1; px++) {
            const di = rowOff + px * 4;
            if (isBot || (hasB && px === x1 - 1)) {
              dst[di] = bdR; dst[di + 1] = bdG; dst[di + 2] = bdB;
            } else {
              dst[di] = r; dst[di + 1] = g; dst[di + 2] = b;
            }
            dst[di + 3] = 255;
          }
        }
      }
    }
    mctx.putImageData(outImg, 0, 0);
  }

  function rebuildMediaCache(fit, cw, ch, fw, fh) {
    if (state.settings.visionMode && state.zoom >= Z_TEX_RENDER) {
      renderDeepVisionTexture(fit, fw, fh);
      state.mediaCacheDirty = false;
      state.cachedFit = { w: fit.w, h: fit.h };
      state.mediaCacheVersion++;
      return;
    }

    if (!state.settings.visionMode && state.zoom > 1.001 && (fw / state.zoom) < Math.max(4, fit.w / 6)) {
      renderDirectExtremePixels(fit, fw, fh);
      state.mediaCacheDirty = false;
      state.cachedFit = { w: fit.w, h: fit.h };
      state.mediaCacheVersion++;
      return;
    }

    let sx = 0, sy = 0, sw = fw, sh = fh;
    if (state.zoom > 1.001) {
      sw = Math.max(1e-4, fw / state.zoom);
      sh = Math.max(1e-4, fh / state.zoom);
      sx = Math.max(0, Math.min(Math.max(0, fw - sw), state.panX));
      sy = Math.max(0, Math.min(Math.max(0, fh - sh), state.panY));
    }

    const s = state.settings;
    const draggingFast = Boolean(state.activeSlider || !state.isImage || state.zoomAnimating);
    const maxSample = s.visionMode
      ? (draggingFast ? PERF.sampleVisionFast : PERF.sampleVisionStill)
      : (draggingFast ? PERF.sampleDirectFast : PERF.sampleDirectStill);
    const sc = Math.min(1.0, maxSample / Math.max(fit.w, fit.h, 1));
    const procW = Math.max(8, Math.round(fit.w * sc));
    const procH = Math.max(8, Math.round(fit.h * sc));

    const pKey = (state.isImage && !draggingFast)
      ? `${state.rotVersion || 0}:${procW}x${procH}:${sx.toFixed(2)}:${sy.toFixed(2)}:${sw.toFixed(2)}:${sh.toFixed(2)}:${s.blackWhite ? 1 : 0}:${s.brightness}:${s.contrast.toFixed(2)}:${s.sharpness.toFixed(2)}:${s.clarity.toFixed(2)}`
      : "";
    let procData;
    if (pKey && procCache.key === pKey && procCache.data) {
      procData = procCache.data;
    } else {
      ensureCanvasSize(workCanvas, procW, procH);
      workCtx.imageSmoothingEnabled = state.zoom < 4.0;
      workCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, procW, procH);
      const rawData = workCtx.getImageData(0, 0, procW, procH);
      procData = processPixels(rawData, Boolean(pKey));
      if (pKey) {
        procCache.key = pKey;
        procCache.data = procData;
      }
    }

    if (state.analysisDirty && state.tab === "analysis") {
      updateAnalysis(procData);
    }

    ensureCanvasSize(mediaCacheCanvas, fit.w, fit.h);
    mediaCacheCtx.clearRect(0, 0, fit.w, fit.h);

    if (state.settings.visionMode) {
      if (state.introAnim.active) {
        ensureCanvasSize(animOrigCanvas, procW, procH);
        animOrigCtx.putImageData(procData, 0, 0);
        syncAnimVisionCells(procData, fit);
      }
      const visObj = renderVisionSurface(procData, fit.w, fit.h);
      blitVisionCanvasToMediaCache(fit, visObj);
    } else {
      ensureCanvasSize(outCanvas, procW, procH);
      outCtx.putImageData(procData, 0, 0);
      mediaCacheCtx.imageSmoothingEnabled = state.zoom < 4.0;
      mediaCacheCtx.drawImage(outCanvas, 0, 0, procW, procH, 0, 0, fit.w, fit.h);
    }

    state.mediaCacheDirty = false;
    state.cachedFit = { w: fit.w, h: fit.h };
  }

  function renderFrame() {
    if (state.mode !== "workspace" || document.hidden) return false;
    const tStart = performance.now();
    const cw = el.viewerCanvas.width;
    const ch = el.viewerCanvas.height;
    if (cw < 10 || ch < 10) return Boolean(renderQueued || state.lastHighResForce);

    // Update video frame onto origCanvas / rotCanvas cleanly when playing
    let videoAdvanced = false;
    const videoPlaying = !state.isImage && !el.hiddenVideo.paused && !el.hiddenVideo.ended;
    if (!state.isImage && el.hiddenVideo.readyState >= 2) {
      const vt = el.hiddenVideo.currentTime;
      if (vt !== state.lastVideoTime) {
        state.lastVideoTime = vt;
        ensureCanvasSize(origCanvas, state.srcWidth, state.srcHeight);
        origCtx.drawImage(el.hiddenVideo, 0, 0, state.srcWidth, state.srcHeight);
        refreshRotatedCanvas();
        state.mediaCacheDirty = true;
        videoAdvanced = true;
        renderQueued = true;
      }
    }

    // Snappy time-based zoom/pan interpolation (linear in 1/zoom keeps cursor anchor exact)
    const fwNow = rotCanvas.width || state.srcWidth || 1000;
    const zoomEps = Math.max(1e-3, state.targetZoom * 3e-3);
    const panEps = Math.min(0.05, (fwNow / Math.max(1.0, state.targetZoom)) * 2e-3);
    let zoomAnimating =
      Math.abs(state.zoom - state.targetZoom) > zoomEps ||
      Math.abs(state.panX - state.targetPanX) > panEps ||
      Math.abs(state.panY - state.targetPanY) > panEps;

    const wasZoomAnimating = Boolean(state.zoomAnimating);
    if (zoomAnimating) {
      const dtSec = Math.min(0.06, Math.max(0.008, (tStart - (state.lastZoomAnimMs || (tStart - 16))) * 0.001));
      state.lastZoomAnimMs = tStart;
      const zAlpha = Math.min(1.0, 1.0 - Math.exp(-38.0 * dtSec));
      const invCur = 1.0 / Math.max(MIN_ZOOM, state.zoom);
      const invTarget = 1.0 / Math.max(MIN_ZOOM, state.targetZoom);
      const invNext = invCur + (invTarget - invCur) * zAlpha;
      state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 1.0 / Math.max(1e-9, invNext)));
      state.panX += (state.targetPanX - state.panX) * zAlpha;
      state.panY += (state.targetPanY - state.panY) * zAlpha;
      if (
        Math.abs(state.zoom - state.targetZoom) <= zoomEps &&
        Math.abs(state.panX - state.targetPanX) <= panEps &&
        Math.abs(state.panY - state.targetPanY) <= panEps
      ) {
        state.zoom = state.targetZoom;
        state.panX = state.targetPanX;
        state.panY = state.targetPanY;
        zoomAnimating = false;
        state.lastZoomAnimMs = 0;
      }
      state.zoomAnimating = zoomAnimating;
      state.mediaCacheDirty = true;
      renderQueued = true;
      const pctStr = `${Math.round(state.zoom * 100).toLocaleString()}%`;
      if (pctStr !== uiLast.zoomPctStr) {
        el.zoomPct.textContent = pctStr;
        uiLast.zoomPctStr = pctStr;
      }
      if (el.zoomSlider && state.activeSlider !== "zoom") {
        const zv = Math.round(zoomToSliderT(state.zoom) * 1000);
        if (Number(el.zoomSlider.value) !== zv) {
          el.zoomSlider.value = String(zv);
          setSliderFill(el.zoomSlider, zv, 0, 1000);
        }
      }
    } else {
      state.lastZoomAnimMs = 0;
      if (wasZoomAnimating) {
        state.zoomAnimating = false;
        state.lastHighResForce = true;
        state.mediaCacheDirty = true;
        renderQueued = true;
      }
    }

    const needDraw = renderQueued || state.lastHighResForce || videoAdvanced;
    if (!needDraw) return Boolean(videoPlaying || zoomAnimating);

    renderQueued = false;
    state.lastHighResForce = false;

    const fw = rotCanvas.width || state.srcWidth;
    const fh = rotCanvas.height || state.srcHeight;
    if (!fw || !fh) return false;

    const baseFit = getFitRect(fw, fh, cw, ch);
    const fit = state.zoom < 0.999
      ? (() => {
          const dw = Math.max(16, Math.round(baseFit.w * state.zoom));
          const dh = Math.max(16, Math.round(baseFit.h * state.zoom));
          return { x: Math.floor((cw - dw) / 2), y: Math.floor((ch - dh) / 2), w: dw, h: dh };
        })()
      : baseFit;

    const fullRebuildNeeded = state.mediaCacheDirty || !state.cachedFit || state.cachedFit.w !== fit.w || state.cachedFit.h !== fit.h;
    if (fullRebuildNeeded) {
      rebuildMediaCache(fit, cw, ch, fw, fh);
    }

    const vctx = el.viewerCanvas.getContext("2d");
    vctx.clearRect(0, 0, cw, ch);

    if (state.introAnim.active && (state.zoom > 1.05 || !state.settings.visionMode)) {
      state.introAnim.active = false;
    }

    if (state.introAnim.active && state.settings.visionMode) {
      const elapsed = Math.max(0, performance.now() - state.introAnim.startMs);
      if (elapsed >= ANIM_STAGE_5_END) {
        state.introAnim.active = false;
        if (mediaCacheCanvas.width > 0 && mediaCacheCanvas.height > 0) {
          vctx.drawImage(mediaCacheCanvas, 0, 0, mediaCacheCanvas.width, mediaCacheCanvas.height, fit.x, fit.y, fit.w, fit.h);
        }
      } else {
        if (state.introAnim.dirty || state.introAnim.fitKey !== `${fit.x},${fit.y},${fit.w},${fit.h}`) {
          rebuildMediaCache(fit, cw, ch, fw, fh);
        }
        if (elapsed < ANIM_STAGE_1_END) {
          if (animOrigCanvas.width > 0 && animOrigCanvas.height > 0) {
            vctx.imageSmoothingEnabled = true;
            vctx.drawImage(animOrigCanvas, 0, 0, animOrigCanvas.width, animOrigCanvas.height, fit.x, fit.y, fit.w, fit.h);
          }
        } else if (elapsed < ANIM_STAGE_2_END) {
          const t2 = (elapsed - ANIM_STAGE_1_END) / (ANIM_STAGE_2_END - ANIM_STAGE_1_END);
          const origAlpha = Math.max(0, 1.0 - t2 * 1.15);
          if (origAlpha > 0.005 && animOrigCanvas.width > 0 && animOrigCanvas.height > 0) {
            vctx.save();
            vctx.globalAlpha = origAlpha;
            vctx.imageSmoothingEnabled = true;
            vctx.drawImage(animOrigCanvas, 0, 0, animOrigCanvas.width, animOrigCanvas.height, fit.x, fit.y, fit.w, fit.h);
            vctx.restore();
          }
          renderAnimCharacters(vctx, cw, ch, fit, 0, t2);
        } else if (elapsed < ANIM_STAGE_3_END) {
          const t3 = (elapsed - ANIM_STAGE_2_END) / (ANIM_STAGE_3_END - ANIM_STAGE_2_END);
          renderAnimCharacters(vctx, cw, ch, fit, 1, t3);
        } else if (elapsed < ANIM_STAGE_4_END) {
          const t4 = (elapsed - ANIM_STAGE_3_END) / (ANIM_STAGE_4_END - ANIM_STAGE_3_END);
          renderAnimCharacters(vctx, cw, ch, fit, 2, t4);
        } else {
          const t5 = (elapsed - ANIM_STAGE_4_END) / (ANIM_STAGE_5_END - ANIM_STAGE_4_END);
          renderAnimCharacters(vctx, cw, ch, fit, 3, t5);
          if (mediaCacheCanvas.width > 0 && mediaCacheCanvas.height > 0) {
            vctx.save();
            vctx.globalAlpha = Math.min(1, Math.max(0, t5));
            vctx.drawImage(mediaCacheCanvas, 0, 0, mediaCacheCanvas.width, mediaCacheCanvas.height, fit.x, fit.y, fit.w, fit.h);
            vctx.restore();
          }
        }
        renderQueued = true;
      }
    } else if (mediaCacheCanvas.width > 0 && mediaCacheCanvas.height > 0) {
      vctx.drawImage(mediaCacheCanvas, 0, 0, mediaCacheCanvas.width, mediaCacheCanvas.height, fit.x, fit.y, fit.w, fit.h);
    }

    // Subtle adaptive frame-time monitor for thermal protection
    const dt = performance.now() - tStart;
    state.frameEmaMs = state.frameEmaMs * 0.9 + dt * 0.1;
    const settledNeedStillPass = wasZoomAnimating && !zoomAnimating;
    return Boolean(state.introAnim.active || videoPlaying || zoomAnimating || settledNeedStillPass || renderQueued || state.lastHighResForce);
  }

  function renderTick() {
    state.rafId = null;
    if (state.mode !== "workspace" || document.hidden) return;
    if (renderFrame()) {
      state.rafId = requestAnimationFrame(renderTick);
    }
  }

  function startRenderLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    ensureRenderLoop();
  }

  // ---------------- Pointer Pinch-Zoom & Pan + Mouse Wheel ----------------
  const activePointers = new Map();
  let lastSinglePos = null;
  let lastPinchDist = null;

  el.viewerCanvas.addEventListener("pointerdown", e => {
    try { el.viewerCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      lastSinglePos = { x: e.clientX, y: e.clientY };
      lastPinchDist = null;
    } else if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  });

  el.viewerCanvas.addEventListener("pointermove", e => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const dw = rotCanvas.width || state.srcWidth;
    const dh = rotCanvas.height || state.srcHeight;
    if (!dw || !dh) return;

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (lastPinchDist && dist > 1) {
        applyZoomAt(dist / lastPinchDist, midX, midY);
      }
      lastPinchDist = dist;
    } else if (activePointers.size === 1 && lastSinglePos && state.targetZoom > 1.001) {
      const dx = e.clientX - lastSinglePos.x;
      const dy = e.clientY - lastSinglePos.y;
      lastSinglePos = { x: e.clientX, y: e.clientY };
      const rect = el.viewerCanvas.getBoundingClientRect();
      const fit = getFitRect(dw, dh, rect.width, rect.height);
      const vw = dw / Math.max(1, state.targetZoom);
      const vh = dh / Math.max(1, state.targetZoom);
      const [npx, npy] = clampPan(
        state.targetPanX - dx * (vw / Math.max(1, fit.w)),
        state.targetPanY - dy * (vh / Math.max(1, fit.h)),
        state.targetZoom,
        dw,
        dh
      );
      state.targetPanX = npx;
      state.targetPanY = npy;
      requestRender();
    }
  });

  const endPointer = e => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 1) {
      const [remaining] = activePointers.values();
      lastSinglePos = { x: remaining.x, y: remaining.y };
    } else {
      lastSinglePos = null;
    }
  };
  el.viewerCanvas.addEventListener("pointerup", endPointer);
  el.viewerCanvas.addEventListener("pointercancel", endPointer);

  let wheelSettleTimer = null;
  el.viewerCanvas.addEventListener("wheel", e => {
    e.preventDefault();
    const steps = -e.deltaY / 100;
    if (steps !== 0) {
      state.wheelFastUntil = performance.now() + 120;
      applyZoomAt(Math.pow(ZOOM_STEP, Math.max(-3, Math.min(3, steps))), e.clientX, e.clientY, true);
      clearTimeout(wheelSettleTimer);
      wheelSettleTimer = setTimeout(() => {
        state.wheelFastUntil = 0;
        if (state.mode === "workspace") requestRender(true);
      }, 130);
    }
  }, { passive: false });

  // ---------------- Event Wiring ----------------
  buildSlidersUI(el.changesSliders, CHANGES_SLIDERS);
  buildSlidersUI(el.settingsSliders, SETTINGS_SLIDERS);

  const triggerPick = () => {
    el.fileInput.value = "";
    el.fileInput.click();
  };

  el.chooseBtn.addEventListener("click", e => { e.stopPropagation(); triggerPick(); });
  el.dropzone.addEventListener("click", triggerPick);
  el.upReplace.addEventListener("click", triggerPick);
  el.navUpload.addEventListener("click", triggerPick);
  el.mobUpload.addEventListener("click", triggerPick);
  el.upRemove.addEventListener("click", unloadMedia);
  el.wsRemove.addEventListener("click", unloadMedia);
  el.mobRemove.addEventListener("click", unloadMedia);
  if (el.upRotate) {
    el.upRotate.addEventListener("click", () => {
      if (!state.objectUrl || !state.srcWidth || !state.srcHeight) return;
      state.settings.rotationSteps = (state.settings.rotationSteps + 1) % 4;
      refreshRotatedCanvas();
      updateUploadPreviewTransform();
      state.statusText = `Rotated ${state.settings.rotationSteps * 90}°`;
    });
  }
  el.upRun.addEventListener("click", enterWorkspace);

  el.fileInput.addEventListener("change", () => {
    if (el.fileInput.files && el.fileInput.files[0]) handleFile(el.fileInput.files[0]);
  });

  // Drag-and-drop across whole document
  document.addEventListener("dragover", e => {
    e.preventDefault();
    el.dropzone.classList.add("drag-over");
  });
  document.addEventListener("dragleave", () => el.dropzone.classList.remove("drag-over"));
  document.addEventListener("drop", e => {
    e.preventDefault();
    el.dropzone.classList.remove("drag-over");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  document.querySelectorAll(".nav-btn[data-tab]").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll(".mob-nav-btn[data-mob-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetTab = btn.dataset.mobTab;
      if (state.sheetOpen && state.tab === targetTab) {
        state.sheetOpen = false;
        el.controlPanel.classList.remove("sheet-open");
      } else {
        switchTab(targetTab, true);
      }
    });
  });
  el.sheetClose.addEventListener("click", () => {
    state.sheetOpen = false;
    el.controlPanel.classList.remove("sheet-open");
  });

  if (el.chkBW) {
    el.chkBW.addEventListener("change", () => {
      state.settings.blackWhite = el.chkBW.checked;
      state.analysisDirty = true;
      state.statusText = state.settings.blackWhite ? "Black & White: ON" : "Black & White: OFF";
      syncUIState();
      requestRender(true);
    });
  }
  el.chkVision.addEventListener("change", () => {
    state.settings.visionMode = el.chkVision.checked;
    if (state.settings.visionMode && !hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars))) {
      state.settings.visionFontSize = DEFAULTS.visionFontSize;
    }
    state.statusText = `Vision Pixel Engine ${state.settings.visionMode ? "Enabled" : "Disabled"}`;
    syncUIState();
    requestRender(true);
  });

  function applyCustomPixelShape() {
    const raw = el.inputCustomShape ? el.inputCustomShape.value : "";
    const prevHadEmoji = hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars));
    const tokens = parseCustomGlyphTokens(raw);
    const phrase = normalizeCustomPhrase(raw);
    if (!tokens.length || !phrase) {
      state.settings.customPixelChars = "";
      if (el.inputCustomShape) el.inputCustomShape.value = "";
      if (prevHadEmoji) {
        state.settings.visionFontSize = DEFAULTS.visionFontSize;
        if (Math.abs(state.settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01) {
          state.settings.brightness = DEFAULTS.brightness;
          state.analysisDirty = true;
        }
      }
      state.statusText = "Custom Pixel Shape restored to Default";
    } else {
      const hasEm = hasAnyEmojiToken(tokens);
      state.settings.customPixelChars = hasEm ? tokens.join("") : phrase;
      state.settings.visionMode = true;
      if (hasEm) {
        state.settings.visionFontSize = EMOJI_FONT_SIZE;
        state.settings.brightness = EMOJI_AUTO_BRIGHTNESS;
        state.analysisDirty = true;
        state.statusText = `Custom Pixel Shape applied (${EMOJI_FONT_SIZE}pt Emoji, Brightness ${EMOJI_AUTO_BRIGHTNESS}): ${state.settings.customPixelChars}`;
      } else {
        state.settings.visionFontSize = DEFAULTS.visionFontSize;
        if (prevHadEmoji && Math.abs(state.settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01) {
          state.settings.brightness = DEFAULTS.brightness;
          state.analysisDirty = true;
        }
        state.statusText = `Custom Pixel Shape applied (${DEFAULTS.visionFontSize}pt): ${state.settings.customPixelChars}`;
      }
    }
    if (el.inputCustomShape && isMobileLayout()) {
      el.inputCustomShape.blur();
    }
    state.mediaCacheDirty = true;
    syncUIState();
    requestRender(true);
    renderFrame();
  }

  function resetCustomPixelShape() {
    const prevHadEmoji = hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars));
    state.settings.customPixelChars = "";
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    if (prevHadEmoji) {
      state.settings.visionFontSize = DEFAULTS.visionFontSize;
      if (Math.abs(state.settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01) {
        state.settings.brightness = DEFAULTS.brightness;
        state.analysisDirty = true;
      }
    }
    state.mediaCacheDirty = true;
    state.statusText = "Custom Pixel Shape restored to Default";
    syncUIState();
    requestRender(true);
    renderFrame();
  }

  if (el.inputCustomShape) {
    el.inputCustomShape.addEventListener("input", () => syncUIState());
    el.inputCustomShape.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyCustomPixelShape();
      }
    });
  }
  if (el.btnApplyCustomShape) {
    el.btnApplyCustomShape.addEventListener("click", applyCustomPixelShape);
  }
  if (el.btnResetCustomShape) {
    el.btnResetCustomShape.addEventListener("click", resetCustomPixelShape);
  }

  function toggleMaximizeViewport() {
    if (state.mode !== "workspace") return;
    state.isMaximized = !state.isMaximized;
    state.statusText = state.isMaximized ? "Maximized View (Borderless)" : "Restored Workspace";
    syncUIState();
    requestAnimationFrame(() => {
      resizeCanvasToViewport();
      requestRender(true);
      renderFrame(performance.now());
    });
  }

  if (el.btnMaximize) {
    el.btnMaximize.addEventListener("click", toggleMaximizeViewport);
  }

  el.btnRotate.addEventListener("click", () => {
    state.settings.rotationSteps = (state.settings.rotationSteps + 1) % 4;
    refreshRotatedCanvas();
    resetZoom(true);
    state.analysisDirty = true;
    state.statusText = `Rotated ${state.settings.rotationSteps * 90}°`;
    syncUIState();
    requestRender(true);
  });

  el.btnResetChanges.addEventListener("click", () => {
    state.settings.blackWhite = DEFAULTS.blackWhite;
    state.settings.rotationSteps = 0;
    for (const s of CHANGES_SLIDERS) state.settings[s.key] = DEFAULTS[s.key];
    refreshRotatedCanvas();
    resetZoom(true);
    state.analysisDirty = true;
    state.statusText = "Changes reset to default";
    syncUIState();
    requestRender(true);
  });

  el.btnAutoClarity.addEventListener("click", () => {
    state.settings.contrast = 1.24;
    state.settings.brightness = 8.0;
    state.settings.sharpness = 0.90;
    state.settings.clarity = 1.35;
    state.analysisDirty = true;
    state.statusText = "Auto Clarity Preset applied";
    syncUIState();
    requestRender(true);
    renderFrame();
  });

  if (el.btnResetAutoClarity) {
    el.btnResetAutoClarity.addEventListener("click", () => {
      state.settings.contrast = DEFAULTS.contrast;
      state.settings.brightness = DEFAULTS.brightness;
      state.settings.sharpness = DEFAULTS.sharpness;
      state.settings.clarity = DEFAULTS.clarity;
      state.analysisDirty = true;
      state.statusText = "Auto Clarity reset to default";
      syncUIState();
      requestRender(true);
      renderFrame();
    });
  }

  let isExportingMedia = false;

  function renderHQCanvasFromRotated(srcCanvas, targetCanvas, maxSide = 2560) {
    const fw = srcCanvas.width || state.srcWidth;
    const fh = srcCanvas.height || state.srcHeight;
    if (!fw || !fh) return;

    const targetMax = (state.zoom > 1.001 || state.settings.visionMode)
      ? Math.min(3840, Math.max(fw, fh, maxSide))
      : Math.min(maxSide, Math.max(fw, fh));
    const sc = targetMax / Math.max(1, fw, fh);
    const ew = Math.max(8, Math.round(fw * sc));
    const eh = Math.max(8, Math.round(fh * sc));

    if (state.settings.visionMode && state.zoom >= Z_TEX_RENDER) {
      const dprNow = Math.max(1, state.dpr || 1);
      const refW = (state.cachedFit && state.cachedFit.w > 16) ? Math.round(state.cachedFit.w / dprNow) : Math.max(320, Math.round(ew * 0.45));
      renderDeepVisionTexture({ x: 0, y: 0, w: ew, h: eh }, fw, fh, targetCanvas, refW);
      return;
    }

    if (!state.settings.visionMode && state.zoom > 1.001 && (fw / state.zoom) < Math.max(4, ew / 6)) {
      renderDirectExtremePixels({ x: 0, y: 0, w: ew, h: eh }, fw, fh, targetCanvas);
      return;
    }

    let sx = 0, sy = 0, sw = fw, sh = fh;
    if (state.zoom > 1.001) {
      sw = Math.max(1e-4, fw / state.zoom);
      sh = Math.max(1e-4, fh / state.zoom);
      sx = Math.max(0, Math.min(Math.max(0, fw - sw), state.panX));
      sy = Math.max(0, Math.min(Math.max(0, fh - sh), state.panY));
    }

    workCanvas.width = ew;
    workCanvas.height = eh;
    const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
    wctx.imageSmoothingEnabled = state.zoom < 4.0;
    wctx.imageSmoothingQuality = "high";
    wctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, ew, eh);
    const procData = processPixels(wctx.getImageData(0, 0, ew, eh));

    if (state.settings.visionMode) {
      const dprNow = Math.max(1, state.dpr || 1);
      const refW = (state.cachedFit && state.cachedFit.w > 16) ? Math.round(state.cachedFit.w / dprNow) : Math.max(320, Math.round(ew * 0.45));
      const specLive = computeVisionGridSpec(refW, Math.max(100, Math.round(refW * (eh / Math.max(1, ew)))), state.settings.visionFontSize, state.settings.visionCols, state.zoom, state.settings.customPixelChars);
      const { canvas: vis, outW, outH } = renderVisionSurface(
        procData, ew, eh, null, specLive.cols
      );
      targetCanvas.width = ew;
      targetCanvas.height = eh;
      const tctx = targetCanvas.getContext("2d");
      tctx.fillStyle = "#000000";
      tctx.fillRect(0, 0, ew, eh);
      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = "high";
      tctx.drawImage(vis, 0, 0, outW, outH, 0, 0, ew, eh);
    } else {
      targetCanvas.width = ew;
      targetCanvas.height = eh;
      targetCanvas.getContext("2d").putImageData(procData, 0, 0);
    }
  }

  function triggerBlobDownload(blob, filename) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function setSaveBusy(busy) {
    isExportingMedia = busy;
    if (el.btnExportMedia) el.btnExportMedia.disabled = busy;
    if (el.exportLabel) el.exportLabel.textContent = busy ? "Preparing Snapshot..." : "Download Snapshot PNG";
  }

  function saveHighQualityMedia() {
    if (!state.isImage || isExportingMedia || !state.srcWidth || !state.srcHeight) return;
    const base = sanitizeDownloadBase(state.filename);

    setSaveBusy(true);
    const hqCanvas = document.createElement("canvas");
    renderHQCanvasFromRotated(rotCanvas, hqCanvas, state.settings.visionMode ? 1920 : 3840);
    hqCanvas.toBlob(blob => {
      setSaveBusy(false);
      if (!blob) {
        showToast("Failed to download snapshot PNG.", "error");
        return;
      }
      const dlName = `${base}_snapshot.png`;
      triggerBlobDownload(blob, dlName);
      state.statusText = `Downloaded Snapshot PNG (${hqCanvas.width}x${hqCanvas.height}): ${dlName}`;
      showToast(`Downloaded Snapshot PNG: ${dlName}`, "success");
      syncUIState();
    }, "image/png", 1.0);
  }

  el.btnExportMedia.addEventListener("click", saveHighQualityMedia);

  el.btnResetTools.addEventListener("click", () => {
    const prevHadEmoji = hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars));
    state.settings.visionMode = DEFAULTS.visionMode;
    state.settings.customPixelChars = DEFAULTS.customPixelChars;
    if (prevHadEmoji) {
      state.settings.visionFontSize = DEFAULTS.visionFontSize;
      if (Math.abs(state.settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01) {
        state.settings.brightness = DEFAULTS.brightness;
        state.analysisDirty = true;
      }
    }
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    state.mediaCacheDirty = true;
    state.statusText = "Processing tools reset to default";
    syncUIState();
    requestRender(true);
  });

  el.btnResetSettings.addEventListener("click", () => {
    for (const s of SETTINGS_SLIDERS) state.settings[s.key] = DEFAULTS[s.key];
    state.statusText = "Engine settings reset to default";
    syncUIState();
    requestRender(true);
  });

  el.wsResetAll.addEventListener("click", resetAllSettings);
  el.mobReset.addEventListener("click", resetAllSettings);

  // Precise 1% click zoom + smooth continuous hold-to-zoom for Plus (+) & Minus (-) buttons
  function stepZoomExactPct(deltaPct) {
    const curPct = Math.round(state.targetZoom * 100);
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (curPct + deltaPct) / 100));
    setZoomCentered(nextZoom, true);
  }

  function wireZoomHoldButton(btn, dirSign) {
    let holdDelayTimer = null;
    let holdInterval = null;
    let suppressNextClick = false;
    let holdLastMs = 0;

    const stopHold = () => {
      if (holdDelayTimer) { clearTimeout(holdDelayTimer); holdDelayTimer = null; }
      if (holdInterval) { clearInterval(holdInterval); holdInterval = null; }
    };

    btn.addEventListener("pointerdown", e => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      stopHold();
      suppressNextClick = true;
      stepZoomExactPct(dirSign);
      holdLastMs = performance.now();
      holdDelayTimer = setTimeout(() => {
        holdLastMs = performance.now();
        holdInterval = setInterval(() => {
          const now = performance.now();
          const dt = Math.min(0.08, Math.max(0.01, (now - holdLastMs) * 0.001));
          holdLastMs = now;
          const mult = Math.exp(dirSign * 1.15 * dt);
          const minDelta = dirSign * 0.01;
          const nextZ = dirSign > 0
            ? Math.max(state.targetZoom + minDelta, state.targetZoom * mult)
            : Math.min(state.targetZoom + minDelta, state.targetZoom * mult);
          setZoomCentered(nextZ, true);
        }, 30);
      }, 260);
    });

    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) {
      btn.addEventListener(ev, stopHold);
    }
    window.addEventListener("pointerup", stopHold);
    window.addEventListener("pointercancel", stopHold);
    window.addEventListener("blur", stopHold);

    btn.addEventListener("click", () => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      stepZoomExactPct(dirSign);
    });
  }

  wireZoomHoldButton(el.zoomOut, -1);
  wireZoomHoldButton(el.zoomIn, 1);
  if (el.zoomSlider) {
    el.zoomSlider.addEventListener("input", () => {
      state.activeSlider = "zoom";
      setSliderFill(el.zoomSlider, el.zoomSlider.value, 0, 1000);
      setZoomCentered(sliderTToZoom(Number(el.zoomSlider.value) / 1000), true);
    });
    const finishZoomSlide = () => {
      if (state.activeSlider === "zoom") state.activeSlider = null;
      requestRender(true);
    };
    el.zoomSlider.addEventListener("pointerup", finishZoomSlide);
    el.zoomSlider.addEventListener("change", finishZoomSlide);
  }
  el.zoomFit.addEventListener("click", () => resetZoom(false));
  el.zoom100.addEventListener("click", zoomTo100);

  function toggleVideoPlayPause() {
    if (state.isImage || state.mode !== "workspace") return;
    if (el.hiddenVideo.paused || el.hiddenVideo.ended) {
      state.videoUserPaused = false;
      el.hiddenVideo.playbackRate = state.settings.speed;
      el.hiddenVideo.play().catch(() => {});
      state.statusText = `Video Resumed (${state.settings.speed === 1 ? "1x" : `${state.settings.speed}x`})`;
    } else {
      state.videoUserPaused = true;
      el.hiddenVideo.pause();
      state.statusText = "Video Paused";
    }
    syncPlaybackButton();
    syncUIState();
  }

  if (el.playPauseBtn) {
    el.playPauseBtn.addEventListener("click", toggleVideoPlayPause);
  }
  for (const evName of ["loadeddata", "seeked", "play", "playing", "pause", "ended"]) {
    el.hiddenVideo.addEventListener(evName, () => {
      if (evName === "play" || evName === "playing") {
        el.hiddenVideo.playbackRate = state.settings.speed;
        ensureRenderLoop();
      }
      if ((evName === "loadeddata" || evName === "seeked") && !state.isImage && el.hiddenVideo.readyState >= 2 && state.srcWidth > 0) {
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(el.hiddenVideo, 0, 0, state.srcWidth, state.srcHeight);
        refreshRotatedCanvas();
        state.lastVideoTime = el.hiddenVideo.currentTime;
        state.mediaCacheDirty = true;
        requestRender(true);
      }
      syncPlaybackButton();
    });
  }

  // Pause rendering & video cleanly when tab goes inactive (thermal & battery optimization)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = null;
      }
      if (!state.isImage && !el.hiddenVideo.paused) {
        state.wasPlayingBeforeHidden = true;
        el.hiddenVideo.pause();
      } else {
        state.wasPlayingBeforeHidden = false;
      }
    } else if (state.mode === "workspace") {
      PERF = getPerfProfile();
      if (!state.isImage && state.wasPlayingBeforeHidden && !state.videoUserPaused) {
        el.hiddenVideo.play().catch(() => {});
      }
      state.mediaCacheDirty = true;
      requestRender(true);
      startRenderLoop();
    }
  });

  window.addEventListener("resize", () => {
    PERF = getPerfProfile();
    if (state.mode === "upload" && state.objectUrl) {
      updateUploadPreviewTransform();
    } else if (state.mode === "workspace") {
      resizeCanvasToViewport();
      requestRender(true);
    }
  });

  window.addEventListener("keydown", e => {
    if (state.mode !== "workspace") return;
    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    if (activeTag === "INPUT" || activeTag === "TEXTAREA") {
      if (e.key === "Escape") document.activeElement.blur();
      return;
    }
    if (e.key === "Escape" && state.isMaximized) toggleMaximizeViewport();
    else if (e.key === "0" || e.key.toLowerCase() === "f") resetZoom(false);
    else if (e.key === "1") zoomTo100();
    else if (e.key.toLowerCase() === "r") resetAllSettings();
    else if (e.code === "Space" && !state.isImage && e.target.tagName !== "INPUT" && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      toggleVideoPlayPause();
    }
  });

  syncUIState();
})();
