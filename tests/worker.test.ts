import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';

import { _Box } from '../packages/occ-worker/src/occapi/box';
import { _Chamfer } from '../packages/occ-worker/src/occapi/chamfer';
import { setShapesFactory } from '../packages/occ-worker/src/occapi/common';
import { _Extrude } from '../packages/occ-worker/src/occapi/extrude';
import { _Fillet } from '../packages/occ-worker/src/occapi/fillet';
import { _SketchObject } from '../packages/occ-worker/src/occapi/sketchObject';

const root = resolve(__dirname, '..');
const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
const boxParameters = {
  Length: 10,
  Width: 10,
  Height: 10,
  Placement: placement
};
const content = {
  objects: [
    {
      name: 'box',
      visible: true,
      shape: 'Part::Box',
      parameters: boxParameters
    }
  ]
};
const sketchParameters = {
  AttachmentOffset: placement,
  Geometry: [
    {
      TypeId: 'Part::GeomCircle',
      CenterX: 0,
      CenterY: 0,
      CenterZ: 0,
      NormalX: 0,
      NormalY: 0,
      NormalZ: 1,
      AngleXU: 0,
      Radius: 2
    }
  ],
  Placement: placement
};
const extrusionContent = {
  objects: [
    {
      name: 'sketch',
      visible: true,
      shape: 'Sketcher::SketchObject',
      parameters: sketchParameters
    }
  ]
};

let oc: any;

beforeAll(async () => {
  const modulePath = resolve(
    root,
    'packages/opencascade/lib/jupytercad.opencascade.js'
  );
  const wasmPath = resolve(
    root,
    'packages/opencascade/lib/jupytercad.opencascade.wasm'
  );
  const ModuleModule = require(modulePath);
  const Module = ModuleModule.default ?? ModuleModule;
  oc = await Module({ wasmBinary: readFileSync(wasmPath) });
  (globalThis as any).self = globalThis;
  (globalThis as any).occ = oc;
  setShapesFactory('Part::Box', ((args: any, jcadContent: any) => ({
    occShape: _Box(args, jcadContent)
  })) as any);
  setShapesFactory('Sketcher::SketchObject', ((
    args: any,
    jcadContent: any
  ) => ({
    occShape: _SketchObject(args, jcadContent)
  })) as any);
});

afterAll(() => {
  delete (globalThis as any).occ;
});

function volume(shape: any): number {
  const properties = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_1(shape, properties, false, false, false);
  return properties.Mass();
}

function area(shape: any): number {
  const properties = new oc.GProp_GProps_1();
  oc.BRepGProp.SurfaceProperties_1(shape, properties, false, false);
  return properties.Mass();
}

function expectClose(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
    1e-8 * Math.max(1, Math.abs(expected))
  );
}

function fillet(edge: any, radius = 1): any {
  return _Fillet(
    { Base: 'box', Edge: edge, Radius: radius, Placement: placement } as any,
    content as any
  );
}

function chamfer(edge: any, distance = 0.5): any {
  return _Chamfer(
    { Base: 'box', Edge: edge, Dist: distance, Placement: placement } as any,
    content as any
  );
}

function directFillet(r1: number, r2: number, edgeIndex = 1): any {
  const base = _Box(boxParameters as any, content as any);
  const map = new oc.TopTools_IndexedMapOfShape_1();
  oc.TopExp.MapShapes_1(base, oc.TopAbs_ShapeEnum.TopAbs_EDGE, map);
  const edge = oc.TopoDS.Edge_1(map.FindKey(edgeIndex + 1));
  const builder = new oc.BRepFilletAPI_MakeFillet(base, oc.ChFi3d_FilletShape);
  builder.Add_3(r1, r2, edge);
  builder.Build(new oc.Message_ProgressRange_1());
  return builder.Shape();
}

