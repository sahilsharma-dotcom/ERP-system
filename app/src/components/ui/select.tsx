import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { inputClass } from './input';

export interface SelectOption { value: string; label: string; disabled?: boolean }

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  options: SelectOption[];
  placeholder?: string;
  inputSize?: 'md' | 'lg';
}

/**
 * Styled native <select>: accessible, mobile-native picker, and trivially testable
 * with `user.selectOptions`. Prefer it for forms; use Combobox for long searchable lists.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ options, placeholder, className, inputSize = 'md', ...props }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(inputClass, inputSize === 'lg' ? 'h-12 text-[15px]' : 'h-10', 'appearance-none pr-9', className)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
  </div>
));
Select.displayName = 'Select';
