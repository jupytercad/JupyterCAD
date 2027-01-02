import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';

import { _Cone } from '../packages/occ-worker/src/occapi/cone';

const root = resolve(__dirname, '..');
const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
const content = { objects: [] };
const defaults = {
  Radius1: 1,
  Radius2: 0.5,
  Height: 1,
  Angle: 360,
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

function cone(parameters: Record<string, unknown> = {}): any {
  return _Cone({ ...defaults, ...parameters } as any, content as any);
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

describe('cone worker', () => {
  it('builds a cone with a pointed top', () => {
    const shape = cone({ Radius1: 1, Radius2: 0 });
    expectClose(volume(shape), Math.PI / 3);
    const center = centerOfMass(shape);
    expectClose(center[0], 0);
    expectClose(center[1], 0);
    expectClose(center[2], 0.25);
  });

  it('builds a cone with a pointed bottom', () => {
    const shape = cone({ Radius1: 0, Radius2: 1 });
    expectClose(volume(shape), Math.PI / 3);
    const center = centerOfMass(shape);
    expectClose(center[0], 0);
    expectClose(center[1], 0);
    expectClose(center[2], 0.75);
  });

  it('rejects negative, non-finite, and degenerate radii', () => {
    const invalidParameters = [
      { Radius1: 0, Radius2: 0 },
      { Radius1: -1 },
      { Radius2: -1 },
      { Radius1: Number.NaN },
      { Radius2: Number.NaN },
      { Radius1: Number.POSITIVE_INFINITY },
      { Radius2: Number.POSITIVE_INFINITY }
    ];
    for (const parameters of invalidParameters) {
      expect(() => cone(parameters)).toThrow();
    }
  });
});
