import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { JupyterCadDoc } from '../packages/schema/src/doc';
import { JupyterCadModel } from '../packages/schema/src/model';
import { normalizeJCadContent } from '../packages/schema/src/normalize';

const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
const root = fileURLToPath(new URL('..', import.meta.url));

function content() {
  return {
    schemaVersion: '3.0.0',
    objects: [
      {
        name: 'chamfer',
        visible: true,
        shape: 'Part::Chamfer',
        parameters: { Base: 'box', Edge: 12, Dist: 0.2, Placement: placement }
      },
      {
        name: 'fillet',
        visible: true,
        shape: 'Part::Fillet',
        parameters: { Base: 'box', Edge: 8, Radius: 0.2, Placement: placement }
      },
      {
        name: 'array',
        visible: true,
        shape: 'Part::Chamfer',
        parameters: {
          Base: 'box',
          Edge: [1, { index: 2, d1: 0.3 }],
          Dist: 0.2,
          Placement: placement
        }
      },
      {
        name: 'other',
        visible: true,
        shape: 'Part::Box',
        parameters: { Edge: 4 }
      }
    ],
    options: {}
  };
}

const documents: JupyterCadDoc[] = [];
afterEach(() => {
  documents.splice(0).forEach(document => document.dispose());
});

describe('legacy edge normalization', () => {
  it('wraps only scalar chamfer/fillet edges and does not mutate input', () => {
    const source = content();
    const snapshot = JSON.stringify(source);
    const normalized = normalizeJCadContent(source);

    expect(normalized.objects[0].parameters.Edge).toEqual([12]);
    expect(normalized.objects[1].parameters.Edge).toEqual([8]);
    expect(normalized.objects[2].parameters.Edge).toEqual([
      1,
      { index: 2, d1: 0.3 }
    ]);
    expect(normalized.objects[3].parameters.Edge).toBe(4);
    expect(JSON.stringify(source)).toBe(snapshot);
    expect(normalizeJCadContent({})).toEqual({});
    expect(normalizeJCadContent(null)).toBeNull();
  });

  it('normalizes string and object inputs in JupyterCadDoc.setSource', () => {
    for (const input of [JSON.stringify(content()), content()]) {
      const document = new JupyterCadDoc();
      documents.push(document);
      document.setSource(input as any);

      expect(document.objects[0].parameters?.Edge).toEqual([12]);
      expect(document.objects[1].parameters?.Edge).toEqual([8]);
      expect(document.objects[2].parameters?.Edge).toEqual([
        1,
        { index: 2, d1: 0.3 }
      ]);
      expect(document.objects[3].parameters?.Edge).toBe(4);
    }
  });

  it('normalizes before JupyterCadModel.fromString adds objects', () => {
    let added: any[] = [];
    const model = {
      sharedModel: {
        transact: (callback: () => void) => callback(),
        addObjects: (objects: any[]) => {
          added = objects;
        },
        setOptions: () => undefined
      },
      dirty: false
    };

    JupyterCadModel.prototype.fromString.call(
      model as any,
      JSON.stringify(content())
    );

    expect(added[0].parameters.Edge).toEqual([12]);
    expect(added[1].parameters.Edge).toEqual([8]);
    expect(added[2].parameters.Edge).toEqual([1, { index: 2, d1: 0.3 }]);
    expect(model.dirty).toBe(true);
  });

  it('normalizes the legacy edges in the shipped examples', () => {
    const examples = [
      ['pawn.jcad', [12, 7]],
      ['screwdriver.jcad', [8]]
    ] as const;

    for (const [filename, expected] of examples) {
      const source = JSON.parse(
        readFileSync(resolve(root, 'examples', filename), 'utf8')
      );
      const normalized = normalizeJCadContent(source);
      const edges = normalized.objects
        .filter(object =>
          ['Part::Chamfer', 'Part::Fillet'].includes(object.shape)
        )
        .map(object => object.parameters.Edge);

      expect(edges).toEqual(expected.map(edge => [edge]));
    }
  });
});
