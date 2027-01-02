import { OCC } from '@jupytercad/opencascade';
import { IJCadContent, IWedge } from '@jupytercad/schema';

import { getOcc, setShapePlacement } from './common';

const PRECISION_CONFUSION = 1e-7;

export function _Wedge(
  arg: IWedge,
  _: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const {
    Xmin,
    Ymin,
    Zmin,
    X2min,
    Z2min,
    Xmax,
    Ymax,
    Zmax,
    X2max,
    Z2max,
    Placement
  } = arg;
  const values = [
    Xmin,
    Ymin,
    Zmin,
    X2min,
    Z2min,
    Xmax,
    Ymax,
    Zmax,
    X2max,
    Z2max
  ];

  if (
    values.some(value => !Number.isFinite(value)) ||
    Xmax - Xmin < PRECISION_CONFUSION ||
    Ymax - Ymin < PRECISION_CONFUSION ||
    Zmax - Zmin < PRECISION_CONFUSION ||
    Z2max - Z2min < 0 ||
    X2max - X2min < 0
  ) {
    throw new Error('Invalid wedge parameters');
  }

  const oc = getOcc();
  const axes = new oc.gp_Ax2_3(
    new oc.gp_Pnt_3(0, 0, 0),
    new oc.gp_Dir_4(0, 0, 1)
  );
  const wedge = new oc.BRepPrim_Wedge_4(
    axes,
    Xmin,
    Ymin,
    Zmin,
    Z2min,
    X2min,
    Xmax,
    Ymax,
    Zmax,
    Z2max,
    X2max
  );
  const solidMaker = new oc.BRepBuilderAPI_MakeSolid_1();
  solidMaker.Add(wedge.Shell());
  if (!solidMaker.IsDone()) {
    throw new Error('Failed to build the wedge');
  }

  return setShapePlacement(solidMaker.Solid(), Placement);
}
