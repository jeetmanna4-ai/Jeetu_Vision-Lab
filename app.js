/* Jeetu Vision Lab — Responsive Mobile & Laptop Engine */
(() => {
  "use strict";

  const TARGET_VIDEO_FPS = 160;
  const VISION_CHARS = " .:-=+*#%@";
  const EMOJI_FONT_SIZE = -6;
  const DEFAULT_ZOOM = 1.00;
  const MIN_ZOOM = 1.00;
  const MAX_ZOOM = 5000.0;
  const Z_TEX_START = 64.0;
  const ZOOM_STEP = 1.22;
  const ZOOM_LOG_RATIO = Math.log(MAX_ZOOM / MIN_ZOOM);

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
        flashStepMs: 48,
        sampleVisionFast: 240,
        sampleVisionStill: 340,
        sampleDirectFast: 520,
        sampleDirectStill: 860,
      };
    }
    if (tier === "high") {
      return {
        tier,
        flashStepMs: 32,
        sampleVisionFast: 360,
        sampleVisionStill: 520,
        sampleDirectFast: 680,
        sampleDirectStill: 1080,
      };
    }
    return {
      tier,
      flashStepMs: 36,
      sampleVisionFast: 300,
      sampleVisionStill: 440,
      sampleDirectFast: 600,
      sampleDirectStill: 960,
    };
  }

  let PERF = getPerfProfile();

  const DEFAULTS = {
    grayscale: false,
    speed: 1.0,
    brightness: 0.0,
    contrast: 1.0,
    sharpness: 0.20,
    clarity: 0.20,
    rotationSteps: 0,
    visionMode: true,
    customPixelChars: "",
    flashEnabled: false,
    flashIntensity: 1.00,
    flashBrightness: 0.70,
    flashDuration: 1.00,
    flashSpeed: 1.00,
    flashFrequency: 1.00,
    flashSpread: 1.00,
    flashOpacity: 0.85,
    visionCols: 120,
    visionFontSize: 6,
    brightnessBoost: 1.25,
    colorGamma: 0.82,
    saturationBoost: 1.12,
  };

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

  const FLASH_SLIDERS = [
    { key: "flashIntensity", label: "Flash Intensity", min: 0.0, max: 2.5, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
    { key: "flashBrightness", label: "Flash Brightness", min: 0.0, max: 1.5, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
    { key: "flashDuration", label: "Flash Duration", min: 0.2, max: 3.0, step: 0.05, fmt: v => `${v.toFixed(2)}s` },
    { key: "flashSpeed", label: "Flash Speed", min: 0.2, max: 3.5, step: 0.05, fmt: v => `${v.toFixed(2)}x` },
    { key: "flashFrequency", label: "Flash Frequency", min: 0.2, max: 3.0, step: 0.05, fmt: v => `${v.toFixed(2)}x` },
    { key: "flashSpread", label: "Flash Spread", min: 0.25, max: 3.0, step: 0.05, fmt: v => `${v.toFixed(2)}x` },
    { key: "flashOpacity", label: "Flash Opacity", min: 0.05, max: 1.0, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
  ];

  const SETTINGS_SLIDERS = [
    { key: "visionCols", label: "Vision Grid Columns", min: 40, max: 200, step: 1, fmt: v => `${Math.round(v)}` },
    { key: "visionFontSize", label: "Vision Font Size", min: -10, max: 18, step: 1, fmt: v => `${Math.round(v)}pt` },
    { key: "brightnessBoost", label: "Vision Color Boost", min: 0.6, max: 2.0, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
    { key: "colorGamma", label: "Vision Gamma", min: 0.4, max: 1.4, step: 0.01, fmt: v => `${v.toFixed(2)}` },
    { key: "saturationBoost", label: "Vision Saturation", min: 0.4, max: 1.8, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
  ];

  const ALL_SLIDER_SPECS = [...CHANGES_SLIDERS, ...FLASH_SLIDERS, ...SETTINGS_SLIDERS];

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
    lastFlashMs: 0,
    frameEmaMs: 8.0,
  };

  // Offscreen canvases for fast proxy processing & Vision engine
  const origCanvas = document.createElement("canvas");
  const rotCanvas = document.createElement("canvas");
  const workCanvas = document.createElement("canvas");
  const outCanvas = document.createElement("canvas");
  const visionCanvas = document.createElement("canvas");
  const mediaCacheCanvas = document.createElement("canvas");
  const glyphAtlasCache = new Map();
  const visionFlashCache = {
    key: "",
    cols: 0,
    rows: 0,
    cw: 0,
    ch: 0,
    outW: 0,
    outH: 0,
    masks: null,
    charIdx: null,
    baseRGB: null,
    basePixels: null,
    outPixels: null,
    isColor: true,
  };

  // DOM Refs
  const el = {
    fileInput: document.getElementById("file-input"),
    uploadScreen: document.getElementById("upload-screen"),
    workspaceScreen: document.getElementById("workspace-screen"),
    dropzone: document.getElementById("upload-dropzone"),
    chooseBtn: document.getElementById("btn-choose-file"),
    previewWrap: document.getElementById("upload-preview-wrap"),
    previewImg: document.getElementById("preview-img"),
    previewVid: document.getElementById("preview-video"),
    previewMeta: document.getElementById("preview-meta"),
    upRemove: document.getElementById("btn-up-remove"),
    upReplace: document.getElementById("btn-up-replace"),
    upRun: document.getElementById("btn-up-run"),
    wsKind: document.getElementById("ws-kind-badge"),
    wsFilename: document.getElementById("ws-filename"),
    topSave: document.getElementById("btn-top-save"),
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
    chkGray: document.getElementById("chk-grayscale"),
    chkVision: document.getElementById("chk-vision"),
    chkFlash: document.getElementById("chk-flash"),
    btnMaximize: document.getElementById("btn-maximize"),
    inputCustomShape: document.getElementById("input-custom-shape"),
    customShapeBadge: document.getElementById("custom-shape-badge"),
    btnApplyCustomShape: document.getElementById("btn-apply-custom-shape"),
    btnResetCustomShape: document.getElementById("btn-reset-custom-shape"),
    changesSliders: document.getElementById("changes-sliders"),
    flashSliders: document.getElementById("flash-sliders"),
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
    exportProgWrap: document.getElementById("export-progress-wrap"),
    exportProgLabel: document.getElementById("export-progress-label"),
    exportProgPct: document.getElementById("export-progress-pct"),
    exportProgFill: document.getElementById("export-progress-fill"),
    exportCancelBtn: document.getElementById("btn-export-cancel"),
    hiddenVideo: document.getElementById("hidden-video"),
  };

  let activeExportCancel = null;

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
      state.settings.grayscale !== DEFAULTS.grayscale ||
      state.settings.rotationSteps % 4 !== 0 ||
      CHANGES_SLIDERS.some(s => sliderIsModified(s.key))
    );
  }

  function hasToolsModified() {
    return (
      state.settings.visionMode !== DEFAULTS.visionMode ||
      state.settings.flashEnabled !== DEFAULTS.flashEnabled ||
      state.settings.customPixelChars !== DEFAULTS.customPixelChars ||
      FLASH_SLIDERS.some(s => sliderIsModified(s.key))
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
    return hasChangesModified() || hasToolsModified() || hasSettingsModified() || Math.abs(state.zoom - DEFAULT_ZOOM) > 0.005;
  }

  function setSliderFill(inp, val, min, max) {
    if (!inp) return;
    const span = Math.max(1e-6, Number(max) - Number(min));
    const pct = Math.max(0, Math.min(100, ((Number(val) - Number(min)) / span) * 100));
    inp.style.setProperty("--range-pct", `${pct.toFixed(2)}%`);
  }

  function buildSlidersUI(container, specs) {
    container.innerHTML = "";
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
        syncUIState();
        if (s.key.startsWith("flash")) {
          if (state.settings.flashEnabled) renderQueued = true;
          else requestRender();
        } else {
          requestRender();
        }
      });
      const finishDrag = () => {
        state.activeSlider = null;
        if (s.key === "speed") return;
        if (s.key.startsWith("flash")) {
          if (state.settings.flashEnabled) renderQueued = true;
        } else {
          requestRender(true);
        }
      };
      input.addEventListener("pointerup", finishDrag);
      input.addEventListener("change", finishDrag);

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "mini-reset-btn";
      resetBtn.id = `reset-${s.key}`;
      resetBtn.title = `Reset ${s.label} to default`;
      resetBtn.innerHTML = '<svg><use href="#icon-reset"/></svg>';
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
        if (s.key.startsWith("flash")) {
          state.statusText = `Reset ${s.label} to default`;
          syncUIState();
          if (state.settings.flashEnabled) renderQueued = true;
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

  function syncUIState() {
    el.chkGray.checked = state.settings.grayscale;
    el.chkVision.checked = state.settings.visionMode;
    if (el.chkFlash) el.chkFlash.checked = state.settings.flashEnabled;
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
    if (el.customShapeBadge) {
      const activeShape = state.settings.customPixelChars;
      el.customShapeBadge.textContent = activeShape ? activeShape : "Default";
      el.customShapeBadge.classList.toggle("custom-active", Boolean(activeShape));
    }
    if (el.btnResetCustomShape) {
      const typed = el.inputCustomShape ? el.inputCustomShape.value.trim() : "";
      el.btnResetCustomShape.disabled = !state.settings.customPixelChars && !typed;
    }
    syncPlaybackButton();

    for (const s of ALL_SLIDER_SPECS) {
      const wrap = document.getElementById(`slider-wrap-${s.key}`);
      const lbl = document.getElementById(`lbl-${s.key}`);
      const inp = document.getElementById(`slider-${s.key}`);
      const val = document.getElementById(`val-${s.key}`);
      const rbtn = document.getElementById(`reset-${s.key}`);
      const isDisabled = Boolean(s.videoOnly && state.isImage);
      if (isDisabled) state.settings[s.key] = DEFAULTS[s.key];
      if (wrap) wrap.classList.toggle("slider-disabled", isDisabled);
      if (lbl) lbl.textContent = isDisabled ? `${s.label} (Video Only)` : s.label;
      if (inp) {
        inp.disabled = isDisabled;
        if (Number(inp.value) !== Number(state.settings[s.key])) {
          inp.value = state.settings[s.key];
        }
        setSliderFill(inp, state.settings[s.key], s.min, s.max);
      }
      if (val) val.textContent = s.fmt(state.settings[s.key]);
      if (rbtn) {
        rbtn.disabled = isDisabled;
        rbtn.classList.toggle("modified", !isDisabled && sliderIsModified(s.key));
      }
    }
    if (!state.isImage && el.hiddenVideo) {
      el.hiddenVideo.playbackRate = state.settings.speed;
    }

    el.btnResetChanges.disabled = !(hasChangesModified() || Math.abs(state.zoom - DEFAULT_ZOOM) > 0.005);
    if (el.btnResetAutoClarity) el.btnResetAutoClarity.disabled = !isAutoClarityModified();
    el.btnResetTools.disabled = !hasToolsModified();
    el.btnResetSettings.disabled = !hasSettingsModified();
    el.wsResetAll.disabled = !hasAnyActiveChange();
    el.mobReset.disabled = !hasAnyActiveChange();
    if (el.zoomOut) el.zoomOut.disabled = state.targetZoom <= MIN_ZOOM + 1e-4;
    el.zoomPct.textContent = `${Math.round(state.zoom * 100).toLocaleString()}%`;
    if (el.zoomSlider && state.activeSlider !== "zoom") {
      const zv = Math.round(zoomToSliderT(state.targetZoom) * 1000);
      el.zoomSlider.value = String(zv);
      setSliderFill(el.zoomSlider, zv, 0, 1000);
    }
    el.statusText.textContent = state.statusText;
    if (el.topSave && !el.topSave.disabled) {
      const sp = el.topSave.querySelector("span");
      if (sp) sp.textContent = state.isImage ? "Save Image" : "Save Video";
    }
    el.exportLabel.textContent = state.isImage ? "Download Snapshot PNG" : "Save High Quality Video (.MP4)";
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
  function refreshRotatedCanvas() {
    if (!state.srcWidth || !state.srcHeight) return;
    const steps = ((state.settings.rotationSteps % 4) + 4) % 4;
    const sw = state.srcWidth;
    const sh = state.srcHeight;
    const dw = steps % 2 === 1 ? sh : sw;
    const dh = steps % 2 === 1 ? sw : sh;
    rotCanvas.width = dw;
    rotCanvas.height = dh;
    const ctx = rotCanvas.getContext("2d", { willReadFrequently: true });
    ctx.save();
    ctx.clearRect(0, 0, dw, dh);
    ctx.translate(dw / 2, dh / 2);
    ctx.rotate((steps * Math.PI) / 2);
    ctx.drawImage(origCanvas, -sw / 2, -sh / 2);
    ctx.restore();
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
    const name = file.name || "MEDIA_FILE";
    const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
    const isImg = file.type.startsWith("image/") || [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"].includes(ext);
    const isVid = file.type.startsWith("video/") || [".mp4", ".mov", ".avi", ".mkv", ".webm", ".m4v"].includes(ext);

    if (!isImg && !isVid) {
      showToast("Unsupported format. Please select PNG, JPG, WEBP, MP4, AVI, or MOV.");
      return;
    }

    cleanupMediaUrls();
    state.filename = name.toUpperCase();
    state.objectUrl = URL.createObjectURL(file);
    state.settings = { ...DEFAULTS };
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    state.isImage = isImg;

    if (isImg) {
      const img = new Image();
      img.onload = () => {
        state.srcWidth = img.naturalWidth;
        state.srcHeight = img.naturalHeight;
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(img, 0, 0);
        refreshRotatedCanvas();

        el.previewImg.src = state.objectUrl;
        el.previewImg.classList.remove("hidden");
        el.previewVid.classList.add("hidden");
        el.previewVid.removeAttribute("src");
        el.dropzone.classList.add("hidden");
        el.previewWrap.classList.remove("hidden");
        el.previewMeta.textContent = `${state.filename}  (${state.srcWidth}x${state.srcHeight})  —  IMAGE`;
        state.statusText = `LOADED IMAGE: ${state.filename}`;
        if (state.mode === "workspace") enterWorkspace();
      };
      img.onerror = () => showToast("Failed to decode the selected image.");
      img.src = state.objectUrl;
    } else {
      el.previewVid.src = state.objectUrl;
      el.previewVid.onloadedmetadata = () => {
        state.srcWidth = el.previewVid.videoWidth || 640;
        state.srcHeight = el.previewVid.videoHeight || 360;
        el.previewVid.classList.remove("hidden");
        el.previewImg.classList.add("hidden");
        el.previewImg.removeAttribute("src");
        el.dropzone.classList.add("hidden");
        el.previewWrap.classList.remove("hidden");
        el.previewMeta.textContent = `${state.filename}  (${state.srcWidth}x${state.srcHeight})  —  VIDEO • ${TARGET_VIDEO_FPS} FPS TARGET`;
        el.previewVid.playbackRate = DEFAULTS.speed;
        el.previewVid.play().catch(() => {});
        state.statusText = `LOADED VIDEO (1x • ${TARGET_VIDEO_FPS} FPS): ${state.filename}`;
        if (state.mode === "workspace") enterWorkspace();
      };
      el.previewVid.onerror = () => showToast("Unsupported or unreadable video file in this browser.");
    }
  }

  function cleanupMediaUrls() {
    el.hiddenVideo.pause();
    el.hiddenVideo.removeAttribute("src");
    el.previewVid.pause();
    el.previewVid.removeAttribute("src");
    state.videoUserPaused = false;
    state.wasPlayingBeforeHidden = false;
    state.lastFlashMs = 0;
    state.mediaCacheDirty = true;
    visionFlashCache.key = "";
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
    visionFlashCache.key = "";

    if (!state.isImage && state.objectUrl) {
      el.hiddenVideo.src = state.objectUrl;
      el.hiddenVideo.loop = true;
      el.hiddenVideo.muted = true;
      el.hiddenVideo.playbackRate = DEFAULTS.speed;
      if (el.previewVid.readyState >= 2 && el.previewVid.videoWidth > 0) {
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(el.previewVid, 0, 0, state.srcWidth, state.srcHeight);
        refreshRotatedCanvas();
      } else {
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        refreshRotatedCanvas();
      }
      el.hiddenVideo.play().catch(() => {});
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

  function applyZoomAt(factor, clientX, clientY) {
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
    state.mediaCacheDirty = true;
    syncUIState();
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
  }

  // ---------------- Pixel Processing & Vision Engine ----------------
  function processPixels(srcImageData) {
    const { data, width, height } = srcImageData;
    const s = state.settings;
    if (
      !s.grayscale &&
      Math.abs(s.brightness) < 0.5 &&
      Math.abs(s.contrast - 1.0) < 0.01 &&
      s.sharpness < 0.01 &&
      s.clarity < 0.01
    ) {
      return srcImageData;
    }

    const out = new Uint8ClampedArray(data.length);
    const len = data.length;
    const bri = s.brightness;
    const con = s.contrast;
    const clarBoost = s.clarity * 0.22;

    // 1. Grayscale + Contrast + Brightness + Adaptive Clarity S-curve (direct 100% pass)
    for (let i = 0; i < len; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      if (s.grayscale) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = l;
      }

      let nr = (r - 128) * con + 128 + bri;
      let ng = (g - 128) * con + 128 + bri;
      let nb = (b - 128) * con + 128 + bri;

      if (clarBoost > 0.002) {
        const lum = (0.299 * nr + 0.587 * ng + 0.114 * nb) / 255.0;
        const clampedL = Math.max(0, Math.min(1, lum));
        const sCurve = clampedL + clarBoost * Math.sin(Math.PI * clampedL * 2 - Math.PI) * 0.28;
        const delta = (sCurve - lum) * 195.0;
        nr += delta;
        ng += delta;
        nb += delta;
      }

      out[i] = nr < 0 ? 0 : nr > 255 ? 255 : nr;
      out[i + 1] = ng < 0 ? 0 : ng > 255 ? 255 : ng;
      out[i + 2] = nb < 0 ? 0 : nb > 255 ? 255 : nb;
      out[i + 3] = 255;
    }

    // 2. Fast Unsharp Clarity / Sharpness Detail Pass
    const sharpAmt = Math.min(1.6, s.sharpness * 0.55 + s.clarity * 0.30);
    if (sharpAmt > 0.04 && width > 4 && height > 4) {
      const sharpOut = new Uint8ClampedArray(out);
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
        }
      }
      return new ImageData(sharpOut, width, height);
    }

    return new ImageData(out, width, height);
  }

  function boostRGB(r, g, b, bBoost, gamma, satBoost) {
    let rf = r / 255, gf = g / 255, bf = b / 255;
    const maxc = Math.max(rf, gf, bf);
    const minc = Math.min(rf, gf, bf);
    const delta = maxc - minc;
    const valNew = Math.min(1.0, Math.pow(Math.max(0.0001, maxc), gamma) * bBoost);
    if (maxc <= 0.0001) return [0, 0, 0];
    const satScale = satBoost;
    // Scale RGB relative to luminance preserving hues cleanly
    const l = maxc;
    const dr = (rf - l) * satScale + l;
    const dg = (gf - l) * satScale + l;
    const db = (bf - l) * satScale + l;
    const mult = valNew / Math.max(0.0001, maxc);
    return [
      Math.max(0, Math.min(255, Math.round(dr * mult * 255))),
      Math.max(0, Math.min(255, Math.round(dg * mult * 255))),
      Math.max(0, Math.min(255, Math.round(db * mult * 255))),
    ];
  }

  function parseCustomGlyphTokens(raw) {
    const clean = String(raw || "").trim();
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

  function getHighResGlyphSprite(tok, wideMode, grayscale = false) {
    const cacheKey = `${wideMode ? 1 : 0}:${grayscale ? 1 : 0}:${tok}`;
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
      const mctx = hiMaskCanvas.getContext("2d");
      const mImg = mctx.createImageData(texW, texH);
      const md = mImg.data;
      const hasDarkInterior = (maxLum > 85 && minLum < 45);
      for (let p = 0; p < texW * texH; p++) {
        const p4 = p * 4;
        const a = sd[p4 + 3];
        if (grayscale && a > 0) {
          const l = Math.round(0.299 * sd[p4] + 0.587 * sd[p4 + 1] + 0.114 * sd[p4 + 2]);
          sd[p4] = sd[p4 + 1] = sd[p4 + 2] = l;
        }
        md[p4] = 255;
        md[p4 + 1] = 255;
        md[p4 + 2] = 255;
        if (a === 0) {
          md[p4 + 3] = 0;
        } else if (hasDarkInterior) {
          const lum = 0.299 * sd[p4] + 0.587 * sd[p4 + 1] + 0.114 * sd[p4 + 2];
          md[p4 + 3] = Math.min(255, Math.round(a * (0.32 + 0.68 * Math.min(1, lum / Math.max(1, maxLum)))));
        } else {
          md[p4 + 3] = a;
        }
      }
      if (grayscale) cctx.putImageData(srcImg, 0, 0);
      mctx.putImageData(mImg, 0, 0);
    }

    const sp = { texW, texH, isEmoji: isColorTex, hiColorCanvas, hiMaskCanvas };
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

  function getGlyphAtlas(fontSize, customTokens = null) {
    const hasCustom = Boolean(customTokens && customTokens.length > 0);
    const wideMode = hasCustom ? hasWideOrEmojiToken(customTokens) : false;

    if (!hasCustom) {
      const effSize = Math.max(1.5, Number(fontSize));
      const useHiDownsample = effSize < 5.0;
      const cacheKey = useHiDownsample
        ? `default_sm:${Math.round(effSize * 10)}`
        : `default:${Math.round(effSize)}`;
      if (glyphAtlasCache.has(cacheKey)) return glyphAtlasCache.get(cacheKey);

      const probe = document.createElement("canvas").getContext("2d");
      const cw = useHiDownsample
        ? Math.max(2, Math.round(effSize * 0.80))
        : (() => {
            probe.font = `bold ${Math.round(effSize)}px Consolas, "Courier New", monospace`;
            return Math.max(3, Math.ceil(probe.measureText("A").width));
          })();
      const ch = useHiDownsample
        ? Math.max(2, Math.round(effSize * 1.15))
        : Math.max(4, Math.ceil(Math.round(effSize) * 1.15));

      const masks = [];
      const sprites = [];
      const gc = document.createElement("canvas");
      gc.width = cw;
      gc.height = ch;
      const gctx = gc.getContext("2d", { willReadFrequently: true });

      const refFills = getDefaultRefFills();
      if (useHiDownsample) {
        const hiSrc = document.createElement("canvas");
        hiSrc.width = 10;
        hiSrc.height = 14;
        const hctx = hiSrc.getContext("2d", { willReadFrequently: true });
        hctx.font = 'bold 12px Consolas, "Courier New", monospace';
        hctx.textBaseline = "top";
        gctx.imageSmoothingEnabled = true;
        gctx.imageSmoothingQuality = "high";
        for (let i = 0; i < VISION_CHARS.length; i++) {
          hctx.fillStyle = "#000";
          hctx.fillRect(0, 0, 10, 14);
          if (VISION_CHARS[i] !== " ") {
            hctx.fillStyle = "#fff";
            hctx.fillText(VISION_CHARS[i], 0, 1);
          }
          gctx.fillStyle = "#000";
          gctx.fillRect(0, 0, cw, ch);
          gctx.drawImage(hiSrc, 0, 0, 10, 14, 0, 0, cw, ch);
          const d = gctx.getImageData(0, 0, cw, ch).data;
          const alpha = new Uint8Array(cw * ch);
          for (let p = 0; p < cw * ch; p++) alpha[p] = d[p * 4];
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
    const ch = effSize >= 4.0 ? Math.max(5, Math.ceil(effSize * 1.18)) : Math.max(2, Math.round(effSize * 1.18));
    const cw = wideMode
      ? ch
      : (effSize >= 4.0 ? Math.max(4, Math.ceil(effSize * 0.80)) : Math.max(2, Math.round(effSize * 0.80)));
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
        const hiSp = getHighResGlyphSprite(tok, wideMode, false);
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

  function computeLetterFlash(u, v, tSec, s) {
    const spd = s ? s.flashSpeed : 1.0;
    const freq = s ? s.flashFrequency : 1.0;
    const dur = s ? s.flashDuration : 1.0;
    const spr = s ? Math.max(0.25, s.flashSpread) : 1.0;
    const intensity = s ? s.flashIntensity : 1.0;

    const ts = tSec * spd;
    const w1 = 0.048 * spr;
    const w2 = 0.038 * spr;
    const phaseScale = Math.max(0.35, freq);
    const durExp = 1.0 / Math.max(0.25, dur);

    const jag1 = 0.068 * Math.sin(v * 23.0 - ts * 4.2) + 0.032 * Math.cos(u * 37.0 + ts * 5.6);
    const p1 = ((((u * 0.78 + v * 0.58) * phaseScale - ts * 0.32 * phaseScale + jag1) % 1.0) + 1.0) % 1.0;
    const d1 = Math.abs(p1 - 0.5);
    let bolt1 = 0.0;
    if (d1 < w1) {
      const k1 = 1.0 - d1 / w1;
      const wave1 = 0.5 + 0.5 * Math.sin(ts * 2.1 * freq + u * 2.0);
      const surge1 = 0.25 + 0.75 * Math.pow(Math.max(0.01, wave1), durExp);
      bolt1 = k1 * k1 * k1 * surge1;
    }

    const jag2 = 0.055 * Math.cos(u * 29.0 - ts * 4.8) - 0.028 * Math.sin(v * 33.0 + ts * 3.9);
    const p2 = ((((u * 0.62 - v * 0.82) * phaseScale + ts * 0.24 * phaseScale + jag2) % 1.0) + 1.0) % 1.0;
    const d2 = Math.abs(p2 - 0.5);
    let bolt2 = 0.0;
    if (d2 < w2) {
      const k2 = 1.0 - d2 / w2;
      const wave2 = Math.max(0.0, Math.sin(ts * 2.7 * freq + 1.1));
      const surge2 = Math.pow(wave2, 1.35 * durExp);
      bolt2 = k2 * k2 * k2 * surge2 * 0.85;
    }

    return Math.min(1.6, (bolt1 + bolt2) * intensity);
  }

  function applyFlashToVisionBuffer(vc, nowMs) {
    const { cols, rows, cw, ch, outW, outH, masks, charIdx, baseRGB, basePixels, outPixels, isColor } = vc;
    outPixels.set(basePixels);
    const s = state.settings;
    if (!s.flashEnabled || s.flashIntensity <= 0.005 || s.flashOpacity <= 0.005) return;

    const tSec = nowMs * 0.001;
    const invCols = 1.0 / Math.max(1, cols);
    const invRows = 1.0 / Math.max(1, rows);
    const brightFactor = 0.75 * s.flashBrightness;
    const opacFactor = 0.68 * s.flashOpacity;

    for (let ry = 0; ry < rows; ry++) {
      const v = (ry + 0.5) * invRows;
      const baseY = ry * ch;
      for (let cx = 0; cx < cols; cx++) {
        const ci = ry * cols + cx;
        const cId = charIdx[ci];
        if (cId === 255) continue; // Keep empty/space cells untouched
        const u = (cx + 0.5) * invCols;
        const flash = computeLetterFlash(u, v, tSec, s);
        if (flash <= 0.015) continue;

        const mixBase = Math.min(1.0, flash * opacFactor);
        const gain = 1.0 + flash * brightFactor;
        const tR = isColor ? 232 : 255;
        const tG = isColor ? 247 : 255;
        const tB = 255;

        const mask = masks[cId];
        const baseX = cx * cw;
        for (let my = 0; my < ch; my++) {
          const dstRow = ((baseY + my) * outW + baseX) * 4;
          const mRow = my * cw;
          for (let mx = 0; mx < cw; mx++) {
            const m = mask[mRow + mx];
            if (m > 0) {
              const di = dstRow + mx * 4;
              const mix = mixBase * (m / 255.0);
              const keep = 1.0 - mix;
              outPixels[di] = Math.min(255, Math.round(basePixels[di] * gain * keep + tR * mix));
              outPixels[di + 1] = Math.min(255, Math.round(basePixels[di + 1] * gain * keep + tG * mix));
              outPixels[di + 2] = Math.min(255, Math.round(basePixels[di + 2] * gain * keep + tB * mix));
            }
          }
        }
      }
    }
  }

  function renderVisionSurface(procImageData, targetW, targetH, forceFontSize = null, forceCols = null, applyFlash = null, nowMs = performance.now()) {
    const s = state.settings;
    const liveFlash = applyFlash !== null ? Boolean(applyFlash) : Boolean(s.flashEnabled && forceCols == null);
    const fontSize = forceFontSize != null
      ? Math.min(72, Math.max(2, Number(forceFontSize)))
      : Math.min(72, Math.max(1.5, visionFontToEffectivePt(s.visionFontSize) * Math.pow(Math.max(1.0, state.zoom), 0.42)));
    const customTokens = parseCustomGlyphTokens(s.customPixelChars);
    const isCustom = customTokens.length > 0;
    const { cw, ch, masks, sprites } = getGlyphAtlas(fontSize, customTokens);
    const revealZoom = forceCols != null ? 1.0 : state.zoom;
    const revealAlpha = computeEmojiRevealAlpha(revealZoom);
    const silWeight = revealAlpha <= 0.75 ? 1.0 : Math.max(0.0, 1.0 - (revealAlpha - 0.75) / 0.25);
    const cols = forceCols != null
      ? Math.max(16, Math.min(240, Math.round(forceCols)))
      : Math.max(8, Math.floor(targetW / cw));
    const rows = forceCols != null
      ? Math.max(8, Math.round((cols * procImageData.height * cw) / Math.max(1, procImageData.width * ch)))
      : Math.max(8, Math.floor(targetH / ch));

    const gridW = cols;
    const gridH = rows;
    workCanvas.width = procImageData.width;
    workCanvas.height = procImageData.height;
    workCanvas.getContext("2d").putImageData(procImageData, 0, 0);

    outCanvas.width = gridW;
    outCanvas.height = gridH;
    const gctx = outCanvas.getContext("2d", { willReadFrequently: true });
    gctx.imageSmoothingEnabled = true;
    gctx.drawImage(workCanvas, 0, 0, gridW, gridH);
    const gridData = gctx.getImageData(0, 0, gridW, gridH).data;

    const outW = cols * cw;
    const outH = rows * ch;
    visionCanvas.width = outW;
    visionCanvas.height = outH;
    const actx = visionCanvas.getContext("2d");
    const destImg = actx.createImageData(outW, outH);
    const dst = destImg.data;

    const maxIdx = VISION_CHARS.length - 1;
    const tokenLen = customTokens.length;
    const isColor = !s.grayscale;
    const cellCount = rows * cols;
    const charIdxArr = liveFlash ? new Uint8Array(cellCount) : null;
    const baseRGBArr = liveFlash ? new Uint8Array(cellCount * 3) : null;

    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        const ci = ry * cols + cx;
        const si = ci * 4;
        const r0 = gridData[si];
        const g0 = gridData[si + 1];
        const b0 = gridData[si + 2];

        let cr, cg, cb, gray;
        if (isColor) {
          [cr, cg, cb] = boostRGB(r0, g0, b0, s.brightnessBoost, s.colorGamma, s.saturationBoost);
          gray = Math.max(cr, cg, cb);
        } else {
          const rf = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255.0;
          gray = Math.min(245, Math.max(0, Math.round(Math.pow(rf, 1.15) * 245)));
          cr = cg = cb = gray;
        }

        let mIdx;
        if (isCustom) {
          mIdx = gray <= 6 ? 255 : (cx % tokenLen);
        } else {
          const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
          mIdx = dIdx === 0 ? 255 : dIdx;
        }

        if (liveFlash) {
          charIdxArr[ci] = mIdx;
          baseRGBArr[ci * 3] = cr;
          baseRGBArr[ci * 3 + 1] = cg;
          baseRGBArr[ci * 3 + 2] = cb;
        }

        const baseY = ry * ch;
        const baseX = cx * cw;
        if (mIdx === 255) {
          for (let my = 0; my < ch; my++) {
            const dstRow = ((baseY + my) * outW + baseX) * 4;
            for (let mx = 0; mx < cw; mx++) {
              const di = dstRow + mx * 4;
              dst[di] = 6;
              dst[di + 1] = 8;
              dst[di + 2] = 12;
              dst[di + 3] = 255;
            }
          }
          continue;
        }

        const mask = masks[mIdx];
        const sp = isCustom && sprites ? sprites[mIdx] : null;
        const useProgressiveEmoji = Boolean(sp && sp.isEmoji && sp.colorRgba && revealAlpha > 0.001);
        const colArr = useProgressiveEmoji ? sp.colorRgba : null;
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
              const invW = 1.0 - w;
              r1 = cr * w + 6 * invW;
              g1 = cg * w + 8 * invW;
              b1 = cb * w + 12 * invW;
            } else {
              r1 = 6; g1 = 8; b1 = 12;
            }
            if (useProgressiveEmoji) {
              const p4 = p * 4;
              const ea = colArr[p4 + 3];
              if (ea > 0) {
                let er = colArr[p4], eg = colArr[p4 + 1], eb = colArr[p4 + 2];
                if (!isColor) {
                  er = eg = eb = Math.round(0.299 * er + 0.587 * eg + 0.114 * eb);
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

    if (liveFlash) {
      visionFlashCache.key = `${targetW}x${targetH}:${s.customPixelChars}`;
      visionFlashCache.cols = cols;
      visionFlashCache.rows = rows;
      visionFlashCache.cw = cw;
      visionFlashCache.ch = ch;
      visionFlashCache.outW = outW;
      visionFlashCache.outH = outH;
      visionFlashCache.masks = masks;
      visionFlashCache.charIdx = charIdxArr;
      visionFlashCache.baseRGB = baseRGBArr;
      visionFlashCache.basePixels = new Uint8ClampedArray(dst);
      visionFlashCache.outPixels = dst;
      visionFlashCache.isColor = isColor;
      applyFlashToVisionBuffer(visionFlashCache, nowMs);
      state.lastFlashMs = nowMs;
    }

    actx.putImageData(destImg, 0, 0);
    return { canvas: visionCanvas, outW, outH };
  }

  function blitVisionCanvasToMediaCache(fit, visObj) {
    const mctx = mediaCacheCanvas.getContext("2d");
    mctx.fillStyle = "#06080c";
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

  function updateVisionFlashOnly(fit, nowMs) {
    if (!visionFlashCache.basePixels || visionFlashCache.key !== `${fit.w}x${fit.h}:${state.settings.customPixelChars}`) return false;
    visionCanvas.width = visionFlashCache.outW;
    visionCanvas.height = visionFlashCache.outH;
    const actx = visionCanvas.getContext("2d");
    const destImg = actx.createImageData(visionFlashCache.outW, visionFlashCache.outH);
    visionFlashCache.outPixels = destImg.data;
    applyFlashToVisionBuffer(visionFlashCache, nowMs);
    actx.putImageData(destImg, 0, 0);
    if (mediaCacheCanvas.width !== fit.w || mediaCacheCanvas.height !== fit.h) {
      mediaCacheCanvas.width = fit.w;
      mediaCacheCanvas.height = fit.h;
    }
    blitVisionCanvasToMediaCache(fit, { canvas: visionCanvas, outW: visionFlashCache.outW, outH: visionFlashCache.outH });
    state.lastFlashMs = nowMs;
    return true;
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
    hctx.fillStyle = "rgba(6, 11, 22, 0.36)";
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
    el.metricsList.innerHTML = rows
      .map(([k, v]) => `<div class="metric-card"><span class="metric-k">${k}</span><span class="metric-v">${v}</span></div>`)
      .join("");
    state.analysisDirty = false;
  }

  // ---------------- Main Canvas Render Loop ----------------
  function resizeCanvasToViewport() {
    const r = el.viewportWrap.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      el.viewerCanvas.width = Math.floor(r.width);
      el.viewerCanvas.height = Math.floor(r.height);
    }
  }

  let renderQueued = false;
  function requestRender(forceHighRes = false) {
    if (forceHighRes) {
      state.lastHighResForce = true;
    }
    state.mediaCacheDirty = true;
    renderQueued = true;
  }

  function computeAdjustedTileColor(r0, g0, b0, s) {
    let r = r0, g = g0, b = b0;
    if (s.grayscale) {
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = g = b = l;
    }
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

    if (!s.grayscale) {
      const [cr, cg, cb] = boostRGB(r, g, b, s.brightnessBoost, s.colorGamma, s.saturationBoost);
      return [cr, cg, cb, Math.max(cr, cg, cb)];
    }
    const rf = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
    const gray = Math.min(245, Math.max(0, Math.round(Math.pow(rf, 1.15) * 245)));
    return [gray, gray, gray, gray];
  }

  function renderDeepVisionTexture(fit, fw, fh, nowMs) {
    const s = state.settings;
    const customTokens = parseCustomGlyphTokens(s.customPixelChars);
    const isCustom = customTokens.length > 0;
    const refFontSize = Math.min(72, Math.max(8, visionFontToEffectivePt(s.visionFontSize) * Math.pow(Z_TEX_START, 0.42)));
    const wideMode = isCustom ? hasWideOrEmojiToken(customTokens) : false;
    const { cw: texCw, ch: texCh } = getGlyphAtlas(refFontSize, customTokens);

    const worldCols = Math.max(64, Math.round(Z_TEX_START * (fit.w / Math.max(1, texCw))));
    const worldRows = Math.max(64, Math.round(worldCols * (fh / Math.max(1, fw)) * (texCw / Math.max(1, texCh))));
    const visCols = worldCols / Math.max(1.0, state.zoom);
    const visRows = worldRows / Math.max(1.0, state.zoom);
    const tx0 = (Math.max(0, state.panX) / Math.max(1, fw)) * worldCols;
    const ty0 = (Math.max(0, state.panY) / Math.max(1, fh)) * worldRows;
    const tx1 = tx0 + visCols;
    const ty1 = ty0 + visRows;

    const ixStart = Math.max(0, Math.floor(tx0));
    const ixEnd = Math.min(worldCols - 1, Math.floor(tx1 - 1e-9));
    const iyStart = Math.max(0, Math.floor(ty0));
    const iyEnd = Math.min(worldRows - 1, Math.floor(ty1 - 1e-9));

    const minSrcX = Math.max(0, Math.min(fw - 1, Math.floor(((ixStart + 0.5) / worldCols) * fw)));
    const maxSrcX = Math.max(minSrcX, Math.min(fw - 1, Math.floor(((ixEnd + 0.5) / worldCols) * fw)));
    const minSrcY = Math.max(0, Math.min(fh - 1, Math.floor(((iyStart + 0.5) / worldRows) * fh)));
    const maxSrcY = Math.max(minSrcY, Math.min(fh - 1, Math.floor(((iyEnd + 0.5) / worldRows) * fh)));
    const spanW = maxSrcX - minSrcX + 1;
    const spanH = maxSrcY - minSrcY + 1;
    const srcPatch = rotCanvas.getContext("2d", { willReadFrequently: true }).getImageData(minSrcX, minSrcY, spanW, spanH).data;

    mediaCacheCanvas.width = fit.w;
    mediaCacheCanvas.height = fit.h;
    const mctx = mediaCacheCanvas.getContext("2d");
    mctx.fillStyle = "#06080c";
    mctx.fillRect(0, 0, fit.w, fit.h);
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = "high";

    if (!tileTintCanvas) tileTintCanvas = document.createElement("canvas");
    const ttctx = tileTintCanvas.getContext("2d");

    const outW = fit.w;
    const outH = fit.h;
    const tileW = outW / visCols;
    const tileH = outH / visRows;
    const liveFlash = Boolean(s.flashEnabled && s.flashIntensity > 0.005 && s.flashOpacity > 0.005);
    const tSec = nowMs * 0.001;
    const brightFactor = 0.75 * s.flashBrightness;
    const opacFactor = 0.68 * s.flashOpacity;
    const isColor = !s.grayscale;
    const tR = isColor ? 232 : 255;
    const tG = isColor ? 247 : 255;
    const maxIdx = VISION_CHARS.length - 1;
    const tokenLen = customTokens.length;
    const revealAlpha = computeEmojiRevealAlpha(state.zoom);
    const silFadeAlpha = revealAlpha <= 0.75 ? 1.0 : Math.max(0.0, 1.0 - (revealAlpha - 0.75) / 0.25);

    for (let ty = iyStart; ty <= iyEnd; ty++) {
      const sy = Math.min(fh - 1, Math.max(0, Math.floor(((ty + 0.5) / worldRows) * fh))) - minSrcY;
      const dy = ((ty - ty0) / visRows) * outH;
      const vy0 = Math.max(0, dy);
      const vy1 = Math.min(outH, dy + tileH);
      const vh = vy1 - vy0;
      if (vh <= 0.01) continue;

      for (let tx = ixStart; tx <= ixEnd; tx++) {
        const sxPx = Math.min(fw - 1, Math.max(0, Math.floor(((tx + 0.5) / worldCols) * fw))) - minSrcX;
        const pIdx = (sy * spanW + sxPx) * 4;
        let [cr, cg, cb, gray] = computeAdjustedTileColor(srcPatch[pIdx], srcPatch[pIdx + 1], srcPatch[pIdx + 2], s);

        let tokStr;
        if (isCustom) {
          if (gray <= 6) continue;
          tokStr = customTokens[tx % tokenLen];
        } else {
          const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
          if (dIdx === 0) continue;
          tokStr = VISION_CHARS[dIdx];
        }

        let flashVal = 0.0;
        if (liveFlash) {
          flashVal = computeLetterFlash((tx + 0.5) / worldCols, (ty + 0.5) / worldRows, tSec, s);
          if (flashVal > 0.015) {
            const mixBase = Math.min(1.0, flashVal * opacFactor);
            const gain = 1.0 + flashVal * brightFactor;
            const keep = 1.0 - mixBase;
            cr = Math.min(255, Math.round(cr * gain * keep + tR * mixBase));
            cg = Math.min(255, Math.round(cg * gain * keep + tG * mixBase));
            cb = Math.min(255, Math.round(cb * gain * keep + 255 * mixBase));
          }
        }

        const dx = ((tx - tx0) / visCols) * outW;
        const vx0 = Math.max(0, dx);
        const vx1 = Math.min(outW, dx + tileW);
        const vw = vx1 - vx0;
        if (vw <= 0.01) continue;

        const sp = getHighResGlyphSprite(tokStr, isCustom ? wideMode : false, s.grayscale);
        const sxTex = Math.max(0, ((vx0 - dx) / tileW) * sp.texW);
        const syTex = Math.max(0, ((vy0 - dy) / tileH) * sp.texH);
        const swTex = Math.min(sp.texW - sxTex, Math.max(0.01, (vw / tileW) * sp.texW));
        const shTex = Math.min(sp.texH - syTex, Math.max(0.01, (vh / tileH) * sp.texH));

        const tokReveal = sp.isEmoji ? revealAlpha : 0.0;
        const tokSilWeight = sp.isEmoji ? silFadeAlpha : 1.0;

        if (tokSilWeight > 0.004) {
          const cwT = Math.min(768, Math.max(1, Math.ceil(vw)));
          const chT = Math.min(768, Math.max(1, Math.ceil(vh)));
          if (tileTintCanvas.width !== cwT || tileTintCanvas.height !== chT) {
            tileTintCanvas.width = cwT;
            tileTintCanvas.height = chT;
          }
          ttctx.globalCompositeOperation = "copy";
          ttctx.imageSmoothingEnabled = true;
          ttctx.imageSmoothingQuality = "high";
          ttctx.drawImage(sp.hiMaskCanvas, sxTex, syTex, swTex, shTex, 0, 0, cwT, chT);
          ttctx.globalCompositeOperation = "source-in";
          ttctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ttctx.fillRect(0, 0, cwT, chT);
          ttctx.globalCompositeOperation = "source-over";

          mctx.globalAlpha = tokSilWeight;
          mctx.drawImage(tileTintCanvas, 0, 0, cwT, chT, vx0, vy0, vw, vh);
        }

        if (tokReveal > 0.002) {
          mctx.globalAlpha = tokReveal;
          mctx.drawImage(sp.hiColorCanvas, sxTex, syTex, swTex, shTex, vx0, vy0, vw, vh);
          if (liveFlash && flashVal > 0.015) {
            mctx.save();
            mctx.globalCompositeOperation = "screen";
            mctx.globalAlpha = Math.min(0.85, flashVal * opacFactor * tokReveal);
            mctx.drawImage(sp.hiColorCanvas, sxTex, syTex, swTex, shTex, vx0, vy0, vw, vh);
            mctx.restore();
          }
        }
      }
    }
    mctx.globalAlpha = 1.0;
    if (liveFlash) state.lastFlashMs = nowMs;
  }

  function renderDirectExtremePixels(fit, fw, fh) {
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

    mediaCacheCanvas.width = fit.w;
    mediaCacheCanvas.height = fit.h;
    const mctx = mediaCacheCanvas.getContext("2d");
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

  function rebuildMediaCache(fit, cw, ch, fw, fh, nowMs = performance.now()) {
    if (state.settings.visionMode && state.zoom >= Z_TEX_START) {
      visionFlashCache.key = "";
      renderDeepVisionTexture(fit, fw, fh, nowMs);
      state.mediaCacheDirty = false;
      state.cachedFit = { w: fit.w, h: fit.h };
      return;
    }

    if (!state.settings.visionMode && state.zoom > 1.001 && (fw / state.zoom) < Math.max(4, fit.w / 6)) {
      visionFlashCache.key = "";
      renderDirectExtremePixels(fit, fw, fh);
      state.mediaCacheDirty = false;
      state.cachedFit = { w: fit.w, h: fit.h };
      return;
    }

    let sx = 0, sy = 0, sw = fw, sh = fh;
    if (state.zoom > 1.001) {
      sw = Math.max(1e-4, fw / state.zoom);
      sh = Math.max(1e-4, fh / state.zoom);
      sx = Math.max(0, Math.min(Math.max(0, fw - sw), state.panX));
      sy = Math.max(0, Math.min(Math.max(0, fh - sh), state.panY));
    }

    const draggingFast = Boolean(state.activeSlider || !state.isImage);
    const maxSample = state.settings.visionMode
      ? (draggingFast ? PERF.sampleVisionFast : PERF.sampleVisionStill)
      : (draggingFast ? PERF.sampleDirectFast : PERF.sampleDirectStill);
    const sc = Math.min(1.0, maxSample / Math.max(fit.w, fit.h, 1));
    const procW = Math.max(8, Math.round(fit.w * sc));
    const procH = Math.max(8, Math.round(fit.h * sc));

    workCanvas.width = procW;
    workCanvas.height = procH;
    const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
    wctx.imageSmoothingEnabled = state.zoom < 4.0;
    wctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, procW, procH);
    const rawData = wctx.getImageData(0, 0, procW, procH);
    const procData = processPixels(rawData);

    if (state.analysisDirty && state.tab === "analysis") {
      updateAnalysis(procData);
    }

    mediaCacheCanvas.width = fit.w;
    mediaCacheCanvas.height = fit.h;
    const mctx = mediaCacheCanvas.getContext("2d");
    mctx.clearRect(0, 0, fit.w, fit.h);

    outCanvas.width = procW;
    outCanvas.height = procH;
    outCanvas.getContext("2d").putImageData(procData, 0, 0);

    if (state.settings.visionMode) {
      const visObj = renderVisionSurface(procData, fit.w, fit.h, null, null, Boolean(state.settings.flashEnabled), nowMs);
      blitVisionCanvasToMediaCache(fit, visObj);
    } else {
      visionFlashCache.key = "";
      mctx.imageSmoothingEnabled = state.zoom < 4.0;
      mctx.drawImage(outCanvas, 0, 0, fit.w, fit.h);
    }

    state.mediaCacheDirty = false;
    state.cachedFit = { w: fit.w, h: fit.h };
  }

  function drawDirectFlashOverlay(vctx, fit, nowMs) {
    const s = state.settings;
    if (!s.flashEnabled || s.flashIntensity <= 0.005 || s.flashOpacity <= 0.005) return;
    const tSec = nowMs * 0.001 * s.flashSpeed;
    const freq = Math.max(0.2, s.flashFrequency);
    const durExp = 1.0 / Math.max(0.25, s.flashDuration);
    const phase = ((tSec * 0.35 * freq) % 1.0 + 1.0) % 1.0;
    const pulseRaw = 0.35 + 0.65 * Math.sin(tSec * 2.1 * freq);
    const pulse = Math.pow(Math.max(0.05, pulseRaw), durExp);
    const alpha = Math.min(0.85, 0.26 * s.flashIntensity * s.flashOpacity * (0.6 + 0.55 * s.flashBrightness) * pulse);
    const bw = Math.max(0.04, 0.08 * s.flashSpread);
    const sweepCenter = -0.3 + phase * 1.6;
    const x0 = fit.x + (sweepCenter - bw) * fit.w;
    const x1 = fit.x + (sweepCenter + bw) * fit.w;

    vctx.save();
    vctx.beginPath();
    vctx.rect(fit.x, fit.y, fit.w, fit.h);
    vctx.clip();
    vctx.globalCompositeOperation = "screen";
    const grad = vctx.createLinearGradient(x0, fit.y, x1, fit.y + fit.h);
    grad.addColorStop(0.0, "rgba(186,230,253,0)");
    grad.addColorStop(0.5, `rgba(232,247,255,${alpha.toFixed(3)})`);
    grad.addColorStop(1.0, "rgba(186,230,253,0)");
    vctx.fillStyle = grad;
    vctx.fillRect(fit.x, fit.y, fit.w, fit.h);
    vctx.restore();
  }

  function renderFrame(nowMs = performance.now()) {
    if (state.mode !== "workspace" || document.hidden) return;
    const tStart = performance.now();
    const cw = el.viewerCanvas.width;
    const ch = el.viewerCanvas.height;
    if (cw < 10 || ch < 10) return;

    // Update video frame onto origCanvas / rotCanvas cleanly when playing
    let videoAdvanced = false;
    if (!state.isImage && el.hiddenVideo.readyState >= 2) {
      const vt = el.hiddenVideo.currentTime;
      if (vt !== state.lastVideoTime) {
        state.lastVideoTime = vt;
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(el.hiddenVideo, 0, 0, state.srcWidth, state.srcHeight);
        refreshRotatedCanvas();
        state.mediaCacheDirty = true;
        videoAdvanced = true;
        renderQueued = true;
      }
    }

    // Smooth zoom/pan interpolation (linear in 1/zoom viewport space keeps cursor anchor exact)
    const fwNow = rotCanvas.width || state.srcWidth || 1000;
    const zoomEps = Math.max(1e-4, state.targetZoom * 1e-4);
    const panEps = Math.min(0.01, (fwNow / Math.max(1.0, state.targetZoom)) * 1e-4);
    const zoomAnimating =
      Math.abs(state.zoom - state.targetZoom) > zoomEps ||
      Math.abs(state.panX - state.targetPanX) > panEps ||
      Math.abs(state.panY - state.targetPanY) > panEps;

    if (zoomAnimating) {
      const invCur = 1.0 / Math.max(MIN_ZOOM, state.zoom);
      const invTarget = 1.0 / Math.max(MIN_ZOOM, state.targetZoom);
      const invNext = invCur + (invTarget - invCur) * 0.30;
      state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 1.0 / Math.max(1e-9, invNext)));
      state.panX += (state.targetPanX - state.panX) * 0.30;
      state.panY += (state.targetPanY - state.panY) * 0.30;
      if (
        Math.abs(state.zoom - state.targetZoom) <= zoomEps &&
        Math.abs(state.panX - state.targetPanX) <= panEps &&
        Math.abs(state.panY - state.targetPanY) <= panEps
      ) {
        state.zoom = state.targetZoom;
        state.panX = state.targetPanX;
        state.panY = state.targetPanY;
      }
      state.mediaCacheDirty = true;
      renderQueued = true;
      el.zoomPct.textContent = `${Math.round(state.zoom * 100).toLocaleString()}%`;
      if (el.zoomSlider && state.activeSlider !== "zoom") {
        const zv = Math.round(zoomToSliderT(state.zoom) * 1000);
        el.zoomSlider.value = String(zv);
        setSliderFill(el.zoomSlider, zv, 0, 1000);
      }
    }

    const flashDue = Boolean(state.settings.flashEnabled && (nowMs - state.lastFlashMs >= PERF.flashStepMs));
    const needDraw = renderQueued || state.lastHighResForce || videoAdvanced || flashDue;
    if (!needDraw) return;

    renderQueued = false;
    state.lastHighResForce = false;

    const fw = rotCanvas.width || state.srcWidth;
    const fh = rotCanvas.height || state.srcHeight;
    if (!fw || !fh) return;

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
      rebuildMediaCache(fit, cw, ch, fw, fh, nowMs);
    } else if (flashDue) {
      if (state.settings.visionMode) {
        if (!updateVisionFlashOnly(fit, nowMs)) {
          rebuildMediaCache(fit, cw, ch, fw, fh, nowMs);
        }
      } else {
        state.lastFlashMs = nowMs;
      }
    }

    const vctx = el.viewerCanvas.getContext("2d");
    vctx.clearRect(0, 0, cw, ch);

    if (mediaCacheCanvas.width > 0 && mediaCacheCanvas.height > 0) {
      vctx.drawImage(mediaCacheCanvas, 0, 0, mediaCacheCanvas.width, mediaCacheCanvas.height, fit.x, fit.y, fit.w, fit.h);
      if (!state.settings.visionMode && state.settings.flashEnabled) {
        drawDirectFlashOverlay(vctx, fit, nowMs);
      }
    }

    // Subtle adaptive frame-time monitor for thermal protection
    const dt = performance.now() - tStart;
    state.frameEmaMs = state.frameEmaMs * 0.9 + dt * 0.1;
  }

  function startRenderLoop() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    const tick = () => {
      if (state.mode !== "workspace" || document.hidden) {
        state.rafId = null;
        return;
      }
      renderFrame(performance.now());
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  // ---------------- Pointer Pinch-Zoom & Pan + Mouse Wheel ----------------
  const activePointers = new Map();
  let lastSinglePos = null;
  let lastPinchDist = null;

  el.viewerCanvas.addEventListener("pointerdown", e => {
    el.viewerCanvas.setPointerCapture(e.pointerId);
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

  el.viewerCanvas.addEventListener("wheel", e => {
    e.preventDefault();
    const steps = -e.deltaY / 100;
    if (steps !== 0) {
      applyZoomAt(Math.pow(ZOOM_STEP, Math.max(-3, Math.min(3, steps))), e.clientX, e.clientY);
    }
  }, { passive: false });

  // ---------------- Event Wiring ----------------
  buildSlidersUI(el.changesSliders, CHANGES_SLIDERS);
  if (el.flashSliders) buildSlidersUI(el.flashSliders, FLASH_SLIDERS);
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

  el.chkGray.addEventListener("change", () => {
    state.settings.grayscale = el.chkGray.checked;
    state.analysisDirty = true;
    syncUIState();
    requestRender(true);
  });
  el.chkVision.addEventListener("change", () => {
    state.settings.visionMode = el.chkVision.checked;
    state.statusText = `Vision Pixel Engine ${state.settings.visionMode ? "Enabled" : "Disabled"}`;
    syncUIState();
    requestRender(true);
  });

  if (el.chkFlash) {
    el.chkFlash.addEventListener("change", () => {
      state.settings.flashEnabled = el.chkFlash.checked;
      state.statusText = `Flash Effect ${state.settings.flashEnabled ? "Enabled" : "Disabled"}`;
      syncUIState();
      requestRender(true);
    });
  }

  function applyCustomPixelShape() {
    const raw = el.inputCustomShape ? el.inputCustomShape.value : "";
    const prevHadEmoji = hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars));
    const tokens = parseCustomGlyphTokens(raw);
    if (!tokens.length) {
      state.settings.customPixelChars = "";
      if (el.inputCustomShape) el.inputCustomShape.value = "";
      if (prevHadEmoji) {
        state.settings.visionFontSize = DEFAULTS.visionFontSize;
      }
      state.statusText = "Custom Pixel Shape restored to Default";
    } else {
      state.settings.customPixelChars = tokens.join("");
      state.settings.visionMode = true;
      if (hasAnyEmojiToken(tokens)) {
        state.settings.visionFontSize = EMOJI_FONT_SIZE;
        state.statusText = `Custom Pixel Shape applied (${EMOJI_FONT_SIZE}pt Emoji): ${state.settings.customPixelChars}`;
      } else {
        state.settings.visionFontSize = DEFAULTS.visionFontSize;
        state.statusText = `Custom Pixel Shape applied (${DEFAULTS.visionFontSize}pt): ${state.settings.customPixelChars}`;
      }
    }
    visionFlashCache.key = "";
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
    }
    visionFlashCache.key = "";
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
    state.settings.grayscale = DEFAULTS.grayscale;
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
    const sc = Math.min(1.0, maxSide / Math.max(fw, fh));
    const pw = Math.max(8, Math.round(fw * sc));
    const ph = Math.max(8, Math.round(fh * sc));

    workCanvas.width = pw;
    workCanvas.height = ph;
    const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
    wctx.imageSmoothingEnabled = true;
    wctx.drawImage(srcCanvas, 0, 0, fw, fh, 0, 0, pw, ph);
    const procData = processPixels(wctx.getImageData(0, 0, pw, ph));

    if (state.settings.visionMode) {
      const effPt = visionFontToEffectivePt(state.settings.visionFontSize);
      const hqFont = Math.max(6, Math.min(32, Math.round(effPt * 2.5)));
      const { canvas: vis, outW, outH } = renderVisionSurface(procData, pw, ph, hqFont, state.settings.visionCols, false);
      targetCanvas.width = outW;
      targetCanvas.height = outH;
      const tctx = targetCanvas.getContext("2d");
      tctx.drawImage(vis, 0, 0);
    } else {
      targetCanvas.width = pw;
      targetCanvas.height = ph;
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

  function setExportProgress(pct, label) {
    if (!el.exportProgWrap) return;
    const cp = Math.max(0, Math.min(100, Math.round(pct)));
    el.exportProgWrap.classList.remove("hidden");
    if (el.exportProgLabel && label) el.exportProgLabel.textContent = label;
    if (el.exportProgPct) el.exportProgPct.textContent = `${cp}%`;
    if (el.exportProgFill) el.exportProgFill.style.width = `${cp}%`;
  }

  function setSaveBusy(busy, labelText = null) {
    isExportingMedia = busy;
    if (el.topSave) {
      el.topSave.disabled = busy;
      const sp = el.topSave.querySelector("span");
      if (sp) sp.textContent = labelText || (state.isImage ? "Save Image" : "Save Video");
    }
    if (el.btnExportMedia) el.btnExportMedia.disabled = busy;
    if (el.exportCancelBtn) {
      el.exportCancelBtn.disabled = false;
      const csp = el.exportCancelBtn.querySelector("span");
      if (csp) csp.textContent = "Cancel";
    }
    if (!busy && el.exportProgWrap) {
      el.exportProgWrap.classList.add("hidden");
    }
  }

  function detectSourceFpsFromMP4(arrayBuf) {
    try {
      const u8 = new Uint8Array(arrayBuf);
      const dv = new DataView(arrayBuf);
      const len = Math.min(u8.length, 4 * 1024 * 1024);
      // Scan mdia boxes cleanly for vide handler + mdhd timescale + stts count/duration
      for (let i = 0; i <= len - 40; i++) {
        if (u8[i + 4] === 0x6d && u8[i + 5] === 0x64 && u8[i + 6] === 0x69 && u8[i + 7] === 0x61) {
          const mdiaSize = dv.getUint32(i, false);
          if (mdiaSize < 32 || i + mdiaSize > u8.length) continue;
          let ts = 0, dur = 0, count = 0, isVideo = false;
          const end = i + mdiaSize;
          for (let j = i + 8; j <= end - 24; j++) {
            if (u8[j + 4] === 0x68 && u8[j + 5] === 0x64 && u8[j + 6] === 0x6c && u8[j + 7] === 0x72) {
              if (j + 20 <= end && u8[j + 16] === 0x76 && u8[j + 17] === 0x69 && u8[j + 18] === 0x64 && u8[j + 19] === 0x65) {
                isVideo = true;
              }
            } else if (u8[j + 4] === 0x6d && u8[j + 5] === 0x64 && u8[j + 6] === 0x68 && u8[j + 7] === 0x64) {
              const ver = u8[j + 8];
              if (ver === 0 && j + 28 <= end) {
                ts = dv.getUint32(j + 20, false);
                dur = dv.getUint32(j + 24, false);
              } else if (ver === 1 && j + 40 <= end) {
                ts = dv.getUint32(j + 28, false);
                dur = Number(dv.getBigUint64(j + 32, false));
              }
            } else if (u8[j + 4] === 0x73 && u8[j + 5] === 0x74 && u8[j + 6] === 0x74 && u8[j + 7] === 0x73) {
              const entries = dv.getUint32(j + 12, false);
              if (entries >= 1 && entries < 100000 && j + 16 + entries * 8 <= end) {
                for (let k = 0; k < entries; k++) {
                  count += dv.getUint32(j + 16 + k * 8, false);
                }
              }
            }
          }
          if (isVideo && ts > 0 && dur > 0 && count > 1) {
            const fps = (count * ts) / dur;
            if (fps >= 12 && fps <= 120) return Math.round(fps * 100) / 100;
          }
        }
      }
    } catch (_) {
      // Ignore header scan error and fall back cleanly
    }
    return 30;
  }

  function renderFullResVisionFrame(procData, ew, eh, destCanvas) {
    destCanvas.width = ew;
    destCanvas.height = eh;
    const dctx = destCanvas.getContext("2d");
    dctx.fillStyle = "#06080c";
    dctx.fillRect(0, 0, ew, eh);

    const s = state.settings;
    // Choose crisp glyph size preserving exact full resolution (1080p/4K) and small character detail
    const customTokens = parseCustomGlyphTokens(s.customPixelChars);
    const effPt = visionFontToEffectivePt(s.visionFontSize);
    const minCols = Math.max(s.visionCols, Math.min(340, Math.floor(ew / Math.max(4, effPt))));
    const targetCw = Math.max(4, Math.floor(ew / minCols));
    let fontSize = Math.max(4, Math.min(36, Math.round(targetCw / 0.58)));
    let atlas = getGlyphAtlas(fontSize, customTokens);
    while (fontSize > 4 && Math.floor(ew / atlas.cw) < minCols * 0.9) {
      fontSize--;
      atlas = getGlyphAtlas(fontSize, customTokens);
    }
    const cols = Math.max(16, Math.floor(ew / atlas.cw));
    const { canvas: vis, outW, outH } = renderVisionSurface(procData, ew, eh, fontSize, cols, false);
    const dx = Math.floor((ew - outW) / 2);
    const dy = Math.floor((eh - outH) / 2);
    if (outW <= ew && outH <= eh) {
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(vis, dx, dy);
    } else {
      dctx.imageSmoothingEnabled = true;
      dctx.drawImage(vis, 0, 0, outW, outH, 0, 0, ew, eh);
    }
  }

  async function pickSupportedAvcConfig(width, height, fps, bitrate) {
    const px = width * height;
    const codecs = px > 2100000
      ? ["avc1.640033", "avc1.4D4033", "avc1.42E033", "avc1.640032", "avc1.64002A"]
      : (px > 950000
        ? ["avc1.64002A", "avc1.640028", "avc1.4D4028", "avc1.42E028", "avc1.640033"]
        : ["avc1.640028", "avc1.64001F", "avc1.4D401F", "avc1.42E01E", "avc1.64002A"]);
    for (const acc of ["no-preference", "prefer-software"]) {
      for (const codec of codecs) {
        const cfg = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          avc: { format: "avc" },
          latencyMode: "quality",
          hardwareAcceleration: acc,
        };
        try {
          const res = await VideoEncoder.isConfigSupported(cfg);
          if (res && res.supported) return res.config || cfg;
        } catch (_) {}
      }
    }
    return null;
  }

  async function encodeSyncedAudioAAC(rawArrayBuffer, speed, targetDurationSec, muxer) {
    if (typeof AudioEncoder === "undefined") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    let decoded = null;
    const tmpCtx = new AudioCtx();
    try {
      decoded = await tmpCtx.decodeAudioData(rawArrayBuffer.slice(0));
    } catch (_) {
      await tmpCtx.close().catch(() => {});
      return; // Source clip has no decodable audio track
    }
    await tmpCtx.close().catch(() => {});
    if (!decoded || decoded.numberOfChannels <= 0 || decoded.length <= 0) return;

    const outRate = 48000;
    const outCh = Math.min(2, decoded.numberOfChannels);
    const outLen = Math.max(1024, Math.ceil(targetDurationSec * outRate));
    let finalBuf = decoded;

    if (Math.abs(speed - 1.0) > 0.01 || decoded.sampleRate !== outRate || decoded.numberOfChannels > 2) {
      const offCtx = new OfflineAudioContext(outCh, outLen, outRate);
      const src = offCtx.createBufferSource();
      src.buffer = decoded;
      src.playbackRate.value = speed;
      src.connect(offCtx.destination);
      src.start(0);
      finalBuf = await offCtx.startRendering();
    }

    const aacCfg = {
      codec: "mp4a.40.2",
      sampleRate: finalBuf.sampleRate,
      numberOfChannels: outCh,
      bitrate: 192000,
    };
    const sup = await AudioEncoder.isConfigSupported(aacCfg).catch(() => ({ supported: false }));
    if (!sup || !sup.supported) return;

    muxer.audioSampleRate = finalBuf.sampleRate;
    muxer.audioChannels = outCh;
    muxer.audioBitrate = 192000;

    let aErr = null;
    const aEnc = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: e => { aErr = e; },
    });
    aEnc.configure(aacCfg);

    const chArrays = [];
    for (let c = 0; c < outCh; c++) {
      chArrays.push(finalBuf.getChannelData(Math.min(c, finalBuf.numberOfChannels - 1)));
    }
    const frameSize = 1024;
    const totalSmp = finalBuf.length;
    for (let off = 0; off < totalSmp && !aErr; off += frameSize) {
      const n = Math.min(frameSize, totalSmp - off);
      const planar = new Float32Array(n * outCh);
      for (let c = 0; c < outCh; c++) {
        planar.set(chArrays[c].subarray(off, off + n), c * n);
      }
      const ad = new AudioData({
        format: "f32-planar",
        sampleRate: finalBuf.sampleRate,
        numberOfFrames: n,
        numberOfChannels: outCh,
        timestamp: Math.round((off / finalBuf.sampleRate) * 1000000),
        data: planar,
      });
      aEnc.encode(ad);
      ad.close();
      if (aEnc.encodeQueueSize > 32) {
        await new Promise(r => setTimeout(r, 0));
      }
    }
    await aEnc.flush();
    aEnc.close();
    if (aErr) throw aErr;
  }

  function seekVideoTo(vid, targetSec) {
    return new Promise((resolve, reject) => {
      if (Math.abs(vid.currentTime - targetSec) < 0.001 && vid.readyState >= 2) {
        resolve();
        return;
      }
      let done = false;
      const cleanup = () => {
        vid.removeEventListener("seeked", onSeek);
        vid.removeEventListener("error", onErr);
      };
      const onSeek = () => {
        if (done) return;
        done = true;
        cleanup();
        resolve();
      };
      const onErr = () => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("Video frame seek failed during MP4 export."));
      };
      vid.addEventListener("seeked", onSeek, { once: true });
      vid.addEventListener("error", onErr, { once: true });
      setTimeout(() => {
        if (!done) {
          done = true;
          cleanup();
          resolve();
        }
      }, 1500);
      vid.currentTime = targetSec;
    });
  }

  async function exportVideoViaMediaRecorderMP4(base, ew, eh, outFps, outBitrate, cancelToken = null) {
    const mp4Mimes = [
      "video/mp4;codecs=avc1.640028,mp4a.40.2",
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4;codecs=avc1,mp4a.40.2",
      "video/mp4;codecs=avc1",
      "video/mp4",
    ];
    const mimeType = typeof MediaRecorder !== "undefined" ? mp4Mimes.find(m => MediaRecorder.isTypeSupported(m)) : "";
    if (!mimeType) {
      throw new Error("MP4 (H.264) video encoding is not supported in this browser.");
    }

    const hqVidCanvas = document.createElement("canvas");
    hqVidCanvas.width = ew;
    hqVidCanvas.height = eh;
    const canvasStream = hqVidCanvas.captureStream(outFps);
    const tracks = [...canvasStream.getVideoTracks()];

    let audioCtx = null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && typeof el.hiddenVideo.captureStream === "function") {
        const vStream = el.hiddenVideo.captureStream();
        for (const at of vStream.getAudioTracks()) tracks.push(at);
      } else if (AC) {
        audioCtx = new AC();
        const dest = audioCtx.createMediaStreamDestination();
        const srcNode = audioCtx.createMediaElementSource(el.hiddenVideo);
        srcNode.connect(dest);
        for (const at of dest.stream.getAudioTracks()) tracks.push(at);
      }
    } catch (_) {}

    const combinedStream = new MediaStream(tracks);
    const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: outBitrate });
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

    const wasLoop = el.hiddenVideo.loop;
    const wasMuted = el.hiddenVideo.muted;
    const prevRate = el.hiddenVideo.playbackRate;
    const duration = Math.max(0.1, el.hiddenVideo.duration || 1);
    const speed = Math.max(0.5, state.settings.speed);
    const expectedMs = (duration / speed) * 1000;

    return await new Promise((resolve, reject) => {
      let recActive = true;
      let cancelledAbort = false;
      const finish = (isCancel = false) => {
        if (!recActive) return;
        recActive = false;
        if (isCancel) cancelledAbort = true;
        el.hiddenVideo.pause();
        el.hiddenVideo.loop = wasLoop;
        el.hiddenVideo.muted = wasMuted;
        el.hiddenVideo.playbackRate = prevRate;
        if (audioCtx) audioCtx.close().catch(() => {});
        if (recorder.state !== "inactive") recorder.stop();
        for (const t of combinedStream.getTracks()) {
          try { t.stop(); } catch (_) {}
        }
      };

      if (cancelToken) cancelToken.onAbort = () => finish(true);

      recorder.onerror = e => reject(new Error(e?.error?.message || "MediaRecorder MP4 export failed."));
      recorder.onstop = () => {
        if (cancelledAbort || (cancelToken && cancelToken.cancelled)) {
          reject(new DOMException("Export cancelled by user.", "AbortError"));
          return;
        }
        const blob = new Blob(chunks, { type: "video/mp4" });
        if (!blob || blob.size < 256) {
          reject(new Error("Recorded MP4 video was empty."));
          return;
        }
        resolve({ blob, width: ew, height: eh, fps: outFps });
      };

      el.hiddenVideo.pause();
      el.hiddenVideo.loop = false;
      el.hiddenVideo.muted = true;
      el.hiddenVideo.currentTime = 0;
      el.hiddenVideo.playbackRate = speed;
      el.hiddenVideo.addEventListener("ended", () => finish(false), { once: true });
      setTimeout(() => finish(false), Math.min(60000, Math.ceil(expectedMs + 1500)));

      const tStart = performance.now();
      recorder.start(120);
      el.hiddenVideo.play().catch(() => {});

      const pump = () => {
        if (!recActive) return;
        if (cancelToken && cancelToken.cancelled) {
          finish(true);
          return;
        }
        if (el.hiddenVideo.readyState >= 2) {
          origCanvas.width = state.srcWidth;
          origCanvas.height = state.srcHeight;
          origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(el.hiddenVideo, 0, 0, state.srcWidth, state.srcHeight);
          refreshRotatedCanvas();
          const fw = rotCanvas.width || state.srcWidth;
          const fh = rotCanvas.height || state.srcHeight;
          workCanvas.width = ew;
          workCanvas.height = eh;
          const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
          wctx.imageSmoothingEnabled = false;
          wctx.drawImage(rotCanvas, 0, 0, fw, fh, 0, 0, ew, eh);
          const procData = processPixels(wctx.getImageData(0, 0, ew, eh));
          if (state.settings.visionMode) {
            renderFullResVisionFrame(procData, ew, eh, hqVidCanvas);
          } else {
            hqVidCanvas.getContext("2d").putImageData(procData, 0, 0);
          }
          const pct = Math.min(96, ((performance.now() - tStart) / Math.max(200, expectedMs)) * 96);
          setExportProgress(pct, `Recording MP4 (${ew}x${eh})...`);
        }
        if (recActive) requestAnimationFrame(pump);
      };
      requestAnimationFrame(pump);
    });
  }

  async function exportVideoAsMP4(cancelToken = null) {
    if (!state.objectUrl) throw new Error("No uploaded video loaded.");
    const duration = el.hiddenVideo.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("Video metadata is still loading. Please try again in a moment.");
    }

    const steps = ((state.settings.rotationSteps % 4) + 4) % 4;
    const rw = steps % 2 === 1 ? state.srcHeight : state.srcWidth;
    const rh = steps % 2 === 1 ? state.srcWidth : state.srcHeight;
    const ew = Math.max(16, (rw & ~1) || 16);
    const eh = Math.max(16, (rh & ~1) || 16);
    const speed = Math.max(0.5, state.settings.speed);
    const pxCount = ew * eh;
    const targetBitrate = pxCount >= 8000000 ? 36000000 : (pxCount >= 2000000 ? 14000000 : (pxCount >= 900000 ? 8000000 : 5000000));
    const base = (state.filename || "JEETU_VISION").replace(/\.[^.]+$/, "");

    setExportProgress(2, `Preparing MP4 (${ew}x${eh})...`);
    const rawResp = await fetch(state.objectUrl);
    if (cancelToken && cancelToken.cancelled) throw new DOMException("Export cancelled by user.", "AbortError");
    const rawBuf = await rawResp.arrayBuffer();
    if (cancelToken && cancelToken.cancelled) throw new DOMException("Export cancelled by user.", "AbortError");
    const srcFps = detectSourceFpsFromMP4(rawBuf);
    const outFps = Math.max(15, Math.min(60, Math.round(srcFps * 100) / 100));

    // Tier 1: Deterministic WebCodecs H.264 + AAC + Standard Faststart ISO-BMFF MP4 Muxer
    const avcCfg = (typeof VideoEncoder !== "undefined" && typeof JeetuMP4Muxer !== "undefined")
      ? await pickSupportedAvcConfig(ew, eh, Math.round(outFps), targetBitrate)
      : null;

    if (cancelToken && cancelToken.cancelled) throw new DOMException("Export cancelled by user.", "AbortError");

    if (!avcCfg) {
      setExportProgress(8, `Encoding MP4 (${ew}x${eh})...`);
      const res = await exportVideoViaMediaRecorderMP4(base, ew, eh, Math.round(outFps), targetBitrate, cancelToken);
      return { ...res, filename: `${base}_HQ.mp4` };
    }

    const outDuration = Math.max(0.05, duration / speed);
    const totalFrames = Math.max(1, Math.round(outDuration * outFps));
    const frameDurUs = Math.round(1000000 / outFps);
    const kfInterval = Math.max(1, Math.round(outFps * 2));

    const muxer = new JeetuMP4Muxer({ width: ew, height: eh, fps: outFps });

    setExportProgress(6, `Encoding Audio AAC (${ew}x${eh})...`);
    await encodeSyncedAudioAAC(rawBuf, speed, outDuration, muxer);
    if (cancelToken && cancelToken.cancelled) throw new DOMException("Export cancelled by user.", "AbortError");

    let vErr = null;
    const vEnc = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: e => { vErr = e; },
    });
    vEnc.configure(avcCfg);

    const expVid = document.createElement("video");
    expVid.muted = true;
    expVid.playsInline = true;
    expVid.preload = "auto";
    expVid.src = state.objectUrl;
    await new Promise((res, rej) => {
      expVid.addEventListener("loadeddata", () => res(), { once: true });
      expVid.addEventListener("error", () => rej(new Error("Failed to decode video frames for MP4 export.")), { once: true });
      setTimeout(res, 2000);
    });

    const expRotCanvas = document.createElement("canvas");
    expRotCanvas.width = rw;
    expRotCanvas.height = rh;
    const rctx = expRotCanvas.getContext("2d", { willReadFrequently: true });

    const expWorkCanvas = document.createElement("canvas");
    expWorkCanvas.width = ew;
    expWorkCanvas.height = eh;
    const ectx = expWorkCanvas.getContext("2d", { willReadFrequently: true });

    const hqFrameCanvas = document.createElement("canvas");
    hqFrameCanvas.width = ew;
    hqFrameCanvas.height = eh;

    try {
      for (let fIdx = 0; fIdx < totalFrames; fIdx++) {
        if (cancelToken && cancelToken.cancelled) {
          throw new DOMException("Export cancelled by user.", "AbortError");
        }
        if (vErr) throw vErr;
        const srcTime = Math.min(Math.max(0, duration - 0.002), (fIdx / outFps) * speed);
        await seekVideoTo(expVid, srcTime);
        if (cancelToken && cancelToken.cancelled) {
          throw new DOMException("Export cancelled by user.", "AbortError");
        }

        rctx.save();
        rctx.clearRect(0, 0, rw, rh);
        rctx.translate(rw / 2, rh / 2);
        rctx.rotate((steps * Math.PI) / 2);
        rctx.drawImage(expVid, -state.srcWidth / 2, -state.srcHeight / 2, state.srcWidth, state.srcHeight);
        rctx.restore();

        ectx.imageSmoothingEnabled = false;
        ectx.drawImage(expRotCanvas, 0, 0, rw, rh, 0, 0, ew, eh);
        const procData = processPixels(ectx.getImageData(0, 0, ew, eh));

        if (state.settings.visionMode) {
          renderFullResVisionFrame(procData, ew, eh, hqFrameCanvas);
        } else {
          hqFrameCanvas.getContext("2d").putImageData(procData, 0, 0);
        }

        const vf = new VideoFrame(hqFrameCanvas, {
          timestamp: fIdx * frameDurUs,
          duration: frameDurUs,
        });
        vEnc.encode(vf, { keyFrame: (fIdx % kfInterval) === 0 });
        vf.close();

        while (vEnc.encodeQueueSize > 6 && !vErr && !(cancelToken && cancelToken.cancelled)) {
          await new Promise(r => setTimeout(r, 4));
        }
        if (cancelToken && cancelToken.cancelled) {
          throw new DOMException("Export cancelled by user.", "AbortError");
        }

        const pct = 10 + ((fIdx + 1) / totalFrames) * 85;
        setExportProgress(pct, `Encoding MP4 (${ew}x${eh}) • ${fIdx + 1}/${totalFrames}`);
      }

      if (cancelToken && cancelToken.cancelled) {
        throw new DOMException("Export cancelled by user.", "AbortError");
      }
      setExportProgress(97, "Finalizing MP4 container...");
      await vEnc.flush();
      if (vErr) throw vErr;
      vEnc.close();

      if (cancelToken && cancelToken.cancelled) {
        throw new DOMException("Export cancelled by user.", "AbortError");
      }
      const mp4Blob = muxer.finalizeBlob();
      const head = new Uint8Array(await mp4Blob.slice(0, 12).arrayBuffer());
      const boxName = String.fromCharCode(head[4], head[5], head[6], head[7]);
      if (boxName !== "ftyp") {
        throw new Error("MP4 container verification failed (missing ftyp header).");
      }
      setExportProgress(100, "MP4 Export Ready!");
      return { blob: mp4Blob, width: ew, height: eh, fps: outFps, filename: `${base}_HQ.mp4` };
    } finally {
      try { if (vEnc.state !== "closed") vEnc.close(); } catch (_) {}
      expVid.pause();
      expVid.removeAttribute("src");
      expVid.load();
      expRotCanvas.width = 0;
      expWorkCanvas.width = 0;
      hqFrameCanvas.width = 0;
    }
  }

  async function saveHighQualityMedia() {
    if (isExportingMedia || !state.srcWidth || !state.srcHeight) return;
    const base = (state.filename || "JEETU_VISION").replace(/\.[^.]+$/, "");

    if (state.isImage) {
      setSaveBusy(true, "Saving...");
      const hqCanvas = document.createElement("canvas");
      renderHQCanvasFromRotated(rotCanvas, hqCanvas, state.settings.visionMode ? 1920 : 3840);
      hqCanvas.toBlob(blob => {
        setSaveBusy(false);
        if (!blob) {
          showToast("Failed to save high-quality image.", "error");
          return;
        }
        const dlName = `${base}_HQ.png`;
        triggerBlobDownload(blob, dlName);
        state.statusText = `Saved HQ Image (${hqCanvas.width}x${hqCanvas.height}): ${dlName}`;
        showToast(`Downloaded HQ Image: ${dlName}`, "success");
        syncUIState();
      }, "image/png", 1.0);
      return;
    }

    const wasPlaying = !el.hiddenVideo.paused && !el.hiddenVideo.ended;
    const cancelToken = { cancelled: false, onAbort: null };
    activeExportCancel = cancelToken;
    setSaveBusy(true, "Exporting...");
    state.statusText = "Exporting High-Quality MP4 Video...";
    syncUIState();

    try {
      const res = await exportVideoAsMP4(cancelToken);
      if (cancelToken.cancelled) throw new DOMException("Export cancelled by user.", "AbortError");
      triggerBlobDownload(res.blob, res.filename);
      const mb = (res.blob.size / (1024 * 1024)).toFixed(2);
      state.statusText = `Saved MP4 (${res.width}x${res.height} @ ${res.fps}fps): ${res.filename}`;
      showToast(`MP4 Ready (${res.width}x${res.height}, ${mb} MB): ${res.filename}`, "success");
    } catch (err) {
      if (cancelToken.cancelled || (err && err.name === "AbortError")) {
        state.statusText = "Video export cancelled";
        showToast("Video export cancelled — no incomplete file saved.", "error");
      } else {
        const msg = (err && err.message) ? err.message : "Failed to export MP4 video.";
        state.statusText = `Export Failed: ${msg}`;
        showToast(`Video Export Error: ${msg}`, "error");
      }
    } finally {
      activeExportCancel = null;
      setSaveBusy(false);
      if (wasPlaying && !state.videoUserPaused && el.hiddenVideo.src) {
        el.hiddenVideo.play().catch(() => {});
      }
      syncUIState();
    }
  }

  if (el.exportCancelBtn) {
    el.exportCancelBtn.addEventListener("click", () => {
      if (!activeExportCancel) return;
      activeExportCancel.cancelled = true;
      el.exportCancelBtn.disabled = true;
      const sp = el.exportCancelBtn.querySelector("span");
      if (sp) sp.textContent = "Cancelling...";
      if (el.exportProgLabel) el.exportProgLabel.textContent = "Cancelling export...";
      if (typeof activeExportCancel.onAbort === "function") activeExportCancel.onAbort();
    });
  }

  if (el.topSave) el.topSave.addEventListener("click", saveHighQualityMedia);
  el.btnExportMedia.addEventListener("click", saveHighQualityMedia);

  el.btnResetTools.addEventListener("click", () => {
    const prevHadEmoji = hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars));
    state.settings.visionMode = DEFAULTS.visionMode;
    state.settings.flashEnabled = DEFAULTS.flashEnabled;
    state.settings.customPixelChars = DEFAULTS.customPixelChars;
    if (prevHadEmoji) state.settings.visionFontSize = DEFAULTS.visionFontSize;
    if (el.inputCustomShape) el.inputCustomShape.value = "";
    for (const s of FLASH_SLIDERS) state.settings[s.key] = DEFAULTS[s.key];
    visionFlashCache.key = "";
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
    if (state.mode === "workspace") {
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
