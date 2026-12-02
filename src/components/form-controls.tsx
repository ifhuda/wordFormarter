"use client";
import { useEffect, useState } from "react";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip } from "@/components/ui/tooltip";
import type { Alignment, LineSpacing } from "@/lib/engine/template/types";
import { displayLength, parseLength, type LengthUnit } from "@/lib/engine/template/units";

export const COMMON_FONTS = ["Arial", "Times New Roman", "Calibri", "Aptos", "Cambria", "Garamond", "Georgia", "Tahoma", "Verdana"];
export const EXTRA_FONTS = ["Book Antiqua", "Century Gothic", "Segoe UI", "Trebuchet MS", "Palatino Linotype", "Courier New", "Consolas", "Bookman Old Style"];

export function Field({ label, children, className, hint }: { label: string; children: React.ReactNode; className?: string; hint?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label title={hint}>{label}</Label>
      {children}
    </div>
  );
}

export function NumberField({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  suffix,
  className,
  disabled,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (v: number) => {
    if (!Number.isFinite(v)) return setText(String(value));
    const c = Math.min(max, Math.max(min, Math.round(v * 100) / 100));
    setText(String(c));
    if (c !== value) onChange(c);
  };
  return (
    <div
      className={cn(
        "flex h-8 items-center rounded-md border border-input bg-card shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30",
        disabled && "opacity-50",
        className,
      )}
    >
      <button type="button" aria-label="Decrease" disabled={disabled} onClick={() => commit(value - step)} className="grid h-full w-6 shrink-0 place-items-center text-muted-foreground hover:text-foreground cursor-pointer">
        <Minus className="size-3" />
      </button>
      <input
        aria-label={ariaLabel}
        disabled={disabled}
        inputMode="decimal"
        className="h-full w-full min-w-0 bg-transparent text-center text-[13px] tabular-nums outline-none"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value.replace(",", "."));
          if (e.target.value !== "" && Number.isFinite(v) && v >= min && v <= max) onChange(Math.round(v * 100) / 100);
        }}
        onBlur={() => commit(Number(text.replace(",", ".")))}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") (e.preventDefault(), commit(value + step));
          if (e.key === "ArrowDown") (e.preventDefault(), commit(value - step));
          if (e.key === "Enter") commit(Number(text.replace(",", ".")));
        }}
      />
      {suffix && <span className="pr-1 text-[11px] text-muted-foreground">{suffix}</span>}
      <button type="button" aria-label="Increase" disabled={disabled} onClick={() => commit(value + step)} className="grid h-full w-6 shrink-0 place-items-center text-muted-foreground hover:text-foreground cursor-pointer">
        <Plus className="size-3" />
      </button>
    </div>
  );
}

/** Length input stored in cm, displayed in the user's unit. */
export function LengthField({ cm, onChange, unit, min = 0, max = 20, ariaLabel }: { cm: number; onChange: (cm: number) => void; unit: LengthUnit; min?: number; max?: number; ariaLabel?: string }) {
  return (
    <NumberField
      ariaLabel={ariaLabel}
      value={displayLength(cm, unit)}
      onChange={(v) => onChange(Math.round(parseLength(v, unit) * 1000) / 1000)}
      step={unit === "cm" ? 0.1 : 0.05}
      min={displayLength(min, unit)}
      max={displayLength(max, unit)}
      suffix={unit}
    />
  );
}

export function FontSelect({ value, onChange, extra = [] }: { value: string; onChange: (v: string) => void; extra?: string[] }) {
  const docFonts = extra.filter((f) => f && !COMMON_FONTS.includes(f) && !EXTRA_FONTS.includes(f));
  const all = new Set([...COMMON_FONTS, ...EXTRA_FONTS, ...docFonts]);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label="Font family">
        <SelectValue>
          <span style={{ fontFamily: value }}>{value}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Common</SelectLabel>
          {COMMON_FONTS.map((f) => (
            <SelectItem key={f} value={f}>
              <span style={{ fontFamily: f }}>{f}</span>
            </SelectItem>
          ))}
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>More</SelectLabel>
          {EXTRA_FONTS.map((f) => (
            <SelectItem key={f} value={f}>
              <span style={{ fontFamily: f }}>{f}</span>
            </SelectItem>
          ))}
        </SelectGroup>
        {(docFonts.length > 0 || !all.has(value)) && (
          <>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>In this document</SelectLabel>
              {[...new Set([...docFonts, ...(all.has(value) ? [] : [value])])].map((f) => (
                <SelectItem key={f} value={f}>
                  <span style={{ fontFamily: f }}>{f}</span>
                </SelectItem>
              ))}
            </SelectGroup>
          </>
        )}
      </SelectContent>
    </Select>
  );
}

