'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  History,
  NotebookPen,
  Plus,
  Printer,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type { Uni } from '../../lib/types';
import styles from './Progress.module.css';

export const STATUSES = [
  'Interested',
  'Preparing',
  'Application started',
  'Submitted',
  'Payment pending',
  'Under consideration',
  'Interview scheduled',
  'Offered',
  'Accepted',
  'Reserved',
  'Rejected',
  'Appealing',
  'Withdrawn',
] as const;

const statusSchema = z.enum(STATUSES);

const sgDay = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore'})
const completionSchema = z.object({
  done: z.boolean().default(false),
  doneAt: z.iso.datetime().nullable().default(null),
});

const customTaskSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().trim().min(1).max(160),
  done: z.boolean().default(false),
  doneAt: z.iso.datetime().nullable().default(null),
  due: z.iso.date().nullable().default(null),
});

const historyEntrySchema = z.object({
  status: statusSchema,
  at: z.iso.datetime(),
});

const uniProgressSchema = z.object({
  status: statusSchema.default('Interested'),
  notes: z.string().max(5000).default(''),
  history: z.array(historyEntrySchema).max(200).default([]),
  custom: z.array(customTaskSchema).max(100).default([]),
  updatedAt: z.iso.datetime().nullable().default(null),
});

export const progressSchema = z.object({
  unis: z.record(z.string().max(40), uniProgressSchema).default({}),
  checklist: z.record(z.string().max(200), completionSchema).default({}),
});

export type ProgressState = z.infer<typeof progressSchema>;
type UniProgress = z.infer<typeof uniProgressSchema>;
type Status = (typeof STATUSES)[number];

const EMPTY_UNI: UniProgress = {
  status: 'Interested',
  notes: '',
  history: [],
  custom: [],
  updatedAt: null,
};

type ChecklistItem = {
  key: string;
  label: string;
  custom: boolean;
  customId?: string;
  done: boolean;
  doneAt: string | null;
  due: string | null;
  source?: { title: string; url: string };
  sharedWith: number;
};

type UndoEntry = { label: string; state: ProgressState };

