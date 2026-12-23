import json
import tempfile
import unittest
from pathlib import Path

import jupyter_ydoc  # noqa: F401

from jupytercad_lab.notebook.cad_document import CadDocument


class CadDocumentEdgeTests(unittest.TestCase):
    def test_import_normalizes_legacy_edges(self):
        content = {
            "schemaVersion": "3.0.0",
            "objects": [
                {
                    "name": "chamfer",
                    "visible": True,
                    "shape": "Part::Chamfer",
                    "parameters": {"Edge": 12},
                }
            ],
            "options": {},
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "legacy.jcad"
            path.write_text(json.dumps(content))
            document = CadDocument.import_from_file(path)

        obj = document._objects_array.to_py()[0]
        self.assertEqual(obj["parameters"]["Edge"], [12])

    def test_producers_emit_arrays_without_python_alias_leaks(self):
        document = CadDocument()
        document.add_box(name="Box")
        document.chamfer(name="Chamfer", shape="Box", edge=2, dist=0.1)
        document.fillet(name="Fillet", shape="Box", edge=3, radius=0.1)
        objects = {obj["name"]: obj for obj in document._objects_array.to_py()}

        self.assertEqual(objects["Chamfer"]["parameters"]["Edge"], [2])
        self.assertEqual(objects["Fillet"]["parameters"]["Edge"], [3])
        self.assertNotIn("Edge_1", objects["Chamfer"]["parameters"])
        self.assertNotIn("Edge_1", objects["Fillet"]["parameters"])


if __name__ == "__main__":
    unittest.main()
