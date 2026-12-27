import ctypes
import math
import os
import queue
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import filedialog
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
import pygame

# Enable crisp DPI rendering on Windows 11 where supported
try:
    ctypes.windll.shcore.SetProcessDpiAwareness(1)
except Exception:
    pass

# Default settings applied from startup and restored by Reset
TARGET_VIDEO_FPS = 160
DEFAULT_COLS = 120
VISION_CHARS = " .:-=+*#%@"
FONT_SIZE = 6
BRIGHTNESS_BOOST = 1.25
COLOR_GAMMA = 0.82
SATURATION_BOOST = 1.12

DEFAULT_BRIGHTNESS = 0.0
DEFAULT_CONTRAST = 1.08
DEFAULT_SHARPNESS = 0.20
DEFAULT_CLARITY = 0.20
DEFAULT_PLAYBACK_SPEED = 1.0
DEFAULT_VISION_MODE = True

# Zoom limits
DEFAULT_ZOOM = 1.00
MIN_ZOOM = 0.25
MAX_ZOOM = 200.0
ZOOM_STEP = 1.22
ZOOM_LOG_RATIO = math.log(MAX_ZOOM / MIN_ZOOM)


def zoom_to_t(zoom):
    z = max(MIN_ZOOM, min(MAX_ZOOM, float(zoom)))
    return math.log(z / MIN_ZOOM) / ZOOM_LOG_RATIO


def t_to_zoom(t):
    tc = max(0.0, min(1.0, float(t)))
    return MIN_ZOOM * math.exp(tc * ZOOM_LOG_RATIO)

# Supported file formats
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff", ".tif"}
VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}
SUPPORTED_EXTENSIONS = IMAGE_EXTENSIONS | VIDEO_EXTENSIONS

# Layout dimensions
TOPBAR_H = 48
LEFT_SIDEBAR_W = 212
RIGHT_SIDEBAR_W = 300
CONTROL_BAR_H = 52

# Transparent Frosted Glass Dashboard Palette (Obsidian + Cyan/Indigo Studio)
COL_BG = (6, 10, 20)            # #060A14
COL_PANEL = (14, 24, 46)        # #0E182E (blitted with alpha)
COL_CARD = (24, 39, 70)         # #182746 (blitted with alpha)
COL_CARD_HOVER = (38, 61, 108)  # #263D6C
COL_BORDER = (52, 74, 118)      # subtle glass rim
COL_BORDER_LIGHT = (98, 136, 198)
COL_GLASS_RIM = (148, 187, 255)
COL_ACCENT = (14, 165, 233)     # #0EA5E9 (Luminous Sky-Cyan)
COL_ACCENT_HOVER = (56, 189, 248)
COL_ACCENT_SOFT = (18, 48, 86)
COL_INDIGO = (99, 102, 241)     # #6366F1
COL_GREEN = (16, 185, 129)      # #10B981
COL_GREEN_SOFT = (14, 52, 44)
COL_AMBER = (245, 158, 11)      # #F59E0B
COL_RED = (244, 63, 94)         # #F43F5E
COL_RED_SOFT = (66, 22, 38)
COL_TEXT = (241, 245, 249)      # #F1F5F9
COL_TEXT_MUTED = (159, 176, 199)
COL_TEXT_DIM = (100, 116, 139)
COL_TRACK = (46, 66, 106)


# ===========================================================================
# Existing Python Backend Functions (Preserved & Integrated)
# ===========================================================================

def choose_media_file(initial_dir=None):
    """Open a native file picker dialog so the user can select an image or video."""
    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    file_path = filedialog.askopenfilename(
        title="Upload Image or Video",
        initialdir=initial_dir or os.getcwd(),
        filetypes=[
            (
                "Images & Videos",
                "*.png *.jpg *.jpeg *.webp *.bmp *.tiff *.tif *.mp4 *.avi *.mov *.mkv *.webm",
            ),
            ("Images", "*.png *.jpg *.jpeg *.webp *.bmp *.tiff *.tif"),
            ("Videos", "*.mp4 *.avi *.mov *.mkv *.webm"),
            ("All Files", "*.*"),
        ],
    )
    root.destroy()
    return file_path


def choose_save_path(default_name, is_image=True, initial_dir=None):
    """Open a native file save dialog for high-quality image or video output."""
    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    if is_image:
        file_path = filedialog.asksaveasfilename(
            title="Save High-Quality Image",
            initialdir=initial_dir or os.getcwd(),
            initialfile=default_name,
            defaultextension=".png",
            filetypes=[
                ("PNG Lossless (*.png)", "*.png"),
                ("JPEG High Quality (*.jpg)", "*.jpg *.jpeg"),
                ("WEBP High Quality (*.webp)", "*.webp"),
            ],
        )
    else:
        file_path = filedialog.asksaveasfilename(
            title="Save High-Quality MP4 Video",
            initialdir=initial_dir or os.getcwd(),
            initialfile=default_name,
            defaultextension=".mp4",
            filetypes=[
                ("MP4 H.264 Video (*.mp4)", "*.mp4"),
            ],
        )
    root.destroy()
    return file_path


def load_image_upright(media_path):
    """Load a photo and apply EXIF orientation metadata so it is upright."""
    try:
        with Image.open(media_path) as img:
            img = ImageOps.exif_transpose(img)
            rgb = img.convert("RGB")
            return cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
    except Exception:
        return cv2.imread(media_path)


def load_media(media_path):
    """Load an image or video capture and return (is_image, frame, cap, fps)."""
    ext = os.path.splitext(media_path)[1].lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported format '{ext}'. Supported: PNG, JPG, JPEG, WEBP, MP4, AVI, MOV.")

    is_image = ext in IMAGE_EXTENSIONS
    if is_image:
        frame = load_image_upright(media_path)
        if frame is None:
            raise ValueError(f"Cannot decode image file: {os.path.basename(media_path)}")
        return True, frame, None, 30.0

    cap = cv2.VideoCapture(media_path)
    if not cap.isOpened():
        raise ValueError(f"Cannot open video file: {os.path.basename(media_path)}")

    if hasattr(cv2, "CAP_PROP_ORIENTATION_AUTO"):
        cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)

    fps = cap.get(cv2.CAP_PROP_FPS)
    if fps <= 0:
        fps = float(TARGET_VIDEO_FPS)

    ret, frame = cap.read()
    if not ret:
        cap.release()
        raise ValueError(f"Video contains no readable frames: {os.path.basename(media_path)}")

    return False, frame, cap, float(TARGET_VIDEO_FPS)


def _optimize_video_frame(frame_bgr, max_side=1280):
    """Downscale oversized 4K frames cleanly once during decode for smooth 160 FPS playback."""
    h, w = frame_bgr.shape[:2]
    if max(h, w) <= max_side:
        return frame_bgr
    sc = max_side / max(h, w)
    return cv2.resize(frame_bgr, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA)


def enhance_video_frame(frame_bgr):
    """Apply fast, crisp real-time visual optimization to decoded video frames."""
    blurred = cv2.GaussianBlur(frame_bgr, (0, 0), sigmaX=1.0)
    return cv2.addWeighted(frame_bgr, 1.18, blurred, -0.18, 2.0)


class VideoPrefetcher:
    """Background decoder + temporal interpolator optimizing any video (e.g. 30 FPS) to smooth 160 FPS."""

    def __init__(self, cap, first_frame=None):
        self.cap = cap
        self.q = queue.Queue(maxsize=10)
        self.stop_event = threading.Event()
        self.speed_lock = threading.Lock()
        self.playback_speed = DEFAULT_PLAYBACK_SPEED
        self.paused = False
        self.src_fps = cap.get(cv2.CAP_PROP_FPS)
        if self.src_fps <= 0:
            self.src_fps = 30.0
        self.total = max(1, int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
        self.first_frame = enhance_video_frame(_optimize_video_frame(first_frame)) if first_frame is not None else None
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def set_paused(self, paused):
        with self.speed_lock:
            self.paused = bool(paused)

    def set_speed(self, speed):
        clamped = max(0.5, min(3.0, float(speed)))
        with self.speed_lock:
            changed = abs(clamped - self.playback_speed) > 0.01
            self.playback_speed = clamped
        if changed:
            while not self.q.empty():
                try:
                    self.q.get_nowait()
                except queue.Empty:
                    break

    def _read_enhanced(self):
        ok, fr = self.cap.read()
        if not ok:
            self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ok, fr = self.cap.read()
            idx = 0
        else:
            idx = max(0, min(self.total - 1, int(self.cap.get(cv2.CAP_PROP_POS_FRAMES)) - 1))
        if not ok or fr is None:
            return None, 0
        return enhance_video_frame(_optimize_video_frame(fr)), idx

    def _run(self):
        prev_fr = self.first_frame
        prev_idx = 0
        if prev_fr is None:
            prev_fr, prev_idx = self._read_enhanced()
            if prev_fr is None:
                return

        next_fr, next_idx = self._read_enhanced()
        if next_fr is None:
            next_fr, next_idx = prev_fr, prev_idx

        alpha = 0.0

        while not self.stop_event.is_set():
            with self.speed_lock:
                cur_paused = self.paused
                cur_speed = self.playback_speed
            if cur_paused:
                self.stop_event.wait(0.025)
                continue
            if self.q.full():
                self.stop_event.wait(0.002)
                continue

            step = max(0.02, (self.src_fps / float(TARGET_VIDEO_FPS)) * cur_speed)

            if alpha <= 0.02:
                out = prev_fr
            elif alpha >= 0.98:
                out = next_fr
            else:
                out = cv2.addWeighted(prev_fr, 1.0 - alpha, next_fr, alpha, 0.0)

            try:
                self.q.put((out, prev_idx), timeout=0.05)
            except queue.Full:
                continue

            alpha += step
            while alpha >= 1.0 and not self.stop_event.is_set():
                alpha -= 1.0
                prev_fr, prev_idx = next_fr, next_idx
                nf, ni = self._read_enhanced()
                if nf is not None:
                    next_fr, next_idx = nf, ni

    def get_frame(self):
        try:
            return self.q.get_nowait()
        except queue.Empty:
            return None

    def stop(self):
        self.stop_event.set()
        if self.thread.is_alive():
            self.thread.join(timeout=0.4)


def rotate_frame(frame, steps_cw):
    """Rotate a frame losslessly by multiples of 90 degrees clockwise."""
    steps = steps_cw % 4
    if steps == 1:
        return cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
    if steps == 2:
        return cv2.rotate(frame, cv2.ROTATE_180)
    if steps == 3:
        return cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)
    return frame


def fit_cols_to_screen(frame, cols, cell_w, cell_h):
    """Calculate (cols, rows) matching the aspect ratio of `frame`."""
    h, w = frame.shape[:2]
    rows = max(1, int(cols * h / max(1, w) * cell_w / max(1, cell_h)))
    return cols, rows


