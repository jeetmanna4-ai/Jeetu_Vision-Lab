/* Jeetu Vision Lab — Responsive Mobile & Laptop Engine */
(() => {
  "use strict";

  const TARGET_VIDEO_FPS = 160;
  const VISION_CHARS = " .:-=+*#%@";
  const DEFAULT_ZOOM = 1.10;
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 200.0;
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

  const DEFAULTS = {
    grayscale: false,
    speed: 2.0,
    brightness: 0.0,
    contrast: 1.08,
    sharpness: 0.20,
    clarity: 0.20,
    rotationSteps: 0,
    visionMode: true,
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
    { key: "contrast", label: "Contrast", min: 0.2, max: 2.5, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
    { key: "sharpness", label: "Sharpness", min: 0, max: 2.0, step: 0.01, fmt: v => `${Math.round(v * 50)}%` },
    { key: "clarity", label: "Clarity", min: 0, max: 2.0, step: 0.01, fmt: v => `${Math.round(v * 50)}%` },
  ];

  const SETTINGS_SLIDERS = [
    { key: "visionCols", label: "Vision Grid Columns", min: 40, max: 200, step: 1, fmt: v => `${Math.round(v)}` },
    { key: "visionFontSize", label: "Vision Font Size", min: 4, max: 18, step: 1, fmt: v => `${Math.round(v)}pt` },
    { key: "brightnessBoost", label: "Vision Color Boost", min: 0.6, max: 2.0, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
    { key: "colorGamma", label: "Vision Gamma", min: 0.4, max: 1.4, step: 0.01, fmt: v => `${v.toFixed(2)}` },
    { key: "saturationBoost", label: "Vision Saturation", min: 0.4, max: 1.8, step: 0.01, fmt: v => `${v.toFixed(2)}x` },
  ];

  const ALL_SLIDER_SPECS = [...CHANGES_SLIDERS, ...SETTINGS_SLIDERS];

  const state = {
    mode: "upload", // "upload" | "workspace"
    tab: "changes",
    sheetOpen: false,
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
  };

  // Offscreen canvases for fast proxy processing & Vision engine
  const origCanvas = document.createElement("canvas");
  const rotCanvas = document.createElement("canvas");
  const workCanvas = document.createElement("canvas");
  const outCanvas = document.createElement("canvas");
  const visionCanvas = document.createElement("canvas");
  const glyphAtlasCache = new Map();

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
    muteBtn: document.getElementById("btn-video-mute"),
    statusText: document.getElementById("status-bar-text"),
    controlPanel: document.getElementById("control-panel"),
    sheetClose: document.getElementById("btn-sheet-close"),
    panelTitle: document.getElementById("panel-title"),
    chkGray: document.getElementById("chk-grayscale"),
    chkVision: document.getElementById("chk-vision"),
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
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add("hidden"), 2800);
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
    return state.settings.visionMode !== DEFAULTS.visionMode;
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

      input.addEventListener("pointerdown", () => { state.activeSlider = s.key; });
      input.addEventListener("input", () => {
        if (s.videoOnly && state.isImage) return;
        state.settings[s.key] = parseFloat(input.value);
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
        if (s.key !== "speed") requestRender(true);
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
          state.statusText = "Reset Playback Speed to 2x";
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

  function syncUIState() {
    el.chkGray.checked = state.settings.grayscale;
    el.chkVision.checked = state.settings.visionMode;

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
    el.zoomPct.textContent = `${Math.round(state.zoom * 100).toLocaleString()}%`;
    if (el.zoomSlider && state.activeSlider !== "zoom") {
      el.zoomSlider.value = String(Math.round(zoomToSliderT(state.targetZoom) * 1000));
    }
    el.statusText.textContent = state.statusText;
    el.exportLabel.textContent = state.isImage ? "Save High Quality Image" : "Save High Quality Video";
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
    if (!state.isImage) el.hiddenVideo.currentTime = 0;
    refreshRotatedCanvas();
    resetZoom();
    state.analysisDirty = true;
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
        el.muteBtn.classList.add("hidden");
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
        el.previewVid.play().catch(() => {});
        state.statusText = `LOADED VIDEO (${TARGET_VIDEO_FPS} FPS): ${state.filename}`;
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
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
  }

  function unloadMedia() {
    cleanupMediaUrls();
    state.mode = "upload";
    state.filename = "";
    state.srcWidth = 0;
    state.srcHeight = 0;
    el.uploadScreen.classList.add("active");
    el.workspaceScreen.classList.remove("active");
    el.dropzone.classList.remove("hidden");
    el.previewWrap.classList.add("hidden");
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

    if (!state.isImage && state.objectUrl) {
      el.hiddenVideo.src = state.objectUrl;
      el.hiddenVideo.loop = true;
      el.hiddenVideo.muted = true;
      el.hiddenVideo.play().catch(() => {});
      el.muteBtn.classList.remove("hidden");
      el.muteBtn.textContent = "Unmute";
    } else {
      el.muteBtn.classList.add("hidden");
    }

    resetZoom(true);
    state.analysisDirty = true;
    state.sheetOpen = false;
    el.controlPanel.classList.remove("sheet-open");
    syncUIState();
    resizeCanvasToViewport();
    startRenderLoop();
  }

  // ---------------- Zoom & Pan Math ----------------
  function getFitRect(fw, fh, cw, ch) {
    const pad = isMobileLayout() ? 10 : 24;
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
    const fit = getFitRect(dw, dh, rect.width, rect.height);
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.targetZoom * factor));
    const rx = Math.max(0, Math.min(1, (clientX - rect.left - fit.x) / Math.max(1, fit.w)));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top - fit.y) / Math.max(1, fit.h)));

    if (newZoom <= 1.0001) {
      state.targetZoom = newZoom;
      state.targetPanX = 0;
      state.targetPanY = 0;
    } else {
      const oldVw = dw / Math.max(1, state.targetZoom);
      const oldVh = dh / Math.max(1, state.targetZoom);
      const imgX = state.targetPanX + rx * oldVw;
      const imgY = state.targetPanY + ry * oldVh;
      const newVw = dw / newZoom;
      const newVh = dh / newZoom;
      const [npx, npy] = clampPan(imgX - rx * newVw, imgY - ry * newVh, newZoom, dw, dh);
      state.targetZoom = newZoom;
      state.targetPanX = npx;
      state.targetPanY = npy;
    }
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

  function getGlyphAtlas(fontSize) {
    if (glyphAtlasCache.has(fontSize)) return glyphAtlasCache.get(fontSize);
    const probe = document.createElement("canvas").getContext("2d");
    probe.font = `bold ${fontSize}px Consolas, "Courier New", monospace`;
    const cw = Math.max(3, Math.ceil(probe.measureText("A").width));
    const ch = Math.max(4, Math.ceil(fontSize * 1.15));

    const masks = [];
    const gc = document.createElement("canvas");
    gc.width = cw;
    gc.height = ch;
    const gctx = gc.getContext("2d", { willReadFrequently: true });
    gctx.font = `bold ${fontSize}px Consolas, "Courier New", monospace`;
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
      masks.push(alpha);
    }

    const entry = { cw, ch, masks };
    glyphAtlasCache.set(fontSize, entry);
    return entry;
  }

  function renderVisionSurface(procImageData, targetW, targetH, forceFontSize = null, forceCols = null) {
    const s = state.settings;
    const fontSize = forceFontSize != null
      ? Math.min(72, Math.max(4, Math.round(forceFontSize)))
      : Math.min(72, Math.max(4, Math.round(s.visionFontSize * Math.pow(Math.max(1.0, state.zoom), 0.42))));
    const { cw, ch, masks } = getGlyphAtlas(fontSize);
    const cols = forceCols != null
      ? Math.max(16, Math.min(240, Math.round(forceCols)))
      : Math.max(8, Math.floor(targetW / cw));
    const rows = forceCols != null
      ? Math.max(8, Math.round((cols * procImageData.height * cw) / Math.max(1, procImageData.width * ch)))
      : Math.max(8, Math.floor(targetH / ch));

    // Downsample procImageData to (cols x rows) grid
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
    const isColor = !s.grayscale;

    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        const si = (ry * cols + cx) * 4;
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

        const charIdx = Math.min(maxIdx, Math.max(0, Math.round((gray / 255) * maxIdx)));
        const mask = masks[charIdx];

        const baseY = ry * ch;
        const baseX = cx * cw;
        for (let my = 0; my < ch; my++) {
          const dstRow = ((baseY + my) * outW + baseX) * 4;
          const mRow = my * cw;
          for (let mx = 0; mx < cw; mx++) {
            const m = mask[mRow + mx];
            const di = dstRow + mx * 4;
            if (m > 0) {
              dst[di] = (cr * m) >> 8;
              dst[di + 1] = (cg * m) >> 8;
              dst[di + 2] = (cb * m) >> 8;
            } else {
              dst[di] = 6;
              dst[di + 1] = 8;
              dst[di + 2] = 12;
            }
            dst[di + 3] = 255;
          }
        }
      }
    }

    actx.putImageData(destImg, 0, 0);
    return { canvas: visionCanvas, outW, outH };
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
    if (forceHighRes) state.lastHighResForce = true;
    renderQueued = true;
  }

  function renderFrame() {
    if (state.mode !== "workspace") return;
    const cw = el.viewerCanvas.width;
    const ch = el.viewerCanvas.height;
    if (cw < 10 || ch < 10) return;

    // Update video frame onto origCanvas / rotCanvas cleanly
    if (!state.isImage && el.hiddenVideo.readyState >= 2) {
      const vt = el.hiddenVideo.currentTime;
      if (vt !== state.lastVideoTime) {
        state.lastVideoTime = vt;
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(el.hiddenVideo, 0, 0, state.srcWidth, state.srcHeight);
        refreshRotatedCanvas();
        renderQueued = true;
      }
    }

    // Smooth zoom/pan interpolation
    const zoomAnimating =
      Math.abs(state.zoom - state.targetZoom) > Math.max(1e-3, state.targetZoom * 1e-4) ||
      Math.abs(state.panX - state.targetPanX) > 0.02 ||
      Math.abs(state.panY - state.targetPanY) > 0.02;

    if (zoomAnimating) {
      state.zoom += (state.targetZoom - state.zoom) * 0.30;
      state.panX += (state.targetPanX - state.panX) * 0.30;
      state.panY += (state.targetPanY - state.panY) * 0.30;
      if (Math.abs(state.zoom - state.targetZoom) <= Math.max(1e-3, state.targetZoom * 1e-4)) {
        state.zoom = state.targetZoom;
        state.panX = state.targetPanX;
        state.panY = state.targetPanY;
      }
      renderQueued = true;
      el.zoomPct.textContent = `${Math.round(state.zoom * 100).toLocaleString()}%`;
      if (el.zoomSlider && state.activeSlider !== "zoom") {
        el.zoomSlider.value = String(Math.round(zoomToSliderT(state.zoom) * 1000));
      }
    }

    if (!renderQueued && !state.lastHighResForce) return;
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
    const vctx = el.viewerCanvas.getContext("2d");
    vctx.clearRect(0, 0, cw, ch);

    // Determine visible region in source image (viewport culling enables smooth 200x deep zoom!)
    let sx = 0, sy = 0, sw = fw, sh = fh;
    if (state.zoom > 1.001) {
      sw = Math.max(1, fw / state.zoom);
      sh = Math.max(1, fh / state.zoom);
      sx = Math.max(0, Math.min(fw - 1, state.panX));
      sy = Math.max(0, Math.min(fh - 1, state.panY));
      sw = Math.min(fw - sx, Math.max(1, sw));
      sh = Math.min(fh - sy, Math.max(1, sh));
    }

    // Choose crisp processing resolution (proxy during active slider drags, high-res on release)
    const draggingFast = Boolean(state.activeSlider || !state.isImage);
    const maxSample = state.settings.visionMode ? (draggingFast ? 360 : 520) : (draggingFast ? 640 : 1080);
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

    if (state.settings.visionMode) {
      const { canvas: vis, outW, outH } = renderVisionSurface(procData, fit.w, fit.h);
      vctx.fillStyle = "#06080c";
      vctx.fillRect(fit.x, fit.y, fit.w, fit.h);
      if (outW <= fit.w && outH <= fit.h) {
        const dx = fit.x + Math.floor((fit.w - outW) / 2);
        const dy = fit.y + Math.floor((fit.h - outH) / 2);
        vctx.imageSmoothingEnabled = false;
        vctx.drawImage(vis, dx, dy);
      } else {
        vctx.imageSmoothingEnabled = true;
        vctx.drawImage(vis, 0, 0, outW, outH, fit.x, fit.y, fit.w, fit.h);
      }
    } else {
      outCanvas.width = procW;
      outCanvas.height = procH;
      outCanvas.getContext("2d").putImageData(procData, 0, 0);
      vctx.imageSmoothingEnabled = state.zoom < 4.0;
      vctx.drawImage(outCanvas, fit.x, fit.y, fit.w, fit.h);
    }

    vctx.strokeStyle = "rgba(148, 187, 255, 0.24)";
    vctx.lineWidth = 1;
    vctx.strokeRect(fit.x + 0.5, fit.y + 0.5, fit.w - 1, fit.h - 1);
  }

  function startRenderLoop() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    const tick = () => {
      if (state.mode !== "workspace") return;
      renderFrame();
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
      const hqFont = Math.max(16, Math.min(32, Math.round(state.settings.visionFontSize * 2.5)));
      const { canvas: vis, outW, outH } = renderVisionSurface(procData, pw, ph, hqFont, state.settings.visionCols);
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
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function setSaveBusy(busy, labelText = "Save") {
    isExportingMedia = busy;
    if (el.topSave) {
      el.topSave.disabled = busy;
      const sp = el.topSave.querySelector("span");
      if (sp) sp.textContent = labelText;
    }
    if (el.btnExportMedia) el.btnExportMedia.disabled = busy;
  }

  function saveHighQualityMedia() {
    if (isExportingMedia || !state.srcWidth || !state.srcHeight) return;
    const base = (state.filename || "JEETU_VISION").replace(/\.[^.]+$/, "");

    if (state.isImage) {
      setSaveBusy(true, "Saving...");
      const hqCanvas = document.createElement("canvas");
      renderHQCanvasFromRotated(rotCanvas, hqCanvas, state.settings.visionMode ? 1280 : 3840);
      hqCanvas.toBlob(blob => {
        setSaveBusy(false, "Save");
        if (!blob) {
          showToast("Failed to save high-quality image.");
          return;
        }
        const dlName = `${base}_HQ.png`;
        triggerBlobDownload(blob, dlName);
        state.statusText = `Saved HQ Image (${hqCanvas.width}x${hqCanvas.height}): ${dlName}`;
        syncUIState();
      }, "image/png", 1.0);
      return;
    }

    // High-Quality Video Export via MediaRecorder when available (falls back to HQ frame PNG)
    const canRecord = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
    if (!canRecord || !Number.isFinite(el.hiddenVideo.duration) || el.hiddenVideo.duration <= 0) {
      const snapCanvas = document.createElement("canvas");
      renderHQCanvasFromRotated(rotCanvas, snapCanvas, 2560);
      snapCanvas.toBlob(blob => {
        if (blob) {
          triggerBlobDownload(blob, `${base}_HQ_FRAME.png`);
          state.statusText = `Saved HQ Frame PNG: ${base}_HQ_FRAME.png`;
          syncUIState();
        }
      }, "image/png", 1.0);
      return;
    }

    const mimeCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || "";
    const hqVidCanvas = document.createElement("canvas");
    renderHQCanvasFromRotated(rotCanvas, hqVidCanvas, 1280);
    const stream = hqVidCanvas.captureStream(30);
    const opts = mimeType ? { mimeType, videoBitsPerSecond: 12000000 } : { videoBitsPerSecond: 12000000 };
    const recorder = new MediaRecorder(stream, opts);
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

    const wasLoop = el.hiddenVideo.loop;
    const prevRate = el.hiddenVideo.playbackRate;
    setSaveBusy(true, "Saving...");
    state.statusText = "Recording High Quality Video...";
    syncUIState();

    let recActive = true;
    const finishRecording = () => {
      if (!recActive) return;
      recActive = false;
      el.hiddenVideo.loop = wasLoop;
      el.hiddenVideo.playbackRate = prevRate;
      el.hiddenVideo.play().catch(() => {});
      if (recorder.state !== "inactive") recorder.stop();
    };

    recorder.onstop = () => {
      setSaveBusy(false, "Save");
      const outMime = recorder.mimeType || "video/webm";
      const ext = outMime.includes("mp4") ? "mp4" : "webm";
      const dlName = `${base}_HQ.${ext}`;
      const blob = new Blob(chunks, { type: outMime });
      triggerBlobDownload(blob, dlName);
      state.statusText = `Saved HQ Video: ${dlName}`;
      syncUIState();
    };

    el.hiddenVideo.pause();
    el.hiddenVideo.loop = false;
    el.hiddenVideo.currentTime = 0;
    el.hiddenVideo.playbackRate = state.settings.speed;
    el.hiddenVideo.addEventListener("ended", finishRecording, { once: true });

    const maxWaitMs = Math.min(30000, Math.max(2500, Math.ceil((el.hiddenVideo.duration / Math.max(0.5, state.settings.speed)) * 1000) + 1200));
    setTimeout(finishRecording, maxWaitMs);

    recorder.start(100);
    el.hiddenVideo.play().catch(() => {});

    const pumpVideoFrame = () => {
      if (!recActive) return;
      if (el.hiddenVideo.readyState >= 2) {
        origCanvas.width = state.srcWidth;
        origCanvas.height = state.srcHeight;
        origCanvas.getContext("2d", { willReadFrequently: true }).drawImage(el.hiddenVideo, 0, 0, state.srcWidth, state.srcHeight);
        refreshRotatedCanvas();
        const fw = rotCanvas.width || state.srcWidth;
        const fh = rotCanvas.height || state.srcHeight;
        const sc = Math.min(1.0, 1280 / Math.max(fw, fh));
        const pw = Math.max(8, Math.round(fw * sc));
        const ph = Math.max(8, Math.round(fh * sc));
        workCanvas.width = pw;
        workCanvas.height = ph;
        const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
        wctx.drawImage(rotCanvas, 0, 0, fw, fh, 0, 0, pw, ph);
        const procData = processPixels(wctx.getImageData(0, 0, pw, ph));
        if (state.settings.visionMode) {
          const hqFont = Math.max(10, Math.min(20, Math.round(state.settings.visionFontSize * 1.6)));
          const { canvas: vis } = renderVisionSurface(procData, pw, ph, hqFont, state.settings.visionCols);
          if (hqVidCanvas.width === vis.width && hqVidCanvas.height === vis.height) {
            hqVidCanvas.getContext("2d").drawImage(vis, 0, 0);
          }
        } else if (hqVidCanvas.width === pw && hqVidCanvas.height === ph) {
          hqVidCanvas.getContext("2d").putImageData(procData, 0, 0);
        }
      }
      if (recActive) requestAnimationFrame(pumpVideoFrame);
    };
    requestAnimationFrame(pumpVideoFrame);
  }

  if (el.topSave) el.topSave.addEventListener("click", saveHighQualityMedia);
  el.btnExportMedia.addEventListener("click", saveHighQualityMedia);

  el.btnResetTools.addEventListener("click", () => {
    state.settings.visionMode = DEFAULTS.visionMode;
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

  el.zoomOut.addEventListener("click", () => {
    const r = el.viewerCanvas.getBoundingClientRect();
    applyZoomAt(1 / ZOOM_STEP, r.left + r.width / 2, r.top + r.height / 2);
  });
  el.zoomIn.addEventListener("click", () => {
    const r = el.viewerCanvas.getBoundingClientRect();
    applyZoomAt(ZOOM_STEP, r.left + r.width / 2, r.top + r.height / 2);
  });
  if (el.zoomSlider) {
    el.zoomSlider.addEventListener("input", () => {
      state.activeSlider = "zoom";
      setZoomCentered(sliderTToZoom(Number(el.zoomSlider.value) / 1000), false);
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
  el.muteBtn.addEventListener("click", () => {
    el.hiddenVideo.muted = !el.hiddenVideo.muted;
    el.muteBtn.textContent = el.hiddenVideo.muted ? "Unmute" : "Mute";
  });

  window.addEventListener("resize", () => {
    if (state.mode === "workspace") {
      resizeCanvasToViewport();
      requestRender(true);
    }
  });

  window.addEventListener("keydown", e => {
    if (state.mode !== "workspace") return;
    if (e.key === "0" || e.key.toLowerCase() === "f") resetZoom(false);
    else if (e.key === "1") zoomTo100();
    else if (e.key.toLowerCase() === "r") resetAllSettings();
  });

  syncUIState();
})();
