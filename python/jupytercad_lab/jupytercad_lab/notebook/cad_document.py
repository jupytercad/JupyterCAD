from __future__ import annotations

import json
import logging
import tempfile
from pathlib import Path
from typing import Any, Optional
from uuid import uuid4

from jupytercad_core.schema import (
    SCHEMA_VERSION,
    Appearance,
    IAny,
    IBox,
    IChamfer,
    ICone,
    ICut,
    ICylinder,
    IExtrusion,
    IFillet,
    IFuse,
    IIntersection,
    ISketchObject,
    ISphere,
    ITorus,
    Material,
    Parts,
    ShapeMetadata,
)
from jupytercad_core.schema.interfaces import geomCircle, geomLineSegment
from jupytercad_core.schema.normalize import normalize_jcad_content
from pycrdt import Array, Doc, Map, Text
from pydantic import BaseModel
from ypywidgets.comm import CommWidget

logger = logging.getLogger(__file__)

EdgeSpec = int | dict[str, float]
EdgeInput = EdgeSpec | list[EdgeSpec] | tuple[EdgeSpec, ...]


def _edge_list(edge: EdgeInput) -> list[EdgeSpec]:
    """Convert scalar and sequence inputs to the schema's Edge array."""
    return list(edge) if isinstance(edge, (list, tuple)) else [edge]


