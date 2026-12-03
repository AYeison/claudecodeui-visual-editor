'use client';

import { useState } from 'react';

interface DeviceFrameSelectorProps {
  currentFrame: 'mobile' | 'tablet' | 'desktop';
  onChange: (frame: 'mobile' | 'tablet' | 'desktop') => void;
}

const frames = [
  { id: 'mobile', label: 'Móvil', icon: '📱', width: 375 },
  { id: 'tablet', label: 'Tablet', icon: '📟', width: 768 },
  { id: 'desktop', label: 'Desktop', icon: '💻', width: 1440 },
] as const;

export function DeviceFrameSelector({ currentFrame, onChange }: DeviceFrameSelectorProps) {
  return (
    <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
      {frames.map((frame) => (
        <button
          key={frame.id}
          onClick={() => onChange(frame.id as any)}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md transition-all ${
            currentFrame === frame.id
              ? 'bg-background text-foreground shadow-sm border border-border'
              : 'text-muted-foreground hover:text-foreground hover:bg-accent'
          }`}
          title={`${frame.label} (${frame.width}px)`}
        >
          <span>{frame.icon}</span>
          <span className="hidden sm:inline">{frame.label}</span>
        </button>
      ))}
    </div>
  );
}