import { buildNavIndex } from '../store.js';
import { getTasksTree } from '../data/tasks-store.js';
import { getTaskMoodIds, setTaskMoodIds } from '../data/task-moods.js';
import { openMoodPicker } from './mood-picker.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { ICONS } from '../utils/icons.js';
import { openHorizonForTask } from './task-horizon.js';
import { formatInterval, formatTaskDuration, formatActualDuration, formatCountdown, formatLastCompleted, formatShortDateTime, formatDigitalTimer, getTaskDurationMinutes } from '../utils/format-time.js';
import { createPriorityResolver } from '../data/priority-resolver.js';
import { applyMetricStyle } from '../utils/metric-style.js';
import {
  getCooldownState,
  getLastCompletionAt,
  getDifficultyRatings,
  getDifficultyBreakdown,
  getEffectiveDifficulty
} from '../logic/cyclic-schedule.js';
import { buildTaskRating, summarizeTimeProfile, getRatingTimeScore } from '../logic/task-rating.js';
import { getActivityDeckSort, setActivityDeckSort, deckSortKey, orderByMood } from '../data/deck-sort.js';
import { openDeckSortSheet } from './deck-sort-sheet.js';
import { getActiveConnectionBoosts } from '../data/connection-store.js';
import { DESKTOP_LAYOUT_ENABLED } from '../utils/layout-flags.js';
import { getActiveActivity, getVisibleActivities, getActivityTheme } from '../data/activities-store.js';
import { getRecoveryState } from '../logic/recovery.js';
import { isRecoveryMigrationDone } from '../data/recovery-store.js';
import {
  getDeferral,
  isDeferralActive,
  setTimeDeferral,
  setTaskDeferral
} from '../data/deferral-store.js';
import { getDayBoundarySettings, getEffectiveDayBoundaryMinutes } from '../logic/day-boundary.js';
import { getActivityHistogram } from '../data/activity-store.js';
import { appendActivity } from '../data/activity-store.js';
import { showToast } from '../utils/toast.js';
import { buildConnectionGraph, getConnectionsForTask, pickConnectionLinks } from '../logic/connection-profile.js';
import { getTimeProfile } from '../logic/time-profile.js';
import { renderTimeEq } from './time-eq.js';
import { getTaskStatus, TASK_STATUS_LABELS } from '../logic/task-status.js';
import { resolveImageSrc, imageAttrs, hydrateImages } from '../utils/image-src.js';
import { fitTextToLines } from '../utils/fit-text.js';
import { buildTimerPriority, timerPriorityBoost } from '../logic/timer-priority.js';
import { getAverageActualMinutes } from '../logic/task-time.js';
import { getTaskFrequency, formatFrequencyValue } from '../logic/task-frequency.js';
import { getSmartOrder, SMART_ORDER_WEIGHTS } from '../logic/smart-order.js';
import { getTaskNotes } from '../logic/task-notes.js';
import { timeToScore } from '../logic/task-metrics.js';
import { cooldownPercent, cooldownSweepDegrees, cooldownShadeBackground } from '../utils/cooldown-display.js';
import { getTimerForTask, getTimers, getTimerElapsedMs, stopTimer } from '../data/timer-store.js';
import { completeSingleTask, getLog } from '../data/archive-store.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';

// Стили для SVG внутри карточки
const style = document.createElement('style');
style.textContent = `
  .tinder-card .tinder-action-btn svg { width: 40px; height: 40px; }
  .tinder-meta svg { width: 18px; height: 18px; }
  .tinder-meta > span { display: flex; align-items: center; gap: 4px; white-space: nowrap; }
  .tinder-meta svg { flex-shrink: 0; }
  .tinder-card .tinder-placeholder svg { width: 120px; height: 120px; }
  .tinder-desc-line {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 22px;
    margin-top: 2px;
    cursor: pointer;
  }
  .tinder-desc-open {
    width: 20px;
    height: 20px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }
  .tinder-desc-open svg {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
    stroke: currentColor;
    opacity: 0.8;
  }
  .tinder-note-line {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 20px;
    margin-top: 2px;
  }
  .tinder-desc-marquee {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    font-size: 11px;
    line-height: 1.3;
    color: var(--text-muted);
    mask-image: linear-gradient(to right, transparent 0, black 8px, black calc(100% - 14px), transparent 100%);
    -webkit-mask-image: linear-gradient(to right, transparent 0, black 8px, black calc(100% - 14px), transparent 100%);
  }
  .tinder-desc-marquee span {
    display: inline-block;
    min-width: 100%;
  }
  .tinder-desc-marquee.is-running span {
    animation: tinderMarquee 16s linear infinite;
  }
  @keyframes tinderMarquee {
    0% { transform: translateX(100%); }
    100% { transform: translateX(-100%); }
  }
  .tinder-eq {
    filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.45));
  }
  .time-eq {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 36px;
  }
  .time-eq svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    overflow: visible;
  }
  .time-eq-grid-line {
    stroke: var(--border);
    stroke-width: 0.5;
    opacity: 0.18;
    vector-effect: non-scaling-stroke;
  }
  .time-eq-grid-line.is-major {
    stroke: var(--accent);
    stroke-width: 0.7;
    opacity: 0.24;
  }
  .time-eq-area {
    fill: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .time-eq-curve {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
    filter: drop-shadow(0 0 3px color-mix(in srgb, var(--accent) 55%, transparent));
  }
  .time-eq-point line {
    stroke: var(--accent);
    stroke-width: 1.5;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }
  .time-eq-point.is-subjective line {
    stroke: var(--text-muted);
    opacity: 0.85;
    stroke-dasharray: 1.2 1.2;
  }
  .time-eq-point.is-subjective circle {
    fill: var(--text-muted);
    stroke: none;
    opacity: 0.9;
  }
  .time-eq-drop {
    stroke-width: 0.8;
    opacity: 0.28;
  }
  .time-eq-point.is-subjective .time-eq-drop {
    opacity: 0.16;
  }
  .time-eq-axis-tick {
    stroke: var(--accent);
    stroke-width: 1;
    opacity: 0.65;
    vector-effect: non-scaling-stroke;
  }
  .time-eq-legend {
    position: absolute;
    top: 0;
    right: 1px;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 6px;
    font-weight: 700;
    line-height: 1;
    color: var(--text-muted);
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
    pointer-events: none;
    white-space: nowrap;
  }
  .time-eq-legend i {
    display: inline-block;
    width: 4px;
    height: 4px;
    margin-right: 2px;
    border-radius: 50%;
    background: var(--accent);
    vertical-align: middle;
  }
  .time-eq-legend i.is-subjective {
    background: var(--text-muted);
  }
  .time-eq-labels {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .time-eq-time {
    position: absolute;
    transform: translate(-50%, 0);
    color: var(--accent);
    font-size: 6px;
    line-height: 1;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
  }
  .time-eq-now {
    position: absolute;
    top: 5.9%;
    height: 64.7%;
    width: 1px;
    background: var(--accent);
    opacity: 0.85;
    box-shadow: 0 0 6px color-mix(in srgb, var(--accent) 75%, transparent);
    pointer-events: none;
    animation: tinderNowPulse 1s ease-in-out infinite;
  }
  .time-eq-now-label {
    position: absolute;
    top: 0;
    transform: translate(-50%, -2px);
    z-index: 2;
    padding: 1px 3px;
    border: 1px solid color-mix(in srgb, var(--accent) 60%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--bg-main) 74%, transparent);
    color: var(--accent);
    font-size: 5.5px;
    line-height: 1.1;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
    pointer-events: none;
  }
  .time-eq-now::before {
    content: '';
    position: absolute;
    top: -2px;
    left: 50%;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--accent);
    transform: translateX(-50%);
    box-shadow: 0 0 7px var(--accent);
  }
  .time-eq-curve.is-animated {
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: tinderEqDraw 0.18s ease-out forwards;
  }
  .time-eq-area.is-animated {
    opacity: 0;
    animation: tinderEqArea 0.15s ease-out 0.04s forwards;
  }
  .time-eq-point.is-animated {
    opacity: 0;
    animation: tinderEqPoint 0.1s ease-out forwards;
  }
  .time-eq-now.is-animated::before {
    animation: tinderEqNow 0.45s ease-out 0.12s 1;
  }
  @keyframes tinderEqDraw {
    to { stroke-dashoffset: 0; }
  }
  @keyframes tinderEqArea {
    to { opacity: 1; }
  }
  @keyframes tinderEqPoint {
    to { opacity: 1; }
  }
  @keyframes tinderEqNow {
    0% { transform: translateX(-50%) scale(0.7); opacity: 0.6; }
    55% { transform: translateX(-50%) scale(1.8); opacity: 1; }
    100% { transform: translateX(-50%) scale(1); opacity: 1; }
  }
  @keyframes tinderNowPulse {
    0%, 100% {
      opacity: 0.85;
      box-shadow: 0 0 6px color-mix(in srgb, var(--accent) 75%, transparent);
    }
    50% {
      opacity: 0.4;
      box-shadow: 0 0 2px color-mix(in srgb, var(--accent) 35%, transparent);
    }
  }
  .tinder-metric { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .tinder-metric-value {
    display: flex;
    align-items: center;
    height: 34px;
    font-size: 30px;
    font-weight: 800;
    line-height: 1.1;
    text-shadow: 0 2px 4px rgba(0,0,0,0.5);
    transition: opacity 0.3s, text-shadow 0.3s;
  }
  .tinder-metric-label {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    opacity: 0.72;
    text-shadow: 0 1px 2px rgba(0,0,0,0.8);
  }
  .tinder-metric-source {
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.3px;
    text-transform: uppercase;
    opacity: 0.85;
    text-shadow: 0 1px 2px rgba(0,0,0,0.8);
  }
  .tinder-metric-source.is-fact { color: var(--accent); }
  .tinder-metric-source.is-calibrated { color: var(--text-secondary); }
  .tinder-metric-source.is-estimate { color: var(--text-muted); }
  .tinder-completions {
    position: absolute;
    top: 54px;
    left: 16px;
    z-index: 10;
    color: var(--text-secondary);
    font-size: 11px;
    font-weight: 700;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
    white-space: nowrap;
    pointer-events: none;
  }
  .tinder-connection-links {
    position: absolute;
    top: 78px;
    z-index: 11;
    display: flex;
    flex-direction: column;
    gap: 6px;
    pointer-events: auto;
  }
  .tinder-connection-links.is-prev {
    left: 10px;
    align-items: flex-start;
  }
  .tinder-connection-links.is-next {
    right: 10px;
    align-items: flex-end;
  }
  .tinder-connection-link {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    width: 108px;
    height: 28px;
    flex: 0 0 auto;
    padding: 0 12px;
    border: 1px solid color-mix(in srgb, var(--border) 75%, var(--text-main) 25%);
    border-radius: 10px;
    background: color-mix(in srgb, var(--bg-main) 62%, transparent);
    color: var(--text-main);
    font-family: inherit;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    cursor: pointer;
    opacity: 0.86;
    backdrop-filter: blur(3px);
    transition: opacity 0.15s, border-color 0.15s, background 0.15s, transform 0.15s;
    -webkit-tap-highlight-color: transparent;
  }
  .tinder-connection-links.is-next .tinder-connection-link {
    justify-content: flex-end;
    text-align: right;
  }
  .tinder-connection-links.is-next .tinder-connection-link.is-running {
    justify-content: flex-start;
    text-align: left;
  }
  .tinder-connection-link-text {
    display: inline-block;
    flex: 0 0 auto;
    min-width: 100%;
    white-space: nowrap;
  }
  .tinder-connection-link.is-running {
    justify-content: flex-start;
    text-align: left;
    mask-image: linear-gradient(to right, transparent 0, black 7px, black calc(100% - 7px), transparent 100%);
    -webkit-mask-image: linear-gradient(to right, transparent 0, black 7px, black calc(100% - 7px), transparent 100%);
  }
  .tinder-connection-link.is-running .tinder-connection-link-text {
    animation: tinderConnectionMarquee 9s ease-in-out infinite alternate;
  }
  @keyframes tinderConnectionMarquee {
    0%, 18% { transform: translateX(0); }
    82%, 100% { transform: translateX(calc(-1 * var(--connection-shift, 0px))); }
  }
  .tinder-connection-link:hover,
  .tinder-connection-link:focus-visible {
    opacity: 1;
    border-color: var(--accent);
    background: color-mix(in srgb, var(--bg-main) 80%, transparent);
    outline: none;
  }
  .tinder-connection-link:active {
    transform: scale(0.97);
  }
  .tinder-metric-item {
    appearance: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    padding: 0;
    border: none;
    background: none;
    color: var(--text-main);
    font-family: inherit;
    cursor: default;
    pointer-events: none;
    -webkit-tap-highlight-color: transparent;
  }
  button.tinder-metric-item {
    cursor: pointer;
    pointer-events: auto;
  }
  button.tinder-metric-item:focus-visible { outline: none; }
  .tinder-metric-item .tinder-metric-value { color: var(--text-main); }
  .tinder-metric-item.is-active .tinder-metric-value { color: var(--accent); }
  .tinder-metric-item.is-active .tinder-metric-label { color: var(--accent); opacity: 1; }
  .tinder-mood-row {
    display: flex;
    flex-wrap: nowrap;
    gap: 5px;
    margin: 0 0 7px;
    pointer-events: auto;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }
  .tinder-mood-row::-webkit-scrollbar { display: none; }
  .tinder-mood-chip {
    appearance: none;
    flex: 0 0 auto;
    max-width: 100%;
    padding: 3px 8px;
    border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border));
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--text-main);
    font-family: inherit;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  .tinder-mood-chip.is-active {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--bg-main);
  }
  .tinder-mood-chip.is-empty {
    border-color: var(--border);
    background: color-mix(in srgb, var(--bg-main) 55%, transparent);
    color: var(--text-secondary);
  }
  .tinder-metric-value.is-text {
    height: 34px;
    max-width: 100%;
    font-size: 24px;
    letter-spacing: -0.2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tinder-rating-recovery {
    min-height: 9px;
    font-size: 8px;
    line-height: 1.1;
    font-weight: 700;
    letter-spacing: 0.2px;
    color: var(--text-secondary);
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  @keyframes tinderTimerRunPulse {
    0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 55%, transparent); }
    50% { box-shadow: 0 0 0 8px color-mix(in srgb, var(--accent) 0%, transparent); }
  }
  @keyframes tinderTimerPausePulse {
    0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 35%, transparent); }
    50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 0%, transparent); }
  }
  .tinder-timer-btn.is-running { animation: tinderTimerRunPulse 1.4s ease-out infinite; }
  .tinder-timer-btn.is-paused { animation: tinderTimerPausePulse 2.2s ease-in-out infinite; }
  .tinder-connection-badge {
    display: inline-block;
    max-width: 100%;
    box-sizing: border-box;
    margin-bottom: 5px;
    padding: 2px 8px;
    border: 1px solid color-mix(in srgb, var(--accent) 55%, var(--border));
    border-radius: 7px;
    color: var(--text-main);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.1px;
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tinder-connection-badge strong { color: var(--accent); }
  .tinder-stage {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: stretch;
    justify-content: center;
    overflow: hidden;
    box-sizing: border-box;
  }
  .tinder-focus-card {
    width: 100%;
    max-width: 620px;
    height: 100%;
    overflow: hidden;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    transition: transform 0.32s ease, opacity 0.32s ease, box-shadow 0.32s ease;
  }
  .tinder-side-card {
    appearance: none;
    position: relative;
    flex: 0 0 auto;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 22px;
    overflow: hidden;
    background: var(--bg-panel);
    color: var(--text-main);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    opacity: 0.7;
    transform: scale(0.9);
    transition: opacity 0.32s ease, transform 0.32s ease, box-shadow 0.32s ease, border-color 0.2s ease;
    display: none;
    flex-direction: column;
  }
  .tinder-side-card:hover {
    opacity: 0.82;
    border-color: var(--accent);
  }
  .tinder-side-hit {
    appearance: none;
    position: absolute;
    inset: 0;
    z-index: 20;
    padding: 0;
    border: none;
    border-radius: inherit;
    background: transparent;
    cursor: pointer;
  }
  .tinder-side-slot {
    flex: 0 0 auto;
    visibility: hidden;
    display: none;
  }
  .tinder-side-card.is-outer,
  .tinder-side-slot.is-outer {
    visibility: hidden;
  }
  .tinder-side-card.is-outer.is-outer-visible,
  .tinder-side-slot.is-outer.is-outer-visible {
    visibility: visible;
  }
  .tinder-nav-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 30;
    width: 46px;
    height: 46px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: color-mix(in srgb, var(--bg-panel) 86%, transparent);
    color: var(--text-main);
    display: none;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: var(--shadow);
    backdrop-filter: blur(10px);
    transition: border-color 0.15s ease, color 0.15s ease, transform 0.15s ease;
  }
  .tinder-nav-arrow.is-prev { left: 14px; }
  .tinder-nav-arrow.is-next { right: 14px; }
  .tinder-nav-arrow.is-next svg { transform: rotate(180deg); }
  .tinder-nav-arrow svg {
    width: 20px;
    height: 20px;
    stroke: currentColor;
  }
  .tinder-nav-arrow:hover {
    border-color: var(--accent);
    color: var(--accent);
    transform: translateY(-50%) scale(1.06);
  }
  .tinder-nav-arrow:disabled {
    opacity: 0.28;
    cursor: default;
    transform: translateY(-50%);
  }
  .tinder-stage.is-animating {
    pointer-events: none;
  }
  /*
    ВРЕМЕННО ОТКЛЮЧЕНО: ПК-адаптив колоды — сайд-карточки, стрелки, широкий карусель.
    Причина: нужен привычный мобильный интерфейс для тестов.
    Вернуть: удалить этот комментарий-обёртку и включить DESKTOP_LAYOUT_ENABLED.

  @media (min-width: 640px) and (max-width: 999px) {
    .tinder-stage {
      align-items: center;
    }
    .tinder-focus-card {
      width: auto;
      max-width: 100%;
      height: min(100%, 760px);
      aspect-ratio: 9 / 19;
    }
  }
  @media (min-width: 1000px) {
    .tinder-stage {
      align-items: center;
      gap: 14px;
      padding: 0 12px;
    }
    .tinder-metrics {
      gap: clamp(8px, 1.5vw, 22px) !important;
    }
    .tinder-nav-arrow {
      display: flex;
    }
    .tinder-focus-card,
    .tinder-side-card,
    .tinder-side-slot {
      width: auto;
      max-width: none;
      height: min(calc((100vw - 360px) / 3 * 19 / 9), 100%, 760px);
      aspect-ratio: 9 / 19;
      flex: 0 0 auto;
    }
    .tinder-side-card,
    .tinder-side-slot {
      display: flex;
    }
  }
  @media (min-width: 1100px) {
    .tinder-stage {
      gap: 22px;
      padding: 0 18px;
    }
    .tinder-focus-card,
    .tinder-side-card,
    .tinder-side-slot {
      height: min(calc((100vw - 390px) / 3 * 19 / 9), 100%, 760px);
    }
  }  */

`;
document.head.appendChild(style);

