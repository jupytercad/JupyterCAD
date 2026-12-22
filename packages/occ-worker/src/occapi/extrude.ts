import { OCC } from '@jupytercad/opencascade';
import { IExtrusion, IJCadContent } from '@jupytercad/schema';

import { getOcc } from './common';
import { IOperatorArg } from '../types';
import { setShapePlacement, getShapesFactory } from './common';

function _makeOutlines(shape: OCC.TopoDS_Shape): OCC.TopoDS_Wire[] {
  const oc = getOcc();
  const explorer = new oc.TopExp_Explorer_2(
    shape,
    oc.TopAbs_ShapeEnum.TopAbs_EDGE as any,
    oc.TopAbs_ShapeEnum.TopAbs_SHAPE as any
  );
  let edges: OCC.TopoDS_Edge[] = [];
  while (explorer.More()) {
    edges.push(oc.TopoDS.Edge_1(explorer.Current()));
    explorer.Next();
  }

  const outlines: OCC.TopoDS_Wire[] = [];
  while (edges.length > 0) {
    const wireMaker = new oc.BRepBuilderAPI_MakeWire_2(edges[0]);
    edges = edges.slice(1);
    let outline = wireMaker.Wire();
    let remaining = Infinity;
    while (edges.length < remaining) {
      remaining = edges.length;
      edges = edges.filter(edge => {
        if (outline.Closed_1()) {
          return true;
        }
        wireMaker.Add_1(edge);
        if (!wireMaker.IsDone()) {
          return true;
        }
        outline = wireMaker.Wire();
        return false;
      });
    }
    outlines.push(outline);
  }
  return outlines;
}

function _makeFaces(shape: OCC.TopoDS_Shape): OCC.TopoDS_Shape {
  const oc = getOcc();
  const faces: OCC.TopoDS_Shape[] = _makeOutlines(shape).map(outline =>
    new oc.BRepBuilderAPI_MakeFace_15(outline, false).Face()
  );

  // Areas covered by an even number of outlines are holes
  return faces.reduce((result, face) => {
    const builder = new oc.BRep_Builder();
    const compound = new oc.TopoDS_Compound();
    builder.MakeCompound(compound);
    for (const [base, tool] of [
      [result, face],
      [face, result]
    ]) {
      const cut = new oc.BRepAlgoAPI_Cut_3(
        base,
        tool,
        new oc.Message_ProgressRange_1()
      );
      builder.Add(compound, cut.Shape());
    }
    return compound;
  });
}

export function _Extrude(
  arg: IExtrusion,
  content: IJCadContent
): OCC.TopoDS_Shape | undefined {
  const { Base, Dir, LengthFwd, LengthRev, Placement, Solid } = arg;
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
    const dirVec = new oc.gp_Vec_4(Dir[0], Dir[1], Dir[2]);
    const vec = dirVec.Multiplied(LengthFwd + LengthRev);
    let baseCopy = new oc.BRepBuilderAPI_Copy_2(
      base.occShape,
      true,
      false
    ).Shape();
    if (LengthRev !== 0) {
      const mov = new oc.gp_Trsf_1();
      mov.SetTranslation_1(dirVec.Multiplied(-LengthRev));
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
        baseCopy = _makeFaces(baseCopy);
      }
    }
    const result = new oc.BRepPrimAPI_MakePrism_1(baseCopy, vec, false, true);
    return setShapePlacement(result.Shape(), Placement);
  }

  return;
}
