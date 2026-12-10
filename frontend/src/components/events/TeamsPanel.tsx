'use client';

import { useState, useRef } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useDroppable, useDraggable } from '@dnd-kit/core';
import { Shuffle, Star, X, Eye, EyeOff, GripVertical } from 'lucide-react';
import Button from '@/components/ui/Button';
import type { EventParticipant, TeamMode } from '@/types';
import { TEAM_MODE_LABELS } from '@/lib/eventFeatures';
import { TEAM_LABELS } from '@/lib/teamLabels';

const TEAMS = {
  A: {
    label: TEAM_LABELS.A,
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    borderDrop: 'border-blue-400',
    text: 'text-blue-700',
    badge: 'bg-blue-600 text-white',
    dot: 'bg-blue-500',
    dropBg: 'bg-blue-100/60',
    btnBg: 'bg-blue-600 hover:bg-blue-700 text-white',
    pill: 'bg-blue-100 text-blue-700',
  },
  B: {
    label: TEAM_LABELS.B,
    bg: 'bg-red-50',
    border: 'border-red-200',
    borderDrop: 'border-red-400',
    text: 'text-red-700',
    badge: 'bg-red-600 text-white',
    dot: 'bg-red-500',
    dropBg: 'bg-red-100/60',
    btnBg: 'bg-red-600 hover:bg-red-700 text-white',
    pill: 'bg-red-100 text-red-700',
  },
} as const;

