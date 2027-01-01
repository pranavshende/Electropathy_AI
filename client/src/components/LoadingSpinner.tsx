import React from 'react';

interface LoadingSpinnerProps {
  label?: string;
  size?: number;
  centered?: boolean;
  minHeight?: string | number;
  inline?: boolean;
  color?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  label,
  size = 24,
  centered = false,
  minHeight,
  inline = false,
  color,
}) => {
  const ring = (
    <span
      role="status"
      aria-label={label || 'Loading'}
      className="ep-spinner"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderWidth: `${Math.max(2, Math.round(size / 9))}px`,
        borderTopColor: color || 'var(--primary)',
      }}
    />
  );

  if (inline) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        {ring}
        {label ? <span>{label}</span> : null}
      </span>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: centered ? 'center' : 'flex-start',
        gap: '10px',
        padding: centered ? '36px 20px' : '16px',
        minHeight,
        color: 'var(--text-muted)',
        fontSize: '0.86rem',
        fontWeight: 600,
      }}
    >
      {ring}
      {label ? <span>{label}</span> : null}
    </div>
  );
};
