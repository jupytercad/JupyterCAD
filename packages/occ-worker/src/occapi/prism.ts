import { OCC } from '@jupytercad/opencascade';
import { IJCadContent, IPrism } from '@jupytercad/schema';

import { getOcc, setShapePlacement, toRad } from './common';

const MAX_SKEW_ANGLE = 89.99999;

export function _Prism(
  arg: IPrism,
  _: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { Polygon, Circumradius, Height, FirstAngle, SecondAngle, Placement } =
    arg;

  if (
    !Number.isInteger(Polygon) ||
    Polygon < 3 ||
    !Number.isFinite(Circumradius) ||
    Circumradius <= 0 ||
    !Number.isFinite(Height) ||
    Height <= 0 ||
    !Number.isFinite(FirstAngle) ||
    Math.abs(FirstAngle) > MAX_SKEW_ANGLE ||
    !Number.isFinite(SecondAngle) ||
    Math.abs(SecondAngle) > MAX_SKEW_ANGLE
  ) {
    throw new Error('Invalid prism parameters');
  }

  const oc = getOcc();
  const wire = new oc.BRepBuilderAPI_MakeWire_1();

  for (let index = 0; index < Polygon; index++) {
    const startAngle = (2 * Math.PI * index) / Polygon;
    const endAngle = (2 * Math.PI * (index + 1)) / Polygon;
    const edge = new oc.BRepBuilderAPI_MakeEdge_3(
      new oc.gp_Pnt_3(
        Circumradius * Math.cos(startAngle),
        Circumradius * Math.sin(startAngle),
        0
      ),
      new oc.gp_Pnt_3(
        Circumradius * Math.cos(endAngle),
        Circumradius * Math.sin(endAngle),
        0
      )
    );
    if (!edge.IsDone()) {
      throw new Error('Failed to build the prism base edges');
    }
    wire.Add_1(edge.Edge());
    if (!wire.IsDone()) {
      throw new Error('Failed to build the prism base wire');
    }
  }

  const face = new oc.BRepBuilderAPI_MakeFace_15(wire.Wire(), true);
  if (!face.IsDone()) {
    throw new Error('Failed to build the prism base face');
  }

  const prism = new oc.BRepPrimAPI_MakePrism_1(
    face.Face(),
    new oc.gp_Vec_4(
      Height * Math.tan(toRad(FirstAngle)),
      Height * Math.tan(toRad(SecondAngle)),
      Height
    ),
    false,
    true
  );
  if (!prism.IsDone()) {
    throw new Error('Failed to build the prism');
  }

  return setShapePlacement(prism.Shape(), Placement);
}
