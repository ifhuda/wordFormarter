"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { LengthUnit } from "@/lib/engine/template/units";
import { DEFAULT_PRESET_ID } from "@/lib/engine/template/presets";

export interface AppSettings {
  unit: LengthUnit;
  defaultTemplateId: string;
  /** Consent: keep a copy of uploaded documents in this browser for re-opening. */
  keepLocalCopies: boolean;
  autoPreview: boolean;
  theme: "light" | "dark" | "system";
  documentsProcessed: number;
}

interface SettingsState extends AppSettings {
  update: (p: Partial<AppSettings>) => void;
  reset: () => void;
}

const DEFAULTS: AppSettings = {
  unit: "cm",
  defaultTemplateId: DEFAULT_PRESET_ID,
  keepLocalCopies: false,
  autoPreview: true,
  theme: "light",
  documentsProcessed: 0,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      update: (p) => set(p),
      reset: () => set(DEFAULTS),
    }),
    { name: "swf-settings", version: 1 },
  ),
);
