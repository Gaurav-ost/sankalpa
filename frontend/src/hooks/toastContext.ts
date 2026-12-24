import { createContext, useContext } from 'react';

export type ToastTone = 'default' | 'success' | 'warning' | 'error';

export interface ToastAction {
  readonly label: string;
  readonly onClick: () => void | Promise<void>;
}

export interface ShowToastOptions {
  readonly message: string;
  readonly tone?: ToastTone | undefined;
  readonly action?: ToastAction | undefined;
  readonly durationMs?: number | undefined;
}

export interface ToastContextValue {
  readonly showToast: (options: ShowToastOptions) => void;
  readonly dismissToast: () => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (ctx === null) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
