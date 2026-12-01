'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: string;
  message: string;
  type: ToastType;
  action?: ToastAction;
  duration?: number;
}

interface NotificationContextType {
  triggerNotification: (
    message: string,
    type?: ToastType,
    action?: ToastAction,
    duration?: number,
  ) => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function useNotification() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within NotificationProvider');
  }
  return context;
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const durationsRef = useRef<Record<string, number>>({});

  const scheduleRemoval = useCallback((id: string, duration: number) => {
    timersRef.current[id] = setTimeout(() => {
      delete timersRef.current[id];
      delete durationsRef.current[id];
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const clearRemoval = useCallback((id: string) => {
    const timer = timersRef.current[id];
    if (timer) {
      clearTimeout(timer);
      delete timersRef.current[id];
    }
  }, []);

  const triggerNotification = useCallback(
    (message: string, type: ToastType = 'info', action?: ToastAction, duration?: number) => {
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(7);
      const toastDuration = duration ?? 3000;

      setToasts((prev) => [...prev, { id, message, type, action }]);
      // Auto-dismiss after the specified duration. Track the timer so it can be
      // cleared on manual dismiss or provider unmount (no orphan setState).
      durationsRef.current[id] = toastDuration;
      scheduleRemoval(id, toastDuration);
    },
    [scheduleRemoval],
  );

  const removeToast = useCallback((id: string) => {
    clearRemoval(id);
    delete durationsRef.current[id];
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, [clearRemoval]);

  // Clear all pending timers on unmount to avoid setState-after-unmount
  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((t) => clearTimeout(t));
      timersRef.current = {};
      durationsRef.current = {};
    };
  }, []);

  const getIcon = (type: ToastType) => {
    switch (type) {
      case 'success':
        return <CheckCircle className="text-comet-success" size={20} aria-hidden="true" />;
      case 'error':
        return <AlertCircle className="text-comet-error" size={20} aria-hidden="true" />;
      case 'warning':
        return <AlertTriangle className="text-comet-warning" size={20} aria-hidden="true" />;
      default:
        return <Info className="text-comet-accent" size={20} aria-hidden="true" />;
    }
  };

  const getBgColor = (type: ToastType) => {
    switch (type) {
      case 'success':
        return 'bg-comet-success/10 border-comet-success/20';
      case 'error':
        return 'bg-comet-error/10 border-comet-error/20';
      case 'warning':
        return 'bg-comet-warning/10 border-comet-warning/20';
      default:
        return 'bg-comet-accent/10 border-comet-accent/20';
    }
  };

  return (
    <NotificationContext.Provider value={{ triggerNotification }}>
      {children}
      {/* Each toast carries its own live region (role="status" polite, role="alert"
          assertive for errors) so it is announced on insert without a duplicate
          announcement from a second wrapping live region. */}
      <div className="fixed bottom-4 right-4 z-[300] flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 50, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 50, scale: 0.9 }}
              // Pause the auto-dismiss while the user is reading or focused on it
              // (WCAG 2.2.1 — timing must be adjustable for this content).
              onMouseEnter={() => clearRemoval(toast.id)}
              onMouseLeave={() =>
                scheduleRemoval(toast.id, durationsRef.current[toast.id] ?? 3000)
              }
              onFocus={() => clearRemoval(toast.id)}
              onBlur={() => scheduleRemoval(toast.id, durationsRef.current[toast.id] ?? 3000)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl border backdrop-blur-xl shadow-lg min-w-[300px] ${getBgColor(toast.type)}`}
            >
              {getIcon(toast.type)}
              <p
                role={toast.type === 'error' ? 'alert' : 'status'}
                className="text-sm text-white flex-1"
              >
                {toast.message}
              </p>
              {toast.action && (
                <button
                  onClick={() => {
                    toast.action?.onClick();
                    removeToast(toast.id);
                  }}
                  className="text-blue-400 hover:text-blue-300 font-medium text-sm px-2 py-1 rounded hover:bg-white/10 transition-colors"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                onClick={() => removeToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-zinc-400 hover:text-white transition-colors"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </NotificationContext.Provider>
  );
}
