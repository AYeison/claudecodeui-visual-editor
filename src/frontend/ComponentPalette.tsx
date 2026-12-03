// ComponentPalette - Paleta de componentes en el sidebar izquierdo

import { useState } from 'react';

interface ComponentPaletteProps {
  components: any[];
  selectedComponent: any | null;
  onSelect: (component: any) => void;
  onClose: () => void;
}

const CATEGORY_ICONS: Record<string, string> = {
  button: '🔘',
  input: '⌨️',
  card: '📇',
  navigation: '🧭',
  feedback: '💬',
  'data-display': '📊',
  layout: '📐',
  custom: '🧩',
};

const CATEGORY_LABELS: Record<string, string> = {
  button: 'Botones',
  input: 'Entradas',
  card: 'Tarjetas',
  navigation: 'Navegación',
  feedback: 'Feedback',
  'data-display': 'Datos',
  layout: 'Layout',
  custom: 'Otros',
};

export function ComponentPalette({ components, selectedComponent, onSelect, onClose }: ComponentPaletteProps) {
  const [search, setSearch] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // Agrupar por categoría
  const categorized = components.reduce((acc, comp) => {
    const cat = comp.category || 'custom';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(comp);
    return acc;
  }, {} as Record<string, any[]>);

  const filteredCategories = Object.entries(categorized)
    .filter(([_, comps]) => comps.some(c =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.displayName.toLowerCase().includes(search.toLowerCase())
    ))
    .map(([cat, comps]) => ({
      category: cat,
      components: comps.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.displayName.toLowerCase().includes(search.toLowerCase())
      ),
    }));

  const toggleCategory = (category: string) => {
    setExpandedCategories(prev => ({ ...prev, [category]: !prev[category] }));
  };

  return (
    <div className="h-full flex flex-col">
      {/* Search */}
      <div className="p-3 border-b border-border">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar componentes..."
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
        />
      </div>

      {/* Categories */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {filteredCategories.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            <p className="font-medium">No se encontraron componentes</p>
            <p className="text-sm mt-1">Intenta con otro término de búsqueda</p>
          </div>
        ) : (
          filteredCategories.map(({ category, components: comps }) => {
            const isExpanded = expandedCategories[category] !== false; // Default expanded
            return (
              <div key={category} className="border border-border rounded-lg overflow-hidden">
                <button
                  onClick={() => toggleCategory(category)}
                  className="w-full px-3 py-2 text-sm font-medium flex items-center justify-between bg-muted/50 hover:bg-muted transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <span>{CATEGORY_ICONS[category] || '🧩'}</span>
                    <span>{CATEGORY_LABELS[category] || category}</span>
                    <span className="px-1.5 py-0.5 text-[10px] bg-primary/10 text-primary rounded-full">
                      {comps.length}
                    </span>
                  </span>
                  <svg className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isExpanded && (
                  <div className="p-2 space-y-1 max-h-60 overflow-y-auto">
                    {comps.map((comp) => (
                      <button
                        key={comp.name}
                        onClick={() => onSelect(comp)}
                        className={`w-full text-left p-2 rounded transition-colors ${
                          selectedComponent?.name === comp.name
                            ? 'bg-primary/10 text-primary border border-primary/50'
                            : 'hover:bg-accent'
                        }`}
                      >
                        <div className="font-medium text-sm truncate">{comp.displayName || comp.name}</div>
                        <div className="text-[11px] text-muted-foreground truncate">{comp.relativePath}</div>
                        {comp.variants && comp.variants.length > 0 && (
                          <div className="flex gap-1 mt-1 flex-wrap">
                            {comp.variants[0].options.slice(0, 3).map((opt: any) => (
                              <span key={opt.value} className="px-1.5 py-0.5 text-[10px] bg-muted rounded">
                                {opt.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Quick Actions */}
        <div className="pt-4 border-t border-border space-y-2">
          <button className="w-full px-3 py-2 text-sm border border-border rounded-lg hover:bg-accent transition-colors flex items-center justify-center gap-2">
            <span>🔄</span>
            <span>Reescanear proyecto</span>
          </button>
          <button className="w-full px-3 py-2 text-sm border border-border rounded-lg hover:bg-accent transition-colors flex items-center justify-center gap-2">
            <span>➕</span>
            <span>Crear componente nuevo</span>
          </button>
        </div>
      </div>
    </div>
  );
}