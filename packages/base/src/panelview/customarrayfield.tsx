import React from 'react';

interface IProps {
  formData?: any[];
  name: string;
  required: boolean;
  schema: any;
  errorSchema?: { [key: string]: any };
  onChange: (updatedValue: any[]) => void;
  onBlur: (name: string, value: any) => void;
}

const mixedItemSchemas = (items: any): { number: any; object: any } | null => {
  if (!items?.anyOf) {
    return null;
  }
  const number = items.anyOf.find((s: any) => s.type === 'number');
  const object = items.anyOf.find((s: any) => s.type === 'object');
  return number && object ? { number, object } : null;
};

const CustomArrayField: React.FC<IProps> = props => {
  const {
    formData = [],
    name,
    required,
    schema,
    errorSchema = {},
    onChange,
    onBlur
  } = props;

  const handleInputChange = (index: number, value: any) => {
    const updatedValue = [...formData];
    updatedValue[index] = value;
    onChange(updatedValue);
  };

  const handleObjectPropertyChange = (
    index: number,
    property: string,
    rawValue: string,
    plainIndex?: number
  ) => {
    const updatedValue = [...formData];
    const parsed = rawValue === '' ? undefined : parseFloat(rawValue);
    if (rawValue !== '' && Number.isNaN(parsed)) {
      return;
    }
    if (plainIndex !== undefined) {
      if (property === 'index') {
        updatedValue[index] = parsed === undefined ? null : parsed;
      } else {
        const next: any = { index: plainIndex };
        if (parsed !== undefined) {
          next[property] = parsed;
        }
        updatedValue[index] = next;
      }
    } else {
      const current = { ...(updatedValue[index] ?? {}) };
      if (parsed === undefined) {
        delete current[property];
      } else {
        current[property] = parsed;
      }
      updatedValue[index] = current;
    }
    onChange(updatedValue);
  };

  const renderObjectInputField = (
    value: any,
    index: number,
    itemSchema: any
  ) => {
    const properties = itemSchema.properties ?? {};
    const requiredProps: string[] = itemSchema.required ?? [];
    const isPlain = typeof value !== 'object' || value === null;
    const obj = isPlain ? { index: value } : (value ?? {});
    const plainIndex = isPlain ? (value as number) : undefined;
    return (
      <fieldset className="array-item-object">
        {Object.entries(properties).map(([prop, propSchema]: [string, any]) => (
          <div key={prop} className="array-item-property">
            <label>
              {propSchema.title ?? prop}
              {requiredProps.includes(prop) ? (
                <span className="required">*</span>
              ) : null}
            </label>
            <input
              type="number"
              step="any"
              value={obj[prop] ?? ''}
              placeholder={
                obj[prop] === undefined && prop !== 'index' ? 'auto' : undefined
              }
              required={requiredProps.includes(prop)}
              onChange={e =>
                handleObjectPropertyChange(
                  index,
                  prop,
                  e.target.value,
                  plainIndex
                )
              }
              onBlur={() => onBlur(name, value)}
            />
            {propSchema.description ? (
              <p className="field-description">{propSchema.description}</p>
            ) : null}
          </div>
        ))}
      </fieldset>
    );
  };

  const labels =
    schema.items?.type === 'number' && formData.length === 3
      ? ['X', 'Y', 'Z']
      : [];

  const renderInputField = (value: any, index: number) => {
    const mixed = mixedItemSchemas(schema.items);
    if (mixed) {
      return renderObjectInputField(value, index, mixed.object);
    }
    const { enum: enumOptions, type: itemType } = schema.items || {};
    if (enumOptions) {
      return (
        <select
          value={value || ''}
          required={required}
          onChange={e => handleInputChange(index, e.target.value)}
          onBlur={() => onBlur(name, value)}
        >
          {enumOptions.map((option: string, i: number) => (
            <option key={i} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    } else if (itemType === 'number') {
      return (
        <input
          type="number"
          aria-label={`${name} ${labels[index] ?? index + 1}`}
          value={value}
          step="any"
          required={required}
          onChange={e =>
            handleInputChange(
              index,
              e.target.value === '' ? null : parseFloat(e.target.value)
            )
          }
          onBlur={() => onBlur(name, value)}
        />
      );
    } else if (itemType === 'boolean') {
      return (
        <input
          type="checkbox"
          checked={!!value}
          onChange={e => handleInputChange(index, e.target.checked)}
          onBlur={() => onBlur(name, value)}
        />
      );
    } else {
      return (
        <input
          type="text"
          value={value}
          required={required}
          onChange={e => handleInputChange(index, e.target.value)}
          onBlur={() => onBlur(name, value)}
        />
      );
    }
  };

  const mixed = mixedItemSchemas(schema.items);

  const handleAdd = () => {
    if (mixed) {
      onChange([...formData, { index: undefined }]);
    }
  };

  const handleRemove = (index: number) => {
    onChange(formData.filter((_, i) => i !== index));
  };

  return (
    <fieldset>
      <legend>{name}</legend>
      <p className="field-description">{schema.description}</p>
      <div className="custom-array-wrapper">
        {formData.map((value: any, index: number) => (
          <div
            key={index}
            className={mixed ? 'array-item array-item-mixed' : 'array-item'}
          >
            {labels[index] && <label>{labels[index]}</label>}
            {renderInputField(value, index)}

            {errorSchema?.[index]?.__errors?.length > 0 && (
              <div className="validationErrors">
                {errorSchema?.[index]?.__errors.map(
                  (error: string, errorIndex: number) => (
                    <div key={`${index}-${errorIndex}`} className="error">
                      {error}
                    </div>
                  )
                )}
              </div>
            )}
            {mixed ? (
              <button
                type="button"
                className="array-item-remove"
                aria-label="Remove item"
                title="Remove item"
                onClick={() => handleRemove(index)}
              >
                ×
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {mixed ? (
        <button
          type="button"
          className="jp-Dialog-button jp-mod-styled"
          onClick={handleAdd}
        >
          <div className="jp-Dialog-buttonLabel">
            Add {(name ?? 'item').toLowerCase()}
          </div>
        </button>
      ) : null}
    </fieldset>
  );
};

export default CustomArrayField;
