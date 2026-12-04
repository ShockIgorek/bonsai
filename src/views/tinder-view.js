import { buildNavIndex } from '../store.js';
import { getTasksTree } from '../data/tasks-store.js';
import { getMoods, isTaskHiddenForMood, hideTaskForMood } from '../data/moods-store.js';
import { getThemeFilter } from '../utils/theme-filter.js';
import { ICONS } from '../utils/icons.js';
import { formatInterval, formatTaskDuration, formatCountdown, formatLastCompleted, formatShortDateTime } from '../utils/format-time.js';
import { createPriorityResolver } from '../data/mood-priorities.js';
import { applyMetricStyle } from '../utils/metric-style.js';
import {
  getCooldownState,
  getLastCompletionAt,
  getDifficultyRatings,
  getDifficultyBreakdown,
  getEffectiveDifficulty
} from '../logic/cyclic-schedule.js';
import { buildTaskRating, summarizeTimeProfile, getRatingTimeScore } from '../logic/task-rating.js';
import { buildTempoEvidence, applyTempoEvidence, getTempoSummary } from '../logic/tempo-profile.js';
import { saveMoodSorting, resetMoodTempo } from '../data/mood-sorting.js';
import { getActiveConnectionBoosts } from '../data/connection-store.js';
import { getActiveActivity } from '../data/activities-store.js';
import { getRecoveryState, getNaturalGapMinutes, getRecoveryMinutes } from '../logic/recovery.js';
import { isRecoveryMigrationDone } from '../data/recovery-store.js';
import {
  getDeferral,
  setTimeDeferral,
  setTaskDeferral
} from '../data/deferral-store.js';
import { getNaturalCompletionGap } from '../logic/completion-gap.js';
import { getDayBoundarySettings, getEffectiveDayBoundaryMinutes } from '../logic/day-boundary.js';
import { getActivityHistogram } from '../data/activity-store.js';
import { appendActivity } from '../data/activity-store.js';
import { buildConnectionGraph, getConnectionsForTask, pickConnectionLinks } from '../logic/connection-profile.js';
import {
  getQuota,
  getQuotaSessionState,
  getQuotaBarSegments,
  getQuotaSummary,
  isQuotaTask
} from '../logic/task-schedule.js';
import { getTimeProfile } from '../logic/time-profile.js';
import { renderTimeEq } from './time-eq.js';
import { getTaskStatus, TASK_STATUS_LABELS } from '../logic/task-status.js';
import { resolveImageSrc, imageAttrs, hydrateImages } from '../utils/image-src.js';
import { fitTextToLines } from '../utils/fit-text.js';
import { getMoodSorting, scoreTask } from '../logic/tinder-ranking.js';
import { buildTimerPriority, timerPriorityBoost } from '../logic/timer-priority.js';
import { getAverageActualMinutes } from '../logic/task-time.js';
import { cooldownPercent, cooldownSweepDegrees, cooldownShadeBackground } from '../utils/cooldown-display.js';
import { getTimerForTask, getTimers, stopTimer } from '../data/timer-store.js';
import { completeSingleTask, getLog } from '../data/archive-store.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { findNodeById } from '../data/task-tree-utils.js';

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
    animation: tinderEqDraw 0.35s ease-out forwards;
  }
  .time-eq-area.is-animated {
    opacity: 0;
    animation: tinderEqArea 0.3s ease-out 0.08s forwards;
  }
  .time-eq-point.is-animated {
    opacity: 0;
    animation: tinderEqPoint 0.2s ease-out forwards;
  }
  .time-eq-now.is-animated::before {
    animation: tinderEqNow 0.9s ease-out 0.25s 1;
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
  .tinder-connection-links {
    position: absolute;
    top: 56px;
    z-index: 11;
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-width: 30%;
    pointer-events: auto;
  }
  .tinder-connection-links.is-prev {
    left: 16px;
    align-items: flex-start;
  }
  .tinder-connection-links.is-next {
    right: 16px;
    align-items: flex-end;
  }
  .tinder-connection-link {
    display: block;
    max-width: 100%;
    padding: 4px 7px;
    border: 1px solid color-mix(in srgb, var(--border) 80%, var(--text-main) 20%);
    border-radius: 7px;
    background: color-mix(in srgb, var(--bg-main) 58%, transparent);
    color: var(--text-main);
    font-family: inherit;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.15;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
    opacity: 0.82;
    backdrop-filter: blur(2px);
    transition: opacity 0.15s, border-color 0.15s, background 0.15s;
    -webkit-tap-highlight-color: transparent;
  }
  .tinder-connection-links.is-next .tinder-connection-link {
    text-align: right;
  }
  .tinder-connection-link:hover,
  .tinder-connection-link:focus-visible {
    opacity: 1;
    border-color: var(--accent);
    background: color-mix(in srgb, var(--bg-main) 78%, transparent);
    outline: none;
  }
  .tinder-rating {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    padding: 0;
    border: none;
    background: none;
    color: var(--text-main);
    font-family: inherit;
    cursor: pointer;
    pointer-events: auto;
    -webkit-tap-highlight-color: transparent;
  }
  .tinder-rating-value {
    display: flex;
    align-items: center;
    height: 38px;
    color: var(--accent);
    font-size: 34px;
    font-weight: 800;
    line-height: 1.05;
    letter-spacing: -0.3px;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 2px 4px rgba(0,0,0,0.5);
    transition: opacity 0.3s, text-shadow 0.3s;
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
  .tinder-rating-line {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--text-main);
  }
  .tinder-rating-label {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    opacity: 0.72;
    text-shadow: 0 1px 2px rgba(0,0,0,0.8);
  }
  .tinder-rating-hint {
    display: flex;
    width: 12px;
    height: 12px;
    opacity: 0.62;
    transition: opacity 0.2s;
  }
  .tinder-rating-hint svg {
    width: 12px;
    height: 12px;
    stroke: var(--text-main);
  }
  .tinder-rating:hover .tinder-rating-hint,
  .tinder-rating:focus-visible .tinder-rating-hint { opacity: 1; }
  .tinder-rating:focus-visible { outline: none; }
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
  .tinder-bonus-badge {
    display: inline-block;
    max-width: 100%;
    box-sizing: border-box;
    margin-bottom: 5px;
    padding: 2px 8px;
    border: 1px solid var(--accent);
    border-radius: 7px;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.1px;
    line-height: 1.3;
  }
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
  }
