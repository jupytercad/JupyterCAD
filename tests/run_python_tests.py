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
        suite.addTests(
            unittest.defaultTestLoader.discover(
                str(ROOT / "python" / package / "tests")
            )
        )

    result = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