function taskKey(task: string): string {
  return task.trim().toLowerCase().replace(/\s+/g, ' ');
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function daysFromToday(date?: string): number | null {
  if (!date) return null;
  const parsed = parseISO(date);
  return isValid(parsed) ? differenceInCalendarDays(parsed, parseISO(sgDay.format(new Date()))) : null;
}

function formatDay(date?: string): string {
  if (!date) return '';
  const parsed = parseISO(date);
  return isValid(parsed) ? format(parsed, 'd MMM yyyy') : date;
}

function formatTimestamp(iso: string): string {
  const parsed = parseISO(iso);
  return isValid(parsed) ? parsed.toLocaleString('en-SG',{timeZone:'Asia/Singapore',dateStyle:'medium',timeStyle:'short'}) : iso;
}

function statusTone(status: Status): 'neutral' | 'progress' | 'positive' | 'negative' | 'appeal' {
  switch (status) {
    case 'Offered':
    case 'Accepted':
    case 'Reserved':
      return 'positive';
    case 'Rejected':
    case 'Withdrawn':
      return 'negative';
    case 'Appealing':
      return 'appeal';
    case 'Interested':
      return 'neutral';
    default:
      return 'progress';
  }
}

function deadlineLabel(days: number | null, raw?: string): { text: string; urgent: boolean } | null {
  if (!raw) return null;
  if (days === null) return { text: `Closes ${raw}`, urgent: false };
  if (days < 0) return { text: `Closed ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`, urgent: true };
  if (days === 0) return { text: 'Closes today', urgent: true };
  const text = `Closes in ${days} ${days === 1 ? 'day' : 'days'}`;
  return { text, urgent: days <= 7 };
}

export default function Progress({
  schools,
  value,
  onChange,
}: {
  schools: Uni[];
  value: ProgressState;
  onChange: (v: ProgressState) => void;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newDue, setNewDue] = useState('');
  const noteEditRef = useRef<string | null>(null);

  const state: ProgressState = {
    unis: value?.unis ?? {},
    checklist: value?.checklist ?? {},
  };

  const active = schools.find((s) => s.id === selectedId) ?? schools[0];
  const activeUp = active ? state.unis[active.id] ?? EMPTY_UNI : EMPTY_UNI;

  const sharedCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const school of schools) {
      const seen = new Set<string>();
      for (const doc of school.docs ?? []) {
        const key = taskKey(doc.task);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }, [schools]);

  const items = useMemo<ChecklistItem[]>(() => {
    if (!active) return [];
    const list: ChecklistItem[] = [];
    const seen = new Set<string>();
    for (const doc of active.docs ?? []) {
      const key = taskKey(doc.task);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const done = state.checklist[key];
      const rawSource = active.sources?.[doc.source];
      const source =
        rawSource && /^https?:\/\//i.test(rawSource.url)
          ? { title: rawSource.title, url: rawSource.url }
          : undefined;
      list.push({
        key,
        label: doc.task.trim(),
        custom: false,
        done: !!done?.done,
        doneAt: done?.doneAt ?? null,
        due: null,
        source,
        sharedWith: sharedCounts[key] ?? 1,
      });
    }
    for (const task of activeUp.custom) {
      list.push({
        key: `custom:${task.id}`,
        label: task.label,
        custom: true,
        customId: task.id,
        done: task.done,
        doneAt: task.doneAt,
        due: task.due,
        sharedWith: 1,
      });
    }
    return list;
  }, [active, activeUp, state.checklist, sharedCounts]);

  const docStats = useMemo(() => {
    const keys = new Set<string>();
    for (const school of schools) {
      for (const doc of school.docs ?? []) {
        const key = taskKey(doc.task);
        if (key) keys.add(key);
      }
    }
    let done = 0;
    for (const key of keys) {
      if (state.checklist[key]?.done) done++;
    }
    return { done, total: keys.size };
  }, [schools, state.checklist]);

  const submittedCount = useMemo(
    () =>
      schools.filter((school) => {
        const status = state.unis[school.id]?.status;
        return (
          status === 'Submitted' ||
          status === 'Payment pending' ||
          status === 'Under consideration' ||
          status === 'Interview scheduled' ||
          status === 'Offered' ||
          status === 'Accepted' ||
          status === 'Reserved'
        );
      }).length,
    [schools, state.unis],
  );

  const nextDeadline = useMemo(() => {
    let best: { uni: Uni; days: number } | null = null;
    for (const school of schools) {
      if (!school.close) continue;
      const days = daysFromToday(school.close);
      if (days === null || days < 0) continue;
      if (!best || days < best.days) best = { uni: school, days };
    }
    return best;
  }, [schools]);

  function pushUndo(label: string) {
    setUndoStack((stack) => [...stack.slice(-19), { label, state }]);
  }

  function withUni(id: string, patch: Partial<UniProgress>): ProgressState {
    const current = state.unis[id] ?? EMPTY_UNI;
    return {
      ...state,
      unis: { ...state.unis, [id]: { ...current, ...patch } },
    };
  }

  function undo() {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((stack) => stack.slice(0, -1));
    onChange(last.state);
  }

  function changeStatus(id: string, next: Status) {
    const current = state.unis[id] ?? EMPTY_UNI;
    if (current.status === next) return;
    pushUndo(`Changed status to ${next}`);
    const at = nowIso();
    onChange(
      withUni(id, {
        status: next,
        history: [...current.history, { status: next, at }].slice(-200),
        updatedAt: at,
      }),
    );
  }

  function changeNotes(id: string, notes: string) {
    if (noteEditRef.current !== id) {
      pushUndo('Edited personal notes');
      noteEditRef.current = id;
    }
    onChange(withUni(id, { notes, updatedAt: nowIso() }));
  }

  function toggleDoc(item: ChecklistItem) {
    const done = !item.done;
    pushUndo(`${done ? 'Completed' : 'Reopened'} “${item.label}”`);
    onChange({
      ...state,
      checklist: {
        ...state.checklist,
        [item.key]: { done, doneAt: done ? nowIso() : null },
      },
    });
  }

  function addCustomTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active) return;
    const label = newLabel.trim();
    if (!label || activeUp.custom.length >= 100) return;
    const due = /^\d{4}-\d{2}-\d{2}$/.test(newDue) ? newDue : null;
    pushUndo(`Added task “${label.slice(0, 160)}”`);
    const at = nowIso();
    onChange(
      withUni(active.id, {
        custom: [
          ...activeUp.custom,
          { id: newId(), label: label.slice(0, 160), done: false, doneAt: null, due },
        ],
        updatedAt: at,
      }),
    );
    setNewLabel('');
    setNewDue('');
  }

  function toggleCustomTask(taskId: string) {
    if (!active) return;
    const task = activeUp.custom.find((t) => t.id === taskId);
    if (!task) return;
    const done = !task.done;
    pushUndo(`${done ? 'Completed' : 'Reopened'} “${task.label}”`);
    const at = nowIso();
    onChange(
      withUni(active.id, {
        custom: activeUp.custom.map((t) =>
          t.id === taskId ? { ...t, done, doneAt: done ? at : null } : t,
        ),
        updatedAt: at,
      }),
    );
  }

  function removeCustomTask(taskId: string) {
    if (!active) return;
    const task = activeUp.custom.find((t) => t.id === taskId);
    if (!task) return;
    pushUndo(`Removed task “${task.label}”`);
    onChange(
      withUni(active.id, {
        custom: activeUp.custom.filter((t) => t.id !== taskId),
        updatedAt: nowIso(),
      }),
    );
  }

  function setAllDocs(done: boolean) {
    if (!active) return;
    const keys = new Set(
      (active.docs ?? []).map((doc) => taskKey(doc.task)).filter((key) => key.length > 0),
    );
    if (!keys.size) return;
    pushUndo(done ? 'Completed all checklist items' : 'Reset checklist');
    const at = nowIso();
    const nextChecklist = { ...state.checklist };
    for (const key of keys) {
      const previous = state.checklist[key];
      nextChecklist[key] = {
        done,
        doneAt: done ? (previous?.done ? previous.doneAt : at) : null,
      };
    }
    onChange({
      ...state,
      checklist: nextChecklist,
      unis: { ...state.unis, [active.id]: { ...activeUp, updatedAt: at } },
    });
  }

  function exportChecklist() {
    if (!active) return;
    const lines = [
      `Checklist — ${active.name} (${active.id})`,
      'Your own preparation checklist. User-entered; not confirmation from the university.',
      '',
      ...items.map(
        (item) =>
          `[${item.done ? 'x' : ' '}] ${item.label}` +
          (item.doneAt ? ` (completed ${formatTimestamp(item.doneAt)})` : '') +
          (item.due ? ` (due ${item.due})` : '') +
          (item.source ? ` — ${item.source.url}` : ''),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `checklist-${active.id.replace(/[^a-z0-9-]/gi, '') || 'university'}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const latestHistory = [...activeUp.history].reverse();
  const closeDays = active ? daysFromToday(active.close) : null;
  const closeInfo = active ? deadlineLabel(closeDays, active.close) : null;

  return (
    <section className={styles.root} aria-labelledby="progress-title">
      <header className={styles.intro}>
        <div>
          <p className={styles.micro}>Application tracker</p>
          <h2 id="progress-title" className={styles.title}>
            Your applications
          </h2>
          <p className={styles.lede}>
            Track statuses, write private notes, and work through document checklists. Everything
            here is entered by you and is not confirmation from any university.
          </p>
        </div>
        <span className={styles.entryTag}>
          <NotebookPen size={14} aria-hidden="true" />
          User-entered
        </span>
      </header>

      {!schools.length ? (
        <div className={styles.empty} role="status">
          <AlertCircle size={20} aria-hidden="true" />
          <div>
            <p className={styles.emptyTitle}>No universities to track yet</p>
            <p className={styles.emptyText}>
              Add or load universities in your plan, then return here to record progress and
              checklist items.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className={`${styles.summary} ${styles.noPrint}`}>
            <div className={styles.stat}>
              <span className={styles.micro}>Universities</span>
              <strong className={styles.statValue}>{schools.length}</strong>
            </div>
            <div className={styles.stat}>
              <span className={styles.micro}>Submitted or beyond</span>
              <strong className={styles.statValue}>{submittedCount}</strong>
            </div>
            <div className={styles.stat}>
              <span className={styles.micro}>Documents ready</span>
              <strong className={styles.statValue}>
                {docStats.done}
                <span className={styles.statOf}> / {docStats.total}</span>
              </strong>
            </div>
            <div className={styles.stat}>
              <span className={styles.micro}>Next closing</span>
              <strong className={styles.statValueSmall}>
                {nextDeadline
                  ? `${nextDeadline.uni.id} · ${nextDeadline.days === 0 ? 'today' : `${nextDeadline.days}d`}`
                  : '—'}
              </strong>
              {nextDeadline?.uni.close && (
                <span className={styles.statHint}>{formatDay(nextDeadline.uni.close)}</span>
              )}
            </div>
          </div>

          <div className={`${styles.toolbar} ${styles.noPrint}`}>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={undo}
              disabled={!undoStack.length}
            >
              <Undo2 size={16} aria-hidden="true" />
              {undoStack.length ? `Undo: ${undoStack[undoStack.length - 1].label}` : 'Undo'}
            </button>
            <span className={styles.undoHint} aria-live="polite">
              {undoStack.length ? `${undoStack.length} change${undoStack.length === 1 ? '' : 's'} can be undone` : ''}
            </span>
          </div>

          <div className={styles.layout}>
            <nav className={`${styles.listPane} ${styles.noPrint}`} aria-label="Universities">
              {schools.map((school) => {
                const up = state.unis[school.id] ?? EMPTY_UNI;
                const keys = new Set(
                  (school.docs ?? []).map((doc) => taskKey(doc.task)).filter(Boolean),
                );
                let doneCount = 0;
                for (const key of keys) {
                  if (state.checklist[key]?.done) doneCount++;
                }
                const percent = keys.size ? Math.round((doneCount / keys.size) * 100) : 0;
                const isActive = active?.id === school.id;
                return (
                  <button
                    key={school.id}
                    type="button"
                    className={`${styles.uniButton} ${isActive ? styles.uniButtonActive : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setSelectedId(school.id)}
                  >
                    <span className={styles.uniTop}>
                      <span className={styles.uniId}>{school.id}</span>
                      <span className={styles.statusBadge} data-tone={statusTone(up.status)}>
                        {up.status}
                      </span>
                    </span>
                    <span className={styles.uniName}>{school.name}</span>
                    <span className={styles.uniMeta}>
                      <span>
                        {doneCount}/{keys.size} docs
                      </span>
                      <span>{percent}%</span>
                    </span>
                    <span className={styles.bar} aria-hidden="true">
                      <span className={styles.barFill} style={{ width: `${percent}%` }} />
                    </span>
                  </button>
                );
              })}
            </nav>

            {active && (
              <div className={styles.detail}>
                <div className={styles.detailHead}>
                  <div>
                    <p className={`${styles.micro} ${styles.noPrint}`}>Selected university</p>
                    <h3 className={styles.uniTitle}>
                      <span className={styles.uniId}>{active.id}</span> {active.name}
                    </h3>
                  </div>
                  <div className={styles.window}>
                    {active.open && (
                      <span className={styles.dateChip}>
                        <CalendarDays size={14} aria-hidden="true" />
                        Opens {formatDay(active.open)}
                      </span>
                    )}
                    {active.close && (
                      <span
                        className={`${styles.dateChip} ${closeInfo?.urgent ? styles.dateChipUrgent : ''}`}
                      >
                        <CalendarDays size={14} aria-hidden="true" />
                        {formatDay(active.close)}
                      </span>
                    )}
                  </div>
                </div>

                {closeInfo && (
                  <p
                    className={`${styles.deadlineNote} ${closeInfo.urgent ? styles.deadlineUrgent : ''} ${styles.noPrint}`}
                    role="note"
                  >
                    {closeInfo.urgent && <AlertCircle size={16} aria-hidden="true" />}
                    <span>
                      {closeInfo.text} — associated with your checklist for {active.id}. Dates come
                      from the listed university window; verify with the official source.
                    </span>
                  </p>
                )}

                <section className={`${styles.block} ${styles.noPrint}`} aria-labelledby="status-heading">
                  <div className={styles.blockHead}>
                    <h4 id="status-heading" className={styles.blockTitle}>
                      Application status
                    </h4>
                    <span className={styles.entryTag}>Your entry</span>
                  </div>
                  <label className={styles.fieldLabel} htmlFor="progress-status">
                    Where you are with this application
                  </label>
                  <select
                    id="progress-status"
                    className={styles.select}
                    value={activeUp.status}
                    onChange={(event) => changeStatus(active.id, event.target.value as Status)}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                  <p className={styles.help}>
                    This is your own record only. It is never treated as confirmation from{' '}
                    {active.id}.
                  </p>
                </section>

                <section className={`${styles.block} ${styles.noPrint}`} aria-labelledby="notes-heading">
                  <div className={styles.blockHead}>
                    <h4 id="notes-heading" className={styles.blockTitle}>
                      <NotebookPen size={16} aria-hidden="true" /> Personal notes
                    </h4>
                    <span className={styles.entryTag}>Private · your entry</span>
                  </div>
                  <label className={styles.fieldLabel} htmlFor="progress-notes">
                    Notes for this university
                  </label>
                  <textarea
                    id="progress-notes"
                    className={styles.textarea}
                    rows={3}
                    maxLength={5000}
                    placeholder="e.g. Questions for the admissions office, portfolio ideas, interview reminders"
                    value={activeUp.notes}
                    onFocus={() => {
                      noteEditRef.current = null;
                    }}
                    onBlur={() => {
                      noteEditRef.current = null;
                    }}
                    onChange={(event) => changeNotes(active.id, event.target.value)}
                  />
                  <p className={styles.help}>Only visible to you. Avoid entering NRIC or transcript details.</p>
                </section>

                <section className={styles.block} aria-labelledby="checklist-heading">
                  <div className={styles.blockHead}>
                    <div>
                      <h4 id="checklist-heading" className={styles.blockTitle}>
                        <CheckCircle2 size={16} aria-hidden="true" /> Document checklist
                      </h4>
                      <p className={styles.help}>
                        {items.filter((item) => item.done).length} of {items.length} ready. Identical
                        tasks across universities share one tick.
                      </p>
                    </div>
                    <div className={`${styles.blockActions} ${styles.noPrint}`}>
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => setAllDocs(true)}
                        disabled={!items.some((item) => !item.custom && !item.done)}
                      >
                        <CheckCircle2 size={16} aria-hidden="true" />
                        Check all
                      </button>
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => setAllDocs(false)}
                        disabled={!items.some((item) => !item.custom && item.done)}
                      >
                        <Circle size={16} aria-hidden="true" />
                        Reset
                      </button>
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => window.print()}
                      >
                        <Printer size={16} aria-hidden="true" />
                        Print
                      </button>
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={exportChecklist}
                      >
                        <Download size={16} aria-hidden="true" />
                        Export
                      </button>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <p className={styles.emptyInline}>
                      No document requirements are listed for {active.id} yet. Add your own task below.
                    </p>
                  ) : (
                    <ul className={styles.checklist}>
                      {items.map((item) => {
                        const dueDays = item.due ? daysFromToday(item.due) : null;
                        const dueInfo = item.due ? deadlineLabel(dueDays, item.due) : null;
                        return (
                          <li
                            key={item.key}
                            className={`${styles.checkItem} ${item.done ? styles.checkItemDone : ''}`}
                          >
                            <label className={styles.checkLabel}>
                              <input
                                type="checkbox"
                                className={styles.checkbox}
                                checked={item.done}
                                onChange={() =>
                                  item.custom && item.customId
                                    ? toggleCustomTask(item.customId)
                                    : toggleDoc(item)
                                }
                              />
                              <span className={styles.checkBody}>
                                <span className={styles.checkText}>{item.label}</span>
                                <span className={styles.checkMeta}>
                                  {item.custom && (
                                    <span className={styles.tag}>Custom · your entry</span>
                                  )}
                                  {!item.custom && item.sharedWith > 1 && (
                                    <span className={styles.tag}>
                                      <Users size={12} aria-hidden="true" />
                                      Shared across {item.sharedWith} universities
                                    </span>
                                  )}
                                  {item.done && item.doneAt && (
                                    <span className={styles.metaText}>
                                      Done {formatTimestamp(item.doneAt)}
                                    </span>
                                  )}
                                  {item.due && dueInfo && (
                                    <span
                                      className={`${styles.metaText} ${dueInfo.urgent ? styles.metaUrgent : ''}`}
                                    >
                                      {dueInfo.urgent && <AlertCircle size={12} aria-hidden="true" />}
                                      {dueInfo.text}
                                    </span>
                                  )}
                                  {!item.custom && item.source && (
                                    <a
                                      className={styles.sourceLink}
                                      href={item.source.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {item.source.title}
                                      <ExternalLink size={12} aria-hidden="true" />
                                    </a>
                                  )}
                                </span>
                              </span>
                            </label>
                            {item.custom && item.customId && (
                              <button
                                type="button"
                                className={`${styles.iconButton} ${styles.noPrint}`}
                                onClick={() => removeCustomTask(item.customId as string)}
                                aria-label={`Remove custom task ${item.label}`}
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {activeUp.custom.length>=100 && <p role="status">100 custom tasks saved. Remove one to add another.</p>}
            <form className={`${styles.addForm} ${styles.noPrint}`} onSubmit={addCustomTask}>
                    <div className={styles.addField}>
                      <label className={styles.fieldLabel} htmlFor="custom-task-label">
                        Add your own task
                      </label>
                      <input
                        id="custom-task-label"
                        className={styles.input}
                        type="text"
                        maxLength={160}
                        placeholder="e.g. Ask referee for reference letter"
                        value={newLabel}
                        onChange={(event) => setNewLabel(event.target.value)}
                      />
                    </div>
                    <div className={styles.addFieldSmall}>
                      <label className={styles.fieldLabel} htmlFor="custom-task-due">
                        Due date (optional)
                      </label>
                      <input
                        id="custom-task-due"
                        className={styles.input}
                        type="date"
                        value={newDue}
                        onChange={(event) => setNewDue(event.target.value)}
                      />
                    </div>
                    <button type="submit" className={styles.primaryButton} disabled={!newLabel.trim() || activeUp.custom.length>=100}>
                      <Plus size={16} aria-hidden="true" />
                      Add task
                    </button>
                  </form>
                </section>

                <section className={`${styles.block} ${styles.noPrint}`} aria-labelledby="history-heading">
                  <div className={styles.blockHead}>
                    <h4 id="history-heading" className={styles.blockTitle}>
                      <History size={16} aria-hidden="true" /> Status history
                    </h4>
                    <span className={styles.entryTag}>Recorded by you</span>
                  </div>
                  {latestHistory.length === 0 ? (
                    <p className={styles.emptyInline}>
                      No status changes recorded yet. Current status: {activeUp.status}.
                    </p>
                  ) : (
                    <ol className={styles.historyList}>
                      {latestHistory.map((entry, index) => (
                        <li key={`${entry.at}-${index}`} className={styles.historyItem}>
                          <span className={styles.historyDot} data-tone={statusTone(entry.status)} aria-hidden="true" />
                          <span className={styles.historyStatus}>{entry.status}</span>
                          <time className={styles.historyTime} dateTime={entry.at}>
                            {formatTimestamp(entry.at)}
                          </time>
                        </li>
                      ))}
                    </ol>
                  )}
                  {activeUp.updatedAt && (
                    <p className={styles.help}>Last updated by you: {formatTimestamp(activeUp.updatedAt)}</p>
                  )}
                </section>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
