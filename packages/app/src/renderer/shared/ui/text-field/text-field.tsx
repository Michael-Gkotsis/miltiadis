import { FieldError } from 'react-aria-components/FieldError';
import { Input } from 'react-aria-components/Input';
import { Label } from 'react-aria-components/Label';
import { Text } from 'react-aria-components/Text';
import { TextField as AriaTextField } from 'react-aria-components/TextField';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.tsx';
import styles from './text-field.module.css';

export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Why the value cannot be used: shown under the field and read with it. */
  readonly error?: string;
  /** How the field reads what is typed: shown under it and read with it. */
  readonly description?: string;
  readonly placeholder?: string;
  /** Only for a field that a press opens, where typing is what comes next. */
  readonly autoFocus?: boolean;
  /** For references and coordinates, whose digits line up. */
  readonly isMono?: boolean;
  readonly isDisabled?: boolean;
  /** The label is only read out, where the placeholder and the place say the same. */
  readonly isLabelHidden?: boolean;
}

/** What the browser would add to a typed reference: all of it off. */
const NO_AIDS = { autoComplete: 'off', spellCheck: 'false' } as const;

/** One line of text with its label; `Enter` submits the form it stands in. */
export function TextField(all: TextFieldProps) {
  const { label, error, description, placeholder, isMono, isLabelHidden = false, ...props } = all;
  return (
    <AriaTextField
      {...props}
      // A field keeps the keys to itself, so `Esc` first gives them back to the map or the dialog.
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.target instanceof HTMLElement) event.target.blur();
        event.continuePropagation();
      }}
      isInvalid={error !== undefined}
      validationBehavior="aria"
      {...NO_AIDS}
      className={styles['field'] ?? ''}
    >
      <Label className={styles['label'] ?? ''}>
        {isLabelHidden ? <VisuallyHidden>{label}</VisuallyHidden> : label}
      </Label>
      <Input
        {...(placeholder === undefined ? {} : { placeholder })}
        className={`${styles['input'] ?? ''} ${isMono === true ? (styles['mono'] ?? '') : ''}`}
      />
      <FieldError className={styles['error'] ?? ''}>{error}</FieldError>
      {description !== undefined && (
        <Text slot="description" className={styles['description'] ?? ''}>
          {description}
        </Text>
      )}
    </AriaTextField>
  );
}
