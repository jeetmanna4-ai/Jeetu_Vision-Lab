# 🎨 Jeetu Vision Lab — Interactive Image & Video Analysis Platform

A cross-platform **Image & Video Analysis Platform** optimized for **mobile browsers**, **laptops**, and **Windows desktop** — powered by HTML5 Canvas/JS (GitHub Pages ready) alongside the Python OpenCV, NumPy, Pillow, and Pygame desktop application.

---

## 📁 Files in This Repository

- **`index.html`**, **`styles.css`**, **`mp4_muxer.js`**, **`app.js`** — Fully responsive Web Application with in-browser ISO-BMFF H.264/AAC MP4 muxing (works on Mobile touch screens with pinch-to-zoom & slide-up drawer, Laptops, and GitHub Pages without a backend server).
- **`Upload Photo or Video.py`** — Standalone Desktop Python application (Upload Interface + 3-Pane Analysis Workspace + OpenCV/NumPy Processing & 160 FPS Vision Engine).
- **`LICENSE`** — MIT License (Copyright © 2026 Jeetu).
- **`README.md`** — Setup and usage guide.

---

## 🌐 Run on Mobile & Laptop (Website / GitHub Pages)

- Open **`index.html`** directly via any static host or **GitHub Pages** (`Settings → Pages → Deploy from main branch`), or run locally with:
  ```bash
  python -m http.server 8000
  ```
- Supports **two-finger pinch-to-zoom & touch panning** on mobile, **mouse-wheel cursor zoom**, precision **`+` / `-` zoom buttons (`1%` per click, continuous smooth zoom on press-and-hold)**, and an interactive **Zoom Slider** (`100%` default, adjustable from `25%` zoom-out up to `200x` zoom-in) on laptop & phones, **slow-motion cinematic explosion & reconstruction transition** on every upload and replace, ongoing **electric lightning-flash shimmer across Vision letters**, **adaptive thermal optimization**, **responsive slide-up control drawer** + **bottom navigation bar** on phones, and **3-pane desktop layout** on laptops.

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
- **Top-Right High-Quality Save**: Click **Save Image** (lossless PNG) or **Save Video** (genuine **H.264 + AAC `.mp4`** preserving original 1080p/4K resolution, frame rate, aspect ratio, audio synchronization, active adjustments, speed, and Vision Pixel Engine, with live export progress, an immediate **Cancel** button, and completion notice).
- **Centre Workspace**: Every initial open and file replacement triggers a **slow-motion particle & glyph explosion and magnetic reconstruction transition**, followed by clean crisp media rendering with an **ongoing forked lightning-flash shimmer across Vision characters**. Includes a **Pause / Resume** toggle exclusively for video playback, **`+` / `-` precision zoom buttons (`1%` click / hold-to-zoom)**, a **Zoom Slider**, mouse-wheel cursor-centered **Zoom** (`100%` default, `25%` to `200x`), click-and-drag **Pan**, **Fit**, and **100%** original size.
- **Right Sidebar**:
  - **Changes & Controls**: **Grayscale**, **Playback Speed** (`0.5x`–`3x`, **`1.0x` normal speed default**, enabled only when a video is loaded), **Brightness**, **Contrast**, **Sharpness**, **Clarity** (CLAHE), **Rotate 90°**, a dedicated mini **Reset** button beside every individual slider, and a section **Reset** button.
  - **Processing Tools**: **Vision Pixel Engine** toggle (enabled by default), working **Auto Clarity Preset** with dedicated **Reset** button, background **Export Processed Video** / PNG snapshot, and a **Reset Tools** button.
  - **Analysis**: Live RGB/Luminance histogram and quantitative metrics (Resolution, Aspect Ratio, Mean Brightness, RMS Contrast, Laplacian Sharpness, Edge Density).
  - **Settings**: Customize Vision Grid Columns (`120` default), Font Size (`6pt` default, range `4pt`–`18pt`), Color Boost (`1.25x` default), Gamma (`0.82` default), Saturation (`1.12x` default), a dedicated mini **Reset** button beside every slider, and a **Reset Settings** button.
- Bottom-right workspace credit: **`Designed By Jeetu 2.0`**.

### 3. Keyboard Shortcuts
- **`0`** or **`F`** — Fit to Screen
- **`1`** — Zoom to `100%` Original Size
- **`R`** — Reset all settings to defaults
- **`ESC`** — Exit application

---

## 📄 License

This project is licensed under the [MIT License](LICENSE) — Copyright (c) 2026 **Jeetu**.
