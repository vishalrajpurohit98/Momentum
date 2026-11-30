import React from 'react';
import type { ExerciseGroup } from '../types';

interface ExerciseSvgProps {
  group: ExerciseGroup;
  className?: string;
}

export const ExerciseSvg: React.FC<ExerciseSvgProps> = ({ group, className = 'w-full h-36' }) => {
  const renderForm = () => {
    switch (group) {
      case 'Chest':
      case 'Arms':
        return (
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1="20" y1="88" x2="180" y2="88" strokeOpacity="0.25" strokeWidth="2" />
            <circle cx="145" cy="48" r="9" fill="var(--accent)" stroke="none" />
            <path d="M136 53 L80 65 L38 86" />
            <path d="M126 56 L126 86" stroke="var(--accent)" />
            <path d="M118 58 L118 86" strokeOpacity="0.5" />
          </g>
        );
      case 'Back':
      case 'Shoulders':
        return (
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1="55" y1="22" x2="145" y2="22" strokeOpacity="0.35" strokeWidth="3" />
            <circle cx="100" cy="40" r="9" fill="var(--accent)" stroke="none" />
            <path d="M84 22 L88 46 L112 46 L116 22" stroke="var(--accent)" />
            <path d="M100 48 L100 76 L88 94 M100 76 L112 94" />
          </g>
        );
      case 'Legs':
      case 'Home':
        return (
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1="30" y1="92" x2="170" y2="92" strokeOpacity="0.25" strokeWidth="2" />
            <circle cx="96" cy="28" r="9" fill="var(--accent)" stroke="none" />
            <path d="M96 38 L86 64 L118 66 L114 90" stroke="var(--accent)" />
            <path d="M92 42 L124 44" />
            <path d="M86 64 L78 90" strokeOpacity="0.55" />
          </g>
        );
      case 'Planks':
      case 'Core':
        return (
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1="20" y1="86" x2="180" y2="86" strokeOpacity="0.25" strokeWidth="2" />
            <circle cx="152" cy="54" r="9" fill="var(--accent)" stroke="none" />
            <path d="M142 60 L92 64 L40 84" stroke="var(--accent)" />
            <path d="M135 62 L135 84 L146 84" />
          </g>
        );
      case 'Cardio':
      case 'Full body':
      default:
        return (
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1="24" y1="92" x2="176" y2="92" strokeOpacity="0.25" strokeWidth="2" />
            <circle cx="106" cy="24" r="9" fill="var(--accent)" stroke="none" />
            <path d="M104 34 L94 58 L122 72 L132 90" stroke="var(--accent)" />
            <path d="M94 58 L70 76 L58 88" />
            <path d="M100 40 L124 46 M100 40 L78 52" />
          </g>
        );
    }
  };

  return (
    <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col items-center justify-center p-3 text-[var(--ink)]">
      <svg viewBox="0 0 200 108" className={className} aria-hidden="true">
        {renderForm()}
      </svg>
      <span className="text-[11px] font-medium text-[var(--muted)] mt-1">
        Target focus · {group}
      </span>
    </div>
  );
};
