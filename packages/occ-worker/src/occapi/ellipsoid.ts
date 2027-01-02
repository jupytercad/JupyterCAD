import { OCC } from '@jupytercad/opencascade';
import { IEllipsoid, IJCadContent } from '@jupytercad/schema';

import { getOcc, setShapePlacement, toRad } from './common';

const PRECISION_CONFUSION = 1e-7;

export function _Ellipsoid(
  arg: IEllipsoid,
  _: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { Radius1, Radius2, Radius3, Angle1, Angle2, Angle3, Placement } = arg;

  if (
    ![Radius1, Radius2, Radius3, Angle1, Angle2, Angle3].every(
      Number.isFinite
    ) ||
    Radius1 < PRECISION_CONFUSION ||
    Radius2 < PRECISION_CONFUSION ||
    Radius3 < 0 ||
    Angle1 < -90 ||
    Angle1 > 90 ||
    Angle2 < -90 ||
    Angle2 > 90 ||
    Angle1 >= Angle2 ||
    Angle3 <= 0 ||
    Angle3 > 360
  ) {
    return;
  }

  // FreeCAD historically used Radius3 = 0 to mean Radius3 = Radius2.
  const radiusY = Radius3 >= PRECISION_CONFUSION ? Radius3 : Radius2;
  const scaleY = radiusY / Radius2;
  const scaleZ = Radius1 / Radius2;
  if (!Number.isFinite(scaleY) || !Number.isFinite(scaleZ)) {
    return;
  }

  const oc = getOcc();
  const sphere = new oc.BRepPrimAPI_MakeSphere_4(
    Radius2,
    toRad(Angle1),
    toRad(Angle2),
    toRad(Angle3)
  );
  if (sphere.Shape().IsNull()) {
    return;
  }

  // Match FreeCAD: scale the X radius by 1, then scale Y and Z relative to
  // Radius2. Apply Placement only after the non-uniform transform.
  const transform = new oc.gp_GTrsf_1();
  transform.SetValue(1, 1, 1);
  transform.SetValue(2, 1, 0);
  transform.SetValue(3, 1, 0);
  transform.SetValue(1, 2, 0);
  transform.SetValue(2, 2, scaleY);
  transform.SetValue(3, 2, 0);
  transform.SetValue(1, 3, 0);
  transform.SetValue(2, 3, 0);
  transform.SetValue(3, 3, scaleZ);

  const ellipsoid = new oc.BRepBuilderAPI_GTransform_2(
    sphere.Shape(),
    transform,
    true
  );
  if (!ellipsoid.IsDone() || ellipsoid.Shape().IsNull()) {
    return;
  }

  return setShapePlacement(ellipsoid.Shape(), Placement);
}
