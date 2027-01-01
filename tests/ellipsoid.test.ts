import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';

import { _Ellipsoid } from '../packages/occ-worker/src/occapi/ellipsoid';

const root = resolve(__dirname, '..');
const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
const content = { objects: [] };
const defaults = {
  Radius1: 2,
  Radius2: 4,
  Radius3: 4,
  Angle1: -90,
  Angle2: 90,
  Angle3: 360,
  Placement: placement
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
});

afterAll(() => {
  delete (globalThis as any).occ;
  delete (globalThis as any).self;
});

function ellipsoid(parameters: Record<string, unknown> = {}): any {
  return _Ellipsoid({ ...defaults, ...parameters } as any, content as any);
}

function volume(shape: any): number {
  const properties = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_2(shape, properties, 1e-10, false, false);
  return properties.Mass();
}

function centerOfMass(shape: any): number[] {
  const properties = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_2(shape, properties, 1e-10, false, false);
  const center = properties.CentreOfMass();
  return [center.X(), center.Y(), center.Z()];
}

function expectClose(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
    1e-7 * Math.max(1, Math.abs(expected))
  );
}

describe('ellipsoid worker', () => {
  it('builds the default FreeCAD ellipsoid', () => {
    const shape = ellipsoid();
    expectClose(volume(shape), (128 * Math.PI) / 3);
    for (const coordinate of centerOfMass(shape)) {
      expectClose(coordinate, 0);
    }
  });

  it('matches analytical volumes for latitude and azimuth trims', () => {
    const half = ellipsoid({ Radius3: 6, Angle1: 0, Angle2: 90 });
    expectClose(volume(half), 32 * Math.PI);
    const halfCenter = centerOfMass(half);
    expectClose(halfCenter[0], 0);
    expectClose(halfCenter[1], 0);
    expectClose(halfCenter[2], 0.75);

    const quarter = ellipsoid({ Radius3: 6, Angle3: 90 });
    expectClose(volume(quarter), 16 * Math.PI);
  });

  it('supports the legacy zero third radius', () => {
    expectClose(volume(ellipsoid({ Radius3: 0 })), (128 * Math.PI) / 3);
    expectClose(volume(ellipsoid({ Radius3: 5e-8 })), (128 * Math.PI) / 3);
  });

  it('applies placement after the non-uniform scale', () => {
    const shape = ellipsoid({
      Radius3: 6,
      Angle1: 0,
      Angle2: 90,
      Placement: {
        Position: [10, 20, 30],
        Axis: [0, 1, 0],
        Angle: 90
      }
    });
    expectClose(volume(shape), 32 * Math.PI);
    const center = centerOfMass(shape);
    expectClose(center[0], 10.75);
    expectClose(center[1], 20);
    expectClose(center[2], 30);
  });

  it('rejects invalid and degenerate parameters', () => {
    const invalidParameters = [
      { Radius1: 0 },
      { Radius1: 5e-8 },
      { Radius2: 0 },
      { Radius2: 5e-8 },
      { Radius3: -1 },
      { Radius1: Number.NaN },
      { Radius2: Number.POSITIVE_INFINITY },
      { Angle1: -91 },
      { Angle1: 91, Angle2: 92 },
      { Angle1: -92, Angle2: -91 },
      { Angle2: 91 },
      { Angle1: 90, Angle2: -90 },
      { Angle1: 0, Angle2: 0 },
      { Angle3: 0 },
      { Angle3: 361 }
    ];
    for (const parameters of invalidParameters) {
      expect(ellipsoid(parameters)).toBeUndefined();
    }
  });
});
