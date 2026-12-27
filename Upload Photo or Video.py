import ctypes
import math
import os
import queue
import random
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import colorchooser, filedialog
import unicodedata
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
FONT_SIZE = 4
EMOJI_FONT_SIZE = 5
EMOJI_AUTO_BRIGHTNESS = -20.0
BRIGHTNESS_BOOST = 1.25
COLOR_GAMMA = 0.82
SATURATION_BOOST = 1.12

DEFAULT_BRIGHTNESS = 0.0
DEFAULT_CONTRAST = 1.0
DEFAULT_SHARPNESS = 0.20
DEFAULT_CLARITY = 0.20
DEFAULT_PLAYBACK_SPEED = 1.0
DEFAULT_VISION_MODE = True
DEFAULT_CUSTOM_PIXEL_CHARS = ""

# Default "I Love You - 117 Languages" & ZIP Mouse Interaction Constants
TRAIL_LIFE = 1.5
MAX_TRAIL_POINTS = 72
DEFAULT_ILY_ENABLED = False
DEFAULT_ILY_COUNT = 117
DEFAULT_ILY_SIZE = 13
DEFAULT_ILY_COLOR_MODE = "photo"   # "photo" | "custom"
DEFAULT_ILY_COLOR = (255, 255, 255)
DEFAULT_ILY_OPACITY = 90
DEFAULT_ILY_SPACING = 8
DEFAULT_ILY_LAYOUT = "rows"

ILY_LAYOUT_OPTIONS = [
    ("rows", "Rows"),
    ("spiral", "Spiral"),
    ("scatter", "Scatter"),
    ("arcs", "Wave"),
    ("frame", "Frame"),
]
ILY_LAYOUT_LABELS = {
    "rows": "Grid Rows",
    "spiral": "Spiral",
    "scatter": "Scatter",
    "arcs": "Wave Arcs",
    "frame": "Border Frame",
}
ILY_RTL_SCRIPTS = {"arabic", "urdu", "hebrew"}

# All 117 unique [Language, Phrase, Script] tuples from reference phrases.json
ILY_PHRASES = [
    ("English", "I Love You", "latin"),
    ("Hindi", "मैं तुमसे प्यार करता हूँ", "devanagari"),
    ("Bengali", "আমি তোমাকে ভালোবাসি", "bengali"),
    ("French", "Je t'aime", "latin"),
    ("Spanish", "Te amo", "latin"),
    ("Portuguese", "Eu te amo", "latin"),
    ("Italian", "Ti amo", "latin"),
    ("German", "Ich liebe dich", "latin"),
    ("Japanese", "愛してる", "jp"),
    ("Korean", "사랑해", "kr"),
    ("Chinese (Simplified)", "我爱你", "sc"),
    ("Arabic", "أحبك", "arabic"),
    ("Russian", "Я тебя люблю", "latin"),
    ("Turkish", "Seni seviyorum", "latin"),
    ("Thai", "ฉันรักคุณ", "thai"),
    ("Greek", "Σ' αγαπώ", "greek"),
    ("Dutch", "Ik hou van jou", "latin"),
    ("Indonesian", "Aku cinta kamu", "latin"),
    ("Chinese (Traditional)", "我愛你", "tc"),
    ("Marathi", "मी तुझ्यावर प्रेम करतो", "devanagari"),
    ("Nepali", "म तिमीलाई माया गर्छु", "devanagari"),
    ("Tamil", "நான் உன்னை காதலிக்கிறேன்", "tamil"),
    ("Telugu", "నేను నిన్ను ప్రేమిస్తున్నాను", "telugu"),
    ("Gujarati", "હું તને પ્રેમ કરું છું", "gujarati"),
    ("Kannada", "ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ", "kannada"),
    ("Malayalam", "ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു", "malayalam"),
    ("Punjabi", "ਮੈਂ ਤੈਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ", "gurmukhi"),
    ("Odia", "ମୁଁ ତୁମକୁ ଭଲ ପାଏ", "oriya"),
    ("Urdu", "میں تم سے محبت کرتا ہوں", "urdu"),
    ("Persian", "دوستت دارم", "arabic"),
    ("Hebrew", "אני אוהב אותך", "hebrew"),
    ("Sinhala", "මම ඔයාට ආදරෙයි", "sinhala"),
    ("Khmer", "ខ្ញុំស្រលាញ់អ្នក", "khmer"),
    ("Armenian", "Ես քեզ սիրում եմ", "armenian"),
    ("Georgian", "მიყვარხარ", "georgian"),
    ("Amharic", "እወድሃለሁ", "ethiopic"),
    ("Ukrainian", "Я тебе кохаю", "latin"),
    ("Kazakh", "Мен сені сүйемін", "latin"),
    ("Mongolian", "Би чамд хайртай", "latin"),
    ("Vietnamese", "Anh yêu em", "latin"),
    ("Filipino", "Mahal kita", "latin"),
    ("Malay", "Saya cintakan awak", "latin"),
    ("Swahili", "Nakupenda", "latin"),
    ("Zulu", "Ngiyakuthanda", "latin"),
    ("Polish", "Kocham cię", "latin"),
    ("Czech", "Miluji tě", "latin"),
    ("Hungarian", "Szeretlek", "latin"),
    ("Romanian", "Te iubesc", "latin"),
    ("Swedish", "Jag älskar dig", "latin"),
    ("Norwegian", "Jeg elsker deg", "latin"),
    ("Danish", "Jeg elsker dig", "latin"),
    ("Finnish", "Minä rakastan sinua", "latin"),
    ("Icelandic", "Ég elska þig", "latin"),
    ("Irish", "Tá grá agam duit", "latin"),
    ("Welsh", "Rwy'n dy garu di", "latin"),
    ("Catalan", "T'estimo", "latin"),
    ("Hawaiian", "Aloha au iā ʻoe", "latin"),
    ("Māori", "Kei te aroha au ki a koe", "latin"),
    ("Esperanto", "Mi amas vin", "latin"),
    ("Sanskrit", "अहं त्वयि स्निह्यामि", "devanagari"),
    ("Assamese", "মই তোমাক ভাল পাওঁ", "bengali"),
    ("Korean (formal)", "사랑합니다", "kr"),
    ("Lao", "ຂ້ອຍຮັກເຈົ້າ", "lao"),
    ("Burmese", "ချစ်တယ်", "myanmar"),
    ("Pashto", "زه تا سره مینه لرم", "arabic"),
    ("Yiddish", "איך האָב דיך ליב", "hebrew"),
    ("Afrikaans", "Ek het jou lief", "latin"),
    ("Albanian", "Të dua", "latin"),
    ("Basque", "Maite zaitut", "latin"),
    ("Belarusian", "Я цябе кахаю", "latin"),
    ("Bulgarian", "Обичам те", "latin"),
    ("Croatian", "Volim te", "latin"),
    ("Serbian", "Волим те", "latin"),
    ("Macedonian", "Те сакам", "latin"),
    ("Slovak", "Ľúbim ťa", "latin"),
    ("Slovenian", "Ljubim te", "latin"),
    ("Estonian", "Ma armastan sind", "latin"),
    ("Latvian", "Es tevi mīlu", "latin"),
    ("Lithuanian", "Aš tave myliu", "latin"),
    ("Galician", "Quérote", "latin"),
    ("Luxembourgish", "Ech hunn dech gär", "latin"),
    ("Maltese", "Inħobbok", "latin"),
    ("Scottish Gaelic", "Tha gaol agam ort", "latin"),
    ("Faroese", "Eg elski teg", "latin"),
    ("Breton", "Da garout a ran", "latin"),
    ("Occitan", "T'aimi", "latin"),
    ("Corsican", "Ti tengu caru", "latin"),
    ("West Frisian", "Ik hâld fan dy", "latin"),
    ("Yoruba", "Mo nifẹ rẹ", "latin"),
    ("Igbo", "A hụrụ m gị n'anya", "latin"),
    ("Hausa", "Ina son ka", "latin"),
    ("Somali", "Waan ku jeclahay", "latin"),
    ("Xhosa", "Ndiyakuthanda", "latin"),
    ("Malagasy", "Tiako ianao", "latin"),
    ("Kinyarwanda", "Ndagukunda", "latin"),
    ("Tswana", "Ke a go rata", "latin"),
    ("Shona", "Ndinokuda", "latin"),
    ("Chichewa", "Ndimakukonda", "latin"),
    ("Lingala", "Nalingi yo", "latin"),
    ("Wolof", "Dama la nob", "latin"),
    ("Oromo", "Sin jaalladha", "latin"),
    ("Azerbaijani", "Səni sevirəm", "latin"),
    ("Uzbek", "Men seni sevaman", "latin"),
    ("Turkmen", "Men seni söýýärin", "latin"),
    ("Kyrgyz", "Мен сени сүйөм", "latin"),
    ("Tatar", "Мин сине яратам", "latin"),
    ("Tajik", "Ман туро дӯст медорам", "latin"),
    ("Kurdish (Kurmanji)", "Ez ji te hez dikim", "latin"),
    ("Javanese", "Aku tresna marang kowe", "latin"),
    ("Sundanese", "Abdi bogoh ka anjeun", "latin"),
    ("Cebuano", "Gihigugma tika", "latin"),
    ("Samoan", "Ou te alofa ia te oe", "latin"),
    ("Tongan", "ʻOku ou ʻofa atu", "latin"),
    ("Fijian", "Au domoni iko", "latin"),
    ("Haitian Creole", "Mwen renmen ou", "latin"),
    ("Quechua", "Munakuyki", "latin"),
    ("Guarani", "Rohayhu", "latin"),
]

_ILY_SCRIPT_FONT_FILES = {
    "latin": "segoeui.ttf",
    "greek": "segoeui.ttf",
    "arabic": "tahoma.ttf",
    "urdu": "tahoma.ttf",
    "hebrew": "tahoma.ttf",
    "armenian": "sylfaen.ttf",
    "georgian": "sylfaen.ttf",
    "devanagari": "Nirmala.ttc",
    "bengali": "Nirmala.ttc",
    "tamil": "Nirmala.ttc",
    "telugu": "Nirmala.ttc",
    "gujarati": "Nirmala.ttc",
    "kannada": "Nirmala.ttc",
    "malayalam": "Nirmala.ttc",
    "gurmukhi": "Nirmala.ttc",
    "oriya": "Nirmala.ttc",
    "sinhala": "Nirmala.ttc",
    "thai": "LeelawUI.ttf",
    "lao": "LeelawUI.ttf",
    "khmer": "LeelawUI.ttf",
    "myanmar": "mmrtext.ttf",
    "ethiopic": "ebrima.ttf",
    "sc": "msyh.ttc",
    "tc": "msyh.ttc",
    "jp": "YuGothR.ttc",
    "kr": "malgun.ttf",
}
_ILY_SCRIPT_GDI_FACES = {
    "latin": "Segoe UI",
    "greek": "Segoe UI",
    "arabic": "Tahoma",
    "urdu": "Tahoma",
    "hebrew": "Tahoma",
    "armenian": "Sylfaen",
    "georgian": "Sylfaen",
    "devanagari": "Nirmala UI",
    "bengali": "Nirmala UI",
    "tamil": "Nirmala UI",
    "telugu": "Nirmala UI",
    "gujarati": "Nirmala UI",
    "kannada": "Nirmala UI",
    "malayalam": "Nirmala UI",
    "gurmukhi": "Nirmala UI",
    "oriya": "Nirmala UI",
    "sinhala": "Nirmala UI",
    "thai": "Leelawadee UI",
    "lao": "Leelawadee UI",
    "khmer": "Leelawadee UI",
    "myanmar": "Myanmar Text",
    "ethiopic": "Ebrima",
    "sc": "Microsoft YaHei",
    "tc": "Microsoft YaHei",
    "jp": "Yu Gothic",
    "kr": "Malgun Gothic",
}
_ILY_FONT_OBJ_CACHE = {}
_ILY_MASK_CACHE = {}
_ILY_LAYOUT_CACHE = {}
_HALO_SURFACE_CACHE = {}
_HAS_RAQM = False
try:
    from PIL import features as _pil_features
    _HAS_RAQM = bool(_pil_features.check("raqm"))
except Exception:
    _HAS_RAQM = False

_GDI32 = getattr(ctypes, "windll", None).gdi32 if os.name == "nt" else None
_USER32 = getattr(ctypes, "windll", None).user32 if os.name == "nt" else None


class _GdiBitmapInfoHeader(ctypes.Structure):
    _fields_ = [
        ("biSize", ctypes.c_uint32), ("biWidth", ctypes.c_int32), ("biHeight", ctypes.c_int32),
        ("biPlanes", ctypes.c_uint16), ("biBitCount", ctypes.c_uint16), ("biCompression", ctypes.c_uint32),
        ("biSizeImage", ctypes.c_uint32), ("biXPelsPerMeter", ctypes.c_int32), ("biYPelsPerMeter", ctypes.c_int32),
        ("biClrUsed", ctypes.c_uint32), ("biClrImportant", ctypes.c_uint32),
    ]


class _GdiLogFontW(ctypes.Structure):
    _fields_ = [
        ("lfHeight", ctypes.c_int32), ("lfWidth", ctypes.c_int32), ("lfEscapement", ctypes.c_int32),
        ("lfOrientation", ctypes.c_int32), ("lfWeight", ctypes.c_int32), ("lfItalic", ctypes.c_ubyte),
        ("lfUnderline", ctypes.c_ubyte), ("lfStrikeOut", ctypes.c_ubyte), ("lfCharSet", ctypes.c_ubyte),
        ("lfOutPrecision", ctypes.c_ubyte), ("lfClipPrecision", ctypes.c_ubyte), ("lfQuality", ctypes.c_ubyte),
        ("lfPitchAndFamily", ctypes.c_ubyte), ("lfFaceName", ctypes.c_wchar * 32),
    ]


class _GdiSize(ctypes.Structure):
    _fields_ = [("cx", ctypes.c_int32), ("cy", ctypes.c_int32)]


class _GdiRect(ctypes.Structure):
    _fields_ = [("left", ctypes.c_int32), ("top", ctypes.c_int32), ("right", ctypes.c_int32), ("bottom", ctypes.c_int32)]


