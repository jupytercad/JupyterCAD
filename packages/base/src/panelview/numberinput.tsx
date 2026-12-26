import * as React from 'react';

/**
 * Evaluate a sum such as "10/4" or "2*(3+1)".
 * Returns undefined if the text is not a valid sum.
 */
export function evaluateSum(text: string): number | undefined {
  const tokens = text.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|\S/gi) ?? [];
  let index = 0;

  const factor = (): number => {
    const token = tokens[index++];
    if (token === '-') {
      return -factor();
    }
    if (token === '+') {
      return factor();
    }
    if (token === '(') {
      const value = sum();
      return tokens[index++] === ')' ? value : NaN;
    }
    return token === undefined ? NaN : Number(token);
  };
  const product = (): number => {
    let value = factor();
    while (tokens[index] === '*' || tokens[index] === '/') {
      value = tokens[index++] === '*' ? value * factor() : value / factor();
    }
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (tokens[index] === '+' || tokens[index] === '-') {
      value = tokens[index++] === '+' ? value + product() : value - product();
    }
    return value;
  };

  const result = sum();
  return index === tokens.length && Number.isFinite(result)
    ? result
    : undefined;
}

interface IProps {
  id?: string;
  value?: number | string | null;
  required?: boolean;
  onChange: (value: number | string) => void;
  onBlur?: (id: string, value: any) => void;
  onFocus?: (id: string, value: any) => void;
}

export function NumberInput(props: IProps): JSX.Element {
  const { id = '', value, required, onChange, onBlur, onFocus } = props;
  const [text, setText] = React.useState<string>();

  return (
    <input
      id={id || undefined}
      type="text"
      inputMode="decimal"
      required={required}
      value={text ?? value ?? ''}
      onChange={e => {
        setText(e.target.value);
        onChange(evaluateSum(e.target.value) ?? e.target.value);
      }}
      onFocus={() => onFocus?.(id, value)}
      onBlur={() => {
        setText(undefined);
        onBlur?.(id, value);
      }}
    />
  );
}
