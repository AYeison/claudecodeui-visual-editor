// Inspector - Panel lateral de propiedades del componente

import { useState, useEffect } from 'react';

interface InspectorProps {
  component: any;
  tokens: any;
  onPropsChange: (props: Record<string, any>) => void;
  onClose: () => void;
}

export function Inspector({ component, tokens, onPropsChange, onClose }: InspectorProps) {
  const [props, setProps] = useState(component.previewProps || {});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    variants: true,
    props: true,
    styles: false,
  });

  useEffect(() => {
    setProps(component.previewProps || {});
  }, [component]);

  const handlePropChange = (name: string, value: any) => {
    const newProps = { ...props, [name]: value };
    setProps(newProps);
    onPropsChange(newProps);
  };

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  return (
    <div className="h-full flex flex-col p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-medium">{component.displayName || component.name}</h3>
          <p className="text-xs text-muted-foreground truncate">{component.relativePath}</p>
        </div>
        <button onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground rounded">
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-6">
        {/* Variants */}
        {component.variants?.length > 0 && (
          <Section title="Variantes" expanded={expandedSections.variants} onToggle={() => toggleSection('variants')}>
            {component.variants.map((variant: any) => (
              <div key={variant.name} className="space-y-2">
                <label className="text-sm font-medium capitalize">{variant.name}</label>
                <div className="flex flex-wrap gap-1">
                  {variant.options.map((opt: any) => (
                    <button
                      key={opt.value}
                      onClick={() => handlePropChange(variant.name, opt.value)}
                      className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                        props[variant.name] === opt.value
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border hover:border-primary/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </Section>
        )}

        {/* Props */}
        {component.props?.length > 0 && (
          <Section title="Propiedades" expanded={expandedSections.props} onToggle={() => toggleSection('props')}>
            {component.props
              .filter((p: any) => !['children', 'className'].includes(p.name))
              .map((prop: any) => (
                <div key={prop.name} className="space-y-1">
                  <label className="text-sm font-medium capitalize flex items-center gap-1">
                    {prop.name}
                    {prop.required && <span className="text-xs text-destructive">*</span>}
                  </label>
                  <PropInput
                    prop={prop}
                    value={props[prop.name]}
                    onChange={(v) => handlePropChange(prop.name, v)}
                    tokens={tokens}
                  />
                </div>
              ))}
          </Section>
        )}

        {/* Quick Colors */}
        {tokens.colors?.length > 0 && (
          <Section title="Colores rápidos" expanded={expandedSections.styles} onToggle={() => toggleSection('styles')}>
            <div className="grid grid-cols-4 gap-1">
              {tokens.colors
                .filter((c: any) => ['primary', 'secondary', 'success', 'warning', 'error'].includes(c.category))
                .slice(0, 12)
                .map((color: any) => (
                  <button
                    key={color.name}
                    onClick={() => handlePropChange('color', color.value)}
                    className="aspect-square rounded border-2 border-transparent hover:border-primary transition-colors"
                    style={{ backgroundColor: color.value }}
                    title={color.name}
                  />
                ))}
            </div>
          </Section>
        )}

        {/* Actions */}
        <div className="pt-4 border-t border-border flex gap-2">
          <button
            onClick={() => {
              setProps(component.previewProps || {});
              onPropsChange(component.previewProps || {});
            }}
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg hover:bg-accent transition-colors"
          >
            Resetear
          </button>
          <button
            onClick={() => {
              // Copiar props al clipboard
              navigator.clipboard.writeText(JSON.stringify(props, null, 2));
            }}
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg hover:bg-accent transition-colors"
          >
            Copiar props
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, expanded, onToggle, children }: any) {
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full px-3 py-2 text-sm font-medium flex items-center justify-between bg-muted/50 hover:bg-muted transition-colors"
      >
        <span>{title}</span>
        <svg className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {expanded && <div className="p-4 space-y-4">{children}</div>}
    </div>
  );
}

function PropInput({ prop, value, onChange, tokens }: any) {
  switch (prop.controlType) {
    case 'boolean':
      return (
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={!!value}
            onChange={(e) => onChange(e.target.checked)}
            className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
          />
          <span className="text-sm">{value ? 'Activado' : 'Desactivado'}</span>
        </label>
      );
    case 'select':
      return (
        <select
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
        >
          <option value="">Seleccionar...</option>
          {prop.options?.map((opt: any) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      );
    case 'color':
      return (
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={value || '#3b82f6'}
            onChange={(e) => onChange(e.target.value)}
            className="w-8 h-8 rounded border border-border cursor-pointer"
          />
          <input
            type="text"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg bg-background"
            placeholder="#hex or css var"
          />
        </div>
      );
    case 'number':
      return (
        <input
          type="number"
          value={value || ''}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
          placeholder={prop.default?.toString()}
        />
      );
    default:
      return (
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
          placeholder={prop.default?.toString() || prop.type}
        />
      );
  }
}