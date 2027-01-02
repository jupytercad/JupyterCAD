import { OCC } from '@jupytercad/opencascade';
import { IJCadContent, ISphere } from '@jupytercad/schema';

import { getOcc } from './common';
import { setShapePlacement, toRad } from './common';

export function _Sphere(
  arg: ISphere,
  _: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { Radius, Angle1, Angle2, Angle3, Placement } = arg;
  if (
    ![Angle1, Angle2, Angle3].every(Number.isFinite) ||
    Angle1 < -90 ||
    Angle1 > 90 ||
    Angle2 < -90 ||
    Angle2 > 90 ||
    Angle3 < 0 ||
    Angle3 > 360
  ) {
    throw new Error('Sphere angles are out of range');
  }

  const oc = getOcc();
  const sphere = new oc.BRepPrimAPI_MakeSphere_4(
    Radius,
    toRad(Angle1),
    toRad(Angle2),
    toRad(Angle3)
  );
  const shape = sphere.Shape();
  return setShapePlacement(shape, Placement);
}
