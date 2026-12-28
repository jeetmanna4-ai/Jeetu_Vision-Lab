import ast
import importlib.util
import os
import tempfile
import unittest
from pathlib import Path

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
APP_PATH = ROOT / "Upload Photo or Video.py"


def load_desktop_module():
    spec = importlib.util.spec_from_file_location("jeetu_desktop_app", str(APP_PATH))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


MOD = load_desktop_module()


class TestPythonStaticSecurity(unittest.TestCase):
    def test_no_dangerous_calls_or_shell_exec(self):
        source = APP_PATH.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(APP_PATH))
        forbidden_names = {"eval", "exec", "compile", "__import__"}
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                if isinstance(node.func, ast.Name) and node.func.id in forbidden_names:
                    self.fail(f"Forbidden dynamic call '{node.func.id}' found in Python code")
                if isinstance(node.func, ast.Attribute):
                    if node.func.attr in {"system", "popen"} and isinstance(node.func.value, ast.Name) and node.func.value.id == "os":
                        self.fail("os.system / os.popen is prohibited")
                    if node.func.attr == "imread":
                        self.fail("cv2.imread fallback must remain removed to prevent decompression-bomb bypass")
                    for kw in node.keywords:
                        if kw.arg == "shell" and isinstance(kw.value, ast.Constant) and kw.value.value is True:
                            self.fail("subprocess with shell=True is prohibited")


class TestMediaValidationAndBounds(unittest.TestCase):
    def test_magic_byte_signatures(self):
        self.assertEqual(MOD.detect_media_signature(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"), "image")
        self.assertEqual(MOD.detect_media_signature(b"\xff\xd8\xff\xe0\x00\x10JFIF"), "image")
        self.assertEqual(MOD.detect_media_signature(b"GIF89a\x01\x00\x01\x00"), "image")
        self.assertEqual(MOD.detect_media_signature(b"RIFF\x24\x00\x00\x00WEBP"), "image")
        self.assertEqual(MOD.detect_media_signature(b"BM\x00\x00\x00\x00"), "image")
        self.assertEqual(MOD.detect_media_signature(b"II*\x00\x08\x00\x00\x00"), "image")

        self.assertEqual(MOD.detect_media_signature(b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00"), "video")
        self.assertEqual(MOD.detect_media_signature(b"\x1a\x45\xdf\xa3\x9f\x42\x86\x81"), "video")
        self.assertEqual(MOD.detect_media_signature(b"RIFF\x24\x00\x00\x00AVI LIST"), "video")

        # Dangerous / spoofed headers must always return None
        for bad in [
            b"<svg xmlns='http://www.w3.org/2000/svg'></svg>",
            b"  \xef\xbb\xbf<?xml version='1.0'?><svg/>",
            b"<!DOCTYPE html><html><script>alert(1)</script></html>",
            b"MZ\x90\x00\x03\x00\x00\x00",
            b"\x7fELF\x02\x01\x01\x00",
            b"#!/bin/sh\nrm -rf /",
            b"%PDF-1.7\n",
            b"PK\x03\x04\x14\x00",
            b"\x00\x00\x00\x18ftypavif\x00\x00\x00\x00",
        ]:
            self.assertIsNone(MOD.detect_media_signature(bad), f"Failed to reject {bad[:24]!r}")

    def test_load_media_rejects_spoofed_files_and_loads_real_png(self):
        with tempfile.TemporaryDirectory() as tmp:
            spoof_png = Path(tmp) / "evil.png"
            spoof_png.write_bytes(b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")
            with self.assertRaises(ValueError):
                MOD.load_media(str(spoof_png))

            spoof_mp4 = Path(tmp) / "fake.mp4"
            spoof_mp4.write_bytes(b"<!DOCTYPE html><html><body>hi</body></html>")
            with self.assertRaises(ValueError):
                MOD.load_media(str(spoof_mp4))

            corrupt_png = Path(tmp) / "corrupt.png"
            corrupt_png.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64)
            with self.assertRaises(ValueError):
                MOD.load_media(str(corrupt_png))

            valid_png = Path(tmp) / "valid.png"
            Image.new("RGB", (64, 48), color=(184, 137, 64)).save(valid_png, format="PNG")
            is_img, frame, cap, _fps = MOD.load_media(str(valid_png))
            self.assertTrue(is_img)
            self.assertIsNone(cap)
            self.assertEqual(frame.shape, (48, 64, 3))

    def test_sanitization_and_zalgo_flood_bounds(self):
        dirty = "hello\x00\x07\u202eevil\u2066world"
        self.assertEqual(MOD._strip_unsafe_control_chars(dirty), "helloevilworld")
        self.assertEqual(MOD._sanitize_download_base("../../etc/passwd?a=1<>.png"), "passwd_a=1")

        # 500 combining marks (Zalgo DoS) must be bounded safely per grapheme
        zalgo = "A" + ("\u0301" * 500) + "B" + ("\u0302" * 500)
        toks = MOD.parse_custom_glyph_tokens(zalgo)
        self.assertEqual(len(toks), 2)
        for tok in toks:
            self.assertLessEqual(len(tok), MOD.MAX_GRAPHEME_CODEPOINTS)
        norm_zalgo = MOD._normalize_custom_phrase("A" + ("\u0301" * 200) + " B")
        self.assertLessEqual(len(norm_zalgo), 24)
        self.assertTrue(norm_zalgo.endswith(" B"))

        # Excessive token count bounded
        long_str = "".join(chr(65 + (i % 26)) for i in range(200))
        self.assertLessEqual(len(MOD.parse_custom_glyph_tokens(long_str)), MOD.MAX_CUSTOM_TOKENS)

        # Error sanitizer must not leak raw system paths
        err_msg = MOD._format_safe_error(OSError(13, "Access denied", r"C:\Users\secret\file.png"))
        self.assertNotIn("secret", err_msg)
        self.assertNotIn("C:\\", err_msg)


class TestFunctionalProcessingAndVintageUI(unittest.TestCase):
    def test_processing_analysis_and_headless_render(self):
        import pygame

        pygame.init()
        try:
            surf = pygame.display.set_mode((320, 240))
            ui = MOD.UIKit()
            self.assertEqual(MOD.COL_BG, (12, 10, 8))
            self.assertEqual(MOD.COL_ACCENT, (184, 137, 64))
            self.assertEqual(MOD.COL_TEXT, (242, 234, 220))

            img = np.zeros((120, 160, 3), dtype=np.uint8)
            img[:, :, 2] = 180
            img[30:90, 40:120, 1] = 200

            settings = MOD.ProcessingSettings()
            out_color = MOD.apply_image_processing(img, settings)
            self.assertEqual(out_color.shape, img.shape)

            settings.black_white = True
            settings.rotation_steps = 1
            out_bw_rot = MOD.apply_image_processing(img, settings)
            self.assertEqual(out_bw_rot.shape, (160, 120, 3))

            telemetry = MOD.compute_frame_analysis(out_color)
            self.assertEqual(telemetry["width"], 160)
            self.assertEqual(telemetry["height"], 120)
            self.assertGreater(telemetry["mean_lum"], 0.0)

            font_cache = {}
            MOD.render_vision_frame(
                out_color,
                surf,
                font_cache,
                0,
                0,
                MOD.VISION_CHARS,
                color_mode=True,
                zoom=1.0,
                custom_chars="LOVE",
            )
            MOD.draw_histogram(surf, ui, pygame.Rect(10, 10, 180, 100), telemetry["hist"])
        finally:
            pygame.quit()


if __name__ == "__main__":
    unittest.main()
