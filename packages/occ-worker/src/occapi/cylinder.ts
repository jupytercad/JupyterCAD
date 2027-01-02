import { OCC } from '@jupytercad/opencascade';
import { ICylinder, IJCadContent } from '@jupytercad/schema';

import { getOcc } from './common';
import { setShapePlacement, toRad } from './common';

const MAX_SKEW_ANGLE = 89.99999;

function getBottomFace(
  oc: OCC.OpenCascadeInstance,
  shape: OCC.TopoDS_Shape,
  height: number
): OCC.TopoDS_Face {
  const explorer = new oc.TopExp_Explorer_2(
    shape,
    oc.TopAbs_ShapeEnum.TopAbs_FACE as any,
    oc.TopAbs_ShapeEnum.TopAbs_SHAPE as any
  );
  const tolerance = 1e-7 * Math.max(1, height);

  while (explorer.More()) {
    const face = oc.TopoDS.Face_1(explorer.Current());
    const properties = new oc.GProp_GProps_1();
    oc.BRepGProp.SurfaceProperties_1(face, properties, false, false);
    if (Math.abs(properties.CentreOfMass().Z()) <= tolerance) {
      return face;
    }
    explorer.Next();
  }

  throw new Error('Could not find the cylinder base face');
}

export function _Cylinder(
  arg: ICylinder,
  _: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { Radius, Height, Angle, Placement, FirstAngle, SecondAngle } = arg;
  const firstAngle = FirstAngle ?? 0;
  const secondAngle = SecondAngle ?? 0;
  if (
    !Number.isFinite(firstAngle) ||
    !Number.isFinite(secondAngle) ||
    Math.abs(firstAngle) > MAX_SKEW_ANGLE ||
    Math.abs(secondAngle) > MAX_SKEW_ANGLE
  ) {
    return;
  }

  const oc = getOcc();

  let shape: OCC.TopoDS_Shape;
  if (firstAngle === 0 && secondAngle === 0) {
    // Preserve the original construction for existing documents and for the
    // default case, including its topology and performance characteristics.
    shape = new oc.BRepPrimAPI_MakeCylinder_2(
      Radius,
      Height,
      toRad(Angle)
    ).Shape();
  } else {
    // FreeCAD's FirstAngle/SecondAngle are Prism skew angles, not additional
    // sector angles. Prism the bottom face along the tilted extrusion vector;
    // this also works for partial cylinders because the template retains the
    // requested angular span.
    const template = new oc.BRepPrimAPI_MakeCylinder_2(
      Radius,
      Height,
      toRad(Angle)
    ).Shape();
    const bottomFace = getBottomFace(oc, template, Height);
    const direction = new oc.gp_Vec_4(
      Height * Math.tan(toRad(firstAngle)),
      Height * Math.tan(toRad(secondAngle)),
      Height
    );
    shape = new oc.BRepPrimAPI_MakePrism_1(
      bottomFace,
      direction,
      false,
      true
    ).Shape();
  }

  return setShapePlacement(shape, Placement);
}
