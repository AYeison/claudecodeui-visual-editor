// TokenPanel - Panel de design tokens

import { useState } from 'react';

interface TokenPanelProps {
  tokens: any;
  projectPath: string | undefined;
  onTokenChange: (path: string, value: string) => void;
  onClose?: () => void;
}

export function TokenPanel({ tokens, projectPath, onTokenChange, onClose }: TokenPanelProps) {
  const [activeCategory, setActiveCategory] = useState<string>('colors');
  const [editingToken, setEditingToken] = useState<{ path: string; value: string } | null>(null);

  const categories = [
    { id: 'colors', label: 'Colores', icon: '🎨', count: tokens.colors?.length || 0 },
    { id: 'spacing', label: 'Espaciado', icon: '📏', count: tokens.spacing?.length || 0 },
    { id: 'radius', label: 'Bordes', icon: '🔘', count: tokens.radius?.length || 0 },
    { id: 'shadows', label: 'Sombras', icon: '🌫️', count: tokens.shadows?.length || 0 },
    { id: 'typography', label: 'Tipografía', icon: '🔤', count: tokens.typography?.length || 0 },
    { id: 'breakpoints', label: 'Breakpoints', icon: '📱', count: tokens.breakpoints?.length || 0 },
    { id: 'zIndex', label: 'Z-Index', icon: '📚', count: tokens.zIndex?.length || 0 },
    { id: 'transitions', label: 'Transiciones', icon: '⏱️', count: tokens.transitions?.length || 0 },
  ].filter(c => c.count > 0);

  const getTokensForCategory = (category: string) => {
    switch (category) {
      case 'colors': return tokens.colors || [];
      case 'spacing': return tokens.spacing || [];
      case 'radius': return tokens.radius || [];
      case 'shadows': return tokens.shadows || [];
      case 'typography': return tokens.typography || [];
      case 'breakpoints': return tokens.breakpoints || [];
      case 'zIndex': return tokens.zIndex || [];
      case 'transitions': return tokens.transitions || [];
      default: return [];
    }
  };

  const renderTokenValue = (token: any, category: string) => {
    switch (category) {
      case 'colors':
        return (
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border border-border flex-shrink-0"
              style={{ backgroundColor: token.value }}
              title={token.value}
            />
            <span className="text-sm font-mono">{token.value}</span>
            {token.shades && (
              <div className="flex gap-1 ml-auto">
                {Object.entries(token.shades).slice(0, 5).map(([shade, value]) => (
                  <div
                    key={shade}
                    className="w-4 h-4 rounded border border-border flex-shrink-0"
                    style={{ backgroundColor: value as string }}
                    title={`${token.name}.${shade}: ${value}`}
                  />
                ))}
              </div>
            )}
          </div>
        );
      case 'spacing':
        return <span className="text-sm font-mono">{token.value} ({token.px}px)</span>;
      case 'radius':
        return <span className="text-sm font-mono">{token.value}</span>;
      case 'shadows':
        return <span className="text-sm font-mono max-w-[200px] truncate">{token.value}</span>;
      case 'typography':
        return (
          <span className="text-sm font-mono">
            {token.fontSize} / {token.fontWeight} / {token.lineHeight}
          </span>
        );
      case 'breakpoints':
        return <span className="text-sm font-mono">{token.value} (≥{token.minWidth}px)</span>;
      case 'zIndex':
        return <span className="text-sm font-mono">{token.value}</span>;
      case 'transitions':
        return <span className="text-sm font-mono">{token.value}</span>;
      default:
        return <span className="text-sm font-mono">{JSON.stringify(token.value)}</span>;
    }
  };

  const handleTokenClick = (token: any, category: string) => {
    if (category === 'colors') {
      setEditingToken({ path: token.tailwindPath || `colors.${token.name}`, value: token.value });
    }
  };

  return (
    <div className="h-full flex flex-col p-4">
      {onClose && (
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Design Tokens</h3>
          <button onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground rounded">✕</button>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1 mb-4 border-b border-border pb-2">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-3 py-1.5 text-xs rounded-t-lg border-b-2 transition-colors flex items-center gap-1 ${
              activeCategory === cat.id
                ? 'border-primary text-primary font-medium'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <span>{cat.icon}</span>
            <span>{cat.label}</span>
            <span className="px-1.5 py-0.5 text-[10px] bg-muted rounded-full">{cat.count}</span>
          </button>
        ))}
      </div>

      {/* Tokens List */}
      <div className="flex-1 overflow-y-auto">
        {categories.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <p>No hay tokens detectados. Ejecuta un escaneo del proyecto.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {getTokensForCategory(activeCategory).map((token: any) => (
              <TokenRow
                key={token.name}
                token={token}
                category={activeCategory}
                onClick={() => handleTokenClick(token, activeCategory)}
                onEdit={(path, value) => onTokenChange(path, value)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {editingToken && (
        <TokenEditModal
          token={editingToken}
          onClose={() => setEditingToken(null)}
          onSave={(value) => {
            onTokenChange(editingToken.path, value);
            setEditingToken(null);
          }}
        />
      )}
    </div>
  );
}

function TokenRow({ token, category, onClick, onEdit }: any) {
  const isColor = category === 'colors';
  const hasShades = token.shades && Object.keys(token.shades).length > 0;

  return (
    <div className="group p-2 rounded-lg border border-border hover:bg-accent transition-colors cursor-pointer" onClick={onClick}>
      <div className="flex items-center gap-3">
        {isColor && (
          <div className="w-8 h-8 rounded border border-border flex-shrink-0 relative" style={{ backgroundColor: token.value }}>
            {hasShades && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            )}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm truncate">{token.name}</span>
            {token.category && (
              <span className="px-1.5 py-0.5 text-[10px] bg-muted rounded-full text-muted-foreground capitalize">
                {token.category}
              </span>
            )}
            {token.tailwindPath && (
              <span className="px-1.5 py-0.5 text-[10px] bg-muted rounded-full text-muted-foreground font-mono">
                {token.tailwindPath}
              </span>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate">{renderTokenValueSmall(token, category)}</div>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onEdit(token.tailwindPath || `colors.${token.name}`, token.value); }}
          className="p-1 text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
          title="Editar valor"
        >
          ✎
        </button>
      </div>

      {hasShades && isColor && (
        <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
          {Object.entries(token.shades!).map(([shade, value]) => (
            <div key={shade} className="flex flex-col items-center gap-1 flex-shrink-0">
              <div className="w-8 h-8 rounded border border-border" style={{ backgroundColor: value as string }} />
              <span className="text-[10px] text-muted-foreground">{shade}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function renderTokenValueSmall(token: any, category: string): string {
  switch (category) {
    case 'colors': return token.value;
    case 'spacing': return `${token.value} (${token.px}px)`;
    case 'radius': return token.value;
    case 'shadows': return token.value.substring(0, 50) + (token.value.length > 50 ? '...' : '');
    case 'typography': return `${token.fontSize} / ${token.fontWeight} / ${token.lineHeight}`;
    case 'breakpoints': return `${token.value} (≥${token.minWidth}px)`;
    case 'zIndex': return String(token.value);
    case 'transitions': return token.value;
    default: return JSON.stringify(token.value).substring(0, 50);
  }
}

function TokenEditModal({ token, onClose, onSave }: any) {
  const [value, setValue] = useState(token.value);
  const isColor = token.path.startsWith('colors.') || token.path.includes('color');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-background border border-border rounded-lg p-4 w-full max-w-md">
        <div className="flex items-center justify-between mb-4">
          <h4 className="font-medium">Editar token</h4>
          <button onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground">✕</button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium mb-1 block">Path</label>
            <code className="text-sm text-muted-foreground bg-muted px-2 py-1 rounded">{token.path}</code>
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Valor</label>
            {isColor ? (
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-10 h-10 rounded border border-border cursor-pointer"
                />
                <input
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-border rounded-lg bg-background font-mono"
                />
              </div>
            ) : (
              <input
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background font-mono"
              />
            )}
          </div>
        </div>

        <div className="flex gap-2 mt-4 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm border border-border rounded-lg hover:bg-accent">
            Cancelar
          </button>
          <button onClick={() => onSave(value)} className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}