function directChamfer(
  d1: number,
  d2: number,
  edgeIndex = 1,
  faceIndex?: number
): any {
  const base = _Box(boxParameters as any, content as any);
  const edgeMap = new oc.TopTools_IndexedMapOfShape_1();
  oc.TopExp.MapShapes_1(base, oc.TopAbs_ShapeEnum.TopAbs_EDGE, edgeMap);
  const edge = oc.TopoDS.Edge_1(edgeMap.FindKey(edgeIndex + 1));
  const builder = new oc.BRepFilletAPI_MakeChamfer(base);
  if (faceIndex === undefined) {
    const ancestors = new oc.TopTools_IndexedDataMapOfShapeListOfShape_1();
    oc.TopExp.MapShapesAndAncestors(
      base,
      oc.TopAbs_ShapeEnum.TopAbs_EDGE,
      oc.TopAbs_ShapeEnum.TopAbs_FACE,
      ancestors
    );
    const faces = ancestors.FindFromIndex(ancestors.FindIndex(edge));
    builder.Add_3(d1, d2, edge, oc.TopoDS.Face_1(faces.First_1()));
  } else {
    const faceMap = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(base, oc.TopAbs_ShapeEnum.TopAbs_FACE, faceMap);
    builder.Add_3(
      d1,
      d2,
      edge,
      oc.TopoDS.Face_1(faceMap.FindKey(faceIndex + 1))
    );
  }
  builder.Build(new oc.Message_ProgressRange_1());
  return builder.Shape();
}

function extrude(options: Record<string, unknown> = {}): any {
  return _Extrude(
    {
      Base: 'sketch',
      Dir: [0, 0, 1],
      LengthFwd: 3,
      LengthRev: 0,
      Solid: true,
      Placement: placement,
      ...options
    } as any,
    extrusionContent as any
  );
}

function expectCylinder(
  shape: any,
  expectedZMin: number,
  expectedZMax: number
): void {
  expect(shape).toBeDefined();
  const height = expectedZMax - expectedZMin;
  expectClose(volume(shape), Math.PI * 4 * height);

  const properties = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_1(shape, properties, false, false, false);
  const center = properties.CentreOfMass();
  expectClose(center.X(), 0);
  expectClose(center.Y(), 0);
  expectClose(center.Z(), (expectedZMin + expectedZMax) * 0.5);
}

