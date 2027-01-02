import Ajv from 'ajv';
import { describe, expect, it } from '@jest/globals';

import forms from '../packages/schema/lib/_interface/forms.json';
import jcadSchema from '../packages/schema/src/schema/jcad.json';

const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };

describe('3.1 chamfer and fillet schemas', () => {
  it('uses array-only Edge fields with mixed item entries', () => {
    for (const [type, title] of [
      ['Part::Chamfer', 'IChamferEdge'],
      ['Part::Fillet', 'IFilletEdge']
    ]) {
      const edge = (forms as any)[type].properties.Edge;
      expect(edge.type).toBe('array');
      expect(edge.anyOf).toBeUndefined();
      expect(edge.items.anyOf.map((item: any) => item.type)).toEqual([
        'number',
        'object'
      ]);
      expect(edge.items.anyOf[1].title).toBe(title);
    }
  });

  it('validates new entries and rejects unnormalized legacy scalars', () => {
    // fcType is a JupyterCAD extension keyword used by the form registry.
    const ajv = new Ajv({ strict: false });
    const cases = [
      {
        type: 'Part::Chamfer',
        parameters: { Base: 'box', Dist: 0.2, Placement: placement }
      },
      {
        type: 'Part::Fillet',
        parameters: { Base: 'box', Radius: 0.2, Placement: placement }
      }
    ];

    for (const { type, parameters } of cases) {
      const validate = ajv.compile((forms as any)[type]);
      expect(validate({ ...parameters, Edge: 4 })).toBe(false);
      expect(validate({ ...parameters, Edge: [4] })).toBe(true);
      expect(validate({ ...parameters, Edge: [{ index: 4 }] })).toBe(true);
      expect(validate({ ...parameters, Edge: [{}] })).toBe(false);
      expect(validate({ ...parameters, Edge: [-1] })).toBe(false);
    }
  });

  it('keeps the unreleased schema version at 3.1.0', () => {
    expect(jcadSchema.properties.schemaVersion.default).toBe('3.1.0');
  });
});

describe('sphere and torus angle schemas', () => {
  const ajv = new Ajv({ strict: false });
  const validateSphere = ajv.compile((forms as any)['Part::Sphere']);
  const validateTorus = ajv.compile((forms as any)['Part::Torus']);
  const sphere = (Angle1: number, Angle2: number, Angle3: number) => ({
    Radius: 1,
    Angle1,
    Angle2,
    Angle3,
    Placement: placement
  });
  const torus = (Angle1: number, Angle2: number, Angle3: number) => ({
    Radius1: 3,
    Radius2: 1,
    Angle1,
    Angle2,
    Angle3,
    Placement: placement
  });

  it('enforces the FreeCAD angle bounds', () => {
    expect(validateSphere(sphere(-90, 90, 360))).toBe(true);
    expect(validateSphere(sphere(-91, 90, 360))).toBe(false);
    expect(validateSphere(sphere(91, 90, 360))).toBe(false);
    expect(validateSphere(sphere(-90, -91, 360))).toBe(false);
    expect(validateSphere(sphere(-90, 91, 360))).toBe(false);
    expect(validateSphere(sphere(-90, 90, -1))).toBe(false);
    expect(validateSphere(sphere(-90, 90, 361))).toBe(false);

    expect(validateTorus(torus(-180, 180, 360))).toBe(true);
    expect(validateTorus(torus(-181, 180, 360))).toBe(false);
    expect(validateTorus(torus(181, 180, 360))).toBe(false);
    expect(validateTorus(torus(-180, -181, 360))).toBe(false);
    expect(validateTorus(torus(-180, 181, 360))).toBe(false);
    expect(validateTorus(torus(-180, 180, -1))).toBe(false);
    expect(validateTorus(torus(-180, 180, 361))).toBe(false);
  });

  it('uses the inclusive zero property bound for angular spans', () => {
    // FreeCAD's property constraint includes zero; preserve that bound.
    expect(validateSphere(sphere(-90, 90, 0))).toBe(true);
    expect(validateTorus(torus(-180, 180, 0))).toBe(true);
  });
});

describe('extrusion schema', () => {
  it('keeps Reversed and Symmetric optional with false defaults', () => {
    const extrusion = (forms as any)['Part::Extrusion'];
    expect(extrusion.required).not.toContain('Reversed');
    expect(extrusion.required).not.toContain('Symmetric');
    expect(extrusion.properties.Reversed.default).toBe(false);
    expect(extrusion.properties.Symmetric.default).toBe(false);

    const validate = new Ajv({ strict: false }).compile(extrusion);
    const parameters = {
      Base: 'sketch',
      Dir: [0, 0, 1],
      LengthFwd: 10,
      LengthRev: 0,
      Solid: true,
      Placement: placement
    };
    expect(validate(parameters)).toBe(true);
    expect(validate({ ...parameters, Reversed: true, Symmetric: true })).toBe(
      true
    );
  });
});
