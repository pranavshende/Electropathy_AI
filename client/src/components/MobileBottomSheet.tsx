import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { impactLight } from '../native/haptics';

interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  maxWidth?: number;
  zIndex?: number;
  children: React.ReactNode;
}

/**
 * Responsive modal container: renders as a centered dialog on desktop (>= 640px)
 * and a thumb-friendly slide-up Bottom Sheet with drag handle on mobile (< 640px).
 */
export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  open,
  onClose,
  title,
  maxWidth = 540,
  zIndex = 90,
  children,
}) => {
  useEffect(() => {
    if (open) {
      void impactLight();
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="mobile-sheet-backdrop"
      style={{ zIndex }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="mobile-sheet-panel theme-card"
        style={{ maxWidth: `${maxWidth}px` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mobile-sheet-handle" aria-hidden="true" />
        {title && (
          <div className="mobile-sheet-header">
            <div style={{ fontWeight: 800, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {title}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="btn-ghost"
              style={{ width: '44px', height: '44px', padding: 0, borderRadius: '10px' }}
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="mobile-sheet-body">{children}</div>
      </div>
    </div>
  );
};
