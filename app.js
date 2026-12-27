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
    grayscale: false,
    speed: 1.0,
    brightness: 0.0,
    contrast: 1.0,
    sharpness: 0.20,
    clarity: 0.20,
    rotationSteps: 0,
    visionMode: true,
    waveEnabled: true,
    customPixelChars: "",
    visionCols: 120,
    visionFontSize: 4,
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
    mediaCacheVersion: 0,
    cachedFit: null,
    frameEmaMs: 8.0,
  };

  // Offscreen canvases for fast proxy processing, Vision engine & interactive Wave Effect
  const origCanvas = document.createElement("canvas");
  const rotCanvas = document.createElement("canvas");
  const workCanvas = document.createElement("canvas");
  const outCanvas = document.createElement("canvas");
  const visionCanvas = document.createElement("canvas");
  const mediaCacheCanvas = document.createElement("canvas");
  const waveSrcCanvas = document.createElement("canvas");
  const waveOutCanvas = document.createElement("canvas");
  const glyphAtlasCache = new Map();
  const waveState = {
    hoverTarget: { active: false, u: 0.5, v: 0.5 },
    hoverAmount: 0.0,
    hoverU: 0.5,
    hoverV: 0.5,
    lastAnimMs: 0,
    activeWaves: [],
    lastFit: { x: 0, y: 0, w: 0, h: 0 },
    srcVersion: -1,
    srcW: 0,
    srcH: 0,
    srcPixels: null,
    outImg: null,
    redrawQueued: false,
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
    chkWave: document.getElementById("chk-wave"),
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
      state.settings.grayscale !== DEFAULTS.grayscale ||
      state.settings.rotationSteps % 4 !== 0 ||
      CHANGES_SLIDERS.some(s => sliderIsModified(s.key))
    );
  }

  function hasToolsModified() {
    return (
      state.settings.visionMode !== DEFAULTS.visionMode ||
      state.settings.waveEnabled !== DEFAULTS.waveEnabled ||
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
        requestRender();
      });
      const finishDrag = () => {
        state.activeSlider = null;
        if (s.key === "speed") return;
        requestRender(true);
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
    if (el.chkWave) el.chkWave.checked = state.settings.waveEnabled;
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
    if (el.topSave) {
      el.topSave.classList.toggle("hidden", !state.isImage);
      if (state.isImage && !el.topSave.disabled) {
        const sp = el.topSave.querySelector("span");
        if (sp) sp.textContent = "Save Image";
      }
    }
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
    state.mediaCacheDirty = true;
    waveState.hoverTarget.active = false;
    waveState.hoverAmount = 0;
    waveState.activeWaves.length = 0;
    waveState.srcVersion = -1;
    waveState.srcPixels = null;
    procCache.key = "";
    procCache.data = null;
    _procScratch = null;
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
    waveState.hoverTarget.active = false;
    waveState.hoverAmount = 0;
    waveState.activeWaves.length = 0;
    waveState.srcVersion = -1;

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
  let _procScratch = null;
  const _boostOut = [0, 0, 0];
  const procCache = { key: "", data: null };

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

    const len = data.length;
    const sharpAmt = Math.min(1.6, s.sharpness * 0.55 + s.clarity * 0.30);
    const needSharp = sharpAmt > 0.04 && width > 4 && height > 4;
    if (!_procScratch || _procScratch.length !== len) {
      _procScratch = new Uint8ClampedArray(len);
    }
    const out = needSharp ? _procScratch : new Uint8ClampedArray(len);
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
    if (needSharp) {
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
    return String(raw || "").trim().replace(/\s+/g, " ").slice(0, 64);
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
    if (texH > 128) {
      const midH = 128;
      const midW = Math.max(32, Math.round(midH * (texW / texH)));
      const midColorCanvas = document.createElement("canvas");
      midColorCanvas.width = midW;
      midColorCanvas.height = midH;
      const mcctx = midColorCanvas.getContext("2d");
      mcctx.imageSmoothingEnabled = true;
      mcctx.imageSmoothingQuality = "high";
      mcctx.drawImage(hiColorCanvas, 0, 0, texW, texH, 0, 0, midW, midH);
      const midMaskCanvas = document.createElement("canvas");
      midMaskCanvas.width = midW;
      midMaskCanvas.height = midH;
      const mmctx = midMaskCanvas.getContext("2d");
      mmctx.imageSmoothingEnabled = true;
      mmctx.imageSmoothingQuality = "high";
      mmctx.drawImage(hiMaskCanvas, 0, 0, texW, texH, 0, 0, midW, midH);
      sp.midW = midW;
      sp.midH = midH;
      sp.midColorCanvas = midColorCanvas;
      sp.midMaskCanvas = midMaskCanvas;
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
    const hctx = hiWordCanvas.getContext("2d");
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

    const midH = 128;
    const midSliceW = Math.max(16, Math.round(midH * (sliceW / texH)));
    const midBlockW = Math.max(midSliceW, slices * midSliceW);
    const midWordCanvas = document.createElement("canvas");
    midWordCanvas.width = midBlockW;
    midWordCanvas.height = midH;
    const mwc = midWordCanvas.getContext("2d");
    mwc.imageSmoothingEnabled = true;
    mwc.imageSmoothingQuality = "high";
    mwc.drawImage(hiWordCanvas, 0, 0, blockW, texH, 0, 0, midBlockW, midH);

    const res = { slices, sliceW, texH, blockW, hiWordCanvas, midSliceW, midH, midBlockW, midWordCanvas };
    if (wordStripCache.size > 32) wordStripCache.clear();
    wordStripCache.set(cacheKey, res);
    return res;
  }

  function getGlyphAtlas(fontSize, customTokens = null, reqCw = null, reqCh = null, rawPhrase = "") {
    const hasCustom = Boolean(customTokens && customTokens.length > 0);
    const wideMode = hasCustom ? hasWideOrEmojiToken(customTokens) : false;

    if (hasCustom && rawPhrase && isWordCustomInput(rawPhrase) && reqCw && reqCh) {
      return buildProportionalWordStrip(rawPhrase, reqCw, reqCh);
    }

    if (!hasCustom) {
      const effSize = Math.max(1.5, Number(fontSize));
      const useHiDownsample = effSize < 5.0 || reqCw != null;
      const probe = document.createElement("canvas").getContext("2d");
      const cw = reqCw != null
        ? Math.max(2, Math.round(reqCw))
        : (useHiDownsample
            ? Math.max(2, Math.round(effSize * 0.80))
            : (() => {
                probe.font = `bold ${Math.round(effSize)}px Consolas, "Courier New", monospace`;
                return Math.max(3, Math.ceil(probe.measureText("A").width));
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
    const tokenLen = Math.max(1, masks.length);
    const isColor = !s.grayscale;

    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        const ci = ry * cols + cx;
        const si = ci * 4;
        const r0 = gridData[si];
        const g0 = gridData[si + 1];
        const b0 = gridData[si + 2];

        let cr, cg, cb, gray;
        if (isColor) {
          const brgb = boostRGB(r0, g0, b0, s.brightnessBoost, s.colorGamma, s.saturationBoost);
          cr = brgb[0]; cg = brgb[1]; cb = brgb[2];
          gray = cr > cg ? (cr > cb ? cr : cb) : (cg > cb ? cg : cb);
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

        const baseY = ry * ch;
        const baseX = cx * cw;
        if (mIdx === 255) {
          for (let my = 0; my < ch; my++) {
            const dstRow = ((baseY + my) * outW + baseX) * 4;
            for (let mx = 0; mx < cw; mx++) {
              const di = dstRow + mx * 4;
              dst[di] = 0;
              dst[di + 1] = 0;
              dst[di + 2] = 0;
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
              r1 = cr * w + 0 * invW;
              g1 = cg * w + 0 * invW;
              b1 = cb * w + 0 * invW;
            } else {
              r1 = 0; g1 = 0; b1 = 0;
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

    actx.putImageData(destImg, 0, 0);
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
    el.metricsList.innerHTML = rows
      .map(([k, v]) => `<div class="metric-card"><span class="metric-k">${k}</span><span class="metric-v">${v}</span></div>`)
      .join("");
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

  function renderDeepVisionTexture(fit, fw, fh, dstCanvas = mediaCacheCanvas, refFitW = null) {
    const s = state.settings;
    const gridRefW = Math.max(1, refFitW || fit.w);
    const deepGrid = computeDeepWorldGrid(gridRefW, fw, fh, s.visionFontSize, s.visionCols, s.customPixelChars, state.zoom);
    const { refCw, refCh, worldCols, worldRows, visCols, visRows, tokens: customTokens, isCustom, wideMode, wordMode } = deepGrid;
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

    dstCanvas.width = fit.w;
    dstCanvas.height = fit.h;
    const mctx = dstCanvas.getContext("2d");
    mctx.fillStyle = "#000000";
    mctx.fillRect(0, 0, fit.w, fit.h);
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = "high";

    if (!tileTintCanvas) tileTintCanvas = document.createElement("canvas");
    const ttctx = tileTintCanvas.getContext("2d");

    const outW = fit.w;
    const outH = fit.h;
    const tileW = outW / visCols;
    const tileH = outH / visRows;
    const maxIdx = VISION_CHARS.length - 1;
    const tokenLen = hiWordSp ? hiWordSp.slices : customTokens.length;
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

        let tokStr = null;
        let wordSlot = -1;
        if (isCustom) {
          if (gray <= 6) continue;
          if (hiWordSp) {
            wordSlot = ((tx % tokenLen) + tokenLen) % tokenLen;
          } else {
            tokStr = customTokens[tx % tokenLen];
          }
        } else {
          const dIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
          if (dIdx === 0) continue;
          tokStr = VISION_CHARS[dIdx];
        }

        const dx = ((tx - tx0) / visCols) * outW;
        const vx0 = Math.max(0, dx);
        const vx1 = Math.min(outW, dx + tileW);
        const vw = vx1 - vx0;
        if (vw <= 0.01) continue;

        if (hiWordSp) {
          const useMid = tileH < 64 && hiWordSp.midWordCanvas;
          const srcCanvasW = useMid ? hiWordSp.midWordCanvas : hiWordSp.hiWordCanvas;
          const srcSlW = useMid ? hiWordSp.midSliceW : hiWordSp.sliceW;
          const srcTexH = useMid ? hiWordSp.midH : hiWordSp.texH;
          const srcBlkW = useMid ? hiWordSp.midBlockW : hiWordSp.blockW;
          const sxTex = wordSlot * srcSlW + Math.max(0, ((vx0 - dx) / tileW) * srcSlW);
          const syTex = Math.max(0, ((vy0 - dy) / tileH) * srcTexH);
          const swTex = Math.min(srcBlkW - sxTex, Math.max(0.01, (vw / tileW) * srcSlW));
          const shTex = Math.min(srcTexH - syTex, Math.max(0.01, (vh / tileH) * srcTexH));
          const cwT = Math.min(768, Math.max(1, Math.ceil(vw)));
          const chT = Math.min(768, Math.max(1, Math.ceil(vh)));
          if (tileTintCanvas.width !== cwT || tileTintCanvas.height !== chT) {
            tileTintCanvas.width = cwT;
            tileTintCanvas.height = chT;
          }
          ttctx.globalCompositeOperation = "copy";
          ttctx.imageSmoothingEnabled = true;
          ttctx.imageSmoothingQuality = "high";
          ttctx.drawImage(srcCanvasW, sxTex, syTex, swTex, shTex, 0, 0, cwT, chT);
          ttctx.globalCompositeOperation = "source-in";
          ttctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ttctx.fillRect(0, 0, cwT, chT);
          ttctx.globalCompositeOperation = "source-over";

          mctx.globalAlpha = 1.0;
          mctx.drawImage(tileTintCanvas, 0, 0, cwT, chT, vx0, vy0, vw, vh);
          continue;
        }

        const sp = getHighResGlyphSprite(tokStr, isCustom ? wideMode : false, s.grayscale);
        const useMid = tileH < 64 && sp.midMaskCanvas;
        const srcTexW = useMid ? sp.midW : sp.texW;
        const srcTexH = useMid ? sp.midH : sp.texH;
        const srcMaskC = useMid ? sp.midMaskCanvas : sp.hiMaskCanvas;
        const srcColorC = useMid ? sp.midColorCanvas : sp.hiColorCanvas;
        const sxTex = Math.max(0, ((vx0 - dx) / tileW) * srcTexW);
        const syTex = Math.max(0, ((vy0 - dy) / tileH) * srcTexH);
        const swTex = Math.min(srcTexW - sxTex, Math.max(0.01, (vw / tileW) * srcTexW));
        const shTex = Math.min(srcTexH - syTex, Math.max(0.01, (vh / tileH) * srcTexH));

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
          ttctx.drawImage(srcMaskC, sxTex, syTex, swTex, shTex, 0, 0, cwT, chT);
          ttctx.globalCompositeOperation = "source-in";
          ttctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ttctx.fillRect(0, 0, cwT, chT);
          ttctx.globalCompositeOperation = "source-over";

          mctx.globalAlpha = tokSilWeight;
          mctx.drawImage(tileTintCanvas, 0, 0, cwT, chT, vx0, vy0, vw, vh);
        }

        if (tokReveal > 0.002) {
          mctx.globalAlpha = tokReveal;
          mctx.drawImage(srcColorC, sxTex, syTex, swTex, shTex, vx0, vy0, vw, vh);
        }
      }
    }
    mctx.globalAlpha = 1.0;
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
    const draggingFast = Boolean(state.activeSlider || !state.isImage);
    const maxSample = s.visionMode
      ? (draggingFast ? PERF.sampleVisionFast : PERF.sampleVisionStill)
      : (draggingFast ? PERF.sampleDirectFast : PERF.sampleDirectStill);
    const sc = Math.min(1.0, maxSample / Math.max(fit.w, fit.h, 1));
    const procW = Math.max(8, Math.round(fit.w * sc));
    const procH = Math.max(8, Math.round(fit.h * sc));

    const pKey = state.isImage
      ? `${state.rotVersion || 0}:${procW}x${procH}:${sx.toFixed(2)}:${sy.toFixed(2)}:${sw.toFixed(2)}:${sh.toFixed(2)}:${s.grayscale ? 1 : 0}:${s.brightness}:${s.contrast.toFixed(2)}:${s.sharpness.toFixed(2)}:${s.clarity.toFixed(2)}`
      : "";
    let procData;
    if (pKey && procCache.key === pKey && procCache.data) {
      procData = procCache.data;
    } else {
      workCanvas.width = procW;
      workCanvas.height = procH;
      const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
      wctx.imageSmoothingEnabled = state.zoom < 4.0;
      wctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, procW, procH);
      const rawData = wctx.getImageData(0, 0, procW, procH);
      procData = processPixels(rawData);
      if (pKey) {
        procCache.key = pKey;
        procCache.data = procData;
      }
    }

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
      const visObj = renderVisionSurface(procData, fit.w, fit.h);
      blitVisionCanvasToMediaCache(fit, visObj);
    } else {
      mctx.imageSmoothingEnabled = state.zoom < 4.0;
      mctx.drawImage(outCanvas, 0, 0, fit.w, fit.h);
    }

    state.mediaCacheDirty = false;
    state.cachedFit = { w: fit.w, h: fit.h };
    state.mediaCacheVersion++;
  }

  function ensureWaveSourceBuffer() {
    const mw = mediaCacheCanvas.width;
    const mh = mediaCacheCanvas.height;
    if (mw < 4 || mh < 4) return false;
    if (waveState.srcVersion === state.mediaCacheVersion && waveState.srcPixels) return true;
    const maxDim = Math.max(mw, mh);
    const sc = maxDim > 720 ? (720 / maxDim) : 1.0;
    const sw = Math.max(16, Math.round(mw * sc));
    const sh = Math.max(16, Math.round(mh * sc));
    if (waveSrcCanvas.width !== sw || waveSrcCanvas.height !== sh) {
      waveSrcCanvas.width = sw;
      waveSrcCanvas.height = sh;
    }
    const sctx = waveSrcCanvas.getContext("2d", { willReadFrequently: true });
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(mediaCacheCanvas, 0, 0, mw, mh, 0, 0, sw, sh);
    waveState.srcPixels = sctx.getImageData(0, 0, sw, sh).data;
    waveState.srcW = sw;
    waveState.srcH = sh;
    waveState.srcVersion = state.mediaCacheVersion;
    if (waveOutCanvas.width !== sw || waveOutCanvas.height !== sh || !waveState.outImg) {
      waveOutCanvas.width = sw;
      waveOutCanvas.height = sh;
      waveState.outImg = waveOutCanvas.getContext("2d").createImageData(sw, sh);
    }
    return true;
  }

  function spawnClickWave(clientX, clientY) {
    if (!state.settings.waveEnabled || state.mode !== "workspace") return;
    const fit = waveState.lastFit;
    if (!fit || fit.w < 10 || fit.h < 10) return;
    const rect = el.viewerCanvas.getBoundingClientRect();
    const scaleX = el.viewerCanvas.width / Math.max(1, rect.width);
    const scaleY = el.viewerCanvas.height / Math.max(1, rect.height);
    const px = (clientX - rect.left) * scaleX;
    const py = (clientY - rect.top) * scaleY;
    if (px < fit.x || px > fit.x + fit.w || py < fit.y || py > fit.y + fit.h) return;

    const u = Math.max(0, Math.min(1, (px - fit.x) / fit.w));
    const v = Math.max(0, Math.min(1, (py - fit.y) / fit.h));
    if (waveState.activeWaves.length >= 8) waveState.activeWaves.shift();
    waveState.activeWaves.push({ u, v, startMs: performance.now(), durationMs: 1450 });
    waveState.redrawQueued = true;
  }

  function updateHoverFromClientPos(clientX, clientY) {
    if (!state.settings.waveEnabled || state.mode !== "workspace") {
      if (waveState.hoverTarget.active) {
        waveState.hoverTarget.active = false;
        waveState.redrawQueued = true;
      }
      return;
    }
    const fit = waveState.lastFit;
    if (!fit || fit.w < 10 || fit.h < 10) {
      if (waveState.hoverTarget.active) {
        waveState.hoverTarget.active = false;
        waveState.redrawQueued = true;
      }
      return;
    }
    const rect = el.viewerCanvas.getBoundingClientRect();
    const scaleX = el.viewerCanvas.width / Math.max(1, rect.width);
    const scaleY = el.viewerCanvas.height / Math.max(1, rect.height);
    const px = (clientX - rect.left) * scaleX;
    const py = (clientY - rect.top) * scaleY;
    const inside = px >= fit.x && px <= fit.x + fit.w && py >= fit.y && py <= fit.y + fit.h;
    if (inside) {
      const nu = Math.max(0, Math.min(1, (px - fit.x) / fit.w));
      const nv = Math.max(0, Math.min(1, (py - fit.y) / fit.h));
      if (!waveState.hoverTarget.active || Math.abs(nu - waveState.hoverTarget.u) > 0.002 || Math.abs(nv - waveState.hoverTarget.v) > 0.002) {
        waveState.hoverTarget.active = true;
        waveState.hoverTarget.u = nu;
        waveState.hoverTarget.v = nv;
        waveState.redrawQueued = true;
      }
    } else if (waveState.hoverTarget.active) {
      waveState.hoverTarget.active = false;
      waveState.redrawQueued = true;
    }
  }

  function buildActiveWaveLayer(nowMs) {
    if (!state.settings.waveEnabled || !waveState.activeWaves.length) return false;
    if (!ensureWaveSourceBuffer()) return false;
    const w = waveState.srcW;
    const h = waveState.srcH;
    const src = waveState.srcPixels;
    const outImg = waveState.outImg;
    const dst = outImg.data;
    new Uint32Array(dst.buffer).fill(0);

    const minDim = Math.min(w, h);
    const diag = Math.hypot(w, h);
    const speedPx = diag * 0.54;
    const bandW = Math.max(26, minDim * 0.145);
    const envSpan = bandW * 1.48;
    const kFreq = (2.75 * Math.PI * 2.0) / bandW;
    const invSig2 = 1.0 / (2.0 * (bandW * 0.48) * (bandW * 0.48));
    const baseAmp = Math.max(5.5, minDim * 0.028);

    const prep = [];
    let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    for (let i = 0; i < waveState.activeWaves.length; i++) {
      const wv = waveState.activeWaves[i];
      const age = (nowMs - wv.startMs) * 0.001;
      const dur = wv.durationMs * 0.001;
      const progress = age / dur;
      if (progress >= 1.0) continue;
      const attack = Math.min(1.0, age / 0.055);
      const decay = 1.0 - progress;
      const fade = attack * decay * decay * (1.0 + 0.5 * progress);
      const fadeSmooth = attack * (1.0 - progress * progress * (3.0 - 2.0 * progress));
      const radius = speedPx * age;
      const cx = wv.u * w;
      const cy = wv.v * h;
      const rInner = Math.max(0, radius - envSpan);
      const rOuter = radius + envSpan;
      bx0 = Math.min(bx0, Math.max(0, Math.floor(cx - rOuter)));
      by0 = Math.min(by0, Math.max(0, Math.floor(cy - rOuter)));
      bx1 = Math.max(bx1, Math.min(w - 1, Math.ceil(cx + rOuter)));
      by1 = Math.max(by1, Math.min(h - 1, Math.ceil(cy + rOuter)));
      prep.push({ cx, cy, radius, rInner, rOuter, fade: Math.max(fade, fadeSmooth) * 0.5 + fadeSmooth * 0.5 });
    }
    if (!prep.length || bx1 < bx0 || by1 < by0) return false;

    const wMax = w - 1;
    const hMax = h - 1;
    const nw = prep.length;
    for (let y = by0; y <= by1; y++) {
      const rowOff = y * w * 4;
      for (let x = bx0; x <= bx1; x++) {
        let dispX = 0.0;
        let dispY = 0.0;
        let caustic = 0.0;
        let maskAcc = 0.0;

        for (let i = 0; i < nw; i++) {
          const pw = prep[i];
          const dx = x - pw.cx;
          const dy = y - pw.cy;
          const dSq = dx * dx + dy * dy;
          if (dSq > pw.rOuter * pw.rOuter || dSq < pw.rInner * pw.rInner) continue;
          const d = Math.sqrt(dSq);
          const diff = d - pw.radius;
          const env = Math.exp(-diff * diff * invSig2) * pw.fade;
          if (env < 0.015) continue;
          const phase = diff * kFreq;
          const amp = baseAmp * env * Math.cos(phase);
          const slope = -Math.sin(phase) * env;
          const invD = d > 0.75 ? (1.0 / d) : 0.0;
          dispX += dx * invD * amp;
          dispY += dy * invD * amp;
          caustic += slope;
          maskAcc = Math.max(maskAcc, Math.min(1.0, env * 1.65));
        }

        if (maskAcc <= 0.015) continue;
        const sx = Math.max(0.0, Math.min(wMax, x - dispX));
        const sy = Math.max(0.0, Math.min(hMax, y - dispY));
        const x0 = sx | 0;
        const y0 = sy | 0;
        const x1 = x0 < wMax ? x0 + 1 : x0;
        const y1 = y0 < hMax ? y0 + 1 : y0;
        const fx = sx - x0;
        const fy = sy - y0;
        const invFx = 1.0 - fx;
        const invFy = 1.0 - fy;
        const w00 = invFx * invFy;
        const w10 = fx * invFy;
        const w01 = invFx * fy;
        const w11 = fx * fy;

        const p00 = (y0 * w + x0) * 4;
        const p10 = (y0 * w + x1) * 4;
        const p01 = (y1 * w + x0) * 4;
        const p11 = (y1 * w + x1) * 4;

        let r = src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11;
        let g = src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11;
        let b = src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11;

        if (caustic > 0.0) {
          r += caustic * 32.0;
          g += caustic * 44.0;
          b += caustic * 54.0;
        } else {
          r += caustic * 18.0;
          g += caustic * 16.0;
          b += caustic * 12.0;
        }

        const di = rowOff + x * 4;
        dst[di] = r < 0 ? 0 : (r > 255 ? 255 : Math.round(r));
        dst[di + 1] = g < 0 ? 0 : (g > 255 ? 255 : Math.round(g));
        dst[di + 2] = b < 0 ? 0 : (b > 255 ? 255 : Math.round(b));
        dst[di + 3] = Math.min(255, Math.round(maskAcc * 255));
      }
    }

    const octx = waveOutCanvas.getContext("2d");
    octx.putImageData(outImg, 0, 0, bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1);
    return true;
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

    // Smoothly animate Interactive Hover Effect (gentle pop-up + cursor soft glow) & active Click Ripples
    const dtWave = waveState.lastAnimMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - waveState.lastAnimMs) * 0.001)) : 0.016;
    waveState.lastAnimMs = nowMs;
    const hTarget = (state.settings.waveEnabled && waveState.hoverTarget.active) ? 1.0 : 0.0;
    const hEase = 1.0 - Math.exp(-dtWave * 11.0);
    let waveAnimating = false;
    if (Math.abs(waveState.hoverAmount - hTarget) > 0.002) {
      waveState.hoverAmount += (hTarget - waveState.hoverAmount) * hEase;
      if (Math.abs(waveState.hoverAmount - hTarget) <= 0.002) waveState.hoverAmount = hTarget;
      waveAnimating = true;
    } else if (waveState.hoverAmount !== hTarget) {
      waveState.hoverAmount = hTarget;
      waveAnimating = true;
    }
    if (waveState.hoverTarget.active) {
      const pEase = 1.0 - Math.exp(-dtWave * 16.0);
      if (Math.abs(waveState.hoverU - waveState.hoverTarget.u) > 0.0005 || Math.abs(waveState.hoverV - waveState.hoverTarget.v) > 0.0005) {
        waveState.hoverU += (waveState.hoverTarget.u - waveState.hoverU) * pEase;
        waveState.hoverV += (waveState.hoverTarget.v - waveState.hoverV) * pEase;
        waveAnimating = true;
      }
    }

    if (waveState.activeWaves.length > 0) {
      if (!state.settings.waveEnabled) {
        waveState.activeWaves.length = 0;
        waveAnimating = true;
      } else {
        for (let i = waveState.activeWaves.length - 1; i >= 0; i--) {
          if (nowMs - waveState.activeWaves[i].startMs >= waveState.activeWaves[i].durationMs) {
            waveState.activeWaves.splice(i, 1);
          }
        }
        waveAnimating = true;
      }
    }

    const needDraw = renderQueued || state.lastHighResForce || videoAdvanced || waveAnimating || waveState.redrawQueued;
    if (!needDraw) return;

    renderQueued = false;
    waveState.redrawQueued = false;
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
    waveState.lastFit = fit;

    const fullRebuildNeeded = state.mediaCacheDirty || !state.cachedFit || state.cachedFit.w !== fit.w || state.cachedFit.h !== fit.h;
    if (fullRebuildNeeded) {
      rebuildMediaCache(fit, cw, ch, fw, fh);
    }

    const vctx = el.viewerCanvas.getContext("2d");
    vctx.clearRect(0, 0, cw, ch);

    if (mediaCacheCanvas.width > 0 && mediaCacheCanvas.height > 0) {
      const hAmt = state.settings.waveEnabled ? waveState.hoverAmount : 0.0;
      const popScale = 1.0 + 0.015 * hAmt;
      const pw = Math.round(fit.w * popScale);
      const ph = Math.round(fit.h * popScale);
      const px = Math.round(fit.x - (pw - fit.w) * 0.5);
      const py = Math.round(fit.y - (ph - fit.h) * 0.5 - 2.2 * hAmt);

      vctx.save();
      if (hAmt > 0.004) {
        vctx.shadowColor = `rgba(56, 189, 248, ${(0.24 * hAmt).toFixed(3)})`;
        vctx.shadowBlur = 22 * hAmt;
        vctx.shadowOffsetY = 6 * hAmt;
      }
      vctx.drawImage(mediaCacheCanvas, 0, 0, mediaCacheCanvas.width, mediaCacheCanvas.height, px, py, pw, ph);
      vctx.restore();

      const hasWave = state.settings.waveEnabled && waveState.activeWaves.length > 0 && buildActiveWaveLayer(nowMs);
      if (hasWave || hAmt > 0.004) {
        vctx.save();
        vctx.beginPath();
        vctx.rect(px, py, pw, ph);
        vctx.clip();

        if (hasWave) {
          vctx.imageSmoothingEnabled = true;
          vctx.imageSmoothingQuality = "high";
          vctx.drawImage(waveOutCanvas, 0, 0, waveState.srcW, waveState.srcH, px, py, pw, ph);
        }

        if (hAmt > 0.004) {
          const gx = px + waveState.hoverU * pw;
          const gy = py + waveState.hoverV * ph;
          const gr = Math.max(48, Math.min(pw, ph) * 0.28);
          const grad = vctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
          grad.addColorStop(0.0, `rgba(224, 242, 254, ${(0.14 * hAmt).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(56, 189, 248, ${(0.065 * hAmt).toFixed(3)})`);
          grad.addColorStop(1.0, "rgba(56, 189, 248, 0)");
          vctx.globalCompositeOperation = "screen";
          vctx.fillStyle = grad;
          vctx.fillRect(px, py, pw, ph);
        }
        vctx.restore();

        if (hAmt > 0.004) {
          vctx.save();
          vctx.strokeStyle = `rgba(125, 211, 252, ${(0.28 * hAmt).toFixed(3)})`;
          vctx.lineWidth = 1;
          vctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
          vctx.restore();
        }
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

  // ---------------- Pointer Pinch-Zoom, Hover Glow, Click Ripple & Pan ----------------
  const activePointers = new Map();
  let lastSinglePos = null;
  let lastPinchDist = null;
  let clickDownOrigin = null;
  let clickDownMoved = false;

  el.viewerCanvas.addEventListener("pointerdown", e => {
    try { el.viewerCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    updateHoverFromClientPos(e.clientX, e.clientY);
    if (activePointers.size === 1) {
      lastSinglePos = { x: e.clientX, y: e.clientY };
      clickDownOrigin = { id: e.pointerId, x: e.clientX, y: e.clientY };
      clickDownMoved = false;
      lastPinchDist = null;
    } else if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      clickDownMoved = true;
    }
  });

  el.viewerCanvas.addEventListener("pointermove", e => {
    updateHoverFromClientPos(e.clientX, e.clientY);
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (clickDownOrigin && clickDownOrigin.id === e.pointerId && !clickDownMoved) {
      if (Math.hypot(e.clientX - clickDownOrigin.x, e.clientY - clickDownOrigin.y) > 5) {
        clickDownMoved = true;
      }
    }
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
    if (
      e.type === "pointerup" &&
      clickDownOrigin &&
      clickDownOrigin.id === e.pointerId &&
      !clickDownMoved &&
      activePointers.size === 1 &&
      (e.button === 0 || e.pointerType !== "mouse")
    ) {
      spawnClickWave(e.clientX, e.clientY);
    }
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 1) {
      const [remaining] = activePointers.values();
      lastSinglePos = { x: remaining.x, y: remaining.y };
      clickDownOrigin = null;
    } else {
      lastSinglePos = null;
      clickDownOrigin = null;
    }
  };
  el.viewerCanvas.addEventListener("pointerup", endPointer);
  el.viewerCanvas.addEventListener("pointercancel", e => {
    waveState.hoverTarget.active = false;
    waveState.redrawQueued = true;
    endPointer(e);
  });
  el.viewerCanvas.addEventListener("pointerleave", () => {
    if (waveState.hoverTarget.active) {
      waveState.hoverTarget.active = false;
      waveState.redrawQueued = true;
    }
  });

  el.viewerCanvas.addEventListener("wheel", e => {
    e.preventDefault();
    const steps = -e.deltaY / 100;
    if (steps !== 0) {
      applyZoomAt(Math.pow(ZOOM_STEP, Math.max(-3, Math.min(3, steps))), e.clientX, e.clientY);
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
    if (state.settings.visionMode && !hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars))) {
      state.settings.visionFontSize = DEFAULTS.visionFontSize;
    }
    state.statusText = `Vision Pixel Engine ${state.settings.visionMode ? "Enabled" : "Disabled"}`;
    syncUIState();
    requestRender(true);
  });

  if (el.chkWave) {
    el.chkWave.addEventListener("change", () => {
      state.settings.waveEnabled = el.chkWave.checked;
      if (!state.settings.waveEnabled) {
        waveState.activeWaves.length = 0;
        waveState.hoverTarget.active = false;
      }
      waveState.redrawQueued = true;
      state.statusText = `Wave Effect ${state.settings.waveEnabled ? "Enabled" : "Disabled"}`;
      syncUIState();
    });
  }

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

  function setSaveBusy(busy, labelText = null) {
    isExportingMedia = busy;
    if (el.topSave) {
      el.topSave.disabled = busy;
      const sp = el.topSave.querySelector("span");
      if (sp) sp.textContent = labelText || "Save Image";
    }
    if (el.btnExportMedia) el.btnExportMedia.disabled = busy;
  }

  function saveHighQualityMedia() {
    if (!state.isImage || isExportingMedia || !state.srcWidth || !state.srcHeight) return;
    const base = (state.filename || "JEETU_VISION").replace(/\.[^.]+$/, "");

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
  }

  if (el.topSave) el.topSave.addEventListener("click", saveHighQualityMedia);
  el.btnExportMedia.addEventListener("click", saveHighQualityMedia);

  el.btnResetTools.addEventListener("click", () => {
    const prevHadEmoji = hasAnyEmojiToken(parseCustomGlyphTokens(state.settings.customPixelChars));
    state.settings.visionMode = DEFAULTS.visionMode;
    state.settings.waveEnabled = DEFAULTS.waveEnabled;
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
    waveState.redrawQueued = true;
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
