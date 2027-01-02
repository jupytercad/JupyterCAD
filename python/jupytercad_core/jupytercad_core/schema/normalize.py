"""Normalization helpers for loading JupyterCAD documents."""

import math
from typing import Any, Dict

from packaging.version import Version


def normalize_jcad_content(content: Dict[str, Any]) -> Dict[str, Any]:
    """Wrap legacy scalar chamfer/fillet ``Edge`` values in arrays.

    Schema 3.1.0 stores edges as arrays, while older documents could store a
    single edge as a number. Other objects and parameter values are preserved.

    Schema 3.1.0 also normalizes the extrusion direction. Older documents
    scaled the lengths by the length of ``Dir``, so scale them once here.
    """
    if not isinstance(content, dict) or not isinstance(content.get("objects"), list):
        return content

    before_310 = Version(str(content.get("schemaVersion", "3.0.0"))) < Version("3.1.0")

    objects = []
    for obj in content["objects"]:
        if not isinstance(obj, dict):
            objects.append(obj)
            continue

        parameters = obj.get("parameters")
        if (
            before_310
            and obj.get("shape") == "Part::Extrusion"
            and isinstance(parameters, dict)
            and isinstance(parameters.get("Dir"), list)
            and type(parameters.get("LengthFwd")) in (int, float)
            and type(parameters.get("LengthRev")) in (int, float)
            and (parameters["LengthFwd"] != 0 or parameters["LengthRev"] != 0)
        ):
            scale = math.hypot(*parameters["Dir"])
            objects.append(
                {
                    **obj,
                    "parameters": {
                        **parameters,
                        "LengthFwd": parameters["LengthFwd"] * scale,
                        "LengthRev": parameters["LengthRev"] * scale,
                    },
                }
            )
            continue

        edge = parameters.get("Edge") if isinstance(parameters, dict) else None
        if obj.get("shape") in ("Part::Chamfer", "Part::Fillet") and type(edge) in (
            int,
            float,
        ):
            obj = {
                **obj,
                "parameters": {**parameters, "Edge": [edge]},
            }
        objects.append(obj)

    return {**content, "objects": objects}
