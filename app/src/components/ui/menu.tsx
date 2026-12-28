import type { ReactNode } from 'react';
import * as M from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export const MenuGroup = M.Group;
export const MenuRadioGroup = M.RadioGroup;

export function MenuContent({ children, align = 'end', className, label }: { children: ReactNode; align?: 'start' | 'end' | 'center'; className?: string; label?: string }) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={8} aria-label={label} className={cn('z-50 min-w-56 rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)] animate-pop', className)}>
        {children}
      </M.Content>
    </M.Portal>
  );
}

const itemCls = 'flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] text-ink-2 outline-none data-[highlighted]:bg-brand-soft data-[highlighted]:text-ink data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted';

export const MenuItem = ({ className, ...p }: M.DropdownMenuItemProps) => <M.Item className={cn(itemCls, className)} {...p} />;

export const MenuRadioItem = ({ className, children, ...p }: M.DropdownMenuRadioItemProps) => (
  <M.RadioItem className={cn(itemCls, 'pr-8 relative', className)} {...p}>
    {children}
    <M.ItemIndicator className="absolute right-2.5 size-2 rounded-full bg-brand" />
  </M.RadioItem>
);

export const MenuLabel = ({ className, ...p }: M.DropdownMenuLabelProps) => <M.Label className={cn('eyebrow px-2.5 pb-1 pt-2', className)} {...p} />;
export const MenuSeparator = () => <M.Separator className="-mx-1.5 my-1.5 h-px bg-line" />;
