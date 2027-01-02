/**
 * Normalize legacy JupyterCAD content before it enters the shared model.
 *
 * Schema 3.1.0 stores chamfer and fillet edges as arrays. Older documents
 * could store a single edge as a number, so wrap that value in a one-item
 * array while leaving all other values untouched.
 *
 * Schema 3.1.0 also normalizes the extrusion direction. Older documents
 * scaled the lengths by the length of Dir, so scale them once here.
 */
export function normalizeJCadContent<T>(content: T): T {
  const value = content as any;
  if (!Array.isArray(value?.objects)) {
    return content;
  }

  const [major, minor] = String(value.schemaVersion ?? '3.0.0')
    .split('.')
    .map(Number);
  const before310 = major < 3 || (major === 3 && minor < 1);

  const objects = value.objects.map((obj: any) => {
    const parameters = obj?.parameters;
    if (
      before310 &&
      obj?.shape === 'Part::Extrusion' &&
      Array.isArray(parameters?.Dir) &&
      typeof parameters.LengthFwd === 'number' &&
      typeof parameters.LengthRev === 'number' &&
      (parameters.LengthFwd !== 0 || parameters.LengthRev !== 0)
    ) {
      const scale = Math.hypot(...parameters.Dir);
      return {
        ...obj,
        parameters: {
          ...parameters,
          LengthFwd: parameters.LengthFwd * scale,
          LengthRev: parameters.LengthRev * scale
        }
      };
    }
    const edge = obj?.parameters?.Edge;
    if (
      (obj?.shape === 'Part::Chamfer' || obj?.shape === 'Part::Fillet') &&
      typeof edge === 'number'
    ) {
      return {
        ...obj,
        parameters: { ...obj.parameters, Edge: [edge] }
      };
    }
    return obj;
  });

  return { ...value, objects };
}
