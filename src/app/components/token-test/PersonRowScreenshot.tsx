interface PersonRowProps {
  initials: string;
  name: string;
  role: string;
  status: string;
}

export function PersonRowScreenshot({ initials, name, role, status }: PersonRowProps) {
  return (
    <div className="flex w-[272px] items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-2.5 py-2 shadow-sm">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-[11px] font-semibold text-neutral-600">
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-[18px] text-neutral-900">{name}</p>
        <p className="truncate text-xs leading-[18px] text-neutral-500">{role}</p>
      </div>
      <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-1 text-[11px] font-medium leading-3.5 text-neutral-500">
        {status}
      </span>
    </div>
  );
}
