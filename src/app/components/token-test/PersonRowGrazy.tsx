interface PersonRowProps {
  initials: string;
  name: string;
  role: string;
  status: string;
}

export function PersonRowGrazy({ initials, name, role, status }: PersonRowProps) {
  return (
    <div className="flex w-[272px] items-center gap-2.5 overflow-hidden rounded-[12px] bg-white px-2.5 py-2 font-[Geist,sans-serif] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_1px_2px_-1px_rgba(0,0,0,0.06),0_0_0_1px_rgba(0,0,0,0.06)] supports-[corner-shape:squircle]:rounded-[22px] supports-[corner-shape:squircle]:[corner-shape:squircle]">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[rgba(116,123,137,0.2)] text-[11px] font-semibold text-[#4A4A4F]">
        {initials}
      </span>
      <div className="min-w-0 flex-1 font-medium">
        <p className="truncate text-[13px] leading-5 text-[#4A4A4F]">{name}</p>
        <p className="truncate text-xs leading-[18px] text-[#71717A]">{role}</p>
      </div>
      <span className="shrink-0 rounded-full bg-[#F0F0F1] px-2 py-[3px] text-[11px] font-medium leading-4 text-[#71717A]">
        {status}
      </span>
    </div>
  );
}