// ---------------------------------------------------------------------------
// Draggable player row
// ---------------------------------------------------------------------------
function DraggablePlayer({
  participant,
  isOrganizer,
  showCaptain,
  onToggleCaptain,
  team,
  busy,
}: {
  participant: EventParticipant;
  isOrganizer: boolean;
  showCaptain: boolean;
  onToggleCaptain: (p: EventParticipant) => void;
  team: keyof typeof TEAMS;
  busy: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: participant.id,
    disabled: !isOrganizer || busy,
  });

  const c = TEAMS[team];

  return (
    <li
      ref={setNodeRef}
      style={{ opacity: isDragging ? 0.3 : 1 }}
      className={[
        'flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm select-none transition-colors',
        isOrganizer ? 'hover:bg-black/5' : '',
        isDragging ? 'shadow-lg' : '',
      ].join(' ')}
    >
      {isOrganizer && (
        <span
          {...listeners}
          {...attributes}
          className="cursor-grab text-slate-300 hover:text-slate-500 shrink-0 touch-none"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </span>
      )}
      <span className={`w-2 h-2 rounded-full shrink-0 ${c.dot}`} />
      <span className="flex-1 text-slate-800 truncate">{participant.name}</span>
      {participant.isCaptain && <Star className="w-3 h-3 text-amber-500 shrink-0" />}
      {showCaptain && isOrganizer && (
        <button
          onClick={(e) => { e.stopPropagation(); onToggleCaptain(participant); }}
          disabled={busy}
          className={`shrink-0 transition-colors ${participant.isCaptain ? 'text-amber-500 hover:text-amber-400' : 'text-slate-200 hover:text-amber-400'}`}
          title={participant.isCaptain ? 'Usuń kapitana' : 'Ustaw kapitana'}
        >
          <Star className="w-3.5 h-3.5" />
        </button>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Droppable column
// ---------------------------------------------------------------------------
function DroppableColumn({
  team,
  participants,
  isOrganizer,
  showCaptain,
  canManualAssign,
  onToggleCaptain,
  busy,
}: {
  team: keyof typeof TEAMS;
  participants: EventParticipant[];
  isOrganizer: boolean;
  showCaptain: boolean;
  canManualAssign: boolean;
  onToggleCaptain: (p: EventParticipant) => void;
  busy: boolean;
}) {
  const c = TEAMS[team];
  const { setNodeRef, isOver } = useDroppable({ id: `team-${team}` });

  return (
    <div
      ref={setNodeRef}
      className={[
        'rounded-2xl border-2 p-3 transition-all duration-150 min-h-[120px]',
        c.bg,
        isOver && canManualAssign ? `${c.borderDrop} ${c.dropBg}` : c.border,
      ].join(' ')}
    >
      <div className="flex items-center justify-end mb-2.5">
        <span className={`text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center ${c.badge}`}>
          {participants.length}
        </span>
      </div>
      <ul className="space-y-0.5">
        {participants.map((p) => (
          <DraggablePlayer
            key={p.id}
            participant={p}
            isOrganizer={isOrganizer && canManualAssign}
            showCaptain={showCaptain}
            onToggleCaptain={onToggleCaptain}
            team={team}
            busy={busy}
          />
        ))}
        {participants.length === 0 && (
          <li className={`text-xs italic py-2 px-2.5 ${isOver ? c.text : 'text-slate-400'}`}>
            {isOver ? 'Upuść tutaj…' : 'Brak graczy'}
          </li>
        )}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Swipeable row for unassigned players
// ---------------------------------------------------------------------------
const SWIPE_THRESHOLD = 72;

function SwipeablePlayerRow({
  participant,
  busy,
  onAssign,
}: {
  participant: EventParticipant;
  busy: boolean;
  onAssign: (id: string, team: 'A' | 'B') => void;
}) {
  const startX = useRef<number | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [swiping, setSwiping] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
    setOffsetX(0);
    setSwiping(false);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startX.current === null) return;
    const dx = e.touches[0].clientX - startX.current;
    if (Math.abs(dx) > 8) {
      setSwiping(true);
      setOffsetX(dx);
      e.preventDefault(); // stop scroll while swiping
    }
  };

  const handleTouchEnd = () => {
    if (Math.abs(offsetX) >= SWIPE_THRESHOLD && !busy) {
      onAssign(participant.id, offsetX < 0 ? 'A' : 'B');
    }
    setOffsetX(0);
    setSwiping(false);
    startX.current = null;
  };

  const pct = Math.min(Math.abs(offsetX) / SWIPE_THRESHOLD, 1);
  const toBlue = offsetX < 0;
  const toRed = offsetX > 0;
  const committed = Math.abs(offsetX) >= SWIPE_THRESHOLD;

  return (
    <div data-bez-swipe className="relative overflow-hidden rounded-xl">
      {/* Reveal background */}
      <div className={[
        'absolute inset-0 rounded-xl flex items-center transition-colors',
        toBlue ? 'bg-blue-500' : toRed ? 'bg-red-500' : 'bg-slate-100',
      ].join(' ')}
        style={{ opacity: pct * 0.9 }}
      >
        {toBlue && <span className="pl-3 text-xs font-bold text-white">Niebiescy</span>}
        {toRed && <span className="ml-auto pr-3 text-xs font-bold text-white">Czerwoni</span>}
      </div>

      <div
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: swiping ? 'none' : 'transform 0.25s ease',
          ...(committed ? { opacity: 0.6 } : {}),
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative flex items-center gap-2 bg-white rounded-xl px-3 py-2 text-sm text-slate-700 border border-slate-200 touch-pan-y select-none"
      >
        <span className="flex-1 truncate">{participant.name}</span>
        <div className="flex gap-1.5 shrink-0">
          <button
            onClick={() => !busy && onAssign(participant.id, 'A')}
            disabled={busy}
            className="rounded-lg px-2.5 py-0.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
          >
            N
          </button>
          <button
            onClick={() => !busy && onAssign(participant.id, 'B')}
            disabled={busy}
            className="rounded-lg px-2.5 py-0.5 text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
          >
            C
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Unassigned tray
// ---------------------------------------------------------------------------
function UnassignedTray({
  participants,
  isOrganizer,
  busy,
  onAssign,
}: {
  participants: EventParticipant[];
  isOrganizer: boolean;
  busy: boolean;
  onAssign: (id: string, team: 'A' | 'B') => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'team-unassigned' });

  if (participants.length === 0) return null;

  return (
    <div
      ref={setNodeRef}
      className={[
        'mt-3 rounded-2xl border-2 border-dashed p-3 transition-colors',
        isOver ? 'border-slate-400 bg-slate-50' : 'border-slate-200',
      ].join(' ')}
    >
      <p className="text-xs font-semibold text-slate-500 mb-2.5">
        Nieprzypisani: {participants.length}
      </p>
      <div className="space-y-1.5">
        {participants.map((p) =>
          isOrganizer ? (
            <SwipeablePlayerRow
              key={p.id}
              participant={p}
              busy={busy}
              onAssign={onAssign}
            />
          ) : (
            <div
              key={p.id}
              className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 text-sm text-slate-700 border border-slate-200"
            >
              <span className="flex-1 truncate">{p.name}</span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------
export interface TeamsPanelProps {
  teamMode: TeamMode;
  teamA: EventParticipant[];
  teamB: EventParticipant[];
  unassigned: EventParticipant[];
  isOrganizer: boolean;
  teamsPublished: boolean;
  busy: boolean;
  onAssignTeam: (participantId: string, team: 'A' | 'B' | null) => Promise<void>;
  onAssignRandom: () => Promise<void>;
  onClearTeams: () => Promise<void>;
  onToggleCaptain: (p: EventParticipant) => Promise<void>;
  onPublishTeams?: () => Promise<void>;
  onUnpublishTeams?: () => Promise<void>;
  onDisableTeams?: () => Promise<void>;
  /** 'manage' = organizer editing the real squad. 'propose' = a participant
   *  drafting a suggestion, which changes nothing until the organizer accepts
   *  it — so the organizer-only chrome (publish state, disable) is hidden and
   *  the heading says plainly that this is a proposal. */
  variant?: 'manage' | 'propose';
}

export default function TeamsPanel({
  teamMode, teamA, teamB, unassigned, isOrganizer, teamsPublished, busy,
  onAssignTeam, onAssignRandom, onClearTeams, onToggleCaptain, onPublishTeams, onUnpublishTeams, onDisableTeams,
  variant = 'manage',
}: TeamsPanelProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const canManualAssign = ['reczne', 'kapitanowie'].includes(teamMode);
  // Gwiazdka kapitana NIE zależy już od trybu dzielenia drużyn.
  //
  // Dawniej pokazywała się wyłącznie w trybie `kapitanowie`, bo „kapitan"
  // znaczył tylko tyle, co „ten, który wybiera skład". Od zakładki Taktyka
  // znaczy coś jeszcze: kapitan układa ustawienie i publikuje je drużynie.
  // Przy składach ułożonych ręcznie, losowo albo z przyjętej propozycji nie
  // było jak wskazać kapitana — a Taktyka i tak pytała o niego. Efekt: mecz
  // stał na „Taktyka jeszcze nieustalona" i nikt nie mógł tego ruszyć, bo
  // kapitana nie dało się powołać. Klasyczny ślepy zaułek: ekran opisuje stan,
  // z którego nie wychodzi żadna akcja.
  //
  // `variant === 'propose'` zostaje bez gwiazdki celowo — propozycja niczego
  // nie zmienia do czasu przyjęcia, więc powoływanie w niej kapitana byłoby
  // obietnicą bez pokrycia.
  const showCaptain = variant === 'manage';
  const hasTeams = teamA.length > 0 || teamB.length > 0;
  const isBalanced = teamA.length === teamB.length;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  function handleDragStart({ active }: DragStartEvent) {
    setDraggingId(active.id as string);
  }

  async function handleDragEnd({ active, over }: DragEndEvent) {
    setDraggingId(null);
    if (!over) return;
    const target = over.id as string;
    const id = active.id as string;
    if (target === 'team-A') await onAssignTeam(id, 'A');
    else if (target === 'team-B') await onAssignTeam(id, 'B');
    else if (target === 'team-unassigned') await onAssignTeam(id, null);
  }

  const allParticipants = [...teamA, ...teamB, ...unassigned];
  const draggingParticipant = draggingId ? allParticipants.find((p) => p.id === draggingId) : null;

  return (
    // `data-bez-swipe`: cały panel to przeciąganie graczy między drużynami
    // (@dnd-kit) — swipe przełączający zakładki zabrałby to gestowi.
    <div data-bez-swipe className="relative bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
      {/* Turning the split off is a corner cross, not a third button next to
          "Losuj" and "Wyczyść" (owner's call, 2026-12-08). */}
      {isOrganizer && onDisableTeams && (
        <button
          type="button"
          onClick={onDisableTeams}
          disabled={busy}
          aria-label="Wyłącz podział na drużyny"
          title="Wyłącz podział na drużyny"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600 disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      {/* Header */}
      <div className={`flex flex-wrap items-center justify-between gap-3 mb-4 ${isOrganizer && onDisableTeams ? 'pr-8' : ''}`}>
        <div className="flex items-center gap-2.5">
          <Shuffle className="w-4 h-4 text-slate-500" />
          <h2 className="font-semibold text-slate-900">{variant === 'propose' ? 'Twoja propozycja' : 'Składy'}</h2>
          <span className="text-xs text-slate-400">({TEAM_MODE_LABELS[teamMode]})</span>
          {/* Publish state describes the real squad — meaningless for a draft
              proposal, which changes nothing until the organizer accepts it. */}
          {variant === 'manage' && (teamsPublished ? (
            <span className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">opublikowane</span>
          ) : isOrganizer ? (
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">robocze</span>
          ) : null)}
        </div>

        {/* Balance badge */}
        {hasTeams && (
          <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${isBalanced ? 'border-green-200 bg-green-50 text-green-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
            <span className="text-blue-600">{teamA.length}</span>
            <span className="text-slate-400">vs</span>
            <span className="text-red-600">{teamB.length}</span>
            {!isBalanced && <span className="ml-0.5">⚠</span>}
          </div>
        )}
      </div>

      {/* Publish toggle */}
      {variant === 'manage' && isOrganizer && (onPublishTeams || onUnpublishTeams) && (
        <button
          type="button"
          onClick={() => teamsPublished ? onUnpublishTeams?.() : onPublishTeams?.()}
          disabled={busy}
          className="w-full flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 mb-4 text-left hover:bg-slate-100 disabled:opacity-50 transition-colors"
        >
          <span className={teamsPublished ? 'text-primary-700' : 'text-slate-400'}>
            {teamsPublished ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-ink">Opublikuj składy</span>
            <span className="block text-xs text-slate-500">
              {teamsPublished ? 'Gracze widzą podział na drużyny' : 'Tylko Ty widzisz skład, gracze nie'}
            </span>
          </span>
          <span className={['relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors', teamsPublished ? 'bg-primary-700' : 'bg-slate-300'].join(' ')}>
            <span className={['inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform', teamsPublished ? 'translate-x-5' : 'translate-x-0'].join(' ')} />
          </span>
        </button>
      )}

      {/* Organizer actions */}
      {isOrganizer && (
        <div className="flex flex-wrap gap-2 mb-4">
          <Button variant="outline" size="sm" onClick={onAssignRandom} disabled={busy}>
            <Shuffle className="w-3.5 h-3.5" /> Losuj skład
          </Button>
          {hasTeams && (
            <Button variant="outline" size="sm" onClick={onClearTeams} disabled={busy}>
              <X className="w-3.5 h-3.5" /> Wyczyść
            </Button>
          )}
        </div>
      )}


      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        {/* Nieprzypisani — na górze żeby nie szukać */}
        <UnassignedTray
          participants={unassigned}
          isOrganizer={isOrganizer}
          busy={busy}
          onAssign={(id, team) => onAssignTeam(id, team)}
        />

        <div className={`grid grid-cols-2 gap-3 ${unassigned.length > 0 ? 'mt-3' : ''}`}>
          <DroppableColumn
            team="A"
            participants={teamA}
            isOrganizer={isOrganizer}
            showCaptain={showCaptain}
            canManualAssign={canManualAssign}
            onToggleCaptain={onToggleCaptain}
            busy={busy}
          />
          <DroppableColumn
            team="B"
            participants={teamB}
            isOrganizer={isOrganizer}
            showCaptain={showCaptain}
            canManualAssign={canManualAssign}
            onToggleCaptain={onToggleCaptain}
            busy={busy}
          />
        </div>

        <DragOverlay>
          {draggingParticipant && (
            <div className="bg-white rounded-xl border-2 border-slate-300 shadow-xl px-3 py-2 text-sm font-semibold text-slate-800 cursor-grabbing flex items-center gap-2">
              <GripVertical className="w-3.5 h-3.5 text-slate-400" />
              {draggingParticipant.name}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
