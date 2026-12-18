import React, { useEffect, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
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
  reminders?: Array<{ id: number; offset_minutes: number; channel: string; enabled: number }>;
}

function getLocalTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toUtcIsoFromLocalInput(dateStr: string, timeStr: string): string {
  const dt = new Date(`${dateStr}T${timeStr}:00`);
  if (Number.isNaN(dt.getTime())) {
    return `${dateStr}T${timeStr}:00Z`;
  }
  return dt.toISOString();
}

function formatLocalTimeHHMM(isoStr: string | null): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr.slice(11, 16);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const CalendarView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'weekly_grid' | 'month'>('list');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [conflictWarning, setConflictWarning] = useState(false);

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEvent['event_type']>('study_task');
  const [dateStr, setDateStr] = useState(() => getLocalTodayStr());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [recurrenceRule, setRecurrenceRule] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [reminderMinutes, setReminderMinutes] = useState('30');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editType, setEditType] = useState<CalendarEvent['event_type']>('study_task');
  const [editDateStr, setEditDateStr] = useState('');
  const [editStartTime, setEditStartTime] = useState('10:00');
  const [editEndTime, setEditEndTime] = useState('11:00');
  const [editPriority, setEditPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [editRecurrence, setEditRecurrence] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [editReminderMinutes, setEditReminderMinutes] = useState('30');
  const [savingEdit, setSavingEdit] = useState(false);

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
    setCreating(true);
    try {
      const isDeadlineOnly = eventType === 'assignment';
      const res = await apiFetch<{ conflictDetected: boolean }>('/api/calendar', {
        method: 'POST',
        body: {
          title,
          eventType,
          localDate: dateStr,
          startAt: isDeadlineOnly ? null : toUtcIsoFromLocalInput(dateStr, startTime),
          endAt: isDeadlineOnly ? null : toUtcIsoFromLocalInput(dateStr, endTime),
          dueAt: isDeadlineOnly ? toUtcIsoFromLocalInput(dateStr, endTime) : null,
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
    } finally {
      setCreating(false);
    }
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingId(ev.id);
    setEditTitle(ev.title);
    setEditType(ev.event_type);
    setEditDateStr(ev.local_date || (ev.start_at || ev.due_at || '').slice(0, 10) || getLocalTodayStr());
    setEditStartTime(formatLocalTimeHHMM(ev.start_at) || '10:00');
    setEditEndTime(formatLocalTimeHHMM(ev.end_at || ev.due_at) || '11:00');
    setEditPriority(ev.priority);
    setEditRecurrence(ev.recurrence_rule);
    const activeRem = ev.reminders?.[0];
    setEditReminderMinutes(activeRem ? String(activeRem.offset_minutes) : '-1');
  };

  const handleSaveEdit = async (e: React.FormEvent, eventId: number) => {
    e.preventDefault();
    setError(null);
    setConflictWarning(false);
    setSavingEdit(true);
    try {
      const isDeadlineOnly = editType === 'assignment';
      const res = await apiFetch<{ conflictDetected?: boolean }>(`/api/calendar/${eventId}`, {
        method: 'PATCH',
        body: {
          title: editTitle,
          eventType: editType,
          localDate: editDateStr,
          startAt: isDeadlineOnly ? null : toUtcIsoFromLocalInput(editDateStr, editStartTime),
          endAt: isDeadlineOnly ? null : toUtcIsoFromLocalInput(editDateStr, editEndTime),
          dueAt: isDeadlineOnly ? toUtcIsoFromLocalInput(editDateStr, editEndTime) : null,
          priority: editPriority,
          recurrenceRule: editRecurrence,
          reminderMinutes: Number(editReminderMinutes),
        },
      });
      if (res.conflictDetected) setConflictWarning(true);
      setEditingId(null);
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setSavingEdit(false);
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
      if (editingId === id) setEditingId(null);
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const weekdays = isAr
    ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const groupedByDate = events.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    const d = ev.local_date ?? (ev.start_at || ev.due_at || '').slice(0, 10) ?? 'Unscheduled';
    if (!acc[d]) acc[d] = [];
    acc[d].push(ev);
    return acc;
  }, {});

  return (
    <div className="d-flex flex-column gap-4">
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
        <form onSubmit={handleCreate} className="d-flex flex-column gap-3">
          <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>{isAr ? 'إضافة موعد أو مهمة جديدة' : 'Create Event or Task'}</h2>
          <div className="row g-3">
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="cal-title" className="form-label small fw-semibold mb-1">{isAr ? 'العنوان' : 'Title'}</label>
              <input
                id="cal-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="masar-input"
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="cal-type" className="form-label small fw-semibold mb-1">{isAr ? 'النوع' : 'Type'}</label>
              <select
                id="cal-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as CalendarEvent['event_type'])}
                className="masar-select"
              >
                <option value="lecture">{isAr ? 'محاضرة' : 'Lecture'}</option>
                <option value="exam">{isAr ? 'امتحان' : 'Exam'}</option>
                <option value="assignment">{isAr ? 'واجب' : 'Assignment'}</option>
                <option value="review_session">{isAr ? 'جلسة مراجعة' : 'Review Session'}</option>
                <option value="study_task">{isAr ? 'مهمة دراسية' : 'Study Task'}</option>
                <option value="personal">{isAr ? 'موعد شخصي' : 'Personal'}</option>
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="cal-date" className="form-label small fw-semibold mb-1">{isAr ? 'التاريخ' : 'Date'}</label>
              <input
                id="cal-date"
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="masar-input font-tabular"
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <div className="row g-2">
                <div className="col-6">
                  <label htmlFor="cal-start" className="form-label small fw-semibold mb-1">{isAr ? 'من' : 'Start'}</label>
                  <input
                    id="cal-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-6">
                  <label htmlFor="cal-end" className="form-label small fw-semibold mb-1">{isAr ? 'إلى / تسليم' : 'End / Due'}</label>
                  <input
                    id="cal-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
              </div>
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="cal-prio" className="form-label small fw-semibold mb-1">{isAr ? 'الأولوية' : 'Priority'}</label>
              <select
                id="cal-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="masar-select"
              >
                <option value="low">{isAr ? 'منخفضة' : 'Low'}</option>
                <option value="medium">{isAr ? 'متوسطة' : 'Medium'}</option>
                <option value="high">{isAr ? 'عالية' : 'High'}</option>
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="cal-rec" className="form-label small fw-semibold mb-1">{isAr ? 'التكرار' : 'Recurrence'}</label>
              <select
                id="cal-rec"
                value={recurrenceRule}
                onChange={(e) => setRecurrenceRule(e.target.value as CalendarEvent['recurrence_rule'])}
                className="masar-select"
              >
                <option value="none">{isAr ? 'بدون تكرار' : 'None'}</option>
                <option value="daily">{isAr ? 'يومي' : 'Daily'}</option>
                <option value="weekly">{isAr ? 'أسبوعي' : 'Weekly'}</option>
                <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="cal-rem" className="form-label small fw-semibold mb-1">{isAr ? 'التذكير (دقائق قبل)' : 'Reminder (min before)'}</label>
              <select
                id="cal-rem"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(e.target.value)}
                className="masar-select"
              >
                <option value="15">{isAr ? 'قبل 15 دقيقة' : '15 min before'}</option>
                <option value="30">{isAr ? 'قبل 30 دقيقة' : '30 min before'}</option>
                <option value="60">{isAr ? 'قبل ساعة' : '60 min before'}</option>
                <option value="-1">{isAr ? 'بدون تذكير' : 'Off'}</option>
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-3 d-flex align-items-end">
              <button type="submit" disabled={creating} className="btn-masar-primary w-100 masar-touch-btn">
                {creating ? <Loader2 size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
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
        <Surface padding="md" className="table-responsive">
          <h2 className="small fw-bold mb-3" style={{ color: '#0F172A' }}>{isAr ? 'شبكة الجدول الأسبوعي' : 'Weekly Schedule Grid'}</h2>
          <div className="d-flex gap-2" style={{ minWidth: 740 }}>
            {weekdays.map((dayName, dayIdx) => {
              const dayEvents = events.filter((ev) => {
                const dStr = ev.local_date || (ev.start_at || ev.due_at || '').slice(0, 10);
                if (!dStr) return false;
                return new Date(dStr + 'T00:00:00Z').getUTCDay() === dayIdx;
              });
              return (
                <div
                  key={dayName}
                  className="flex-fill border rounded-3 p-2"
                  style={{ borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', minHeight: 170, width: '14.28%' }}
                >
                  <div className="small fw-bold pb-2 border-bottom mb-2" style={{ color: '#0F172A', borderColor: '#E2E8F0' }}>{dayName}</div>
                  <div className="d-flex flex-column gap-2">
                    {dayEvents.map((ev) => (
                      <div key={ev.id} className="p-2 rounded-2 bg-white border small" style={{ borderColor: '#E2E8F0' }}>
                        <div className="fw-semibold text-truncate" style={{ color: '#0F172A' }}>{ev.title}</div>
                        <div className="font-tabular mt-1" style={{ color: '#475569', fontSize: '0.72rem' }}>
                          {ev.start_at ? formatLocalTimeHHMM(ev.start_at) : ev.due_at ? formatLocalTimeHHMM(ev.due_at) : ''} ·{' '}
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
            <div className="d-flex flex-column gap-4">
              {Object.entries(groupedByDate)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([dateKey, dayList], gIdx, arr) => (
                  <div key={dateKey} className={gIdx < arr.length - 1 ? 'border-bottom pb-3' : ''} style={{ borderColor: '#F1F5F9' }}>
                    <div className="small fw-bold font-tabular mb-2" style={{ color: '#1D4ED8' }}>{dateKey}</div>
                    <ul className="list-unstyled mb-0">
                      {dayList.map((ev, eIdx) => (
                        <li
                          key={ev.id}
                          className={`py-2 d-flex align-items-center justify-content-between gap-2 small ${eIdx > 0 ? 'border-top' : ''}`}
                          style={{ borderColor: '#F1F5F9' }}
                        >
                          <span
                            className={ev.completed_at ? 'text-decoration-line-through' : 'fw-semibold'}
                            style={{ color: ev.completed_at ? '#475569' : '#0F172A' }}
                          >
                            {ev.title}
                          </span>
                          <span style={{ color: '#475569' }}>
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
            <ul className="list-unstyled mb-0">
              {events.map((ev, idx) => {
                const isEditing = editingId === ev.id;
                const timeDisplay = ev.start_at
                  ? `${formatLocalTimeHHMM(ev.start_at)}${ev.end_at ? ` – ${formatLocalTimeHHMM(ev.end_at)}` : ''}`
                  : ev.due_at
                  ? formatLocalTimeHHMM(ev.due_at)
                  : '';
                return (
                  <li key={ev.id} className={`py-3 ${idx > 0 ? 'border-top' : ''}`} style={{ borderColor: '#F1F5F9' }}>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => void handleSaveEdit(e, ev.id)}
                        className="p-3 rounded-3 border d-flex flex-column gap-3"
                        style={{ backgroundColor: '#F8FAFC', borderColor: '#DCE6F2' }}
                      >
                        <div className="row g-2">
                          <div className="col-12 col-sm-6 col-lg-3">
                            <label htmlFor={`edit-cal-title-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'العنوان' : 'Title'}</label>
                            <input
                              id={`edit-cal-title-${ev.id}`}
                              type="text"
                              required
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="masar-input"
                            />
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3">
                            <label htmlFor={`edit-cal-type-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'النوع' : 'Type'}</label>
                            <select
                              id={`edit-cal-type-${ev.id}`}
                              value={editType}
                              onChange={(e) => setEditType(e.target.value as CalendarEvent['event_type'])}
                              className="masar-select"
                            >
                              <option value="lecture">{isAr ? 'محاضرة' : 'Lecture'}</option>
                              <option value="exam">{isAr ? 'امتحان' : 'Exam'}</option>
                              <option value="assignment">{isAr ? 'واجب' : 'Assignment'}</option>
                              <option value="review_session">{isAr ? 'جلسة مراجعة' : 'Review Session'}</option>
                              <option value="study_task">{isAr ? 'مهمة دراسية' : 'Study Task'}</option>
                              <option value="personal">{isAr ? 'موعد شخصي' : 'Personal'}</option>
                            </select>
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3">
                            <label htmlFor={`edit-cal-date-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'التاريخ' : 'Date'}</label>
                            <input
                              id={`edit-cal-date-${ev.id}`}
                              type="date"
                              required
                              value={editDateStr}
                              onChange={(e) => setEditDateStr(e.target.value)}
                              className="masar-input font-tabular"
                            />
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3">
                            <div className="row g-2">
                              <div className="col-6">
                                <label htmlFor={`edit-cal-start-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'من' : 'Start'}</label>
                                <input
                                  id={`edit-cal-start-${ev.id}`}
                                  type="time"
                                  value={editStartTime}
                                  onChange={(e) => setEditStartTime(e.target.value)}
                                  className="masar-input font-tabular"
                                />
                              </div>
                              <div className="col-6">
                                <label htmlFor={`edit-cal-end-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'إلى' : 'End'}</label>
                                <input
                                  id={`edit-cal-end-${ev.id}`}
                                  type="time"
                                  value={editEndTime}
                                  onChange={(e) => setEditEndTime(e.target.value)}
                                  className="masar-input font-tabular"
                                />
                              </div>
                            </div>
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3">
                            <label htmlFor={`edit-cal-prio-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'الأولوية' : 'Priority'}</label>
                            <select
                              id={`edit-cal-prio-${ev.id}`}
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as 'low' | 'medium' | 'high')}
                              className="masar-select"
                            >
                              <option value="low">{isAr ? 'منخفضة' : 'Low'}</option>
                              <option value="medium">{isAr ? 'متوسطة' : 'Medium'}</option>
                              <option value="high">{isAr ? 'عالية' : 'High'}</option>
                            </select>
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3">
                            <label htmlFor={`edit-cal-rec-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'التكرار' : 'Recurrence'}</label>
                            <select
                              id={`edit-cal-rec-${ev.id}`}
                              value={editRecurrence}
                              onChange={(e) => setEditRecurrence(e.target.value as CalendarEvent['recurrence_rule'])}
                              className="masar-select"
                            >
                              <option value="none">{isAr ? 'بدون تكرار' : 'None'}</option>
                              <option value="daily">{isAr ? 'يومي' : 'Daily'}</option>
                              <option value="weekly">{isAr ? 'أسبوعي' : 'Weekly'}</option>
                              <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
                            </select>
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3">
                            <label htmlFor={`edit-cal-rem-${ev.id}`} className="form-label small fw-semibold mb-1">{isAr ? 'التذكير' : 'Reminder'}</label>
                            <select
                              id={`edit-cal-rem-${ev.id}`}
                              value={editReminderMinutes}
                              onChange={(e) => setEditReminderMinutes(e.target.value)}
                              className="masar-select"
                            >
                              <option value="15">{isAr ? 'قبل 15 دقيقة' : '15 min before'}</option>
                              <option value="30">{isAr ? 'قبل 30 دقيقة' : '30 min before'}</option>
                              <option value="60">{isAr ? 'قبل ساعة' : '60 min before'}</option>
                              <option value="-1">{isAr ? 'بدون تذكير' : 'Off'}</option>
                            </select>
                          </div>
                          <div className="col-12 col-sm-6 col-lg-3 d-flex align-items-end gap-2">
                            <button type="submit" disabled={savingEdit} className="btn-masar-primary">
                              {savingEdit ? (isAr ? 'حفظ...' : 'Saving...') : isAr ? 'حفظ التعديل' : 'Save'}
                            </button>
                            <button type="button" onClick={() => setEditingId(null)} className="btn-masar-outline">
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                        <div className="min-w-0">
                          <div
                            className={`small ${ev.completed_at ? 'text-decoration-line-through' : 'fw-semibold'}`}
                            style={{ color: ev.completed_at ? '#475569' : '#0F172A' }}
                          >
                            {ev.title}
                          </div>
                          <div className="small mt-1 d-flex flex-wrap align-items-center gap-2" style={{ color: '#475569' }}>
                            <span className="font-tabular">{ev.local_date ?? (ev.start_at || ev.due_at || '').slice(0, 10)}</span>
                            {timeDisplay && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span dir="ltr" className="font-tabular">{timeDisplay}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{translateEnum('eventType', ev.event_type, locale)}</span>
                            <span aria-hidden="true">·</span>
                            <span style={ev.priority === 'high' ? { color: '#B91C1C', fontWeight: 600 } : undefined}>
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
                        <div className="d-flex align-items-center gap-2 flex-shrink-0">
                          {!ev.completed_at && (
                            <button type="button" onClick={() => void handleComplete(ev.id)} className="btn-masar-teal">
                              <Check size={14} aria-hidden="true" />
                              <span>{isAr ? 'إنجاز (+10 XP)' : 'Complete (+10 XP)'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditEvent(ev)}
                            aria-label={`${isAr ? 'تعديل' : 'Edit'} ${ev.title}`}
                            className="btn-masar-outline p-1"
                            style={{ minWidth: 36, minHeight: 36 }}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(ev.id)}
                            aria-label={`${isAr ? 'حذف' : 'Delete'} ${ev.title}`}
                            className="btn-masar-danger-outline p-1"
                            style={{ minWidth: 36, minHeight: 36 }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Surface>
      )}
    </div>
  );
};
