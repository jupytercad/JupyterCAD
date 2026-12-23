"""Run the Python unit tests from a source checkout."""

from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
PACKAGES = ("jupytercad_core", "jupytercad_lab")


def main() -> int:
    for package in PACKAGES:
        sys.path.insert(0, str(ROOT / "python" / package))

    suite = unittest.TestSuite()
    for package in PACKAGES:
        start_dir = ROOT / "python" / package / "tests"
        # Python 3.10 keeps discovery state on the shared default loader.
        # Use a fresh loader and an explicit top level for each package.
        suite.addTests(
            unittest.TestLoader().discover(
                start_dir=str(start_dir),
                top_level_dir=str(start_dir),
            )
        )

    result = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
