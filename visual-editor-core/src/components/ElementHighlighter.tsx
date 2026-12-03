'use client';

import { useEffect, useRef } from 'react';

interface ElementHighlighterProps {
  bounds: { x: number; y: number; width: number; height: number } | null;
  visible: boolean;
  color?: string;
}

export function ElementHighlighter({ bounds, visible, color = '#3b82f6' }: ElementHighlighterProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && bounds && visible) {
      ref.current.style.cssText = `
        position: absolute;
        left: ${bounds.x}px;
        top: ${bounds.y}px;
        width: ${bounds.width}px;
        height: ${bounds.height}px;
        border: 2px solid ${color};
        background-color: ${color}20;
        pointer-events: none;
        z-index: 1000;
        box-shadow: 0 0 0 1px ${color}, 0 0 0 3px ${color}50;
        transition: all 0.1s ease;
      `;
    } else if (ref.current) {
      ref.current.style.display = 'none';
    }
  }, [bounds, visible, color]);

  if (!visible || !bounds) return null;

  return <div ref={ref} className="element-highlighter" />;
}