`;
document.head.appendChild(style);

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
  const moods = getMoods();
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const activeMood = moods.find(m => m.id === activeMoodId) || moods[0];
  const activeActivity = getActiveActivity();
  const themeFilter = activeMood ? getThemeFilter(activeMood.theme) : 'none';
  const isNormalMode = activeMoodId === 'default';
  let priorityResolver = createPriorityResolver(nav, activeMoodId);
  let sorting = getMoodSorting(activeMood);
  let connectionBoosts = new Map();
  let connectionGraph = buildConnectionGraph([], { now: Date.now() });
  const recoveryEnabled = isRecoveryMigrationDone();
  let recoveryStates = new Map();
  let deferralStates = new Map();
  const dayBoundaryMinutes = getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5 })
  );

  function collectLeaves() {
    const result = [];
    const now = Date.now();
    recoveryStates = new Map();
    deferralStates = new Map();

    nav.byId.forEach(node => {
      if (!node.isLeaf || isTaskHiddenForMood(activeMoodId, node.id)) return;

      if (node.type === 'cyclic') {
        const deferral = getDeferral(node.id, now, dayBoundaryMinutes);
        if (deferral) deferralStates.set(node.id, deferral);
        if (recoveryEnabled) {
          recoveryStates.set(node.id, getRecoveryState(node, { now }));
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

    const score = task => {
      const base = scoreTask({
        importance: priorityResolver.resolve(task.id),
        timeScore: task.sortTimeScore !== null && task.sortTimeScore !== undefined
          ? task.sortTimeScore
          : task.timeScore,
        difficulty: getEffectiveDifficulty(task)
      }, sorting);

      let value = 0;
      let connectionEligible = true;
      const recovery = recoveryStates.get(task.id);
      const deferral = deferralStates.get(task.id);

      if (deferral || recovery) {
        value = base * (deferral ? deferral.multiplier : recovery.multiplier);
      } else if (isQuotaTask(task)) {
        const quotaState = getQuotaSessionState(task, now);
        if (quotaState && quotaState.isDone) {
          // Закрытая квота всегда уходит в самый конец колоды.
          value = -1;
          connectionEligible = false;
        } else {
          const gap = !!(quotaState && quotaState.minGapRemainingMs > 0);
          const multiplier = gap ? 0.5 : 1;
          value = base * multiplier;
          if (gap) connectionEligible = false;
        }
      } else {
        const cooldown = getCooldownState(task, now);
        value = base * cooldown.multiplier;
        if (cooldown.isCooling) connectionEligible = false;
      }

      const connection = connectionBoosts.get(task.id);
      const connectionMultiplier = connectionEligible && connection
        ? Number(connection.multiplier) || 1
        : 1;

      return timerPriorityBoost(task.id, timerPriority) + value * connectionMultiplier;
    };

    return result.sort((a, b) => score(b) - score(a));
  }

  /**
   * Личный темп: если пользователь ушёл глубже в колоду и выполнил
   * задачу, которая сложнее/дольше верхних, это слабый сигнал в пользу
   * «сначала сложное/длинное». И наоборот.
   */
  function recordTempoEvidence() {
    try {
      if (!activeMood || leaves.length < 2) return;

      const completed = {
        timeScore: getRatingTimeScore(leaves[currentIndex]),
        difficulty: getEffectiveDifficulty(leaves[currentIndex])
      };
      const others = leaves
        .filter((_, index) => index !== currentIndex)
        .map(item => ({
          timeScore: getRatingTimeScore(item),
          difficulty: getEffectiveDifficulty(item)
        }));
      const evidence = buildTempoEvidence(completed, others, {
        depth: currentIndex / Math.max(1, leaves.length - 1)
      });
      if (!evidence) return;

      const next = applyTempoEvidence(sorting, evidence);
      if (!next) return;

      const saved = saveMoodSorting(activeMoodId, next);
      if (saved) {
        activeMood.sorting = saved;
        sorting = getMoodSorting(activeMood);
      }
    } catch (err) {
      console.warn('Не удалось обновить личный темп', err);
    }
  }

  let leaves = collectLeaves();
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
   * Пересобирает колоду после выполнения: выполненная карточка
   * уходит в конец, а показывается следующая за ней.
   */
  function advanceAfterCompletion(completedId, nextId) {
    nav = buildNavIndex(getTasksTree());
    priorityResolver = createPriorityResolver(nav, activeMoodId);
    leaves = collectLeaves();

    const completedIndex = leaves.findIndex(l => l.id === completedId);
    if (completedIndex !== -1) {
      const [completed] = leaves.splice(completedIndex, 1);
      leaves.push(completed);
    }

    if (nextId) {
      const nextIndex = leaves.findIndex(l => l.id === nextId);
      currentIndex = nextIndex !== -1 ? nextIndex : 0;
    } else {
      // Выполненная была последней — начинаем колоду заново.
      currentIndex = 0;
    }
  }

  function horizonDefaults(task) {
    const naturalMinutes = getNaturalGapMinutes(task);
    const naturalTasks = getNaturalCompletionGap(getLog(), task.id);
    const defaultMinutes = naturalMinutes || getRecoveryMinutes(task);
    const defaultTasks = naturalTasks || 10;
    const parts = [];

    if (naturalMinutes) parts.push(`обычно раз в ${formatInterval(naturalMinutes)}`);
    if (naturalTasks) parts.push(`обычно после ${naturalTasks} задач`);
    if (!parts.length) parts.push(`по умолчанию ${formatInterval(defaultMinutes)}`);

    return {
      defaultMinutes,
      defaultTasks,
      averageMinutes: naturalMinutes,
      averageTasks: naturalTasks,
      averageText: parts.join(' · ')
    };
  }

  function openHorizonForTask(taskId, options = {}) {
    const node = findNodeById(getTasksTree(), taskId);
    if (!node) return;

    const defaults = horizonDefaults(node);
    import('./deferral-modal.js').then(({ openDeferralModal }) => {
      openDeferralModal({
        task: node,
        reason: options.reason || 'completed',
        mode: options.mode,
        defaultMinutes: options.defaultMinutes || defaults.defaultMinutes,
        defaultTasks: options.defaultTasks || defaults.defaultTasks,
        averageMinutes: defaults.averageMinutes,
        averageTasks: defaults.averageTasks,
        averageText: defaults.averageText,
        dayBoundaryMinutes,
        onSave: choice => {
          const deferral = choice.mode === 'tasks'
            ? setTaskDeferral(taskId, {
              tasks: choice.tasks,
              reason: choice.reason
            })
            : setTimeDeferral(taskId, {
              minutes: choice.minutes,
              reason: choice.reason,
              timeKind: choice.timeKind,
              dayOffset: choice.dayOffset,
              boundaryMinutes: dayBoundaryMinutes
            });

          appendActivity('defer', {
            id: taskId,
            mode: choice.mode,
            reason: choice.reason
          });
          render();
        }
      });
    });
  }

  /**
   * Обновляет порядок колоды раз в минуту, не переключая карточку.
   */
  function resortLeaves() {
    if (!leaves.length) return;
    const current = leaves[currentIndex];
    pinCurrentCard(collectLeaves(), pathKeyOf(current), currentIndex, current ? current.id : null);
  }

  /**
   * После действий с таймером пересобирает колоду без закрепления:
   * задачи на паузе должны сразу уйти в начало.
   */
  function refreshAfterTimer() {
    const currentPath = pathKeyOf(leaves[currentIndex]);
    leaves = collectLeaves();
    const idx = leaves.findIndex(leaf => pathKeyOf(leaf) === currentPath);
    currentIndex = idx !== -1 ? idx : Math.min(currentIndex, Math.max(0, leaves.length - 1));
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
    const recovery = recoveryStates.get(leaf.id) || null;
    const deferral = deferralStates.get(leaf.id) || null;
    const recoveryMultiplier = deferral
      ? deferral.multiplier
      : (recovery ? recovery.multiplier : 1);
    const rawQuota = getQuota(leaf);
    const isQuota = recovery ? false : !!rawQuota;
    const quota = isQuota ? rawQuota : null;
    const quotaState = isQuota ? getQuotaSessionState(leaf, Date.now()) : null;
    const isInterval = isCyclic && !isQuota;
    const cooldown = !recovery && isInterval ? getCooldownState(leaf, Date.now()) : null;
    const isCooling = !recovery && isInterval && cooldown.isCooling;
    const isBonus = !recovery && isInterval && !isCooling && !!cooldown.bonusActive;
    const bonusUntil = isBonus && cooldown.bonusEndsAt
      ? ` до ${formatShortDateTime(cooldown.bonusEndsAt)}`
      : '';
    const isQuotaDone = !recovery && !!(isQuota && quotaState && quotaState.isDone);
    const isQuotaGap = !recovery && !!(isQuota && quotaState && quotaState.minGapRemainingMs > 0);
    const canRestartQuota = !recovery && !!(isQuotaDone && quotaState && quotaState.minGapRemainingMs <= 0);
    const isQuotaBlocked = !recovery && (isQuotaDone || isQuotaGap);
    const recoveryOpacity = recoveryMultiplier < 1
      ? 0.3 + 0.7 * Math.pow(recoveryMultiplier, 1.4)
      : 1;
    const cardOpacity = recoveryMultiplier < 1
      ? recoveryOpacity
      : (isCooling
        ? cooldown.opacity
        : (isQuotaDone ? 0.45 : (isQuotaGap ? 0.7 : 1)));
    const overlayRatio = isCooling
      ? cooldown.ratio
      : (isQuotaGap ? 1 - quotaState.minGapRemainingMs / Math.max(1, quotaState.minGapMs) : 0);
    const showCooldownOverlay = isCooling || isQuotaGap;
    const overlayNextAt = isCooling
      ? cooldown.nextAt
      : (isQuotaGap ? quotaState.lastCompletedAt + quotaState.minGapMs : null);
    const overlayRemainingMs = isCooling
      ? cooldown.remainingMs
      : (isQuotaGap ? quotaState.minGapRemainingMs : 0);
    const overlayRestoreLabel = isCooling ? 'восстановится' : 'следующий раз';
    const overlayCountdownLabel = isCooling ? 'до восстановления' : 'через';
    const quotaLabel = isQuota && quotaState
      ? `${quotaState.completed} / ${quotaState.count}`
      : '';
    const quotaPeriodLabel = isQuota && quota
      ? (quotaState && quotaState.active
        ? getQuotaSummary(quota).replace(/^\d+\s+(раз|раза)\s+/, '')
        : 'начнётся с первого выполнения')
      : '';
    const quotaDeadlineText = isQuota && quotaState && quotaState.deadline
      ? `до ${formatShortDateTime(quotaState.deadline)}`
      : '';
    const lastCompletedAt = getLastCompletionAt(leaf);
    const timeProfile = getTimeProfile(leaf, { activeMoodId, now: Date.now() });
    const connectionBoost = !isCooling && !isQuotaBlocked
      ? (connectionBoosts.get(leaf.id) || null)
      : null;
    const connectionMultiplier = connectionBoost
      ? Number(connectionBoost.multiplier) || 1
      : 1;
    const connections = getConnectionsForTask(connectionGraph, leaf.id);
    const availableIds = leaves.map(item => item.id);
    const previousLinks = pickConnectionLinks(connections, availableIds, leaf.id, 'prev', 2);
    const nextLinks = pickConnectionLinks(connections, availableIds, leaf.id, 'next', 2);
    const taskTimer = isQuota ? null : getTimerForTask(leaf.id);
    const timerIsRunning = !!(taskTimer && !taskTimer.isPaused);
    const timerIsPaused = !!(taskTimer && taskTimer.isPaused);
    const taskStatus = (recovery || deferral)
      ? (timerIsRunning ? 'working' : (timerIsPaused ? 'paused' : (recoveryMultiplier < 1 ? 'recovering' : 'queued')))
      : getTaskStatus(leaf, { timer: taskTimer });
    const taskStatusLabel = TASK_STATUS_LABELS[taskStatus];
    const canUseTimer = !isQuota && (isCyclic || !!taskTimer);
    const canComplete = leaf.type === 'single' || (isCyclic && !isQuotaBlocked);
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
    const timeSummary = summarizeTimeProfile(timeProfile);
    // Бонус восстановления уже входит в cooldown.multiplier (1.25),
    // поэтому в разборе отделяем его от самого множителя восстановления.
    const cooldownMultiplier = recovery
      ? 1
      : (isQuota
        ? (isQuotaDone ? 0 : (isQuotaGap ? 0.5 : 1))
        : (cooldown ? Math.min(1, cooldown.multiplier) : 1));
    const timerBoost = timerIsRunning ? 2000 : (timerIsPaused ? 1000 : 0);
    const importanceSource = priorityResolver.source
      ? priorityResolver.source(leaf.id)
      : 'base';
    const weightLabel = deferral
      ? (deferral.mode === 'tasks'
        ? `вес после ${deferral.remainingTasks} задач`
        : `вес через ${formatCountdown(deferral.remainingMs)}`)
      : (recovery && recovery.multiplier < 1
        ? `вес через ${formatCountdown(Math.max(0, recovery.fullWeightAt - Date.now()))}`
        : '');
    const rating = buildTaskRating({
      importance: leafPriority,
      timeScore: leafTimeScore,
      difficulty: leafDifficulty
    }, sorting, {
      cooldownMultiplier,
      bonusActive: isBonus,
      timerBoost,
      quotaDone: isQuotaDone,
      recoveryMultiplier: deferral ? deferral.multiplier : (recovery ? recovery.multiplier : 1),
      connectionMultiplier
    });
    const ratingData = {
      taskName: leaf.name,
      taskPath: leaf.path.slice(1).join(' / '),
      moodName: activeActivity ? activeActivity.name : (activeMood ? activeMood.name : ''),
      tempoSummary: getTempoSummary(sorting.directions),
      displayRating: rating.base * recoveryMultiplier,
      canResetTempo: !!(sorting.tempo && sorting.tempo.evidence > 0),
      onResetTempo: () => {
        const saved = resetMoodTempo(activeMoodId);
        if (!saved) return;
        activeMood.sorting = saved;
        sorting = getMoodSorting(activeMood);
        render();
      },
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
        cooldownNote: isQuota
          ? (isQuotaGap ? 'Сейчас действует минимальный интервал между выполнениями.' : 'План на период не снижает приоритет.')
          : (isCooling ? 'Пока задача восстанавливается, карточка идёт ниже.' : 'Задача уже восстановилась.')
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
    const timerButtonTitle = isQuota
      ? 'Таймер недоступен для задач с квотой'
      : (!canUseTimer
        ? 'Таймер доступен для циклических задач'
        : (taskTimer
          ? (timerIsPaused ? 'Таймер на паузе' : 'Таймер идёт')
          : 'Таймер'));
    return {
      path, parentName, parentIsRoot, leafPriority, leafTimeScore, leafDifficulty, isCyclic, quota, isQuota, quotaState, isInterval, cooldown, isCooling, isBonus, bonusUntil, isQuotaDone, isQuotaGap, canRestartQuota, isQuotaBlocked, cardOpacity, overlayRatio, showCooldownOverlay, overlayNextAt, overlayRemainingMs, overlayRestoreLabel, overlayCountdownLabel, quotaLabel, quotaPeriodLabel, quotaDeadlineText, lastCompletedAt, timeProfile, taskTimer, timerIsRunning, timerIsPaused, taskStatus, taskStatusLabel, canUseTimer, canComplete, timeIsActual, timeIsCalibrated, timeSource, timeSourceClass, difficultyIsActual, difficultyIsCalibrated, difficultySource, difficultySourceClass, rating, ratingData, connectionBoost, previousLinks, nextLinks, recovery, recoveryMultiplier, weightLabel, timerButtonBg, timerButtonBorder, timerButtonClass, timerButtonIcon, timerButtonTitle
    };
  }

  function renderTaskCard(leaf, index, { interactive = true, outer = false } = {}) {
    const currentIndex = index;
    const {
      path, parentName, parentIsRoot, leafPriority, leafTimeScore, leafDifficulty, isCyclic, quota, isQuota, quotaState, isInterval, cooldown, isCooling, isBonus, bonusUntil, isQuotaDone, isQuotaGap, canRestartQuota, isQuotaBlocked, cardOpacity, overlayRatio, showCooldownOverlay, overlayNextAt, overlayRemainingMs, overlayRestoreLabel, overlayCountdownLabel, quotaLabel, quotaPeriodLabel, quotaDeadlineText, lastCompletedAt, timeProfile, taskTimer, timerIsRunning, timerIsPaused, taskStatus, taskStatusLabel, canUseTimer, canComplete, timeIsActual, timeIsCalibrated, timeSource, timeSourceClass, difficultyIsActual, difficultyIsCalibrated, difficultySource, difficultySourceClass, rating, ratingData, connectionBoost, previousLinks, nextLinks, recovery, recoveryMultiplier, weightLabel, timerButtonBg, timerButtonBorder, timerButtonClass, timerButtonIcon, timerButtonTitle
    } = buildTaskCardContext(leaf, index);

    const cardClass = interactive
      ? 'tinder-card tinder-focus-card'
      : `tinder-card tinder-side-card${outer ? ' is-outer' : ''}`;
    const cardId = interactive ? ' id="tinder-card"' : '';
    const overlay = interactive
      ? ''
      : `<button class="tinder-side-hit" type="button" data-index="${index}" aria-label="Перейти к карточке"></button>`;

    let contentHtml = `

          <!-- Картинка (до середины кнопок) -->
          <div style="flex: 1; min-height: 0; position: relative; overflow: hidden;">
            ${leaf.image
              ? (interactive
                ? `<canvas id="tinder-photo" class="tinder-photo-canvas" style="display: block; width: 100%; height: 100%; filter: ${themeFilter}; pointer-events: none; user-select: none; -webkit-user-drag: none; opacity: ${cardOpacity}; transition: opacity 0.3s;"></canvas>`
                : `<img ${imageAttrs(leaf.image)} alt="" draggable="false" style="display: block; width: 100%; height: 100%; object-fit: cover; filter: ${themeFilter}; opacity: ${cardOpacity}; transition: opacity 0.3s;">`)
              : `<div id="tinder-photo" style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; filter: ${themeFilter}; opacity: ${0.3 * cardOpacity}; transition: opacity 0.3s;">
                   <span class="tinder-placeholder" style="display: flex;">${ICONS.sprout}</span>
                 </div>`
            }
            ${interactive && !leaf.image && !showCooldownOverlay && !isQuotaDone ? `
              <button id="tinder-photo-add" class="tinder-photo-add" type="button" aria-label="Добавить фото">${ICONS.plus}</button>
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

            <!-- Полоса прогресса: серия циклов или квота за период -->
            ${isCyclic ? `
              <div id="tinder-quota-label" style="display: ${isQuota ? 'flex' : 'none'}; position: absolute; bottom: calc(48px + min(38%, 120px)); left: 0; right: 0; justify-content: space-between; align-items: baseline; z-index: 3; pointer-events: none; font-size: 11px; font-weight: 700; color: var(--text-secondary); text-shadow: 0 1px 3px rgba(0,0,0,0.8);">
                <span>${quotaLabel}</span>
                <span>${quotaPeriodLabel}</span>
              </div>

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

              ${isQuotaDone ? `
                <div id="tinder-quota-done" style="position: absolute; top: 50%; left: 16px; right: 16px; transform: translateY(-50%); z-index: 4; display: flex; justify-content: center; pointer-events: none;">
                  <div style="display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 200px; padding: 13px 18px; border-radius: 17px; background: color-mix(in srgb, var(--bg-main) 76%, transparent); text-align: center; box-shadow: 0 4px 18px rgba(0,0,0,0.3); backdrop-filter: blur(3px);">
                    <div style="font-size: 22px; font-weight: 800; color: var(--accent);">Готово ${quotaState.completed}/${quotaState.count}</div>
                    <div style="font-size: 13px; color: var(--text-secondary);">до ${formatShortDateTime(quotaState.deadline)}</div>
                  </div>
                </div>
              ` : ''}
            ` : ''}
          </div>

          <!-- Единый рейтинг: по нажатию раскрывается формула -->
          <div id="tinder-metrics" class="tinder-metrics" style="position: absolute; top: 56px; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; z-index: 10; pointer-events: none; opacity: ${cardOpacity}; transition: opacity 0.3s;">
            <button id="tinder-rating" class="tinder-rating" type="button" title="Почему такой рейтинг?" aria-label="Рейтинг ${(rating.base * recoveryMultiplier).toFixed(3)} из 10. Показать разбор">
              <span id="tinder-rating-value" class="tinder-rating-value">${(rating.base * recoveryMultiplier).toFixed(3)}</span>
              <span class="tinder-rating-line">
                <span class="tinder-rating-label">рейтинг</span>
                <span class="tinder-rating-hint">${ICONS.help}</span>
              </span>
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
          <div id="tinder-counter" style="position: absolute; top: 16px; left: 16px; z-index: 10; height: 36px; display: flex; align-items: center; color: var(--text-main); font-size: 14px; font-weight: 700; letter-spacing: 0.5px; font-variant-numeric: tabular-nums; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">
            ${currentIndex + 1}/${leaves.length}
          </div>

          ${interactive && (previousLinks.length || nextLinks.length) ? `
            <div class="tinder-connection-links is-prev" aria-label="Предыдущие по связи">
              ${previousLinks.map(link => `
                <button class="tinder-connection-link" type="button" data-connection-link="${escapeHtml(link.taskId)}" title="Обычно идёт перед этой задачей: «${escapeHtml(link.name)}» · ×${Number(link.multiplier || 1).toFixed(2)}">
                  ${escapeHtml(link.name)}
                </button>
              `).join('')}
            </div>
            <div class="tinder-connection-links is-next" aria-label="Следующие по связи">
              ${nextLinks.map(link => `
                <button class="tinder-connection-link" type="button" data-connection-link="${escapeHtml(link.taskId)}" title="Обычно идёт после этой задачи: «${escapeHtml(link.name)}» · ×${Number(link.multiplier || 1).toFixed(2)}">
                  ${escapeHtml(link.name)}
                </button>
              `).join('')}
            </div>
          ` : ''}

          <!-- Нижняя часть (текст) -->
          <div style="flex: 0 0 auto; display: flex; flex-direction: column; padding: 0 16px 16px; background: var(--bg-main); position: relative; z-index: 2;">

            <!-- Кнопки (наполовину поверх картинки) -->
            <div style="display: flex; justify-content: space-evenly; align-items: center; margin-top: -32px; margin-bottom: 8px;">
              <button id="tinder-hide" class="tinder-action-btn" style="background: var(--bg-panel); border: 3px solid var(--border); color: var(--text-main); width: 64px; height: 64px; border-radius: 50%; font-size: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: 1; pointer-events: auto;" title="Отложить или скрыть">${ICONS.x}</button>
              <button id="tinder-timer-main" class="tinder-action-btn tinder-timer-btn ${timerButtonClass}" style="background: ${timerButtonBg}; border: 3px solid ${timerButtonBorder}; color: var(--text-main); width: 64px; height: 64px; border-radius: 50%; font-size: 24px; cursor: ${canUseTimer ? 'pointer' : 'not-allowed'}; display: flex; align-items: center; justify-content: center; opacity: ${canUseTimer ? '1' : '0.3'}; pointer-events: ${canUseTimer ? 'auto' : 'none'};" title="${timerButtonTitle}" ${canUseTimer ? '' : 'disabled'}>${timerButtonIcon}</button>
              <button id="tinder-complete" class="tinder-action-btn" style="background: var(--accent); border: 3px solid var(--accent); color: var(--text-main); width: 64px; height: 64px; border-radius: 50%; font-size: 24px; display: ${isCooling || isQuotaBlocked ? 'none' : 'flex'}; align-items: center; justify-content: center; opacity: ${canComplete ? '1' : '0.3'}; pointer-events: ${canComplete ? 'auto' : 'none'}; cursor: ${canComplete ? 'pointer' : 'not-allowed'};" title="${canComplete ? 'Выполнить' : 'Выполнение недоступно'}" ${canComplete ? '' : 'disabled'}>${ICONS.check}</button>
            </div>

            ${isCyclic && !isQuota ? `
              <button id="tinder-repeat" type="button" style="display: ${isCooling ? 'block' : 'none'}; width: 100%; margin: 0 0 10px; padding: 10px; border: none; border-radius: 12px; background: var(--accent); color: var(--bg-main); font-family: inherit; font-weight: 800; font-size: 14px; cursor: pointer;">
                Выполнить повторно
              </button>
            ` : ''}

            ${isQuotaDone ? `
              <div style="width: 100%; margin: 0 0 10px; padding: 10px; border-radius: 12px; background: var(--bg-panel); border: 1px solid var(--border); color: var(--text-secondary); text-align: center; font-size: 13px; font-weight: 700;">
                Квота закрыта · до ${formatShortDateTime(quotaState.deadline)}
              </div>
              ${canRestartQuota ? `
                <button id="tinder-repeat-quota" type="button" style="display: block; width: 100%; margin: 0 0 10px; padding: 10px; border: none; border-radius: 12px; background: var(--accent); color: var(--bg-main); font-family: inherit; font-weight: 800; font-size: 14px; cursor: pointer;">
                  Начать новую квоту досрочно
                </button>
              ` : ''}
            ` : ''}

            <!-- Текст -->
            <div id="tinder-text" style="opacity: ${cardOpacity}; transition: opacity 0.3s;">
              ${connectionBoost ? `<div class="tinder-connection-badge" title="Связь: задача часто идёт после «${escapeHtml(connectionBoost.fromTaskName)}». Наблюдений: ${connectionBoost.count}. Множитель ×${Number(connectionBoost.multiplier).toFixed(2)}.">${connectionBoost.viaTaskName ? `через «${escapeHtml(connectionBoost.viaTaskName)}»` : `после «${escapeHtml(connectionBoost.fromTaskName)}»`} · <strong>×${Number(connectionBoost.multiplier).toFixed(2)}</strong></div>` : ''}
              ${isBonus ? `<div class="tinder-bonus-badge" title="Бонус +25% действует${bonusUntil}. После этого приоритет вернётся к обычному.">бонус +25%${bonusUntil}</div>` : ''}
              <h2 id="tinder-title" class="tinder-title" style="font-size: 28px; font-weight: 800; line-height: 1.1; min-height: 2.2em; color: var(--text-main); margin: 0 0 6px 0; white-space: normal; overflow-wrap: anywhere;">${escapeHtml(leaf.name)}${parentName && !parentIsRoot ? ` <span class="tinder-title-parent">(${escapeHtml(parentName)})</span>` : ''}</h2>
              <div class="tinder-task-status"><span class="task-status is-${taskStatus}">${taskStatusLabel}</span></div>
              <div class="tinder-meta" style="display: flex; gap: 12px; font-size: 14px; color: var(--text-secondary); align-items: center; margin-bottom: 8px; flex-wrap: wrap;">
                <span title="${leaf.type === 'cyclic' ? 'Циклическая' : 'Одноразовая'}">${leaf.type === 'cyclic' ? ICONS.cyclic : ICONS.single}</span>
                ${isQuota ? `<span style="color: var(--accent);" title="Расписание">${ICONS.cyclic} ${getQuotaSummary(quota)}</span>` : ''}
                ${quotaDeadlineText ? `<span style="color: var(--accent);" title="Дедлайн сессии">${ICONS.calendar} ${quotaDeadlineText}</span>` : ''}
                ${leaf.deadline ? `<span style="color: var(--accent);" title="Дедлайн">${ICONS.calendar} ${leaf.deadline}</span>` : ''}
                ${leaf.interval ? `<span style="color: var(--accent);" title="Интервал">${ICONS.timer} ${formatInterval(leaf.interval.totalMinutes)}</span>` : ''}
                ${recovery && recovery.naturalGapMinutes ? `
                  <span style="color: var(--text-secondary); font-size: 11px;" title="Обычный ритм выполнения">обычно раз в ${formatInterval(recovery.naturalGapMinutes)}</span>
                ` : ''}
                ${isCyclic && lastCompletedAt ? `
                  <span style="margin-left: auto; font-size: 11px; color: var(--text-muted);" title="Последнее выполнение">последнее ${formatLastCompleted(lastCompletedAt)}</span>
                ` : ''}
              </div>
              <div style="font-size: 13px; line-height: 1.3; min-height: 1.3em; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-bottom: 6px;">${path}</div>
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
            </div>
          </div>
    `;

    if (!interactive) {
      contentHtml = contentHtml
        .replace(/\sid="[^"]*"/g, '')
        .replace(/<button /g, '<button tabindex="-1" ');
    }

    return `
      <div${cardId} class="${cardClass}" style="position: relative; cursor: ${interactive ? 'grab' : 'pointer'}; user-select: none; z-index: 1; ${isBonus ? 'box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent) 60%, transparent), inset 0 0 28px color-mix(in srgb, var(--accent) 12%, transparent);' : ''}">
        ${contentHtml}
        ${overlay}
      </div>
    `;
  }

  function renderVirtualCard(index, { interactive = true, outer = false } = {}) {
    const isCreateCard = index < 0;
    const isFinishCard = index >= leaves.length && leaves.length > 0;
    const hasTasks = leaves.length > 0;
    const counter = `${index + 1}/${leaves.length}`;

    const cardClass = interactive
      ? 'tinder-card tinder-focus-card'
      : `tinder-card tinder-side-card${outer ? ' is-outer' : ''}`;
    const cardId = interactive ? ' id="tinder-card"' : '';
    const overlay = interactive
      ? ''
      : `<button class="tinder-side-hit" type="button" data-index="${index}" aria-label="Перейти к карточке"></button>`;

    let contentHtml = `

              <div id="tinder-counter" style="position: absolute; top: 16px; left: 16px; z-index: 10; height: 36px; display: flex; align-items: center; color: var(--text-main); font-size: 14px; font-weight: 700; letter-spacing: 0.5px; font-variant-numeric: tabular-nums; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">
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
    return typeof window.matchMedia === 'function'
      && window.matchMedia('(min-width: 1000px)').matches;
  }

  function render() {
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

    function bindSideCards() {
      setupDescriptionMarquees();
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
      path, leafPriority, leafTimeScore, leafDifficulty, isCyclic, quota, isQuota, quotaState, isInterval, cooldown, isCooling, isBonus, bonusUntil, isQuotaDone, isQuotaGap, canRestartQuota, isQuotaBlocked, cardOpacity, overlayRatio, showCooldownOverlay, overlayNextAt, overlayRemainingMs, overlayRestoreLabel, overlayCountdownLabel, quotaLabel, quotaPeriodLabel, quotaDeadlineText, lastCompletedAt, timeProfile, taskTimer, timerIsRunning, timerIsPaused, taskStatus, taskStatusLabel, canUseTimer, canComplete, timeIsActual, timeIsCalibrated, timeSource, timeSourceClass, difficultyIsActual, difficultyIsCalibrated, difficultySource, difficultySourceClass, rating, ratingData, connectionBoost, previousLinks, nextLinks, recovery, recoveryMultiplier, weightLabel, timerButtonBg, timerButtonBorder, timerButtonClass, timerButtonIcon, timerButtonTitle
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

      const resetCard = () => {
        card.style.transition = 'transform 0.3s ease-out';
        card.style.transform = 'translateX(0)';
      };

      const finishSwipe = (dx) => {
        card.style.transition = 'transform 0.3s ease-out';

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
        }, 200);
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
            card.style.transform = 'translateX(500px)';
            window.setTimeout(() => goNext(), 300);
          }
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (currentIndex === -1) return;
          if (isWideCarousel()) {
            goPrev();
          } else {
            card.style.transform = 'translateX(-500px)';
            window.setTimeout(() => goPrev(), 300);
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
    function openCompletion(forceQuotaRestart = false) {
      const completedId = leaf.id;
      const nextId = leaves[currentIndex + 1] ? leaves[currentIndex + 1].id : null;
      const completionTask = recovery
        ? { ...leaf, quota: null, interval: null }
        : leaf;

      import('./completion-modal.js').then(({ openCompletionModal }) => {
        openCompletionModal(completionTask, activeMoodId, () => {
          recordTempoEvidence();
          advanceAfterCompletion(completedId, nextId);
          render();
          openHorizonForTask(completedId, { reason: 'completed' });
        }, { forceQuotaRestart });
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
      const nextId = leaves[currentIndex + 1] ? leaves[currentIndex + 1].id : null;

      try {
        if (getTimerForTask(leaf.id)) stopTimer(leaf.id);
        await completeSingleTask(leaf, activeMoodId);
        recordTempoEvidence();
        advanceAfterCompletion(completedId, nextId);
        render();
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

    main.querySelector('#tinder-repeat-quota')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openCompletion(true);
    });

    main.querySelector('#tinder-hide')?.addEventListener('click', (e) => {
      e.stopPropagation();
      import('./skip-reason-modal.js').then(({ openSkipReasonModal }) => {
        openSkipReasonModal({
          taskName: leaf.name,
          canHideForMood: activeMoodId !== 'default',
          onSelect: (reason) => {
            appendActivity('skip', { id: leaf.id, moodId: activeMoodId, reason });
            const defaultMinutes = (
              reason === 'too_long' || reason === 'too_hard'
                ? 6 * 60
                : (reason === 'done_already' || reason === 'not_yet' || reason === 'not_now'
                  ? 24 * 60
                  : undefined)
            );
            openHorizonForTask(leaf.id, { reason, defaultMinutes });
          },
          onHideForMood: () => {
            hideTaskForMood(activeMoodId, leaf.id);
            leaves = collectLeaves();
            if (currentIndex >= leaves.length) currentIndex = Math.max(0, leaves.length - 1);
            render();
          }
        });
      });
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

    main.querySelector('#tinder-timer-main')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!canUseTimer) return;
      import('./timer-modal.js').then(({ openTimerModal }) => {
        openTimerModal(leaf, activeMoodId, () => {
          refreshAfterTimer();
          render();
        });
      });
    });

    // Единый рейтинг: прозрачность и свечение растут вместе со значением.
    applyMetricStyle(main.querySelector('#tinder-rating-value'), rating.base * recoveryMultiplier);

    // Разбор рейтинга: почему получилась именно такая цифра.
    const ratingButton = main.querySelector('#tinder-rating');
    if (ratingButton) {
      ratingButton.addEventListener('touchstart', e => e.stopPropagation());
      ratingButton.addEventListener('mousedown', e => e.stopPropagation());
      ratingButton.addEventListener('click', (e) => {
        e.stopPropagation();
        import('./task-rating-view.js').then(({ openTaskRatingModal }) => {
          openTaskRatingModal(ratingData);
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

    // ===== Живой кулдаун / квота =====
    // Таймер, прозрачность и полоса прогресса обновляются каждую секунду,
    // порядок колоды — раз в минуту, чтобы карточка не прыгала под пальцем.
    let wasCooling = isCooling;
    let wasBonus = isBonus;
    let wasQuotaState = quotaState;

    const updateRecoveryVisuals = () => {
      const current = leaves[currentIndex];
      if (!current) return;

      const now = Date.now();
      const deferral = getDeferral(current.id, Date.now(), dayBoundaryMinutes);
      const recovery = getRecoveryState(current, { now });
      const multiplier = deferral ? deferral.multiplier : recovery.multiplier;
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

      const ratingEl = main.querySelector('#tinder-rating-value');
      if (ratingEl) {
        const effective = rating.base * multiplier;
        ratingEl.textContent = effective.toFixed(3);
        applyMetricStyle(ratingEl, effective);
        const button = ratingEl.closest('.tinder-rating');
        if (button) {
          button.setAttribute('aria-label', `Рейтинг ${effective.toFixed(3)} из 10. Показать разбор`);
        }
      }

      const weightEl = main.querySelector('#tinder-rating-recovery');
      if (weightEl) {
        if (deferral) {
          weightEl.textContent = deferral.mode === 'tasks'
            ? `вес после ${deferral.remainingTasks} задач`
            : `вес через ${formatCountdown(Math.max(0, deferral.remainingMs))}`;
        } else if (recovery.multiplier < 1) {
          weightEl.textContent = `вес через ${formatCountdown(Math.max(0, recovery.fullWeightAt - now))}`;
        } else {
          weightEl.textContent = '';
        }
      }
    };

    const tick = () => {
      const current = leaves[currentIndex];
      if (!current || current.type !== 'cyclic') return;
      if (deferralStates.has(current.id) || recoveryStates.has(current.id)) {
        updateRecoveryVisuals();
        return;
      }

      if (isQuotaTask(current)) {
        const now = Date.now();
        const nextState = getQuotaSessionState(current, now);
        const previous = wasQuotaState;
        wasQuotaState = nextState;

        const sessionExpired = !!(previous && previous.active && !nextState.active);
        const gapEnded = !!(previous
          && previous.minGapRemainingMs > 0
          && nextState.minGapRemainingMs <= 0);
        const becameDone = !!(previous && !previous.isDone && nextState.isDone);

        if (sessionExpired || gapEnded || becameDone) {
          refreshAfterTimer();
          render();
          return;
        }

        if (nextState.minGapRemainingMs > 0) {
          const ratio = 1 - nextState.minGapRemainingMs / Math.max(1, nextState.minGapMs);
          const restoreAtEl = main.querySelector('#tinder-restore-at');
          if (restoreAtEl) {
            restoreAtEl.textContent = `следующий раз ${formatShortDateTime(nextState.lastCompletedAt + nextState.minGapMs)}`;
          }

          const percentEl = main.querySelector('#tinder-cooldown-percent');
          if (percentEl) percentEl.textContent = `${cooldownPercent(ratio)}%`;

          const countdownEl = main.querySelector('#tinder-countdown');
          if (countdownEl) {
            countdownEl.textContent = `через ${formatCountdown(nextState.minGapRemainingMs)}`;
          }

          const shadeEl = main.querySelector('#tinder-cooldown-shade');
          if (shadeEl) shadeEl.style.background = cooldownShadeBackground(ratio);

          const handEl = main.querySelector('#tinder-cooldown-hand');
          if (handEl) {
            handEl.style.display = 'block';
            handEl.style.transform = `rotate(${cooldownSweepDegrees(ratio)}deg)`;
          }
        }
        return;
      }

      wasQuotaState = null;
      const state = getCooldownState(current, Date.now());

      if (!state.isCooling) {
        const bonusNow = !!state.bonusActive;
        if (wasCooling || bonusNow !== wasBonus) {
          wasCooling = false;
          wasBonus = bonusNow;
          render();
        }
        return;
      }

      wasCooling = true;
      wasBonus = false;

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
    const sortId = setInterval(() => {
      if (isDragging) return;
      resortLeaves();
      const counter = main.querySelector('#tinder-counter');
      if (counter) counter.textContent = `${currentIndex + 1}/${leaves.length}`;
    }, 60000);

    const cleanupBeforeIntervals = window.__tinderCleanup;
    window.__tinderCleanup = () => {
      clearInterval(tickId);
      clearInterval(sortId);
      if (cleanupBeforeIntervals) cleanupBeforeIntervals();
    };
  }

  render();
}
