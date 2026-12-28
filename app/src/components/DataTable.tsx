import { useMemo, useState, type ReactNode } from 'react';
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { EmptyState } from './EmptyState';
import { Skeleton } from './ui/misc';

export interface Column<T> {
  key: string;
  header: string;
  /** Primitive value used for sorting, filtering and CSV. */
  accessor: (row: T) => string | number | null | undefined;
  /** Custom cell renderer; defaults to the accessor value. */
  cell?: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  /** CSV value override, or false to exclude the column from CSV. */
  csv?: false | ((row: T) => string | number);
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Show "Export CSV"; file name without extension. */
  csvName?: string;
  emptyMessage?: string;
  emptyIcon?: ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  toolbar?: ReactNode;
  initialSort?: { key: string; desc?: boolean };
  loading?: boolean;
  footer?: ReactNode;
  className?: string;
  dense?: boolean;
}

const csvEscape = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadCsv(name: string, header: string[], lines: (string | number | null | undefined)[][]): void {
  const text = [header, ...lines].map((l) => l.map(csvEscape).join(',')).join('\n') + '\n';
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** ERP list table: sort, global filter, paginate, CSV export of the FILTERED rows (TC-S01-21..25). */
export function DataTable<T>({
  data, columns, rowKey, pageSize = 10, searchable = true, searchPlaceholder = 'Search…', csvName, emptyMessage = 'Nothing to show yet',
  emptyIcon, onRowClick, rowClassName, toolbar, initialSort, loading, footer, className, dense,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSort ? [{ id: initialSort.key, desc: !!initialSort.desc }] : []);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });

  const defs = useMemo<ColumnDef<T>[]>(
    () => columns.map((c) => ({
      id: c.key,
      header: c.header,
      accessorFn: (r: T) => c.accessor(r) ?? '',
      enableSorting: c.sortable !== false,
      cell: (ctx) => (c.cell ? c.cell(ctx.row.original) : (c.accessor(ctx.row.original) ?? '—')),
      sortUndefined: 'last',
      sortDescFirst: false,
    })),
    [columns],
  );

  const table = useReactTable({
    data, columns: defs, state: { sorting, globalFilter, pagination },
    onSortingChange: setSorting, onGlobalFilterChange: (v) => { setGlobalFilter(v); setPagination((p) => ({ ...p, pageIndex: 0 })); },
    onPaginationChange: setPagination, getRowId: (r) => rowKey(r),
    globalFilterFn: (row, _id, value: string) => {
      const q = value.trim().toLowerCase();
      if (!q) return true;
      return columns.some((c) => String(c.accessor(row.original) ?? '').toLowerCase().includes(q));
    },
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(),
  });

  const filtered = table.getPrePaginationRowModel().rows;
  const total = filtered.length;
  const { pageIndex } = table.getState().pagination;
  const from = total === 0 ? 0 : pageIndex * pagination.pageSize + 1;
  const to = Math.min(total, (pageIndex + 1) * pagination.pageSize);

  const exportCsv = () => {
    const cols = columns.filter((c) => c.csv !== false);
    downloadCsv(csvName ?? 'export', cols.map((c) => c.header), filtered.map((r) => cols.map((c) => (typeof c.csv === 'function' ? c.csv(r.original) : c.accessor(r.original)))));
  };

  const align = (a?: string) => (a === 'right' ? 'text-right justify-end' : a === 'center' ? 'text-center justify-center' : 'text-left');

  return (
    <div className={cn('card overflow-hidden', className)}>
      {(searchable || csvName || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          {searchable && (
            <div className="w-full max-w-xs">
              <Input type="search" role="searchbox" aria-label="Search table" placeholder={searchPlaceholder} leading={<Search />} value={globalFilter} onChange={(e) => table.setGlobalFilter(e.target.value)} className="h-9" />
            </div>
          )}
          <div className="flex flex-1 flex-wrap items-center gap-2">{toolbar}</div>
          {csvName && (
            <Button variant="secondary" size="sm" onClick={exportCsv} disabled={total === 0}>
              <Download /> Export CSV
            </Button>
          )}
        </div>
      )}
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line bg-canvas/60">
                {hg.headers.map((h) => {
                  const col = columns.find((c) => c.key === h.column.id)!;
                  const sorted = h.column.getIsSorted();
                  return (
                    <th key={h.id} scope="col" aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                      className={cn('whitespace-nowrap px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted', align(col.align), col.headerClassName)}>
                      {h.column.getCanSort() ? (
                        <button type="button" aria-label={`Sort by ${col.header}`} onClick={h.column.getToggleSortingHandler()}
                          className={cn('group inline-flex items-center gap-1 uppercase hover:text-ink', align(col.align), sorted && 'text-ink')}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === 'asc' ? <ArrowUp className="size-3.5" /> : sorted === 'desc' ? <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} className="border-b border-line/70">
                    {columns.map((c) => <td key={c.key} className="px-4 py-3"><Skeleton className="h-4 w-full max-w-32" /></td>)}
                  </tr>
                ))
              : table.getRowModel().rows.map((row) => (
                  <tr key={row.id} onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn('border-b border-line/70 transition-colors last:border-0', onRowClick && 'cursor-pointer hover:bg-brand-soft/60', rowClassName?.(row.original))}>
                    {row.getVisibleCells().map((cell) => {
                      const col = columns.find((c) => c.key === cell.column.id)!;
                      return (
                        <td key={cell.id} className={cn('px-4', dense ? 'py-2' : 'py-3', 'text-ink-2', col.align === 'right' && 'num text-right', col.align === 'center' && 'text-center', col.className)}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))}
          </tbody>
          {footer && !loading && total > 0 && <tfoot className="border-t border-line-strong bg-canvas/60 font-semibold text-ink">{footer}</tfoot>}
        </table>
      </div>
      {!loading && total === 0 && <EmptyState message={emptyMessage} icon={emptyIcon} className="border-0 shadow-none" />}
      {!loading && total > pagination.pageSize && (
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px] text-muted">
          <span className="num">{from}–{to} of {total}</span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Previous page" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft /></Button>
            <span className="num px-1">Page {pageIndex + 1} / {table.getPageCount()}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Next page" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