describe('per-edge fillet and chamfer workers', () => {
  it('preserves plain-entry geometry when per-edge values are defaulted', () => {
    const plainFillet = fillet([1], 2);
    const defaultedFillet = fillet([{ index: 1 }], 2);
    expectClose(volume(defaultedFillet), volume(plainFillet));
    expectClose(area(defaultedFillet), area(plainFillet));

    const plainChamfer = chamfer([1], 0.5);
    const defaultedChamfer = chamfer([{ index: 1 }], 0.5);
    expectClose(volume(defaultedChamfer), volume(plainChamfer));
    expectClose(area(defaultedChamfer), area(plainChamfer));
  });

  it('uses r1 as the default for r2 and d1 as the default for d2', () => {
    const filletResult = fillet([{ index: 1, r1: 2 }], 1);
    const filletReference = directFillet(2, 2);
    expectClose(volume(filletResult), volume(filletReference));
    expectClose(area(filletResult), area(filletReference));

    const chamferResult = chamfer([{ index: 1, d1: 0.5 }], 1);
    const chamferReference = directChamfer(0.5, 0.5);
    expectClose(volume(chamferResult), volume(chamferReference));
    expectClose(area(chamferResult), area(chamferReference));
  });

  it('matches independent FreeCAD 26.3 reference geometry', () => {
    // Generated with FreeCAD 26.3 Shape.makeFillet/makeChamfer on Edge2 of
    // a 10 x 10 x 10 Part::Box. Edge2 is worker index 1 (zero-based).
    const cases = [
      {
        name: 'constant fillet',
        actual: fillet([{ index: 1, r1: 2, r2: 2 }]),
        volume: 991.4159265358978,
        area: 589.6991118430775
      },
      {
        name: 'variable fillet',
        actual: fillet([{ index: 1, r1: 5, r2: 2 }]),
        volume: 971.7037996049152,
        area: 578.9910862731715
      },
      {
        name: 'symmetric chamfer',
        actual: chamfer([{ index: 1, d1: 0.5, d2: 0.5 }]),
        volume: 998.75,
        area: 596.8210678118654
      },
      {
        name: 'asymmetric chamfer',
        actual: chamfer([{ index: 1, d1: 2, d2: 1 }]),
        volume: 989.9999999999999,
        area: 590.3606797749978
      }
    ];

    for (const testCase of cases) {
      expectClose(volume(testCase.actual), testCase.volume);
      expectClose(area(testCase.actual), testCase.area);
    }
  });

  it('honors an explicit chamfer reference face', () => {
    const actual = chamfer([{ index: 1, d1: 2, d2: 1, face: 0 }]);
    const reference = directChamfer(2, 1, 1, 0);
    expectClose(volume(actual), volume(reference));
    expectClose(area(actual), area(reference));
  });

  it('builds mixed plain and per-edge entries', () => {
    const actual = fillet([0, { index: 1, r1: 2, r2: 1 }], 1);
    const base = _Box(boxParameters as any, content as any);
    const map = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(base, oc.TopAbs_ShapeEnum.TopAbs_EDGE, map);
    const builder = new oc.BRepFilletAPI_MakeFillet(
      base,
      oc.ChFi3d_FilletShape
    );
    builder.Add_2(1, oc.TopoDS.Edge_1(map.FindKey(1)));
    builder.Add_3(2, 1, oc.TopoDS.Edge_1(map.FindKey(2)));
    builder.Build(new oc.Message_ProgressRange_1());
    const reference = builder.Shape();

    expectClose(volume(actual), volume(reference));
    expectClose(area(actual), area(reference));
  });
});

describe('FreeCAD extrusion semantics', () => {
  it('normalizes Dir for explicit lengths and defaults omitted flags to false', () => {
    const legacy = extrude({
      Dir: [0, 0, 2],
      LengthFwd: 4,
      LengthRev: 1
    });
    const explicitFalse = extrude({
      Dir: [0, 0, 2],
      LengthFwd: 4,
      LengthRev: 1,
      Reversed: false,
      Symmetric: false
    });

    expectCylinder(legacy, -1, 4);
    expectClose(volume(legacy), volume(explicitFalse));
  });

  it('uses the Dir magnitude when both lengths are zero', () => {
    expectCylinder(
      extrude({ Dir: [0, 0, 4], LengthFwd: 0, LengthRev: 0 }),
      0,
      4
    );
  });

  it('reverses the normalized extrusion direction', () => {
    expectCylinder(
      extrude({ Dir: [0, 0, 2], LengthFwd: 3, Reversed: true }),
      -3,
      0
    );
  });

  it('extrudes symmetrically and ignores LengthRev', () => {
    expectCylinder(
      extrude({
        Dir: [0, 0, 2],
        LengthFwd: 6,
        LengthRev: 99,
        Symmetric: true
      }),
      -3,
      3
    );
  });

  it('combines the Dir magnitude fallback with Symmetric', () => {
    expectCylinder(
      extrude({
        Dir: [0, 0, 4],
        LengthFwd: 0,
        LengthRev: 0,
        Symmetric: true
      }),
      -2,
      2
    );
  });

  it('rejects zero directions and zero total lengths', () => {
    expect(extrude({ Dir: [0, 0, 0] })).toBeUndefined();
    expect(extrude({ Dir: [0, 0, Number.NaN] })).toBeUndefined();
    expect(extrude({ LengthFwd: 1, LengthRev: -1 })).toBeUndefined();
  });
});
