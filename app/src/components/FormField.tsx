import { useId, type ReactNode } from 'react';
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { cn } from '@/lib/utils';
import { Input, Label, type InputProps } from './ui/input';

/** RHF + Zod in one call. */
export function useZodForm<S extends z.ZodType<FieldValues, FieldValues>>(schema: S, defaultValues?: DefaultValues<z.input<S>>) {
  return useForm<z.input<S>, unknown, z.output<S>>({ resolver: zodResolver(schema as never) as never, defaultValues, mode: 'onSubmit' });
}

export interface FieldRenderProps {
  id: string;
  invalid: boolean;
  'aria-invalid': boolean | undefined;
  'aria-describedby': string | undefined;
}

export interface FormFieldProps<T extends FieldValues> {
  form: UseFormReturn<T, unknown, never> | UseFormReturn<T>;
  name: Path<T>;
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  /** Props for the default <Input>. */
  inputProps?: InputProps;
  /** Custom control. Use `form.register` / `Controller` yourself and spread `field` for a11y. */
  render?: (field: FieldRenderProps) => ReactNode;
}

/** Label + control + error text. Sets aria-invalid on the control when the field has an error (TC-S01-29). */
export function FormField<T extends FieldValues>({ form, name, label, hint, required, className, inputProps, render }: FormFieldProps<T>) {
  const id = useId();
  const err = name.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], form.formState.errors) as { message?: string } | undefined;
  const invalid = !!err;
  const describedBy = invalid ? `${id}-err` : hint ? `${id}-hint` : undefined;
  const field: FieldRenderProps = { id, invalid, 'aria-invalid': invalid || undefined, 'aria-describedby': describedBy };
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="ml-0.5 text-bad">*</span>}
      </Label>
      {render ? render(field) : <Input id={id} aria-invalid={field['aria-invalid']} aria-describedby={describedBy} {...inputProps} {...form.register(name)} />}
      {invalid ? (
        <p id={`${id}-err`} className="text-[12.5px] font-medium text-bad">{err?.message || 'Invalid value'}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[12.5px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Plain (non-RHF) field wrapper for controlled forms. */
export function Field({ label, error, hint, children, className, htmlFor, required }: { label: ReactNode; error?: string; hint?: ReactNode; children: ReactNode; className?: string; htmlFor?: string; required?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}{required && <span className="ml-0.5 text-bad">*</span>}</Label>
      {children}
      {error ? <p className="text-[12.5px] font-medium text-bad">{error}</p> : hint ? <p className="text-[12.5px] text-muted">{hint}</p> : null}
    </div>
  );
}
