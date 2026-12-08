'use client';

import Image from 'next/image';
import { BookOpen, Clock, Trash2 } from 'lucide-react';

import { formatDuration } from '@/lib/format';
import type { ReadingSessionLog } from '@/hooks/useReadingHistory';

interface SessionLogsPanelProps {
  sessions: ReadingSessionLog[];
  isDeletePending: boolean;
  onDeleteSession: (sessionId: string) => void;
}

function formatSessionDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = days[date.getDay()];
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStrFormatted = date.toLocaleDateString([], { month: 'short', day: 'numeric' });

    return `${dayName}, ${dateStrFormatted} at ${timeStr}`;
  } catch {
    return 'Recently';
  }
}

export function SessionLogsPanel({
  sessions,
  isDeletePending,
  onDeleteSession,
}: SessionLogsPanelProps) {
  return (
    <div className="max-w-4xl mx-auto w-full bg-comet-surface p-4 sm:p-6 lg:p-8 rounded-[2.5rem] border border-comet-border shadow-sm space-y-6">
      <div className="flex items-center gap-3 border-b border-comet-border pb-4">
        <div className="w-10 h-10 bg-comet-accent/10 rounded-xl flex items-center justify-center text-comet-accent">
          <Clock size={20} />
        </div>

        <div>
          <h3 className="text-xl font-black text-comet-text tracking-tight italic">
            Session History
          </h3>

          <p className="text-[10px] font-bold text-comet-muted uppercase tracking-widest">
            Recent individual reading sessions
          </p>
        </div>
      </div>

      <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin">
        {sessions.length > 0 ? (
          sessions.map((session) => (
            <div
              key={session.id}
              className="bg-comet-surface-2 p-5 rounded-2xl border border-comet-border flex items-center justify-between group hover:bg-comet-surface hover:border-comet-accent/40 transition-all shadow-sm"
            >
              <div className="flex items-center gap-5 min-w-0">
                <div className="relative w-10 h-14 rounded-lg overflow-hidden shrink-0 shadow bg-comet-surface">
                  {session.comic.coverUrl ? (
                    <Image
                      src={session.comic.coverUrl}
                      alt={session.comic.title}
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  ) : (
                    <BookOpen size={18} className="text-comet-muted absolute inset-0 m-auto" />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-comet-text font-medium text-sm leading-relaxed">
                    Read{' '}
                    <span className="font-black text-comet-accent">{session.pagesRead} pages</span>{' '}
                    of{' '}
                    <span className="font-bold italic text-comet-text truncate inline-block max-w-[200px] align-bottom">
                      {session.comic.title}
                    </span>{' '}
                    in{' '}
                    <span className="font-bold text-comet-text">
                      {formatDuration(session.durationSeconds)}
                    </span>
                    .
                  </p>

                  <p className="text-[10px] font-black text-comet-muted uppercase tracking-widest mt-1">
                    {formatSessionDate(session.createdAt)}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onDeleteSession(session.id)}
                disabled={isDeletePending}
                className="text-comet-muted hover:text-comet-error p-2 hover:bg-comet-error/10 rounded-xl transition-all cursor-pointer shrink-0"
                title="Delete log"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))
        ) : (
          <div className="text-center py-20 bg-comet-surface-2 rounded-[2rem] border border-dashed border-comet-border">
            <Clock size={48} className="text-comet-muted/40 mx-auto mb-4" />

            <h4 className="text-lg font-black text-comet-muted italic">No session logs</h4>

            <p className="text-xs text-comet-muted font-bold max-w-xs mx-auto mt-2">
              When you spend time reading, details of your session will appear here!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
