import json
import tempfile
import unittest
from pathlib import Path

import jupyter_ydoc  # noqa: F401

from jupytercad_core.schema import IChamfer, IExtrusion, IFillet
from jupytercad_core.schema.interfaces.chamfer import IChamferEdge
from jupytercad_core.schema.interfaces.fillet import IFilletEdge
from jupytercad_lab.notebook.cad_document import CadDocument, OBJECT_FACTORY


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

    def test_edge_models_have_distinct_class_and_field_names(self):
        self.assertEqual(IChamferEdge.__name__, "IChamferEdge")
        self.assertEqual(IFilletEdge.__name__, "IFilletEdge")
        self.assertIn("IChamferEdge", str(IChamfer.model_fields["Edge"].annotation))
        self.assertIn("IFilletEdge", str(IFillet.model_fields["Edge"].annotation))
        self.assertNotIn("Edge_1", IChamfer.model_fields)
        self.assertNotIn("Edge_1", IFillet.model_fields)

    def test_other_json_aliases_are_preserved(self):
        document = CadDocument()
        data = {
            "shape": "Part::Any",
            "name": "Any",
            "parameters": {"Content": "payload", "Type": "step"},
        }
        document.add_object(OBJECT_FACTORY.create_object(data, document))
        parameters = document._objects_array.to_py()[0]["parameters"]

        self.assertEqual(parameters["Type"], "step")
        self.assertNotIn("Type_1", parameters)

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

    def test_add_prism(self):
        document = CadDocument()
        document.add_prism(name="Prism")
        obj = document._objects_array.to_py()[0]

        self.assertEqual(obj["shape"], "Part::Prism")
        self.assertEqual(obj["parameters"]["Polygon"], 6)
        self.assertEqual(obj["parameters"]["Circumradius"], 2)
        self.assertEqual(obj["parameters"]["Height"], 10)
        self.assertEqual(obj["parameters"]["FirstAngle"], 0)
        self.assertEqual(obj["parameters"]["SecondAngle"], 0)


class CadDocumentAngleConstraintTests(unittest.TestCase):
    def test_sphere_angle_bounds(self):
        document = CadDocument()
        document.add_sphere(name="BoundarySphere")
        self.assertEqual(document.objects, ["BoundarySphere"])

        invalid_parameters = (
            {"angle1": -91},
            {"angle1": 91},
            {"angle2": -91},
            {"angle2": 91},
            {"angle3": -1},
            {"angle3": 361},
        )
        for parameters in invalid_parameters:
            with self.subTest(parameters=parameters), self.assertRaises(ValueError):
                CadDocument().add_sphere(**parameters)

    def test_torus_angle_bounds(self):
        document = CadDocument()
        document.add_torus(name="BoundaryTorus")
        self.assertEqual(document.objects, ["BoundaryTorus"])

        invalid_parameters = (
            {"angle1": -181},
            {"angle1": 181},
            {"angle2": -181},
            {"angle2": 181},
            {"angle3": -1},
            {"angle3": 361},
        )
        for parameters in invalid_parameters:
            with self.subTest(parameters=parameters), self.assertRaises(ValueError):
                CadDocument().add_torus(**parameters)


class CadDocumentExtrusionTests(unittest.TestCase):
    def test_generated_model_defaults_new_flags_to_false(self):
        extrusion = IExtrusion(
            Base="Sketch",
            Dir=[0, 0, 1],
            LengthFwd=10,
            LengthRev=0,
            Solid=True,
            Placement={
                "Position": [0, 0, 0],
                "Axis": [0, 0, 1],
                "Angle": 0,
            },
        )

        self.assertIs(extrusion.Reversed, False)
        self.assertIs(extrusion.Symmetric, False)

    def test_extrude_emits_reversed_and_symmetric(self):
        document = CadDocument()
        document.add_box(name="Box")
        document.extrude(name="Aligned", shape="Box", reversed=True, symmetric=True)
        objects = {obj["name"]: obj for obj in document._objects_array.to_py()}

        parameters = objects["Aligned"]["parameters"]
        self.assertIs(parameters["Reversed"], True)
        self.assertIs(parameters["Symmetric"], True)

    def test_extrude_preserves_legacy_positional_arguments(self):
        document = CadDocument()
        document.add_box(name="Box")
        document.extrude(
            "Legacy",
            "Box",
            [0, 0, 2],
            4,
            1,
            True,
            "#FF5733",
            [1, 2, 3],
            [0, 1, 0],
            45,
        )
        objects = {obj["name"]: obj for obj in document._objects_array.to_py()}

        parameters = objects["Legacy"]["parameters"]
        self.assertEqual(parameters["Dir"], [0, 0, 2])
        self.assertEqual(parameters["LengthFwd"], 4)
        self.assertEqual(parameters["LengthRev"], 1)
        self.assertIs(parameters["Solid"], True)
        self.assertEqual(parameters["Color"], "#FF5733")
        self.assertEqual(parameters["Placement"]["Position"], [1, 2, 3])
        self.assertEqual(parameters["Placement"]["Axis"], [0, 1, 0])
        self.assertEqual(parameters["Placement"]["Angle"], 45)
        self.assertIs(parameters["Reversed"], False)
        self.assertIs(parameters["Symmetric"], False)


if __name__ == "__main__":
    unittest.main()
