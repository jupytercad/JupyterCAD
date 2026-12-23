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

    def test_scalar_positional_arguments_remain_compatible(self):
        document = CadDocument()
        document.add_box(name="Box")
        document.chamfer("Chamfer", "Box", 2, 0.2)
        document.fillet("Fillet", "Box", 3, 0.3)
        objects = {obj["name"]: obj for obj in document._objects_array.to_py()}

        self.assertEqual(objects["Chamfer"]["parameters"]["Edge"], [2])
        self.assertEqual(objects["Chamfer"]["parameters"]["Dist"], 0.2)
        self.assertEqual(objects["Fillet"]["parameters"]["Edge"], [3])
        self.assertEqual(objects["Fillet"]["parameters"]["Radius"], 0.3)

    def test_producers_accept_mixed_per_edge_values(self):
        document = CadDocument()
        document.add_box(name="Box")
        document.chamfer(
            name="Chamfer",
            shape="Box",
            edge=[
                2,
                {"index": 3, "d1": 0.2, "d2": 0.1, "face": 1},
                {"index": 4, "d1": 0.3},
            ],
            dist=0.05,
        )
        document.fillet(
            name="Fillet",
            shape="Box",
            edge=(3, {"index": 4, "r1": 0.2}),
            radius=0.05,
        )
        document.chamfer(name="Single", shape="Box", edge={"index": 5, "d2": 0.4})
        objects = {obj["name"]: obj for obj in document._objects_array.to_py()}

        chamfer = objects["Chamfer"]["parameters"]
        self.assertEqual(
            chamfer["Edge"],
            [
                2,
                {"index": 3, "d1": 0.2, "d2": 0.1, "face": 1},
                {"index": 4, "d1": 0.3},
            ],
        )
        self.assertEqual(chamfer["Dist"], 0.05)
        self.assertEqual(
            objects["Fillet"]["parameters"]["Edge"],
            [3, {"index": 4, "r1": 0.2}],
        )
        self.assertEqual(objects["Fillet"]["parameters"]["Radius"], 0.05)
        self.assertEqual(
            objects["Single"]["parameters"]["Edge"], [{"index": 5, "d2": 0.4}]
        )


if __name__ == "__main__":
    unittest.main()
