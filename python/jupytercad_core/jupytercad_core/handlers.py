import json
from pathlib import Path

import tornado
from jupyter_server.base.handlers import APIHandler
from jupyter_server.utils import ApiPath, to_os_path, url_path_join

from .schema import SCHEMA_VERSION


class JCadExportHandler(APIHandler):
    @tornado.web.authenticated
    def post(self):
        body = self.get_json_body()

        file_name = body["path"]
        export_name = body["newName"]

        root_dir = Path(self.contents_manager.root_dir).resolve()
        file_name = Path(to_os_path(ApiPath(file_name), str(root_dir)))
        export_path = file_name.parent / export_name
        if export_path.exists():
            raise tornado.web.HTTPError(409, f"{export_name} already exists")

        file_type = file_name.suffix[1:].lower()
        # STL files can be binary, latin-1 keeps every byte as one character
        encoding = "latin-1" if file_type == "stl" else "utf-8"
        with open(file_name, "r", encoding=encoding, newline="") as fobj:
            file_content = fobj.read()

        jcad = dict(
            schemaVersion=SCHEMA_VERSION,
            objects=[
                dict(
                    name=Path(export_name).stem,
                    visible=True,
                    shape="Part::Any",
                    parameters=dict(
                        Content=file_content,
                        Type=file_type,
                        Color="#808080",
                        Placement=dict(Position=[0, 0, 0], Axis=[0, 0, 1], Angle=0),
                    ),
                )
            ],
            metadata={},
            options={},
            outputs={},
        )

        with open(export_path, "w") as fobj:
            fobj.write(json.dumps(jcad, indent=2))

        self.finish(json.dumps({"done": True}))


def setup_handlers(web_app):
    host_pattern = ".*$"

    base_url = web_app.settings["base_url"]
    route_pattern = url_path_join(base_url, "jupytercad", "export")
    handlers = [(route_pattern, JCadExportHandler)]
    web_app.add_handlers(host_pattern, handlers)