class CadDocument(CommWidget):
    """
    Create a new CadDocument object.

    :param path: the path to the file that you would like to open.
    If not provided, a new empty document will be created.
    """

    def __init__(self, path: str | None = None):
        comm_metadata = CadDocument._path_to_comm(path)

        ydoc = Doc()

        super().__init__(
            comm_metadata=dict(ymodel_name="@jupytercad:widget", **comm_metadata),
            ydoc=ydoc,
        )

        self.ydoc["schemaVersion"] = self._schemaVersion = Text(SCHEMA_VERSION)
        self.ydoc["objects"] = self._objects_array = Array()
        self.ydoc["metadata"] = self._metadata = Map()
        self.ydoc["outputs"] = self._outputs = Map()
        self.ydoc["options"] = self._options = Map()

    @property
    def objects(self) -> list[str]:
        """
        Get the list of objects that the document contains as a list of strings.
        """
        if self._objects_array:
            return [x["name"] for x in self._objects_array]
        return []

    @classmethod
    def import_from_file(cls, path: str | Path) -> CadDocument:
        """
        Import a CadDocument from a .jcad file.

        :param path: The path to the file.
        :return: A new CadDocument instance.
        """
        instance = cls()
        with open(path, "r") as f:
            jcad_content = normalize_jcad_content(json.load(f))

        instance.ydoc["objects"] = instance._objects_array = Array(
            [Map(obj) for obj in jcad_content.get("objects", [])]
        )
        instance.ydoc["options"] = instance._options = Map(
            jcad_content.get("options", {})
        )
        instance.ydoc["metadata"] = instance._metadata = Map(
            jcad_content.get("metadata", {})
        )
        instance.ydoc["outputs"] = instance._outputs = Map(
            jcad_content.get("outputs", {})
        )

        return instance

    def save(self, path: str | Path) -> None:
        """
        Save the CadDocument to a .jcad file on the local filesystem.

        :param path: The path to the file.
        """
        content = {
            "schemaVersion": SCHEMA_VERSION,
            "objects": self._objects_array.to_py(),
            "options": self._options.to_py(),
            "metadata": self._metadata.to_py(),
            "outputs": self._outputs.to_py(),
        }
        with open(path, "w") as f:
            json.dump(content, f, indent=4)

    @classmethod
    def _path_to_comm(cls, filePath: str | None) -> dict:
        path = None
        format = None
        contentType = None

        if filePath is not None:
            path = filePath
            ext = Path(path).suffix[1:].lower()
            if not ext:
                raise ValueError("Can not detect file extension!")
            if ext == "fcstd":
                format = "base64"
                contentType = "FCStd"
            elif ext == "jcad":
                format = "text"
                contentType = "jcad"
            else:
                raise ValueError("File extension is not supported!")
        return dict(
            path=path, format=format, contentType=contentType, createydoc=path is None
        )

    def get_object(self, name: str) -> PythonJcadObject | None:
        if self.check_exist(name):
            data = self._get_yobject_by_name(name).to_py()
            return OBJECT_FACTORY.create_object(data, self)

    def _get_color(self, shape_id: str | int) -> str:
        """
        Retrieve the color of a shape by its name or index.

        :param shape_id: The name or index of the shape.
        :return: The color of the shape in hex format.
        """
        shape = self.get_object(shape_id)
        if hasattr(shape, "parameters") and hasattr(shape.parameters, "Color"):
            color = shape.parameters.Color
            return color
        else:
            return "#808080"

    def _get_material(self, shape_id: str | int) -> str:
        """
        Retrieve the material of a shape by its name or index.

        :param shape_id: The name or index of the shape.
        :return: The material of the shape.
        """
        shape = self.get_object(shape_id)
        if hasattr(shape, "parameters") and hasattr(shape.parameters, "Material"):
            return shape.parameters.Material
        else:
            return "Default"

    def _get_appearance(self, shape_id: str | int) -> str:
        """
        Retrieve the appearance of a shape by its name or index.

        :param shape_id: The name or index of the shape.
        :return: The appearance of the shape.
        """
        shape = self.get_object(shape_id)
        if hasattr(shape, "parameters") and hasattr(shape.parameters, "Appearance"):
            return shape.parameters.Appearance
        else:
            return "From material"

    def remove(self, name: str) -> CadDocument:
        """
        Remove an object from the document.

        :param name: The name of the object to remove.
        :return: The document itself.
        """
        index = self._get_yobject_index_by_name(name)
        if self._objects_array and index != -1:
            self._objects_array.pop(index)
        return self

    def rename(self, old_name: str, new_name: str) -> CadDocument:
        """
        Rename an object in the document.

        :param old_name: The current name of the object.
        :param new_name: The new name for the object.
        :return: The document itself.
        """
        if new_name == old_name:
            return self
        new_obj = self.get_object(old_name)
        new_obj.name = new_name
        self.add_object(new_obj).remove(old_name)
        return self

    def add_object(self, new_object: PythonJcadObject) -> CadDocument:
        if self._objects_array is not None and not self.check_exist(new_object.name):
            obj_dict = json.loads(new_object.model_dump_json(by_alias=True))
            parameters = obj_dict.get("parameters", {})
            edges = parameters.get("Edge")
            if isinstance(edges, list):
                # Optional per-edge values must be absent rather than null to
                # match the JSON schema. Preserve all other serialization.
                parameters["Edge"] = [
                    (
                        {key: value for key, value in item.items() if value is not None}
                        if isinstance(item, dict)
                        else item
                    )
                    for item in edges
                ]
            obj_dict["visible"] = True
            parameters = obj_dict["parameters"]
            dependencies = [
                parameters[key] for key in ("Base", "Tool") if key in parameters
            ] + parameters.get("Shapes", [])
            if dependencies:
                obj_dict["dependencies"] = dependencies
            new_map = Map(obj_dict)
            self._objects_array.append(new_map)
        else:
            logger.error(f"Object {new_object.name} already exists")
        return self

    def add_annotation(
        self,
        parent: str,
        message: str,
        *,
        position: list[float] | None = None,
        user: dict | None = None,
    ) -> str | None:
        """
        Add an annotation to the document.

        :param parent: The object which holds the annotation.
        :param message: The first messages in the annotation.
        :param position: The position of the annotation.
        :param user: The user who create this annotation.
        :return: The id of the annotation if it is created.
        """
        new_id = f"annotation_${uuid4()}"
        parent_obj = self.get_object(parent)
        if parent_obj is None:
            raise ValueError("Parent object not found")

        if position is None:
            position = (
                parent_obj.metadata.centerOfMass
                if parent_obj.metadata is not None
                else [0, 0, 0]
            )
        contents = [{"user": user, "value": message}]
        if self._metadata is not None:
            self._metadata[new_id] = json.dumps(
                {
                    "position": position,
                    "contents": contents,
                    "parent": parent,
                }
            )
            return new_id

    def remove_annotation(self, annotation_id: str) -> None:
        """
        Remove an annotation from the document.

        :param annotation_id: The id of the annotation
        """
        if self._metadata is not None:
            del self._metadata[annotation_id]

    def add_step_file(
        self,
        path: str,
        name: str = "",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
    ) -> CadDocument:
        shape_name = name if name else Path(path).stem
        if self.check_exist(shape_name):
            logger.error(f"Object {shape_name} already exists")
            return

        with open(path, "r") as fobj:
            data = fobj.read()

        data = {
            "shape": "Part::Any",
            "name": shape_name,
            "parameters": {
                "Content": data,
                "Type": "step",
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
            "visible": True,
        }

        self._objects_array.append(Map(data))

        return self

    def add_occ_shape(
        self,
        shape,
        name: str = "",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
    ) -> CadDocument:
        """
        Add an OpenCascade TopoDS shape to the document.
        You need `pythonocc-core` installed in order to use this method.

        :param shape: The Open Cascade shape to add.
        :param name: The name that will be used for the object in the document.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :return: The document itself.
        """
        try:
            from OCC.Core.BRepTools import breptools
        except ImportError:
            raise RuntimeError("Cannot add an OpenCascade shape if it's not installed.")

        shape_name = name if name else self._new_name("OCCShape")
        if self.check_exist(shape_name):
            logger.error(f"Object {shape_name} already exists")
            return

        with tempfile.NamedTemporaryFile() as tmp:
            breptools.Write(shape, tmp.name, True, False, 1)
            brepdata = tmp.read().decode("ascii")

        data = {
            "shape": "Part::Any",
            "name": shape_name,
            "parameters": {
                "Content": brepdata,
                "Type": "brep",
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
            "visible": True,
        }

        self._objects_array.append(Map(data))

        return self

    def add_box(
        self,
        name: str = "",
        length: float = 1,
        width: float = 1,
        height: float = 1,
        color: str = "#808080",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str = "Default",
        appearance: str = "From material",
    ) -> CadDocument:
        """
        Add a box to the document.

        :param name: The name that will be used for the object in the document.
        :param length: The length of the box.
        :param width: The width of the box.
        :param height: The height of the box.
        :param color: The color of the box in hex format (e.g., "#FF5733") or RGB float list.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS".
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized".
        :return: The document itself.
        """
        data = {
            "shape": Parts.Part__Box.value,
            "name": name if name else self._new_name("Box"),
            "parameters": {
                "Length": length,
                "Width": width,
                "Height": height,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def add_cone(
        self,
        name: str = "",
        radius1: float = 1,
        radius2: float = 0.5,
        height: float = 1,
        angle: float = 360,
        color: str = "#808080",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str = "Default",
        appearance: str = "From material",
    ) -> CadDocument:
        """
        Add a cone to the document.

        :param name: The name that will be used for the object in the document.
        :param radius1: The bottom radius of the cone.
        :param radius2: The top radius of the cone.
        :param height: The height of the cone.
        :param angle: The revolution angle of the cone (0: no cone, 180: half cone, 360: full cone).
        :param color: The color of the cone in hex format (e.g., "#FF5733") or RGB float list.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS".
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized".
        :return: The document itself.
        """
        data = {
            "shape": Parts.Part__Cone.value,
            "name": name if name else self._new_name("Cone"),
            "parameters": {
                "Radius1": radius1,
                "Radius2": radius2,
                "Height": height,
                "Angle": angle,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def add_cylinder(
        self,
        name: str = "",
        radius: float = 1,
        height: float = 1,
        angle: float = 360,
        color: str = "#808080",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        first_angle: float = 0,
        second_angle: float = 0,
        material: str = "Default",
        appearance: str = "From material",
    ) -> CadDocument:
        """
        Add a cylinder to the document.

        :param name: The name that will be used for the object in the document.
        :param radius: The radius of the cylinder.
        :param height: The height of the cylinder.
        :param angle: The revolution angle of the cylinder (0: no cylinder, 180: half cylinder, 360: full cylinder).
        :param first_angle: The skew angle in the first direction, in degrees (-89.99999 to 89.99999).
        :param second_angle: The skew angle in the second direction, in degrees (-89.99999 to 89.99999).
        :param color: The color of the cylinder in hex format (e.g., "#FF5733") or RGB float list.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS".
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized".
        :return: The document itself.
        """
        data = {
            "shape": Parts.Part__Cylinder.value,
            "name": name if name else self._new_name("Cylinder"),
            "parameters": {
                "Radius": radius,
                "Height": height,
                "Angle": angle,
                "FirstAngle": first_angle,
                "SecondAngle": second_angle,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def add_sphere(
        self,
        name: str = "",
        radius: float = 5,
        angle1: float = -90,
        angle2: float = 90,
        angle3: float = 360,
        color: str = "#808080",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str = "Default",
        appearance: str = "From material",
    ) -> CadDocument:
        """
        Add a sphere to the document.

        :param name: The name that will be used for the object in the document.
        :param radius: The radius of the sphere.
        :param angle1: The revolution angle of the sphere on the X axis (0: no sphere, 180: half sphere, 360: full sphere).
        :param angle2: The revolution angle of the sphere on the Y axis (0: no sphere, 180: half sphere, 360: full sphere).
        :param angle3: The revolution angle of the sphere on the Z axis (0: no sphere, 180: half sphere, 360: full sphere).
        :param color: The color of the sphere in hex format (e.g., "#FF5733") or RGB float list.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS".
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized".
        :return: The document itself.
        """
        data = {
            "shape": Parts.Part__Sphere.value,
            "name": name if name else self._new_name("Sphere"),
            "parameters": {
                "Radius": radius,
                "Angle1": angle1,
                "Angle2": angle2,
                "Angle3": angle3,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def add_torus(
        self,
        name: str = "",
        radius1: float = 10,
        radius2: float = 2,
        angle1: float = -180,
        angle2: float = 180,
        angle3: float = 360,
        color: str = "#808080",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str = "Default",
        appearance: str = "From material",
    ) -> CadDocument:
        """
        Add a torus to the document.

        :param name: The name that will be used for the object in the document.
        :param radius1: The outer radius of the torus.
        :param radius2: The inner radius of the torus.
        :param angle1: The revolution angle of the torus on the X axis (0: no torus, 180: half torus, 360: full torus).
        :param angle2: The revolution angle of the torus on the Y axis (0: no torus, 180: half torus, 360: full torus).
        :param angle3: The revolution angle of the torus on the Z axis (0: no torus, 180: half torus, 360: full torus).
        :param color: The color of the torus in hex format (e.g., "#FF5733") or RGB float list.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS".
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized".
        :return: The document itself.
        """
        data = {
            "shape": Parts.Part__Torus.value,
            "name": name if name else self._new_name("Torus"),
            "parameters": {
                "Radius1": radius1,
                "Radius2": radius2,
                "Angle1": angle1,
                "Angle2": angle2,
                "Angle3": angle3,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def add_sketch(
        self,
        name: str = "",
        geometry: list[geomCircle.IGeomCircle | geomLineSegment.IGeomLineSegment] = [],
        attachment_offset_position: list[float] = [0, 0, 0],
        attachment_offset_rotation_axis: list[float] = [0, 0, 1],
        attachment_offset_rotation_angle: float = 0,
        color: str = "#808080",
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
    ) -> CadDocument:
        """
        Add a sketch to the document.

        :param name: The name that will be used for the object in the document.
        :param geometry: The list of geometries for the sketch.
        :param attachment_offset_position: The attachment offset 3D position.
        :param attachment_offset_rotation_axis: The attachment offset 3D axis used for the rotation.
        :param attachment_offset_rotation_angle: The attachment offset rotation angle, in degrees.
        :param color: The color of the sketch in hex format (e.g., "#FF5733") or RGB float list.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :return: The document itself.
        """
        data = {
            "shape": Parts.Sketcher__SketchObject.value,
            "name": name if name else self._new_name("Sketch"),
            "parameters": {
                "AttachmentOffset": {
                    "Position": attachment_offset_position,
                    "Axis": attachment_offset_rotation_axis,
                    "Angle": attachment_offset_rotation_angle,
                },
                "Geometry": geometry,
                "Color": color,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def cut(
        self,
        name: str = "",
        base: str | int = None,
        tool: str | int = None,
        refine: bool = False,
        color: str | None = None,
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str | None = None,
        appearance: str | None = None,
    ) -> CadDocument:
        """
        Apply a cut boolean operation between two objects. If no objects are provided as input, the last two created objects will be used as operands.

        :param name: The name that will be used for the object in the document.
        :param base: The base object that will be used for the cut. Can be the name of the object or its index in the objects list.
        :param tool: The tool object that will be used for the cut. Can be the name of the object or its index in the objects list.
        :param refine: Whether or not to refine the mesh during the cut computation.
        :param color: The color in hex format (e.g., "#FF5733") or RGB float list. Defaults to the base object's color if None.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS". Defaults to the base object's material if None.
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized". Defaults to the base object's appearance if None.
        :return: The document itself.
        """
        base, tool = self._get_boolean_operands(base, tool)

        # Use specified color or fall back to the base object's color
        if color is None:
            color = self._get_color(base)
        if material is None:
            material = self._get_material(base)
        if appearance is None:
            appearance = self._get_appearance(base)

        data = {
            "shape": Parts.Part__Cut.value,
            "name": name if name else self._new_name("Cut"),
            "parameters": {
                "Base": base,
                "Tool": tool,
                "Refine": refine,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        self.set_visible(base, False)
        self.set_visible(tool, False)
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def fuse(
        self,
        name: str = "",
        shape1: str | int = None,
        shape2: str | int = None,
        refine: bool = False,
        color: str | None = None,
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str | None = None,
        appearance: str | None = None,
    ) -> CadDocument:
        """
        Apply a union boolean operation between two objects. If no objects are provided as input, the last two created objects will be used as operands.

        :param name: The name that will be used for the object in the document.
        :param shape1: The first object used for the union. Can be the name of the object or its index in the objects list.
        :param shape2: The first object used for the union. Can be the name of the object or its index in the objects list.
        :param refine: Whether or not to refine the mesh during the union computation.
        :param color: The color in hex format (e.g., "#FF5733") or RGB float list. Defaults to the base object's color if None.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS". Defaults to the base object's material if None.
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized". Defaults to the base object's appearance if None.
        :return: The document itself.
        """
        shape1, shape2 = self._get_boolean_operands(shape1, shape2)

        # Use specified color or fall back to the base object's color
        if color is None:
            color = self._get_color(shape1)
        if material is None:
            material = self._get_material(shape1)
        if appearance is None:
            appearance = self._get_appearance(shape1)

        data = {
            "shape": Parts.Part__MultiFuse.value,
            "name": name if name else self._new_name("Fuse"),
            "parameters": {
                "Shapes": [shape1, shape2],
                "Refine": refine,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        self.set_visible(shape1, False)
        self.set_visible(shape2, False)
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def intersect(
        self,
        name: str = "",
        shape1: str | int = None,
        shape2: str | int = None,
        refine: bool = False,
        color: str | None = None,
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str | None = None,
        appearance: str | None = None,
    ) -> CadDocument:
        """
        Apply an intersection boolean operation between two objects.
        If no objects are provided as input, the last two created objects will be used as operands.

        :param name: The name that will be used for the object in the document.
        :param shape1: The first object used for the intersection. Can be the name of the object or its index in the objects list.
        :param shape2: The first object used for the intersection. Can be the name of the object or its index in the objects list.
        :param refine: Whether or not to refine the mesh during the intersection computation.
        :param color: The color in hex format (e.g., "#FF5733") or RGB float list. Defaults to the base object's color if None.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS". Defaults to the base object's material if None.
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized". Defaults to the base object's appearance if None.
        :return: The document itself.
        """
        shape1, shape2 = self._get_boolean_operands(shape1, shape2)

        # Use specified color or fall back to the base object's color
        if color is None:
            color = self._get_color(shape1)
        if material is None:
            material = self._get_material(shape1)
        if appearance is None:
            appearance = self._get_appearance(shape1)

        data = {
            "shape": Parts.Part__MultiCommon.value,
            "name": name if name else self._new_name("Intersection"),
            "parameters": {
                "Shapes": [shape1, shape2],
                "Refine": refine,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        self.set_visible(shape1, False)
        self.set_visible(shape2, False)
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def extrude(
        self,
        name: str = "",
        shape: str | int = None,
        direction: list[float] = [0, 0, 1],
        length_fwd: float = 10,
        length_rev: float = 0,
        solid: bool = False,
        color: str | None = None,
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str | None = None,
        appearance: str | None = None,
    ) -> CadDocument:
        """
        Apply an extrusion operation on an object.
        If no object is provided as input, the last created object will be used as operand.

        :param name: The name that will be used for the object in the document.
        :param shape: The input object used for the extrusion. Can be the name of the object or its index in the objects list.
        :param direction: The direction of the extrusion.
        :param length_fwd: The length of the extrusion.
        :param length_rev: The length of the extrusion in the reverse direction.
        :param solid: Whether to create a solid or a shell.
        :param color: The color in hex format (e.g., "#FF5733") or RGB float list. Defaults to the base object's color if None.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS". Defaults to the base object's material if None.
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized". Defaults to the base object's appearance if None.
        :return: The document itself.
        """
        shape = self._get_operand(shape)

        if color is None:
            color = self._get_color(shape)
        if material is None:
            material = self._get_material(shape)
        if appearance is None:
            appearance = self._get_appearance(shape)

        data = {
            "shape": Parts.Part__Extrusion.value,
            "name": name if name else self._new_name("Extrusion"),
            "parameters": {
                "Base": shape,
                "Dir": direction,
                "LengthFwd": length_fwd,
                "LengthRev": length_rev,
                "Solid": solid,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        self.set_visible(shape, False)
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def chamfer(
        self,
        name: str = "",
        shape: str | int = None,
        edge: EdgeInput = 0,
        dist: float = 0.1,
        color: str | None = None,
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str | None = None,
        appearance: str | None = None,
    ) -> CadDocument:
        """
        Apply a chamfer operation on an object.
        If no objects are provided as input, the last created object will be used as operand.

        :param name: The name that will be used for the object in the document.
        :param shape: The input object used for the chamfer. Can be the name of the object or its index in the objects list.
        :param edge: An edge index, a per-edge dictionary, or a list/tuple mixing indices and dictionaries. Dictionaries accept ``index``, ``d1``, ``d2``, and ``face``.
        :param dist: The default distance for entries without their own ``d1``.
        :param color: The color in hex format (e.g., "#FF5733") or RGB float list. Defaults to the base object's color if None.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS". Defaults to the base object's material if None.
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized". Defaults to the base object's appearance if None.
        :return: The document itself.
        """
        shape = self._get_operand(shape)

        # Use specified color or fall back to the base object's color
        if color is None:
            color = self._get_color(shape)
        if material is None:
            material = self._get_material(shape)
        if appearance is None:
            appearance = self._get_appearance(shape)

        data = {
            "shape": Parts.Part__Chamfer.value,
            "name": name if name else self._new_name("Chamfer"),
            "parameters": {
                "Base": shape,
                "Edge": _edge_list(edge),
                "Dist": dist,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        self.set_visible(shape, False)
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def fillet(
        self,
        name: str = "",
        shape: str | int = None,
        edge: EdgeInput = 0,
        radius: float = 0.1,
        color: str | None = None,
        position: list[float] = [0, 0, 0],
        rotation_axis: list[float] = [0, 0, 1],
        rotation_angle: float = 0,
        material: str | None = None,
        appearance: str | None = None,
    ) -> CadDocument:
        """
        Apply a fillet operation on an object.
        If no objects are provided as input, the last created object will be used as operand.

        :param name: The name that will be used for the object in the document.
        :param shape: The input object used for the fillet. Can be the name of the object or its index in the objects list.
        :param edge: An edge index, a per-edge dictionary, or a list/tuple mixing indices and dictionaries. Dictionaries accept ``index``, ``r1``, and ``r2``.
        :param radius: The default radius for entries without their own ``r1``.
        :param color: The color in hex format (e.g., "#FF5733") or RGB float list. Defaults to the base object's color if None.
        :param position: The shape 3D position.
        :param rotation_axis: The 3D axis used for the rotation.
        :param rotation_angle: The shape rotation angle, in degrees.
        :param material: What the object is made of, e.g. "Steel" or "ABS". Defaults to the base object's material if None.
        :param appearance: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized". Defaults to the base object's appearance if None.
        :return: The document itself.
        """
        shape = self._get_operand(shape)

        # Use specified color or fall back to the base object's color
        if color is None:
            color = self._get_color(shape)
        if material is None:
            material = self._get_material(shape)
        if appearance is None:
            appearance = self._get_appearance(shape)

        data = {
            "shape": Parts.Part__Fillet.value,
            "name": name if name else self._new_name("Fillet"),
            "parameters": {
                "Base": shape,
                "Edge": _edge_list(edge),
                "Radius": radius,
                "Color": color,
                "Material": material,
                "Appearance": appearance,
                "Placement": {
                    "Position": position,
                    "Axis": rotation_axis,
                    "Angle": rotation_angle,
                },
            },
        }
        self.set_visible(shape, False)
        return self.add_object(OBJECT_FACTORY.create_object(data, self))

    def _get_operand(self, shape: str | int | None, default_idx: int = -1):
        if isinstance(shape, str):
            if shape not in self.objects:
                raise ValueError(f"Unknown object {shape}")
        elif isinstance(shape, int):
            shape = self.objects[shape]
        else:
            shape = self.objects[default_idx]

        return shape

    def _get_boolean_operands(self, shape1: str | int | None, shape2: str | int | None):
        if len(self.objects) < 2:
            raise ValueError(
                "Cannot apply boolean operator if there are less than two objects in the document."
            )

        shape1 = self._get_operand(shape1, -2)
        shape2 = self._get_operand(shape2, -1)

        return shape1, shape2

    def set_visible(self, name: str, value):
        """
        Set the visibility of an object.

        :param name: The name of the object.
        :param value: The visibility value (True or False).
        """
        obj: Map | None = self._get_yobject_by_name(name)

        if obj is None:
            raise RuntimeError(f"No object named {name}")

        obj["visible"] = value

    def set_color(self, name: str, value: str):
        """
        Set the color of an object.

        :param name: The name of the object.
        :param value: The color in hex format (e.g., "#FF5733").
        """
        obj: Map | None = self._get_yobject_by_name(name)

        if obj is None:
            raise RuntimeError(f"No object named {name}")
        parameters = obj.get("parameters", {})
        parameters["Color"] = value
        obj["parameters"] = parameters

    def set_material(self, name: str, value: str):
        """
        Set the material of an object.

        :param name: The name of the object.
        :param value: What the object is made of, e.g. "Steel" or "ABS".
        """
        obj: Map | None = self._get_yobject_by_name(name)

        if obj is None:
            raise RuntimeError(f"No object named {name}")
        parameters = obj.get("parameters", {})
        parameters["Material"] = Material(value).value
        obj["parameters"] = parameters

    def set_appearance(self, name: str, value: str):
        """
        Set the appearance of an object.

        :param name: The name of the object.
        :param value: How the object looks: "From material", "Default", "Satin", "Plastic" or "Metalized".
        """
        obj: Map | None = self._get_yobject_by_name(name)

        if obj is None:
            raise RuntimeError(f"No object named {name}")
        parameters = obj.get("parameters", {})
        parameters["Appearance"] = Appearance(value).value
        obj["parameters"] = parameters

    def check_exist(self, name: str) -> bool:
        if self.objects:
            return name in self.objects
        return False

    def _get_yobject_by_name(self, name: str) -> Map | None:
        if self._objects_array:
            for index, item in enumerate(self._objects_array):
                if item["name"] == name:
                    return self._objects_array[index]
        return None

    def _get_yobject_index_by_name(self, name: str) -> int:
        if self._objects_array:
            for index, item in enumerate(self._objects_array):
                if item["name"] == name:
                    return index
        return -1

    def _new_name(self, obj_type: str) -> str:
        n = 1
        name = f"{obj_type} 1"
        objects = self.objects

        while name in objects:
            name = f"{obj_type} {n}"
            n += 1

        return name


class PythonJcadObject(BaseModel):
    class Config:
        arbitrary_types_allowed = True
        extra = "allow"

    name: str
    shape: Parts
    parameters: (
        IAny
        | IBox
        | ICone
        | ICut
        | ICylinder
        | IExtrusion
        | IIntersection
        | IFuse
        | ISphere
        | ITorus
        | ISketchObject
        | IFillet
        | IChamfer
    )
    metadata: ShapeMetadata | None
    _caddoc = Optional[CadDocument]
    _parent = Optional[CadDocument]

    def __init__(__pydantic_self__, parent, **data: Any) -> None:
        super().__init__(**data)
        __pydantic_self__._caddoc = CadDocument()
        __pydantic_self__._caddoc.add_object(__pydantic_self__)
        __pydantic_self__._parent = parent


class SingletonMeta(type):
    _instances = {}

    def __call__(cls, *args, **kwargs):
        if cls not in cls._instances:
            instance = super().__call__(*args, **kwargs)
            cls._instances[cls] = instance
        return cls._instances[cls]


class ObjectFactoryManager(metaclass=SingletonMeta):
    def __init__(self):
        self._factories: dict[str, type[BaseModel]] = {}

    def register_factory(self, shape_type: str, cls: type[BaseModel]) -> None:
        if shape_type not in self._factories:
            self._factories[shape_type] = cls

    def create_object(
        self, data: dict, parent: CadDocument | None = None
    ) -> PythonJcadObject | None:
        object_type = data.get("shape", None)
        name: str = data.get("name", None)
        meta = data.get("shapeMetadata", None)
        if object_type and object_type in self._factories:
            Model = self._factories[object_type]
            args = {}
            params = data["parameters"]
            for field_name, field in Model.model_fields.items():
                # Generated models may use Python-safe field names (for
                # example Type_1) while retaining the JSON name as its alias.
                key = field.alias or field_name
                if key in params:
                    args[key] = params[key]
            obj_params = Model(**args)
            return PythonJcadObject(
                parent=parent,
                name=name,
                shape=object_type,
                parameters=obj_params,
                metadata=meta,
            )

        return None


OBJECT_FACTORY = ObjectFactoryManager()

OBJECT_FACTORY.register_factory(Parts.Part__Any.value, IAny)
OBJECT_FACTORY.register_factory(Parts.Part__Box.value, IBox)
OBJECT_FACTORY.register_factory(Parts.Part__Cone.value, ICone)
OBJECT_FACTORY.register_factory(Parts.Part__Cut.value, ICut)
OBJECT_FACTORY.register_factory(Parts.Part__Cylinder.value, ICylinder)
OBJECT_FACTORY.register_factory(Parts.Part__Extrusion.value, IExtrusion)
OBJECT_FACTORY.register_factory(Parts.Part__MultiCommon.value, IIntersection)
OBJECT_FACTORY.register_factory(Parts.Part__MultiFuse.value, IFuse)
OBJECT_FACTORY.register_factory(Parts.Part__Sphere.value, ISphere)
OBJECT_FACTORY.register_factory(Parts.Part__Torus.value, ITorus)
OBJECT_FACTORY.register_factory(Parts.Sketcher__SketchObject.value, ISketchObject)
OBJECT_FACTORY.register_factory(Parts.Part__Chamfer.value, IChamfer)
OBJECT_FACTORY.register_factory(Parts.Part__Fillet.value, IFillet)
