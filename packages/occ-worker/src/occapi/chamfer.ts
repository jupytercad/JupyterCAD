import { OCC } from '@jupytercad/opencascade';
import { IChamfer, IJCadContent } from '@jupytercad/schema';

import { getOcc } from './common';
import { IOperatorArg } from '../types';
import { setShapePlacement, getShapesFactory } from './common';

export function _Chamfer(
  arg: IChamfer,
  content: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { Base, Edge, Dist, Placement } = arg;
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
    // Captured in a const so the narrowing persists inside closures below
    const occShape = base.occShape;

    const mapOfShape = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(
      occShape,
      oc.TopAbs_ShapeEnum.TopAbs_EDGE as any,
      mapOfShape
    );

    const chamferBuilder = new oc.BRepFilletAPI_MakeChamfer(occShape);
    const edgeList = Array.isArray(Edge) ? Edge : [Edge];

    // Lazily built map of edge -> adjacent faces, used to resolve the
    // reference face of asymmetric (per-edge distance) chamfers
    let ancestorMap: any = null;
    let faceMap: any = null;
    const referenceFace = (e: any, faceIndex?: number) => {
      if (faceIndex !== undefined) {
        if (!faceMap) {
          faceMap = new oc.TopTools_IndexedMapOfShape_1();
          oc.TopExp.MapShapes_1(
            occShape,
            oc.TopAbs_ShapeEnum.TopAbs_FACE as any,
            faceMap
          );
        }
        return oc.TopoDS.Face_1(faceMap.FindKey(faceIndex + 1));
      }
      if (!ancestorMap) {
        ancestorMap = new oc.TopTools_IndexedDataMapOfShapeListOfShape_1();
        oc.TopExp.MapShapesAndAncestors(
          occShape,
          oc.TopAbs_ShapeEnum.TopAbs_EDGE as any,
          oc.TopAbs_ShapeEnum.TopAbs_FACE as any,
          ancestorMap
        );
      }
      const ancestors = ancestorMap.FindFromIndex(ancestorMap.FindIndex(e));
      return oc.TopoDS.Face_1(ancestors.First_1());
    };

    for (const entry of edgeList) {
      const edgeIndex = typeof entry === 'number' ? entry : entry.index;
      const e = oc.TopoDS.Edge_1(mapOfShape.FindKey(edgeIndex + 1));
      if (typeof entry === 'number') {
        // Plain index: symmetric chamfer from the global Dist parameter
        chamferBuilder.Add_2(Dist, e);
      } else {
        // Per-edge distances override the global Dist; d2 defaults to d1
        // (symmetric chamfer) and d1 defaults to Dist
        const d1 = entry.d1 ?? Dist;
        const face = referenceFace(e, entry.face);
        chamferBuilder.Add_3(d1, entry.d2 ?? d1, e, face);
      }
    }

    chamferBuilder.Build(new oc.Message_ProgressRange_1());

    if (chamferBuilder.IsDone()) {
      return setShapePlacement(chamferBuilder.Shape(), Placement);
    } else {
      console.error('Failed to create chamfer');
    }
  }
}
