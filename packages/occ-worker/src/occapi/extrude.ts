import { OCC } from '@jupytercad/opencascade';
import { IExtrusion, IJCadContent } from '@jupytercad/schema';

import { getOcc } from './common';
import { IOperatorArg } from '../types';
import { setShapePlacement, getShapesFactory } from './common';

// Match the OCCT Precision::Confusion() checks used by FreeCAD.
const PRECISION_CONFUSION = 1e-7;

export function _Extrude(
  arg: IExtrusion,
  content: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const {
    Base,
    Dir,
    LengthFwd,
    LengthRev,
    Placement,
    Solid,
    Reversed = false,
    Symmetric = false
  } = arg;
  const oc = getOcc();
  const baseObject = content.objects.filter(obj => obj.name === Base);

  if (baseObject.length === 0) {
    return;
  }
  const baseShape = baseObject[0].shape;
  const shapesFactory = getShapesFactory();
  if (baseShape && shapesFactory[baseShape]) {
    const base = shapesFactory[baseShape]?.(
      baseObject[0].parameters as IOperatorArg,
      content
    );
    if (!base || !base.occShape) {
      return;
    }
    const directionLength = Math.hypot(Dir[0], Dir[1], Dir[2]);
    if (
      !Number.isFinite(directionLength) ||
      directionLength < PRECISION_CONFUSION ||
      !Number.isFinite(LengthFwd) ||
      !Number.isFinite(LengthRev)
    ) {
      throw new Error('Invalid extrusion direction or lengths');
    }

    let lengthFwd = LengthFwd;
    let lengthRev = LengthRev;
    if (
      Math.abs(lengthFwd) < PRECISION_CONFUSION &&
      Math.abs(lengthRev) < PRECISION_CONFUSION
    ) {
      lengthFwd = directionLength;
    }
    if (Symmetric) {
      lengthRev = lengthFwd * 0.5;
      lengthFwd *= 0.5;
    }

    const totalLength = lengthFwd + lengthRev;
    if (
      !Number.isFinite(totalLength) ||
      Math.abs(totalLength) < PRECISION_CONFUSION
    ) {
      throw new Error('The total extrusion length must not be 0');
    }

    const directionScale = (Reversed ? -1 : 1) / directionLength;
    const dirVec = new oc.gp_Vec_4(
      Dir[0] * directionScale,
      Dir[1] * directionScale,
      Dir[2] * directionScale
    );
    const vec = dirVec.Multiplied(totalLength);
    let baseCopy = new oc.BRepBuilderAPI_Copy_2(
      base.occShape,
      true,
      false
    ).Shape();
    if (lengthRev !== 0) {
      const mov = new oc.gp_Trsf_1();
      mov.SetTranslation_1(dirVec.Multiplied(-lengthRev));
      const loc = new oc.TopLoc_Location_2(mov);
      baseCopy.Move(loc, true);
    }

    if (Solid) {
      const xp = new oc.TopExp_Explorer_2(
        baseCopy,
        oc.TopAbs_ShapeEnum.TopAbs_FACE as any,
        oc.TopAbs_ShapeEnum.TopAbs_SHAPE as any
      );
      if (xp.More()) {
        //source shape has faces. Just extrude as-is.
      } else {
        const wireEx = new oc.TopExp_Explorer_2(
          baseCopy,
          oc.TopAbs_ShapeEnum.TopAbs_EDGE as any,
          oc.TopAbs_ShapeEnum.TopAbs_SHAPE as any
        );
        const wireMaker = new oc.BRepBuilderAPI_MakeWire_1();
        while (wireEx.More()) {
          const ed = oc.TopoDS.Edge_1(wireEx.Current());
          wireMaker.Add_1(ed);
          wireEx.Next();
        }

        const wire = wireMaker.Wire();
        const faceMaker = new oc.BRepBuilderAPI_MakeFace_15(wire, false);
        baseCopy = faceMaker.Face();
      }
    }
    const result = new oc.BRepPrimAPI_MakePrism_1(baseCopy, vec, false, true);
    return setShapePlacement(result.Shape(), Placement);
  }

  return;
}
