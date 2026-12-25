import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// `rounded-smooth-*` and `rounded-tight-*` are our own (tailwind.css): any other corner class replaces it, and the reverse.
const twMerge = extendTailwindMerge({ extend: { classGroups: { rounded: [{ "rounded-smooth": [() => true], "rounded-tight": [() => true] }] } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