def boost_color_frame(
    small_bgr,
    brightness_boost=BRIGHTNESS_BOOST,
    color_gamma=COLOR_GAMMA,
    saturation_boost=SATURATION_BOOST,
):
    """Brighten and enrich a resized BGR frame while preserving its original hues."""
    hsv = cv2.cvtColor(small_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    h, s, v = cv2.split(hsv)

    v = np.clip(((v / 255.0) ** color_gamma) * 255.0 * brightness_boost, 0, 255)
    s = np.clip(s * saturation_boost, 0, 255)

    boosted_hsv = cv2.merge([h, s, v]).astype(np.uint8)
    rgb = cv2.cvtColor(boosted_hsv, cv2.COLOR_HSV2RGB)
    gray = v.astype(np.uint8)
    return rgb, gray


def get_font_for_zoom(zoom, font_cache, vision_chars, base_font_size=FONT_SIZE):
    """Return (font, cell_w, cell_h, glyph_masks) cached for vectorized 160 FPS VISION rendering."""
    font_size = min(96, max(4, int(round(base_font_size * (max(1.0, zoom) ** 0.42)))))
    cached = font_cache.get(font_size)
    if cached is not None:
        return cached

    font = pygame.font.SysFont("Courier New", font_size, bold=True)
    cell_w = max(1, font.size("A")[0])
    cell_h = max(1, font.get_linesize())

    # Pre-bake anti-aliased uint16 glyph intensity masks (N, cell_h, cell_w) once per font size
    masks = np.zeros((len(vision_chars), cell_h, cell_w), dtype=np.uint16)
    for idx, ch in enumerate(vision_chars):
        if ch == " ":
            continue
        gsurf = font.render(ch, True, (255, 255, 255), (0, 0, 0))
        arr = pygame.surfarray.array3d(gsurf)[:, :, 0].T  # (gh, gw)
        gh, gw = min(cell_h, arr.shape[0]), min(cell_w, arr.shape[1])
        masks[idx, :gh, :gw] = arr[:gh, :gw]

    font_cache[font_size] = (font, cell_w, cell_h, masks)
    return font_cache[font_size]


def render_vision_frame(
    frame,
    surface,
    font_cache,
    base_cols,
    base_rows,
    vision_chars,
    color_mode=True,
    zoom=1.0,
    pan_x=0.0,
    pan_y=0.0,
    base_font_size=FONT_SIZE,
    boost_params=None,
):
    """Render a BGR OpenCV frame as vectorized crisp VISION art at 160+ FPS."""
    fh, fw = frame.shape[:2]
    win_w, win_h = surface.get_size()
    _, cell_w, cell_h, glyph_masks = get_font_for_zoom(zoom, font_cache, vision_chars, base_font_size)

    if zoom <= 1.001:
        cols = max(8, win_w // cell_w) if base_cols <= 0 else base_cols
        rows = max(8, win_h // cell_h) if base_rows <= 0 else base_rows
        view = frame
        at_pixel_limit = False
    else:
        cols = max(1, win_w // cell_w)
        rows = max(1, win_h // cell_h)
        vw = fw / zoom
        vh = fh / zoom
        at_pixel_limit = vw < 1.0 or vh < 1.0
        x1 = max(0, min(fw - 1, int(round(pan_x))))
        y1 = max(0, min(fh - 1, int(round(pan_y))))
        x2 = min(fw, max(x1 + 1, int(round(pan_x + vw))))
        y2 = min(fh, max(y1 + 1, int(round(pan_y + vh))))
        view = frame[y1:y2, x1:x2]

    interp = (
        cv2.INTER_LANCZOS4
        if (view.shape[1] < cols or view.shape[0] < rows)
        else cv2.INTER_AREA
    )
    small = cv2.resize(view, (cols, rows), interpolation=interp)

    if color_mode:
        b_boost, c_gamma, s_boost = boost_params or (BRIGHTNESS_BOOST, COLOR_GAMMA, SATURATION_BOOST)
        rgb, gray = boost_color_frame(small, b_boost, c_gamma, s_boost)
        color_grid = rgb.astype(np.uint16)
    else:
        raw_gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
        gray = np.clip((raw_gray ** 1.15) * 245.0, 0, 245).astype(np.uint8)
        color_grid = np.repeat(gray[:, :, None], 3, axis=2).astype(np.uint16)

    max_index = len(vision_chars) - 1
    idx_grid = (gray.astype(np.float32) * (max_index / 255.0)).astype(np.int32)

    # Vectorized composite of all (rows x cols) colored anti-aliased glyphs in one pass
    cell_masks = glyph_masks[idx_grid]                                  # (rows, cols, cell_h, cell_w)
    lit = (cell_masks[:, :, :, :, None] * color_grid[:, :, None, None, :]) >> 8
    out_img = lit.transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3).astype(np.uint8)

    surface.fill((6, 8, 12))
    ox = max(0, (win_w - cols * cell_w) // 2)
    oy = max(0, (win_h - rows * cell_h) // 2)
    vision_pg = pygame.image.frombuffer(out_img.tobytes(), (cols * cell_w, rows * cell_h), "RGB")
    surface.blit(vision_pg, (ox, oy))

    return at_pixel_limit


def render_hq_vision_bgr(proc_bgr, settings, glyph_data, max_cols=None, exact_size=None):
    """Thread-safe vectorized NumPy high-quality BGR VISION renderer preserving resolution & crisp letters."""
    _, cell_w, cell_h, glyph_masks = glyph_data
    fh, fw = proc_bgr.shape[:2]
    if exact_size is not None:
        ew, eh = int(exact_size[0]), int(exact_size[1])
        cols = max(8, ew // max(1, cell_w))
        rows = max(8, eh // max(1, cell_h))
    else:
        cols = max(40, min(240, max_cols or settings.vision_cols))
        rows = max(8, int(round(cols * fh / max(1, fw) * cell_w / max(1, cell_h))))
    interp = cv2.INTER_LANCZOS4 if (fw < cols or fh < rows) else cv2.INTER_AREA
    small = cv2.resize(proc_bgr, (cols, rows), interpolation=interp)

    if not settings.grayscale:
        rgb, gray = boost_color_frame(
            small, settings.brightness_boost, settings.color_gamma, settings.saturation_boost
        )
        color_grid = rgb.astype(np.uint16)
    else:
        raw_gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
        gray = np.clip((raw_gray ** 1.15) * 245.0, 0, 245).astype(np.uint8)
        color_grid = np.repeat(gray[:, :, None], 3, axis=2).astype(np.uint16)

    max_index = len(VISION_CHARS) - 1
    idx_grid = (gray.astype(np.float32) * (max_index / 255.0)).astype(np.int32)
    cell_masks = glyph_masks[idx_grid]
    lit = (cell_masks[:, :, :, :, None] * color_grid[:, :, None, None, :]) >> 8
    out_rgb = lit.transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3).astype(np.uint8)
    bgr = cv2.cvtColor(out_rgb, cv2.COLOR_RGB2BGR)
    if exact_size is not None and (bgr.shape[1] != ew or bgr.shape[0] != eh):
        canvas = np.full((eh, ew, 3), (12, 8, 6), dtype=np.uint8)
        ox = max(0, (ew - bgr.shape[1]) // 2)
        oy = max(0, (eh - bgr.shape[0]) // 2)
        cw_c = min(ew - ox, bgr.shape[1])
        ch_c = min(eh - oy, bgr.shape[0])
        canvas[oy:oy + ch_c, ox:ox + cw_c] = bgr[:ch_c, :cw_c]
        return canvas
    return bgr


def _find_ffmpeg_exe():
    """Locate ffmpeg executable on PATH or common Windows install locations."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    winget_dir = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "WinGet", "Packages")
    if os.path.isdir(winget_dir):
        for root_dir, _, files in os.walk(winget_dir):
            if "ffmpeg.exe" in files:
                return os.path.join(root_dir, "ffmpeg.exe")
    return None


def _build_atempo_filter(speed):
    """Build valid chained FFmpeg atempo filter expression for speed in [0.5, 3.0]."""
    s = max(0.5, min(3.0, float(speed)))
    if abs(s - 1.0) <= 0.01:
        return None
    filters = []
    rem = s
    while rem > 2.0:
        filters.append("atempo=2.0")
        rem /= 2.0
    while rem < 0.5:
        filters.append("atempo=0.5")
        rem /= 0.5
    filters.append(f"atempo={rem:.4f}")
    return ",".join(filters)


def save_screenshot(surface_or_frame, media_path, suffix="_analyzed"):
    """Save the processed image/frame as a PNG next to the source file."""
    base = os.path.splitext(os.path.basename(media_path))[0]
    out_dir = os.path.dirname(media_path) or os.getcwd()
    out_path = os.path.join(out_dir, f"{base}{suffix}.png")
    if isinstance(surface_or_frame, np.ndarray):
        cv2.imwrite(out_path, surface_or_frame)
    else:
        pygame.image.save(surface_or_frame, out_path)
    return out_path


# ===========================================================================
# Modular Processing & Analysis Engine (OpenCV + NumPy)
# ===========================================================================

class ProcessingSettings:
    """Holds all live image/video processing and engine configuration."""

    def __init__(self):
        self.reset_processing()

    def reset_changes(self):
        self.grayscale = False
        self.brightness = DEFAULT_BRIGHTNESS
        self.contrast = DEFAULT_CONTRAST
        self.sharpness = DEFAULT_SHARPNESS
        self.clarity = DEFAULT_CLARITY
        self.playback_speed = DEFAULT_PLAYBACK_SPEED
        self.rotation_steps = 0

    def reset_tools(self):
        self.vision_mode = DEFAULT_VISION_MODE

    def reset_engine_settings(self):
        self.vision_cols = DEFAULT_COLS
        self.vision_font_size = FONT_SIZE
        self.brightness_boost = BRIGHTNESS_BOOST
        self.color_gamma = COLOR_GAMMA
        self.saturation_boost = SATURATION_BOOST

    def reset_processing(self):
        self.reset_changes()
        self.reset_tools()
        self.reset_engine_settings()

    def has_changes_modified(self):
        return any([
            self.grayscale,
            abs(self.brightness - DEFAULT_BRIGHTNESS) > 0.5,
            abs(self.contrast - DEFAULT_CONTRAST) > 0.01,
            abs(self.sharpness - DEFAULT_SHARPNESS) > 0.01,
            abs(self.clarity - DEFAULT_CLARITY) > 0.01,
            abs(self.playback_speed - DEFAULT_PLAYBACK_SPEED) > 0.01,
            (self.rotation_steps % 4) != 0,
        ])

    def has_tools_modified(self):
        return self.vision_mode != DEFAULT_VISION_MODE

    def has_settings_modified(self):
        return any([
            self.vision_cols != DEFAULT_COLS,
            self.vision_font_size != FONT_SIZE,
            abs(self.brightness_boost - BRIGHTNESS_BOOST) > 0.01,
            abs(self.color_gamma - COLOR_GAMMA) > 0.01,
            abs(self.saturation_boost - SATURATION_BOOST) > 0.01,
        ])

    def has_active_changes(self):
        return (
            self.has_changes_modified()
            or self.has_tools_modified()
            or self.has_settings_modified()
        )


def apply_image_processing(frame_bgr, settings):
    """Apply modular OpenCV/NumPy analysis filters to a BGR frame (image or video frame)."""
    base = rotate_frame(frame_bgr, settings.rotation_steps)
    no_filter = (
        abs(settings.contrast - 1.0) <= 0.01
        and abs(settings.brightness) <= 0.5
        and settings.clarity <= 0.01
        and settings.sharpness <= 0.01
        and not settings.grayscale
    )
    if no_filter:
        return base

    out = base.astype(np.float32)

    # 1. Contrast & Brightness
    if abs(settings.contrast - 1.0) > 0.01 or abs(settings.brightness) > 0.5:
        beta = settings.brightness * 1.25
        out = np.clip((out - 127.5) * settings.contrast + 127.5 + beta, 0, 255)

    work = out.astype(np.uint8)

    # 2. Local Clarity (CLAHE on LAB L-channel)
    if settings.clarity > 0.01:
        lab = cv2.cvtColor(work, cv2.COLOR_BGR2LAB)
        l_ch, a_ch, b_ch = cv2.split(lab)
        clip = 0.8 + settings.clarity * 2.4
        clahe = cv2.createCLAHE(clipLimit=clip, tileGridSize=(8, 8))
        l_enhanced = clahe.apply(l_ch)
        l_blend = cv2.addWeighted(l_ch, max(0.0, 1.0 - settings.clarity * 0.55), l_enhanced, min(1.0, settings.clarity * 0.55), 0)
        work = cv2.cvtColor(cv2.merge([l_blend, a_ch, b_ch]), cv2.COLOR_LAB2BGR)

    # 3. Sharpness (Unsharp Mask)
    if settings.sharpness > 0.01:
        blurred = cv2.GaussianBlur(work, (0, 0), sigmaX=1.2)
        work = cv2.addWeighted(work, 1.0 + settings.sharpness * 0.95, blurred, -settings.sharpness * 0.95, 0)

    # 4. Grayscale
    if settings.grayscale:
        gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
        work = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)

    return work


def compute_frame_analysis(frame_bgr):
    """Compute quantitative OpenCV/NumPy image telemetry and RGB/Luminance histograms."""
    h, w = frame_bgr.shape[:2]
    gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
    mean_lum = float(gray.mean())
    rms_contrast = float(gray.std())
    sharpness_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    edges = cv2.Canny(gray, 80, 180)
    edge_density = float(np.count_nonzero(edges)) / max(1, edges.size) * 100.0

    # Downsampled histogram (64 bins) for clean real-time visualization
    bins = 64
    b_hist = cv2.calcHist([frame_bgr], [0], None, [bins], [0, 256]).flatten()
    g_hist = cv2.calcHist([frame_bgr], [1], None, [bins], [0, 256]).flatten()
    r_hist = cv2.calcHist([frame_bgr], [2], None, [bins], [0, 256]).flatten()
    l_hist = cv2.calcHist([gray], [0], None, [bins], [0, 256]).flatten()

    return {
        "width": w,
        "height": h,
        "mean_lum": mean_lum,
        "contrast": rms_contrast,
        "sharpness": sharpness_score,
        "edge_pct": edge_density,
        "hist": (r_hist, g_hist, b_hist, l_hist),
    }


# ===========================================================================
# High-DPI Pillow UI Renderer (Crisp Icons, Fonts, Sliders, Toggles)
# ===========================================================================

def _load_ttf(names, size):
    font_dir = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
    for name in names:
        path = os.path.join(font_dir, name)
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def _pil_to_surface(pil_img):
    rgba = pil_img.convert("RGBA")
    return pygame.image.frombuffer(rgba.tobytes(), rgba.size, "RGBA").convert_alpha()


def _round_line(d, p1, p2, col, width):
    d.line([p1, p2], fill=col, width=width)
    r = width / 2.0
    for px, py in (p1, p2):
        d.ellipse([px - r, py - r, px + r, py + r], fill=col)


def _draw_reset_vector(d, c_x, c_y, r, sw, col):
    """Draw a precision counter-clockwise circular reset arrow with a crisp pointed arrowhead."""
    # Smooth 246-degree arc from bottom-left (+132 deg) counter-clockwise, ending cleanly at base (-114 deg)
    pts = []
    steps = 96
    for i in range(steps + 1):
        ang = math.radians(132.0 - (246.0 * i / steps))
        pts.append((c_x + r * math.cos(ang), c_y + r * math.sin(ang)))
    rad = sw / 2.0
    for px, py in pts:
        d.ellipse([px - rad, py - rad, px + rad, py + rad], fill=col)

    # Sharp, balanced triangular arrowhead extending forward from base (-114 deg) toward (-148 deg)
    base_ang = math.radians(-114.0)
    bx = c_x + r * math.cos(base_ang)
    by = c_y + r * math.sin(base_ang)
    tip_ang = math.radians(-128.0)
    ux, uy = math.sin(tip_ang), -math.cos(tip_ang)   # counter-clockwise unit tangent (down-left)
    rx, ry = math.cos(base_ang), math.sin(base_ang)  # radial normal

    tip = (bx + ux * r * 0.64, by + uy * r * 0.64)
    wing_out = (bx + rx * r * 0.44 - ux * r * 0.04, by + ry * r * 0.44 - uy * r * 0.04)
    wing_in = (bx - rx * r * 0.38 - ux * r * 0.04, by - ry * r * 0.38 - uy * r * 0.04)
    d.polygon([tip, wing_out, wing_in], fill=col)


def _make_mini_reset_button(size, modified=False, hovered=False):
    """Build a 4x-supersampled circular per-slider reset icon button with crisp anti-aliasing."""
    scale = 4
    S = size * scale
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = S / 2.0
    pad = scale * 1.0
    bw = scale * 1.15

    if modified:
        fill = (210, 38, 72, 228) if hovered else (110, 22, 46, 185)
        border = (253, 164, 175, 255) if hovered else (244, 63, 94, 235)
        fg = (255, 255, 255, 255) if hovered else (254, 205, 211, 255)
    else:
        fill = (46, 72, 122, 195) if hovered else (24, 39, 70, 156)
        border = (56, 189, 248, 255) if hovered else (148, 187, 255, 76)
        fg = (241, 245, 249, 255) if hovered else (188, 208, 234, 255)

    d.ellipse([pad, pad, S - pad, S - pad], fill=fill, outline=border, width=max(2, int(round(bw))))
    _draw_reset_vector(d, c + S * 0.02, c, S * 0.24, max(3, int(round(S * 0.078))), fg)
    img = img.resize((size, size), Image.LANCZOS)
    return _pil_to_surface(img)


def _make_icon(kind, size, color):
    """Draw clean, modern 4x-supersampled minimalist studio icons."""
    scale = 4
    S = size * scale
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    col = (*color, 255)
    c = S / 2.0
    sw = max(2, int(round(S * 0.085)))

    if kind == "upload":
        _round_line(d, (c, S * 0.62), (c, S * 0.22), col, sw)
        _round_line(d, (c, S * 0.22), (S * 0.34, S * 0.38), col, sw)
        _round_line(d, (c, S * 0.22), (S * 0.66, S * 0.38), col, sw)
        _round_line(d, (S * 0.20, S * 0.62), (S * 0.20, S * 0.80), col, sw)
        _round_line(d, (S * 0.20, S * 0.80), (S * 0.80, S * 0.80), col, sw)
        _round_line(d, (S * 0.80, S * 0.80), (S * 0.80, S * 0.62), col, sw)

    elif kind == "tools":
        # Clean mixer sliders with hollow rings
        for y_r, x_r in ((0.27, 0.34), (0.50, 0.68), (0.73, 0.42)):
            y = S * y_r
            kx = S * x_r
            kr = S * 0.095
            _round_line(d, (S * 0.16, y), (kx - kr, y), col, sw)
            _round_line(d, (kx + kr, y), (S * 0.84, y), col, sw)
            d.ellipse([kx - kr, y - kr, kx + kr, y + kr], outline=col, width=sw)

    elif kind == "analysis":
        # Crisp rounded bar chart + baseline
        _round_line(d, (S * 0.16, S * 0.82), (S * 0.84, S * 0.82), col, sw)
        bars = ((0.22, 0.50, 0.76), (0.44, 0.22, 0.76), (0.66, 0.36, 0.76))
        bw = S * 0.13
        for bx, top, bot in bars:
            d.rounded_rectangle([S * bx, S * top, S * bx + bw, S * bot], radius=S * 0.04, fill=col)

    elif kind == "changes":
        # Clean 4-point sparkle + secondary micro-star
        def star(cx, cy, r_out, r_in):
            pts = []
            for i in range(8):
                a = math.radians(i * 45)
                r = r_out if i % 2 == 0 else r_in
                pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
            d.polygon(pts, fill=col)

        star(S * 0.46, S * 0.52, S * 0.34, S * 0.11)
        star(S * 0.76, S * 0.24, S * 0.14, S * 0.05)

    elif kind == "settings":
        # Precision 6-tooth cog
        r_out = S * 0.39
        r_base = S * 0.28
        r_in = S * 0.13
        for k in range(6):
            a = math.radians(k * 60)
            p1 = (c + r_base * math.cos(a), c + r_base * math.sin(a))
            p2 = (c + r_out * math.cos(a), c + r_out * math.sin(a))
            _round_line(d, p1, p2, col, int(round(sw * 1.45)))
        d.ellipse([c - r_base, c - r_base, c + r_base, c + r_base], outline=col, width=sw)
        d.ellipse([c - r_in, c - r_in, c + r_in, c + r_in], outline=col, width=sw)

    elif kind == "reset":
        _draw_reset_vector(d, c + S * 0.02, c, S * 0.30, max(3, int(round(S * 0.082))), col)

    elif kind == "rotate":
        pts = []
        r = S * 0.30
        c_x = c - S * 0.02
        steps = 96
        for i in range(steps + 1):
            ang = math.radians(48.0 + (246.0 * i / steps))
            pts.append((c_x + r * math.cos(ang), c + r * math.sin(ang)))
        sw_r = max(3, int(round(S * 0.082)))
        rad = sw_r / 2.0
        for px, py in pts:
            d.ellipse([px - rad, py - rad, px + rad, py + rad], fill=col)
        base_ang = math.radians(294.0)
        bx = c_x + r * math.cos(base_ang)
        by = c + r * math.sin(base_ang)
        tip_ang = math.radians(308.0)
        ux, uy = -math.sin(tip_ang), math.cos(tip_ang)   # clockwise unit tangent (down-right)
        rx, ry = math.cos(base_ang), math.sin(base_ang)
        tip = (bx + ux * r * 0.64, by + uy * r * 0.64)
        wing_out = (bx + rx * r * 0.44 - ux * r * 0.04, by + ry * r * 0.44 - uy * r * 0.04)
        wing_in = (bx - rx * r * 0.38 - ux * r * 0.04, by - ry * r * 0.38 - uy * r * 0.04)
        d.polygon([tip, wing_out, wing_in], fill=col)

    elif kind == "save":
        d.rounded_rectangle([S * 0.18, S * 0.18, S * 0.82, S * 0.82], radius=S * 0.09, outline=col, width=sw)
        d.rectangle([S * 0.32, S * 0.18, S * 0.64, S * 0.42], fill=col)
        d.rectangle([S * 0.32, S * 0.56, S * 0.68, S * 0.82], outline=col, width=max(2, sw - 1))

    elif kind == "trash":
        _round_line(d, (S * 0.20, S * 0.28), (S * 0.80, S * 0.28), col, sw)
        d.rounded_rectangle([S * 0.38, S * 0.17, S * 0.62, S * 0.28], radius=S * 0.03, outline=col, width=max(2, sw - 1))
        d.rounded_rectangle([S * 0.27, S * 0.28, S * 0.73, S * 0.83], radius=S * 0.07, outline=col, width=sw)
        _round_line(d, (S * 0.43, S * 0.44), (S * 0.43, S * 0.69), col, max(2, sw - 1))
        _round_line(d, (S * 0.57, S * 0.44), (S * 0.57, S * 0.69), col, max(2, sw - 1))

    elif kind == "pause":
        d.rounded_rectangle([S * 0.24, S * 0.18, S * 0.42, S * 0.82], radius=S * 0.06, fill=col)
        d.rounded_rectangle([S * 0.58, S * 0.18, S * 0.76, S * 0.82], radius=S * 0.06, fill=col)

    elif kind == "play":
        d.polygon([(S * 0.28, S * 0.18), (S * 0.82, S * 0.50), (S * 0.28, S * 0.82)], fill=col)

    img = img.resize((size, size), Image.LANCZOS)
    return _pil_to_surface(img)


def _make_slider_knob(radius, active=False):
    """Build a silky 4x-supersampled circular slider knob with soft drop shadow."""
    pad = 6
    size = (radius + pad) * 2
    scale = 4
    S = size * scale
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    c = S / 2.0
    r = radius * scale

    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse([c - r, c - r + 1.5 * scale, c + r, c + r + 1.5 * scale], fill=(0, 0, 0, 110))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=2.0 * scale))
    img = Image.alpha_composite(img, sh)

    d = ImageDraw.Draw(img)
    if active:
        gr = r + 3.5 * scale
        d.ellipse([c - gr, c - gr, c + gr, c + gr], fill=(*COL_ACCENT, 80))

    d.ellipse([c - r, c - r, c + r, c + r], fill=(*COL_TEXT, 255))
    d.ellipse([c - r, c - r, c + r, c + r], outline=(*COL_ACCENT_HOVER, 255), width=2 * scale)
    img = img.resize((size, size), Image.LANCZOS)
    return _pil_to_surface(img), size // 2


def make_ambient_backdrop(w, h):
    """Build a refined dark digital-tech backdrop with restrained cyan/indigo/emerald depth & precision grid."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = x / max(1, w)
    yn = y / max(1, h)
    canvas = np.zeros((h, w, 3), dtype=np.float32)
    canvas[:, :, 0] = 5.0
    canvas[:, :, 1] = 8.0
    canvas[:, :, 2] = 17.0

    # Tasteful dark tech radial glows without visual clutter
    g1 = np.exp(-(((xn - 0.14) * 1.45) ** 2 + ((yn - 0.12) * 1.75) ** 2) * 3.6)
    g2 = np.exp(-(((xn - 0.88) * 1.45) ** 2 + ((yn - 0.16) * 1.75) ** 2) * 3.6)
    g3 = np.exp(-(((xn - 0.50) * 1.35) ** 2 + ((yn - 0.94) * 1.85) ** 2) * 4.0)
    for ch_idx, (c1, c2, c3) in enumerate(((14.0, 99.0, 16.0), (165.0, 102.0, 185.0), (233.0, 241.0, 129.0))):
        canvas[:, :, ch_idx] += g1 * (c1 * 0.15) + g2 * (c2 * 0.14) + g3 * (c3 * 0.08)

    # Subtle 36px precision telemetry micro-grid
    grid_mask = ((np.arange(h)[:, None] % 36) == 0) | ((np.arange(w)[None, :] % 36) == 0)
    canvas[grid_mask] += np.array([5.0, 7.0, 12.0], dtype=np.float32)

    rgb = np.clip(canvas, 0, 255).astype(np.uint8)
    return pygame.image.frombuffer(rgb.tobytes(), (w, h), "RGB").convert()


class UIKit:
    """Caches bold, crisp TrueType fonts, anti-aliased icons, and text surfaces."""

    def __init__(self):
        self.fonts = {
            "h1": _load_ttf(["segoeuib.ttf", "seguisb.ttf", "arialbd.ttf"], 22),
            "h2": _load_ttf(["segoeuib.ttf", "seguisb.ttf", "arialbd.ttf"], 16),
            "body": _load_ttf(["seguisb.ttf", "segoeuib.ttf", "arialbd.ttf"], 13),
            "semi": _load_ttf(["segoeuib.ttf", "seguisb.ttf", "arialbd.ttf"], 13),
            "small": _load_ttf(["seguisb.ttf", "segoeui.ttf", "arialbd.ttf"], 12),
            "mono": _load_ttf(["consolab.ttf", "segoeuib.ttf", "arialbd.ttf"], 12),
            "badge": _load_ttf(["segoeuib.ttf", "arialbd.ttf"], 11),
        }
        self._text_cache = {}
        self._box_cache = {}
        self._glass_cache = {}
        self._backdrop_cache = {}
        self.knob_idle = _make_slider_knob(7, active=False)
        self.knob_active = _make_slider_knob(8, active=True)
        self.mini_reset_buttons = {
            (False, False): _make_mini_reset_button(24, modified=False, hovered=False),
            (False, True): _make_mini_reset_button(24, modified=False, hovered=True),
            (True, False): _make_mini_reset_button(24, modified=True, hovered=False),
            (True, True): _make_mini_reset_button(24, modified=True, hovered=True),
        }
        self.icons = {}
        for name in ("upload", "tools", "analysis", "changes", "settings", "reset", "rotate", "save", "trash", "pause", "play"):
            self.icons[(name, COL_TEXT)] = _make_icon(name, 16, COL_TEXT)
            self.icons[(name, COL_TEXT_MUTED)] = _make_icon(name, 16, COL_TEXT_MUTED)
            self.icons[(name, COL_ACCENT_HOVER)] = _make_icon(name, 16, COL_ACCENT_HOVER)
            self.icons[(name, COL_RED)] = _make_icon(name, 16, COL_RED)
            self.icons[(name, COL_TEXT_DIM)] = _make_icon(name, 16, COL_TEXT_DIM)
            self.icons[(name, COL_GREEN)] = _make_icon(name, 16, COL_GREEN)
        self.upload_hero = _make_icon("upload", 42, COL_ACCENT_HOVER)

    def text(self, s, font_key, color):
        key = (s, font_key, color)
        surf = self._text_cache.get(key)
        if surf is None:
            if len(self._text_cache) > 512:
                self._text_cache.clear()
            f = self.fonts[font_key]
            ascent, descent = f.getmetrics()
            dummy = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
            bbox = dummy.textbbox((0, 0), s, font=f)
            w = max(1, int(math.ceil(max(bbox[2] - bbox[0], dummy.textlength(s, font=f)))) + 8)
            h = max(1, ascent + descent + 4)
            img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            d.text((4, 2), s, font=f, fill=(*color, 255))
            surf = _pil_to_surface(img)
            self._text_cache[key] = surf
        return surf

    def icon(self, name, color):
        surf = self.icons.get((name, color))
        if surf is None:
            surf = _make_icon(name, 16, color)
            self.icons[(name, color)] = surf
        return surf

    def backdrop(self, w, h):
        surf = self._backdrop_cache.get((w, h))
        if surf is None:
            self._backdrop_cache.clear()
            surf = make_ambient_backdrop(w, h)
            self._backdrop_cache[(w, h)] = surf
        return surf

    def glass_rect(self, surf, rect, radius, fill_rgba, border_rgba=None, border_w=1, top_glint=True):
        if rect.w <= 0 or rect.h <= 0:
            return
        key = ("g", rect.w, rect.h, radius, tuple(fill_rgba), tuple(border_rgba) if border_rgba else None, border_w, top_glint)
        gs = self._glass_cache.get(key)
        if gs is None:
            if len(self._glass_cache) > 640:
                self._glass_cache.clear()
            gs = pygame.Surface((rect.w, rect.h), pygame.SRCALPHA)
            pygame.draw.rect(gs, fill_rgba, (0, 0, rect.w, rect.h), border_radius=radius)
            if top_glint and rect.w > 12 and rect.h > 8 and radius * 2 < rect.h:
                inset = max(4, min(radius, rect.w // 4))
                pygame.draw.line(gs, (255, 255, 255, 26), (inset, 1), (rect.w - 1 - inset, 1), 1)
            if border_rgba is not None and border_w > 0:
                pygame.draw.rect(gs, border_rgba, (0, 0, rect.w, rect.h), border_w, border_radius=radius)
            self._glass_cache[key] = gs
        surf.blit(gs, rect.topleft)

    def rounded_rect(self, surf, rect, radius, fill, border=None, border_w=1):
        if len(fill) == 4 or (border is not None and len(border) == 4):
            f4 = fill if len(fill) == 4 else (*fill, 255)
            b4 = None if border is None else (border if len(border) == 4 else (*border, 255))
            self.glass_rect(surf, rect, radius, f4, b4, border_w, top_glint=False)
            return
        pygame.draw.rect(surf, fill, rect, border_radius=radius)
        if border is not None and border_w > 0:
            pygame.draw.rect(surf, border, rect, border_w, border_radius=radius)

    def truncate(self, s, font_key, max_w):
        f = self.fonts[font_key]
        dummy = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
        if dummy.textbbox((0, 0), s, font=f)[2] <= max_w:
            return s
        ell = "..."
        while len(s) > 1 and dummy.textbbox((0, 0), s + ell, font=f)[2] > max_w:
            s = s[:-1]
        return s + ell


# ===========================================================================
# Widget Helpers (Buttons, Toggles, Sliders, Histogram, Viewport)
# ===========================================================================

def draw_button(screen, ui, rect, label, icon_name=None, variant="default", hovered=False, enabled=True):
    if not enabled:
        bg, border, fg = (15, 23, 42, 92), (148, 187, 255, 26), COL_TEXT_DIM
    elif variant == "primary":
        bg = (56, 189, 248, 220) if hovered else (24, 138, 238, 208)
        border = (186, 230, 253, 195) if hovered else (125, 211, 252, 165)
        fg = (255, 255, 255)
    elif variant == "play_playing":
        bg = (14, 165, 233, 92) if hovered else (14, 165, 233, 56)
        border = (125, 211, 252, 205) if hovered else (56, 189, 248, 160)
        fg = (224, 242, 254)
    elif variant == "play_paused":
        bg = (16, 185, 129, 102) if hovered else (16, 185, 129, 62)
        border = (110, 231, 183, 210) if hovered else (52, 211, 153, 165)
        fg = (209, 250, 229)
    elif variant == "danger":
        bg = (225, 29, 72, 132) if hovered else (159, 18, 57, 74)
        border = (253, 164, 175, 195) if hovered else (244, 63, 94, 135)
        fg = (255, 255, 255) if hovered else (254, 205, 211)
    elif variant == "active":
        bg = (14, 165, 233, 62)
        border = (56, 189, 248, 175)
        fg = (224, 242, 254)
    else:
        bg = (38, 61, 108, 138) if hovered else (24, 39, 70, 104)
        border = (56, 189, 248, 122) if hovered else (148, 187, 255, 44)
        fg = COL_TEXT

    ui.glass_rect(screen, rect, 8, bg, border, 1, top_glint=enabled)
    txt = ui.text(label, "semi", fg)
    if icon_name:
        ic_col = COL_ACCENT_HOVER if variant == "active" else fg
        ic = ui.icon(icon_name, ic_col)
        total_w = ic.get_width() + 7 + txt.get_width()
        sx = rect.centerx - total_w // 2
        screen.blit(ic, (sx, rect.centery - ic.get_height() // 2))
        screen.blit(txt, (sx + ic.get_width() + 7, rect.centery - txt.get_height() // 2))
    else:
        screen.blit(txt, (rect.centerx - txt.get_width() // 2, rect.centery - txt.get_height() // 2))


def draw_toggle_row(screen, ui, rect, label, checked, hovered=False):
    if checked:
        bg = (14, 165, 233, 46)
        border = (56, 189, 248, 150)
    else:
        bg = (38, 61, 108, 132) if hovered else (24, 39, 70, 98)
        border = (148, 187, 255, 76) if hovered else (148, 187, 255, 40)
    ui.glass_rect(screen, rect, 8, bg, border, 1)

    lbl = ui.text(label, "body", COL_TEXT if checked else COL_TEXT_MUTED)
    screen.blit(lbl, (rect.x + 11, rect.centery - lbl.get_height() // 2))

    # Pill switch on right
    sw, sh = 34, 18
    sx = rect.right - sw - 10
    sy = rect.centery - sh // 2
    pill_col = COL_ACCENT if checked else COL_TRACK
    pygame.draw.rect(screen, pill_col, (sx, sy, sw, sh), border_radius=9)
    kx = (sx + sw - 9) if checked else (sx + 9)
    pygame.draw.circle(screen, COL_TEXT, (kx, rect.centery), 6)


def draw_slider(
    screen, ui, area_rect, label, value, vmin, vmax, fmt,
    active=False, visual_t=None, is_modified=False, mini_hover=False, disabled=False
):
    lbl = ui.text(label, "body", COL_TEXT_DIM if disabled else COL_TEXT_MUTED)
    val_col = COL_TEXT_DIM if disabled else (COL_ACCENT_HOVER if active else COL_TEXT)
    val_txt = ui.text(fmt(value), "mono", val_col)
    screen.blit(lbl, (area_rect.x, area_rect.y))
    screen.blit(val_txt, (area_rect.right - val_txt.get_width(), area_rect.y))

    btn_sz = 24
    track_w = max(60, area_rect.w - btn_sz - 10)
    track = pygame.Rect(area_rect.x, area_rect.y + 25, track_w, 6)
    pygame.draw.rect(screen, (32, 37, 50) if disabled else COL_TRACK, track, border_radius=3)

    target_t = max(0.0, min(1.0, (value - vmin) / max(1e-6, vmax - vmin)))
    t = target_t if visual_t is None else max(0.0, min(1.0, visual_t))
    fw = int(round(track.w * t))
    if fw > 0:
        bar_col = COL_BORDER_LIGHT if disabled else (COL_ACCENT_HOVER if active else COL_ACCENT)
        pygame.draw.rect(screen, bar_col, (track.x, track.y, fw, track.h), border_radius=3)

    if disabled:
        pygame.draw.circle(screen, COL_TEXT_DIM, (track.x + fw, track.centery), 6)
        mini_rect = pygame.Rect(area_rect.right - btn_sz, track.centery - btn_sz // 2, btn_sz, btn_sz)
        screen.blit(ui.mini_reset_buttons[(False, False)], mini_rect.topleft)
        dim_ov = pygame.Surface((btn_sz, btn_sz), pygame.SRCALPHA)
        dim_ov.fill((15, 17, 23, 120))
        screen.blit(dim_ov, mini_rect.topleft)
        return track, pygame.Rect(0, 0, 0, 0), pygame.Rect(0, 0, 0, 0)

    knob_surf, knob_half = ui.knob_active if active else ui.knob_idle
    screen.blit(knob_surf, (track.x + fw - knob_half, track.centery - knob_half))

    # Small circular per-slider Reset button immediately after the slider track
    mini_rect = pygame.Rect(area_rect.right - btn_sz, track.centery - btn_sz // 2, btn_sz, btn_sz)
    mini_btn = ui.mini_reset_buttons[(bool(is_modified), bool(mini_hover))]
    screen.blit(mini_btn, mini_rect.topleft)

    return track, pygame.Rect(track.x - 8, track.y - 12, track.w + 16, 30), mini_rect


def draw_histogram(screen, ui, rect, hist_tuple):
    ui.glass_rect(screen, rect, 9, (6, 12, 24, 124), (148, 187, 255, 42), 1)
    if not hist_tuple:
        return
    r_h, g_h, b_h, l_h = hist_tuple
    max_val = max(1.0, float(max(r_h.max(), g_h.max(), b_h.max())))
    pad = 8
    gw = rect.w - pad * 2
    gh = rect.h - pad * 2
    bins = len(l_h)
    for arr, col in ((r_h, (244, 63, 94)), (g_h, (16, 185, 129)), (b_h, (56, 189, 248)), (l_h, (226, 232, 240))):
        pts = []
        for i in range(bins):
            x = rect.x + pad + int(round(i / max(1, bins - 1) * gw))
            y = rect.bottom - pad - int(round((arr[i] / max_val) * gh))
            pts.append((x, y))
        if len(pts) >= 2:
            pygame.draw.lines(screen, col, False, pts, 1 if col != (226, 232, 240) else 2)


def bgr_to_surface(frame_bgr, target_size, fast=False):
    rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
    if fast:
        interp = cv2.INTER_LINEAR
    else:
        interp = cv2.INTER_AREA if (rgb.shape[1] > target_size[0] or rgb.shape[0] > target_size[1]) else cv2.INTER_LANCZOS4
    resized = cv2.resize(rgb, target_size, interpolation=interp)
    return pygame.image.frombuffer(resized.tobytes(), target_size, "RGB")


def compute_fit_rect(fw, fh, box_rect):
    scale = min(box_rect.w / max(1, fw), box_rect.h / max(1, fh))
    dw = max(1, int(round(fw * scale)))
    dh = max(1, int(round(fh * scale)))
    return pygame.Rect(box_rect.x + (box_rect.w - dw) // 2, box_rect.y + (box_rect.h - dh) // 2, dw, dh)


_BORDER_GRID_CACHE = {}
_BORDER_SURFACE_CACHE = {"key": None, "surf": None, "pad": 0}


def _hash_border_cell(gx, gy, seed):
    h = ((gx * 374761393) ^ (gy * 668265263) ^ seed) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967296.0


def _get_border_grid(w, h):
    min_side = max(16, min(w, h))
    cell = max(4, min(6, int(round(min_side * 0.017))))
    key = (w, h, cell)
    cached = _BORDER_GRID_CACHE.get(key)
    if cached is not None:
        return cached
    if len(_BORDER_GRID_CACHE) > 24:
        _BORDER_GRID_CACHE.clear()

    out_cells = 4
    cols_w = max(6, int(math.ceil(w / cell)))
    rows_h = max(6, int(math.ceil(h / cell)))
    total_cols = cols_w + out_cells * 2
    total_rows = rows_h + out_cells * 2
    ix0, iy0 = out_cells, out_cells
    ix1, iy1 = out_cells + cols_w - 1, out_cells + rows_h - 1
    seed = ((w * 73856093) ^ (h * 19349663) ^ 0x9E3779B9) & 0xFFFFFFFF

    def wave_at(norm_pos, phase_shift):
        a = math.sin(norm_pos * math.pi * 6.0 + phase_shift)
        b = math.sin(norm_pos * math.pi * 14.0 + phase_shift * 1.7 + 1.1)
        c = math.cos(norm_pos * math.pi * 24.0 - phase_shift * 0.9)
        return a * 0.55 + b * 0.30 + c * 0.15

    tone_tiers = (0.76, 0.92, 1.08, 1.22)
    cells = []

    for gy in range(total_rows):
        for gx in range(total_cols):
            if ix0 <= gx <= ix1 and iy0 <= gy <= iy1:
                d_in = min(gx - ix0, ix1 - gx, gy - iy0, iy1 - gy)
                if d_in >= 1:
                    continue
                sd = 0.0
            else:
                ex = (ix0 - gx) if gx < ix0 else ((gx - ix1) if gx > ix1 else 0)
                ey = (iy0 - gy) if gy < iy0 else ((gy - iy1) if gy > iy1 else 0)
                sd = max(ex, ey) + (0.38 if (ex > 0 and ey > 0) else 0.0)
            if sd > 4.6:
                continue

            u_raw = (gx - ix0 + 0.5) / cols_w
            v_raw = (gy - iy0 + 0.5) / rows_h
            on_horiz = abs(u_raw - 0.5) <= abs(v_raw - 0.5)
            side_wave = (
                wave_at(max(0.0, min(1.0, u_raw)), 0.4 if v_raw < 0.5 else 2.9)
                if on_horiz
                else wave_at(max(0.0, min(1.0, v_raw)), 1.5 if u_raw < 0.5 else 4.1)
            )

            h1 = _hash_border_cell(gx, gy, seed)
            h2 = _hash_border_cell(gx + 17, gy - 31, seed ^ 0x51F29A)
            h3 = _hash_border_cell(gx * 2 - 5, gy * 3 + 7, seed ^ 0x2C1B3C)

            outer_reach = max(1.65, min(3.85, 2.45 + side_wave * 0.78 + (h2 - 0.5) * 0.72))
            inner_cut = 0.05 + (h3 - 0.5) * 0.55 - side_wave * 0.22

            is_outlier = False
            if sd < inner_cut:
                continue
            if sd > outer_reach:
                if sd <= outer_reach + 1.0 and h1 < 0.145:
                    is_outlier = True
                else:
                    continue
            elif sd > 1.35 and sd > outer_reach - 0.65 and h2 > 0.74:
                continue

            depth = 0.018 + h2 * 0.115
            su = max(0.01, min(0.99, u_raw))
            sv = max(0.01, min(0.99, v_raw))
            if gy <= iy0 + 1:
                sv = min(0.99, sv + depth)
            elif gy >= iy1 - 1:
                sv = max(0.01, sv - depth)
            if gx <= ix0 + 1:
                su = min(0.99, su + depth)
            elif gx >= ix1 - 1:
                su = max(0.01, su - depth)
            su = max(0.01, min(0.99, su + (h3 - 0.5) * 0.055))
            sv = max(0.01, min(0.99, sv + (h1 - 0.5) * 0.055))

            sx = max(0, min(63, int(su * 64)))
            sy = max(0, min(63, int(sv * 64)))
            tone = tone_tiers[int(h1 * len(tone_tiers)) % len(tone_tiers)]
            edge_band = sd >= outer_reach - 0.85 or is_outlier
            glitch_slot = int(h3 * 24) % 24
            shift_dir = -1 if h2 < 0.5 else 1
            cells.append(((gx - out_cells) * cell, (gy - out_cells) * cell, sx, sy, tone, edge_band, is_outlier, glitch_slot, shift_dir, on_horiz))

    _BORDER_GRID_CACHE[key] = (cell, cells)
    return _BORDER_GRID_CACHE[key]


def _sample_border_palette(src_bgr, settings):
    small = cv2.resize(src_bgr, (64, 64), interpolation=cv2.INTER_AREA)
    if settings is not None and settings.vision_mode:
        if not settings.grayscale:
            rgb, _ = boost_color_frame(
                small, settings.brightness_boost, settings.color_gamma, settings.saturation_boost
            )
        else:
            raw_gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
            gray = np.clip((raw_gray ** 1.15) * 245.0, 0, 245).astype(np.uint8)
            rgb = np.repeat(gray[:, :, None], 3, axis=2)
    else:
        rgb = cv2.cvtColor(small, cv2.COLOR_BGR2RGB)

    lum = rgb[:, :, 0] * 0.299 + rgb[:, :, 1] * 0.587 + rgb[:, :, 2] * 0.114
    weights = np.where(lum > 28.0, lum / 255.0, 0.08)
    w_sum = float(np.sum(weights))
    if w_sum > 0.001:
        fb = (
            max(36.0, float(np.sum(rgb[:, :, 0] * weights) / w_sum)),
            max(36.0, float(np.sum(rgb[:, :, 1] * weights) / w_sum)),
            max(36.0, float(np.sum(rgb[:, :, 2] * weights) / w_sum)),
        )
    else:
        fb = (64.0, 64.0, 64.0)
    return rgb, fb


def draw_glitch_particle_border(screen, fit_rect, anim_time, src_bgr=None, settings=None, is_image=True, alpha_scale=1.0):
    """Draw a reference-accurate irregular pixelated mosaic border sampled directly from the active media."""
    if fit_rect.w < 16 or fit_rect.h < 16 or src_bgr is None:
        return
    cell, cells = _get_border_grid(fit_rect.w, fit_rect.h)
    pad = cell * 5
    bw, bh = fit_rect.w + pad * 2, fit_rect.h + pad * 2
    anim_step = 0 if is_image else max(1, int(anim_time * 9.0) + 1)
    boost_key = (
        None if settings is None else (
            settings.vision_mode, settings.grayscale,
            round(settings.brightness_boost, 2), round(settings.color_gamma, 2), round(settings.saturation_boost, 2),
        )
    )
    cache_key = (fit_rect.w, fit_rect.h, cell, id(src_bgr), src_bgr.shape[:2], boost_key, anim_step)

    if _BORDER_SURFACE_CACHE["key"] == cache_key and _BORDER_SURFACE_CACHE["surf"] is not None:
        ov = _BORDER_SURFACE_CACHE["surf"]
    else:
        rgb_grid, fb = _sample_border_palette(src_bgr, settings)
        ov = pygame.Surface((bw, bh), pygame.SRCALPHA)
        g_a = (anim_step * 7 + 3) % 24
        g_b = (anim_step * 13 + 11) % 24
        g_c = (anim_step * 19 + 5) % 24
        animate = anim_step > 0

        for dx, dy, sx, sy, tone, edge_band, is_outlier, glitch_slot, shift_dir, on_horiz in cells:
            if animate and (glitch_slot == g_a or glitch_slot == g_b or glitch_slot == g_c):
                if is_outlier and glitch_slot == g_b:
                    continue
                if edge_band:
                    if on_horiz:
                        dx += shift_dir * cell
                    else:
                        dy += shift_dir * cell
                    sx = (sx + shift_dir * 3) & 63
                    sy = (sy + shift_dir * 2) & 63

            r, g, b = int(rgb_grid[sy, sx, 0]), int(rgb_grid[sy, sx, 1]), int(rgb_grid[sy, sx, 2])
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 26.0:
                mix = 0.42 * (1.0 - lum / 26.0)
                r = r * (1.0 - mix) + fb[0] * mix
                g = g * (1.0 - mix) + fb[1] * mix
                b = b * (1.0 - mix) + fb[2] * mix
            pr = max(0, min(255, int(round(r * tone))))
            pg = max(0, min(255, int(round(g * tone))))
            pb = max(0, min(255, int(round(b * tone))))
            pygame.draw.rect(ov, (pr, pg, pb, 255), (pad + dx, pad + dy, cell, cell))

        _BORDER_SURFACE_CACHE["key"] = cache_key
        _BORDER_SURFACE_CACHE["surf"] = ov
        _BORDER_SURFACE_CACHE["pad"] = pad

    if alpha_scale < 0.99:
        ov_copy = ov.copy()
        ov_copy.set_alpha(max(0, min(255, int(round(255 * alpha_scale)))))
        screen.blit(ov_copy, (fit_rect.x - pad, fit_rect.y - pad))
    else:
        screen.blit(ov, (fit_rect.x - pad, fit_rect.y - pad))


class ParticleIntroTransition:
    """Vectorized NumPy particle explosion & reconstruction animation before revealing reconstructed media."""

    def __init__(self, frame_bgr, vision_mode=True, duration_s=1.95):
        h, w = frame_bgr.shape[:2]
        aspect = w / max(1, h)
        cols = max(28, min(72, int(round(math.sqrt(2600 * aspect)))))
        rows = max(18, min(54, int(round(cols / max(0.25, aspect)))))
        small = cv2.resize(frame_bgr, (cols, rows), interpolation=cv2.INTER_AREA)
        if vision_mode:
            rgb_grid, _ = boost_color_frame(small)
        else:
            rgb_grid = cv2.cvtColor(small, cv2.COLOR_BGR2RGB)
        u_g, v_g = np.meshgrid((np.arange(cols) + 0.5) / cols, (np.arange(rows) + 0.5) / rows)
        u = u_g.reshape(-1).astype(np.float32)
        v = v_g.reshape(-1).astype(np.float32)
        rgb = np.maximum(rgb_grid.reshape(-1, 3), 20).astype(np.uint8)

        rng = np.random.default_rng(0x51A7C3)
        dx = u - 0.5
        dy = v - 0.5
        ang = np.arctan2(dy, dx) + (rng.random(u.size, dtype=np.float32) - 0.5) * 0.95
        dist = np.hypot(dx, dy)
        mag = 0.42 + rng.random(u.size, dtype=np.float32) * 0.92 + dist * 0.45
        self.u = u
        self.v = v
        self.rgb = rgb
        self.vx = (np.cos(ang) * mag).astype(np.float32)
        self.vy = (np.sin(ang) * mag).astype(np.float32)
        self.vz = ((rng.random(u.size, dtype=np.float32) - 0.35) * 1.45).astype(np.float32)
        self.curl = ((rng.random(u.size, dtype=np.float32) - 0.5) * 0.55).astype(np.float32)
        self.start_t = time.perf_counter()
        self.duration_s = float(duration_s)
        self.active = True

    def draw(self, screen, ws_rect, fit_rect, full_surface):
        p = min(1.0, max(0.0, (time.perf_counter() - self.start_t) / max(0.1, self.duration_s)))
        if p < 0.40:
            t1 = p / 0.40
            amp = 1.0 - (1.0 - t1) ** 3
        else:
            t2 = (p - 0.40) / 0.60
            ease = 8 * (t2 ** 4) if t2 < 0.5 else 1.0 - ((-2 * t2 + 2) ** 4) / 2.0
            amp = 1.0 - ease

        # Smooth cross-reveal of exact reconstructed media in final 20%
        if p >= 0.80 and full_surface is not None:
            reveal = int(min(255, max(0, (p - 0.80) / 0.20 * 255)))
            temp = full_surface.copy()
            temp.set_alpha(reveal)
            screen.blit(temp, fit_rect.topleft)

        spread = min(ws_rect.w, ws_rect.h) * 0.58 * amp
        swirl = math.sin(p * math.pi) * 0.36
        ang_off = self.curl * swirl
        ca = np.cos(ang_off)
        sa = np.sin(ang_off)
        px = np.rint(fit_rect.x + self.u * fit_rect.w + (self.vx * ca - self.vy * sa) * spread).astype(np.int32)
        py = np.rint(fit_rect.y + self.v * fit_rect.h + (self.vx * sa + self.vy * ca) * spread).astype(np.int32)

        buf = np.zeros((ws_rect.h, ws_rect.w, 3), dtype=np.uint8)
        lx = px - ws_rect.x
        ly = py - ws_rect.y
        mask = (lx >= 1) & (lx < ws_rect.w - 2) & (ly >= 1) & (ly < ws_rect.h - 2)
        lx = lx[mask]
        ly = ly[mask]
        cols_m = self.rgb[mask]
        fade = 1.0 if p <= 0.88 else max(0.0, 1.0 - (p - 0.88) * 6.0)
        if fade < 0.99:
            cols_m = np.rint(cols_m.astype(np.float32) * fade).astype(np.uint8)

        # Render 3x3 sharp particle dots vectorized in one slice pass (ultra low CPU)
        for dy_p in (0, 1, 2):
            for dx_p in (0, 1, 2):
                buf[ly + dy_p, lx + dx_p] = cols_m
        psurf = pygame.image.frombuffer(buf.tobytes(), (ws_rect.w, ws_rect.h), "RGB")
        psurf.set_colorkey((0, 0, 0))
        screen.blit(psurf, ws_rect.topleft)

        if p >= 1.0:
            self.active = False
        return self.active


def render_workspace_media(
    screen, ui, workspace_rect, raw_bgr, proc_bgr, settings,
    zoom, pan_x, pan_y, vision_surf, vision_font_cache, vision_dirty,
    view_cache=None, fast_mode=False, intro_anim=None, is_image=True, anim_time=0.0
):
    """Render processed image/video (or VISION Engine) smoothly in workspace with irregular pixelated media borders."""
    fh, fw = proc_bgr.shape[:2]
    base_fit = compute_fit_rect(fw, fh, workspace_rect.inflate(-54, -54))
    if zoom < 0.999:
        dw = max(16, int(round(base_fit.w * zoom)))
        dh = max(16, int(round(base_fit.h * zoom)))
        fit_rect = pygame.Rect(
            workspace_rect.x + (workspace_rect.w - dw) // 2,
            workspace_rect.y + (workspace_rect.h - dh) // 2,
            dw,
            dh,
        )
    else:
        fit_rect = base_fit
    at_pixel_limit = False

    if zoom <= 1.001:
        view_sample_bgr = proc_bgr
    else:
        vw_s = fw / zoom
        vh_s = fh / zoom
        sx1 = max(0, min(fw - 1, int(round(pan_x))))
        sy1 = max(0, min(fh - 1, int(round(pan_y))))
        sx2 = min(fw, max(sx1 + 1, int(round(pan_x + vw_s))))
        sy2 = min(fh, max(sy1 + 1, int(round(pan_y + vh_s))))
        view_sample_bgr = proc_bgr[sy1:sy2, sx1:sx2]

    if settings.vision_mode:
        if vision_surf is None or vision_surf.get_size() != fit_rect.size:
            vision_surf = pygame.Surface(fit_rect.size)
            vision_dirty = True
        if vision_dirty:
            base_cols = min(settings.vision_cols, max(20, fit_rect.w // max(1, settings.vision_font_size)))
            _, base_rows = fit_cols_to_screen(proc_bgr, base_cols, 7, 13)
            at_pixel_limit = render_vision_frame(
                proc_bgr,
                vision_surf,
                vision_font_cache,
                0,
                0,
                VISION_CHARS,
                color_mode=not settings.grayscale,
                zoom=zoom,
                pan_x=pan_x,
                pan_y=pan_y,
                base_font_size=settings.vision_font_size,
                boost_params=(settings.brightness_boost, settings.color_gamma, settings.saturation_boost),
            )
        active_surface = vision_surf
    else:
        cache_key = (id(proc_bgr), round(zoom, 4), round(pan_x, 2), round(pan_y, 2), fit_rect.size, fast_mode)
        if view_cache is not None and view_cache.get("key") == cache_key:
            proc_surf = view_cache["surf"]
            at_pixel_limit = view_cache["limit"]
        else:
            if zoom <= 1.001:
                view_proc = proc_bgr
            else:
                vw = fw / zoom
                vh = fh / zoom
                at_pixel_limit = vw < 1.0 or vh < 1.0
                x1 = max(0, min(fw - 1, int(round(pan_x))))
                y1 = max(0, min(fh - 1, int(round(pan_y))))
                x2 = min(fw, max(x1 + 1, int(round(pan_x + vw))))
                y2 = min(fh, max(y1 + 1, int(round(pan_y + vh))))
                view_proc = proc_bgr[y1:y2, x1:x2]

            proc_surf = bgr_to_surface(view_proc, fit_rect.size, fast=fast_mode)
            if view_cache is not None:
                view_cache["key"] = cache_key
                view_cache["surf"] = proc_surf
                view_cache["limit"] = at_pixel_limit
        active_surface = proc_surf

    if intro_anim is not None and intro_anim.active:
        intro_anim.draw(screen, workspace_rect, fit_rect, active_surface)
        prog_intro = (time.perf_counter() - intro_anim.start_t) / max(0.1, intro_anim.duration_s)
        if prog_intro > 0.72:
            draw_glitch_particle_border(
                screen, fit_rect, anim_time,
                src_bgr=view_sample_bgr, settings=settings, is_image=is_image,
                alpha_scale=min(1.0, (prog_intro - 0.72) / 0.28),
            )
    else:
        screen.blit(active_surface, fit_rect.topleft)
        draw_glitch_particle_border(
            screen, fit_rect, anim_time,
            src_bgr=view_sample_bgr, settings=settings, is_image=is_image,
        )

    return fit_rect, at_pixel_limit, vision_surf


# ===========================================================================
# Main Application Controller (Upload Screen + 3-Pane Analysis Workspace)
# ===========================================================================

def run_viewer(color_mode=True):
    """Run the Interactive Image & Video Analysis Platform."""
    pygame.init()
    info = pygame.display.Info()
    win_w = min(1360, max(960, int(info.current_w * 0.90))) if info.current_w > 0 else 1240
    win_h = min(840, max(620, int(info.current_h * 0.86))) if info.current_h > 0 else 740
    screen = pygame.display.set_mode((win_w, win_h), pygame.RESIZABLE)
    pygame.display.set_caption("Jeetu Analysis Studio — Image & Video Processing Platform")

    ui = UIKit()
    settings = ProcessingSettings()
    if not color_mode:
        settings.grayscale = True

    # Media & processing state
    screen_mode = "upload"          # "upload" or "workspace"
    active_tab = "changes"          # "tools", "analysis", "changes", "settings"
    media_path = None
    is_image = True
    is_paused = False
    intro_anim = None
    cap = None
    prefetcher = None
    fps = float(TARGET_VIDEO_FPS)
    total_frames = 1
    current_frame_idx = 0
    video_anim_time = 0.0
    last_loop_t = time.perf_counter()
    raw_frame = None
    preview_proxy = None
    proc_frame = None
    analysis_data = None
    analysis_dirty = True

    # Zoom / pan state
    current_zoom = DEFAULT_ZOOM
    target_zoom = DEFAULT_ZOOM
    current_pan_x = 0.0
    current_pan_y = 0.0
    target_pan_x = 0.0
    target_pan_y = 0.0
    panning = False
    last_mouse_pos = (0, 0)
    last_fit_rect = pygame.Rect(0, 0, 100, 100)

    # Surface caches for lag-free 120 FPS rendering
    vision_font_cache = {}
    vision_surf = None
    vision_dirty = True
    view_cache = {}
    upload_preview_cache = {}

    # Background task & status feedback
    status_msg = "Idle — upload an image or video to begin"
    error_msg = ""
    error_is_err = True
    error_timer = 0
    bg_lock = threading.Lock()
    bg_busy = False
    bg_progress = 0.0
    bg_task_label = ""

    # Slider & zoom slider interaction state (coalesced & smoothly interpolated)
    active_slider = None
    last_slider_x = None
    dragging_zoom_slider = False
    last_zoom_slider_x = None
    slider_hit_rects = {}
    slider_visual = {}
    clickable_rects = {}
    credit_font = pygame.font.SysFont("Segoe UI", 12, bold=True)
    credit_surf = credit_font.render("Designed By Jeetu 2.0", True, (176, 188, 214))
    _def_settings = ProcessingSettings()
    SLIDER_SPEC = {
        "speed": ("playback_speed", 0.5, 3.0, False),
        "brightness": ("brightness", -100.0, 100.0, False),
        "contrast": ("contrast", 0.2, 2.5, False),
        "sharpness": ("sharpness", 0.0, 2.0, False),
        "clarity": ("clarity", 0.0, 2.0, False),
        "vision_cols": ("vision_cols", 40.0, 200.0, True),
        "vision_font": ("vision_font_size", 4.0, 18.0, True),
        "bright_boost": ("brightness_boost", 0.6, 2.0, False),
        "gamma": ("color_gamma", 0.4, 1.4, False),
        "sat_boost": ("saturation_boost", 0.4, 1.8, False),
    }

    def slider_is_modified(key):
        attr, _, _, _ = SLIDER_SPEC[key]
        return abs(float(getattr(settings, attr)) - float(getattr(_def_settings, attr))) > 1e-4

    def is_auto_clarity_modified():
        return any([
            abs(settings.clarity - DEFAULT_CLARITY) > 0.01,
            abs(settings.sharpness - DEFAULT_SHARPNESS) > 0.01,
            abs(settings.contrast - DEFAULT_CONTRAST) > 0.01,
            abs(settings.brightness - DEFAULT_BRIGHTNESS) > 0.5,
        ])

    def set_error(msg, is_err=True):
        nonlocal error_msg, error_is_err, error_timer
        error_msg = msg
        error_is_err = is_err
        error_timer = 260

    def reset_zoom():
        nonlocal current_zoom, target_zoom, current_pan_x, current_pan_y, target_pan_x, target_pan_y, vision_dirty
        current_zoom = DEFAULT_ZOOM
        target_zoom = DEFAULT_ZOOM
        fr = proc_frame if proc_frame is not None else raw_frame
        if fr is not None:
            fh, fw = fr.shape[:2]
            cx_pan = max(0.0, (fw - fw / max(1.0, DEFAULT_ZOOM)) * 0.5)
            cy_pan = max(0.0, (fh - fh / max(1.0, DEFAULT_ZOOM)) * 0.5)
        else:
            cx_pan, cy_pan = 0.0, 0.0
        current_pan_x = cx_pan
        target_pan_x = cx_pan
        current_pan_y = cy_pan
        target_pan_y = cy_pan
        vision_dirty = True

    def _make_proxy(fr, max_side=800):
        h, w = fr.shape[:2]
        if max(h, w) <= max_side:
            return fr
        sc = float(max_side) / max(h, w)
        return cv2.resize(fr, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA)

    def reprocess_current(use_proxy=False):
        nonlocal proc_frame, analysis_data, analysis_dirty, vision_dirty
        if raw_frame is None:
            return
        if use_proxy and preview_proxy is not None and current_zoom <= 1.12:
            src = preview_proxy
        else:
            src = raw_frame
        proc_frame = apply_image_processing(src, settings)
        analysis_dirty = True
        if not use_proxy and (active_tab == "analysis" or analysis_data is None):
            analysis_data = compute_frame_analysis(proc_frame)
            analysis_dirty = False
        view_cache.clear()
        vision_dirty = True

    def unload_media():
        nonlocal media_path, cap, prefetcher, raw_frame, preview_proxy, proc_frame, analysis_data, screen_mode, status_msg, is_paused, intro_anim
        if prefetcher is not None:
            prefetcher.stop()
            prefetcher = None
        if cap is not None:
            cap.release()
            cap = None
        media_path = None
        raw_frame = None
        preview_proxy = None
        proc_frame = None
        analysis_data = None
        is_paused = False
        intro_anim = None
        video_anim_time = 0.0
        _BORDER_SURFACE_CACHE["key"] = None
        _BORDER_SURFACE_CACHE["surf"] = None
        view_cache.clear()
        upload_preview_cache.clear()
        reset_zoom()
        screen_mode = "upload"
        status_msg = "File removed — upload a new image or video"

    def load_uploaded_file(path, enter_workspace=False):
        nonlocal media_path, is_image, is_paused, intro_anim, cap, prefetcher, fps, total_frames, current_frame_idx, raw_frame, preview_proxy, screen_mode, status_msg
        if not path or not os.path.exists(path):
            set_error("Selected file does not exist.")
            return
        try:
            new_is_img, new_frame, new_cap, new_fps = load_media(path)
        except ValueError as exc:
            set_error(str(exc))
            return

        if prefetcher is not None:
            prefetcher.stop()
            prefetcher = None
        if cap is not None:
            cap.release()
        media_path = path
        is_image = new_is_img
        raw_frame = new_frame
        preview_proxy = _make_proxy(new_frame) if is_image else None
        cap = new_cap
        fps = float(TARGET_VIDEO_FPS)
        is_paused = False
        current_frame_idx = 0
        video_anim_time = 0.0
        _BORDER_SURFACE_CACHE["key"] = None
        _BORDER_SURFACE_CACHE["surf"] = None
        total_frames = 1 if is_image else max(1, int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
        if not is_image and cap is not None:
            prefetcher = VideoPrefetcher(cap, first_frame=raw_frame)
            status_msg = f"160 FPS Enhanced Playback (1x • {prefetcher.src_fps:.0f} -> {TARGET_VIDEO_FPS} FPS)"
        settings.reset_processing()
        if not color_mode:
            settings.grayscale = True
        upload_preview_cache.clear()
        slider_visual.clear()
        reset_zoom()
        reprocess_current()
        kind = "IMAGE" if is_image else f"VIDEO ({total_frames} FRAMES @ 1x)"
        status_msg = f"LOADED {kind}: {os.path.basename(path).upper()}"
        if enter_workspace:
            intro_anim = ParticleIntroTransition(proc_frame if proc_frame is not None else raw_frame, vision_mode=settings.vision_mode)
            screen_mode = "workspace"

    def start_video_export(out_path=None):
        nonlocal bg_busy, bg_progress, bg_task_label, status_msg
        if is_image or media_path is None or bg_busy:
            return
        base = os.path.splitext(os.path.basename(media_path))[0]
        if not out_path:
            out_path = os.path.join(os.path.dirname(media_path) or os.getcwd(), f"{base}_HQ.mp4")
        elif os.path.splitext(out_path)[1].lower() != ".mp4":
            out_path = os.path.splitext(out_path)[0] + ".mp4"
        snap = ProcessingSettings()
        snap.__dict__.update(settings.__dict__)

        # Compute full original rotated dimensions (1080p/4K preserved cleanly as mod-2 even)
        sh_src, sw_src = raw_frame.shape[:2] if raw_frame is not None else (720, 1280)
        if (snap.rotation_steps % 4) in (1, 3):
            ow_raw, oh_raw = sh_src, sw_src
        else:
            ow_raw, oh_raw = sw_src, sh_src
        ew = max(16, (ow_raw // 2) * 2)
        eh = max(16, (oh_raw // 2) * 2)

        # Pre-bake high-density glyph masks on main thread matching original resolution cleanly
        hq_glyph_data = None
        if snap.vision_mode:
            target_cols = max(snap.vision_cols, min(340, ew // max(5, snap.vision_font_size)))
            est_cw = max(4, ew // max(1, target_cols))
            hq_font_pt = max(6, min(34, int(round(est_cw / 0.62))))
            hq_glyph_data = get_font_for_zoom(1.0, vision_font_cache, VISION_CHARS, hq_font_pt)

        ffmpeg_exe = _find_ffmpeg_exe()

        def worker():
            nonlocal bg_busy, bg_progress, status_msg
            proc_ff = None
            vcap = None
            try:
                vcap = cv2.VideoCapture(media_path)
                if hasattr(cv2, "CAP_PROP_ORIENTATION_AUTO"):
                    vcap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
                vfps = vcap.get(cv2.CAP_PROP_FPS) or 30.0
                if vfps <= 0:
                    vfps = 30.0
                vcount = max(1, int(vcap.get(cv2.CAP_PROP_FRAME_COUNT)))
                ret0, fr0 = vcap.read()
                if not ret0:
                    raise ValueError("Failed to read video frames for export.")
                p0 = apply_image_processing(fr0, snap)
                oh0, ow0 = p0.shape[:2]
                out_w = max(16, (ow0 // 2) * 2)
                out_h = max(16, (oh0 // 2) * 2)
                if p0.shape[1] != out_w or p0.shape[0] != out_h:
                    p0 = p0[:out_h, :out_w]
                if snap.vision_mode and hq_glyph_data is not None:
                    p0 = render_hq_vision_bgr(p0, snap, hq_glyph_data, exact_size=(out_w, out_h))
                out_fps = max(1.0, vfps * max(0.5, snap.playback_speed))

                if ffmpeg_exe:
                    # Probe whether source clip carries an audio stream
                    probe_res = subprocess.run(
                        [ffmpeg_exe, "-hide_banner", "-i", media_path],
                        capture_output=True, text=True,
                    )
                    has_audio = "Audio:" in (probe_res.stderr or "")
                    atempo = _build_atempo_filter(snap.playback_speed)

                    def _run_ffmpeg_encode(vcodec_args):
                        cmd = [
                            ffmpeg_exe, "-y", "-hide_banner", "-loglevel", "error",
                            "-f", "rawvideo", "-vcodec", "rawvideo",
                            "-pix_fmt", "bgr24", "-s", f"{out_w}x{out_h}",
                            "-r", f"{out_fps:.6f}", "-i", "-",
                        ]
                        if has_audio:
                            cmd += ["-i", media_path, "-map", "0:v:0", "-map", "1:a:0?"]
                            if atempo:
                                cmd += ["-filter:a", atempo]
                            cmd += ["-c:a", "aac", "-b:a", "192k", "-shortest"]
                        else:
                            cmd += ["-map", "0:v:0", "-an"]
                        cmd += vcodec_args + ["-movflags", "+faststart", out_path]
                        return subprocess.Popen(
                            cmd,
                            stdin=subprocess.PIPE,
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.PIPE,
                        )

                    enc_profiles = [
                        ["-c:v", "libx264", "-preset", "medium", "-crf", "16", "-profile:v", "high", "-pix_fmt", "yuv420p"],
                        ["-c:v", "h264_mf", "-b:v", f"{max(6, (out_w * out_h) // 160000)}M", "-pix_fmt", "yuv420p"],
                    ]
                    last_err = ""
                    exported_ok = False
                    for prof_idx, prof_args in enumerate(enc_profiles):
                        if prof_idx > 0:
                            vcap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                            ok_r, fr0_r = vcap.read()
                            if not ok_r:
                                break
                            p0 = apply_image_processing(fr0_r, snap)[:out_h, :out_w]
                            if snap.vision_mode and hq_glyph_data is not None:
                                p0 = render_hq_vision_bgr(p0, snap, hq_glyph_data, exact_size=(out_w, out_h))
                        proc_ff = _run_ffmpeg_encode(prof_args)
                        try:
                            proc_ff.stdin.write(p0.tobytes())
                            idx = 1
                            while True:
                                ok, fr = vcap.read()
                                if not ok:
                                    break
                                pf = apply_image_processing(fr, snap)[:out_h, :out_w]
                                if snap.vision_mode and hq_glyph_data is not None:
                                    pf = render_hq_vision_bgr(pf, snap, hq_glyph_data, exact_size=(out_w, out_h))
                                proc_ff.stdin.write(pf.tobytes())
                                idx += 1
                                with bg_lock:
                                    bg_progress = min(0.96, idx / vcount)
                            proc_ff.stdin.close()
                        except BrokenPipeError:
                            pass
                        err_bytes = proc_ff.stderr.read() if proc_ff.stderr else b""
                        rc = proc_ff.wait()
                        proc_ff = None
                        if rc == 0 and os.path.exists(out_path) and os.path.getsize(out_path) > 512:
                            exported_ok = True
                            break
                        last_err = err_bytes.decode("utf-8", errors="replace").strip()
                    if not exported_ok:
                        raise RuntimeError(last_err or "FFmpeg H.264/AAC MP4 encoding failed.")
                else:
                    # Fallback only if FFmpeg binary is absent: require H.264 codec cleanly
                    writer = None
                    for fourcc_tag in ("avc1", "H264"):
                        w_try = cv2.VideoWriter(out_path, cv2.VideoWriter_fourcc(*fourcc_tag), out_fps, (out_w, out_h))
                        if w_try.isOpened():
                            writer = w_try
                            break
                        w_try.release()
                    if writer is None:
                        raise RuntimeError("H.264 MP4 encoder (FFmpeg) is required for MP4 export.")
                    writer.write(p0)
                    idx = 1
                    while True:
                        ok, fr = vcap.read()
                        if not ok:
                            break
                        pf = apply_image_processing(fr, snap)[:out_h, :out_w]
                        if snap.vision_mode and hq_glyph_data is not None:
                            pf = render_hq_vision_bgr(pf, snap, hq_glyph_data, exact_size=(out_w, out_h))
                        writer.write(pf)
                        idx += 1
                        with bg_lock:
                            bg_progress = min(0.96, idx / vcount)
                    writer.release()

                with bg_lock:
                    bg_progress = 1.0
                    status_msg = f"SAVED HQ MP4 ({out_w}x{out_h}): {os.path.basename(out_path).upper()}"
                set_error(f"MP4 Export Complete: {os.path.basename(out_path)}", is_err=False)
            except Exception as exc:
                set_error(f"MP4 Export Failed: {exc}", is_err=True)
            finally:
                if proc_ff is not None and proc_ff.poll() is None:
                    proc_ff.kill()
                if vcap is not None:
                    vcap.release()
                with bg_lock:
                    bg_busy = False
                    bg_progress = 0.0

        with bg_lock:
            bg_busy = True
            bg_progress = 0.0
            bg_task_label = "Exporting MP4"
        threading.Thread(target=worker, daemon=True).start()

    def save_high_quality_media():
        nonlocal status_msg
        if raw_frame is None or bg_busy:
            return
        base = os.path.splitext(os.path.basename(media_path or "jeetu_vision"))[0]
        init_dir = os.path.dirname(media_path) if media_path else os.getcwd()
        if is_image:
            out_path = choose_save_path(f"{base}_HQ.png", is_image=True, initial_dir=init_dir)
            if not out_path:
                return
            try:
                proc_full = apply_image_processing(raw_frame, settings)
                if settings.vision_mode:
                    hq_pt = max(12, min(32, settings.vision_font_size * 2))
                    glyph_data = get_font_for_zoom(1.0, vision_font_cache, VISION_CHARS, hq_pt)
                    export_bgr = render_hq_vision_bgr(proc_full, settings, glyph_data)
                else:
                    export_bgr = proc_full
                ext = os.path.splitext(out_path)[1].lower()
                if ext in (".jpg", ".jpeg"):
                    ok = cv2.imwrite(out_path, export_bgr, [cv2.IMWRITE_JPEG_QUALITY, 98])
                elif ext == ".webp":
                    ok = cv2.imwrite(out_path, export_bgr, [cv2.IMWRITE_WEBP_QUALITY, 98])
                else:
                    ok = cv2.imwrite(out_path, export_bgr, [cv2.IMWRITE_PNG_COMPRESSION, 1])
                if not ok:
                    raise IOError("Failed to write output image.")
                status_msg = f"SAVED HQ IMAGE: {os.path.basename(out_path).upper()}"
            except Exception as exc:
                set_error(f"Save failed: {exc}")
        else:
            out_path = choose_save_path(f"{base}_HQ.mp4", is_image=False, initial_dir=init_dir)
            if out_path:
                start_video_export(out_path=out_path)

    def clamp_pan(px, py, z, fw, fh):
        vw = fw / max(1.0, z)
        vh = fh / max(1.0, z)
        return max(0.0, min(max(0.0, fw - vw), px)), max(0.0, min(max(0.0, fh - vh), py))

    def apply_zoom_at(zoom_factor, mx, my):
        nonlocal target_zoom, target_pan_x, target_pan_y
        if proc_frame is None:
            return
        fh, fw = proc_frame.shape[:2]
        nx = max(0.0, min(1.0, (mx - last_fit_rect.x) / max(1, last_fit_rect.w)))
        ny = max(0.0, min(1.0, (my - last_fit_rect.y) / max(1, last_fit_rect.h)))
        prev_zoom = target_zoom
        new_zoom = max(MIN_ZOOM, min(MAX_ZOOM, prev_zoom * zoom_factor))
        target_zoom = new_zoom
        if new_zoom <= 1.0001:
            target_pan_x = 0.0
            target_pan_y = 0.0
        else:
            old_vw = fw / max(1.0, prev_zoom)
            old_vh = fh / max(1.0, prev_zoom)
            wx = target_pan_x + nx * old_vw
            wy = target_pan_y + ny * old_vh
            new_vw = fw / new_zoom
            new_vh = fh / new_zoom
            target_pan_x, target_pan_y = clamp_pan(wx - nx * new_vw, wy - ny * new_vh, new_zoom, fw, fh)

    def set_zoom_centered(new_zoom):
        nonlocal target_zoom, target_pan_x, target_pan_y, vision_dirty
        if proc_frame is None:
            return
        fh, fw = proc_frame.shape[:2]
        clamped = max(MIN_ZOOM, min(MAX_ZOOM, float(new_zoom)))
        if clamped <= 1.0001:
            target_zoom = clamped
            target_pan_x = 0.0
            target_pan_y = 0.0
        else:
            old_vw = fw / max(1.0, target_zoom)
            old_vh = fh / max(1.0, target_zoom)
            cx = fw * 0.5 if target_zoom <= 1.0001 else target_pan_x + old_vw * 0.5
            cy = fh * 0.5 if target_zoom <= 1.0001 else target_pan_y + old_vh * 0.5
            new_vw = fw / clamped
            new_vh = fh / clamped
            target_zoom = clamped
            target_pan_x, target_pan_y = clamp_pan(cx - new_vw * 0.5, cy - new_vh * 0.5, clamped, fw, fh)
        vision_dirty = True

    def apply_zoom_slider_x(mx):
        track = clickable_rects.get("zoom_slider_track")
        if track is None or track.w <= 0:
            return
        t = max(0.0, min(1.0, (mx - track.x) / max(1, track.w)))
        set_zoom_centered(t_to_zoom(t))

    def zoom_to_original_100():
        nonlocal target_zoom, target_pan_x, target_pan_y
        if proc_frame is None:
            return
        fh, fw = proc_frame.shape[:2]
        fit_scale = min(last_fit_rect.w / max(1, fw), last_fit_rect.h / max(1, fh))
        desired = max(1.0, min(MAX_ZOOM, 1.0 / max(1e-4, fit_scale)))
        target_zoom = desired
        target_pan_x, target_pan_y = clamp_pan(
            fw * 0.5 - (fw / desired) * 0.5,
            fh * 0.5 - (fh / desired) * 0.5,
            desired, fw, fh,
        )

    def apply_slider_value(key, mx, use_proxy=True):
        nonlocal vision_dirty, status_msg
        track, _, _ = slider_hit_rects[key]
        if track.w <= 0:
            return
        t = max(0.0, min(1.0, (mx - track.x) / max(1, track.w)))
        slider_visual[key] = t
        if key == "speed":
            if is_image:
                return
            snapped = max(0.5, min(3.0, round((0.5 + t * 2.5) * 2.0) / 2.0))
            settings.playback_speed = snapped
            slider_visual[key] = (snapped - 0.5) / 2.5
            if prefetcher is not None:
                prefetcher.set_speed(snapped)
            spd_txt = f"{int(snapped)}x" if abs(snapped - round(snapped)) < 0.05 else f"{snapped:.1f}x"
            status_msg = f"Playback Speed: {spd_txt}"
            return
        elif key == "brightness":
            settings.brightness = -100.0 + t * 200.0
        elif key == "contrast":
            settings.contrast = 0.2 + t * 2.3
        elif key == "sharpness":
            settings.sharpness = t * 2.0
        elif key == "clarity":
            settings.clarity = t * 2.0
        elif key == "vision_cols":
            settings.vision_cols = int(round(40 + t * 160))
        elif key == "vision_font":
            settings.vision_font_size = int(round(4 + t * 14))
        elif key == "bright_boost":
            settings.brightness_boost = 0.6 + t * 1.4
        elif key == "gamma":
            settings.color_gamma = 0.4 + t * 1.0
        elif key == "sat_boost":
            settings.saturation_boost = 0.4 + t * 1.4
        if key in ("vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost"):
            view_cache.clear()
            vision_dirty = True
        else:
            reprocess_current(use_proxy=use_proxy)

    def reset_single_slider(key):
        nonlocal vision_dirty, status_msg
        if key == "speed" and is_image:
            return
        attr, vmin, vmax, _ = SLIDER_SPEC[key]
        old_val = float(getattr(settings, attr))
        def_val = getattr(_def_settings, attr)
        slider_visual[key] = max(0.0, min(1.0, (old_val - vmin) / max(1e-6, vmax - vmin)))
        setattr(settings, attr, def_val)
        if key == "speed":
            if prefetcher is not None:
                prefetcher.set_speed(def_val)
            status_msg = "Reset playback speed to 1x"
        elif key in ("vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost"):
            view_cache.clear()
            vision_dirty = True
            status_msg = f"Reset {key.replace('_', ' ')} to default"
        else:
            reprocess_current(use_proxy=False)
            status_msg = f"Reset {key.replace('_', ' ')} to default"

    # Optional CLI argument auto-opens workspace
    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        load_uploaded_file(sys.argv[1], enter_workspace=True)

    clock = pygame.time.Clock()
    running = True

    while running:
        win_w, win_h = screen.get_size()
        mouse_pos = pygame.mouse.get_pos()
        pending_slider_x = None

        # ---------------------------------------------------------------
        # Event Handling
        # ---------------------------------------------------------------
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
            elif event.type == pygame.VIDEORESIZE:
                win_w = max(980, event.w)
                win_h = max(640, event.h)
                screen = pygame.display.set_mode((win_w, win_h), pygame.RESIZABLE)
                vision_dirty = True
            elif event.type == pygame.DROPFILE:
                load_uploaded_file(event.file, enter_workspace=(screen_mode == "workspace"))
            elif event.type == pygame.MOUSEWHEEL and screen_mode == "workspace" and proc_frame is not None:
                ws_rect = clickable_rects.get("workspace")
                if ws_rect and ws_rect.collidepoint(mouse_pos) and event.y != 0:
                    apply_zoom_at(ZOOM_STEP ** event.y, mouse_pos[0], mouse_pos[1])
            elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                if screen_mode == "upload":
                    if clickable_rects.get("up_browse") and clickable_rects["up_browse"].collidepoint(event.pos):
                        picked = choose_media_file()
                        if picked:
                            load_uploaded_file(picked, enter_workspace=False)
                    elif raw_frame is None and clickable_rects.get("up_drop") and clickable_rects["up_drop"].collidepoint(event.pos):
                        picked = choose_media_file()
                        if picked:
                            load_uploaded_file(picked, enter_workspace=False)
                    elif clickable_rects.get("up_remove") and clickable_rects["up_remove"].collidepoint(event.pos):
                        unload_media()
                    elif clickable_rects.get("up_replace") and clickable_rects["up_replace"].collidepoint(event.pos):
                        picked = choose_media_file(os.path.dirname(media_path) if media_path else None)
                        if picked:
                            load_uploaded_file(picked, enter_workspace=False)
                    elif clickable_rects.get("up_open") and clickable_rects["up_open"].collidepoint(event.pos):
                        screen_mode = "workspace"
                        reset_zoom()
                        reprocess_current()
                        if raw_frame is not None:
                            intro_anim = ParticleIntroTransition(proc_frame if proc_frame is not None else raw_frame, vision_mode=settings.vision_mode)
                else:
                    # Check per-slider mini reset buttons first, then slider tracks
                    hit_mini_reset = None
                    hit_slider = None
                    for skey, (_, srect, mrect) in slider_hit_rects.items():
                        if mrect is not None and mrect.collidepoint(event.pos):
                            hit_mini_reset = skey
                            break
                        if srect.collidepoint(event.pos):
                            hit_slider = skey
                            break
                    if hit_mini_reset:
                        active_slider = None
                        last_slider_x = None
                        reset_single_slider(hit_mini_reset)
                    elif hit_slider:
                        active_slider = hit_slider
                        pending_slider_x = event.pos[0]
                        last_slider_x = event.pos[0]
                    elif clickable_rects.get("nav_upload") and clickable_rects["nav_upload"].collidepoint(event.pos):
                        picked = choose_media_file(os.path.dirname(media_path) if media_path else None)
                        if picked:
                            load_uploaded_file(picked, enter_workspace=True)
                    elif clickable_rects.get("nav_remove") and clickable_rects["nav_remove"].collidepoint(event.pos):
                        unload_media()
                    elif clickable_rects.get("nav_tools") and clickable_rects["nav_tools"].collidepoint(event.pos):
                        active_tab = "tools"
                    elif clickable_rects.get("nav_analysis") and clickable_rects["nav_analysis"].collidepoint(event.pos):
                        active_tab = "analysis"
                        if analysis_dirty and proc_frame is not None:
                            analysis_data = compute_frame_analysis(proc_frame)
                            analysis_dirty = False
                    elif clickable_rects.get("nav_changes") and clickable_rects["nav_changes"].collidepoint(event.pos):
                        active_tab = "changes"
                    elif clickable_rects.get("nav_settings") and clickable_rects["nav_settings"].collidepoint(event.pos):
                        active_tab = "settings"
                    elif clickable_rects.get("nav_reset") and clickable_rects["nav_reset"].collidepoint(event.pos):
                        settings.reset_processing()
                        is_paused = False
                        if prefetcher is not None:
                            prefetcher.set_speed(settings.playback_speed)
                            prefetcher.set_paused(False)
                        slider_visual.clear()
                        reset_zoom()
                        reprocess_current()
                        status_msg = "RESET ALL SETTINGS TO DEFAULT"
                    elif clickable_rects.get("btn_reset_main") and clickable_rects["btn_reset_main"].collidepoint(event.pos):
                        settings.reset_changes()
                        is_paused = False
                        if prefetcher is not None:
                            prefetcher.set_speed(settings.playback_speed)
                            prefetcher.set_paused(False)
                        slider_visual.clear()
                        reset_zoom()
                        reprocess_current()
                        status_msg = "RESET CHANGES & CONTROLS TO DEFAULT"
                    elif clickable_rects.get("btn_reset_tools") and clickable_rects["btn_reset_tools"].collidepoint(event.pos):
                        settings.reset_tools()
                        vision_dirty = True
                        status_msg = "RESET PROCESSING TOOLS TO DEFAULT"
                    elif clickable_rects.get("btn_reset_settings") and clickable_rects["btn_reset_settings"].collidepoint(event.pos):
                        settings.reset_engine_settings()
                        slider_visual.clear()
                        vision_dirty = True
                        status_msg = "RESET ENGINE SETTINGS TO DEFAULT"
                    elif clickable_rects.get("tog_gray") and clickable_rects["tog_gray"].collidepoint(event.pos):
                        settings.grayscale = not settings.grayscale
                        reprocess_current()
                    elif clickable_rects.get("tog_vision") and clickable_rects["tog_vision"].collidepoint(event.pos):
                        settings.vision_mode = not settings.vision_mode
                        vision_dirty = True
                    elif clickable_rects.get("btn_rotate") and clickable_rects["btn_rotate"].collidepoint(event.pos):
                        settings.rotation_steps = (settings.rotation_steps + 1) % 4
                        reset_zoom()
                        reprocess_current()
                    elif clickable_rects.get("btn_auto_enhance") and clickable_rects["btn_auto_enhance"].collidepoint(event.pos):
                        settings.clarity = 1.35
                        settings.sharpness = 0.90
                        settings.contrast = 1.24
                        settings.brightness = 8.0
                        slider_visual.clear()
                        reprocess_current(use_proxy=False)
                        status_msg = "APPLIED AUTO CLARITY PRESET"
                    elif clickable_rects.get("btn_auto_reset") and clickable_rects["btn_auto_reset"].collidepoint(event.pos):
                        if is_auto_clarity_modified():
                            settings.clarity = DEFAULT_CLARITY
                            settings.sharpness = DEFAULT_SHARPNESS
                            settings.contrast = DEFAULT_CONTRAST
                            settings.brightness = DEFAULT_BRIGHTNESS
                            slider_visual.clear()
                            reprocess_current(use_proxy=False)
                            status_msg = "AUTO CLARITY RESET TO DEFAULT"
                    elif clickable_rects.get("btn_export_video") and clickable_rects["btn_export_video"].collidepoint(event.pos):
                        save_high_quality_media()
                    elif clickable_rects.get("btn_save_hq") and clickable_rects["btn_save_hq"].collidepoint(event.pos):
                        save_high_quality_media()
                    elif clickable_rects.get("zoom_slider_hit") and clickable_rects["zoom_slider_hit"].collidepoint(event.pos):
                        dragging_zoom_slider = True
                        last_zoom_slider_x = event.pos[0]
                        apply_zoom_slider_x(event.pos[0])
                    elif clickable_rects.get("zoom_out") and clickable_rects["zoom_out"].collidepoint(event.pos):
                        apply_zoom_at(1.0 / ZOOM_STEP, last_fit_rect.centerx, last_fit_rect.centery)
                    elif clickable_rects.get("zoom_in") and clickable_rects["zoom_in"].collidepoint(event.pos):
                        apply_zoom_at(ZOOM_STEP, last_fit_rect.centerx, last_fit_rect.centery)
                    elif clickable_rects.get("btn_play_pause") and clickable_rects["btn_play_pause"].collidepoint(event.pos):
                        if not is_image:
                            is_paused = not is_paused
                            if prefetcher is not None:
                                prefetcher.set_paused(is_paused)
                            status_msg = "Video Paused" if is_paused else "Video Resumed"
                    elif clickable_rects.get("zoom_fit") and clickable_rects["zoom_fit"].collidepoint(event.pos):
                        reset_zoom()
                    elif clickable_rects.get("zoom_100") and clickable_rects["zoom_100"].collidepoint(event.pos):
                        zoom_to_original_100()
                    elif clickable_rects.get("workspace") and clickable_rects["workspace"].collidepoint(event.pos):
                        if target_zoom > 1.001:
                            panning = True
                            last_mouse_pos = event.pos
            elif event.type == pygame.MOUSEBUTTONUP and event.button == 1:
                if active_slider is not None:
                    final_x = pending_slider_x if pending_slider_x is not None else event.pos[0]
                    apply_slider_value(active_slider, final_x, use_proxy=False)
                    pending_slider_x = None
                    active_slider = None
                    last_slider_x = None
                if dragging_zoom_slider:
                    apply_zoom_slider_x(event.pos[0])
                    dragging_zoom_slider = False
                    last_zoom_slider_x = None
                    vision_dirty = True
                panning = False
            elif event.type == pygame.MOUSEMOTION:
                if active_slider:
                    pending_slider_x = event.pos[0]
                elif dragging_zoom_slider:
                    last_zoom_slider_x = event.pos[0]
                    apply_zoom_slider_x(event.pos[0])
                elif panning and proc_frame is not None:
                    dx = event.pos[0] - last_mouse_pos[0]
                    dy = event.pos[1] - last_mouse_pos[1]
                    last_mouse_pos = event.pos
                    fh, fw = proc_frame.shape[:2]
                    vw = fw / max(1.0, target_zoom)
                    vh = fh / max(1.0, target_zoom)
                    target_pan_x, target_pan_y = clamp_pan(
                        target_pan_x - dx * (vw / max(1, last_fit_rect.w)),
                        target_pan_y - dy * (vh / max(1, last_fit_rect.h)),
                        target_zoom, fw, fh,
                    )
            elif event.type == pygame.KEYDOWN:
                if event.key == pygame.K_ESCAPE:
                    running = False
                elif screen_mode == "workspace" and proc_frame is not None:
                    if event.key in (pygame.K_0, pygame.K_f):
                        reset_zoom()
                    elif event.key == pygame.K_1:
                        zoom_to_original_100()
                    elif event.key == pygame.K_r:
                        settings.reset_processing()
                        is_paused = False
                        if prefetcher is not None:
                            prefetcher.set_speed(settings.playback_speed)
                            prefetcher.set_paused(False)
                        slider_visual.clear()
                        reset_zoom()
                        reprocess_current()
                        status_msg = "RESET ALL SETTINGS TO DEFAULT"
                    elif event.key == pygame.K_SPACE and not is_image:
                        is_paused = not is_paused
                        if prefetcher is not None:
                            prefetcher.set_paused(is_paused)
                        status_msg = "Video Paused" if is_paused else "Video Resumed"

        if screen_mode != "workspace" or active_tab not in ("changes", "settings"):
            slider_hit_rects.clear()

        # Apply coalesced slider motion once per frame (zero delay, zero shattering)
        if active_slider:
            if pending_slider_x is None and pygame.mouse.get_pressed()[0] and mouse_pos[0] != last_slider_x:
                pending_slider_x = mouse_pos[0]
            if pending_slider_x is not None:
                last_slider_x = pending_slider_x
                apply_slider_value(active_slider, pending_slider_x, use_proxy=is_image)
            if not pygame.mouse.get_pressed()[0]:
                finished_key = active_slider
                active_slider = None
                last_slider_x = None
                if is_image and finished_key not in ("speed", "vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost"):
                    reprocess_current(use_proxy=False)
        if dragging_zoom_slider and not pygame.mouse.get_pressed()[0]:
            dragging_zoom_slider = False
            last_zoom_slider_x = None

        # Smooth zoom/pan interpolation
        zoom_animating = (
            abs(current_zoom - target_zoom) > max(1e-3, target_zoom * 1e-4)
            or abs(current_pan_x - target_pan_x) > 0.01
            or abs(current_pan_y - target_pan_y) > 0.01
        )
        if zoom_animating:
            current_zoom += (target_zoom - current_zoom) * 0.28
            current_pan_x += (target_pan_x - current_pan_x) * 0.28
            current_pan_y += (target_pan_y - current_pan_y) * 0.28
            if abs(current_zoom - target_zoom) <= max(1e-3, target_zoom * 1e-4):
                current_zoom = target_zoom
                current_pan_x = target_pan_x
                current_pan_y = target_pan_y
            vision_dirty = True

        # Continuously loop video playback at 160 FPS when unpaused
        now_t = time.perf_counter()
        dt_loop = min(0.08, max(0.0, now_t - last_loop_t))
        last_loop_t = now_t
        if screen_mode == "workspace" and not is_image and not is_paused and prefetcher is not None and raw_frame is not None:
            video_anim_time += dt_loop * max(0.5, settings.playback_speed)
            item = prefetcher.get_frame()
            if item is not None:
                raw_frame, current_frame_idx = item
                reprocess_current()

        # ---------------------------------------------------------------
        # Render Transparent Frosted Glass Dashboard Screen
        # ---------------------------------------------------------------
        screen.blit(ui.backdrop(win_w, win_h), (0, 0))
        clickable_rects.clear()
        slider_hit_rects.clear()

        if screen_mode == "upload":
            # Translucent Glass Top Header
            ui.glass_rect(screen, pygame.Rect(0, 0, win_w, TOPBAR_H), 0, (14, 24, 46, 152), None, 0, top_glint=False)
            pygame.draw.line(screen, (68, 96, 146), (0, TOPBAR_H - 1), (win_w, TOPBAR_H - 1), 1)
            pygame.draw.circle(screen, COL_ACCENT_HOVER, (22, TOPBAR_H // 2), 4)
            t1 = ui.text("Jeetu Vision Lab", "h2", COL_TEXT)
            t2 = ui.text("Image & Video Analysis Platform", "small", COL_TEXT_MUTED)
            screen.blit(t1, (34, TOPBAR_H // 2 - t1.get_height() // 2))
            screen.blit(t2, (48 + t1.get_width(), TOPBAR_H // 2 - t2.get_height() // 2))

            card_w = min(860, win_w - 80)
            card_h = min(560, win_h - 120)
            card = pygame.Rect((win_w - card_w) // 2, TOPBAR_H + (win_h - TOPBAR_H - card_h) // 2, card_w, card_h)
            ui.glass_rect(screen, card, 14, (14, 24, 46, 144), (148, 187, 255, 44), 1)

            if raw_frame is None:
                drop_rect = card.inflate(-48, -48)
                is_hov = drop_rect.collidepoint(mouse_pos)
                ui.glass_rect(
                    screen,
                    drop_rect,
                    12,
                    (28, 48, 86, 128) if is_hov else (18, 30, 56, 102),
                    (56, 189, 248, 165) if is_hov else (148, 187, 255, 58),
                    1,
                )
                clickable_rects["up_drop"] = drop_rect

                cx, cy = drop_rect.centerx, drop_rect.centery - 34
                ui.glass_rect(screen, pygame.Rect(cx - 42, cy - 42, 84, 84), 42, (14, 165, 233, 56), (56, 189, 248, 155), 1)
                screen.blit(ui.upload_hero, (cx - ui.upload_hero.get_width() // 2, cy - ui.upload_hero.get_height() // 2))

                ht = ui.text("Upload Image or Video for Analysis", "h1", COL_TEXT)
                st = ui.text("Drag and drop a file anywhere here, or browse your computer", "body", COL_TEXT_MUTED)
                ft = ui.text("Supported: PNG, JPG, JPEG, WEBP, MP4, AVI, MOV", "small", COL_TEXT_DIM)
                screen.blit(ht, (cx - ht.get_width() // 2, cy + 56))
                screen.blit(st, (cx - st.get_width() // 2, cy + 90))
                screen.blit(ft, (cx - ft.get_width() // 2, cy + 116))

                btn_r = pygame.Rect(cx - 88, cy + 146, 176, 38)
                draw_button(screen, ui, btn_r, "Choose File", "upload", "primary", btn_r.collidepoint(mouse_pos))
                clickable_rects["up_browse"] = btn_r
            else:
                # Large transparent preview stage with detected type, Remove, Replace, and Open Workspace
                prev_box = pygame.Rect(card.x + 24, card.y + 20, card.w - 48, card.h - 116)
                ui.glass_rect(screen, prev_box, 10, (6, 11, 22, 140), (148, 187, 255, 42), 1)
                frect = compute_fit_rect(raw_frame.shape[1], raw_frame.shape[0], prev_box.inflate(-16, -16))
                up_key = (id(raw_frame), frect.size)
                if upload_preview_cache.get("key") != up_key:
                    upload_preview_cache["key"] = up_key
                    upload_preview_cache["surf"] = bgr_to_surface(raw_frame, frect.size)
                screen.blit(upload_preview_cache["surf"], frect.topleft)

                badge_txt = "IMAGE" if is_image else f"VIDEO  •  {total_frames} FRAMES  •  {TARGET_VIDEO_FPS} FPS"
                upper_name = os.path.basename(media_path).upper()
                info_s = ui.text(f"{upper_name}   ({raw_frame.shape[1]}x{raw_frame.shape[0]})   —   {badge_txt}", "body", COL_TEXT)
                screen.blit(info_s, (card.x + 24, prev_box.bottom + 14))

                by = card.bottom - 52
                r_rem = pygame.Rect(card.x + 24, by, 114, 36)
                r_rep = pygame.Rect(r_rem.right + 10, by, 118, 36)
                r_open = pygame.Rect(card.right - 252, by, 228, 36)
                draw_button(screen, ui, r_rem, "Remove", "trash", "danger", r_rem.collidepoint(mouse_pos))
                draw_button(screen, ui, r_rep, "Replace", "upload", "default", r_rep.collidepoint(mouse_pos))
                draw_button(screen, ui, r_open, "Run with Jeetu Vision Lab", "analysis", "primary", r_open.collidepoint(mouse_pos))
                clickable_rects["up_remove"] = r_rem
                clickable_rects["up_replace"] = r_rep
                clickable_rects["up_open"] = r_open

        else:
            # --- 3-Pane Transparent Glass Dashboard Workspace ---
            # 1. Floating Translucent Top Header Bar
            ui.glass_rect(screen, pygame.Rect(0, 0, win_w, TOPBAR_H), 0, (14, 24, 46, 152), None, 0, top_glint=False)
            pygame.draw.line(screen, (68, 96, 146), (0, TOPBAR_H - 1), (win_w, TOPBAR_H - 1), 1)
            pygame.draw.circle(screen, COL_ACCENT_HOVER, (18, TOPBAR_H // 2), 4)
            brand = ui.text("Jeetu Vision Lab", "h2", COL_TEXT)
            screen.blit(brand, (29, TOPBAR_H // 2 - brand.get_height() // 2))

            kind_tag = "IMAGE" if is_image else "VIDEO"
            badge_r = pygame.Rect(brand.get_width() + 40, 13, 52, 22)
            ui.glass_rect(screen, badge_r, 6, (14, 165, 233, 48), (56, 189, 248, 145), 1)
            bt = ui.text(kind_tag, "badge", (186, 230, 253))
            screen.blit(bt, (badge_r.centerx - bt.get_width() // 2, badge_r.centery - bt.get_height() // 2))

            # Top-right High-Quality Save button
            r_save = pygame.Rect(win_w - 116, 8, 100, 32)
            draw_button(
                screen, ui, r_save,
                "Save" if not bg_busy else "Saving...", "save", "primary",
                r_save.collidepoint(mouse_pos) and not bg_busy, enabled=not bg_busy,
            )
            clickable_rects["btn_save_hq"] = r_save

            max_fn_w = max(80, r_save.x - badge_r.right - (290 if bg_busy else 28))
            fname = ui.truncate(os.path.basename(media_path or "").upper(), "semi", max_fn_w)
            fname_surf = ui.text(fname, "semi", COL_TEXT)
            screen.blit(fname_surf, (badge_r.right + 12, TOPBAR_H // 2 - fname_surf.get_height() // 2))

            # Progress indicator if exporting
            if bg_busy:
                with bg_lock:
                    prog = bg_progress
                    lbl = bg_task_label
                pbar = pygame.Rect(r_save.x - 156, 18, 140, 12)
                ui.glass_rect(screen, pbar, 6, (30, 44, 74, 160), (148, 187, 255, 65), 1)
                pygame.draw.rect(screen, COL_GREEN, (pbar.x, pbar.y, max(6, int(pbar.w * prog)), pbar.h), border_radius=6)
                pt = ui.text(f"{lbl} {int(prog * 100)}%", "small", COL_TEXT_MUTED)
                screen.blit(pt, (pbar.x - pt.get_width() - 10, 16))

            # 2. Floating Frosted Glass Left Sidebar
            left_card = pygame.Rect(8, TOPBAR_H + 8, LEFT_SIDEBAR_W - 14, win_h - TOPBAR_H - 16)
            ui.glass_rect(screen, left_card, 12, (14, 24, 46, 144), (148, 187, 255, 44), 1)

            nav_items = [
                ("nav_upload", "Upload / Replace", "upload", False),
                ("nav_tools", "Processing Tools", "tools", active_tab == "tools"),
                ("nav_analysis", "Analysis", "analysis", active_tab == "analysis"),
                ("nav_changes", "Changes", "changes", active_tab == "changes"),
                ("nav_settings", "Settings", "settings", active_tab == "settings"),
            ]
            ny = TOPBAR_H + 20
            for key, label, icon_name, is_active in nav_items:
                nr = pygame.Rect(16, ny, LEFT_SIDEBAR_W - 30, 38)
                hov = nr.collidepoint(mouse_pos)
                draw_button(screen, ui, nr, label, icon_name, "active" if is_active else "default", hov)
                clickable_rects[key] = nr
                ny += 46

            # Remove file button + Prominent RESET button at bottom of Left Sidebar
            r_rem_ws = pygame.Rect(16, win_h - 104, LEFT_SIDEBAR_W - 30, 36)
            r_rst_ws = pygame.Rect(16, win_h - 58, LEFT_SIDEBAR_W - 30, 40)
            can_reset = settings.has_active_changes() or abs(current_zoom - DEFAULT_ZOOM) > 0.005
            draw_button(screen, ui, r_rem_ws, "Remove File", "trash", "default", r_rem_ws.collidepoint(mouse_pos))
            draw_button(screen, ui, r_rst_ws, "RESET", "reset", "danger", r_rst_ws.collidepoint(mouse_pos), enabled=can_reset)
            clickable_rects["nav_remove"] = r_rem_ws
            clickable_rects["nav_reset"] = r_rst_ws

            # 3. Floating Frosted Glass Right Inspector Card
            right_card = pygame.Rect(win_w - RIGHT_SIDEBAR_W + 6, TOPBAR_H + 8, RIGHT_SIDEBAR_W - 14, win_h - TOPBAR_H - 16)
            ui.glass_rect(screen, right_card, 12, (14, 24, 46, 144), (148, 187, 255, 44), 1)

            rx = right_card.x + 12
            rw = right_card.w - 24
            ry = TOPBAR_H + 20

            tab_titles = {
                "changes": "Changes & Controls",
                "tools": "Processing Tools",
                "analysis": "Media Analysis",
                "settings": "Engine Settings",
            }
            screen.blit(ui.text(tab_titles[active_tab], "h2", COL_TEXT), (rx, ry))
            ry += 30

            if active_tab == "changes":
                toggles = [
                    ("tog_gray", "Grayscale", settings.grayscale),
                ]
                for tkey, tlbl, tval in toggles:
                    tr = pygame.Rect(rx, ry, rw, 34)
                    draw_toggle_row(screen, ui, tr, tlbl, tval, tr.collidepoint(mouse_pos))
                    clickable_rects[tkey] = tr
                    ry += 42

                ry += 6
                for old_k in ("vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost"):
                    slider_hit_rects.pop(old_k, None)
                speed_fmt = lambda v: f"{int(round(v))}x" if abs(v - round(v)) < 0.05 else f"{v:.1f}x"
                speed_lbl = "Playback Speed (Video Only)" if is_image else "Playback Speed"
                sliders = [
                    ("speed", speed_lbl, settings.playback_speed, 0.5, 3.0, speed_fmt),
                    ("brightness", "Brightness", settings.brightness, -100.0, 100.0, lambda v: f"{v:+.0f}"),
                    ("contrast", "Contrast", settings.contrast, 0.2, 2.5, lambda v: f"{v:.2f}x"),
                    ("sharpness", "Sharpness", settings.sharpness, 0.0, 2.0, lambda v: f"{int(round(v * 50))}%"),
                    ("clarity", "Clarity", settings.clarity, 0.0, 2.0, lambda v: f"{int(round(v * 50))}%"),
                ]
                for skey, slbl, sval, vmin, vmax, sfmt in sliders:
                    sr = pygame.Rect(rx, ry, rw, 40)
                    is_dis = bool(skey == "speed" and is_image)
                    vis_t = None if is_dis else slider_visual.get(skey)
                    if not is_dis and active_slider != skey and vis_t is not None:
                        target_t = max(0.0, min(1.0, (sval - vmin) / max(1e-6, vmax - vmin)))
                        vis_t += (target_t - vis_t) * 0.45
                        if abs(vis_t - target_t) < 0.002:
                            slider_visual.pop(skey, None)
                            vis_t = None
                        else:
                            slider_visual[skey] = vis_t
                    prev_mrect = slider_hit_rects.get(skey, (None, None, None))[2]
                    m_hover = bool(not is_dis and prev_mrect is not None and prev_mrect.collidepoint(mouse_pos) and active_slider is None)
                    slider_hit_rects[skey] = draw_slider(
                        screen, ui, sr, slbl, sval, vmin, vmax, sfmt,
                        active_slider == skey, visual_t=vis_t,
                        is_modified=slider_is_modified(skey), mini_hover=m_hover, disabled=is_dis,
                    )
                    ry += 48

                ry += 6
                r_rot = pygame.Rect(rx, ry, (rw - 8) // 2, 38)
                r_rst_r = pygame.Rect(r_rot.right + 8, ry, rw - r_rot.w - 8, 38)
                draw_button(screen, ui, r_rot, "Rotate 90\u00b0", "rotate", "default", r_rot.collidepoint(mouse_pos))
                draw_button(screen, ui, r_rst_r, "Reset", "reset", "danger", r_rst_r.collidepoint(mouse_pos), enabled=settings.has_changes_modified() or abs(current_zoom - DEFAULT_ZOOM) > 0.005)
                clickable_rects["btn_rotate"] = r_rot
                clickable_rects["btn_reset_main"] = r_rst_r

            elif active_tab == "tools":
                t_asc = pygame.Rect(rx, ry, rw, 34)
                draw_toggle_row(screen, ui, t_asc, "VISION Pixel Engine", settings.vision_mode, t_asc.collidepoint(mouse_pos))
                clickable_rects["tog_vision"] = t_asc
                ry += 44

                b_auto = pygame.Rect(rx, ry, rw - 82, 36)
                b_auto_rst = pygame.Rect(b_auto.right + 8, ry, 74, 36)
                draw_button(screen, ui, b_auto, "Auto Clarity Preset", "changes", "default", b_auto.collidepoint(mouse_pos))
                draw_button(screen, ui, b_auto_rst, "Reset", "reset", "danger", b_auto_rst.collidepoint(mouse_pos), enabled=is_auto_clarity_modified())
                clickable_rects["btn_auto_enhance"] = b_auto
                clickable_rects["btn_auto_reset"] = b_auto_rst
                ry += 44

                if not is_image:
                    b_exp = pygame.Rect(rx, ry, rw, 38)
                    draw_button(screen, ui, b_exp, "Export Processed Video", "save", "primary", b_exp.collidepoint(mouse_pos), enabled=not bg_busy)
                    clickable_rects["btn_export_video"] = b_exp
                    ry += 46

                b_rst_t = pygame.Rect(rx, ry, rw, 38)
                draw_button(screen, ui, b_rst_t, "Reset Tools", "reset", "danger", b_rst_t.collidepoint(mouse_pos), enabled=settings.has_tools_modified())
                clickable_rects["btn_reset_tools"] = b_rst_t

            elif active_tab == "analysis" and analysis_data is not None:
                h_rect = pygame.Rect(rx, ry, rw, 128)
                draw_histogram(screen, ui, h_rect, analysis_data["hist"])
                ry += 142
                rows_info = [
                    ("Resolution", f"{analysis_data['width']} x {analysis_data['height']} px"),
                    ("Aspect Ratio", f"{analysis_data['width'] / max(1, analysis_data['height']):.2f} : 1"),
                    ("Mean Brightness", f"{analysis_data['mean_lum']:.1f} / 255"),
                    ("RMS Contrast", f"{analysis_data['contrast']:.1f}"),
                    ("Sharpness (Laplacian)", f"{analysis_data['sharpness']:.1f}"),
                    ("Edge Density", f"{analysis_data['edge_pct']:.2f}%"),
                    ("Media Mode", "Image" if is_image else f"Frame {current_frame_idx + 1}/{total_frames}"),
                ]
                for k_lbl, v_lbl in rows_info:
                    card_r = pygame.Rect(rx, ry, rw, 30)
                    ui.glass_rect(screen, card_r, 8, (24, 39, 70, 108), (148, 187, 255, 42), 1)
                    screen.blit(ui.text(k_lbl, "small", COL_TEXT_MUTED), (rx + 10, card_r.centery - 7))
                    vt = ui.text(v_lbl, "mono", (224, 242, 254))
                    screen.blit(vt, (card_r.right - vt.get_width() - 10, card_r.centery - vt.get_height() // 2))
                    ry += 36

            elif active_tab == "settings":
                for old_k in ("speed", "brightness", "contrast", "sharpness", "clarity"):
                    slider_hit_rects.pop(old_k, None)
                eng_sliders = [
                    ("vision_cols", "VISION Grid Columns", settings.vision_cols, 40, 200, lambda v: f"{int(v)}"),
                    ("vision_font", "VISION Font Size", settings.vision_font_size, 4, 18, lambda v: f"{int(v)}pt"),
                    ("bright_boost", "VISION Color Boost", settings.brightness_boost, 0.6, 2.0, lambda v: f"{v:.2f}x"),
                    ("gamma", "VISION Gamma", settings.color_gamma, 0.4, 1.4, lambda v: f"{v:.2f}"),
                    ("sat_boost", "VISION Saturation", settings.saturation_boost, 0.4, 1.8, lambda v: f"{v:.2f}x"),
                ]
                for skey, slbl, sval, vmin, vmax, sfmt in eng_sliders:
                    sr = pygame.Rect(rx, ry, rw, 40)
                    vis_t = slider_visual.get(skey)
                    if active_slider != skey and vis_t is not None:
                        target_t = max(0.0, min(1.0, (sval - vmin) / max(1e-6, vmax - vmin)))
                        vis_t += (target_t - vis_t) * 0.45
                        if abs(vis_t - target_t) < 0.002:
                            slider_visual.pop(skey, None)
                            vis_t = None
                        else:
                            slider_visual[skey] = vis_t
                    prev_mrect = slider_hit_rects.get(skey, (None, None, None))[2]
                    m_hover = bool(prev_mrect is not None and prev_mrect.collidepoint(mouse_pos) and active_slider is None)
                    slider_hit_rects[skey] = draw_slider(
                        screen, ui, sr, slbl, sval, vmin, vmax, sfmt,
                        active_slider == skey, visual_t=vis_t,
                        is_modified=slider_is_modified(skey), mini_hover=m_hover,
                    )
                    ry += 50

                ry += 6
                b_rst_s = pygame.Rect(rx, ry, rw, 38)
                draw_button(screen, ui, b_rst_s, "Reset Settings", "reset", "danger", b_rst_s.collidepoint(mouse_pos), enabled=settings.has_settings_modified())
                clickable_rects["btn_reset_settings"] = b_rst_s

            # 4. Translucent Centre Workspace Glass Card + Floating Control Bar
            ws_rect = pygame.Rect(
                LEFT_SIDEBAR_W + 2,
                TOPBAR_H + 8,
                max(200, win_w - LEFT_SIDEBAR_W - RIGHT_SIDEBAR_W - 4),
                max(200, win_h - TOPBAR_H - CONTROL_BAR_H - 16),
            )
            ui.glass_rect(screen, ws_rect, 12, (8, 14, 28, 102), (148, 187, 255, 42), 1)
            clickable_rects["workspace"] = ws_rect
            if proc_frame is not None:
                fast_draw = bool(active_slider or panning or zoom_animating or not is_image)
                last_fit_rect, at_limit, vision_surf = render_workspace_media(
                    screen, ui, ws_rect, raw_frame, proc_frame, settings,
                    current_zoom, current_pan_x, current_pan_y, vision_surf, vision_font_cache, vision_dirty,
                    view_cache=view_cache, fast_mode=fast_draw, intro_anim=intro_anim,
                    is_image=is_image, anim_time=(0.0 if is_image else video_anim_time),
                )
                if intro_anim is not None and not intro_anim.active:
                    intro_anim = None
                vision_dirty = False

            # Floating Frosted Glass Bottom Workspace Control Dock
            cbar = pygame.Rect(LEFT_SIDEBAR_W + 2, win_h - CONTROL_BAR_H, ws_rect.w, CONTROL_BAR_H - 8)
            ui.glass_rect(screen, cbar, 12, (14, 24, 46, 152), (148, 187, 255, 44), 1)

            bx = cbar.x + 12
            by = cbar.centery - 15
            r_zout = pygame.Rect(bx, by, 30, 30)
            z_pct = ui.text(f"{int(round(current_zoom * 100)):,}%", "mono", (186, 230, 253))
            pct_slot_w = 56
            r_zin = pygame.Rect(r_zout.right + 6 + pct_slot_w, by, 30, 30)
            reserved_right = 468 if not is_image else 388
            zs_w = min(186, max(78, cbar.w - reserved_right))
            zs_track = pygame.Rect(r_zin.right + 10, cbar.centery - 3, zs_w, 6)
            r_fit = pygame.Rect(zs_track.right + 10, by, 48, 30)
            r_100 = pygame.Rect(r_fit.right + 6, by, 54, 30)

            draw_button(screen, ui, r_zout, "-", None, "default", r_zout.collidepoint(mouse_pos))
            screen.blit(z_pct, (r_zout.right + 3 + (pct_slot_w - z_pct.get_width()) // 2, cbar.centery - z_pct.get_height() // 2))
            draw_button(screen, ui, r_zin, "+", None, "default", r_zin.collidepoint(mouse_pos))

            # Logarithmic Zoom Slider (25% -> 20,000% smooth full zoom)
            pygame.draw.rect(screen, COL_TRACK, zs_track, border_radius=3)
            zt = zoom_to_t(target_zoom if dragging_zoom_slider else current_zoom)
            zfw = int(round(zs_track.w * zt))
            if zfw > 0:
                zcol = COL_ACCENT_HOVER if dragging_zoom_slider else COL_ACCENT
                pygame.draw.rect(screen, zcol, (zs_track.x, zs_track.y, zfw, zs_track.h), border_radius=3)
            z_knob, z_khalf = ui.knob_active if dragging_zoom_slider else ui.knob_idle
            screen.blit(z_knob, (zs_track.x + zfw - z_khalf, zs_track.centery - z_khalf))

            draw_button(screen, ui, r_fit, "Fit", None, "default", r_fit.collidepoint(mouse_pos))
            draw_button(screen, ui, r_100, "100%", None, "default", r_100.collidepoint(mouse_pos))
            clickable_rects["zoom_out"] = r_zout
            clickable_rects["zoom_in"] = r_zin
            clickable_rects["zoom_slider_track"] = zs_track
            clickable_rects["zoom_slider_hit"] = pygame.Rect(zs_track.x - 8, cbar.y + 4, zs_track.w + 16, cbar.h - 8)
            clickable_rects["zoom_fit"] = r_fit
            clickable_rects["zoom_100"] = r_100

            anchor_right = r_100.right
            if not is_image:
                r_pp = pygame.Rect(r_100.right + 8, by, 84, 30)
                draw_button(
                    screen,
                    ui,
                    r_pp,
                    "Resume" if is_paused else "Pause",
                    "play" if is_paused else "pause",
                    "play_paused" if is_paused else "play_playing",
                    r_pp.collidepoint(mouse_pos),
                )
                clickable_rects["btn_play_pause"] = r_pp
                anchor_right = r_pp.right

            status_max_w = max(36, cbar.right - anchor_right - 20)
            if status_max_w > 64:
                st_str = ui.truncate(status_msg, "small", status_max_w)
                st_s = ui.text(st_str, "small", COL_TEXT_MUTED)
                screen.blit(st_s, (anchor_right + 12, cbar.centery - st_s.get_height() // 2))

        # Status / Error toast overlay (non-blocking)
        if error_timer > 0 and error_msg:
            error_timer -= 1
            es = ui.text(error_msg, "body", COL_TEXT)
            er = pygame.Rect((win_w - es.get_width() - 32) // 2, TOPBAR_H + 14, es.get_width() + 32, 34)
            if error_is_err:
                ui.glass_rect(screen, er, 10, (159, 18, 57, 195), (251, 113, 133, 190), 1)
            else:
                ui.glass_rect(screen, er, 10, (6, 78, 59, 195), (52, 211, 153, 195), 1)
            screen.blit(es, (er.x + 16, er.centery - es.get_height() // 2))

        screen.blit(credit_surf, (win_w - credit_surf.get_width() - 18, win_h - credit_surf.get_height() - 14))
        pygame.display.flip()
        active_window = pygame.display.get_active()
        if not active_window:
            clock.tick(15)
        elif screen_mode == "workspace" and is_image and not zoom_animating and active_slider is None and not dragging_zoom_slider and intro_anim is None:
            clock.tick(24)
        else:
            clock.tick(TARGET_VIDEO_FPS)

    if prefetcher is not None:
        prefetcher.stop()
    if cap is not None:
        cap.release()
    pygame.quit()


if __name__ == "__main__":
    run_viewer(color_mode=True)
