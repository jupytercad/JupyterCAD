import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';

import { _Sphere } from '../packages/occ-worker/src/occapi/sphere';
import { _Torus } from '../packages/occ-worker/src/occapi/torus';

const root = resolve(__dirname, '..');
const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
const content = { objects: [] };
const sphereDefaults = {
  Radius: 1,
  Angle1: -90,
  Angle2: 90,
  Angle3: 360,
  Placement: placement
};
const torusDefaults = {
  Radius1: 3,
  Radius2: 1,
  Angle1: -180,
  Angle2: 180,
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

function sphere(parameters: Record<string, unknown> = {}): any {
  return _Sphere({ ...sphereDefaults, ...parameters } as any, content as any);
}

function torus(parameters: Record<string, unknown> = {}): any {
  return _Torus({ ...torusDefaults, ...parameters } as any, content as any);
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

describe('sphere angle constraints', () => {
  it('builds a full sphere at the latitude boundaries', () => {
    expectClose(volume(sphere()), (4 * Math.PI) / 3);
  });

  it('builds a hemisphere with ordered latitudes', () => {
    const shape = sphere({ Angle1: 0, Angle2: 90 });
    expectClose(volume(shape), (2 * Math.PI) / 3);
    const center = centerOfMass(shape);
    expectClose(center[0], 0);
    expectClose(center[1], 0);
    expectClose(center[2], 0.375);
  });

  it('rejects invalid sphere angles', () => {
    const invalidParameters = [
      { Angle1: -91 },
      { Angle1: 91 },
      { Angle2: -91 },
      { Angle2: 91 },
      { Angle3: -1 },
      { Angle3: 361 },
      { Angle1: Number.NaN },
      { Angle2: Number.POSITIVE_INFINITY },
      { Angle3: Number.NaN }
    ];
    for (const parameters of invalidParameters) {
      expect(() => sphere(parameters)).toThrow();
    }
  });
});

describe('torus angle constraints', () => {
  it('builds a full torus at the angle boundaries', () => {
    expectClose(volume(torus()), 6 * Math.PI ** 2);
  });

  it('builds partial torus segments', () => {
    expectClose(volume(torus({ Angle3: 180 })), 3 * Math.PI ** 2);
    expectClose(
      volume(torus({ Angle1: -180, Angle2: 0, Angle3: 360 })),
      3 * Math.PI ** 2
    );
  });

  it('rejects invalid torus angles', () => {
    const invalidParameters = [
      { Angle1: -181 },
      { Angle1: 181 },
      { Angle2: -181 },
      { Angle2: 181 },
      { Angle3: -1 },
      { Angle3: 361 },
      { Angle1: Number.NaN },
      { Angle2: Number.POSITIVE_INFINITY },
      { Angle3: Number.NaN }
    ];
    for (const parameters of invalidParameters) {
      expect(() => torus(parameters)).toThrow();
    }
  });
});
