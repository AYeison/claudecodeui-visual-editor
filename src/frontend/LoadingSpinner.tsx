// LoadingSpinner - Componente de carga

export function LoadingSpinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = {
    sm: 'w-4 h-4 border-2',
    md: 'w-8 h-8 border-4',
    lg: 'w-12 h-12 border-4',
  };

  return (
    <div
      className={`${sizes[size]} border-primary/20 border-t-primary rounded-full animate-spin`}
      role="status"
      aria-label="Cargando..."
    />
  );
}