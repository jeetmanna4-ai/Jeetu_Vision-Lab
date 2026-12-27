# 🎨 Jeetu Vision Lab — Interactive Image & Video Analysis Platform

A cross-platform **Image & Video Analysis Platform** optimized for **mobile browsers**, **laptops**, and **Windows desktop** — powered by HTML5 Canvas/JS (GitHub Pages ready) alongside the Python OpenCV, NumPy, Pillow, and Pygame desktop application.

---

## 📁 Files in This Repository

- **`index.html`**, **`styles.css`**, **`app.js`**, **`fonts/`** — Fully responsive Web Application (works on Mobile touch screens with pinch-to-zoom & slide-up drawer, Laptops, and GitHub Pages without a backend server), bundling 36 multi-script subset fonts (`lw-*.woff2`).
- **`Upload Photo or Video.py`** — Standalone Desktop Python application (Upload Interface + 3-Pane Analysis Workspace + OpenCV/NumPy Processing & 160 FPS Vision Engine).
- **`LICENSE`** — MIT License (Copyright © 2026 Jeetu).
- **`README.md`** — Setup and usage guide.

---

## 🌐 Run on Mobile & Laptop (Website / GitHub Pages)

- Open **`index.html`** directly via any static host or **GitHub Pages** (`Settings → Pages → Deploy from main branch`), or run locally with:
  ```bash
  python -m http.server 8000
  ```
- Supports **two-finger pinch-to-zoom & touch panning** on mobile, **mouse-wheel cursor zoom**, precision **`+` / `-` zoom buttons (`1%` per click, continuous smooth zoom on press-and-hold)**, **Borderless Maximize / Restore viewport mode**, and an interactive **Zoom Slider** (`100%` default & minimum, adjustable up to **`5,000x`** zoom-in with continuous high-resolution text/letter clarity at every zoom level before and beyond `6,400%` and progressive emoji texture emergence from `0x` up to `5,000x`) on laptop & phones, **Custom Pixel Shape** (construct Vision art using letters, words, numbers, symbols, or emojis; automatically switches Vision Font Size to `4pt` for text, `5pt` with `-20` Brightness for emojis, and `4pt` when default Vision Pixel Engine is enabled), **true OLED black UI (`#000000`)**, **responsive slide-up control drawer** + **bottom navigation bar** on phones, and **3-pane desktop layout** on laptops.

---

## 💻 Run as Python Desktop App

1. Install dependencies (if not already installed):
   ```bash
   pip install opencv-python numpy pillow pygame
   ```
2. Launch the application:
   ```bash
   python "Upload Photo or Video.py"
   ```
   *(Optional: pass a file directly with `python "Upload Photo or Video.py" "path/to/file.mp4"`.)*

---

## 🖥️ Application Workflow & Features

### 1. Initial Upload Screen
- Click **Choose File** or **drag and drop** an image (`PNG`, `JPG`, `JPEG`, `WEBP`, `BMP`, `TIFF`) or video (`MP4`, `AVI`, `MOV`, `MKV`, `WEBM`).
- Automatically detects **Image** vs. **Video** and displays a preview with **Remove**, **Replace**, and **Run with Jeetu Vision Lab**.

### 2. Three-Pane Analysis Workspace
- **Left Sidebar**: Navigate between **Upload / Replace**, **Processing Tools**, **Analysis**, **Changes**, **Settings**, **Remove File**, and **RESET**.
- **Top-Right High-Quality Save (Photos Only)**: Click **Save Image** when viewing a photo to download a lossless high-resolution PNG matching your current view — if zoomed in, it captures the currently visible zoomed region in the exact aspect ratio of the uploaded photo. Save/export options are hidden for videos (preview/playback only).
- **Centre Workspace**: Smooth, direct media display preserving exact original aspect ratio without artificial borders or explosion delays, featuring an interactive **Mouse Cursor Glow, Trail & Magnification Effect** (1.5-second luminous cursor ribbon fading smoothly, warm golden-silver ambient halo, red-to-amber-to-warm-white element magnification, optical zoom lens on plain media, and a floating language capsule inspector) and a floating **Maximize / Restore** button for borderless fullscreen-style viewing inside the window. Includes a **Pause / Resume** toggle exclusively for video playback, **`+` / `-` precision zoom buttons (`1%` click / hold-to-zoom)**, a **Zoom Slider**, mouse-wheel cursor-centered **Zoom** (`100%` default & minimum, `100%` to **`5,000x`** ultra-deep zoom with smooth progressive high-resolution emoji texture reveal starting from `0x` and clearly recognizable at `100x` up to `5,000x`), click-and-drag **Pan**, **Fit**, and **100%** original size.
- **Right Sidebar**:
  - **Changes & Controls**: **Grayscale**, **Playback Speed** (`0.5x`–`3x`, **`1.0x` normal speed default**, enabled only when a video is loaded), **Brightness**, **Contrast** (`1.0x` default), **Sharpness**, **Clarity** (CLAHE), **Rotate 90°**, a dedicated mini **Reset** button beside every individual slider, and a section **Reset** button.
  - **Processing Tools**: **Vision Pixel Engine** toggle (enabled by default; turning ON sets Vision Font Size to `4pt`), **Custom Pixel Shape** (enter any letter, word/phrase, number, special symbol, or emoji such as `A`, `pagli`, `LOVE`, `❤️`, `⭐` + **Process** / **Reset to Default**; renders multi-letter words as cohesive tightly-kerned word blocks with a tiny hairline gap between repetitions visible on zoom, automatically sets Vision Font Size to `4pt` for text, and configures `5pt` + `Brightness -20` for emojis while keeping sliders editable), **I Love You – 117 Languages** (display unique native translations across 26 writing systems with **Enable/Disable** toggle, **Languages Count** `1–117`, **Text Size**, **Text Opacity**, **Text Spacing**, **Text Color** [`Photo Match` or custom color/swatches], **Arrangement** [`Rows`, `Spiral`, `Scatter`, `Wave`, `Frame`], and **Reset 117 Languages**), **Auto Clarity Preset** with dedicated **Reset** button, PNG photo snapshot download (**photos only**; video export/saving is disabled), and a **Reset Tools** button.
  - **Analysis**: Live RGB/Luminance histogram and quantitative metrics (Resolution, Aspect Ratio, Mean Brightness, RMS Contrast, Laplacian Sharpness, Edge Density).
  - **Settings**: Customize Vision Grid Columns (`120` default, live `40`–`200` grid density), Font Size (`4pt` default, range `-10pt`–`18pt`), Color Boost (`1.25x` default), Gamma (`0.82` default), Saturation (`1.12x` default), a dedicated mini **Reset** button beside every slider, and a **Reset Settings** button.
- Bottom-right workspace credit: **`Designed By Jeetu 2.0`**.

### 3. Keyboard Shortcuts
- **`0`** or **`F`** — Fit to Screen
- **`1`** — Zoom to `100%` Original Size
- **`R`** — Reset all settings to defaults
- **`ESC`** — Exit application

---

## 📄 License

This project is licensed under the [MIT License](LICENSE) — Copyright (c) 2026 **Jeetu**.
