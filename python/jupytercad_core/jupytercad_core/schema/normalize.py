"""Normalization helpers for loading JupyterCAD documents."""

from typing import Any, Dict


def normalize_jcad_content(content: Dict[str, Any]) -> Dict[str, Any]:
    """Wrap legacy scalar chamfer/fillet ``Edge`` values in arrays.

    Schema 3.1.0 stores edges as arrays, while older documents could store a
    single edge as a number. Other objects and parameter values are preserved.
    """
    if not isinstance(content, dict) or not isinstance(content.get("objects"), list):
        return content

    objects = []
    for obj in content["objects"]:
        if not isinstance(obj, dict):
            objects.append(obj)
            continue

        parameters = obj.get("parameters")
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
