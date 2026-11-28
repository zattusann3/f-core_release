"""Release-gate integration checks; requires cached, locked macOS Cargo crates."""
import contextlib
import importlib.util
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("rust_notices", Path(__file__).with_name("rust_notices.py"))
notices = importlib.util.module_from_spec(spec)
spec.loader.exec_module(notices)


class ReleaseNoticeChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.outputs, cls.count = notices.generate(list(notices.TARGETS), offline=True)

    def check_output(self, corrupt=None):
        with tempfile.TemporaryDirectory(prefix="fcore-notice-test-") as tmp:
            output = Path(tmp)
            for name, content in self.outputs.items():
                path = output / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)
            if corrupt:
                corrupt(output)
            with patch.object(notices, "OUTPUT", output), \
                    patch.object(notices, "generate", return_value=(self.outputs, self.count)), \
                    patch("sys.argv", ["rust_notices.py", "--check", "--offline"]), \
                    contextlib.redirect_stdout(io.StringIO()):
                notices.main()

    def test_generated_notices_pass_without_modifying_files(self):
        self.check_output()

    def test_changed_license_text_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Regenerate Rust notices"):
            self.check_output(lambda root: (root / "NOTICES.txt").write_text("missing licenses"))

    def test_corrupt_mpl_source_archive_is_rejected(self):
        source = next(p for p in self.outputs if p.startswith("sources/"))
        with self.assertRaisesRegex(ValueError, "Regenerate Rust notices"):
            self.check_output(lambda root: (root / source).write_bytes(b"corrupt source archive"))

    def test_new_license_expression_stops_generation(self):
        with patch.object(notices, "REVIEWED", set()), \
                self.assertRaisesRegex(ValueError, "Unreviewed license expression"):
            notices.generate(list(notices.TARGETS), offline=True)

    def test_other_platform_build_cannot_ship_macos_notices(self):
        with patch.dict(os.environ, {"TAURI_ENV_TARGET_TRIPLE": "x86_64-pc-windows-msvc"}), \
                patch("sys.argv", ["rust_notices.py", "--offline"]), \
                self.assertRaisesRegex(ValueError, "Unsupported Tauri build target"):
            notices.main()


if __name__ == "__main__":
    unittest.main()
