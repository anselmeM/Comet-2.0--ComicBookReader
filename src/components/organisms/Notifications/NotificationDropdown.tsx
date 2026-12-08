'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  X,
  Check,
  Trash2,
  ExternalLink,
  UserCheck,
  MessageCircle,
  Heart,
  AlertTriangle,
  Sparkles,
  Clock,
  Circle,
} from 'lucide-react';
import {
  useNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
  useClearNotifications,
} from '@/hooks/useNotifications';
import Link from 'next/link';
import { formatTimeAgo } from '@/lib/format';

interface NotificationDropdownProps {
  onClose: () => void;
}

export const NotificationDropdown = ({ onClose }: NotificationDropdownProps) => {
  const { data, isLoading } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const deleteNotif = useDeleteNotification();
  const clearAll = useClearNotifications();

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  // Status hues are semantic, not brand: they must match the Toast and badge
  // colours for the same meaning. New/changed events use the accent.
  const getIcon = (type: string) => {
    switch (type) {
      case 'FRIEND_REQUEST_ACCEPTED':
        return <UserCheck className="text-comet-success" size={18} aria-hidden="true" />;
      case 'NEW_MESSAGE':
        return <MessageCircle className="text-comet-accent" size={18} aria-hidden="true" />;
      case 'CONTENT_LIKE':
        return (
          <Heart className="text-comet-error" size={18} fill="currentColor" aria-hidden="true" />
        );
      case 'CONTENT_COMMENT':
        return <MessageCircle className="text-comet-accent" size={18} aria-hidden="true" />;
      case 'NEW_CONTENT':
        return <Sparkles className="text-comet-warning" size={18} aria-hidden="true" />;
      case 'SYSTEM_ALERT':
        return <AlertTriangle className="text-comet-error" size={18} aria-hidden="true" />;
      default:
        return <Bell className="text-comet-muted" size={18} aria-hidden="true" />;
    }
  };

  const handleMarkRead = async (id: string) => {
    await markRead.mutateAsync(id);
  };

  const handleMarkAllRead = async () => {
    await markAllRead.mutateAsync();
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await deleteNotif.mutateAsync(id);
  };

  const handleClearAll = async () => {
    if (confirm('Clear all notifications?')) {
      await clearAll.mutateAsync();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.95 }}
      className="absolute top-full right-0 mt-4 w-[400px] bg-comet-surface rounded-[2rem] shadow-2xl border border-comet-border overflow-hidden z-[200] flex flex-col"
      style={{ maxHeight: 'calc(100vh - 200px)' }}
    >
      {/* Header */}
      <div className="p-6 border-b border-comet-border flex items-center justify-between shrink-0">
        <div>
          <h3 className="text-xl font-black text-comet-text tracking-tight flex items-center gap-2">
            Notifications
            {unreadCount > 0 && (
              <span className="bg-comet-accent text-white text-[10px] px-2 py-0.5 rounded-full font-black">
                {unreadCount} NEW
              </span>
            )}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {notifications.length > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="p-2 text-comet-muted hover:text-comet-accent hover:bg-comet-accent/10 rounded-xl transition-all"
              title="Mark all as read"
            >
              <Check size={18} />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-2 text-comet-muted hover:text-comet-text hover:bg-comet-surface-2 rounded-xl transition-all"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-[100px]">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-10">
            <div
              role="status"
              aria-live="polite"
              className="w-8 h-8 border-4 border-comet-accent/20 border-t-comet-accent rounded-full animate-spin"
              aria-label="Loading notifications"
            />
          </div>
        ) : notifications.length > 0 ? (
          <AnimatePresence initial={false}>
            {notifications.map((notif) => (
              <motion.div
                key={notif.id}
                layout
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                onClick={() => !notif.isRead && handleMarkRead(notif.id)}
                className={`group p-4 rounded-2xl border transition-all cursor-pointer relative ${
                  notif.isRead
                    ? 'bg-comet-surface border-comet-border opacity-60 grayscale-[0.5]'
                    : 'bg-comet-accent/10 border-comet-accent/20 hover:bg-comet-accent/15'
                }`}
              >
                <div className="flex gap-4">
                  <div
                    className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${
                      notif.isRead ? 'bg-comet-surface-2' : 'bg-comet-accent/10'
                    }`}
                  >
                    {getIcon(notif.type)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        className={`text-sm font-bold truncate ${notif.isRead ? 'text-comet-muted' : 'text-comet-text'}`}
                      >
                        {notif.title}
                      </h4>
                      {!notif.isRead && (
                        <Circle
                          size={8}
                          fill="currentColor"
                          className="text-comet-accent shrink-0 mt-1.5"
                        />
                      )}
                    </div>
                    <p className="text-xs mt-1 leading-relaxed text-comet-muted">{notif.message}</p>

                    <div className="flex items-center justify-between mt-3">
                      <span className="text-[10px] font-bold text-comet-muted uppercase tracking-widest flex items-center gap-1">
                        <Clock size={10} />
                        {formatTimeAgo(notif.createdAt)}
                      </span>

                      {notif.link && (
                        <Link
                          href={notif.link}
                          onClick={(e) => {
                            e.stopPropagation();
                            onClose();
                          }}
                          className="text-[10px] font-black text-comet-accent uppercase tracking-widest hover:underline flex items-center gap-1"
                        >
                          View <ExternalLink size={10} />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  onClick={(e) => handleDelete(e, notif.id)}
                  className="absolute top-2 right-2 p-1.5 touch-target text-comet-muted hover:text-comet-error hover:bg-comet-error/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                >
                  <Trash2 size={14} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        ) : (
          <div className="py-20 text-center space-y-4">
            <Bell size={48} className="mx-auto text-comet-muted/40" />
            <div>
              <p className="text-comet-muted font-bold italic tracking-tight uppercase text-xs">
                All caught up!
              </p>
              <p className="text-[10px] text-comet-muted/70 font-medium mt-1">
                No new notifications for you.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="p-4 bg-comet-surface-2/50 border-t border-comet-border shrink-0">
          <button
            onClick={handleClearAll}
            className="w-full py-3 text-[10px] font-black text-comet-muted uppercase tracking-[0.2em] hover:text-comet-error transition-all flex items-center justify-center gap-2"
          >
            <Trash2 size={14} /> Clear All Notifications
          </button>
        </div>
      )}
    </motion.div>
  );
};
