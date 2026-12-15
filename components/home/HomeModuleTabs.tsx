"use client";

import {
  HOME_MODULE_OPTIONS,
  type HomeModuleId,
} from "@/lib/homeModule";

type HomeModuleTabsProps = {
  value: HomeModuleId;
  onChange: (moduleId: HomeModuleId) => void;
};

/** Top-level tabs to switch between home modules without remounting them */
export function HomeModuleTabs({ value, onChange }: HomeModuleTabsProps) {
  return (
    <div className="home-modules" role="tablist" aria-label="Home modules">
      {HOME_MODULE_OPTIONS.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            id={`home-module-tab-${option.id}`}
            className={
              selected
                ? "home-modules__tab home-modules__tab--active"
                : "home-modules__tab"
            }
            aria-selected={selected}
            aria-controls={`home-module-panel-${option.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
