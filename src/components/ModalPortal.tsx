import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  open: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Render modals into document.body so CSS container queries (@container)
 * or sticky header/tabbar stacking contexts never trap position:fixed on mobile WebViews.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({
  open,
  onClose,
  maxWidthClass = 'sm:max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-contain"
    >
      <div
        className={`bg-white w-full ${maxWidthClass} modal-sheet rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
};
