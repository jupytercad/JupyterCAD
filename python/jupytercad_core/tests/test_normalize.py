import json
import unittest

# Import before the source-tree ydoc module so entry-point discovery does not
# recursively import a partially initialized module in a development checkout.
import jupyter_ydoc  # noqa: F401

from jupytercad_core.jcad_ydoc import YJCad
from jupytercad_core.schema import SCHEMA_VERSION
from jupytercad_core.schema.normalize import normalize_jcad_content


class NormalizeTests(unittest.TestCase):
    def content(self):
        return {
            "schemaVersion": "3.0.0",
            "objects": [
                {
                    "name": "chamfer",
                    "visible": True,
                    "shape": "Part::Chamfer",
                    "parameters": {"Edge": 12},
                },
                {
                    "name": "fillet",
                    "visible": True,
                    "shape": "Part::Fillet",
                    "parameters": {"Edge": 8},
                },
                {
                    "name": "other",
                    "visible": True,
                    "shape": "Part::Box",
                    "parameters": {"Edge": 4},
                },
            ],
            "options": {},
        }

    def test_normalize_preserves_input_and_unrelated_objects(self):
        source = self.content()
        normalized = normalize_jcad_content(source)

        self.assertEqual(normalized["objects"][0]["parameters"]["Edge"], [12])
        self.assertEqual(normalized["objects"][1]["parameters"]["Edge"], [8])
        self.assertEqual(normalized["objects"][2]["parameters"]["Edge"], 4)
        self.assertEqual(source["objects"][0]["parameters"]["Edge"], 12)

    def test_ycad_set_normalizes_and_get_uses_current_version(self):
        document = YJCad()
        document.set(json.dumps(self.content()))
        saved = json.loads(document.get())

        self.assertEqual(saved["schemaVersion"], SCHEMA_VERSION)
        self.assertEqual(saved["objects"][0]["parameters"]["Edge"], [12])
        self.assertEqual(saved["objects"][1]["parameters"]["Edge"], [8])
        self.assertEqual(saved["objects"][2]["parameters"]["Edge"], 4)

    def test_future_version_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Cannot load file version 99.0.0"):
            YJCad().set(json.dumps({"schemaVersion": "99.0.0", "objects": []}))


if __name__ == "__main__":
    unittest.main()
