import { OCC } from '@jupytercad/opencascade';
import { ITube, IJCadContent } from '@jupytercad/schema';

import { getOcc, setShapePlacement, toRad } from './common';

export function _Tube(
  arg: ITube,
  _: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { OuterRadius, InnerRadius, Height, Placement } = arg;
  if (
    OuterRadius <= 0 ||
    Height <= 0 ||
    InnerRadius < 0 ||
    InnerRadius >= OuterRadius
  ) {
    return;
  }

  const oc = getOcc();
  const outer = new oc.BRepPrimAPI_MakeCylinder_2(
    OuterRadius,
    Height,
    toRad(360)
  ).Shape();

  if (InnerRadius === 0) {
    return setShapePlacement(outer, Placement);
  }

  const inner = new oc.BRepPrimAPI_MakeCylinder_2(
    InnerRadius,
    Height,
    toRad(360)
  ).Shape();
  const operator = new oc.BRepAlgoAPI_Cut_3(
    outer,
    inner,
    new oc.Message_ProgressRange_1()
  );
  if (!operator.IsDone()) {
    return;
  }

  return setShapePlacement(operator.Shape(), Placement);
}
