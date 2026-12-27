import { OCC } from '@jupytercad/opencascade';
import { IIntersection, IJCadContent } from '@jupytercad/schema';

import { getOcc } from './common';
import { IOperatorArg } from '../types';
import { setShapePlacement, getShapesFactory } from './common';

export function _Intersection(
  arg: IIntersection,
  content: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const oc = getOcc();
  const { Shapes, Placement } = arg;
  if (Shapes.length < 2) {
    return;
  }

  const occShapes: OCC.TopoDS_Shape[] = [];
  const shapesFactory = getShapesFactory();
  for (const name of Shapes) {
    const baseObject = content.objects.filter(obj => obj.name === name);
    if (baseObject.length === 0) {
      return;
    }
    const baseShape = baseObject[0].shape;
    if (!baseShape || !shapesFactory[baseShape]) {
      return;
    }
    const base = shapesFactory[baseShape]?.(
      baseObject[0].parameters as IOperatorArg,
      content
    );
    if (!base || !base.occShape) {
      return;
    }
    occShapes.push(base.occShape);
    baseObject[0].visible = false;
  }

  let commonShape = occShapes[0];
  for (let i = 1; i < occShapes.length; i++) {
    const operator = new oc.BRepAlgoAPI_Common_3(
      commonShape,
      occShapes[i],
      new oc.Message_ProgressRange_1()
    );
    if (!operator.IsDone()) {
      return;
    }
    commonShape = operator.Shape();
  }

  return setShapePlacement(commonShape, Placement);
}
