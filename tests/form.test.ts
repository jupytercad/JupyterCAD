import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import CustomArrayField from '../packages/base/src/panelview/customarrayfield';
import forms from '../packages/schema/lib/_interface/forms.json';

const require = createRequire(import.meta.url);
const FormModule = require('@rjsf/core');
const Form = FormModule.default ?? FormModule;
const validatorModule = require('@rjsf/validator-ajv8');
const validator = validatorModule.default ?? validatorModule;

const placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
const chamfer = (forms as any)['Part::Chamfer'];
const mixedItems = chamfer.properties.Edge.items;

function renderForm(schema: any, formData: any) {
  return renderToStaticMarkup(
    React.createElement(Form, {
      schema: { ...schema, additionalProperties: true },
      formData,
      validator,
      fields: { ArrayField: CustomArrayField },
      liveValidate: true,
      onSubmit: () => undefined
    })
  );
}

function walk(element: any, callback: (element: any) => void): void {
  if (!element || typeof element !== 'object') {
    return;
  }
  if (Array.isArray(element)) {
    element.forEach(child => walk(child, callback));
    return;
  }
  callback(element);
  if (element.props?.children) {
    walk(element.props.children, callback);
  }
}

function inputsOf(element: any): any[] {
  const inputs: any[] = [];
  walk(element, child => {
    if (child.type === 'input') {
      inputs.push(child);
    }
  });
  return inputs;
}

function buttonsOf(element: any): any[] {
  const buttons: any[] = [];
  walk(element, child => {
    if (child.type === 'button') {
      buttons.push(child);
    }
  });
  return buttons;
}

function fieldProps(formData: any[], items: any = mixedItems) {
  const changes: any[][] = [];
  return {
    changes,
    props: {
      formData,
      name: 'Edge',
      required: true,
      schema: { description: 'edges', items },
      onChange: (value: any[]) => changes.push(value),
      onBlur: () => undefined
    }
  };
}

describe('per-edge array forms', () => {
  it('renders uniform rows without the old top-level options', () => {
    const html = renderForm(chamfer, {
      Base: 'box',
      Edge: [0, { index: 1, d1: 2 }],
      Dist: 0.2,
      Placement: placement
    });

    expect(html.match(/array-item-object/g)).toHaveLength(2);
    expect(html).toContain('placeholder="auto"');
    expect(html).not.toContain('Option 1');
    expect(html).not.toContain('Option 2');
    expect(html).not.toContain('validationErrors');
  });

  it('uses clear schema titles for per-edge property labels', () => {
    const chamferHtml = renderForm(chamfer, {
      Base: 'box',
      Edge: [{ index: 1, d1: 2, d2: 1, face: 0 }],
      Dist: 0.2,
      Placement: placement
    });
    expect(chamferHtml).toContain('Chamfer edge index');
    expect(chamferHtml).toContain('Distance (reference face)');
    expect(chamferHtml).toContain('Distance (other face)');
    expect(chamferHtml).toContain('Reference face');

    const filletHtml = renderForm((forms as any)['Part::Fillet'], {
      Base: 'box',
      Edge: [{ index: 1, r1: 0.2, r2: 0.1 }],
      Radius: 0.2,
      Placement: placement
    });
    expect(filletHtml).toContain('Fillet edge index');
    expect(filletHtml).toContain('Start radius');
    expect(filletHtml).toContain('End radius');
  });

  it('keeps each remove control in the same row container as its inputs', () => {
    const { props } = fieldProps([0, { index: 1 }]);
    const element = CustomArrayField(props as any);
    const rows: any[] = [];
    walk(element, child => {
      if (child.props?.className === 'array-item array-item-mixed') {
        rows.push(child);
      }
    });

    expect(rows).toHaveLength(2);
    for (const row of rows) {
      const childClasses = React.Children.toArray(row.props.children).map(
        (child: any) => child.props?.className
      );
      expect(childClasses).toContain('array-item-object');
      expect(childClasses).toContain('array-item-remove');
    }
  });

  it('preserves plain indices and converts them when a distance is entered', () => {
    const { props, changes } = fieldProps([0, 1]);
    const inputs = inputsOf(CustomArrayField(props as any));

    inputs[0].props.onChange({ target: { value: '5' } });
    expect(changes[0]).toEqual([5, 1]);

    inputs[1].props.onChange({ target: { value: '3' } });
    expect(changes[1]).toEqual([{ index: 0, d1: 3 }, 1]);
  });

  it('adds an empty index entry and removes individual entries', () => {
    const { props, changes } = fieldProps([0, { index: 1 }]);
    const element = CustomArrayField(props as any);
    const buttons = buttonsOf(element);
    expect(buttons.length).toBeGreaterThan(0);

    // The Add button is the last button; remove buttons precede it.
    buttons[buttons.length - 1].props.onClick();
    expect(changes[0]).toEqual([0, { index: 1 }, { index: undefined }]);

    const remove = buttons[0];
    remove.props.onClick();
    expect(changes[1]).toEqual([{ index: 1 }]);
  });

  it('lets the user fill the index of a newly added entry', () => {
    const { props, changes } = fieldProps([{ index: undefined }]);
    const inputs = inputsOf(CustomArrayField(props as any));
    expect(inputs[0].props.value).toBe('');

    inputs[0].props.onChange({ target: { value: '4' } });
    expect(changes[0]).toEqual([{ index: 4 }]);
  });

  it('does not add mixed-array controls to ordinary arrays', () => {
    const { props } = fieldProps(['a', 'b'], { type: 'string' });
    const element = CustomArrayField(props as any);
    expect(buttonsOf(element)).toHaveLength(0);
  });
});
