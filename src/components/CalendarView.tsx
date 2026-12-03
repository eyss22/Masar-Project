import React, { useEffect, useState } from 'react';
import { Calendar as CalendarIcon, Check, Plus, Trash2 } from 'lucide-react';
import type { Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';
import { CompanionBanner } from './ui/MasarCompanion';

interface CalendarEvent {
  id: number;
  title: string;
  description: string;
  event_type: 'lecture' | 'exam' | 'assignment' | 'review_session' | 'study_task' | 'personal';
  start_at: string | null;
  end_at: string | null;
  due_at: string | null;
  local_date: string | null;
  priority: 'low' | 'medium' | 'high';
  recurrence_rule: 'none' | 'daily' | 'weekly' | 'monthly';
  completed_at: string | null;
}

export const CalendarView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'weekly_grid' | 'month'>('list');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState(false);

  // Create form
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEvent['event_type']>('study_task');
  const [dateStr, setDateStr] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [recurrenceRule, setRecurrenceRule] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [reminderMinutes, setReminderMinutes] = useState('30');

  const loadEvents = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ events: CalendarEvent[] }>('/api/calendar');
      setEvents(res.events);
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEvents();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConflictWarning(false);
    try {
      const isDeadlineOnly = eventType === 'assignment';
      const res = await apiFetch<{ conflictDetected: boolean }>('/api/calendar', {
        method: 'POST',
        body: {
          title,
          eventType,
          localDate: dateStr,
          startAt: isDeadlineOnly ? null : `${dateStr}T${startTime}:00Z`,
          endAt: isDeadlineOnly ? null : `${dateStr}T${endTime}:00Z`,
          dueAt: isDeadlineOnly ? `${dateStr}T${endTime}:00Z` : null,
          priority,
          recurrenceRule,
          reminderMinutes: Number(reminderMinutes),
        },
      });
      if (res.conflictDetected) setConflictWarning(true);
      setTitle('');
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleComplete = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/calendar/${id}/complete`, { method: 'POST' });
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/calendar/${id}`, { method: 'DELETE' });
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const weekdays = isAr
    ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Month overview groups events by YYYY-MM-DD cleanly
  const groupedByDate = events.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    const d = ev.local_date ?? (ev.start_at || ev.due_at || '').slice(0, 10) ?? 'Unscheduled';
    if (!acc[d]) acc[d] = [];
    acc[d].push(ev);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'التقويم وجدول المحاضرات الموحد' : 'Unified Calendar & Weekly Schedule'}
        subtitle={
          isAr
            ? 'مصدر واحد للمحاضرات والامتحانات والواجبات والمهام الدراسية مع التذكيرات.'
            : 'Single source of truth for lectures, exams, assignments, and study tasks with reminders.'
        }
        action={
          <SegmentedControl
            value={viewMode}
            onChange={(val) => setViewMode(val as typeof viewMode)}
            ariaLabel={isAr ? 'طريقة عرض التقويم' : 'Calendar view mode'}
            options={[
              { id: 'list', label: isAr ? 'قائمة المواعيد' : 'Agenda' },
              { id: 'weekly_grid', label: isAr ? 'جدول الأسبوع' : 'Weekly Grid' },
              { id: 'month', label: isAr ? 'حسب التاريخ' : 'By Date' },
            ]}
          />
        }
      />

      {conflictWarning && (
        <CompanionBanner
          locale={locale}
          mood="alert"
          tone="warning"
          eyebrow={isAr ? 'تنبيه من رفيق مسار' : 'Schedule Conflict Alert'}
          title={isAr ? 'تم حفظ الموعد مع وجود تداخل زمني' : 'Event saved with an overlapping time slot'}
          message={
            isAr
              ? 'يتداخل هذا الموعد زمنيًا مع حدث آخر في تقويمك؛ راجع جدولك الأسبوعي لتفادي التعارض.'
              : 'This event overlaps with another scheduled item on your calendar; check your weekly grid to adjust if needed.'
          }
        />
      )}

      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      {/* Create Event Form */}
      <Surface padding="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <h2 className="text-sm font-bold text-[#0F172A]">{isAr ? 'إضافة موعد أو مهمة جديدة' : 'Create Event or Task'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="cal-title" className="block text-xs font-semibold mb-1">{isAr ? 'العنوان' : 'Title'}</label>
              <input
                id="cal-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm"
              />
            </div>
            <div>
              <label htmlFor="cal-type" className="block text-xs font-semibold mb-1">{isAr ? 'النوع' : 'Type'}</label>
              <select
                id="cal-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as CalendarEvent['event_type'])}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="lecture">{isAr ? 'محاضرة' : 'Lecture'}</option>
                <option value="exam">{isAr ? 'امتحان' : 'Exam'}</option>
                <option value="assignment">{isAr ? 'واجب' : 'Assignment'}</option>
                <option value="review_session">{isAr ? 'جلسة مراجعة' : 'Review Session'}</option>
                <option value="study_task">{isAr ? 'مهمة دراسية' : 'Study Task'}</option>
                <option value="personal">{isAr ? 'موعد شخصي' : 'Personal'}</option>
              </select>
            </div>
            <div>
              <label htmlFor="cal-date" className="block text-xs font-semibold mb-1">{isAr ? 'التاريخ' : 'Date'}</label>
              <input
                id="cal-date"
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cal-start" className="block text-xs font-semibold mb-1">{isAr ? 'من' : 'Start'}</label>
                <input
                  id="cal-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                />
              </div>
              <div>
                <label htmlFor="cal-end" className="block text-xs font-semibold mb-1">{isAr ? 'إلى / تسليم' : 'End / Due'}</label>
                <input
                  id="cal-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                />
              </div>
            </div>
            <div>
              <label htmlFor="cal-prio" className="block text-xs font-semibold mb-1">{isAr ? 'الأولوية' : 'Priority'}</label>
              <select
                id="cal-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="low">{isAr ? 'منخفضة' : 'Low'}</option>
                <option value="medium">{isAr ? 'متوسطة' : 'Medium'}</option>
                <option value="high">{isAr ? 'عالية' : 'High'}</option>
              </select>
            </div>
            <div>
              <label htmlFor="cal-rec" className="block text-xs font-semibold mb-1">{isAr ? 'التكرار' : 'Recurrence'}</label>
              <select
                id="cal-rec"
                value={recurrenceRule}
                onChange={(e) => setRecurrenceRule(e.target.value as CalendarEvent['recurrence_rule'])}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="none">{isAr ? 'بدون تكرار' : 'None'}</option>
                <option value="daily">{isAr ? 'يومي' : 'Daily'}</option>
                <option value="weekly">{isAr ? 'أسبوعي' : 'Weekly'}</option>
                <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
              </select>
            </div>
            <div>
              <label htmlFor="cal-rem" className="block text-xs font-semibold mb-1">{isAr ? 'التذكير (دقائق قبل)' : 'Reminder (min before)'}</label>
              <select
                id="cal-rem"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="15">{isAr ? 'قبل 15 دقيقة' : '15 min before'}</option>
                <option value="30">{isAr ? 'قبل 30 دقيقة' : '30 min before'}</option>
                <option value="60">{isAr ? 'قبل ساعة' : '60 min before'}</option>
                <option value="-1">{isAr ? 'بدون تذكير' : 'Off'}</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45] min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'إضافة للتقويم' : 'Add Event'}</span>
              </button>
            </div>
          </div>
        </form>
      </Surface>

      {/* Views */}
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : loadError ? (
        <ErrorState locale={locale} message={loadError} onRetry={() => void loadEvents()} />
      ) : viewMode === 'weekly_grid' ? (
        <Surface padding="md" className="overflow-x-auto">
          <h2 className="text-sm font-bold text-[#0F172A] mb-3">{isAr ? 'شبكة الجدول الأسبوعي' : 'Weekly Schedule Grid'}</h2>
          <div className="grid grid-cols-7 gap-2.5 min-w-[740px]">
            {weekdays.map((dayName, dayIdx) => {
              const dayEvents = events.filter((ev) => {
                const dStr = ev.local_date || (ev.start_at || ev.due_at || '').slice(0, 10);
                if (!dStr) return false;
                return new Date(dStr + 'T00:00:00Z').getUTCDay() === dayIdx;
              });
              return (
                <div key={dayName} className="border border-[#E2E8F0] rounded-xl p-2.5 bg-[#F8FAFC] min-h-[170px]">
                  <div className="text-xs font-bold text-[#0F172A] pb-2 border-b border-[#E2E8F0] mb-2">{dayName}</div>
                  <div className="space-y-2">
                    {dayEvents.map((ev) => (
                      <div key={ev.id} className="p-2 rounded-lg bg-white border border-[#E2E8F0] text-xs">
                        <div className="font-semibold text-[#0F172A] truncate">{ev.title}</div>
                        <div className="text-[11px] text-[#475569] font-tabular mt-0.5">
                          {ev.start_at ? ev.start_at.slice(11, 16) : ev.due_at ? ev.due_at.slice(11, 16) : ''} ·{' '}
                          {translateEnum('eventType', ev.event_type, locale)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Surface>
      ) : viewMode === 'month' ? (
        <Surface padding="md">
          {Object.keys(groupedByDate).length === 0 ? (
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد أحداث في تقويمك بعد.' : 'No events on your calendar yet.'}
            />
          ) : (
            <div className="space-y-5">
              {Object.entries(groupedByDate)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([dateKey, dayList]) => (
                  <div key={dateKey} className="border-b border-[#F1F5F9] last:border-0 pb-4 last:pb-0">
                    <div className="text-xs font-bold font-tabular text-[#1E3A5F] mb-2">{dateKey}</div>
                    <ul className="divide-y divide-[#F1F5F9]">
                      {dayList.map((ev) => (
                        <li key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className={ev.completed_at ? 'line-through text-[#475569]' : 'font-semibold text-[#0F172A]'}>
                            {ev.title}
                          </span>
                          <span className="text-[#475569]">
                            {translateEnum('eventType', ev.event_type, locale)} · {translateEnum('priority', ev.priority, locale)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          )}
        </Surface>
      ) : (
        <Surface padding="md">
          {events.length === 0 ? (
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد أحداث في تقويمك بعد.' : 'No events on your calendar yet.'}
              description={isAr ? 'أضف أول محاضرة أو امتحان أو مهمة دراسية من النموذج أعلاه.' : 'Use the form above to schedule your first lecture, exam, or study task.'}
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {events.map((ev) => (
                <li key={ev.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className={`text-sm font-semibold ${ev.completed_at ? 'line-through text-[#475569]' : 'text-[#0F172A]'}`}>
                      {ev.title}
                    </div>
                    <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="font-tabular">{ev.local_date ?? (ev.start_at || ev.due_at || '').slice(0, 10)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{translateEnum('eventType', ev.event_type, locale)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={ev.priority === 'high' ? 'text-[#B91C1C] font-semibold' : ''}>
                        {translateEnum('priority', ev.priority, locale)}
                      </span>
                      {ev.recurrence_rule !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{translateEnum('recurrence', ev.recurrence_rule, locale)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!ev.completed_at && (
                      <button
                        type="button"
                        onClick={() => void handleComplete(ev.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59]"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isAr ? 'إنجاز (+10 XP)' : 'Complete (+10 XP)'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(ev.id)}
                      aria-label={`${isAr ? 'حذف' : 'Delete'} ${ev.title}`}
                      className="p-2 rounded-xl text-[#B91C1C] hover:bg-red-50 min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      )}
    </div>
  );
};