def _get_ily_phrase_mask(phrase, script, size_px, weight=600):
    """Render perfectly shaped anti-aliased glyph alpha mask (Windows GDI/Uniscribe + Pillow fallback)."""
    px = max(6, int(round(size_px)))
    key = (phrase, script, px, weight)
    cached = _ILY_MASK_CACHE.get(key)
    if cached is not None:
        return cached
    if len(_ILY_MASK_CACHE) > 1024:
        _ILY_MASK_CACHE.clear()

    if _GDI32 is not None and _USER32 is not None:
        try:
            face = _ILY_SCRIPT_GDI_FACES.get(script, "Segoe UI")
            hdc = _GDI32.CreateCompatibleDC(0)
            lf = _GdiLogFontW()
            lf.lfHeight = -max(6, int(round(px * 1.15)))
            lf.lfWeight = weight
            lf.lfCharSet = 1
            lf.lfQuality = 4  # ANTIALIASED_QUALITY
            lf.lfFaceName = face[:31]
            hfont = _GDI32.CreateFontIndirectW(ctypes.byref(lf))
            old_f = _GDI32.SelectObject(hdc, hfont)
            sz = _GdiSize()
            _GDI32.GetTextExtentPoint32W(hdc, phrase, len(phrase), ctypes.byref(sz))
            w = max(8, sz.cx + int(px * 0.9) + 10)
            h = max(8, sz.cy + int(px * 0.6) + 8)
            bmi = _GdiBitmapInfoHeader()
            bmi.biSize = ctypes.sizeof(_GdiBitmapInfoHeader)
            bmi.biWidth = w
            bmi.biHeight = -h
            bmi.biPlanes = 1
            bmi.biBitCount = 32
            bits = ctypes.c_void_p()
            hbmp = _GDI32.CreateDIBSection(hdc, ctypes.byref(bmi), 0, ctypes.byref(bits), None, 0)
            if hbmp and bits.value:
                old_b = _GDI32.SelectObject(hdc, hbmp)
                _GDI32.SetBkMode(hdc, 1)
                _GDI32.SetTextColor(hdc, 0x00FFFFFF)
                rc = _GdiRect(0, 0, w, h)
                flags = 0x01 | 0x04 | 0x20 | 0x800 | (0x20000 if script in ILY_RTL_SCRIPTS else 0)
                _USER32.DrawTextW(hdc, phrase, len(phrase), ctypes.byref(rc), flags)
                _GDI32.GdiFlush()
                buf = np.ctypeslib.as_array((ctypes.c_ubyte * (w * h * 4)).from_address(bits.value)).reshape((h, w, 4)).copy()
                _GDI32.SelectObject(hdc, old_b)
                _GDI32.DeleteObject(hbmp)
                _GDI32.SelectObject(hdc, old_f)
                _GDI32.DeleteObject(hfont)
                _GDI32.DeleteDC(hdc)
                alpha_u8 = buf[:, :, 1]
                nz = np.argwhere(alpha_u8 > 4)
                if len(nz) > 0:
                    y0, x0 = nz.min(axis=0)
                    y1, x1 = nz.max(axis=0) + 1
                    crop = alpha_u8[max(0, int(y0) - 1):min(h, int(y1) + 1), max(0, int(x0) - 1):min(w, int(x1) + 1)]
                    im = Image.fromarray(crop, "L")
                    _ILY_MASK_CACHE[key] = im
                    return im
            else:
                _GDI32.SelectObject(hdc, old_f)
                _GDI32.DeleteObject(hfont)
                _GDI32.DeleteDC(hdc)
        except Exception:
            pass

    fobj = _get_ily_font(script, px)
    dtxt = _ily_draw_text(phrase, script)
    dummy = ImageDraw.Draw(Image.new("L", (4, 4)))
    try:
        bb = dummy.textbbox((0, 0), dtxt, font=fobj)
        tw = max(8, bb[2] - bb[0] + 6)
        th = max(8, bb[3] - bb[1] + 6)
    except Exception:
        tw, th = max(8, int(px * len(phrase) * 0.65)), max(8, int(px * 1.4))
    im = Image.new("L", (tw, th), 0)
    ImageDraw.Draw(im).text((tw // 2, th // 2), dtxt, font=fobj, fill=255, anchor="mm")
    _ILY_MASK_CACHE[key] = im
    return im


def _composite_tinted_mask(dst_rgba, mask_l, cx, cy, rgb, alpha_255):
    if alpha_255 <= 0:
        return
    mw, mh = mask_l.size
    dw, dh = dst_rgba.size
    x0 = int(round(cx - mw * 0.5))
    y0 = int(round(cy - mh * 0.5))
    if x0 >= dw or y0 >= dh or x0 + mw <= 0 or y0 + mh <= 0:
        return
    if alpha_255 >= 254:
        a_l = mask_l
    else:
        a_l = mask_l.point(lambda v: (v * alpha_255) // 255)
    patch = Image.new("RGBA", (mw, mh), (int(rgb[0]), int(rgb[1]), int(rgb[2]), 0))
    patch.putalpha(a_l)
    sx = max(0, -x0)
    sy = max(0, -y0)
    ex = min(mw, dw - x0)
    ey = min(mh, dh - y0)
    if ex > sx and ey > sy:
        if sx > 0 or sy > 0 or ex < mw or ey < mh:
            patch = patch.crop((sx, sy, ex, ey))
        dst_rgba.alpha_composite(patch, (max(0, x0), max(0, y0)))


def _sample_glow_color(heat):
    """Exact ZIP piecewise thermal ramp: red -> red-amber -> light yellow -> warm white."""
    u = max(0.0, min(1.0, float(heat)))
    if u < 0.48:
        k = u / 0.48
        return (int(round(230 + 25 * k)), int(round(20 + 39 * k)), 40)
    if u < 0.80:
        k = (u - 0.48) / 0.32
        return (255, int(round(59 + 167 * k)), int(round(40 + 82 * k)))
    k = (u - 0.80) / 0.20
    return (255, int(round(226 + 27 * k)), int(round(122 + 122 * k)))


def _get_ily_font(script, size_px):
    px = max(6, int(round(size_px)))
    key = (script, px)
    cached = _ILY_FONT_OBJ_CACHE.get(key)
    if cached is not None:
        return cached
    if len(_ILY_FONT_OBJ_CACHE) > 256:
        _ILY_FONT_OBJ_CACHE.clear()
    fn = _ILY_SCRIPT_FONT_FILES.get(script, "segoeui.ttf")
    for candidate in (fn, "segoeui.ttf", "arial.ttf"):
        fp = os.path.join(r"C:\Windows\Fonts", candidate)
        if os.path.exists(fp):
            try:
                f = ImageFont.truetype(fp, px)
                _ILY_FONT_OBJ_CACHE[key] = f
                return f
            except Exception:
                pass
    f = ImageFont.load_default()
    _ILY_FONT_OBJ_CACHE[key] = f
    return f


def _ily_draw_text(phrase, script):
    if (not _HAS_RAQM) and script == "hebrew":
        return phrase[::-1]
    return phrase


def build_ily_layout_py(fw, fh, count, text_size, spacing, layout_mode):
    """Build auto-fit normalized layout for up to 117 unique I Love You translations."""
    n = max(1, min(len(ILY_PHRASES), int(round(count))))
    asp = fw / max(1.0, float(fh))
    base_min = 560
    rw = int(round(base_min * min(2.4, asp))) if asp >= 1.0 else base_min
    rh = base_min if asp >= 1.0 else int(round(base_min / max(0.42, asp)))
    ckey = (rw, rh, n, int(round(text_size)), int(round(spacing)), layout_mode)
    if ckey in _ILY_LAYOUT_CACHE:
        return _ILY_LAYOUT_CACHE[ckey]
    if len(_ILY_LAYOUT_CACHE) > 32:
        _ILY_LAYOUT_CACHE.clear()

    lst = ILY_PHRASES[:n]
    ref_px = max(6.0, float(text_size))
    raw_w = []
    for _lang, phrase, script in lst:
        mw = _get_ily_phrase_mask(phrase, script, ref_px, 600).width + 6.0
        raw_w.append(max(ref_px * 1.4, float(mw)))

    pad_x = max(14.0, rw * 0.032)
    pad_y = max(14.0, rh * 0.032)
    avail_w = max(80.0, rw - pad_x * 2.0)
    avail_h = max(80.0, rh - pad_y * 2.0)
    items = []

    if layout_mode in ("rows", "arcs"):
        line_gap_ratio = 1.28 + min(1.4, spacing * 0.045)

        def _simulate(scale):
            rows_out = []
            cur = []
            cur_w = 0.0
            gap = max(7.0, spacing * scale * 1.15)
            for idx_i in range(n):
                w = raw_w[idx_i] * scale
                add_w = (cur_w + gap + w) if cur else w
                if cur and add_w > avail_w:
                    rows_out.append((cur, cur_w))
                    cur = [(idx_i, w)]
                    cur_w = w
                else:
                    cur.append((idx_i, w))
                    cur_w = add_w
            if cur:
                rows_out.append((cur, cur_w))
            row_h = ref_px * scale * line_gap_ratio + spacing * scale * 0.15
            return rows_out, len(rows_out) * row_h, row_h, gap

        lo, hi = 0.20, 1.30
        for _ in range(12):
            mid = (lo + hi) * 0.5
            _, th, _, _ = _simulate(mid)
            if th <= avail_h * 0.92:
                lo = mid
            else:
                hi = mid
        best_sc = lo
        font_px = max(5.5, ref_px * best_sc)
        rows_out, _, row_h, gap = _simulate(best_sc)
        row_cnt = max(1, len(rows_out))
        span_h = max(row_h * row_cnt, avail_h * (0.88 if n >= 40 else min(0.88, row_cnt * 0.14)))
        step_y = max(row_h, span_h / row_cnt) if row_cnt > 1 else 0.0
        start_y = pad_y + (avail_h - step_y * (row_cnt - 1)) * 0.5

        for r_idx, (ritems, rwidth) in enumerate(rows_out):
            base_y = (rh * 0.5) if row_cnt == 1 else (start_y + r_idx * step_y)
            x_cur = (rw - rwidth) * 0.5
            for idx_i, ew in ritems:
                lang, text, script = lst[idx_i]
                cx = x_cur + ew * 0.5
                cy = base_y
                if layout_mode == "arcs":
                    cy += math.sin((cx / rw) * math.pi * 2.0 + r_idx * 0.65) * min(18.0, row_h * 0.42)
                items.append({
                    "lang": lang,
                    "text": text,
                    "script": script,
                    "nx": max(0.03, min(0.97, cx / rw)),
                    "ny": max(0.03, min(0.97, cy / rh)),
                    "n_font": font_px / min(rw, rh),
                    "w_norm": ew / rw,
                    "h_norm": (font_px * 1.15) / rh,
                })
                x_cur += ew + gap
    else:
        sum_w1 = sum(raw_w)
        line_px = ref_px * 1.25 + spacing * 0.45
        budget = 0.44 if layout_mode == "frame" else 0.72
        auto_sc = min(1.05, max(0.24, math.sqrt((avail_w * avail_h * budget) / max(1.0, sum_w1 * line_px))))
        font_px = max(5.5, ref_px * auto_sc)
        boxes = []
        rng = random.Random(n * 997 + len(layout_mode) * 37)

        if layout_mode == "spiral":
            ga = math.pi * (3.0 - math.sqrt(5.0))
            for i in range(n):
                u = 0.0 if n == 1 else math.sqrt((i + 0.5) / n)
                th = i * ga
                bw = raw_w[i] * auto_sc + spacing * 0.45
                bh = font_px * 1.25 + spacing * 0.28
                bx = rw * 0.5 + math.cos(th) * (avail_w * 0.45 - bw * 0.35) * u
                by = rh * 0.5 + math.sin(th) * (avail_h * 0.45 - bh * 0.40) * u
                boxes.append([i, bx, by, bw, bh])
        elif layout_mode == "scatter":
            cols_g = max(1, int(math.ceil(math.sqrt(n * (avail_w / avail_h)))))
            rows_g = max(1, int(math.ceil(n / cols_g)))
            cell_w = avail_w / cols_g
            cell_h = avail_h / rows_g
            for i in range(n):
                c = i % cols_g
                r = i // cols_g
                bw = raw_w[i] * auto_sc + spacing * 0.40
                bh = font_px * 1.25 + spacing * 0.28
                jx = (rng.random() - 0.5) * min(cell_w * 0.42, 22.0)
                jy = (rng.random() - 0.5) * min(cell_h * 0.42, 18.0)
                boxes.append([i, pad_x + (c + 0.5) * cell_w + jx, pad_y + (r + 0.5) * cell_h + jy, bw, bh])
        else:
            band_x = avail_w * 0.24
            band_y = avail_h * 0.24
            for i in range(n):
                bw = raw_w[i] * auto_sc + spacing * 0.35
                bh = font_px * 1.25 + spacing * 0.25
                t = i / n
                if t < 0.30:
                    u = t / 0.30
                    x = pad_x + bw * 0.5 + u * max(10.0, avail_w - bw)
                    y = pad_y + bh * 0.5 + (i % 2) * (band_y * 0.42)
                elif t < 0.60:
                    u = (t - 0.30) / 0.30
                    x = pad_x + bw * 0.5 + u * max(10.0, avail_w - bw)
                    y = rh - pad_y - bh * 0.5 - (i % 2) * (band_y * 0.42)
                elif t < 0.80:
                    u = (t - 0.60) / 0.20
                    x = pad_x + min(bw * 0.5 + (i % 2) * (band_x * 0.38), band_x)
                    y = pad_y + band_y * 0.85 + u * (avail_h - band_y * 1.7)
                else:
                    u = (t - 0.80) / 0.20
                    x = rw - pad_x - min(bw * 0.5 + (i % 2) * (band_x * 0.38), band_x)
                    y = pad_y + band_y * 0.85 + u * (avail_h - band_y * 1.7)
                boxes.append([i, x, y, bw, bh])

        for _ in range(6):
            for a in range(len(boxes)):
                ba = boxes[a]
                for b in range(a + 1, len(boxes)):
                    bb = boxes[b]
                    dx = bb[1] - ba[1]
                    dy = bb[2] - ba[2]
                    ox = (ba[3] + bb[3]) * 0.5 - abs(dx)
                    oy = (ba[4] + bb[4]) * 0.5 - abs(dy)
                    if ox > 0 and oy > 0:
                        if oy < ox:
                            push = oy * 0.52 * (1.0 if dy >= 0 else -1.0)
                            ba[2] -= push
                            bb[2] += push
                        else:
                            push = ox * 0.38 * (1.0 if dx >= 0 else -1.0)
                            ba[1] -= push
                            bb[1] += push
                ba[1] = max(pad_x + ba[3] * 0.45, min(rw - pad_x - ba[3] * 0.45, ba[1]))
                ba[2] = max(pad_y + ba[4] * 0.50, min(rh - pad_y - ba[4] * 0.50, ba[2]))

        for idx_i, bx, by, bw, bh in boxes:
            lang, text, script = lst[idx_i]
            items.append({
                "lang": lang,
                "text": text,
                "script": script,
                "nx": max(0.03, min(0.97, bx / rw)),
                "ny": max(0.03, min(0.97, by / rh)),
                "n_font": font_px / min(rw, rh),
                "w_norm": bw / rw,
                "h_norm": bh / rh,
            })

    _ILY_LAYOUT_CACHE[ckey] = items
    return items


def render_ily_pil_overlay(dst_w, dst_h, proc_bgr, settings, zoom, pan_x, pan_y):
    """Render visible 'I Love You - 117 Languages' translations into an RGBA PIL image + visible item coords."""
    fh, fw = proc_bgr.shape[:2]
    items = build_ily_layout_py(
        fw, fh, settings.ily_count, settings.ily_size, settings.ily_spacing, settings.ily_layout
    )
    overlay = Image.new("RGBA", (max(1, dst_w), max(1, dst_h)), (0, 0, 0, 0))
    if not items:
        return overlay, []

    vw = fw / max(1.0, zoom)
    vh = fh / max(1.0, zoom)
    sx0 = 0.0 if zoom <= 1.001 else max(0.0, pan_x)
    sy0 = 0.0 if zoom <= 1.001 else max(0.0, pan_y)
    px_per_x = dst_w / max(1e-6, vw)
    px_per_y = dst_h / max(1e-6, vh)
    px_scale = min(px_per_x, px_per_y)
    min_media = min(fw, fh)
    alpha = int(round(max(10, min(100, settings.ily_opacity)) * 2.55))
    sh_alpha = int(round(alpha * 0.65))
    visible = []

    for it in items:
        mx = it["nx"] * fw
        my = it["ny"] * fh
        vx = (mx - sx0) * px_per_x
        vy = (my - sy0) * px_per_y
        fpx = max(6.0, it["n_font"] * min_media * px_scale)
        half_w = it["w_norm"] * fw * px_per_x * 0.55
        half_h = fpx * 0.9
        if vx + half_w < -4 or vx - half_w > dst_w + 4 or vy + half_h < -4 or vy - half_h > dst_h + 4:
            continue

        if settings.ily_color_mode == "photo":
            px_i = max(0, min(fw - 1, int(round(mx))))
            py_i = max(0, min(fh - 1, int(round(my))))
            b, g, r = [int(v) for v in proc_bgr[py_i, px_i]]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 120:
                boost = (120.0 - lum) * 0.82
                r = min(255, int(round(r + boost)))
                g = min(255, int(round(g + boost)))
                b = min(255, int(round(b + boost)))
        else:
            r, g, b = settings.ily_color
            if settings.grayscale:
                l = int(round(0.299 * r + 0.587 * g + 0.114 * b))
                r = g = b = l

        mask_l = _get_ily_phrase_mask(it["text"], it["script"], fpx, 600)
        sx_off = max(1.0, fpx * 0.05)
        sy_off = max(1.0, fpx * 0.06)
        _composite_tinted_mask(overlay, mask_l, vx + sx_off, vy + sy_off, (0, 0, 0), sh_alpha)
        _composite_tinted_mask(overlay, mask_l, vx, vy, (r, g, b), alpha)

        visible.append({
            "lang": it["lang"],
            "text": it["text"],
            "script": it["script"],
            "vx": vx,
            "vy": vy,
            "font_px": fpx,
            "vw": half_w * 1.85,
        })

    return overlay, visible


def composite_ily_onto_bgr(frame_bgr, settings, zoom=1.0, pan_x=0.0, pan_y=0.0):
    """Composite active 'I Love You - 117 Languages' layer onto a BGR NumPy image cleanly."""
    if not settings.ily_enabled:
        return frame_bgr
    h, w = frame_bgr.shape[:2]
    ov_rgba, _ = render_ily_pil_overlay(w, h, frame_bgr, settings, zoom, pan_x, pan_y)
    base_rgb = Image.fromarray(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)).convert("RGBA")
    comp = Image.alpha_composite(base_rgb, ov_rgba).convert("RGB")
    return cv2.cvtColor(np.array(comp), cv2.COLOR_RGB2BGR)


def _get_halo_surface(radius):
    gr = max(40, int(round(radius * 1.45)))
    s = _HALO_SURFACE_CACHE.get(gr)
    if s is not None:
        return s, gr
    if len(_HALO_SURFACE_CACHE) > 24:
        _HALO_SURFACE_CACHE.clear()
    sz = gr * 2
    yy, xx = np.mgrid[0:sz, 0:sz]
    dist = np.hypot(xx - gr, yy - gr) / max(1.0, float(gr))
    arr = np.zeros((sz, sz, 4), dtype=np.uint8)
    for ch_i, val0, val42, val76 in (
        (0, 255 * 0.24, 220 * 0.13, 235 * 0.05),
        (1, 224 * 0.24, 225 * 0.13, 200 * 0.05),
        (2, 148 * 0.24, 232 * 0.13, 140 * 0.05),
    ):
        v = np.where(
            dist < 0.42,
            val0 + (val42 - val0) * (dist / 0.42),
            np.where(
                dist < 0.76,
                val42 + (val76 - val42) * ((dist - 0.42) / 0.34),
                np.where(dist < 1.0, val76 * (1.0 - (dist - 0.76) / 0.24), 0.0),
            ),
        )
        arr[:, :, ch_i] = np.clip(v, 0, 255).astype(np.uint8)
    arr[:, :, 3] = 255
    s = pygame.image.frombuffer(arr[:, :, :3].tobytes(), (sz, sz), "RGB")
    _HALO_SURFACE_CACHE[gr] = s
    return s, gr


def render_hover_overlay_py(screen, ui, fit_rect, settings, zoom, active_surface, hover_inside, mouse_pos, hover_trail, now_s, view_cache):
    """Draw exact ZIP cursor trail ribbon, warm golden-silver halo, magnified glowing text/lens & capsule tip."""
    while hover_trail and (now_s - hover_trail[0][2]) > TRAIL_LIFE:
        hover_trail.pop(0)
    has_ptr = bool(hover_inside and fit_rect.collidepoint(mouse_pos))
    if not has_ptr and not hover_trail:
        return

    min_dim = max(80, min(fit_rect.w, fit_rect.h))
    radius = max(68.0, min_dim * 0.185)
    radius2 = radius * radius
    trail_r = radius * 0.85
    trail_r2 = trail_r * trail_r

    prev_clip = screen.get_clip()
    screen.set_clip(fit_rect)

    # 1. Exact ZIP luminous cursor trail ribbon + warm white core (screen/additive glow)
    if len(hover_trail) > 1:
        trail_surf = pygame.Surface(fit_rect.size, pygame.SRCALPHA)
        for i in range(1, len(hover_trail)):
            ax, ay, _ = hover_trail[i - 1]
            bx, by, bt = hover_trail[i]
            life = max(0.0, 1.0 - (now_s - bt) / TRAIL_LIFE)
            if life <= 0.01:
                continue
            gr, gg, gb = _sample_glow_color(life)
            p1 = (int(round(ax - fit_rect.x)), int(round(ay - fit_rect.y)))
            p2 = (int(round(bx - fit_rect.x)), int(round(by - fit_rect.y)))
            ow = max(2, int(round(life * min_dim * 0.048)))
            oa = min(255, int(round(life * 0.28 * 255)))
            pygame.draw.line(trail_surf, (int(gr * oa / 255), int(gg * oa / 255), int(gb * oa / 255)), p1, p2, ow)
            iw = max(1, int(round(life * 5.0)))
            ia = min(255, int(round(life * life * 0.36 * 255)))
            pygame.draw.line(trail_surf, (int(255 * ia / 255), int(248 * ia / 255), int(232 * ia / 255)), p1, p2, iw)
        screen.blit(trail_surf, fit_rect.topleft, special_flags=pygame.BLEND_RGB_ADD)

    # 2. Exact ZIP warm golden-silver ambient halo behind active cursor
    if has_ptr:
        halo_s, gr = _get_halo_surface(radius)
        screen.blit(halo_s, (int(round(mouse_pos[0] - gr)), int(round(mouse_pos[1] - gr))), special_flags=pygame.BLEND_RGB_ADD)

    def _heat_at(px, py):
        best = 0.0
        if has_ptr:
            dx = px - mouse_pos[0]
            dy = py - mouse_pos[1]
            d2 = dx * dx + dy * dy
            if d2 < radius2:
                best = math.exp(-d2 / (radius2 * 0.52))
        for pt_x, pt_y, pt_t in reversed(hover_trail):
            life = max(0.0, 1.0 - (now_s - pt_t) / TRAIL_LIFE)
            if life <= 0.04:
                continue
            dx = px - pt_x
            dy = py - pt_y
            d2 = dx * dx + dy * dy
            if d2 < trail_r2:
                h = life * math.exp(-d2 / (trail_r2 * 0.55)) * 0.92
                if h > best:
                    best = h
        return best

    nearest_tip = None
    nearest_d2 = 1e18
    visible_ily = (view_cache or {}).get("ily_visible") or []
    vis_grid = (view_cache or {}).get("vision_grid_meta")

    if settings.ily_enabled and visible_ily:
        hot = []
        for it in visible_ily:
            ix = fit_rect.x + it["vx"]
            iy = fit_rect.y + it["vy"]
            h = _heat_at(ix, iy)
            if h >= 0.09:
                hot.append((h, ix, iy, it))
            if has_ptr:
                dx = ix - mouse_pos[0]
                dy = iy - mouse_pos[1]
                d2 = dx * dx + dy * dy
                reach = max(radius * 0.65, it["vw"] * 0.65)
                if d2 <= reach * reach and d2 < nearest_d2:
                    nearest_d2 = d2
                    nearest_tip = it
        hot.sort(key=lambda t: t[0])
        if hot:
            glow_im = Image.new("RGBA", fit_rect.size, (0, 0, 0, 0))
            for h, ix, iy, it in hot:
                gr, gg, gb = _sample_glow_color(h)
                alpha = int(round(min(1.0, 0.42 + h * 0.62) * 255))
                mag_px = it["font_px"] * (1.0 + h * 0.54)
                mask_l = _get_ily_phrase_mask(it["text"], it["script"], mag_px, 800 if h > 0.45 else 700)
                lx = ix - fit_rect.x
                ly = iy - fit_rect.y
                sh_a = int(round(alpha * 0.80))
                bloom_a = int(round(alpha * 0.36))
                _composite_tinted_mask(glow_im, mask_l, lx + max(1.0, mag_px * 0.04), ly + max(1.0, mag_px * 0.05), (4, 4, 4), sh_a)
                bc = (255, 236, 178) if h > 0.72 else (gr, gg, gb)
                for ox, oy in ((-1.5, 0), (1.5, 0), (0, -1.5), (0, 1.5)):
                    _composite_tinted_mask(glow_im, mask_l, lx + ox, ly + oy, bc, bloom_a)
                _composite_tinted_mask(glow_im, mask_l, lx, ly, (gr, gg, gb), alpha)
            screen.blit(_pil_to_surface(glow_im), fit_rect.topleft)

    elif settings.vision_mode and zoom < Z_TEX_RENDER and vis_grid is not None:
        ox_g, oy_g, dw_g, dh_g, cols_g, rows_g, idx_grid, active_ch, cust_toks, is_cust = vis_grid
        cell_px_w = dw_g / max(1.0, float(cols_g))
        cell_px_h = dh_g / max(1.0, float(rows_g))
        reach = max(radius, trail_r) + max(cell_px_w, cell_px_h)
        min_x = mouse_pos[0] if has_ptr else fit_rect.right
        max_x = mouse_pos[0] if has_ptr else fit_rect.x
        min_y = mouse_pos[1] if has_ptr else fit_rect.bottom
        max_y = mouse_pos[1] if has_ptr else fit_rect.y
        for pt_x, pt_y, _ in hover_trail:
            min_x = min(min_x, pt_x)
            max_x = max(max_x, pt_x)
            min_y = min(min_y, pt_y)
            max_y = max(max_y, pt_y)
        gx0 = fit_rect.x + ox_g
        gy0 = fit_rect.y + oy_g
        c0 = max(0, int(math.floor((min_x - reach - gx0) / max(0.5, cell_px_w))))
        c1 = min(cols_g - 1, int(math.ceil((max_x + reach - gx0) / max(0.5, cell_px_w))))
        r0 = max(0, int(math.floor((min_y - reach - gy0) / max(0.5, cell_px_h))))
        r1 = min(rows_g - 1, int(math.ceil((max_y + reach - gy0) / max(0.5, cell_px_h))))
        if c1 >= c0 and r1 >= r0 and (c1 - c0 + 1) * (r1 - r0 + 1) <= 1800:
            hot_cells = []
            for ry in range(r0, r1 + 1):
                cy = gy0 + (ry + 0.5) * cell_px_h
                for cx in range(c0, c1 + 1):
                    ci_val = int(idx_grid[ry, cx])
                    if ci_val < 0:
                        continue
                    ch_s = (cust_toks[ci_val % len(cust_toks)] if (is_cust and cust_toks) else active_ch[min(len(active_ch) - 1, ci_val)])
                    if not ch_s or ch_s == " ":
                        continue
                    px = gx0 + (cx + 0.5) * cell_px_w
                    h = _heat_at(px, cy)
                    if h >= 0.09:
                        hot_cells.append((h, px, cy, ch_s))
            hot_cells.sort(key=lambda t: t[0])
            if hot_cells:
                base_g_px = max(8.0, max(cell_px_h, cell_px_w) * 1.05)
                for h, px, cy, ch_s in hot_cells:
                    gr, gg, gb = _sample_glow_color(h)
                    mag_px = max(8, int(round(base_g_px * (1.0 + h * 0.54))))
                    gf = pygame.font.SysFont("Consolas", mag_px, bold=True)
                    sh_s = gf.render(ch_s, True, (4, 4, 4))
                    screen.blit(sh_s, (int(round(px - sh_s.get_width() * 0.5 + 1)), int(round(cy - sh_s.get_height() * 0.5 + 1))))
                    fg_s = gf.render(ch_s, True, (gr, gg, gb))
                    fg_s.set_alpha(min(245, int(round((0.25 + h * 0.72) * 255))))
                    screen.blit(fg_s, (int(round(px - fg_s.get_width() * 0.5)), int(round(cy - fg_s.get_height() * 0.5))))

    elif has_ptr and active_surface is not None:
        # Optical ZIP glow lens magnification for normal image/video or deep zoom
        lens_r = max(42, min(int(round(min_dim * 0.125)), 110))
        rel_x = int(round(mouse_pos[0] - fit_rect.x))
        rel_y = int(round(mouse_pos[1] - fit_rect.y))
        sw_s, sh_s = active_surface.get_size()
        mag = 1.32
        src_r = max(8, int(round(lens_r / mag)))
        crop_r = pygame.Rect(rel_x - src_r, rel_y - src_r, src_r * 2, src_r * 2).clip(pygame.Rect(0, 0, sw_s, sh_s))
        if crop_r.w > 4 and crop_r.h > 4:
            sub = active_surface.subsurface(crop_r)
            mag_s = pygame.transform.smoothscale(sub, (lens_r * 2, lens_r * 2)).convert_alpha()
            yy, xx = np.mgrid[0:(lens_r * 2), 0:(lens_r * 2)]
            d = np.hypot(xx - lens_r, yy - lens_r) / max(1.0, float(lens_r))
            a_mask = np.where(d < 0.72, 255, np.where(d < 1.0, 255 * (1.0 - (d - 0.72) / 0.28), 0)).astype(np.uint8)
            pa = pygame.surfarray.pixels_alpha(mag_s)
            pa[:] = a_mask.T
            del pa
            screen.blit(mag_s, (mouse_pos[0] - lens_r, mouse_pos[1] - lens_r))
            gr, gg, gb = _sample_glow_color(0.78)
            pygame.draw.circle(screen, (gr, gg, gb), mouse_pos, lens_r, 1)

    screen.set_clip(prev_clip)

    # 3. Cursor capsule tip for hovered "I Love You" translation
    if nearest_tip is not None and has_ptr:
        lang_s = ui.text(nearest_tip["lang"].upper(), "badge", (200, 204, 212))
        sep_s = ui.text("·", "body", (120, 124, 134))
        tip_m = _get_ily_phrase_mask(nearest_tip["text"], nearest_tip["script"], 14, 600)
        pim = Image.new("RGBA", (tip_m.width + 4, tip_m.height + 4), (0, 0, 0, 0))
        _composite_tinted_mask(pim, tip_m, pim.width * 0.5, pim.height * 0.5, (255, 255, 255), 255)
        phr_s = _pil_to_surface(pim)
        tot_w = lang_s.get_width() + 8 + sep_s.get_width() + 8 + phr_s.get_width() + 24
        tot_h = max(28, max(lang_s.get_height(), phr_s.get_height()) + 10)
        sw_win, sh_win = screen.get_size()
        tx = max(8, min(sw_win - tot_w - 8, mouse_pos[0] - tot_w // 2))
        ty = max(8, mouse_pos[1] - tot_h - 14)
        tip_rect = pygame.Rect(tx, ty, tot_w, tot_h)
        ui.glass_rect(screen, tip_rect, tot_h // 2, (8, 8, 10, 210), (255, 255, 255, 42), 1)
        cx_t = tip_rect.x + 12
        screen.blit(lang_s, (cx_t, tip_rect.centery - lang_s.get_height() // 2))
        cx_t += lang_s.get_width() + 8
        screen.blit(sep_s, (cx_t, tip_rect.centery - sep_s.get_height() // 2))
        cx_t += sep_s.get_width() + 8
        screen.blit(phr_s, (cx_t, tip_rect.centery - phr_s.get_height() // 2))

# Zoom limits
DEFAULT_ZOOM = 1.00
MIN_ZOOM = 1.00
MAX_ZOOM = 5000.0
Z_TEX_RENDER = 12.0
Z_TEX_START = 64.0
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

# Pure Pitch-Black Aesthetic Studio Palette
COL_BG = (0, 0, 0)               # #000000
COL_PANEL = (10, 10, 13)         # #0A0A0D
COL_CARD = (20, 20, 25)          # #141419
COL_CARD_HOVER = (34, 34, 42)    # #22222A
COL_BORDER = (44, 44, 52)
COL_BORDER_LIGHT = (76, 76, 88)
COL_GLASS_RIM = (212, 216, 224)
COL_ACCENT = (14, 165, 233)
COL_ACCENT_HOVER = (56, 189, 248)
COL_ACCENT_SOFT = (18, 30, 46)
COL_INDIGO = (56, 189, 248)
COL_GREEN = (16, 185, 129)
COL_GREEN_SOFT = (14, 42, 34)
COL_AMBER = (245, 158, 11)
COL_RED = (244, 63, 94)
COL_RED_SOFT = (54, 18, 28)
COL_TEXT = (250, 250, 252)       # #FAFAFC
COL_TEXT_MUTED = (180, 184, 194)
COL_TEXT_DIM = (118, 122, 134)
COL_TRACK = (46, 46, 56)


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


_FONT_ASSET_CACHE = {}
_FONT_TOFU_CACHE = {}
_HI_RES_EMOJI_CACHE = {}
_CELL_EMOJI_CACHE = {}


def _is_emoji_token(tok):
    """Detect Unicode emoji tokens (smileys, skin tones, hands, hearts, animals, nature, ZWJ)."""
    if not tok:
        return False
    if "\ufe0f" in tok or "\u200d" in tok:
        return True
    for ch in tok:
        cp = ord(ch)
        if cp >= 0x1F000 or cp in (0x2B50, 0x2764, 0x2728, 0x26A1, 0x2600, 0x2615, 0x26BD, 0x26BE, 0x2705, 0x274C):
            return True
    return False


def _compute_emoji_reveal_alpha(zoom):
    """Continuous 0x->100x+ progressive emoji reveal: ~2.5% at 0x, ~7% at 1x, ~26% at 10x, ~45% at 25x, ~63% at 50x, ~74% at 75x, ~82% at 100x, 100% by ~1000x."""
    z = max(0.0, float(zoom))
    return min(1.0, 0.025 + 0.975 * (1.0 - math.exp(-((z / 52.0) ** 0.78))))


def _get_hi_res_emoji_sprite(tok, wide_mode, color_mode=True):
    """Build and cache 512px high-resolution emoji color RGBA + silhouette alpha mask."""
    key = (bool(wide_mode), bool(color_mode), tok)
    cached = _HI_RES_EMOJI_CACHE.get(key)
    if cached is not None:
        return cached

    tex_h = 512
    tex_w = tex_h if wide_mode else max(64, int(round((tex_h * 0.80) / 1.18)))
    hi_font = int(round(tex_h * 0.90))
    tok_is_emoji = _is_emoji_token(tok)

    rgba_arr = None
    if tok_is_emoji:
        wdir = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
        emj_path = os.path.join(wdir, "seguiemj.ttf")
        if os.path.exists(emj_path):
            try:
                pg_font = pygame.font.Font(emj_path, hi_font)
                pg_surf = pg_font.render(tok, True, (255, 255, 255))
                rgb_raw = pygame.surfarray.array3d(pg_surf).transpose(1, 0, 2)
                al_raw = pygame.surfarray.array_alpha(pg_surf).T
                ys, xs = np.nonzero(al_raw > 16)
                if xs.size > 0 and ys.size > 0:
                    x0, x1 = int(xs.min()), int(xs.max()) + 1
                    y0, y1 = int(ys.min()), int(ys.max()) + 1
                    crop_im = Image.fromarray(np.dstack([rgb_raw[y0:y1, x0:x1], al_raw[y0:y1, x0:x1]]).astype(np.uint8), "RGBA")
                    bw, bh = crop_im.size
                    pad_x = max(2.0, tex_w * 0.08)
                    pad_y = max(2.0, tex_h * 0.08)
                    sc = min((tex_w - pad_x * 2.0) / max(1, bw), (tex_h - pad_y * 2.0) / max(1, bh))
                    dw = max(1, int(round(bw * sc)))
                    dh = max(1, int(round(bh * sc)))
                    res_im = crop_im.resize((dw, dh), Image.LANCZOS)
                    cell_im = Image.new("RGBA", (tex_w, tex_h), (0, 0, 0, 0))
                    cell_im.paste(res_im, ((tex_w - dw) // 2, (tex_h - dh) // 2))
                    rgba_arr = np.array(cell_im, dtype=np.uint8)
            except Exception:
                rgba_arr = None

    if rgba_arr is None:
        sil_u16 = _rasterize_custom_glyph_mask(tok, tex_w, tex_h)
        sil_u8 = np.clip(sil_u16, 0, 255).astype(np.uint8)
        col_u8 = np.dstack([np.full((tex_h, tex_w), 255, dtype=np.uint8)] * 3 + [sil_u8])
        res = (False, sil_u8, col_u8)
    else:
        al = rgba_arr[:, :, 3].astype(np.float32)
        op = rgba_arr[:, :, 3] > 180
        sil_f = al
        if np.any(op):
            lum_o = 0.299 * rgba_arr[:, :, 0] + 0.587 * rgba_arr[:, :, 1] + 0.114 * rgba_arr[:, :, 2]
            max_lum = float(lum_o[op].max())
            min_lum = float(lum_o[op].min())
            if max_lum > 85.0 and min_lum < 45.0:
                mod = 0.32 + 0.68 * np.minimum(1.0, lum_o / max(1.0, max_lum))
                sil_f = np.clip(al * mod, 0, 255)
        sil_u8 = sil_f.astype(np.uint8)
        if not color_mode:
            g = np.clip(0.299 * rgba_arr[:, :, 0] + 0.587 * rgba_arr[:, :, 1] + 0.114 * rgba_arr[:, :, 2], 0, 255).astype(np.uint8)
            rgba_arr = np.dstack([g, g, g, rgba_arr[:, :, 3]])
        max_diff = int(np.max(np.abs(rgba_arr[:, :, 0].astype(np.int16) - rgba_arr[:, :, 1].astype(np.int16))))
        is_c = bool(tok_is_emoji or max_diff > 12)
        res = (is_c, sil_u8, rgba_arr)

    if len(_HI_RES_EMOJI_CACHE) > 48:
        _HI_RES_EMOJI_CACHE.clear()
    _HI_RES_EMOJI_CACHE[key] = res
    return res


def _normalize_custom_phrase(raw):
    """Collapse surrounding/repeated whitespace cleanly while keeping multi-word spaces intact."""
    return " ".join(str(raw or "").strip().split())[:64]


def _is_word_custom_input(raw):
    """True when custom input is a multi-character text word/phrase without emojis."""
    if not isinstance(raw, str):
        return False
    toks = parse_custom_glyph_tokens(raw)
    return len(toks) >= 2 and not any(_is_emoji_token(t) for t in toks)


_WORD_STRIP_CACHE = {}
_HI_WORD_CACHE = {}


def _rasterize_proportional_word_base(phrase, hi_font=96):
    """Render a full text word cleanly in bold proportional typography with aligned baseline & kerning."""
    word_str = _normalize_custom_phrase(phrase)
    if not word_str:
        return None
    font_candidates = ("segoeuib.ttf", "seguisb.ttf", "arialbd.ttf", "seguisym.ttf")
    chosen_fn = None
    chosen_font = None
    for fn in font_candidates:
        f = _get_pillow_font(fn, hi_font)
        if f is None:
            continue
        tofu = _FONT_TOFU_CACHE.get((fn, hi_font), b"")
        try:
            ok_all = True
            for ch in word_str:
                if ch == " ":
                    continue
                mb = bytes(f.getmask(ch))
                if not mb or mb == tofu or mb == (b"\x00" * len(mb)):
                    ok_all = False
                    break
            if ok_all:
                chosen_fn, chosen_font = fn, f
                break
        except Exception:
            pass

    if chosen_font is not None:
        tmp_w = max(256, int(round(len(word_str) * hi_font * 1.4)) + hi_font * 2)
        tmp_h = max(128, int(round(hi_font * 2.2)))
        im = Image.new("RGBA", (tmp_w, tmp_h), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        try:
            d.text((tmp_w // 2, tmp_h // 2), word_str, font=chosen_font, fill=(255, 255, 255, 255), anchor="mm")
        except Exception:
            d.text((hi_font // 2, hi_font // 2), word_str, font=chosen_font, fill=(255, 255, 255, 255))
        arr = np.array(im, dtype=np.uint8)
        ys, xs = np.nonzero(arr[:, :, 3] > 12)
        if xs.size > 0 and ys.size > 0:
            x0, x1 = int(xs.min()), int(xs.max()) + 1
            y0, y1 = int(ys.min()), int(ys.max()) + 1
            return im.crop((x0, y0, x1, y1))

    # Fallback: per-token render aligned strictly along a shared horizontal baseline
    tmp_w = max(256, int(round(len(word_str) * hi_font * 1.5)) + hi_font * 2)
    tmp_h = max(128, int(round(hi_font * 2.2)))
    im = Image.new("RGBA", (tmp_w, tmp_h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    base_y = int(round(tmp_h * 0.68))
    cur_x = hi_font // 2
    space_adv = max(8, int(round(hi_font * 0.30)))
    for ch in word_str:
        if ch == " ":
            cur_x += space_adv
            continue
        _, fobj, draw_tok = _pick_font_for_token(ch, hi_font)
        try:
            d.text((cur_x, base_y), draw_tok, font=fobj, fill=(255, 255, 255, 255), anchor="ls")
            adv = max(4.0, float(fobj.getlength(draw_tok)))
        except Exception:
            d.text((cur_x, base_y - int(hi_font * 0.75)), draw_tok, font=fobj, fill=(255, 255, 255, 255))
            adv = float(hi_font * 0.60)
        cur_x += int(math.ceil(adv))
    arr = np.array(im, dtype=np.uint8)
    ys, xs = np.nonzero(arr[:, :, 3] > 12)
    if xs.size == 0 or ys.size == 0:
        return None
    return im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def _build_word_strip_slices(phrase, cell_w, cell_h):
    """Build tightly kerned proportional word strip sliced cleanly into `(slices, cell_h, cell_w)` uint16 masks."""
    word_str = _normalize_custom_phrase(phrase)
    key = (cell_w, cell_h, word_str)
    cached = _WORD_STRIP_CACHE.get(key)
    if cached is not None:
        return cached

    hi_font = max(72, int(round(cell_h * 6.0)))
    crop = _rasterize_proportional_word_base(word_str, hi_font=hi_font)
    if crop is None:
        masks = np.zeros((1, cell_h, cell_w), dtype=np.uint16)
        _WORD_STRIP_CACHE[key] = masks
        return masks

    bw, bh = crop.size
    pad_y = 0.0 if cell_h <= 5 else max(0.3, cell_h * 0.08)
    scale_y = max(0.01, (cell_h - pad_y * 2.0) / max(1, bh))
    nat_word_w = bw * scale_y
    min_gap = max(1, int(round(cell_h * 0.08)))

    slices = max(1, int(round((nat_word_w + min_gap) / max(1, cell_w))))
    block_w = slices * cell_w
    if block_w - min_gap < nat_word_w * 0.88:
        slices += 1
        block_w = slices * cell_w

    max_micro_gap = max(1, int(round(cell_h * 0.14)))
    gap_w = max(1, min(max_micro_gap, max(min_gap, int(round(block_w - nat_word_w * 0.96)))))
    draw_w = max(2, int(round(block_w - gap_w)))
    draw_h = max(1, int(round(bh * scale_y)))
    dx = 0 if gap_w <= 2 else max(0, int(gap_w * 0.2))
    dy = max(0, (cell_h - draw_h) // 2)

    hi_arr = np.array(crop, dtype=np.float32)[:, :, 3]
    sum_alpha = float(hi_arr.sum())
    ref_crop_fill = (sum_alpha / (255.0 * max(1, bw * bh))) * ((draw_w * draw_h) / max(1, block_w * cell_h))

    resized = crop.resize((draw_w, draw_h), Image.LANCZOS)
    strip_img = Image.new("RGBA", (block_w, cell_h), (0, 0, 0, 0))
    strip_img.paste(resized, (dx, dy))
    alpha_u16 = np.array(strip_img, dtype=np.uint16)[:, :, 3]
    alpha_u16 = _calibrate_glyph_mask_u16(alpha_u16, max(0.26, ref_crop_fill))

    slices_arr = np.stack([alpha_u16[:, s * cell_w:(s + 1) * cell_w] for s in range(slices)], axis=0)
    if len(_WORD_STRIP_CACHE) > 80:
        _WORD_STRIP_CACHE.clear()
    _WORD_STRIP_CACHE[key] = slices_arr
    return slices_arr


def _get_hi_res_word_block(phrase, slices, cell_w, cell_h):
    """Build 512px high-resolution proportional word strip aligned across `slices` for >=64x deep zoom."""
    word_str = _normalize_custom_phrase(phrase)
    key = (slices, cell_w, cell_h, word_str)
    cached = _HI_WORD_CACHE.get(key)
    if cached is not None:
        return cached

    tex_h = 512
    slice_w = max(64, int(round(tex_h * (cell_w / max(1, cell_h)))))
    block_w = max(slice_w, slices * slice_w)
    crop = _rasterize_proportional_word_base(word_str, hi_font=int(round(tex_h * 0.90)))
    mask_u8 = np.zeros((tex_h, block_w), dtype=np.uint8)
    if crop is not None:
        bw, bh = crop.size
        pad_y = int(round(tex_h * 0.08))
        scale_y = (tex_h - pad_y * 2) / max(1, bh)
        nat_w = bw * scale_y
        min_gap = max(8, int(round(tex_h * 0.08)))
        max_micro_gap = max(10, int(round(tex_h * 0.14)))
        gap_w = max(min_gap, min(max_micro_gap, max(min_gap, int(round(block_w - nat_w * 0.96)))))
        draw_w = max(16, int(round(block_w - gap_w)))
        draw_h = max(16, int(round(bh * scale_y)))
        dx = max(2, int(gap_w * 0.25))
        dy = max(0, (tex_h - draw_h) // 2)
        resized = crop.resize((draw_w, draw_h), Image.LANCZOS)
        block_im = Image.new("RGBA", (block_w, tex_h), (0, 0, 0, 0))
        block_im.paste(resized, (dx, dy))
        mask_u8 = np.array(block_im, dtype=np.uint8)[:, :, 3]

    res = (slices, slice_w, tex_h, block_w, mask_u8)
    if len(_HI_WORD_CACHE) > 32:
        _HI_WORD_CACHE.clear()
    _HI_WORD_CACHE[key] = res
    return res


def _compute_vision_grid_spec(win_w, win_h, font_pt, vision_cols, zoom, custom_raw="", direct_eff=None):
    """Compute grid cols/rows & cell_w/cell_h driven cleanly by VISION Grid Columns, Font Size, and zoom."""
    toks = parse_custom_glyph_tokens(custom_raw)
    is_custom = len(toks) > 0
    has_wide = any((_is_emoji_token(t) or any(ord(c) >= 0x2000 for c in t)) for t in toks) if is_custom else False
    word_mode = _is_word_custom_input(custom_raw)
    eff_base = float(direct_eff) if direct_eff is not None else _vision_font_to_effective_pt(font_pt)
    v_cols = max(40, min(200, int(round(vision_cols or DEFAULT_COLS))))
    max_1x = min(320, max(24, int(win_w) // 2))
    cols_1x = max(12, min(max_1x, int(round(v_cols * (6.0 / max(1.0, eff_base))))))
    z_scale = max(1.0, float(zoom)) ** 0.42
    cols = max(6, int(round(cols_1x / z_scale)))
    cw = max(2, min(96, int(round(win_w / max(1, cols)))))
    if cols * cw > win_w:
        cols = max(4, int(win_w) // cw)
    ch = cw if has_wide else max(4 if word_mode else 2, int(round(cw * 1.45)))
    rows = max(4, int(round(cols * (max(1, win_h) / max(1, win_w)) * (cw / max(1, ch)))))
    if rows * ch > win_h:
        rows = max(4, int(win_h) // ch)
    return cols_1x, cols, rows, cw, ch, toks, is_custom, has_wide, word_mode


def _compute_deep_world_grid(ref_w, fw, fh, font_pt, vision_cols, custom_raw="", zoom=Z_TEX_START):
    """Compute continuous crisp world grid aligned seamlessly across 12x..64x..5000x."""
    toks = parse_custom_glyph_tokens(custom_raw)
    is_custom = len(toks) > 0
    has_wide = any((_is_emoji_token(t) or any(ord(c) >= 0x2000 for c in t)) for t in toks) if is_custom else False
    word_mode = _is_word_custom_input(custom_raw)
    eff_base = _vision_font_to_effective_pt(font_pt)
    v_cols = max(40, min(200, int(round(vision_cols or DEFAULT_COLS))))
    max_1x = min(320, max(24, int(ref_w) // 2))
    cols_1x = max(12, min(max_1x, int(round(v_cols * (6.0 / max(1.0, eff_base))))))
    z = max(1.0, float(zoom or Z_TEX_START))
    cols_at_tex = max(6.0, cols_1x / (Z_TEX_START ** 0.42))
    vis_cols = max(4.0, cols_1x / (z ** 0.42)) if z < Z_TEX_START else max(0.05, (Z_TEX_START * cols_at_tex) / z)
    world_cols = max(64.0, z * vis_cols) if z < Z_TEX_START else max(64.0, Z_TEX_START * cols_at_tex)
    ref_cw = max(4, int(round(ref_w / max(1.0, cols_at_tex))))
    ref_ch = ref_cw if has_wide else max(6 if word_mode else 4, int(round(ref_cw * 1.45)))
    world_rows = max(64.0, world_cols * (fh / max(1, fw)) * (ref_cw / max(1, ref_ch)))
    vis_rows = world_rows / max(1.0, z)
    return ref_cw, ref_ch, world_cols, world_rows, vis_cols, vis_rows, toks, is_custom, has_wide, word_mode


def parse_custom_glyph_tokens(raw):
    """Split user input into visual grapheme tokens (preserving emojis, VS16, skin tones & ZWJ)."""
    clean = str(raw or "").strip()
    if not clean:
        return []
    tokens = []
    i = 0
    n = len(clean)
    while i < n:
        ch = clean[i]
        tok = ch
        i += 1
        while i < n:
            nxt = clean[i]
            cp = ord(nxt)
            if nxt == "\u200d":
                tok += nxt
                i += 1
                if i < n:
                    tok += clean[i]
                    i += 1
            elif cp in (0xFE0E, 0xFE0F, 0x20E3) or (0x1F3FB <= cp <= 0x1F3FF) or unicodedata.category(nxt) in ("Mn", "Mc"):
                tok += nxt
                i += 1
            else:
                break
        if tok.strip():
            tokens.append(tok)
            if len(tokens) >= 48:
                break
    return tokens


def _get_pillow_font(font_name, size):
    key = (font_name, size)
    cached = _FONT_ASSET_CACHE.get(key)
    if cached is not None:
        return cached
    wdir = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
    fpath = os.path.join(wdir, font_name)
    if os.path.exists(fpath):
        try:
            f = ImageFont.truetype(fpath, size)
            _FONT_ASSET_CACHE[key] = f
            _FONT_TOFU_CACHE[key] = bytes(f.getmask("\ufffe"))
            return f
        except OSError:
            pass
    return None


def _pick_font_for_token(token, size):
    clean_tok = token.replace("\ufe0f", "").replace("\ufe0e", "") or token
    has_sym = any(ord(c) >= 0x2300 for c in clean_tok) or ("\ufe0f" in token) or ("\u200d" in token)
    order = (
        ("seguiemj.ttf", "seguisym.ttf", "seguisb.ttf", "consolab.ttf")
        if has_sym
        else ("consolab.ttf", "seguisb.ttf", "seguisym.ttf", "seguiemj.ttf")
    )
    for fn in order:
        f = _get_pillow_font(fn, size)
        if f is None:
            continue
        try:
            mb = bytes(f.getmask(clean_tok))
            tofu = _FONT_TOFU_CACHE.get((fn, size), b"")
            if mb and mb != tofu and mb != (b"\x00" * len(mb)):
                return fn, f, clean_tok
        except Exception:
            pass
    f = _get_pillow_font("seguisb.ttf", size) or _get_pillow_font("arialbd.ttf", size) or ImageFont.load_default()
    return "fallback", f, clean_tok


def _rasterize_custom_glyph_mask(token, cell_w, cell_h):
    """Rasterize a letter, digit, symbol, or emoji proportionally centered into (cell_h, cell_w) uint16 mask."""
    hi_font = max(48, int(round(cell_h * 3.0)))
    fn, font_obj, draw_tok = _pick_font_for_token(token, hi_font)
    tmp_size = hi_font * 2
    img = Image.new("RGBA", (tmp_size, tmp_size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    kw = {"embedded_color": True} if fn == "seguiemj.ttf" else {}
    try:
        d.text((tmp_size // 2, tmp_size // 2), draw_tok, font=font_obj, fill=(255, 255, 255, 255), anchor="mm", **kw)
    except Exception:
        d.text((tmp_size // 5, tmp_size // 5), draw_tok, font=font_obj, fill=(255, 255, 255, 255), **kw)

    arr = np.array(img, dtype=np.uint8)
    ys, xs = np.nonzero(arr[:, :, 3] > 16)
    out_mask = np.zeros((cell_h, cell_w), dtype=np.uint16)
    if xs.size == 0 or ys.size == 0:
        return out_mask

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = img.crop((x0, y0, x1, y1))
    bw, bh = crop.size
    pad_x = 0.0 if cell_w <= 4 else max(0.4, cell_w * 0.08)
    pad_y = 0.0 if cell_h <= 4 else max(0.4, cell_h * 0.08)
    scale = min((cell_w - pad_x * 2) / max(1, bw), (cell_h - pad_y * 2) / max(1, bh))
    dw = max(1, int(round(bw * scale)))
    dh = max(1, int(round(bh * scale)))
    resized = crop.resize((dw, dh), Image.LANCZOS)
    cell_img = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    cell_img.paste(resized, ((cell_w - dw) // 2, (cell_h - dh) // 2))

    gd = np.array(cell_img, dtype=np.float32)
    alpha = gd[:, :, 3]
    op_mask = arr[:, :, 3] > 180
    ref_crop_alpha = arr[:, :, 3].astype(np.float32)
    if np.any(op_mask):
        lum_orig = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
        max_lum = float(lum_orig[op_mask].max())
        min_lum = float(lum_orig[op_mask].min())
        if max_lum > 85.0 and min_lum < 45.0:
            lum_c = 0.299 * gd[:, :, 0] + 0.587 * gd[:, :, 1] + 0.114 * gd[:, :, 2]
            mod = 0.32 + 0.68 * np.minimum(1.0, lum_c / max(1.0, max_lum))
            alpha = np.clip(alpha * mod, 0, 255)
            mod_ref = 0.32 + 0.68 * np.minimum(1.0, lum_orig / max(1.0, max_lum))
            ref_crop_alpha = np.clip(ref_crop_alpha * mod_ref, 0, 255)
    ref_fill = (float(np.mean(ref_crop_alpha)) / 255.0) * (dw * dh) / max(1, cell_w * cell_h)
    return _calibrate_glyph_mask_u16(alpha.astype(np.uint16), max(0.28, ref_fill))


_DEFAULT_REF_FILLS = None


def _get_default_ref_fills():
    """Measure crisp 16px Courier New fill fraction once per char so small/negative font sizes preserve exact brightness."""
    global _DEFAULT_REF_FILLS
    if _DEFAULT_REF_FILLS is not None:
        return _DEFAULT_REF_FILLS
    rf = pygame.font.SysFont("Courier New", 16, bold=True)
    rw = max(8, rf.size("A")[0])
    rh = max(10, rf.get_linesize())
    fills = []
    for ch in VISION_CHARS:
        if ch == " ":
            fills.append(0.0)
            continue
        gs = rf.render(ch, True, (255, 255, 255), (0, 0, 0))
        arr = pygame.surfarray.array3d(gs)[:, :, 0].T
        gh, gw = min(rh, arr.shape[0]), min(rw, arr.shape[1])
        canvas = np.zeros((rh, rw), dtype=np.float32)
        canvas[:gh, :gw] = arr[:gh, :gw]
        fills.append(float(np.mean(canvas)) / 255.0)
    _DEFAULT_REF_FILLS = fills
    return fills


def _calibrate_glyph_mask_u16(mask_u16, target_fill):
    """Preserve exact cell brightness across all Vision font sizes (-10pt..18pt) without brightening empty gaps."""
    arr = mask_u16.astype(np.float32)
    cur_sum = float(arr.sum())
    max_v = float(arr.max())
    if max_v <= 2.0 or cur_sum <= 0.0 or target_fill <= 0.0:
        return mask_u16
    target_sum = float(target_fill) * 255.0 * float(arr.size)
    scale = target_sum / cur_sum
    if scale <= 1.0:
        return np.clip(np.round(arr * scale), 0.0, 255.0).astype(np.uint16)

    lin = np.minimum(255.0, arr * scale)
    if float(lin.sum()) >= target_sum * 0.96:
        return np.clip(np.round(lin), 0.0, 255.0).astype(np.uint16)

    nz = arr > 0.0
    if np.any(nz):
        norm = arr[nz] / max_v
        lo, hi, best_g = 0.08, 1.0, 1.0
        for _ in range(12):
            mid = 0.5 * (lo + hi)
            if float(np.sum(np.power(norm, mid) * 255.0)) < target_sum:
                hi = mid
            else:
                lo = mid
                best_g = mid
        arr[nz] = np.clip(np.round(np.power(norm, best_g) * 255.0), 1.0, 255.0)
    return arr.astype(np.uint16)


def _vision_font_to_effective_pt(font_pt):
    """Map display Vision font setting (-10..18) smoothly into effective scale (>=1.68)."""
    f = max(-10.0, float(font_pt))
    if f >= 4.0:
        return f
    return 1.68 + ((f + 10.0) / 14.0) * 2.32


def get_font_for_zoom(zoom, font_cache, vision_chars, base_font_size=FONT_SIZE, direct_eff=None, cell_wh=None):
    """Return (font, cell_w, cell_h, glyph_masks) cached for vectorized VISION rendering (default, word strip, or custom glyphs)."""
    if direct_eff is not None:
        scaled_eff = min(96.0, max(1.5, float(direct_eff)))
    else:
        eff_base = _vision_font_to_effective_pt(base_font_size)
        scaled_eff = min(96.0, max(1.5, eff_base * (max(1.0, float(zoom)) ** 0.42)))
    is_custom = not (isinstance(vision_chars, str) and vision_chars == VISION_CHARS)
    tokens = parse_custom_glyph_tokens(vision_chars) if isinstance(vision_chars, str) else list(vision_chars)
    has_wide = any(_is_emoji_token(tok) or any(ord(c) >= 0x2000 for c in tok) for tok in tokens) if is_custom else False
    word_mode = is_custom and isinstance(vision_chars, str) and _is_word_custom_input(vision_chars)

    if not is_custom:
        use_hi_ds = scaled_eff < 5.0 or cell_wh is not None
        font_px = max(2, int(round(scaled_eff)))
        if cell_wh is not None:
            cell_w = max(2, int(cell_wh[0]))
            cell_h = max(2, int(cell_wh[1]))
            cache_key = ("def_wh", cell_w, cell_h)
        else:
            cache_key = ("def_sm", round(scaled_eff, 1)) if use_hi_ds else font_px
        cached = font_cache.get(cache_key)
        if cached is not None:
            return cached

        ref_fills = _get_default_ref_fills()
        if use_hi_ds:
            if cell_wh is None:
                cell_h = max(2, int(round(scaled_eff * 1.18)))
                cell_w = max(2, int(round(cell_h * 0.65)))
            hi_px = max(64, int(round(cell_h * 3)))
            hi_font = pygame.font.SysFont("Courier New", hi_px, bold=True)
            masks = np.zeros((len(vision_chars), cell_h, cell_w), dtype=np.uint16)
            for idx, ch in enumerate(vision_chars):
                if ch == " ":
                    continue
                gsurf = hi_font.render(ch, True, (255, 255, 255), (0, 0, 0))
                arr = pygame.surfarray.array3d(gsurf)[:, :, 0].T
                interp_d = cv2.INTER_AREA if cell_w <= arr.shape[1] else cv2.INTER_CUBIC
                ds = cv2.resize(arr, (cell_w, cell_h), interpolation=interp_d).astype(np.uint16)
                masks[idx] = _calibrate_glyph_mask_u16(ds, ref_fills[idx])
            font_cache[cache_key] = (hi_font, cell_w, cell_h, masks)
            return font_cache[cache_key]

        font = pygame.font.SysFont("Courier New", font_px, bold=True)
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
            masks[idx] = _calibrate_glyph_mask_u16(masks[idx], ref_fills[idx])

        font_cache[cache_key] = (font, cell_w, cell_h, masks)
        return font_cache[cache_key]

    if cell_wh is not None:
        cell_w = max(2, int(cell_wh[0]))
        cell_h = max(2, int(cell_wh[1]))
    else:
        cell_h = max(5, int(round(scaled_eff * 1.18))) if scaled_eff >= 4.0 else max(2, int(round(scaled_eff * 1.18)))
        cell_w = cell_h if has_wide else (max(4, int(round(scaled_eff * 0.80))) if scaled_eff >= 4.0 else max(2, int(round(scaled_eff * 0.80))))

    if word_mode:
        norm_p = _normalize_custom_phrase(vision_chars)
        cache_key = ("word", cell_w, cell_h, norm_p)
        cached = font_cache.get(cache_key)
        if cached is not None:
            return cached
        masks = _build_word_strip_slices(norm_p, cell_w, cell_h)
        k_len = int(masks.shape[0])
        if len(font_cache) > 96:
            font_cache.clear()
            _CELL_EMOJI_CACHE.clear()
        _CELL_EMOJI_CACHE[id(masks)] = {
            "has_any": False,
            "is_color": np.zeros(k_len, dtype=bool),
            "rgba": np.zeros((k_len, cell_h, cell_w, 4), dtype=np.uint8),
        }
        font_cache[cache_key] = (None, cell_w, cell_h, masks)
        return font_cache[cache_key]

    cache_key = ("custom", cell_w, cell_h, int(has_wide), tuple(tokens))
    cached = font_cache.get(cache_key)
    if cached is not None:
        return cached
    if not tokens:
        return get_font_for_zoom(zoom, font_cache, VISION_CHARS, base_font_size)

    k_len = len(tokens)
    masks = np.zeros((k_len, cell_h, cell_w), dtype=np.uint16)
    col_sprites = np.zeros((k_len, cell_h, cell_w, 4), dtype=np.uint8)
    is_c_flags = np.zeros(k_len, dtype=bool)
    seen = {}
    for idx, tok in enumerate(tokens):
        if tok in seen:
            m, is_c, c_sp = seen[tok]
        else:
            if _is_emoji_token(tok):
                is_c, hi_sil, hi_col = _get_hi_res_emoji_sprite(tok, has_wide, True)
                ref_emoji_fill = float(np.mean(hi_sil)) / 255.0
                interp_d = cv2.INTER_AREA if cell_w < hi_sil.shape[1] else cv2.INTER_CUBIC
                m = cv2.resize(hi_sil, (cell_w, cell_h), interpolation=interp_d).astype(np.uint16)
                m = _calibrate_glyph_mask_u16(m, ref_emoji_fill)
                c_sp = cv2.resize(hi_col, (cell_w, cell_h), interpolation=interp_d).astype(np.uint8)
            else:
                m = _rasterize_custom_glyph_mask(tok, cell_w, cell_h)
                is_c = False
                c_sp = np.zeros((cell_h, cell_w, 4), dtype=np.uint8)
            seen[tok] = (m, is_c, c_sp)
        masks[idx] = m
        is_c_flags[idx] = is_c
        col_sprites[idx] = c_sp

    if len(font_cache) > 96:
        font_cache.clear()
        _CELL_EMOJI_CACHE.clear()
    _CELL_EMOJI_CACHE[id(masks)] = {
        "has_any": bool(np.any(is_c_flags)),
        "is_color": is_c_flags,
        "rgba": col_sprites,
    }
    font_cache[cache_key] = (None, cell_w, cell_h, masks)
    return font_cache[cache_key]


def _render_deep_vision_texture(
    frame,
    surface,
    font_cache,
    vision_chars,
    color_mode,
    zoom,
    pan_x,
    pan_y,
    base_font_size,
    boost_params,
    custom_tokens,
    ref_win_w=None,
    vision_cols=DEFAULT_COLS,
    custom_raw="",
):
    """Smooth ultra-deep renderer (>=64x..5000x): progressive reveal of exact high-res emoji & seamless word texture."""
    win_w, win_h = surface.get_size()
    fh, fw = frame.shape[:2]
    grid_ref_w = max(1, int(ref_win_w)) if ref_win_w else win_w
    raw_phrase = custom_raw if custom_raw else ("".join(custom_tokens) if custom_tokens else "")
    ref_cw, ref_ch, world_cols, world_rows, vis_cols, vis_rows, _, is_custom, wide_mode, word_mode = _compute_deep_world_grid(
        grid_ref_w, fw, fh, base_font_size, vision_cols, raw_phrase, zoom=zoom
    )
    hi_word_block = None
    if word_mode:
        eff_base = _vision_font_to_effective_pt(base_font_size)
        v_c = max(40, min(200, int(round(vision_cols or DEFAULT_COLS))))
        c1x = max(12, min(min(320, max(24, grid_ref_w // 2)), int(round(v_c * (6.0 / max(1.0, eff_base))))))
        cw1x = max(2, min(96, int(round(grid_ref_w / max(1, c1x)))))
        ch1x = max(4, int(round(cw1x * 1.45)))
        m_1x = _build_word_strip_slices(raw_phrase, cw1x, ch1x)
        hi_word_block = _get_hi_res_word_block(raw_phrase, int(m_1x.shape[0]), cw1x, ch1x)

    tx0 = (max(0.0, pan_x) / max(1, fw)) * world_cols
    ty0 = (max(0.0, pan_y) / max(1, fh)) * world_rows
    tx1 = tx0 + vis_cols
    ty1 = ty0 + vis_rows

    ix_max = max(0, int(math.ceil(world_cols)) - 1)
    iy_max = max(0, int(math.ceil(world_rows)) - 1)
    ix_start = max(0, int(math.floor(tx0)))
    ix_end = min(ix_max, int(math.floor(tx1 - 1e-9)))
    iy_start = max(0, int(math.floor(ty0)))
    iy_end = min(iy_max, int(math.floor(ty1 - 1e-9)))

    tx_rng = np.arange(ix_start, ix_end + 1, dtype=np.int32)
    ty_rng = np.arange(iy_start, iy_end + 1, dtype=np.int32)
    src_x = np.clip(np.floor(((tx_rng + 0.5) / world_cols) * fw).astype(np.int32), 0, fw - 1)
    src_y = np.clip(np.floor(((ty_rng + 0.5) / world_rows) * fh).astype(np.int32), 0, fh - 1)
    tile_bgr = frame[np.ix_(src_y, src_x)]

    if color_mode:
        b_boost, c_gamma, s_boost = boost_params or (BRIGHTNESS_BOOST, COLOR_GAMMA, SATURATION_BOOST)
        rgb, gray = boost_color_frame(tile_bgr, b_boost, c_gamma, s_boost)
        tile_rgb = rgb.astype(np.float32)
    else:
        raw_gray = cv2.cvtColor(tile_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
        gray = np.clip((raw_gray ** 1.15) * 245.0, 0, 245).astype(np.uint8)
        tile_rgb = np.repeat(gray[:, :, None], 3, axis=2).astype(np.float32)

    if is_custom:
        k_len = int(hi_word_block[0]) if hi_word_block is not None else len(custom_tokens)
        col_pat = (tx_rng % max(1, k_len))[None, :]
        tile_idx = np.broadcast_to(col_pat, (len(ty_rng), len(tx_rng))).copy()
        tile_idx[gray <= 6] = -1
    else:
        max_index = len(vision_chars) - 1
        tile_idx = (gray.astype(np.float32) * (max_index / 255.0)).astype(np.int32)
        tile_idx[tile_idx == 0] = -1

    out_rgb = np.zeros((win_h, win_w, 3), dtype=np.float32)
    tile_w = win_w / max(1e-6, vis_cols)
    tile_h = win_h / max(1e-6, vis_rows)
    reveal_alpha = _compute_emoji_reveal_alpha(zoom)
    sil_fade = 1.0 if reveal_alpha <= 0.75 else max(0.0, 1.0 - (reveal_alpha - 0.75) / 0.25)

    for r_i, ty in enumerate(range(iy_start, iy_end + 1)):
        dy = ((ty - ty0) / vis_rows) * win_h
        iy0 = max(0, int(math.floor(dy)))
        iy1 = min(win_h, int(math.ceil(dy + tile_h)))
        ch_dst = iy1 - iy0
        if ch_dst <= 0:
            continue

        for c_i, tx in enumerate(range(ix_start, ix_end + 1)):
            c_slot = int(tile_idx[r_i, c_i])
            if c_slot < 0:
                continue
            dx = ((tx - tx0) / vis_cols) * win_w
            ix0 = max(0, int(math.floor(dx)))
            ix1 = min(win_w, int(math.ceil(dx + tile_w)))
            cw_dst = ix1 - ix0
            if cw_dst <= 0:
                continue

            if hi_word_block is not None:
                _slices, sl_w, w_th, _bw, hi_block_u8 = hi_word_block
                sx_sc = tile_w / max(1, sl_w)
                sy_sc = tile_h / max(1, w_th)
                m_aff = np.array([[sx_sc, 0.0, (dx - ix0) - sx_sc * (c_slot * sl_w)], [0.0, sy_sc, dy - iy0]], dtype=np.float32)
                interp = cv2.INTER_AREA if sx_sc < 0.95 else cv2.INTER_CUBIC
                w_sil = cv2.warpAffine(hi_block_u8, m_aff, (cw_dst, ch_dst), flags=interp, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                a_s = (w_sil.astype(np.float32) / 255.0)[:, :, None]
                fg_c = tile_rgb[r_i, c_i][None, None, :]
                roi = out_rgb[iy0:iy1, ix0:ix1]
                out_rgb[iy0:iy1, ix0:ix1] = (1.0 - a_s) * roi + a_s * fg_c
                continue

            tok_str = custom_tokens[c_slot] if is_custom else vision_chars[c_slot]
            is_c_tex, sil_u8, col_rgba = _get_hi_res_emoji_sprite(tok_str, wide_mode if is_custom else False, color_mode)
            th, tw = sil_u8.shape
            sx_sc = tile_w / max(1, tw)
            sy_sc = tile_h / max(1, th)
            m_aff = np.array([[sx_sc, 0.0, dx - ix0], [0.0, sy_sc, dy - iy0]], dtype=np.float32)
            interp = cv2.INTER_AREA if sx_sc < 0.95 else cv2.INTER_CUBIC

            roi = out_rgb[iy0:iy1, ix0:ix1]
            tok_rev = reveal_alpha if is_c_tex else 0.0
            tok_sil_w = sil_fade if is_c_tex else 1.0

            if tok_sil_w > 0.004:
                w_sil = cv2.warpAffine(sil_u8, m_aff, (cw_dst, ch_dst), flags=interp, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                a_s = (w_sil.astype(np.float32) * (tok_sil_w / 255.0))[:, :, None]
                fg_c = tile_rgb[r_i, c_i][None, None, :]
                roi = (1.0 - a_s) * roi + a_s * fg_c

            if tok_rev > 0.002:
                w_col = cv2.warpAffine(col_rgba, m_aff, (cw_dst, ch_dst), flags=interp, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
                a_c = (w_col[:, :, 3].astype(np.float32) * (tok_rev / 255.0))[:, :, None]
                e_rgb = w_col[:, :, :3].astype(np.float32)
                roi = (1.0 - a_c) * roi + a_c * e_rgb

            out_rgb[iy0:iy1, ix0:ix1] = roi

    out_u8 = np.clip(out_rgb, 0, 255).astype(np.uint8)
    vision_pg = pygame.image.frombuffer(out_u8.tobytes(), (win_w, win_h), "RGB")
    surface.blit(vision_pg, (0, 0))
    return (fw / max(1.0, zoom)) < 1.0 or (fh / max(1.0, zoom)) < 1.0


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
    view_cache=None,
    custom_chars="",
    direct_eff=None,
    vision_cols=DEFAULT_COLS,
):
    """Render a BGR OpenCV frame as vectorized crisp VISION art (supports custom shapes/words, grid columns & extreme zoom)."""
    win_w, win_h = surface.get_size()
    custom_tokens = parse_custom_glyph_tokens(custom_chars)
    is_custom = len(custom_tokens) > 0
    if zoom >= Z_TEX_RENDER:
        return _render_deep_vision_texture(
            frame,
            surface,
            font_cache,
            vision_chars,
            color_mode,
            zoom,
            pan_x,
            pan_y,
            base_font_size,
            boost_params,
            custom_tokens,
            vision_cols=vision_cols,
            custom_raw=custom_chars,
        )

    active_chars = _normalize_custom_phrase(custom_chars) if is_custom else vision_chars
    if base_cols > 0 and base_rows > 0 and zoom <= 1.001:
        _, cell_w, cell_h, glyph_masks = get_font_for_zoom(zoom, font_cache, active_chars, base_font_size, direct_eff=direct_eff)
        cols = int(base_cols)
        rows = int(base_rows)
    elif base_cols <= 0:
        _, cols, rows, cell_w, cell_h, _, _, _, _ = _compute_vision_grid_spec(
            win_w, win_h, base_font_size, vision_cols, zoom, custom_chars, direct_eff=direct_eff
        )
        _, cell_w, cell_h, glyph_masks = get_font_for_zoom(
            zoom, font_cache, active_chars, base_font_size, direct_eff=direct_eff, cell_wh=(cell_w, cell_h)
        )
    else:
        _, cell_w, cell_h, glyph_masks = get_font_for_zoom(zoom, font_cache, active_chars, base_font_size, direct_eff=direct_eff)
        cols = max(1, win_w // cell_w)
        rows = max(1, win_h // cell_h)

    bkey = (
        id(frame),
        bool(color_mode),
        round(zoom, 6),
        round(pan_x, 6),
        round(pan_y, 6),
        cols,
        rows,
        cell_w,
        cell_h,
        tuple(boost_params) if boost_params else None,
        _normalize_custom_phrase(custom_chars) if is_custom else (),
    )

    cached_base = view_cache.get("vision_base") if view_cache is not None else None
    if cached_base is not None and cached_base["key"] == bkey:
        color_grid = cached_base["color_grid"]
        idx_grid = cached_base["idx_grid"]
        base_img = cached_base["base_img"]
        at_pixel_limit = cached_base["limit"]
    else:
        fh, fw = frame.shape[:2]
        if zoom <= 1.001:
            view = frame
            at_pixel_limit = False
        else:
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

        bg_vec = np.zeros((1, 1, 1, 1, 3), dtype=np.float32)
        if is_custom:
            k_len = max(1, int(glyph_masks.shape[0]))
            col_pattern = (np.arange(cols, dtype=np.int32) % k_len)[None, :]
            idx_grid = np.broadcast_to(col_pattern, (rows, cols)).copy()
            idx_grid[gray <= 6] = -1
            padded_masks = np.concatenate([glyph_masks, np.zeros((1, cell_h, cell_w), dtype=np.uint16)], axis=0)
            lookup_idx = np.where(idx_grid < 0, k_len, idx_grid)
            cell_masks = padded_masks[lookup_idx]

            cell_meta = _CELL_EMOJI_CACHE.get(id(glyph_masks))
            reveal_a = _compute_emoji_reveal_alpha(zoom)
            if cell_meta is not None and cell_meta["has_any"] and reveal_a > 0.001:
                sil_w = 1.0 if reveal_a <= 0.75 else max(0.0, 1.0 - (reveal_a - 0.75) / 0.25)
                padded_is_c = np.concatenate([cell_meta["is_color"], np.array([False])])
                cell_is_c = padded_is_c[lookup_idx]
                eff_mask = np.where(
                    cell_is_c[:, :, None, None, None],
                    cell_masks[:, :, :, :, None].astype(np.float32) * (sil_w / 255.0),
                    cell_masks[:, :, :, :, None].astype(np.float32) / 255.0,
                )
                sil_lit = bg_vec * (1.0 - eff_mask) + color_grid[:, :, None, None, :].astype(np.float32) * eff_mask
                padded_rgba = np.concatenate([cell_meta["rgba"], np.zeros((1, cell_h, cell_w, 4), dtype=np.uint8)], axis=0)
                cell_rgba = padded_rgba[lookup_idx].astype(np.float32)
                e_rgb = cell_rgba[:, :, :, :, :3]
                if not color_mode:
                    el = (0.299 * e_rgb[:, :, :, :, 0] + 0.587 * e_rgb[:, :, :, :, 1] + 0.114 * e_rgb[:, :, :, :, 2])[:, :, :, :, None]
                    e_rgb = np.broadcast_to(el, e_rgb.shape)
                col_a = (cell_rgba[:, :, :, :, 3:4] * (reveal_a / 255.0)) * cell_is_c[:, :, None, None, None]
                lit_f = sil_lit * (1.0 - col_a) + e_rgb * col_a
                base_img = np.clip(np.round(lit_f), 0, 255).transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3).astype(np.uint8)
            else:
                lit = (cell_masks[:, :, :, :, None].astype(np.int32) * color_grid[:, :, None, None, :].astype(np.int32) + 127) // 255
                base_img = np.clip(lit, 0, 255).transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3).astype(np.uint8)
        else:
            max_index = len(vision_chars) - 1
            idx_grid = (gray.astype(np.float32) * (max_index / 255.0)).astype(np.int32)
            cell_masks = glyph_masks[idx_grid]
            lit = (cell_masks[:, :, :, :, None].astype(np.int32) * color_grid[:, :, None, None, :].astype(np.int32) + 127) // 255
            base_img = np.clip(lit, 0, 255).transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3).astype(np.uint8)
        if view_cache is not None:
            view_cache["vision_base"] = {
                "key": bkey,
                "color_grid": color_grid,
                "idx_grid": idx_grid,
                "base_img": base_img,
                "limit": at_pixel_limit,
            }

    out_img = base_img

    surface.fill((0, 0, 0))
    out_w = cols * cell_w
    out_h = rows * cell_h
    vision_pg = pygame.image.frombuffer(out_img.tobytes(), (out_w, out_h), "RGB")
    if base_cols <= 0 and (out_w > win_w or out_h > win_h):
        fit_sc = min(win_w / max(1, out_w), win_h / max(1, out_h))
        dst_w = max(1, int(round(out_w * fit_sc)))
        dst_h = max(1, int(round(out_h * fit_sc)))
        if (dst_w, dst_h) != (out_w, out_h):
            vision_pg = pygame.transform.smoothscale(vision_pg, (dst_w, dst_h))
        ox = max(0, (win_w - dst_w) // 2)
        oy = max(0, (win_h - dst_h) // 2)
    else:
        ox = max(0, (win_w - out_w) // 2)
        oy = max(0, (win_h - out_h) // 2)
    surface.blit(vision_pg, (ox, oy))
    if view_cache is not None:
        final_dw = dst_w if (base_cols <= 0 and (out_w > win_w or out_h > win_h)) else out_w
        final_dh = dst_h if (base_cols <= 0 and (out_w > win_w or out_h > win_h)) else out_h
        view_cache["vision_grid_meta"] = (ox, oy, final_dw, final_dh, cols, rows, idx_grid, active_chars, custom_tokens, is_custom)

    return at_pixel_limit


def render_hq_vision_bgr(proc_bgr, settings, glyph_data, max_cols=None, exact_size=None, custom_chars=None):
    """Thread-safe vectorized NumPy high-quality BGR VISION renderer preserving resolution & custom shapes."""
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

    c_str = custom_chars if custom_chars is not None else getattr(settings, "custom_pixel_chars", "")
    c_tokens = parse_custom_glyph_tokens(c_str)
    if c_tokens and len(glyph_masks) > 0:
        k_len = len(glyph_masks)
        col_pat = (np.arange(cols, dtype=np.int32) % k_len)[None, :]
        idx_grid = np.broadcast_to(col_pat, (rows, cols)).copy()
        idx_grid[gray <= 6] = k_len
        padded_masks = np.concatenate([glyph_masks, np.zeros((1, cell_h, cell_w), dtype=np.uint16)], axis=0)
        cell_masks = padded_masks[idx_grid]
    else:
        max_index = len(VISION_CHARS) - 1
        idx_grid = (gray.astype(np.float32) * (max_index / 255.0)).astype(np.int32)
        cell_masks = glyph_masks[idx_grid]

    lit = (cell_masks[:, :, :, :, None] * color_grid[:, :, None, None, :]) >> 8
    out_rgb = lit.transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3).astype(np.uint8)
    bgr = cv2.cvtColor(out_rgb, cv2.COLOR_RGB2BGR)
    if exact_size is not None and (bgr.shape[1] != ew or bgr.shape[0] != eh):
        canvas = np.zeros((eh, ew, 3), dtype=np.uint8)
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
        self.custom_pixel_chars = DEFAULT_CUSTOM_PIXEL_CHARS
        self.reset_iloveyou()

    def reset_iloveyou(self):
        self.ily_enabled = DEFAULT_ILY_ENABLED
        self.ily_count = DEFAULT_ILY_COUNT
        self.ily_size = DEFAULT_ILY_SIZE
        self.ily_color_mode = DEFAULT_ILY_COLOR_MODE
        self.ily_color = DEFAULT_ILY_COLOR
        self.ily_opacity = DEFAULT_ILY_OPACITY
        self.ily_spacing = DEFAULT_ILY_SPACING
        self.ily_layout = DEFAULT_ILY_LAYOUT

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

    def has_iloveyou_modified(self):
        return any([
            self.ily_enabled != DEFAULT_ILY_ENABLED,
            self.ily_count != DEFAULT_ILY_COUNT,
            self.ily_size != DEFAULT_ILY_SIZE,
            self.ily_color_mode != DEFAULT_ILY_COLOR_MODE,
            self.ily_color != DEFAULT_ILY_COLOR,
            self.ily_opacity != DEFAULT_ILY_OPACITY,
            self.ily_spacing != DEFAULT_ILY_SPACING,
            self.ily_layout != DEFAULT_ILY_LAYOUT,
        ])

    def has_tools_modified(self):
        return any([
            self.vision_mode != DEFAULT_VISION_MODE,
            self.custom_pixel_chars != DEFAULT_CUSTOM_PIXEL_CHARS,
            self.has_iloveyou_modified(),
        ])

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
    """Draw a sharp 4x-supersampled counter-clockwise reset symbol with flush tip chevron."""
    pts = []
    steps = 110
    start_deg = 135.0
    end_deg = -135.0
    for i in range(steps + 1):
        ang = math.radians(start_deg + (end_deg - start_deg) * (i / steps))
        pts.append((c_x + r * math.cos(ang), c_y + r * math.sin(ang)))
    rad = sw / 2.0
    for px, py in pts:
        d.ellipse([px - rad, py - rad, px + rad, py + rad], fill=col)

    end_ang = math.radians(end_deg)
    ex = c_x + r * math.cos(end_ang)
    ey = c_y + r * math.sin(end_ang)
    arm = r * 0.56
    _round_line(d, (ex, ey - arm), (ex, ey), col, sw)
    _round_line(d, (ex + arm, ey), (ex, ey), col, sw)


def _downsample_mono_icon(mask_l, size, color_rgb):
    """Box-downsample a crisp 4x grayscale mask and apply uniform RGB color (zero black fringe / ringing)."""
    m_small = mask_l.resize((size, size), Image.BOX)
    rgba = Image.new("RGBA", (size, size), (*color_rgb[:3], 255))
    rgba.putalpha(m_small)
    return _pil_to_surface(rgba)


def _make_mini_reset_button(size, modified=False, hovered=False):
    """Build a crisp 4x-supersampled circular per-slider reset button without dark fringe ringing."""
    scale = 4
    S = size * scale
    c = S / 2.0
    pad = scale * 1.0
    bw = max(2, int(round(scale * 1.1)))

    if modified:
        fill = (210, 38, 72, 232) if hovered else (122, 24, 52, 210)
        border = (253, 164, 175, 255) if hovered else (244, 63, 94, 245)
        fg = (255, 255, 255) if hovered else (255, 228, 230)
    else:
        fill = (38, 38, 46, 224) if hovered else (24, 24, 30, 210)
        border = (56, 189, 248, 255) if hovered else (255, 255, 255, 56)
        fg = (255, 255, 255) if hovered else (228, 228, 231)

    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([pad, pad, S - pad, S - pad], fill=fill, outline=border, width=bw)
    bg_down = img.resize((size, size), Image.BOX)

    fg_m = Image.new("L", (S, S), 0)
    fd = ImageDraw.Draw(fg_m)
    _draw_reset_vector(fd, c, c, S * 0.25, max(3, int(round(S * 0.082))), 255)
    fg_rgba = Image.new("RGBA", (size, size), (*fg, 255))
    fg_rgba.putalpha(fg_m.resize((size, size), Image.BOX))

    out = Image.alpha_composite(bg_down, fg_rgba)
    return _pil_to_surface(out)


def _make_icon(kind, size, color):
    """Draw clean, modern 4x-supersampled minimalist studio icons with zero haloing."""
    scale = 4
    S = size * scale
    mask = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(mask)
    c = S / 2.0
    sw = max(3, int(round(S * 0.086)))

    if kind == "upload":
        _round_line(d, (c, S * 0.62), (c, S * 0.20), 255, sw)
        _round_line(d, (c, S * 0.20), (S * 0.32, S * 0.38), 255, sw)
        _round_line(d, (c, S * 0.20), (S * 0.68, S * 0.38), 255, sw)
        _round_line(d, (S * 0.19, S * 0.64), (S * 0.19, S * 0.82), 255, sw)
        _round_line(d, (S * 0.19, S * 0.82), (S * 0.81, S * 0.82), 255, sw)
        _round_line(d, (S * 0.81, S * 0.82), (S * 0.81, S * 0.64), 255, sw)

    elif kind == "tools":
        for y_r, x_r in ((0.25, 0.42), (0.50, 0.67), (0.75, 0.33)):
            y = S * y_r
            kx = S * x_r
            kr = S * 0.092
            _round_line(d, (S * 0.17, y), (kx - kr, y), 255, sw)
            _round_line(d, (kx + kr, y), (S * 0.83, y), 255, sw)
            d.ellipse([kx - kr, y - kr, kx + kr, y + kr], fill=0, outline=255, width=sw)

    elif kind == "shape":
        r0 = int(round(S * 0.17))
        r1 = int(round(S * 0.45))
        r2 = int(round(S * 0.55))
        r3 = int(round(S * 0.83))
        rad = max(2, int(round(S * 0.07)))
        for x0, y0, x1, y1, filled in ((r0, r0, r1, r1, False), (r2, r0, r3, r1, True), (r0, r2, r1, r3, False), (r2, r2, r3, r3, False)):
            if filled:
                d.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=255)
            else:
                d.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=255, width=sw)

    elif kind == "analysis":
        _round_line(d, (S * 0.17, S * 0.83), (S * 0.83, S * 0.83), 255, sw)
        bars = ((0.21, 0.48, 0.74), (0.435, 0.21, 0.74), (0.66, 0.35, 0.74))
        bw = S * 0.13
        for bx, top, bot in bars:
            d.rounded_rectangle([S * bx, S * top, S * bx + bw, S * bot], radius=S * 0.04, fill=255)

    elif kind == "changes":
        def star(cx, cy, r_out, r_in):
            pts = []
            for i in range(8):
                a = math.radians(i * 45)
                r = r_out if i % 2 == 0 else r_in
                pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
            d.polygon(pts, fill=255)

        star(S * 0.46, S * 0.54, S * 0.34, S * 0.11)
        star(S * 0.77, S * 0.23, S * 0.14, S * 0.05)

    elif kind == "settings":
        r_out = S * 0.39
        r_base = S * 0.28
        r_in = S * 0.13
        for k in range(8):
            a = math.radians(k * 45)
            p1 = (c + r_base * math.cos(a), c + r_base * math.sin(a))
            p2 = (c + r_out * math.cos(a), c + r_out * math.sin(a))
            _round_line(d, p1, p2, 255, int(round(sw * 1.25)))
        d.ellipse([c - r_base, c - r_base, c + r_base, c + r_base], fill=0, outline=255, width=sw)
        d.ellipse([c - r_in, c - r_in, c + r_in, c + r_in], fill=0, outline=255, width=sw)

    elif kind == "reset":
        _draw_reset_vector(d, c, c, S * 0.31, max(3, int(round(S * 0.088))), 255)

    elif kind == "rotate":
        pts = []
        r = S * 0.31
        start_deg = 45.0
        end_deg = 315.0  # Clockwise arc ending cleanly at 1:30 (-45 deg)
        steps = 110
        for i in range(steps + 1):
            ang = math.radians(start_deg + (end_deg - start_deg) * (i / steps))
            pts.append((c + r * math.cos(ang), c + r * math.sin(ang)))
        rad = sw / 2.0
        for px, py in pts:
            d.ellipse([px - rad, py - rad, px + rad, py + rad], fill=255)
        end_ang = math.radians(-45.0)
        ex = c + r * math.cos(end_ang)
        ey = c + r * math.sin(end_ang)
        arm = r * 0.56
        _round_line(d, (ex, ey - arm), (ex, ey), 255, sw)
        _round_line(d, (ex - arm, ey), (ex, ey), 255, sw)

    elif kind == "save":
        _round_line(d, (c, S * 0.17), (c, S * 0.60), 255, sw)
        _round_line(d, (c, S * 0.60), (S * 0.32, S * 0.42), 255, sw)
        _round_line(d, (c, S * 0.60), (S * 0.68, S * 0.42), 255, sw)
        _round_line(d, (S * 0.19, S * 0.66), (S * 0.19, S * 0.83), 255, sw)
        _round_line(d, (S * 0.19, S * 0.83), (S * 0.81, S * 0.83), 255, sw)
        _round_line(d, (S * 0.81, S * 0.83), (S * 0.81, S * 0.66), 255, sw)

    elif kind == "trash":
        _round_line(d, (S * 0.19, S * 0.29), (S * 0.81, S * 0.29), 255, sw)
        d.rounded_rectangle([S * 0.38, S * 0.17, S * 0.62, S * 0.29], radius=S * 0.03, outline=255, width=max(2, sw - 1))
        d.rounded_rectangle([S * 0.27, S * 0.29, S * 0.73, S * 0.83], radius=S * 0.07, outline=255, width=sw)
        _round_line(d, (S * 0.43, S * 0.44), (S * 0.43, S * 0.69), 255, max(2, sw - 1))
        _round_line(d, (S * 0.57, S * 0.44), (S * 0.57, S * 0.69), 255, max(2, sw - 1))

    elif kind == "pause":
        d.rounded_rectangle([S * 0.25, S * 0.19, S * 0.42, S * 0.81], radius=S * 0.06, fill=255)
        d.rounded_rectangle([S * 0.58, S * 0.19, S * 0.75, S * 0.81], radius=S * 0.06, fill=255)

    elif kind == "play":
        d.polygon([(S * 0.28, S * 0.18), (S * 0.82, S * 0.50), (S * 0.28, S * 0.82)], fill=255)

    elif kind == "maximize":
        m0, m1, arm = S * 0.19, S * 0.81, S * 0.22
        for x0, y0, dx, dy in ((m0, m0, 1, 1), (m1, m0, -1, 1), (m0, m1, 1, -1), (m1, m1, -1, -1)):
            _round_line(d, (x0, y0), (x0 + dx * arm, y0), 255, sw)
            _round_line(d, (x0, y0), (x0, y0 + dy * arm), 255, sw)

    elif kind == "restore":
        m0, m1, off = S * 0.18, S * 0.82, S * 0.21
        for px, py, dx, dy in ((m0 + off, m0 + off, -1, -1), (m1 - off, m0 + off, 1, -1), (m0 + off, m1 - off, -1, 1), (m1 - off, m1 - off, 1, 1)):
            _round_line(d, (px, py), (px + dx * S * 0.18, py), 255, sw)
            _round_line(d, (px, py), (px, py + dy * S * 0.18), 255, sw)

    elif kind == "heart":
        pts = [
            (S * 0.50, S * 0.82), (S * 0.20, S * 0.54), (S * 0.19, S * 0.34),
            (S * 0.32, S * 0.21), (S * 0.45, S * 0.26), (S * 0.50, S * 0.34),
            (S * 0.55, S * 0.26), (S * 0.68, S * 0.21), (S * 0.81, S * 0.34),
            (S * 0.80, S * 0.54), (S * 0.50, S * 0.82),
        ]
        for idx_p in range(len(pts) - 1):
            _round_line(d, pts[idx_p], pts[idx_p + 1], 255, sw)

    return _downsample_mono_icon(mask, size, color)


def render_mixed_ui_surface(text_str, font_size, color):
    """Render mixed letters, symbols, and emojis into a crisp RGBA Pygame surface without tofu boxes."""
    tokens = parse_custom_glyph_tokens(text_str)
    if not tokens:
        return pygame.Surface((1, font_size + 4), pygame.SRCALPHA)
    parts = []
    total_w = 0
    max_h = font_size + 8
    for tok in tokens:
        fn, fobj, draw_tok = _pick_font_for_token(tok, font_size)
        kw = {"embedded_color": True} if fn == "seguiemj.ttf" else {}
        try:
            bbox = fobj.getbbox(draw_tok)
            w = max(2, int(math.ceil(fobj.getlength(draw_tok))))
        except Exception:
            bbox = (0, 0, font_size, font_size)
            w = font_size
        h = max(max_h, (bbox[3] - bbox[1]) + 6)
        im = Image.new("RGBA", (w + 4, h), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im)
        try:
            dr.text((2, h // 2), draw_tok, font=fobj, fill=(*color, 255), anchor="lm", **kw)
        except Exception:
            dr.text((2, 2), draw_tok, font=fobj, fill=(*color, 255), **kw)
        parts.append((im, w))
        total_w += w
        max_h = max(max_h, h)
    canvas = Image.new("RGBA", (max(1, total_w + 4), max_h), (0, 0, 0, 0))
    cx = 1
    for im, w in parts:
        canvas.alpha_composite(im, (cx, (max_h - im.height) // 2))
        cx += w
    return _pil_to_surface(canvas)


def _get_clipboard_text():
    try:
        r = tk.Tk()
        r.withdraw()
        txt = r.clipboard_get()
        r.destroy()
        return str(txt)
    except Exception:
        return ""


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
    """Build a pure pitch-black studio backdrop with subtle neutral center depth."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = x / max(1, w)
    yn = y / max(1, h)
    canvas = np.zeros((h, w, 3), dtype=np.float32)
    g = np.exp(-(((xn - 0.50) * 1.35) ** 2 + ((yn - 0.45) * 1.45) ** 2) * 3.2)
    canvas += g[:, :, None] * 14.0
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
        for name in ("upload", "tools", "analysis", "changes", "settings", "reset", "rotate", "save", "trash", "pause", "play", "maximize", "restore", "shape"):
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
        bg, border, fg = (16, 16, 20, 140), (255, 255, 255, 18), COL_TEXT_DIM
    elif variant == "primary":
        bg = (56, 189, 248, 224) if hovered else (2, 132, 199, 220)
        border = (186, 230, 253, 195) if hovered else (56, 189, 248, 165)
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
        bg = (225, 29, 72, 148) if hovered else (159, 18, 57, 88)
        border = (253, 164, 175, 195) if hovered else (244, 63, 94, 140)
        fg = (255, 255, 255) if hovered else (255, 228, 230)
    elif variant == "active":
        bg = (255, 255, 255, 28)
        border = (255, 255, 255, 88)
        fg = (255, 255, 255)
    else:
        bg = (34, 34, 42, 210) if hovered else (22, 22, 28, 196)
        border = (255, 255, 255, 92) if hovered else (255, 255, 255, 36)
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


def draw_toggle_row(screen, ui, rect, label, checked, hovered=False, icon_name=None):
    if checked:
        bg = (14, 165, 233, 40)
        border = (56, 189, 248, 138)
    else:
        bg = (34, 34, 42, 198) if hovered else (20, 20, 25, 186)
        border = (255, 255, 255, 68) if hovered else (255, 255, 255, 32)
    ui.glass_rect(screen, rect, 8, bg, border, 1)

    lx = rect.x + 11
    if icon_name:
        ic = ui.icon(icon_name, COL_ACCENT_HOVER)
        screen.blit(ic, (lx, rect.centery - ic.get_height() // 2))
        lx += ic.get_width() + 7
    lbl = ui.text(label, "body", COL_TEXT if checked else COL_TEXT_MUTED)
    screen.blit(lbl, (lx, rect.centery - lbl.get_height() // 2))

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
    ui.glass_rect(screen, rect, 9, (4, 4, 6, 210), (255, 255, 255, 34), 1)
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


def render_workspace_media(
    screen, ui, workspace_rect, raw_bgr, proc_bgr, settings,
    zoom, pan_x, pan_y, vision_surf, vision_font_cache, vision_dirty,
    view_cache=None, fast_mode=False, maximized=False,
):
    """Render processed image/video (or VISION Engine with custom shapes) cleanly."""
    fh, fw = proc_bgr.shape[:2]
    target_box = workspace_rect if maximized else workspace_rect.inflate(-28, -28)
    base_fit = compute_fit_rect(fw, fh, target_box)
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

    if settings.vision_mode:
        if vision_surf is None or vision_surf.get_size() != fit_rect.size:
            vision_surf = pygame.Surface(fit_rect.size)
            vision_dirty = True
        if vision_dirty or True:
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
                view_cache=view_cache,
                custom_chars=settings.custom_pixel_chars,
                vision_cols=settings.vision_cols,
            )
        active_surface = vision_surf
    else:
        cache_key = (id(proc_bgr), round(zoom, 6), round(pan_x, 6), round(pan_y, 6), fit_rect.size, fast_mode)
        if view_cache is not None and view_cache.get("key") == cache_key:
            proc_surf = view_cache["surf"]
            at_pixel_limit = view_cache["limit"]
        else:
            if zoom <= 1.001:
                view_proc = proc_bgr
                proc_surf = bgr_to_surface(view_proc, fit_rect.size, fast=fast_mode)
            else:
                vw = fw / zoom
                vh = fh / zoom
                at_pixel_limit = vw < 1.0 or vh < 1.0
                if vw < max(4.0, fit_rect.w / 6.0):
                    dw, dh = fit_rect.size
                    px_f = np.arange(dw, dtype=np.float64) + 0.5
                    py_f = np.arange(dh, dtype=np.float64) + 0.5
                    sx0 = max(0.0, pan_x)
                    sy0 = max(0.0, pan_y)
                    ix = np.clip(np.floor(sx0 + (px_f / max(1, dw)) * vw).astype(np.int32), 0, fw - 1)
                    iy = np.clip(np.floor(sy0 + (py_f / max(1, dh)) * vh).astype(np.int32), 0, fh - 1)
                    rgb_out = cv2.cvtColor(proc_bgr[np.ix_(iy, ix)], cv2.COLOR_BGR2RGB).astype(np.int32)
                    if (dw / max(1e-6, vw)) >= 6.0:
                        er = np.zeros(dw, dtype=bool); er[:-1] = ix[:-1] != ix[1:]
                        eb = np.zeros(dh, dtype=bool); eb[:-1] = iy[:-1] != iy[1:]
                        bm = er[None, :] | eb[:, None]
                        rgb_out = np.where(bm[:, :, None], (rgb_out.astype(np.float32) * 0.86).astype(np.int32), rgb_out)
                    proc_surf = pygame.image.frombuffer(np.clip(rgb_out, 0, 255).astype(np.uint8).tobytes(), (dw, dh), "RGB")
                else:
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

    screen.blit(active_surface, fit_rect.topleft)

    if settings.ily_enabled:
        ily_key = (
            id(proc_bgr), fit_rect.size, round(zoom, 6), round(pan_x, 6), round(pan_y, 6),
            settings.ily_count, settings.ily_size, settings.ily_color_mode, settings.ily_color,
            settings.ily_opacity, settings.ily_spacing, settings.ily_layout, settings.grayscale,
        )
        cached_ily = view_cache.get("ily_cache") if view_cache is not None else None
        if cached_ily is not None and cached_ily["key"] == ily_key:
            ily_surf = cached_ily["surf"]
            ily_visible = cached_ily["visible"]
        else:
            ov_pil, ily_visible = render_ily_pil_overlay(fit_rect.w, fit_rect.h, proc_bgr, settings, zoom, pan_x, pan_y)
            ily_surf = _pil_to_surface(ov_pil)
            if view_cache is not None:
                view_cache["ily_cache"] = {"key": ily_key, "surf": ily_surf, "visible": ily_visible}
        screen.blit(ily_surf, fit_rect.topleft)
    elif view_cache is not None:
        view_cache["ily_visible"] = []

    if settings.ily_enabled and view_cache is not None:
        view_cache["ily_visible"] = ily_visible

    if view_cache is not None:
        view_cache["active_surface"] = active_surface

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
    is_maximized = False
    media_path = None
    is_image = True
    is_paused = False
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
    shape_input_text = ""
    shape_input_focused = False
    tools_scroll_y = 0
    tools_max_scroll = 0
    tools_panel_body = pygame.Rect(0, 0, 0, 0)

    # Zoom / pan & ZIP Hover Trail state
    hover_trail = []
    hover_inside = False
    last_trail_pos = (-9999, -9999)
    last_trail_t = -999.0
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
    export_cancel_event = threading.Event()
    held_zoom_dir = 0
    held_zoom_start_t = 0.0
    held_zoom_last_t = 0.0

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
        "vision_font": ("vision_font_size", -10.0, 18.0, True),
        "bright_boost": ("brightness_boost", 0.6, 2.0, False),
        "gamma": ("color_gamma", 0.4, 1.4, False),
        "sat_boost": ("saturation_boost", 0.4, 1.8, False),
        "ily_count": ("ily_count", 1.0, 117.0, True),
        "ily_size": ("ily_size", 6.0, 32.0, True),
        "ily_opacity": ("ily_opacity", 10.0, 100.0, True),
        "ily_spacing": ("ily_spacing", 2.0, 36.0, True),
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
        nonlocal media_path, cap, prefetcher, raw_frame, preview_proxy, proc_frame, analysis_data, screen_mode, status_msg, is_paused, is_maximized, shape_input_text, shape_input_focused, tools_scroll_y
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
        is_maximized = False
        shape_input_text = ""
        shape_input_focused = False
        try:
            pygame.key.stop_text_input()
        except Exception:
            pass
        tools_scroll_y = 0
        video_anim_time = 0.0
        hover_trail.clear()
        hover_inside = False
        view_cache.clear()
        upload_preview_cache.clear()
        reset_zoom()
        screen_mode = "upload"
        status_msg = "File removed — upload a new image or video"

    def load_uploaded_file(path, enter_workspace=False):
        nonlocal media_path, is_image, is_paused, is_maximized, shape_input_text, shape_input_focused, tools_scroll_y, cap, prefetcher, fps, total_frames, current_frame_idx, raw_frame, preview_proxy, screen_mode, status_msg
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
        is_maximized = False
        shape_input_text = ""
        shape_input_focused = False
        try:
            pygame.key.stop_text_input()
        except Exception:
            pass
        tools_scroll_y = 0
        current_frame_idx = 0
        video_anim_time = 0.0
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
            eff_pt = _vision_font_to_effective_pt(snap.vision_font_size)
            target_cols = max(snap.vision_cols, min(340, ew // max(4, int(round(eff_pt)))))
            est_cw = max(4, ew // max(1, target_cols))
            hq_font_pt = max(6, min(34, int(round(est_cw / 0.62))))
            hq_tokens = parse_custom_glyph_tokens(snap.custom_pixel_chars)
            hq_chars = tuple(hq_tokens) if hq_tokens else VISION_CHARS
            hq_glyph_data = get_font_for_zoom(1.0, vision_font_cache, hq_chars, hq_font_pt)

        ffmpeg_exe = _find_ffmpeg_exe()
        export_cancel_event.clear()

        def worker():
            nonlocal bg_busy, bg_progress, status_msg
            proc_ff = None
            vcap = None
            writer = None
            cancelled_by_user = False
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
                        if export_cancel_event.is_set():
                            cancelled_by_user = True
                            break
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
                                if export_cancel_event.is_set():
                                    cancelled_by_user = True
                                    break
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
                            if cancelled_by_user:
                                proc_ff.kill()
                            else:
                                proc_ff.stdin.close()
                        except BrokenPipeError:
                            pass
                        err_bytes = proc_ff.stderr.read() if (proc_ff.stderr and not cancelled_by_user) else b""
                        rc = proc_ff.wait()
                        proc_ff = None
                        if cancelled_by_user:
                            break
                        if rc == 0 and os.path.exists(out_path) and os.path.getsize(out_path) > 512:
                            exported_ok = True
                            break
                        last_err = err_bytes.decode("utf-8", errors="replace").strip()
                    if not cancelled_by_user and not exported_ok:
                        raise RuntimeError(last_err or "FFmpeg H.264/AAC MP4 encoding failed.")
                else:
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
                        if export_cancel_event.is_set():
                            cancelled_by_user = True
                            break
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
                    writer = None

                if cancelled_by_user or export_cancel_event.is_set():
                    try:
                        if os.path.exists(out_path):
                            os.remove(out_path)
                    except OSError:
                        pass
                    with bg_lock:
                        status_msg = "VIDEO EXPORT CANCELLED"
                    set_error("Export cancelled — partial file discarded.", is_err=False)
                else:
                    with bg_lock:
                        bg_progress = 1.0
                        status_msg = f"SAVED HQ MP4 ({out_w}x{out_h}): {os.path.basename(out_path).upper()}"
                    set_error(f"MP4 Export Complete: {os.path.basename(out_path)}", is_err=False)
            except Exception as exc:
                try:
                    if os.path.exists(out_path):
                        os.remove(out_path)
                except OSError:
                    pass
                set_error(f"MP4 Export Failed: {exc}", is_err=True)
            finally:
                if proc_ff is not None and proc_ff.poll() is None:
                    proc_ff.kill()
                if writer is not None:
                    try:
                        writer.release()
                    except Exception:
                        pass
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
        if raw_frame is None or not is_image:
            return
        base = os.path.splitext(os.path.basename(media_path or "jeetu_vision"))[0]
        init_dir = os.path.dirname(media_path) if media_path else os.getcwd()
        out_path = choose_save_path(f"{base}_HQ.png", is_image=True, initial_dir=init_dir)
        if not out_path:
            return
        try:
            proc_full = apply_image_processing(raw_frame, settings)
            fh, fw = proc_full.shape[:2]
            target_max = min(3840, max(fw, fh, 1920 if settings.vision_mode else 2560))
            sc = target_max / max(1, fw, fh)
            ew = max(8, int(round(fw * sc)))
            eh = max(8, int(round(fh * sc)))

            if current_zoom <= 1.001:
                if settings.vision_mode:
                    hq_tokens = parse_custom_glyph_tokens(settings.custom_pixel_chars)
                    hq_chars = _normalize_custom_phrase(settings.custom_pixel_chars) if hq_tokens else VISION_CHARS
                    _, hq_cols, _hq_rows, hq_cw, hq_ch, _, _, _, _ = _compute_vision_grid_spec(
                        ew, eh, settings.vision_font_size, settings.vision_cols, 1.0, settings.custom_pixel_chars
                    )
                    glyph_data = get_font_for_zoom(1.0, vision_font_cache, hq_chars, settings.vision_font_size, cell_wh=(hq_cw, hq_ch))
                    export_bgr = render_hq_vision_bgr(proc_full, settings, glyph_data, exact_size=(ew, eh))
                else:
                    export_bgr = proc_full
            elif settings.vision_mode and current_zoom >= Z_TEX_RENDER:
                ref_w = last_fit_rect.w if last_fit_rect.w > 16 else max(320, int(round(ew * 0.45)))
                exp_surf = pygame.Surface((ew, eh))
                custom_toks = parse_custom_glyph_tokens(settings.custom_pixel_chars)
                _render_deep_vision_texture(
                    proc_full, exp_surf, vision_font_cache, VISION_CHARS,
                    not settings.grayscale, current_zoom, current_pan_x, current_pan_y,
                    settings.vision_font_size,
                    (settings.brightness_boost, settings.color_gamma, settings.saturation_boost),
                    custom_toks, ref_win_w=ref_w, vision_cols=settings.vision_cols, custom_raw=settings.custom_pixel_chars,
                )
                rgb_arr = pygame.surfarray.array3d(exp_surf).transpose(1, 0, 2)
                export_bgr = cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2BGR)
            elif settings.vision_mode:
                vw = max(1e-4, fw / max(1.0, current_zoom))
                vh = max(1e-4, fh / max(1.0, current_zoom))
                x1 = max(0, min(fw - 1, int(round(current_pan_x))))
                y1 = max(0, min(fh - 1, int(round(current_pan_y))))
                x2 = min(fw, max(x1 + 1, int(round(current_pan_x + vw))))
                y2 = min(fh, max(y1 + 1, int(round(current_pan_y + vh))))
                crop_bgr = proc_full[y1:y2, x1:x2]
                ref_w = last_fit_rect.w if last_fit_rect.w > 16 else max(320, int(round(ew * 0.45)))
                ref_h = last_fit_rect.h if last_fit_rect.h > 16 else max(100, int(round(ref_w * (eh / max(1, ew)))))
                _, z_cols, _z_rows, _z_cw, _z_ch, _, _, has_wide, word_mode = _compute_vision_grid_spec(
                    ref_w, ref_h, settings.vision_font_size, settings.vision_cols, current_zoom, settings.custom_pixel_chars
                )
                exp_cw = max(2, min(192, int(round(ew / max(1, z_cols)))))
                exp_ch = exp_cw if has_wide else max(4 if word_mode else 2, int(round(exp_cw * 1.45)))
                exp_cols = max(4, z_cols)
                exp_rows = max(4, int(round(exp_cols * (eh / max(1, ew)) * (exp_cw / max(1, exp_ch)))))
                hq_toks = parse_custom_glyph_tokens(settings.custom_pixel_chars)
                hq_ch_in = _normalize_custom_phrase(settings.custom_pixel_chars) if hq_toks else VISION_CHARS
                exp_glyph = get_font_for_zoom(1.0, vision_font_cache, hq_ch_in, settings.vision_font_size, cell_wh=(exp_cw, exp_ch))
                exp_bgr_raw = render_hq_vision_bgr(crop_bgr, settings, exp_glyph, exact_size=(exp_cols * exp_cw, exp_rows * exp_ch))
                export_bgr = cv2.resize(exp_bgr_raw, (ew, eh), interpolation=cv2.INTER_AREA if (exp_bgr_raw.shape[1] >= ew and exp_bgr_raw.shape[0] >= eh) else cv2.INTER_CUBIC)
            else:
                vw = fw / max(1.0, current_zoom)
                vh = fh / max(1.0, current_zoom)
                if vw < max(4.0, ew / 6.0):
                    px_f = np.arange(ew, dtype=np.float64) + 0.5
                    py_f = np.arange(eh, dtype=np.float64) + 0.5
                    sx0 = max(0.0, current_pan_x)
                    sy0 = max(0.0, current_pan_y)
                    ix = np.clip(np.floor(sx0 + (px_f / max(1, ew)) * vw).astype(np.int32), 0, fw - 1)
                    iy = np.clip(np.floor(sy0 + (py_f / max(1, eh)) * vh).astype(np.int32), 0, fh - 1)
                    bgr_out = proc_full[np.ix_(iy, ix)].astype(np.float32)
                    if (ew / max(1e-6, vw)) >= 6.0:
                        er = np.zeros(ew, dtype=bool); er[:-1] = ix[:-1] != ix[1:]
                        eb = np.zeros(eh, dtype=bool); eb[:-1] = iy[:-1] != iy[1:]
                        bm = er[None, :] | eb[:, None]
                        bgr_out[bm] *= 0.86
                    export_bgr = np.clip(bgr_out, 0, 255).astype(np.uint8)
                else:
                    x1 = max(0, min(fw - 1, int(round(current_pan_x))))
                    y1 = max(0, min(fh - 1, int(round(current_pan_y))))
                    x2 = min(fw, max(x1 + 1, int(round(current_pan_x + vw))))
                    y2 = min(fh, max(y1 + 1, int(round(current_pan_y + vh))))
                    crop_bgr = proc_full[y1:y2, x1:x2]
                    interp_z = cv2.INTER_AREA if (crop_bgr.shape[1] > ew or crop_bgr.shape[0] > eh) else cv2.INTER_LANCZOS4
                    export_bgr = cv2.resize(crop_bgr, (ew, eh), interpolation=interp_z)

            if settings.ily_enabled:
                export_bgr = composite_ily_onto_bgr(export_bgr, settings, 1.0, 0.0, 0.0)

            ext = os.path.splitext(out_path)[1].lower()
            if ext in (".jpg", ".jpeg"):
                ok = cv2.imwrite(out_path, export_bgr, [cv2.IMWRITE_JPEG_QUALITY, 98])
            elif ext == ".webp":
                ok = cv2.imwrite(out_path, export_bgr, [cv2.IMWRITE_WEBP_QUALITY, 98])
            else:
                ok = cv2.imwrite(out_path, export_bgr, [cv2.IMWRITE_PNG_COMPRESSION, 1])
            if not ok:
                raise IOError("Failed to write output image.")
            status_msg = f"SAVED HQ IMAGE ({export_bgr.shape[1]}x{export_bgr.shape[0]}): {os.path.basename(out_path).upper()}"
        except Exception as exc:
            set_error(f"Save failed: {exc}")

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

    def set_zoom_centered(new_zoom, immediate=False):
        nonlocal current_zoom, target_zoom, current_pan_x, current_pan_y, target_pan_x, target_pan_y, vision_dirty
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
        if immediate:
            current_zoom = target_zoom
            current_pan_x = target_pan_x
            current_pan_y = target_pan_y
        vision_dirty = True

    def step_zoom_exact_pct(delta_pct):
        if proc_frame is None:
            return
        cur_pct = int(round(target_zoom * 100.0))
        next_z = max(MIN_ZOOM, min(MAX_ZOOM, (cur_pct + delta_pct) / 100.0))
        set_zoom_centered(next_z, immediate=True)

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
            settings.vision_font_size = int(round(-10 + t * 28))
        elif key == "bright_boost":
            settings.brightness_boost = 0.6 + t * 1.4
        elif key == "gamma":
            settings.color_gamma = 0.4 + t * 1.0
        elif key == "sat_boost":
            settings.saturation_boost = 0.4 + t * 1.4
        elif key == "ily_count":
            settings.ily_count = int(round(1 + t * 116))
        elif key == "ily_size":
            settings.ily_size = int(round(6 + t * 26))
        elif key == "ily_opacity":
            settings.ily_opacity = int(round(10 + t * 90))
        elif key == "ily_spacing":
            settings.ily_spacing = int(round(2 + t * 34))
        if key in ("vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost", "ily_count", "ily_size", "ily_opacity", "ily_spacing"):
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
        elif key in ("vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost", "ily_count", "ily_size", "ily_opacity", "ily_spacing"):
            view_cache.clear()
            vision_dirty = True
            status_msg = f"Reset {key.replace('_', ' ')} to default"
        else:
            reprocess_current(use_proxy=False)
            status_msg = f"Reset {key.replace('_', ' ')} to default"

    def apply_custom_pixel_shape(raw_text):
        nonlocal shape_input_text, status_msg, vision_dirty
        prev_had_emoji = any(_is_emoji_token(t) for t in parse_custom_glyph_tokens(settings.custom_pixel_chars))
        toks = parse_custom_glyph_tokens(raw_text)
        phrase = _normalize_custom_phrase(raw_text)
        need_reproc = False
        if toks and phrase:
            has_em = any(_is_emoji_token(t) for t in toks)
            settings.custom_pixel_chars = "".join(toks) if has_em else phrase
            settings.vision_mode = True
            if has_em:
                settings.vision_font_size = EMOJI_FONT_SIZE
                settings.brightness = EMOJI_AUTO_BRIGHTNESS
                slider_visual.pop("brightness", None)
                need_reproc = True
                status_msg = f"CUSTOM PIXEL SHAPE ({EMOJI_FONT_SIZE}PT EMOJI, BRI -20): {settings.custom_pixel_chars}"
            else:
                settings.vision_font_size = FONT_SIZE
                if prev_had_emoji and abs(settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01:
                    settings.brightness = DEFAULT_BRIGHTNESS
                    slider_visual.pop("brightness", None)
                    need_reproc = True
                status_msg = f"CUSTOM PIXEL SHAPE ({FONT_SIZE}PT): {settings.custom_pixel_chars}"
        else:
            settings.custom_pixel_chars = DEFAULT_CUSTOM_PIXEL_CHARS
            shape_input_text = ""
            if prev_had_emoji:
                settings.vision_font_size = FONT_SIZE
                if abs(settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01:
                    settings.brightness = DEFAULT_BRIGHTNESS
                    slider_visual.pop("brightness", None)
                    need_reproc = True
            status_msg = "CUSTOM PIXEL SHAPE RESTORED TO DEFAULT"
        slider_visual.pop("vision_font", None)
        if need_reproc:
            reprocess_current(use_proxy=False)
        else:
            view_cache.clear()
            vision_dirty = True

    # Optional CLI argument auto-opens workspace
    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        load_uploaded_file(sys.argv[1], enter_workspace=True)

    clock = pygame.time.Clock()
    running = True
    last_pointer_pos = (0, 0)

    while running:
        win_w, win_h = screen.get_size()
        raw_mpos = pygame.mouse.get_pos()
        mouse_pos = last_pointer_pos if (raw_mpos == (0, 0) and last_pointer_pos != (0, 0)) else raw_mpos
        pending_slider_x = None

        # ---------------------------------------------------------------
        # Event Handling
        # ---------------------------------------------------------------
        for event in pygame.event.get():
            if hasattr(event, "pos"):
                last_pointer_pos = event.pos
                mouse_pos = event.pos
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
                if (not is_maximized) and active_tab == "tools" and tools_panel_body.collidepoint(mouse_pos) and tools_max_scroll > 0:
                    tools_scroll_y = max(0, min(tools_max_scroll, tools_scroll_y - event.y * 40))
                else:
                    ws_rect = clickable_rects.get("workspace")
                    if ws_rect and ws_rect.collidepoint(mouse_pos) and event.y != 0:
                        apply_zoom_at(ZOOM_STEP ** event.y, mouse_pos[0], mouse_pos[1])
            elif event.type == pygame.TEXTINPUT and screen_mode == "workspace" and shape_input_focused:
                if len(shape_input_text) < 48:
                    shape_input_text += event.text
            elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                if shape_input_focused and not (clickable_rects.get("inp_custom_shape") and clickable_rects["inp_custom_shape"].collidepoint(event.pos)):
                    shape_input_focused = False
                    try:
                        pygame.key.stop_text_input()
                    except Exception:
                        pass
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
                        is_maximized = False
                        reset_zoom()
                        reprocess_current()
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
                    if clickable_rects.get("btn_maximize") and clickable_rects["btn_maximize"].collidepoint(event.pos):
                        is_maximized = not is_maximized
                        status_msg = "Maximized View (Borderless)" if is_maximized else "Restored Workspace"
                        vision_dirty = True
                    elif hit_mini_reset:
                        active_slider = None
                        last_slider_x = None
                        reset_single_slider(hit_mini_reset)
                    elif hit_slider:
                        active_slider = hit_slider
                        pending_slider_x = event.pos[0]
                        last_slider_x = event.pos[0]
                    elif clickable_rects.get("inp_custom_shape") and clickable_rects["inp_custom_shape"].collidepoint(event.pos):
                        shape_input_focused = True
                        try:
                            pygame.key.start_text_input()
                        except Exception:
                            pass
                    elif clickable_rects.get("btn_apply_shape") and clickable_rects["btn_apply_shape"].collidepoint(event.pos):
                        apply_custom_pixel_shape(shape_input_text)
                    elif clickable_rects.get("btn_reset_shape") and clickable_rects["btn_reset_shape"].collidepoint(event.pos):
                        prev_had_emoji = any(_is_emoji_token(t) for t in parse_custom_glyph_tokens(settings.custom_pixel_chars))
                        settings.custom_pixel_chars = DEFAULT_CUSTOM_PIXEL_CHARS
                        shape_input_text = ""
                        need_reproc_rst = False
                        if prev_had_emoji:
                            settings.vision_font_size = FONT_SIZE
                            slider_visual.pop("vision_font", None)
                            if abs(settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01:
                                settings.brightness = DEFAULT_BRIGHTNESS
                                slider_visual.pop("brightness", None)
                                need_reproc_rst = True
                        if need_reproc_rst:
                            reprocess_current(use_proxy=False)
                        else:
                            view_cache.clear()
                            vision_dirty = True
                        status_msg = "CUSTOM PIXEL SHAPE RESTORED TO DEFAULT"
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
                        shape_input_text = ""
                        shape_input_focused = False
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
                        prev_had_emoji = any(_is_emoji_token(t) for t in parse_custom_glyph_tokens(settings.custom_pixel_chars))
                        settings.reset_tools()
                        need_reproc_t = False
                        if prev_had_emoji:
                            settings.vision_font_size = FONT_SIZE
                            if abs(settings.brightness - EMOJI_AUTO_BRIGHTNESS) < 0.01:
                                settings.brightness = DEFAULT_BRIGHTNESS
                                need_reproc_t = True
                        shape_input_text = ""
                        shape_input_focused = False
                        slider_visual.clear()
                        if need_reproc_t:
                            reprocess_current(use_proxy=False)
                        else:
                            view_cache.clear()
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
                        if settings.vision_mode and not any(_is_emoji_token(t) for t in parse_custom_glyph_tokens(settings.custom_pixel_chars)):
                            settings.vision_font_size = FONT_SIZE
                            slider_visual.pop("vision_font", None)
                        view_cache.clear()
                        vision_dirty = True
                    elif clickable_rects.get("tog_ily") and clickable_rects["tog_ily"].collidepoint(event.pos):
                        settings.ily_enabled = not settings.ily_enabled
                        view_cache.clear()
                        status_msg = f"I Love You – {settings.ily_count} Languages {'Enabled' if settings.ily_enabled else 'Disabled'}"
                    elif clickable_rects.get("btn_ily_color_photo") and clickable_rects["btn_ily_color_photo"].collidepoint(event.pos):
                        settings.ily_color_mode = "photo"
                        settings.ily_enabled = True
                        view_cache.clear()
                        status_msg = "I Love You Color: Photo Match"
                    elif clickable_rects.get("btn_ily_color_pick") and clickable_rects["btn_ily_color_pick"].collidepoint(event.pos):
                        r_tk = tk.Tk()
                        r_tk.withdraw()
                        r_tk.attributes("-topmost", True)
                        picked_c = colorchooser.askcolor(color=settings.ily_color, title="Pick I Love You Text Color")
                        r_tk.destroy()
                        if picked_c and picked_c[0]:
                            settings.ily_color_mode = "custom"
                            settings.ily_color = (int(picked_c[0][0]), int(picked_c[0][1]), int(picked_c[0][2]))
                            settings.ily_enabled = True
                            view_cache.clear()
                            status_msg = f"I Love You Color: #{settings.ily_color[0]:02X}{settings.ily_color[1]:02X}{settings.ily_color[2]:02X}"
                    elif clickable_rects.get("btn_reset_ily") and clickable_rects["btn_reset_ily"].collidepoint(event.pos):
                        settings.reset_iloveyou()
                        for k in ("ily_count", "ily_size", "ily_opacity", "ily_spacing"):
                            slider_visual.pop(k, None)
                        view_cache.clear()
                        status_msg = "I Love You – 117 Languages reset to default"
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
                    elif is_image and clickable_rects.get("btn_save_hq") and clickable_rects["btn_save_hq"].collidepoint(event.pos):
                        save_high_quality_media()
                    elif clickable_rects.get("zoom_slider_hit") and clickable_rects["zoom_slider_hit"].collidepoint(event.pos):
                        dragging_zoom_slider = True
                        last_zoom_slider_x = event.pos[0]
                        apply_zoom_slider_x(event.pos[0])
                    elif clickable_rects.get("zoom_out") and clickable_rects["zoom_out"].collidepoint(event.pos):
                        step_zoom_exact_pct(-1)
                        held_zoom_dir = -1
                        held_zoom_start_t = time.perf_counter()
                        held_zoom_last_t = held_zoom_start_t
                    elif clickable_rects.get("zoom_in") and clickable_rects["zoom_in"].collidepoint(event.pos):
                        step_zoom_exact_pct(1)
                        held_zoom_dir = 1
                        held_zoom_start_t = time.perf_counter()
                        held_zoom_last_t = held_zoom_start_t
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
                    else:
                        handled_ily_btn = False
                        for c_hex, c_rgb in (
                            ("ily_c_ffffff", (255, 255, 255)),
                            ("ily_c_ffd88a", (255, 216, 138)),
                            ("ily_c_ff7aa2", (255, 122, 162)),
                            ("ily_c_fb7185", (251, 113, 133)),
                            ("ily_c_38bdf8", (56, 189, 248)),
                        ):
                            rr = clickable_rects.get(c_hex)
                            if rr is not None and rr.collidepoint(event.pos):
                                settings.ily_color_mode = "custom"
                                settings.ily_color = c_rgb
                                settings.ily_enabled = True
                                view_cache.clear()
                                status_msg = f"I Love You Color: #{c_rgb[0]:02X}{c_rgb[1]:02X}{c_rgb[2]:02X}"
                                handled_ily_btn = True
                                break
                        if not handled_ily_btn:
                            for l_key, _ in ILY_LAYOUT_OPTIONS:
                                lr = clickable_rects.get(f"ily_l_{l_key}")
                                if lr is not None and lr.collidepoint(event.pos):
                                    settings.ily_layout = l_key
                                    settings.ily_enabled = True
                                    view_cache.clear()
                                    status_msg = f"I Love You Arrangement: {ILY_LAYOUT_LABELS.get(l_key, l_key)}"
                                    break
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
                held_zoom_dir = 0
                panning = False
            elif event.type == pygame.MOUSEMOTION:
                if screen_mode == "workspace" and last_fit_rect.collidepoint(event.pos):
                    hover_inside = True
                    now_m = time.perf_counter()
                    dist_m = math.hypot(event.pos[0] - last_trail_pos[0], event.pos[1] - last_trail_pos[1])
                    if (not hover_trail) or dist_m >= 4.0 or (now_m - last_trail_t) >= 0.05:
                        hover_trail.append((float(event.pos[0]), float(event.pos[1]), now_m))
                        if len(hover_trail) > MAX_TRAIL_POINTS:
                            hover_trail.pop(0)
                        last_trail_pos = event.pos
                        last_trail_t = now_m
                else:
                    hover_inside = False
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
                if screen_mode == "workspace" and shape_input_focused:
                    if event.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
                        apply_custom_pixel_shape(shape_input_text)
                    elif event.key == pygame.K_BACKSPACE:
                        toks = parse_custom_glyph_tokens(shape_input_text)
                        shape_input_text = "".join(toks[:-1]) if toks else ""
                    elif event.key == pygame.K_ESCAPE:
                        shape_input_focused = False
                        try:
                            pygame.key.stop_text_input()
                        except Exception:
                            pass
                    elif (event.mod & pygame.KMOD_CTRL) and event.key == pygame.K_v:
                        pasted = _get_clipboard_text().strip()
                        if pasted:
                            shape_input_text = (shape_input_text + pasted)[:48]
                    elif (event.mod & pygame.KMOD_CTRL) and event.key in (pygame.K_a, pygame.K_BACKSPACE):
                        if event.key == pygame.K_BACKSPACE:
                            shape_input_text = ""
                    elif getattr(event, "unicode", "") and ord(event.unicode[0]) >= 32 and not (event.mod & pygame.KMOD_CTRL):
                        if not pygame.event.peek(pygame.TEXTINPUT) and len(shape_input_text) < 48:
                            shape_input_text += event.unicode
                elif event.key == pygame.K_ESCAPE:
                    if screen_mode == "workspace" and is_maximized:
                        is_maximized = False
                        status_msg = "Restored Workspace"
                        vision_dirty = True
                    else:
                        running = False
                elif screen_mode == "workspace" and proc_frame is not None:
                    if event.key in (pygame.K_0, pygame.K_f):
                        reset_zoom()
                    elif event.key == pygame.K_1:
                        zoom_to_original_100()
                    elif event.key == pygame.K_r:
                        settings.reset_processing()
                        shape_input_text = ""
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

        if screen_mode != "workspace" or active_tab not in ("changes", "settings", "tools") or is_maximized:
            slider_hit_rects.clear()
        if not pygame.mouse.get_focused():
            hover_inside = False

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
        if held_zoom_dir != 0:
            if not pygame.mouse.get_pressed()[0] or screen_mode != "workspace":
                held_zoom_dir = 0
            else:
                z_key = "zoom_in" if held_zoom_dir > 0 else "zoom_out"
                z_rect = clickable_rects.get(z_key)
                if z_rect is None or not z_rect.collidepoint(mouse_pos):
                    held_zoom_dir = 0
                else:
                    now_h = time.perf_counter()
                    if now_h - held_zoom_start_t >= 0.26:
                        dt_h = min(0.08, max(0.008, now_h - held_zoom_last_t))
                        held_zoom_last_t = now_h
                        mult = math.exp(held_zoom_dir * 1.15 * dt_h)
                        min_d = held_zoom_dir * 0.01
                        next_z = (
                            max(target_zoom + min_d, target_zoom * mult)
                            if held_zoom_dir > 0
                            else min(target_zoom + min_d, target_zoom * mult)
                        )
                        set_zoom_centered(next_z, immediate=True)
                    else:
                        held_zoom_last_t = now_h

        # Smooth zoom/pan interpolation (linear in 1/zoom viewport space preserves exact focal anchor)
        fw_now = proc_frame.shape[1] if proc_frame is not None else 1000
        zoom_eps = max(1e-4, target_zoom * 1e-4)
        pan_eps = min(0.01, (fw_now / max(1.0, target_zoom)) * 1e-4)
        zoom_animating = (
            abs(current_zoom - target_zoom) > zoom_eps
            or abs(current_pan_x - target_pan_x) > pan_eps
            or abs(current_pan_y - target_pan_y) > pan_eps
        )
        if zoom_animating:
            inv_cur = 1.0 / max(MIN_ZOOM, current_zoom)
            inv_tgt = 1.0 / max(MIN_ZOOM, target_zoom)
            inv_nxt = inv_cur + (inv_tgt - inv_cur) * 0.28
            current_zoom = max(MIN_ZOOM, min(MAX_ZOOM, 1.0 / max(1e-9, inv_nxt)))
            current_pan_x += (target_pan_x - current_pan_x) * 0.28
            current_pan_y += (target_pan_y - current_pan_y) * 0.28
            if abs(current_zoom - target_zoom) <= zoom_eps and abs(current_pan_x - target_pan_x) <= pan_eps and abs(current_pan_y - target_pan_y) <= pan_eps:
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
            # Pure Pitch-Black Studio Top Header
            ui.glass_rect(screen, pygame.Rect(0, 0, win_w, TOPBAR_H), 0, (10, 10, 13, 232), None, 0, top_glint=False)
            pygame.draw.line(screen, (38, 38, 46), (0, TOPBAR_H - 1), (win_w, TOPBAR_H - 1), 1)
            pygame.draw.circle(screen, COL_ACCENT_HOVER, (22, TOPBAR_H // 2), 4)
            t1 = ui.text("Jeetu Vision Lab", "h2", COL_TEXT)
            t2 = ui.text("Image & Video Analysis Platform", "small", COL_TEXT_MUTED)
            screen.blit(t1, (34, TOPBAR_H // 2 - t1.get_height() // 2))
            screen.blit(t2, (48 + t1.get_width(), TOPBAR_H // 2 - t2.get_height() // 2))

            card_w = min(860, win_w - 80)
            card_h = min(560, win_h - 120)
            card = pygame.Rect((win_w - card_w) // 2, TOPBAR_H + (win_h - TOPBAR_H - card_h) // 2, card_w, card_h)
            ui.glass_rect(screen, card, 14, (10, 10, 13, 224), (255, 255, 255, 34), 1)

            if raw_frame is None:
                drop_rect = card.inflate(-48, -48)
                is_hov = drop_rect.collidepoint(mouse_pos)
                ui.glass_rect(
                    screen,
                    drop_rect,
                    12,
                    (18, 18, 22, 224) if is_hov else (7, 7, 9, 214),
                    (255, 255, 255, 92) if is_hov else (255, 255, 255, 42),
                    1,
                )
                clickable_rects["up_drop"] = drop_rect

                cx, cy = drop_rect.centerx, drop_rect.centery - 34
                ui.glass_rect(screen, pygame.Rect(cx - 42, cy - 42, 84, 84), 42, (24, 24, 30, 225), (255, 255, 255, 64), 1)
                screen.blit(ui.upload_hero, (cx - ui.upload_hero.get_width() // 2, cy - ui.upload_hero.get_height() // 2))

                ht = ui.text("Upload Image or Video for Analysis", "h1", COL_TEXT)
                st = ui.text("Drag and drop a file anywhere here, or browse your computer", "body", COL_TEXT_MUTED)
                ft = ui.text("Supported: PNG, JPG, JPEG, WEBP, MP4, AVI, MOV", "small", (212, 212, 216))
                screen.blit(ht, (cx - ht.get_width() // 2, cy + 54))
                screen.blit(st, (cx - st.get_width() // 2, cy + 86))
                pill_r = pygame.Rect(cx - ft.get_width() // 2 - 14, cy + 112, ft.get_width() + 28, 26)
                ui.glass_rect(screen, pill_r, 13, (22, 22, 28, 228), (255, 255, 255, 36), 1)
                screen.blit(ft, (pill_r.centerx - ft.get_width() // 2, pill_r.centery - ft.get_height() // 2))

                btn_r = pygame.Rect(cx - 88, cy + 150, 176, 38)
                draw_button(screen, ui, btn_r, "Choose File", "upload", "primary", btn_r.collidepoint(mouse_pos))
                clickable_rects["up_browse"] = btn_r
            else:
                # Large preview stage with detected type, Remove, Replace, and Open Workspace
                prev_box = pygame.Rect(card.x + 24, card.y + 20, card.w - 48, card.h - 116)
                ui.glass_rect(screen, prev_box, 10, (0, 0, 0, 238), (255, 255, 255, 32), 1)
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

        elif is_maximized:
            # Borderless Maximize View occupying the entire application window
            ws_rect = pygame.Rect(0, 0, win_w, win_h)
            pygame.draw.rect(screen, (0, 0, 0), ws_rect)
            clickable_rects["workspace"] = ws_rect
            if proc_frame is not None:
                fast_draw = bool(active_slider or panning or zoom_animating or not is_image)
                last_fit_rect, at_limit, vision_surf = render_workspace_media(
                    screen, ui, ws_rect, raw_frame, proc_frame, settings,
                    current_zoom, current_pan_x, current_pan_y, vision_surf, vision_font_cache, vision_dirty,
                    view_cache=view_cache, fast_mode=fast_draw, maximized=True,
                )
                vision_dirty = False
                render_hover_overlay_py(screen, ui, last_fit_rect, settings, current_zoom, view_cache.get("active_surface"), hover_inside, mouse_pos, hover_trail, time.perf_counter(), view_cache)

            r_max = pygame.Rect(win_w - 114, 14, 100, 32)
            draw_button(screen, ui, r_max, "Restore", "restore", "active", r_max.collidepoint(mouse_pos))
            clickable_rects["btn_maximize"] = r_max

        else:
            # --- 3-Pane Pure Black Studio Workspace ---
            # 1. Floating Top Header Bar
            ui.glass_rect(screen, pygame.Rect(0, 0, win_w, TOPBAR_H), 0, (10, 10, 13, 232), None, 0, top_glint=False)
            pygame.draw.line(screen, (38, 38, 46), (0, TOPBAR_H - 1), (win_w, TOPBAR_H - 1), 1)
            pygame.draw.circle(screen, COL_ACCENT_HOVER, (18, TOPBAR_H // 2), 4)
            brand = ui.text("Jeetu Vision Lab", "h2", COL_TEXT)
            screen.blit(brand, (29, TOPBAR_H // 2 - brand.get_height() // 2))

            kind_tag = "IMAGE" if is_image else "VIDEO"
            badge_r = pygame.Rect(brand.get_width() + 40, 13, 52, 22)
            ui.glass_rect(screen, badge_r, 6, (24, 24, 30, 220), (255, 255, 255, 56), 1)
            bt = ui.text(kind_tag, "badge", (244, 244, 245))
            screen.blit(bt, (badge_r.centerx - bt.get_width() // 2, badge_r.centery - bt.get_height() // 2))

            # Top-right Save Photo button (shown ONLY for images; videos cannot be saved)
            if is_image:
                r_save = pygame.Rect(win_w - 116, 8, 100, 32)
                draw_button(screen, ui, r_save, "Save", "save", "primary", r_save.collidepoint(mouse_pos))
                clickable_rects["btn_save_hq"] = r_save
                max_fn_w = max(80, r_save.x - badge_r.right - 28)
            else:
                clickable_rects.pop("btn_save_hq", None)
                max_fn_w = max(80, win_w - badge_r.right - 28)
            fname = ui.truncate(os.path.basename(media_path or "").upper(), "semi", max_fn_w)
            fname_surf = ui.text(fname, "semi", COL_TEXT)
            screen.blit(fname_surf, (badge_r.right + 12, TOPBAR_H // 2 - fname_surf.get_height() // 2))

            # 2. Floating Black Left Sidebar
            left_card = pygame.Rect(8, TOPBAR_H + 8, LEFT_SIDEBAR_W - 14, win_h - TOPBAR_H - 16)
            ui.glass_rect(screen, left_card, 12, (10, 10, 13, 224), (255, 255, 255, 34), 1)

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

            # 3. Floating Black Right Inspector Card
            right_card = pygame.Rect(win_w - RIGHT_SIDEBAR_W + 6, TOPBAR_H + 8, RIGHT_SIDEBAR_W - 14, win_h - TOPBAR_H - 42)
            ui.glass_rect(screen, right_card, 12, (10, 10, 13, 224), (255, 255, 255, 34), 1)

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
                for old_k in (
                    "vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost",
                ):
                    slider_hit_rects.pop(old_k, None)
                speed_fmt = lambda v: f"{int(round(v))}x" if abs(v - round(v)) < 0.05 else f"{v:.1f}x"
                contrast_fmt = lambda v: "1.0x" if abs(v - 1.0) < 0.005 else f"{v:.2f}x"
                speed_lbl = "Playback Speed (Video Only)" if is_image else "Playback Speed"
                sliders = [
                    ("speed", speed_lbl, settings.playback_speed, 0.5, 3.0, speed_fmt),
                    ("brightness", "Brightness", settings.brightness, -100.0, 100.0, lambda v: f"{v:+.0f}"),
                    ("contrast", "Contrast", settings.contrast, 0.2, 2.5, contrast_fmt),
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
                for old_k in ("speed", "brightness", "contrast", "sharpness", "clarity", "vision_cols", "vision_font", "bright_boost", "gamma", "sat_boost"):
                    slider_hit_rects.pop(old_k, None)
                tools_panel_body = pygame.Rect(right_card.x + 6, ry, right_card.w - 12, max(80, right_card.bottom - 14 - ry))
                screen.set_clip(tools_panel_body)
                cy_start = ry - tools_scroll_y
                cy = cy_start
                rw_t = rw - 6

                t_asc = pygame.Rect(rx, cy, rw_t, 34)
                draw_toggle_row(screen, ui, t_asc, "VISION Pixel Engine", settings.vision_mode, t_asc.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos))
                clickable_rects["tog_vision"] = t_asc.clip(tools_panel_body)
                cy += 42

                # --- Custom Pixel Shape Section ---
                shape_card = pygame.Rect(rx, cy, rw_t, 126)
                ui.glass_rect(screen, shape_card, 10, (14, 14, 18, 220), (255, 255, 255, 34), 1)
                sx, sw_in = shape_card.x + 10, shape_card.w - 20
                sy = shape_card.y + 8
                sh_ic = ui.icon("shape", COL_ACCENT_HOVER)
                screen.blit(sh_ic, (sx, sy + 1))
                screen.blit(ui.text("Custom Pixel Shape", "semi", COL_TEXT), (sx + sh_ic.get_width() + 7, sy))
                st_txt = settings.custom_pixel_chars if settings.custom_pixel_chars else "Default"
                st_badge = render_mixed_ui_surface(st_txt, 11, (244, 244, 245) if settings.custom_pixel_chars else COL_TEXT_MUTED)
                bw_st = min(92, st_badge.get_width() + 12)
                b_pill = pygame.Rect(shape_card.right - bw_st - 10, sy - 1, bw_st, 20)
                ui.glass_rect(screen, b_pill, 5, (32, 32, 40, 220) if settings.custom_pixel_chars else (24, 24, 30, 190), (255, 255, 255, 72) if settings.custom_pixel_chars else None, 1)
                screen.blit(st_badge, (b_pill.x + 6, b_pill.centery - st_badge.get_height() // 2))
                sy += 26

                inp_r = pygame.Rect(sx, sy, sw_in, 34)
                inp_bord = (56, 189, 248, 220) if shape_input_focused else (255, 255, 255, 52)
                ui.glass_rect(screen, inp_r, 7, (4, 4, 6, 235), inp_bord, 1)
                clickable_rects["inp_custom_shape"] = inp_r.clip(tools_panel_body)
                if shape_input_text:
                    txt_s = render_mixed_ui_surface(shape_input_text, 13, COL_TEXT)
                    max_tx = sw_in - 16
                    if txt_s.get_width() > max_tx:
                        screen.blit(txt_s, (inp_r.x + 8, inp_r.centery - txt_s.get_height() // 2), (txt_s.get_width() - max_tx, 0, max_tx, txt_s.get_height()))
                        caret_x = inp_r.x + 8 + max_tx
                    else:
                        screen.blit(txt_s, (inp_r.x + 8, inp_r.centery - txt_s.get_height() // 2))
                        caret_x = inp_r.x + 10 + txt_s.get_width()
                else:
                    ph_s = ui.text("A, LOVE, \u2764\ufe0f, \u2b50...", "small", COL_TEXT_DIM)
                    screen.blit(ph_s, (inp_r.x + 8, inp_r.centery - ph_s.get_height() // 2))
                    caret_x = inp_r.x + 8
                if shape_input_focused and int(time.perf_counter() * 2) % 2 == 0:
                    pygame.draw.line(screen, COL_ACCENT_HOVER, (caret_x, inp_r.y + 7), (caret_x, inp_r.bottom - 7), 2)
                sy += 42

                b_proc = pygame.Rect(sx, sy, 92, 32)
                b_sh_rst = pygame.Rect(b_proc.right + 8, sy, sw_in - b_proc.w - 8, 32)
                can_rst_shape = bool(settings.custom_pixel_chars or shape_input_text)
                draw_button(screen, ui, b_proc, "Process", "changes", "primary", b_proc.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos))
                draw_button(screen, ui, b_sh_rst, "Reset to Default", "reset", "danger", b_sh_rst.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos), enabled=can_rst_shape)
                clickable_rects["btn_apply_shape"] = b_proc.clip(tools_panel_body)
                clickable_rects["btn_reset_shape"] = b_sh_rst.clip(tools_panel_body)
                cy += 134

                # --- I Love You - 117 Languages Section ---
                ily_card = pygame.Rect(rx, cy, rw_t, 362)
                ui.glass_rect(screen, ily_card, 10, (14, 14, 18, 220), (255, 255, 255, 34), 1)
                ix, iw_in = ily_card.x + 10, ily_card.w - 20
                iy = ily_card.y + 8
                h_ic = ui.icon("heart", (251, 113, 133))
                screen.blit(h_ic, (ix, iy + 1))
                screen.blit(ui.text("I Love You – 117 Languages", "semi", COL_TEXT), (ix + h_ic.get_width() + 7, iy))
                tog_ily_r = pygame.Rect(ix, iy, iw_in, 26)
                # Pill switch on the right of the header row
                sw_w, sw_h = 36, 20
                sw_r = pygame.Rect(ily_card.right - 10 - sw_w, iy - 1, sw_w, sw_h)
                sw_bg = (14, 165, 233) if settings.ily_enabled else (46, 46, 56)
                pygame.draw.rect(screen, sw_bg, sw_r, border_radius=10)
                kx_s = (sw_r.right - 10) if settings.ily_enabled else (sw_r.x + 10)
                pygame.draw.circle(screen, (255, 255, 255), (kx_s, sw_r.centery), 7)
                clickable_rects["tog_ily"] = tog_ily_r.clip(tools_panel_body)
                iy += 28

                ily_sl_list = [
                    ("ily_count", "Languages Count", settings.ily_count, 1, 117, lambda v: f"{int(round(v))} / 117"),
                    ("ily_size", "Text Size", settings.ily_size, 6, 32, lambda v: f"{int(round(v))}px"),
                    ("ily_opacity", "Text Opacity", settings.ily_opacity, 10, 100, lambda v: f"{int(round(v))}%"),
                    ("ily_spacing", "Text Spacing", settings.ily_spacing, 2, 36, lambda v: f"{int(round(v))}px"),
                ]
                for skey, slbl, sval, vmin, vmax, sfmt in ily_sl_list:
                    sr = pygame.Rect(ix, iy, iw_in, 38)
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
                    m_hover = bool(prev_mrect is not None and prev_mrect.collidepoint(mouse_pos) and active_slider is None and tools_panel_body.collidepoint(mouse_pos))
                    raw_tr, raw_hr, raw_mr = draw_slider(
                        screen, ui, sr, slbl, sval, vmin, vmax, sfmt,
                        active_slider == skey, visual_t=vis_t,
                        is_modified=slider_is_modified(skey), mini_hover=m_hover,
                    )
                    if tools_panel_body.colliderect(sr):
                        slider_hit_rects[skey] = (raw_tr, raw_hr.clip(tools_panel_body), raw_mr.clip(tools_panel_body))
                    iy += 46

                screen.blit(ui.text("Text Color", "small", COL_TEXT_MUTED), (ix, iy))
                col_val_s = ui.text(
                    "Photo Match" if settings.ily_color_mode == "photo" else f"#{settings.ily_color[0]:02X}{settings.ily_color[1]:02X}{settings.ily_color[2]:02X}",
                    "mono", COL_ACCENT_HOVER
                )
                screen.blit(col_val_s, (ily_card.right - 10 - col_val_s.get_width(), iy))
                iy += 18
                r_ph = pygame.Rect(ix, iy, 54, 24)
                draw_button(screen, ui, r_ph, "Photo", None, "active" if settings.ily_color_mode == "photo" else "default", r_ph.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos))
                clickable_rects["btn_ily_color_photo"] = r_ph.clip(tools_panel_body)
                dx_c = r_ph.right + 8
                for c_hex, c_rgb in (
                    ("ily_c_ffffff", (255, 255, 255)),
                    ("ily_c_ffd88a", (255, 216, 138)),
                    ("ily_c_ff7aa2", (255, 122, 162)),
                    ("ily_c_fb7185", (251, 113, 133)),
                    ("ily_c_38bdf8", (56, 189, 248)),
                ):
                    cr_dot = pygame.Rect(dx_c, iy + 2, 20, 20)
                    pygame.draw.circle(screen, c_rgb, cr_dot.center, 9)
                    if settings.ily_color_mode == "custom" and settings.ily_color == c_rgb:
                        pygame.draw.circle(screen, (56, 189, 248), cr_dot.center, 11, 2)
                    clickable_rects[c_hex] = cr_dot.clip(tools_panel_body)
                    dx_c += 24
                r_pick = pygame.Rect(dx_c + 2, iy, max(44, ily_card.right - 10 - (dx_c + 2)), 24)
                draw_button(screen, ui, r_pick, "Pick", None, "default", r_pick.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos))
                clickable_rects["btn_ily_color_pick"] = r_pick.clip(tools_panel_body)
                iy += 32

                screen.blit(ui.text("Arrangement", "small", COL_TEXT_MUTED), (ix, iy))
                lay_val_s = ui.text(ILY_LAYOUT_LABELS.get(settings.ily_layout, "Grid Rows"), "mono", COL_ACCENT_HOVER)
                screen.blit(lay_val_s, (ily_card.right - 10 - lay_val_s.get_width(), iy))
                iy += 18
                pill_w = (iw_in - 16) // 5
                px_c = ix
                for l_key, l_lbl in ILY_LAYOUT_OPTIONS:
                    pr = pygame.Rect(px_c, iy, pill_w, 26)
                    draw_button(screen, ui, pr, l_lbl, None, "active" if settings.ily_layout == l_key else "default", pr.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos))
                    clickable_rects[f"ily_l_{l_key}"] = pr.clip(tools_panel_body)
                    px_c += pill_w + 4
                iy += 34

                b_ily_rst = pygame.Rect(ix, iy, iw_in, 30)
                draw_button(screen, ui, b_ily_rst, "Reset 117 Languages", "reset", "danger", b_ily_rst.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos), enabled=settings.has_iloveyou_modified())
                clickable_rects["btn_reset_ily"] = b_ily_rst.clip(tools_panel_body)
                cy += 370

                b_auto = pygame.Rect(rx, cy, rw_t - 82, 36)
                b_auto_rst = pygame.Rect(b_auto.right + 8, cy, 74, 36)
                draw_button(screen, ui, b_auto, "Auto Clarity Preset", "changes", "default", b_auto.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos))
                draw_button(screen, ui, b_auto_rst, "Reset", "reset", "danger", b_auto_rst.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos), enabled=is_auto_clarity_modified())
                clickable_rects["btn_auto_enhance"] = b_auto.clip(tools_panel_body)
                clickable_rects["btn_auto_reset"] = b_auto_rst.clip(tools_panel_body)
                cy += 44

                clickable_rects.pop("btn_export_video", None)

                b_rst_t = pygame.Rect(rx, cy, rw_t, 38)
                draw_button(screen, ui, b_rst_t, "Reset Tools", "reset", "danger", b_rst_t.collidepoint(mouse_pos) and tools_panel_body.collidepoint(mouse_pos), enabled=settings.has_tools_modified())
                clickable_rects["btn_reset_tools"] = b_rst_t.clip(tools_panel_body)
                cy += 44

                screen.set_clip(None)
                total_tools_h = cy - cy_start
                tools_max_scroll = max(0, total_tools_h - tools_panel_body.h)
                tools_scroll_y = max(0, min(tools_max_scroll, tools_scroll_y))
                if tools_max_scroll > 0:
                    sb_h = max(28, int(tools_panel_body.h * (tools_panel_body.h / max(1, total_tools_h))))
                    sb_y = tools_panel_body.y + int((tools_panel_body.h - sb_h) * (tools_scroll_y / max(1, tools_max_scroll)))
                    pygame.draw.rect(screen, (98, 136, 198), (right_card.right - 7, sb_y, 3, sb_h), border_radius=2)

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
                    ui.glass_rect(screen, card_r, 8, (18, 18, 22, 210), (255, 255, 255, 32), 1)
                    screen.blit(ui.text(k_lbl, "small", COL_TEXT_MUTED), (rx + 10, card_r.centery - 7))
                    vt = ui.text(v_lbl, "mono", (244, 244, 245))
                    screen.blit(vt, (card_r.right - vt.get_width() - 10, card_r.centery - vt.get_height() // 2))
                    ry += 36

            elif active_tab == "settings":
                for old_k in ("speed", "brightness", "contrast", "sharpness", "clarity"):
                    slider_hit_rects.pop(old_k, None)
                eng_sliders = [
                    ("vision_cols", "VISION Grid Columns", settings.vision_cols, 40, 200, lambda v: f"{int(v)}"),
                    ("vision_font", "VISION Font Size", settings.vision_font_size, -10, 18, lambda v: f"{int(round(v))}pt"),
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
            ui.glass_rect(screen, ws_rect, 12, (0, 0, 0, 240), (255, 255, 255, 32), 1)
            clickable_rects["workspace"] = ws_rect
            if proc_frame is not None:
                fast_draw = bool(active_slider or panning or zoom_animating or not is_image)
                last_fit_rect, at_limit, vision_surf = render_workspace_media(
                    screen, ui, ws_rect, raw_frame, proc_frame, settings,
                    current_zoom, current_pan_x, current_pan_y, vision_surf, vision_font_cache, vision_dirty,
                    view_cache=view_cache, fast_mode=fast_draw, maximized=False,
                )
                vision_dirty = False
                render_hover_overlay_py(screen, ui, last_fit_rect, settings, current_zoom, view_cache.get("active_surface"), hover_inside, mouse_pos, hover_trail, time.perf_counter(), view_cache)

            r_max = pygame.Rect(ws_rect.right - 110, ws_rect.y + 10, 98, 30)
            draw_button(screen, ui, r_max, "Maximize", "maximize", "default", r_max.collidepoint(mouse_pos))
            clickable_rects["btn_maximize"] = r_max

            # Floating Black Bottom Workspace Control Dock
            cbar = pygame.Rect(LEFT_SIDEBAR_W + 2, win_h - CONTROL_BAR_H, ws_rect.w, CONTROL_BAR_H - 8)
            ui.glass_rect(screen, cbar, 12, (10, 10, 13, 228), (255, 255, 255, 34), 1)

            bx = cbar.x + 12
            by = cbar.centery - 15
            r_zout = pygame.Rect(bx, by, 30, 30)
            z_pct = ui.text(f"{int(round(current_zoom * 100)):,}%", "mono", (244, 244, 245))
            pct_slot_w = 70
            r_zin = pygame.Rect(r_zout.right + 6 + pct_slot_w, by, 30, 30)
            reserved_right = 482 if not is_image else 402
            zs_w = min(186, max(72, cbar.w - reserved_right))
            zs_track = pygame.Rect(r_zin.right + 10, cbar.centery - 3, zs_w, 6)
            r_fit = pygame.Rect(zs_track.right + 10, by, 48, 30)
            r_100 = pygame.Rect(r_fit.right + 6, by, 54, 30)

            draw_button(screen, ui, r_zout, "-", None, "default", r_zout.collidepoint(mouse_pos), enabled=(target_zoom > MIN_ZOOM + 1e-4))
            z_pill = pygame.Rect(r_zout.right + 4, by, pct_slot_w - 2, 30)
            ui.glass_rect(screen, z_pill, 7, (22, 22, 28, 225), (255, 255, 255, 42), 1, top_glint=False)
            screen.blit(z_pct, (z_pill.centerx - z_pct.get_width() // 2, z_pill.centery - z_pct.get_height() // 2))
            draw_button(screen, ui, r_zin, "+", None, "default", r_zin.collidepoint(mouse_pos))

            # Logarithmic Zoom Slider (100% -> 500,000% smooth full zoom)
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

        if not is_maximized:
            screen.blit(credit_surf, (win_w - credit_surf.get_width() - 18, win_h - credit_surf.get_height() - 14))
        pygame.display.flip()
        active_window = pygame.display.get_active()
        if not active_window:
            clock.tick(15)
        elif screen_mode == "workspace" and (hover_inside or hover_trail):
            clock.tick(min(60, TARGET_VIDEO_FPS))
        elif screen_mode == "workspace" and is_image and not zoom_animating and active_slider is None and not dragging_zoom_slider and held_zoom_dir == 0:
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