export function AlignmentToggle({ value, onChange, allowJustify = true }: { value: Alignment; onChange: (a: Alignment) => void; allowJustify?: boolean }) {
  const items: Array<[Alignment, React.ComponentType<{ className?: string }>, string]> = [
    ["left", AlignLeft, "Left"],
    ["center", AlignCenter, "Center"],
    ["right", AlignRight, "Right"],
    ["justify", AlignJustify, "Justify"],
  ];
  return (
    <ToggleGroup type="single" value={value} onValueChange={(v) => v && onChange(v as Alignment)} aria-label="Alignment">
      {items
        .filter(([a]) => allowJustify || a !== "justify")
        .map(([a, Icon, label]) => (
          <Tooltip key={a} content={label}>
            <ToggleGroupItem value={a} aria-label={label}>
              <Icon />
            </ToggleGroupItem>
          </Tooltip>
        ))}
    </ToggleGroup>
  );
}

const LS_PRESETS: Array<[string, LineSpacing]> = [
  ["Single (1.0)", { mode: "multiple", value: 1 }],
  ["1.15", { mode: "multiple", value: 1.15 }],
  ["1.5", { mode: "multiple", value: 1.5 }],
  ["Double (2.0)", { mode: "multiple", value: 2 }],
];

export function LineSpacingField({ value, onChange }: { value: LineSpacing; onChange: (v: LineSpacing) => void }) {
  const preset = LS_PRESETS.find(([, v]) => v.mode === value.mode && v.value === value.value);
  const sel = preset ? preset[0] : value.mode === "multiple" ? "custom" : value.mode;
  return (
    <div className="flex gap-2">
      <Select
        value={sel}
        onValueChange={(k) => {
          const p = LS_PRESETS.find(([l]) => l === k);
          if (p) onChange(p[1]);
          else if (k === "custom") onChange({ mode: "multiple", value: value.mode === "multiple" ? value.value : 1.25 });
          else if (k === "exact") onChange({ mode: "exact", value: 14 });
          else if (k === "atLeast") onChange({ mode: "atLeast", value: 12 });
        }}
      >
        <SelectTrigger size="sm" className="flex-1" aria-label="Line spacing">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LS_PRESETS.map(([l]) => (
            <SelectItem key={l} value={l}>
              {l}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value="custom">Multiple (custom)</SelectItem>
          <SelectItem value="exact">Exactly (pt)</SelectItem>
          <SelectItem value="atLeast">At least (pt)</SelectItem>
        </SelectContent>
      </Select>
      {!preset && (
        <NumberField
          className="w-24"
          value={value.value}
          step={value.mode === "multiple" ? 0.05 : 0.5}
          min={value.mode === "multiple" ? 0.5 : 1}
          max={value.mode === "multiple" ? 5 : 200}
          suffix={value.mode === "multiple" ? "×" : "pt"}
          onChange={(v) => onChange({ ...value, value: v })}
        />
      )}
    </div>
  );
}

export function ColorField({ value, onChange, allowNone }: { value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const hex = /^[0-9a-fA-F]{6}$/.test(value) ? `#${value}` : "#ffffff";
  return (
    <div className="flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-1.5 shadow-xs">
      <input type="color" aria-label="Pick colour" value={hex} onChange={(e) => onChange(e.target.value.slice(1).toUpperCase())} className="size-5 cursor-pointer rounded border-0 bg-transparent p-0" />
      <span className="text-[11px] text-muted-foreground">#</span>
      <input
        aria-label="Hex colour"
        className="w-full min-w-0 bg-transparent font-mono text-[12px] uppercase outline-none"
        value={text}
        placeholder={allowNone ? "none" : "000000"}
        onChange={(e) => {
          const v = e.target.value.replace("#", "").toUpperCase();
          setText(v);
          if (/^[0-9A-F]{6}$/.test(v) || (allowNone && v === "")) onChange(v);
        }}
      />
    </div>
  );
}

export function SwitchRow({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 py-1">
      <span className="text-[13px] leading-snug">
        {label}
        {hint && <span className="block text-[11.5px] text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} className="mt-0.5" />
    </label>
  );
}

export function SimpleSelect<T extends string>({ value, onChange, options, ariaLabel, className, placeholder }: { value: T; onChange: (v: T) => void; options: Array<[T, string]>; ariaLabel?: string; className?: string; placeholder?: string }) {
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger size="sm" aria-label={ariaLabel} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
