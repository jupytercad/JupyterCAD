/**
 * Normalize legacy JupyterCAD content before it enters the shared model.
 *
 * Schema 3.1.0 stores chamfer and fillet edges as arrays. Older documents
 * could store a single edge as a number, so wrap that value in a one-item
 * array while leaving all other values untouched.
 */
export function normalizeJCadContent<T>(content: T): T {
  const value = content as any;
  if (!Array.isArray(value?.objects)) {
    return content;
  }

  const objects = value.objects.map((obj: any) => {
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