function taskWord(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'задачи';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'задач';
  return 'задач';
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

// Фото рисуется в <canvas>, а не выводится как <img>/background-image:
// браузер не считает canvas изображением и не показывает над ним
// свои hover-панели и «Сохранить изображение».
function drawImageCover(canvas, src) {
  const ctx = canvas.getContext('2d');
  const img = new Image();
  let observer = null;
  let frame = 0;

  function paint() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || !img.naturalWidth) return;

    const dpr = window.devicePixelRatio || 1;
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }

    // object-fit: cover вручную
    const scale = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;

    ctx.clearRect(0, 0, bw, bh);
    ctx.drawImage(img, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
  }

  img.onload = () => {
    paint();
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(paint);
      });
      observer.observe(canvas);
    }
  };
  img.src = src;

  return () => {
    cancelAnimationFrame(frame);
    if (observer) observer.disconnect();
    img.onload = null;
  };
}

export function renderTinderView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  let nav = buildNavIndex(getTasksTree());
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeActivity = getActiveActivity();
  const themeFilter = getThemeFilter(getActivityTheme(activeActivity));
  let priorityResolver = createPriorityResolver(nav, activeMoodId);
  let connectionBoosts = new Map();
  let connectionGraph = buildConnectionGraph([], { now: Date.now() });
  const recoveryEnabled = isRecoveryMigrationDone();
  let recoveryStates = new Map();
  let deferralStates = new Map();
  // Задачи, для которых действует явный выбор «Когда показать снова?».
  // Он важнее и примерного восстановления, и интервала — даже после истечения.
  let deferredIds = new Set();
  const dayBoundaryMinutes = getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5 })
  );

  function collectLeaves() {
    const result = [];
    const now = Date.now();
    recoveryStates = new Map();
    deferralStates = new Map();
    deferredIds = new Set();

    nav.byId.forEach(node => {
      if (!node.isLeaf) return;

      if (node.type === 'cyclic') {
        const deferral = getDeferral(node.id, now, dayBoundaryMinutes);
        if (deferral) {
          deferredIds.add(node.id);
          if (isDeferralActive(deferral)) deferralStates.set(node.id, deferral);
        } else if (recoveryEnabled) {
          const recovery = getRecoveryState(node, { now });
          if (recovery && recovery.multiplier < 1) recoveryStates.set(node.id, recovery);
        }
      }

      result.push(node);
    });

    // Взвешенная релевантность: важность + скорость + сложность.
    // После минимального отдыха приоритет плавно растёт до обычного.
    // Активный таймер — первым, таймеры на паузе — сразу после него.
    const timerPriority = buildTimerPriority(getTimers());
    connectionBoosts = getActiveConnectionBoosts(now);
    connectionGraph = buildConnectionGraph(getLog(), { now });

    // Порядок колоды задаёт выбранная метрика: важность, время или сложность.
    // Кулдаун не скрывает задачу, а опускает её: чем дальше от восстановления,
    // тем ниже карточка. Сила штрафа — COOLDOWN_WEIGHT (по умолчанию 10).
    const COOLDOWN_WEIGHT = 10;

    // Сортировка идёт ровно по тому числу, которое видно на карточке.
    // Задачи без замеров и без оценки по времени уходят в конец:
    // пустая догадка не должна стоять выше измеренного.
    const timeInfoOf = task => {
      const average = getAverageActualMinutes(task);
      if (average !== null) return { value: timeToScore(average), known: true };

      const minutes = getTaskDurationMinutes(task && task.duration);
      if (Number.isFinite(minutes) && minutes > 0) {
        return { value: timeToScore(minutes), known: true };
      }
      return { value: 5, known: false };
    };

    const METRIC_UNKNOWN_OFFSET = -1000;

    // Активное настроение не скрывает и не взвешивает задачи.
    // Колода просто делится на две части: сначала все задачи настроения
    // (включая восстанавливающиеся), потом всё остальное.
    const activeActivityId = activeActivity ? activeActivity.id : '';

    const completionCountOf = task => (
      Array.isArray(task && task.completionHistory) ? task.completionHistory.length : 0
    );

    // Число выполнений нормируется в 0..10 по самому частому, чтобы
    // влезть в общую шкалу ключей сортировки.
    const maxCompletions = deckSort.metric === 'completions'
      ? Math.max(1, ...result.map(completionCountOf))
      : 1;

    const metricOf = task => {
      if (deckSort.metric === 'time') return timeInfoOf(task);
      if (deckSort.metric === 'difficulty') {
        return { value: getEffectiveDifficulty(task), known: true };
      }
      if (deckSort.metric === 'frequency') {
        const frequency = getTaskFrequency(task, now);
        return { value: frequency.score, known: frequency.known };
      }
      if (deckSort.metric === 'completions') {
        return {
          value: (completionCountOf(task) / maxCompletions) * 10,
          known: true
        };
      }
      if (deckSort.metric === 'smart') {
        const smart = getSmartOrder(task, {
          now,
          importance: priorityResolver.resolve(task.id)
        });
        return { value: smart.score, known: true };
      }
      return { value: priorityResolver.resolve(task.id), known: true };
    };

    const entries = result.map(task => {
      const metric = metricOf(task);
      return {
        task,
        key: deckSortKey(metric.value, deckSort.order),
        known: metric.known,
        tagged: Boolean(activeActivityId) && getTaskMoodIds(task).includes(activeActivityId)
      };
    });

    const score = entry => {
      const { task, known } = entry;
      const key = entry.key;

      let multiplier = 1;
      let connectionEligible = true;
      const recovery = recoveryStates.get(task.id);
      const deferral = deferralStates.get(task.id);

      if (deferral) {
        multiplier = Number(deferral.multiplier) || 1;
      } else if (recovery) {
        multiplier = Number(recovery.multiplier) || 1;
      } else if (!deferredIds.has(task.id)) {
        const cooldown = getCooldownState(task, now);
        multiplier = Number(cooldown.multiplier) || 1;
        if (cooldown.isCooling) connectionEligible = false;
      }

      const connection = connectionBoosts.get(task.id);
      const connectionMultiplier = connectionEligible && connection
        ? Number(connection.multiplier) || 1
        : 1;

      const cooldownPenalty = (1 - Math.max(0, Math.min(1, multiplier))) * COOLDOWN_WEIGHT;
      const connectionBonus = (connectionMultiplier - 1) * COOLDOWN_WEIGHT;
      const unknownOffset = known ? 0 : METRIC_UNKNOWN_OFFSET;

      return timerPriorityBoost(task.id, timerPriority)
        + key - cooldownPenalty + connectionBonus + unknownOffset;
    };

    return orderByMood(entries, score).map(entry => entry.task);
  }

  let deckSort = getActivityDeckSort(activeActivity ? activeActivity.id : '');
  let leaves = collectLeaves();
  let counterData = null;
  let timerListener = null;
  let currentIndex = leaves.length ? 0 : -1;

  function pathKeyOf(leaf) {
    return leaf ? leaf.path.join(' / ') : null;
  }

  /**
   * Ставит текущую карточку на её место в отсортированной колоде.
   * Так она не «прыгает» под пальцем, а следующая карточка всегда
   * берётся из актуального порядка остальных задач.
   */
  function pinCurrentCard(sortedLeaves, currentPath, pinnedIndex, currentId = null) {
    const current = currentId
      ? sortedLeaves.find(l => l.id === currentId)
      : (currentPath ? sortedLeaves.find(l => pathKeyOf(l) === currentPath) : null);

    if (!current) {
      leaves = sortedLeaves;
      currentIndex = Math.min(pinnedIndex, Math.max(0, leaves.length - 1));
      return;
    }

    const rest = sortedLeaves.filter(l => l.id !== current.id);
    rest.splice(Math.min(pinnedIndex, rest.length), 0, current);
    leaves = rest;
    currentIndex = Math.min(pinnedIndex, leaves.length - 1);
  }

  /**
   * После выполнения пересобирает колоду: выполненная карточка
   * уходит в конец, на экране остаётся задача с тем же номером.
   */
  function rebuildDeckAfterAction(taskId) {
    const previousIndex = leaves.findIndex(l => l.id === taskId);

    nav = buildNavIndex(getTasksTree());
    priorityResolver = createPriorityResolver(nav, activeMoodId);
    leaves = collectLeaves();

    const completedIndex = leaves.findIndex(l => l.id === taskId);
    if (completedIndex !== -1) {
      const [completed] = leaves.splice(completedIndex, 1);
      leaves.push(completed);
    }

    if (previousIndex >= 0 && leaves.length) {
      currentIndex = previousIndex >= leaves.length - 1 ? 0 : previousIndex;
    } else {
      currentIndex = 0;
    }

    counterData = null;
    render();
  }

  /**
   * Обновляет порядок колоды раз в минуту, не переключая карточку.
   */
  function resortLeaves() {
    if (!leaves.length) return;
    const current = leaves[currentIndex];
    pinCurrentCard(collectLeaves(), pathKeyOf(current), currentIndex, current ? current.id : null);
    counterData = buildCounterData();
  }

  // Восстановление позиции
  const savedPath = localStorage.getItem('bonsai-tinder-last-path');
  const savedIndex = localStorage.getItem('bonsai-tinder-restore-index');
  if (savedPath) {
    try {
      const pathArr = JSON.parse(savedPath);
      const idx = leaves.findIndex(l => l.path.join(' / ') === pathArr.join(' / '));
      if (idx !== -1) currentIndex = idx;
      else if (savedIndex) currentIndex = parseInt(savedIndex) || 0;
    } catch (e) {}
    localStorage.removeItem('bonsai-tinder-last-path');
    localStorage.removeItem('bonsai-tinder-restore-index');
  } else if (savedIndex) {
    const idx = parseInt(savedIndex);
    if (!isNaN(idx) && idx < leaves.length) currentIndex = idx;
    localStorage.removeItem('bonsai-tinder-restore-index');
  }

  function buildTaskCardContext(leaf, index) {
    const path = leaf.path.slice(1, -1).join(' / ');
    const parentNode = leaf.parentId ? nav.byId.get(leaf.parentId) : null;
    const parentName = parentNode ? parentNode.name : '';
    const parentIsRoot = leaf.parentId === nav.rootId;
    const leafPriority = priorityResolver.resolve(leaf.id);
    const calibratedTimeScore = leaf.sortTimeScore !== null && leaf.sortTimeScore !== undefined
      ? Number(leaf.sortTimeScore)
      : null;
    const leafTimeScore = getRatingTimeScore(leaf);
    const leafDifficulty = getEffectiveDifficulty(leaf);
    const isCyclic = leaf.type === 'cyclic';
    const hasDeferral = deferredIds.has(leaf.id);
    const rawRecovery = recoveryStates.get(leaf.id);
    const recovery = !hasDeferral && rawRecovery && rawRecovery.multiplier < 1 ? rawRecovery : null;
    const rawDeferral = deferralStates.get(leaf.id);
    const deferral = rawDeferral && isDeferralActive(rawDeferral) ? rawDeferral : null;
    const recoveryMultiplier = deferral
      ? deferral.multiplier
      : (recovery ? recovery.multiplier : 1);
    const cooldown = !hasDeferral && !recovery && isCyclic ? getCooldownState(leaf, Date.now()) : null;
    const isCooling = !!cooldown && cooldown.isCooling;
    const recoveryOpacity = recoveryMultiplier < 1
      ? 0.3 + 0.7 * Math.pow(recoveryMultiplier, 1.4)
      : 1;
    const cardOpacity = recoveryMultiplier < 1
      ? recoveryOpacity
      : (isCooling ? cooldown.opacity : 1);
    const recoveryActive = !!(recovery && recovery.multiplier < 1);
    const deferralTimeActive = !!(deferral && deferral.mode === 'time' && deferral.remainingMs > 0);
    let overlayRatio = 0;
    let overlayNextAt = null;
    let overlayRemainingMs = 0;
    let overlayRestoreLabel = 'восстановится';
    let overlayCountdownLabel = 'до восстановления';
    if (deferralTimeActive) {
      overlayRatio = deferral.multiplier;
      overlayNextAt = deferral.until;
      overlayRemainingMs = deferral.remainingMs;
      overlayRestoreLabel = 'вернётся';
      overlayCountdownLabel = 'через';
    } else if (isCooling) {
      overlayRatio = cooldown.ratio;
      overlayNextAt = cooldown.nextAt;
      overlayRemainingMs = cooldown.remainingMs;
    } else if (recoveryActive) {
      overlayRatio = recovery.multiplier;
      overlayNextAt = recovery.fullWeightAt;
      overlayRemainingMs = recovery.remainingMs;
    }
    const showCooldownOverlay = deferralTimeActive || isCooling || recoveryActive;
    const lastCompletedAt = getLastCompletionAt(leaf);
    const timeProfile = getTimeProfile(leaf, { activeMoodId, now: Date.now() });
    const connectionBoost = !isCooling
      ? (connectionBoosts.get(leaf.id) || null)
      : null;
    const connectionMultiplier = connectionBoost
      ? Number(connectionBoost.multiplier) || 1
      : 1;
    const connections = getConnectionsForTask(connectionGraph, leaf.id);
    const availableIds = leaves.map(item => item.id);
    const previousLinks = pickConnectionLinks(connections, availableIds, leaf.id, 'prev', 2);
    const nextLinks = pickConnectionLinks(connections, availableIds, leaf.id, 'next', 2);
    const taskTimer = getTimerForTask(leaf.id);
    const timerIsRunning = !!(taskTimer && !taskTimer.isPaused);
    const timerIsPaused = !!(taskTimer && taskTimer.isPaused);
    const taskStatus = (recovery || deferral)
      ? (timerIsRunning ? 'working' : (timerIsPaused ? 'paused' : (recoveryMultiplier < 1 ? 'recovering' : 'queued')))
      : getTaskStatus(leaf, { timer: taskTimer, ignoreCooldown: hasDeferral });
    const taskStatusLabel = TASK_STATUS_LABELS[taskStatus];
    const canUseTimer = isCyclic || !!taskTimer;
    const canComplete = leaf.type === 'single' || isCyclic;
    const timeIsActual = getAverageActualMinutes(leaf) !== null;
    const timeIsCalibrated = !!(leaf.duration && leaf.duration.calibrated)
      || Number.isFinite(calibratedTimeScore);
    const timeSource = timeIsActual ? 'факт' : (timeIsCalibrated ? 'калибровка' : 'оценка');
    const timeSourceClass = timeIsActual ? 'is-fact' : (timeIsCalibrated ? 'is-calibrated' : 'is-estimate');
    const difficultyIsActual = getDifficultyRatings(leaf).length > 0;
    const difficultyIsCalibrated = !!leaf.difficultyCalibrated;
    const difficultySource = difficultyIsActual ? 'факт' : (difficultyIsCalibrated ? 'калибровка' : 'оценка');
    const difficultySourceClass = difficultyIsActual ? 'is-fact' : (difficultyIsCalibrated ? 'is-calibrated' : 'is-estimate');
    const difficultyBreakdown = getDifficultyBreakdown(leaf);
    const averageActualMinutes = getAverageActualMinutes(leaf);
    const frequency = getTaskFrequency(leaf, Date.now());
    const smartOrder = getSmartOrder(leaf, { importance: leafPriority });
    const timeSummary = summarizeTimeProfile(timeProfile);
    const cooldownMultiplier = (recovery || deferral || hasDeferral)
      ? 1
      : (cooldown ? Math.min(1, cooldown.multiplier) : 1);
    const timerBoost = timerIsRunning ? 2000 : (timerIsPaused ? 1000 : 0);
    const importanceSource = priorityResolver.source
      ? priorityResolver.source(leaf.id)
      : 'base';
    const weightLabel = deferral
      ? (deferral.mode === 'tasks'
        ? `вес после ${deferral.remainingTasks} ${taskWord(deferral.remainingTasks)}`
        : `вес через ${formatCountdown(deferral.remainingMs)}`)
      : (recovery && recovery.multiplier < 1
        ? `вес через ${formatCountdown(Math.max(0, recovery.fullWeightAt - Date.now()))}`
        : '');
    const rating = buildTaskRating({
      importance: leafPriority,
      timeScore: leafTimeScore,
      difficulty: leafDifficulty
    }, {
      cooldownMultiplier,
      timerBoost,
      recoveryMultiplier: deferral ? deferral.multiplier : (recovery ? recovery.multiplier : 1),
      connectionMultiplier
    });
    // На карточке видно только то, по чему идёт сортировка.
    let sortValueText;
    let sortValueIsText = false;
    let sortLabelText;
    let sortNumericValue = null;

    if (deckSort.metric === 'time') {
      sortLabelText = 'время';
      sortValueIsText = true;
      if (averageActualMinutes !== null) {
        sortValueText = formatActualDuration(averageActualMinutes);
        sortNumericValue = timeToScore(averageActualMinutes);
      } else {
        const estimate = getTaskDurationMinutes(leaf.duration);
        const hasEstimate = Number.isFinite(estimate) && estimate > 0;
        sortValueText = hasEstimate ? `≈ ${formatTaskDuration({ estimated: estimate })}` : '—';
        sortNumericValue = hasEstimate ? timeToScore(estimate) : null;
      }
    } else if (deckSort.metric === 'frequency') {
      sortLabelText = 'частота';
      sortValueIsText = true;
      sortValueText = frequency.gapDays ? formatFrequencyValue(frequency.gapDays) : '—';
    } else if (deckSort.metric === 'completions') {
      sortLabelText = 'выполнений';
      sortValueText = String(Array.isArray(leaf.completionHistory) ? leaf.completionHistory.length : 0);
      sortValueIsText = false;
    } else if (deckSort.metric === 'difficulty') {
      sortLabelText = 'сложность';
      sortValueText = Number(leafDifficulty).toFixed(1);
      sortNumericValue = leafDifficulty;
    } else if (deckSort.metric === 'smart') {
      sortLabelText = 'ритм';
      sortValueText = smartOrder.score.toFixed(1);
      sortNumericValue = smartOrder.score;
    } else {
      sortLabelText = 'важность';
      sortValueText = rating.base.toFixed(1);
      sortNumericValue = rating.base;
    }

    const ratingData = {
      taskName: leaf.name,
      taskPath: leaf.path.slice(1).join(' / '),
      moodName: activeActivity ? activeActivity.name : '',
      displayRating: rating.base * recoveryMultiplier,
      rating,
      profile: timeProfile,
      summary: timeSummary,
      criteriaMeta: {
        importance: { source: importanceSource },
        time: {
          source: timeIsActual ? 'fact' : (timeIsCalibrated ? 'calibration' : 'estimate'),
          durationLabel: formatTaskDuration(leaf.duration)
        },
        difficulty: {
          source: difficultyIsActual ? 'fact' : (difficultyIsCalibrated ? 'calibration' : 'estimate')
        }
      },
      connections,
      recovery,
      deferral,
      modifiers: {
        connection: connectionBoost,
        recovery,
        cooldownNote: isCooling ? 'Пока задача восстанавливается, карточка идёт ниже.' : 'Задача уже восстановилась.'
      },
      facts: [
        { label: 'Тип задачи', value: leaf.type === 'cyclic' ? 'циклическая' : 'одноразовая' },
        { label: 'Статус', value: taskStatusLabel },
        { label: 'Длительность', value: formatTaskDuration(leaf.duration) },
        {
          label: 'Сложность',
          value: difficultyBreakdown.objective === null
            ? `оценка ${difficultyBreakdown.subjective.toFixed(1)}`
            : `оценка ${difficultyBreakdown.subjective.toFixed(1)} + факт ${difficultyBreakdown.objective.toFixed(1)} → ${difficultyBreakdown.effective.toFixed(1)}`
        },
        {
          label: 'Наблюдения времени',
          value: `реальных: ${timeSummary.actualCount} · предположений: ${timeSummary.subjectiveCount}`
        },
        ...(deckSort.metric === 'smart' ? [{
          label: 'Ритм',
          value: `${smartOrder.score.toFixed(1)} · важность ${smartOrder.importance.toFixed(1)}×${Math.round(SMART_ORDER_WEIGHTS.importance * 100)}% + назревание ${smartOrder.due.toFixed(1)}×${Math.round(SMART_ORDER_WEIGHTS.due * 100)}% + новые/забытые ${smartOrder.discovery.toFixed(1)}×${Math.round(SMART_ORDER_WEIGHTS.discovery * 100)}%${smartOrder.isNew ? ' · новая' : (smartOrder.isForgotten ? ' · забытая' : '')}`
        }] : []),
        ...(recovery ? [
          {
            label: 'Восстановление',
            value: `${Math.round(recovery.recoveryMinutes)} мин · ×${recovery.multiplier.toFixed(2)}`
          },
          ...(recovery.naturalGapMinutes ? [{
            label: 'Обычно',
            value: `раз в ${formatInterval(recovery.naturalGapMinutes)}`
          }] : [])
        ] : []),
        { label: 'Путь', value: leaf.path.slice(1, -1).join(' / ') || 'корень' }
      ],
      eqOptions: { interactive: true, animate: false, legend: true }
    };
    const timerButtonBg = timerIsRunning
      ? 'var(--accent)'
      : 'var(--bg-panel)';
    const timerButtonBorder = taskTimer ? 'var(--accent)' : 'var(--border)';
    const timerButtonClass = timerIsRunning
      ? 'is-running'
      : (timerIsPaused ? 'is-paused' : '');
    const timerButtonIcon = timerIsRunning
      ? ICONS.pause
      : (timerIsPaused ? ICONS.play : ICONS.timer);
    const timerButtonTitle = !canUseTimer
      ? 'Таймер доступен для циклических задач'
      : (taskTimer
        ? (timerIsPaused ? 'Таймер на паузе' : 'Таймер идёт')
        : 'Таймер');
    return {
      path, parentName, parentIsRoot, leafPriority, leafTimeScore, leafDifficulty, isCyclic, cooldown, isCooling, averageActualMinutes, frequencyGap: frequency.gapDays, taskMoodIds: getTaskMoodIds(leaf), sortValueText, sortValueIsText, sortLabelText, sortNumericValue, cardOpacity, overlayRatio, showCooldownOverlay, overlayNextAt, overlayRemainingMs, overlayRestoreLabel, overlayCountdownLabel, lastCompletedAt, timeProfile, taskTimer, timerIsRunning, timerIsPaused, taskStatus, taskStatusLabel, canUseTimer, canComplete, timeIsActual, timeIsCalibrated, timeSource, timeSourceClass, difficultyIsActual, difficultyIsCalibrated, difficultySource, difficultySourceClass, rating, ratingData, connectionBoost, previousLinks, nextLinks, recovery, recoveryMultiplier, weightLabel, timerButtonBg, timerButtonBorder, timerButtonClass, timerButtonIcon, timerButtonTitle
    };
  }

  function renderTaskCard(leaf, index, { interactive = true, outer = false } = {}) {
    const currentIndex = index;
    const {
      path, parentName, parentIsRoot, leafPriority, leafTimeScore, leafDifficulty, isCyclic, cooldown, isCooling, averageActualMinutes, frequencyGap, taskMoodIds, sortValueText, sortValueIsText, sortLabelText, sortNumericValue, cardOpacity, overlayRatio, showCooldownOverlay, overlayNextAt, overlayRemainingMs, overlayRestoreLabel, overlayCountdownLabel, lastCompletedAt, timeProfile, taskTimer, timerIsRunning, timerIsPaused, taskStatus, taskStatusLabel, canUseTimer, canComplete, timeIsActual, timeIsCalibrated, timeSource, timeSourceClass, difficultyIsActual, difficultyIsCalibrated, difficultySource, difficultySourceClass, rating, ratingData, connectionBoost, previousLinks, nextLinks, recovery, recoveryMultiplier, weightLabel, timerButtonBg, timerButtonBorder, timerButtonClass, timerButtonIcon, timerButtonTitle
    } = buildTaskCardContext(leaf, index);

    const moodList = getVisibleActivities();
    const completionsCount = Array.isArray(leaf.completionHistory)
      ? leaf.completionHistory.length
      : 0;

    const cardClass = interactive
      ? 'tinder-card tinder-focus-card'
      : `tinder-card tinder-side-card${outer ? ' is-outer' : ''}`;
    const cardId = interactive ? ' id="tinder-card"' : '';
    const overlay = interactive
      ? ''
      : `<button class="tinder-side-hit" type="button" data-index="${index}" aria-label="Перейти к карточке"></button>`;
    const previousNotes = getTaskNotes(leaf, 3);
    const hasPhoto = !!leaf.image;
    const showPhotoAdd = interactive && !hasPhoto && !showCooldownOverlay;
    const showCenterTimer = interactive && !!taskTimer;
    const showCenterNotes = interactive
      && hasPhoto
      && !taskTimer
      && !showCooldownOverlay
      && previousNotes.length > 0;
    const timerClockText = showCenterTimer
      ? formatDigitalTimer(getTimerElapsedMs(taskTimer))
      : '';

    let contentHtml = `

          <!-- Картинка (до середины кнопок) -->
          <div style="flex: 1; min-height: 0; position: relative; overflow: hidden;">
            ${leaf.image
              ? (interactive
                ? `<canvas id="tinder-photo" class="tinder-photo-canvas" style="display: block; width: 100%; height: 100%; filter: ${themeFilter}; pointer-events: none; user-select: none; -webkit-user-drag: none; opacity: ${cardOpacity}; transition: opacity 0.3s;"></canvas>`
                : `<img ${imageAttrs(leaf.image)} alt="" draggable="false" style="display: block; width: 100%; height: 100%; object-fit: cover; filter: ${themeFilter}; opacity: ${cardOpacity}; transition: opacity 0.3s;">`)
              : `<div id="tinder-photo" style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; filter: ${themeFilter}; opacity: ${0.3 * cardOpacity}; transition: opacity 0.3s;">
                   <span class="tinder-placeholder" style="display: ${interactive && !showCooldownOverlay ? 'none' : 'flex'};">${ICONS.sprout}</span>
                 </div>`
            }
            ${interactive && (showCenterTimer || showPhotoAdd || showCenterNotes) ? `
              <div class="tinder-center-stack">
                ${showCenterTimer ? `
                  <button id="tinder-center-timer" class="tinder-center-timer ${timerIsRunning ? 'is-running' : 'is-paused'}" type="button" aria-label="${timerIsRunning ? 'Таймер идёт — открыть' : 'Таймер на паузе — открыть'}" title="${timerIsRunning ? 'Таймер идёт' : 'Таймер на паузе'}">
                    <span class="tinder-center-timer-label">${timerIsRunning ? 'таймер' : 'пауза'}</span>
                    <span id="tinder-timer-clock" class="tinder-timer-clock">${timerClockText}</span>
                  </button>
                ` : ''}
                ${showPhotoAdd ? `
                  <button id="tinder-photo-add" class="tinder-photo-add" type="button" aria-label="Добавить фото" title="Добавить фото">${ICONS.cameraPlus}</button>
                ` : ''}
                ${showCenterNotes ? `
                  <div id="tinder-center-notes" class="tinder-center-notes">
                    ${previousNotes.map(note => `
                      <div class="tinder-center-note-row" title="${escapeHtml(note.text)}">
                        <span class="tinder-center-note-icon" aria-hidden="true">${ICONS.list}</span>
                        <div class="tinder-desc-marquee tinder-center-note-marquee" data-desc-marquee>
                          <span>${escapeHtml(note.text)}</span>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            ` : ''}
            <div style="position: absolute; top: 0; left: 0; right: 0; height: 26%; z-index: 1; background: linear-gradient(to bottom, var(--bg-main), transparent); pointer-events: none;"></div>
            <div style="position: absolute; bottom: 0; left: 0; right: 0; height: calc(40px + min(38%, 120px)); z-index: 1; background: linear-gradient(to bottom, transparent, var(--bg-main)); pointer-events: none;"></div>

            <!-- Радиальный кулдаун поверх картинки -->
            <div
              id="tinder-cooldown-shade"
              style="position: absolute; inset: 0; z-index: 2; pointer-events: none; background: ${showCooldownOverlay ? cooldownShadeBackground(overlayRatio) : 'transparent'}; transition: background 0.3s linear;"
            ></div>

            <!-- Граница сектора кулдауна -->
            <div
              id="tinder-cooldown-hand"
              style="display: ${showCooldownOverlay ? 'block' : 'none'}; position: absolute; left: 50%; top: 0; bottom: 50%; width: 2px; margin-left: -1px; transform-origin: 50% 100%; transform: rotate(${showCooldownOverlay ? cooldownSweepDegrees(overlayRatio) : 0}deg); background: color-mix(in srgb, var(--text-main) 30%, transparent); box-shadow: 0 0 8px 2px color-mix(in srgb, var(--bg-main) 95%, transparent); z-index: 3; pointer-events: none; will-change: transform;"
            ></div>

            <!-- Полоса прогресса: серия циклов -->
            ${isCyclic ? `
              <div class="tinder-eq" style="position: absolute; left: 0; right: 0; bottom: 40px; height: min(38%, 120px); z-index: 3;">
                ${renderTimeEq(timeProfile, { interactive, animate: interactive })}
              </div>

              <!-- Время восстановления / следующий приём — по центру картинки -->
              <div
                id="tinder-cooldown"
                style="display: ${showCooldownOverlay ? 'flex' : 'none'}; position: absolute; top: 50%; left: 16px; right: 16px; transform: translateY(-50%); z-index: 4; justify-content: center; pointer-events: none;"
              >
                <div style="display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 200px; padding: 13px 18px; border-radius: 17px; background: color-mix(in srgb, var(--bg-main) 76%, transparent); text-align: center; box-shadow: 0 4px 18px rgba(0,0,0,0.3); backdrop-filter: blur(3px);">
                  <div id="tinder-restore-at" style="font-size: 13px; line-height: 1.3; color: var(--text-secondary); text-shadow: 0 1px 3px rgba(0,0,0,0.8);">
                    ${showCooldownOverlay ? `${overlayRestoreLabel} ${formatShortDateTime(overlayNextAt)}` : ''}
                  </div>
                  <div id="tinder-cooldown-percent" title="Прогресс восстановления" style="font-size: 15px; font-weight: 800; line-height: 1.1; color: var(--text-main); font-variant-numeric: tabular-nums; text-shadow: 0 1px 3px rgba(0,0,0,0.8);">
                    ${showCooldownOverlay ? `${cooldownPercent(overlayRatio)}%` : ''}
                  </div>
                  <div id="tinder-countdown" style="color: var(--accent); font-size: 19px; font-weight: 800; line-height: 1.2; letter-spacing: 0.2px; text-shadow: 0 1px 4px rgba(0,0,0,0.8);">
                    ${showCooldownOverlay ? `${overlayCountdownLabel} ${formatCountdown(overlayRemainingMs)}` : ''}
                  </div>
                </div>
              </div>

            ` : ''}
          </div>

          <!-- На карточке только та метрика, по которой идёт сортировка. Тап — смена сортировки. -->
          <div id="tinder-metrics" class="tinder-metrics" style="position: absolute; top: 56px; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; z-index: 10; pointer-events: none; opacity: ${cardOpacity}; transition: opacity 0.3s;">
            <button id="tinder-sort-metric" class="tinder-metric-item is-active" type="button" data-deck-sort="${deckSort.metric}" title="Сменить сортировку" aria-label="Сортировка: ${sortLabelText}. Сменить">
              <span id="tinder-sort-value" class="tinder-metric-value${sortValueIsText ? ' is-text' : ''}">${sortValueText}</span>
              <span class="tinder-metric-label">${sortLabelText}</span>
            </button>
            <span id="tinder-rating-recovery" class="tinder-rating-recovery">${weightLabel}</span>
          </div>

          <!-- Кнопки (справа) -->
          <div style="position: absolute; top: 16px; right: 16px; z-index: 10; display: flex; gap: 8px; align-items: center;">
            <button id="tinder-quick-add" style="background: none; border: none; color: var(--text-main); width: 36px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.8));" title="Добавить задачу">${ICONS.plus}</button>
            <button id="tinder-history" style="background: none; border: none; color: var(--text-main); width: 36px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.8));" title="История задачи">${ICONS.activity}</button>
            <button id="tinder-edit" style="background: none; border: none; color: var(--text-main); width: 36px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.8));">${ICONS.edit}</button>
            <button id="tinder-open-in-nav" style="background: none; border: none; color: var(--text-main); width: 36px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.8));">${ICONS.folder}</button>
          </div>

          <!-- Счётчик (слева) -->
          <div id="tinder-counter" class="tinder-counter" style="position: absolute; top: 16px; left: 16px; z-index: 10; height: 36px; display: flex; color: var(--text-main); font-size: 14px; font-weight: 700; letter-spacing: 0.5px; font-variant-numeric: tabular-nums; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">
            ${formatCounter(currentIndex)}
          </div>
          <div class="tinder-completions" title="Выполнений: ${completionsCount}">выполнений: ${completionsCount}</div>

          ${interactive && (previousLinks.length || nextLinks.length) ? `
            <div class="tinder-connection-links is-prev" aria-label="Предыдущие по связи">
              ${previousLinks.map(link => `
                <button class="tinder-connection-link" type="button" data-connection-link="${escapeHtml(link.taskId)}" title="Обычно идёт перед этой задачей: «${escapeHtml(link.name)}» · ×${Number(link.multiplier || 1).toFixed(2)}">
                  <span class="tinder-connection-link-text">${escapeHtml(link.name)}</span>
                </button>
              `).join('')}
            </div>
            <div class="tinder-connection-links is-next" aria-label="Следующие по связи">
              ${nextLinks.map(link => `
                <button class="tinder-connection-link" type="button" data-connection-link="${escapeHtml(link.taskId)}" title="Обычно идёт после этой задачи: «${escapeHtml(link.name)}» · ×${Number(link.multiplier || 1).toFixed(2)}">
                  <span class="tinder-connection-link-text">${escapeHtml(link.name)}</span>
                </button>
              `).join('')}
            </div>
          ` : ''}

          <!-- Нижняя часть (текст) -->
          <div style="flex: 0 0 auto; display: flex; flex-direction: column; padding: 0 16px 16px; background: var(--bg-main); position: relative; z-index: 2;">

            <!-- Кнопки (наполовину поверх картинки) -->
            <div style="display: flex; justify-content: space-evenly; align-items: center; margin-top: -32px; margin-bottom: 8px;">
              <button id="tinder-hide" class="tinder-action-btn" style="background: var(--bg-panel); border: 3px solid var(--border); color: var(--text-main); width: 64px; height: 64px; border-radius: 50%; font-size: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: 1; pointer-events: auto;" title="Отложить на 5% задач">${ICONS.x}</button>
              <button id="tinder-timer-main" class="tinder-action-btn tinder-timer-btn ${timerButtonClass}" style="background: ${timerButtonBg}; border: 3px solid ${timerButtonBorder}; color: var(--text-main); width: 64px; height: 64px; border-radius: 50%; font-size: 24px; cursor: ${canUseTimer ? 'pointer' : 'not-allowed'}; display: flex; align-items: center; justify-content: center; opacity: ${canUseTimer ? '1' : '0.3'}; pointer-events: ${canUseTimer ? 'auto' : 'none'};" title="${timerButtonTitle}" ${canUseTimer ? '' : 'disabled'}>${timerButtonIcon}</button>
              <button id="tinder-complete" class="tinder-action-btn" style="background: var(--accent); border: 3px solid var(--accent); color: var(--text-main); width: 64px; height: 64px; border-radius: 50%; font-size: 24px; display: ${isCooling ? 'none' : 'flex'}; align-items: center; justify-content: center; opacity: ${canComplete ? '1' : '0.3'}; pointer-events: ${canComplete ? 'auto' : 'none'}; cursor: ${canComplete ? 'pointer' : 'not-allowed'};" title="${canComplete ? 'Выполнить' : 'Выполнение недоступно'}" ${canComplete ? '' : 'disabled'}>${ICONS.check}</button>
            </div>

            ${isCyclic ? `
              <button id="tinder-repeat" type="button" style="display: ${isCooling ? 'block' : 'none'}; width: 100%; margin: 0 0 10px; padding: 10px; border: none; border-radius: 12px; background: var(--accent); color: var(--bg-main); font-family: inherit; font-weight: 800; font-size: 14px; cursor: pointer;">
                Выполнить повторно
              </button>
            ` : ''}

            <!-- Текст -->
            <div id="tinder-text" style="opacity: ${cardOpacity}; transition: opacity 0.3s;">
              ${connectionBoost ? `<div class="tinder-connection-badge" title="Связь: задача часто идёт после «${escapeHtml(connectionBoost.fromTaskName)}». Наблюдений: ${connectionBoost.count}. Множитель ×${Number(connectionBoost.multiplier).toFixed(2)}.">${connectionBoost.viaTaskName ? `через «${escapeHtml(connectionBoost.viaTaskName)}»` : `после «${escapeHtml(connectionBoost.fromTaskName)}»`} · <strong>×${Number(connectionBoost.multiplier).toFixed(2)}</strong></div>` : ''}
              <h2 id="tinder-title" class="tinder-title" style="font-size: 28px; font-weight: 800; line-height: 1.1; min-height: 2.2em; color: var(--text-main); margin: 0 0 6px 0; white-space: normal; overflow-wrap: anywhere;">${escapeHtml(leaf.name)}${parentName && !parentIsRoot ? ` <span class="tinder-title-parent">(${escapeHtml(parentName)})</span>` : ''}</h2>
              ${interactive ? `
                <div class="tinder-mood-row" data-mood-row>
                  ${taskMoodIds.length
                    ? taskMoodIds.map(id => {
                        const mood = moodList.find(item => item.id === id);
                        return mood
                          ? `<button class="tinder-mood-chip${id === (activeActivity && activeActivity.id) ? ' is-active' : ''}" type="button" data-mood-chip>${escapeHtml(mood.name)}</button>`
                          : '';
                      }).join('')
                    : '<button class="tinder-mood-chip is-empty" type="button" data-mood-chip>+ настроение</button>'}
                </div>
              ` : ''}
              <div class="tinder-task-status"><span class="task-status is-${taskStatus}">${taskStatusLabel}</span></div>
              <div class="tinder-meta" style="display: flex; gap: 12px; font-size: 14px; color: var(--text-secondary); align-items: center; margin-bottom: 8px; flex-wrap: wrap;">
                <span title="${leaf.type === 'cyclic' ? 'Циклическая' : 'Одноразовая'}">${leaf.type === 'cyclic' ? ICONS.cyclic : ICONS.single}</span>
                ${leaf.deadline ? `<span style="color: var(--accent);" title="Дедлайн">${ICONS.calendar} ${leaf.deadline}</span>` : ''}
                ${leaf.interval ? `<span style="color: var(--accent);" title="Интервал">${ICONS.timer} ${formatInterval(leaf.interval.totalMinutes)}</span>` : ''}
                ${recovery && recovery.naturalGapMinutes ? `
                  <span style="color: var(--text-secondary); font-size: 11px;" title="Обычный ритм выполнения">обычно раз в ${formatInterval(recovery.naturalGapMinutes)}</span>
                ` : ''}
                ${isCyclic && lastCompletedAt ? `
                  <span style="margin-left: auto; font-size: 11px; color: var(--text-muted);" title="Последнее выполнение">последнее ${formatLastCompleted(lastCompletedAt)}</span>
                ` : ''}
              </div>
              <div class="tinder-task-stats">
                ${path ? `<span class="tinder-task-stats-path" title="${escapeHtml(path)}">${escapeHtml(path)}</span>` : ''}
              </div>
              ${leaf.desc ? `
                <div class="tinder-desc-line">
                  <button id="tinder-desc-open" class="tinder-desc-open" type="button" aria-label="Открыть описание" title="Открыть описание">
                    ${ICONS.list}
                  </button>
                  <div class="tinder-desc-marquee" data-desc-marquee>
                    <span>${escapeHtml(leaf.desc)}</span>
                  </div>
                </div>
              ` : ''}
              ${!showCenterNotes ? previousNotes.map(note => `
                <div class="tinder-note-line" title="${escapeHtml(note.text)}">
                  <span class="tinder-desc-open" aria-hidden="true">${ICONS.list}</span>
                  <div class="tinder-desc-marquee" data-desc-marquee>
                    <span>${escapeHtml(note.text)}</span>
                  </div>
                </div>
              `).join('') : ''}
            </div>
          </div>
    `;

    if (!interactive) {
      contentHtml = contentHtml
        .replace(/\sid="[^"]*"/g, '')
        .replace(/<button /g, '<button tabindex="-1" ');
    }

    return `
      <div${cardId} class="${cardClass}" style="position: relative; cursor: ${interactive ? 'grab' : 'pointer'}; user-select: none; z-index: 1;">
        ${contentHtml}
        ${overlay}
      </div>
    `;
  }

  function renderVirtualCard(index, { interactive = true, outer = false } = {}) {
    const isCreateCard = index < 0;
    const isFinishCard = index >= leaves.length && leaves.length > 0;
    const hasTasks = leaves.length > 0;
    const counter = formatCounter(index);

    const cardClass = interactive
      ? 'tinder-card tinder-focus-card'
      : `tinder-card tinder-side-card${outer ? ' is-outer' : ''}`;
    const cardId = interactive ? ' id="tinder-card"' : '';
    const overlay = interactive
      ? ''
      : `<button class="tinder-side-hit" type="button" data-index="${index}" aria-label="Перейти к карточке"></button>`;

    let contentHtml = `

              <div id="tinder-counter" class="tinder-counter" style="position: absolute; top: 16px; left: 16px; z-index: 10; height: 36px; display: flex; color: var(--text-main); font-size: 14px; font-weight: 700; letter-spacing: 0.5px; font-variant-numeric: tabular-nums; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">
                ${counter}
              </div>

            <div style="flex: 1; margin: 16px; padding: 28px 20px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center; background: var(--bg-panel); border: 1px solid var(--border); border-radius: 22px; box-sizing: border-box;">
              <div style="width: 112px; height: 112px; border-radius: 50%; border: 2px solid var(--accent); display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--accent) 12%, var(--bg-main)); color: var(--accent);">
                ${isCreateCard ? ICONS.plus : ICONS.sprout}
              </div>

              <h2 style="font-size: 26px; font-weight: 800; margin: 0; color: var(--text-main);">
                ${isCreateCard ? 'Новая задача' : (hasTasks ? 'Все задачи просмотрены!' : 'Пока нет задач')}
              </h2>

              <p style="font-size: 14px; line-height: 1.45; color: var(--text-secondary); margin: 0; max-width: 280px;">
                ${isCreateCard
                  ? 'Создай задачу и вернись в колоду. Свайп влево — к задачам.'
                  : (hasTasks ? 'Ты молодец. Можно создать ещё одну задачу или вернуться в начало.' : 'Создай первую задачу, чтобы начать.')}
              </p>

              <button id="virtual-create" type="button" style="display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; max-width: 260px; background: var(--accent); color: var(--bg-main); border: none; padding: 13px 20px; border-radius: 12px; font-family: inherit; font-size: 16px; font-weight: 800; cursor: pointer;">
                ${ICONS.plus}
                Создать задачу
              </button>

              ${isFinishCard && hasTasks ? `
                <button id="virtual-restart" type="button" style="width: 100%; max-width: 260px; background: var(--bg-main); color: var(--text-main); border: 1px solid var(--border); padding: 12px 20px; border-radius: 12px; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer;">
                  Вернуться в начало
                </button>
              ` : ''}

              <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
                ${isCreateCard ? 'Свайп влево — к задачам' : 'Свайп вправо — к последней задаче'}
              </div>
            </div>
    `;

    if (!interactive) {
      contentHtml = contentHtml
        .replace(/\sid="[^"]*"/g, '')
        .replace(/<button /g, '<button tabindex="-1" ');
    }

    return `
      <div${cardId} class="${cardClass}" style="position: relative; cursor: ${interactive ? 'grab' : 'pointer'}; user-select: none; z-index: 1;">
        ${contentHtml}
        ${overlay}
      </div>
    `;
  }

  let isDragging = false;
  let startX = 0;
  let carouselAnimating = false;
  let carouselToken = 0;

  function isWideCarousel() {
    // ПК-карусель выключен вместе с остальным ПК-адаптивом
    // (см. src/utils/layout-flags.js).
    return DESKTOP_LAYOUT_ENABLED
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(min-width: 1000px)').matches;
  }

  function buildCounterData() {
    const now = Date.now();
    const unavailableIds = new Set();

    leaves.forEach(task => {
      if (deferredIds.has(task.id)) {
        const deferral = deferralStates.get(task.id);
        if (deferral && isDeferralActive(deferral)) unavailableIds.add(task.id);
        return;
      }

      const recovery = recoveryStates.get(task.id);
      if (recovery && recovery.multiplier < 1) unavailableIds.add(task.id);

      if (task.type === 'cyclic') {
        const cooldown = getCooldownState(task, now);
        if (cooldown.isCooling) unavailableIds.add(task.id);
      }
    });

    return {
      total: leaves.length,
      unavailable: unavailableIds.size,
      available: Math.max(0, leaves.length - unavailableIds.size),
      ids: unavailableIds
    };
  }

  /**
   * 1/63  — позиция среди доступных
   * (73)  — всего задач, приглушённо
   * 14%   — доля восстанавливающихся
   */
  function formatCounter(index) {
    const data = counterData || buildCounterData();
    const total = data.total;
    const task = leaves[index];

    if (!total || !task) {
      const shown = Math.min(Math.max(index + 1, 0), total);
      return `<span class="tinder-counter-main">${shown}/${total}</span>`;
    }

    // Знаменатель всегда общий: колода смешивает доступные и
    // восстанавливающиеся карточки, поэтому 35 и 76 в одном счётчике
    // только путали. В скобках — сколько доступно, дальше — процент.
    const position = Math.min(index + 1, total);
    const main = `${position}/${total}`;

    if (!data.unavailable) {
      return `<span class="tinder-counter-main">${main}</span>`;
    }

    const percent = Math.round((data.unavailable / total) * 100);
    return `<span class="tinder-counter-main">${main}</span><span class="tinder-counter-extra" title="Доступно сейчас">(<span class="tinder-counter-total">${data.available}</span>) ${percent}%</span>`;
  }

  function render() {
    if (!counterData) counterData = buildCounterData();
    if (timerListener) {
      window.removeEventListener('bonsai-timer-change', timerListener);
      timerListener = null;
    }
    if (window.__tinderCleanup) {
      window.__tinderCleanup();
      window.__tinderCleanup = null;
    }

    carouselToken += 1;
    carouselAnimating = false;

    function renderSideCard(index, { outer = false } = {}) {
      if (index < -1 || index > leaves.length) {
        return `<div class="tinder-side-slot${outer ? ' is-outer' : ''}" aria-hidden="true"></div>`;
      }

      if (index === -1 || (index === leaves.length && leaves.length > 0)) {
        return renderVirtualCard(index, { interactive: false, outer });
      }

      if (index === leaves.length) {
        return `<div class="tinder-side-slot${outer ? ' is-outer' : ''}" aria-hidden="true"></div>`;
      }

      const sideLeaf = leaves[index];
      return renderTaskCard(sideLeaf, index, { interactive: false, outer });
    }

    function setupDescriptionMarquees() {
      main.querySelectorAll('[data-desc-marquee]').forEach(box => {
        const text = box.firstElementChild;
        if (!text) return;
        const overflow = text.scrollWidth > box.clientWidth + 2;
        box.classList.toggle('is-running', overflow);
      });
    }

    function setupConnectionMarquees() {
      main.querySelectorAll('.tinder-connection-link').forEach(button => {
        const text = button.querySelector('.tinder-connection-link-text');
        if (!text || button.clientWidth <= 0) return;

        const styles = window.getComputedStyle(button);
        const padding = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
        const available = Math.max(1, button.clientWidth - padding);
        const shift = Math.ceil(text.scrollWidth - available);
        const overflow = shift > 2;

        button.classList.toggle('is-running', overflow);
        if (overflow) button.style.setProperty('--connection-shift', `${shift}px`);
        else button.style.removeProperty('--connection-shift');
      });
    }

    function bindSideCards() {
      setupDescriptionMarquees();
      setupConnectionMarquees();
      main.querySelectorAll('.tinder-side-hit').forEach(hit => {
        hit.addEventListener('click', (event) => {
          event.stopPropagation();
          const index = Number(hit.dataset.index);
          if (!Number.isFinite(index)) return;
          navigateToIndex(index);
        });
      });
      hydrateImages(main);
    }

    function isUiBlocked() {
      return !!document.querySelector(
        '.completion-modal-overlay, .task-editor-screen, .task-view-screen, .mood-editor-screen, .priority-screen, .ui-gallery, .image-picker-overlay, .ui-screen, .burger-screen'
      );
    }

    function openCreatePanel() {
      import('./add-task-panel.js').then(({ openAddTaskPanel }) => {
        openAddTaskPanel(() => renderTinderView());
      });
    }

    function navigateToIndex(targetIndex) {
      if (!Number.isFinite(targetIndex) || targetIndex === currentIndex) return;
      if (targetIndex < -1 || targetIndex > leaves.length) return;
      if (carouselAnimating) return;

      if (!isWideCarousel()) {
        currentIndex = targetIndex;
        render();
        return;
      }

      const stage = main.querySelector('.tinder-stage');
      const focusCard = main.querySelector('#tinder-card');
      if (!stage || !focusCard) {
        currentIndex = targetIndex;
        render();
        return;
      }

      const direction = targetIndex > currentIndex ? 1 : -1;
      const computed = window.getComputedStyle(stage);
      const gap = parseFloat(computed.columnGap || computed.gap) || 0;
      const step = focusCard.getBoundingClientRect().width + gap;
      if (!step) {
        currentIndex = targetIndex;
        render();
        return;
      }

      const incomingOuter = direction > 0 ? stage.lastElementChild : stage.firstElementChild;
      if (incomingOuter) incomingOuter.classList.add('is-outer-visible');

      const incomingSide = direction > 0 ? stage.children[3] : stage.children[1];

      const token = ++carouselToken;
      carouselAnimating = true;
      stage.classList.add('is-animating');
      // Даём браузеру применить видимость запасной карточки до старта сдвига.
      void stage.offsetWidth;

      const raf = window.requestAnimationFrame
        ? window.requestAnimationFrame.bind(window)
        : callback => window.setTimeout(callback, 0);

      raf(() => {
        if (token !== carouselToken) return;

        focusCard.style.opacity = '0.7';
        focusCard.style.transform = 'scale(0.9)';
        focusCard.style.boxShadow = 'none';
        if (incomingSide && incomingSide.classList.contains('tinder-side-card')) {
          incomingSide.style.opacity = '1';
          incomingSide.style.transform = 'scale(1)';
          incomingSide.style.boxShadow = 'var(--shadow)';
        }

        let finished = false;
        const finish = () => {
          if (finished || token !== carouselToken) return;
          finished = true;
          carouselAnimating = false;
          currentIndex = targetIndex;
          render();
        };

        focusCard.addEventListener('transitionend', (event) => {
          if (event.target !== focusCard) return;
          if (event.propertyName !== 'opacity' && event.propertyName !== 'transform') return;
          window.setTimeout(finish, 30);
        });

        stage.style.transition = 'transform 0.32s cubic-bezier(0.2, 0.7, 0.2, 1)';
        stage.style.transform = `translateX(${direction > 0 ? -step : step}px)`;

        // Страховка, если transitionend не придёт.
        window.setTimeout(finish, 420);
      });
    }

    function goNext() {
      const target = currentIndex === -1
        ? 0
        : (currentIndex < leaves.length ? currentIndex + 1 : null);
      if (target !== null) navigateToIndex(target);
    }

    function goPrev() {
      const target = currentIndex === leaves.length
        ? leaves.length - 1
        : (currentIndex > -1 ? currentIndex - 1 : null);
      if (target !== null) navigateToIndex(target);
    }

    function bindCarouselArrows() {
      const prevButton = main.querySelector('[data-tinder-nav="prev"]');
      const nextButton = main.querySelector('[data-tinder-nav="next"]');

      if (prevButton) prevButton.disabled = currentIndex <= -1;
      if (nextButton) nextButton.disabled = currentIndex >= leaves.length;

      main.querySelectorAll('[data-tinder-nav]').forEach(button => {
        button.addEventListener('click', () => {
          if (button.dataset.tinderNav === 'next') goNext();
          else goPrev();
        });
      });
    }

    const leaf = leaves[currentIndex];

    if (!leaf) {
      main.innerHTML = `
        <div class="tinder-view" style="position: relative; width: 100%; height: 100%; overflow: hidden; display: flex; flex-direction: column; box-sizing: border-box; background: var(--bg-main);">
          <button class="tinder-nav-arrow is-prev" type="button" data-tinder-nav="prev" aria-label="Предыдущая карточка">${ICONS.back}</button>
          <button class="tinder-nav-arrow is-next" type="button" data-tinder-nav="next" aria-label="Следующая карточка">${ICONS.back}</button>
          <div class="tinder-stage">
            ${renderSideCard(currentIndex - 2, { outer: true })}
            ${renderSideCard(currentIndex - 1)}
            ${renderVirtualCard(currentIndex, { interactive: true })}
            ${renderSideCard(currentIndex + 1)}
            ${renderSideCard(currentIndex + 2, { outer: true })}
          </div>
        </div>
      `;

      main.querySelector('#virtual-create')?.addEventListener('click', openCreatePanel);
      main.querySelector('#virtual-restart')?.addEventListener('click', () => {
        currentIndex = 0;
        render();
      });

      bindSideCards();
      bindCarouselArrows();
      mountSwipe(main.querySelector('#tinder-card'), isUiBlocked);
      return;
    }

    appendActivity('task-view', { id: leaf.id, moodId: activeMoodId });

    // Данные текущей карточки нужны обработчикам действий.
    const {
      path, leafPriority, leafTimeScore, leafDifficulty, isCyclic, cooldown, isCooling, averageActualMinutes, frequencyGap, taskMoodIds, sortValueText, sortValueIsText, sortLabelText, sortNumericValue, cardOpacity, overlayRatio, showCooldownOverlay, overlayNextAt, overlayRemainingMs, overlayRestoreLabel, overlayCountdownLabel, lastCompletedAt, timeProfile, taskTimer, timerIsRunning, timerIsPaused, taskStatus, taskStatusLabel, canUseTimer, canComplete, timeIsActual, timeIsCalibrated, timeSource, timeSourceClass, difficultyIsActual, difficultyIsCalibrated, difficultySource, difficultySourceClass, rating, ratingData, connectionBoost, previousLinks, nextLinks, recovery, recoveryMultiplier, weightLabel, timerButtonBg, timerButtonBorder, timerButtonClass, timerButtonIcon, timerButtonTitle
    } = buildTaskCardContext(leaf, currentIndex);

    main.innerHTML = `
      <div class="tinder-view" style="position: relative; width: 100%; height: 100%; overflow: hidden; display: flex; flex-direction: column; box-sizing: border-box; background: var(--bg-main);">
        <button class="tinder-nav-arrow is-prev" type="button" data-tinder-nav="prev" aria-label="Предыдущая карточка">${ICONS.back}</button>
        <button class="tinder-nav-arrow is-next" type="button" data-tinder-nav="next" aria-label="Следующая карточка">${ICONS.back}</button>
        <div class="tinder-stage">
          ${renderSideCard(currentIndex - 2, { outer: true })}
          ${renderSideCard(currentIndex - 1)}
          ${renderTaskCard(leaf, currentIndex, { interactive: true })}
          ${renderSideCard(currentIndex + 1)}
          ${renderSideCard(currentIndex + 2, { outer: true })}
        </div>
      </div>
    `;

    // Заголовок всегда занимает не больше двух строк, но без многоточия:
    // при нехватке места шрифт уменьшается.
    main.querySelectorAll('.tinder-title').forEach(title => {
      fitTextToLines(title, {
        maxSize: 28,
        minSize: 13,
        maxLines: 2
      });
    });

    // ===== Свайпы =====
    function mountSwipe(card, blockedCheck) {
      if (!card) return;

      // Скорость пролистывания: видно, но почти мгновенно.
      const swipeMs = 120;
      const settleMs = 90;

      const resetCard = () => {
        card.style.transition = `transform ${settleMs}ms ease-out`;
        card.style.transform = 'translateX(0)';
      };

      const finishSwipe = (dx) => {
        card.style.transition = `transform ${swipeMs}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;

        if (Math.abs(dx) <= 80) {
          resetCard();
          return;
        }

        // Свайп: палец влево — следующая карточка, вправо — предыдущая.
        // На виртуальных карточках крайние свайпы просто возвращают карточку.
        if (dx > 0 && currentIndex === -1) {
          resetCard();
          return;
        }
        if (dx < 0 && currentIndex === leaves.length) {
          resetCard();
          return;
        }

        card.style.transform = `translateX(${dx > 0 ? 500 : -500}px)`;
        window.setTimeout(() => {
          if (dx < 0) goNext();
          else goPrev();
        }, swipeMs);
      };

      card.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        isDragging = true;
      });
      card.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        card.style.transform = `translateX(${e.touches[0].clientX - startX}px)`;
      });
      card.addEventListener('touchend', (e) => {
        if (!isDragging) return;
        const dx = e.changedTouches[0].clientX - startX;
        isDragging = false;
        finishSwipe(dx);
      });

      card.addEventListener('mousedown', (e) => {
        startX = e.clientX;
        isDragging = true;
        card.style.cursor = 'grabbing';
      });
      const handleMouseMove = (e) => {
        if (!isDragging) return;
        card.style.transform = `translateX(${e.clientX - startX}px)`;
      };
      const handleMouseUp = (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        isDragging = false;
        card.style.cursor = 'grab';
        finishSwipe(dx);
      };
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);

      const keyHandler = (e) => {
        if (blockedCheck && blockedCheck()) return;

        if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (currentIndex === leaves.length) return;
          if (isWideCarousel()) {
            goNext();
          } else {
            card.style.transition = `transform ${swipeMs}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
            card.style.transform = 'translateX(500px)';
            window.setTimeout(() => goNext(), swipeMs);
          }
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (currentIndex === -1) return;
          if (isWideCarousel()) {
            goPrev();
          } else {
            card.style.transition = `transform ${swipeMs}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
            card.style.transform = 'translateX(-500px)';
            window.setTimeout(() => goPrev(), swipeMs);
          }
        }
      };
      document.addEventListener('keydown', keyHandler);
      window.__tinderCleanup = () => {
        document.removeEventListener('keydown', keyHandler);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }

    bindSideCards();
    bindCarouselArrows();
    mountSwipe(main.querySelector('#tinder-card'), isUiBlocked);

    // ===== Фото (canvas) =====
    const photoCanvas = main.querySelector('.tinder-photo-canvas');
    if (photoCanvas && leaf.image) {
      let cancelled = false;
      let stopPhoto = null;
      const prevCleanup = window.__tinderCleanup;
      window.__tinderCleanup = () => {
        cancelled = true;
        if (stopPhoto) stopPhoto();
        if (prevCleanup) prevCleanup();
      };

      resolveImageSrc(leaf.image).then(src => {
        if (cancelled || !src || !photoCanvas.isConnected) return;
        stopPhoto = drawImageCover(photoCanvas, src);
      });
    }

    // ===== Выполнение циклической задачи =====
    function openCompletion() {
      const completedId = leaf.id;
      const completionTask = recovery ? { ...leaf, interval: null } : leaf;

      import('./completion-modal.js').then(({ openCompletionModal }) => {
        openCompletionModal(completionTask, activeMoodId, () => {
          rebuildDeckAfterAction(completedId);
          openHorizonForTask(completedId, {
            reason: 'completed',
            onSaved: () => {
              resortLeaves();
              render();
            }
          });
        });
      });
    }

    main.querySelector('#tinder-complete')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!canComplete) return;

      if (leaf.type === 'cyclic') {
        openCompletion();
        return;
      }

      const confirmed = window.confirm(
        `Выполнить задачу «${leaf.name}»?\nОна уйдёт в архив.`
      );
      if (!confirmed) return;

      const completedId = leaf.id;

      try {
        if (getTimerForTask(leaf.id)) stopTimer(leaf.id);
        await completeSingleTask(leaf, activeMoodId);
        rebuildDeckAfterAction(completedId);
      } catch (err) {
        console.error('Не удалось выполнить одноразовую задачу', err);
        alert(isQuotaError(err)
          ? 'Не хватает места для сохранения. Уменьши или удали фото.'
          : 'Не удалось выполнить задачу. Попробуй ещё раз.');
      }
    });

    main.querySelector('#tinder-repeat')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openCompletion();
    });

    main.querySelector('#tinder-hide')?.addEventListener('click', (e) => {
      e.stopPropagation();
      // Один тап: откладываем задачу на 5% выполненных задач, без модалок.
      const reason = 'not_now';
      const targetTasks = Math.max(1, Math.round(leaves.length * 0.05));
      setTaskDeferral(leaf.id, { tasks: targetTasks, reason });
      appendActivity('defer', { id: leaf.id, mode: 'tasks', reason });
      appendActivity('skip', { id: leaf.id, moodId: activeMoodId, reason });
      const word = taskWord(targetTasks);
      showToast('Отложено', `Вернётся после ${targetTasks} ${word}.`);
      rebuildDeckAfterAction(leaf.id);
    });

    main.querySelector('#tinder-open-in-nav')?.addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.setItem('bonsai-tinder-last-path', JSON.stringify(leaf.path));
      import('../router.js').then(m => m.showMainView('navigation'));
    });

    const descButton = main.querySelector('#tinder-desc-open');
    if (descButton) {
      descButton.addEventListener('touchstart', e => e.stopPropagation());
      descButton.addEventListener('mousedown', e => e.stopPropagation());
      descButton.addEventListener('click', (e) => {
        e.stopPropagation();
        import('./description-viewer.js').then(({ openDescriptionViewer }) => {
          openDescriptionViewer(leaf.name, leaf.desc);
        });
      });
    }

    const descLine = main.querySelector('.tinder-desc-line');
    if (descLine) {
      descLine.addEventListener('click', (e) => {
        if (e.target.closest('.tinder-desc-open')) return;
        e.stopPropagation();
        import('./description-viewer.js').then(({ openDescriptionViewer }) => {
          openDescriptionViewer(leaf.name, leaf.desc);
        });
      });
    }

    main.querySelector('#tinder-history')?.addEventListener('click', (e) => {
      e.stopPropagation();
      import('./task-history-view.js').then(module => {
        module.openTaskHistoryView(leaf, { ratingData });
      });
    });

    main.querySelector('#tinder-quick-add')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const savedPath = JSON.stringify(leaf.path);
      const savedIndex = currentIndex;
      const parentNode = leaf.parentId ? nav.byId.get(leaf.parentId) : null;
      import('./task-quick-add.js').then(({ openTaskQuickAdd }) => {
        openTaskQuickAdd({
          id: leaf.id,
          name: leaf.name,
          parentId: leaf.parentId,
          parentName: parentNode ? parentNode.name : '',
          parentIsRoot: leaf.parentId === nav.rootId
        }, () => {
          localStorage.setItem('bonsai-tinder-last-path', savedPath);
          localStorage.setItem('bonsai-tinder-restore-index', String(savedIndex));
          renderTinderView();
        });
      });
    });

    const photoAdd = main.querySelector('#tinder-photo-add');
    if (photoAdd) {
      const stop = (event) => event.stopPropagation();
      photoAdd.addEventListener('touchstart', stop);
      photoAdd.addEventListener('mousedown', stop);
      photoAdd.addEventListener('click', (e) => {
        e.stopPropagation();
        const savedPath = JSON.stringify(leaf.path);
        const savedIndex = currentIndex;
        import('./task-quick-photo.js').then(({ openTaskPhoto }) => {
          openTaskPhoto(leaf, () => {
            localStorage.setItem('bonsai-tinder-last-path', savedPath);
            localStorage.setItem('bonsai-tinder-restore-index', String(savedIndex));
            renderTinderView();
          });
        });
      });
    }

    main.querySelector('#tinder-edit')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const savedPath = JSON.stringify(leaf.path);
      const savedIndex = currentIndex;
      import('./task-modal.js').then(({ openEditTaskModal }) => {
        openEditTaskModal(leaf, () => {
          localStorage.setItem('bonsai-tinder-last-path', savedPath);
          localStorage.setItem('bonsai-tinder-restore-index', String(savedIndex));
          renderTinderView();
        });
      });
    });

    const openTimerForCurrent = (event) => {
      event.stopPropagation();
      if (!canUseTimer) return;
      import('./timer-modal.js').then(({ openTimerModal }) => {
        openTimerModal(leaf, activeMoodId);
      });
    };
    const bindTimerTrigger = (button) => {
      if (!button) return;
      button.addEventListener('touchstart', e => e.stopPropagation());
      button.addEventListener('mousedown', e => e.stopPropagation());
      button.addEventListener('click', openTimerForCurrent);
    };
    bindTimerTrigger(main.querySelector('#tinder-timer-main'));
    bindTimerTrigger(main.querySelector('#tinder-center-timer'));

    // Единый рейтинг: прозрачность и свечение растут вместе со значением.
    if (sortNumericValue !== null) {
      applyMetricStyle(main.querySelector('#tinder-sort-value'), sortNumericValue);
    }

    // Тап по метрике открывает выбор сортировки колоды.
    const openBreakdown = () => {
      import('./task-rating-view.js').then(({ openTaskRatingModal }) => {
        openTaskRatingModal(ratingData);
      });
    };

    main.querySelectorAll('[data-deck-sort]').forEach(element => {
      element.addEventListener('touchstart', e => e.stopPropagation());
      element.addEventListener('mousedown', e => e.stopPropagation());
      element.addEventListener('click', (e) => {
        e.stopPropagation();
        openDeckSortSheet({
          current: deckSort,
          taskName: leaf.name,
          onBreakdown: openBreakdown,
          onSelect: (next) => {
            deckSort = setActivityDeckSort(activeActivity ? activeActivity.id : '', next);
            leaves = collectLeaves();
            currentIndex = leaves.length ? 0 : -1;
            render();
          }
        });
      });
    });

    // Метки настроений: тап по чипу открывает выбор.
    const moodRow = main.querySelector('[data-mood-row]');
    if (moodRow) {
      moodRow.addEventListener('touchstart', e => e.stopPropagation());
      moodRow.addEventListener('mousedown', e => e.stopPropagation());
      moodRow.addEventListener('click', (e) => {
        e.stopPropagation();
        openMoodPicker({
          taskName: leaf.name,
          selected: getTaskMoodIds(leaf),
          onSave: (ids) => {
            setTaskMoodIds(leaf.id, ids);
            nav = buildNavIndex(getTasksTree());
            leaves = collectLeaves();
            currentIndex = Math.min(currentIndex, Math.max(0, leaves.length - 1));
            render();
          }
        });
      });
    }

    // Быстрый переход к связанной задаче в колоде.
    main.querySelectorAll('[data-connection-link]').forEach(button => {
      button.addEventListener('touchstart', e => e.stopPropagation());
      button.addEventListener('mousedown', e => e.stopPropagation());
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = button.dataset.connectionLink;
        const index = leaves.findIndex(item => String(item.id) === String(id));
        if (index === -1) return;
        currentIndex = index;
        render();
      });
    });

    // ===== Живое восстановление =====
    // Таймер, прозрачность и радиальный прогресс обновляются каждую секунду.
    let wasCooling = isCooling;

    const applyRadial = (ratio, nextAt, remainingMs, restoreLabel, countdownLabel) => {
      const shade = main.querySelector('#tinder-cooldown-shade');
      if (shade) shade.style.background = cooldownShadeBackground(ratio);

      const hand = main.querySelector('#tinder-cooldown-hand');
      if (hand) {
        hand.style.display = 'block';
        hand.style.transform = `rotate(${cooldownSweepDegrees(ratio)}deg)`;
      }

      const block = main.querySelector('#tinder-cooldown');
      if (block) block.style.display = 'flex';

      const restore = main.querySelector('#tinder-restore-at');
      if (restore) {
        restore.textContent = nextAt
          ? `${restoreLabel} ${formatShortDateTime(nextAt)}`
          : '';
      }

      const percent = main.querySelector('#tinder-cooldown-percent');
      if (percent) percent.textContent = `${cooldownPercent(ratio)}%`;

      const countdown = main.querySelector('#tinder-countdown');
      if (countdown) {
        countdown.textContent = remainingMs > 0
          ? `${countdownLabel} ${formatCountdown(remainingMs)}`
          : 'сейчас';
      }
    };

    const hideRadial = () => {
      const shade = main.querySelector('#tinder-cooldown-shade');
      if (shade) shade.style.background = 'transparent';
      const hand = main.querySelector('#tinder-cooldown-hand');
      if (hand) hand.style.display = 'none';
      const block = main.querySelector('#tinder-cooldown');
      if (block) block.style.display = 'none';
    };

    const updateRecoveryVisuals = () => {
      const current = leaves[currentIndex];
      if (!current) return;

      const now = Date.now();
      const deferralRecord = getDeferral(current.id, now, dayBoundaryMinutes);
      const hasDeferral = !!deferralRecord;
      const deferral = deferralRecord && isDeferralActive(deferralRecord) ? deferralRecord : null;
      const recovery = !hasDeferral && recoveryEnabled
        ? getRecoveryState(current, { now })
        : null;
      const activeRecovery = recovery && recovery.multiplier < 1 ? recovery : null;
      const multiplier = deferral
        ? deferral.multiplier
        : (activeRecovery ? activeRecovery.multiplier : 1);
      const opacity = multiplier < 1
        ? 0.3 + 0.7 * Math.pow(multiplier, 1.4)
        : 1;

      const photo = main.querySelector('#tinder-photo');
      if (photo) {
        const base = photo.classList.contains('tinder-photo-canvas') ? 1 : 0.3;
        photo.style.opacity = String(base * opacity);
      }

      const text = main.querySelector('#tinder-text');
      if (text) text.style.opacity = String(opacity);

      const metrics = main.querySelector('#tinder-metrics');
      if (metrics) metrics.style.opacity = String(opacity);

      const links = main.querySelectorAll('.tinder-connection-links');
      links.forEach(link => {
        link.style.opacity = String(opacity);
      });

      const weightEl = main.querySelector('#tinder-rating-recovery');
      if (weightEl) {
        if (deferral) {
          weightEl.textContent = deferral.mode === 'tasks'
            ? `вес после ${deferral.remainingTasks} ${taskWord(deferral.remainingTasks)}`
            : `вес через ${formatCountdown(Math.max(0, deferral.remainingMs))}`;
        } else if (activeRecovery) {
          weightEl.textContent = `вес через ${formatCountdown(Math.max(0, activeRecovery.fullWeightAt - now))}`;
        } else {
          weightEl.textContent = '';
        }
      }

      if (deferral && deferral.mode === 'time' && deferral.remainingMs > 0) {
        applyRadial(
          deferral.multiplier,
          deferral.until,
          deferral.remainingMs,
          'вернётся',
          'через'
        );
      } else if (activeRecovery) {
        applyRadial(
          activeRecovery.multiplier,
          activeRecovery.fullWeightAt,
          activeRecovery.remainingMs,
          'восстановится',
          'до восстановления'
        );
      } else {
        hideRadial();
      }
    };

    const updateActiveTimerDisplay = () => {
      const clockEl = main.querySelector('#tinder-timer-clock');
      if (!clockEl) return;

      const current = leaves[currentIndex];
      if (!current) return;

      const timer = getTimerForTask(current.id);
      if (!timer) return;

      clockEl.textContent = formatDigitalTimer(getTimerElapsedMs(timer));
    };

    const tick = () => {
      updateActiveTimerDisplay();

      const current = leaves[currentIndex];
      if (!current || current.type !== 'cyclic') return;

      const now = Date.now();
      const currentDeferral = getDeferral(current.id, now, dayBoundaryMinutes);
      const hasDeferralRecord = !!currentDeferral;
      const hasDeferral = !!(currentDeferral && isDeferralActive(currentDeferral));
      const currentRecovery = recoveryEnabled && !hasDeferralRecord
        ? getRecoveryState(current, { now })
        : null;
      const hasRecovery = !!(currentRecovery && currentRecovery.multiplier < 1);

      if (hasDeferral || hasRecovery) {
        updateRecoveryVisuals();
        return;
      }

      if (deferralStates.has(current.id) || recoveryStates.has(current.id)) {
        deferralStates.delete(current.id);
        recoveryStates.delete(current.id);
        render();
        return;
      }

      // Явный выбор горизонта уже истёк: интервал не должен
      // возвращать карточку в чужой таймер до следующего выполнения.
      if (hasDeferralRecord || deferredIds.has(current.id)) return;

      const state = getCooldownState(current, now);

      if (!state.isCooling) {
        if (wasCooling) {
          wasCooling = false;
          render();
        }
        return;
      }

      wasCooling = true;

      const cooldownEl = main.querySelector('#tinder-cooldown');
      if (cooldownEl) cooldownEl.style.display = 'flex';

      const restoreAtEl = main.querySelector('#tinder-restore-at');
      if (restoreAtEl) {
        restoreAtEl.textContent = `восстановится ${formatShortDateTime(state.nextAt)}`;
      }

      const percentEl = main.querySelector('#tinder-cooldown-percent');
      if (percentEl) {
        percentEl.textContent = `${cooldownPercent(state.ratio)}%`;
      }

      const countdownEl = main.querySelector('#tinder-countdown');
      if (countdownEl) {
        countdownEl.textContent = `до восстановления ${formatCountdown(state.remainingMs)}`;
      }

      const shadeEl = main.querySelector('#tinder-cooldown-shade');
      if (shadeEl) {
        shadeEl.style.background = cooldownShadeBackground(state.ratio);
      }

      const handEl = main.querySelector('#tinder-cooldown-hand');
      if (handEl) {
        handEl.style.display = 'block';
        handEl.style.transform = `rotate(${cooldownSweepDegrees(state.ratio)}deg)`;
      }

      const photoEl = main.querySelector('#tinder-photo');
      if (photoEl) {
        const baseOpacity = photoEl.classList.contains('tinder-photo-canvas') ? 1 : 0.3;
        photoEl.style.opacity = String(baseOpacity * state.opacity);
      }

      const textEl = main.querySelector('#tinder-text');
      if (textEl) textEl.style.opacity = String(state.opacity);

      const metricsEl = main.querySelector('#tinder-metrics');
      if (metricsEl) metricsEl.style.opacity = String(state.opacity);

      const completeBtn = main.querySelector('#tinder-complete');
      if (completeBtn) completeBtn.style.display = 'none';
      const repeatBtn = main.querySelector('#tinder-repeat');
      if (repeatBtn) repeatBtn.style.display = 'block';

      const nowMarker = main.querySelector('#tinder-card .time-eq-now');
      if (nowMarker) {
        const nowDate = new Date();
        const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
        const left = `${(nowMinutes / 1440) * 100}%`;
        nowMarker.style.left = left;

        const nowLabel = main.querySelector('#tinder-card .time-eq-now-label');
        if (nowLabel) {
          nowLabel.style.left = left;
          nowLabel.textContent = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
        }
      }
    };

    const tickId = setInterval(tick, 1000);
    const listener = () => {
      // Перерисовку откладываем: событие таймера может прийти посреди
      // открытия модалки или другого обработчика.
      window.setTimeout(() => {
        if (timerListener !== listener) return;
        resortLeaves();
        render();
      }, 0);
    };
    timerListener = listener;
    window.addEventListener('bonsai-timer-change', timerListener);

    const cleanupBeforeIntervals = window.__tinderCleanup;
    window.__tinderCleanup = () => {
      clearInterval(tickId);
      if (timerListener) {
        window.removeEventListener('bonsai-timer-change', timerListener);
        timerListener = null;
      }
      if (cleanupBeforeIntervals) cleanupBeforeIntervals();
    };
  }

  render();
}
