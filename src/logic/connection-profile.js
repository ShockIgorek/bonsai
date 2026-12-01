export const CONNECTION_MAX_LOOKBACK = 10;
export const CONNECTION_MAX_ENTRIES = 400;
export const CONNECTION_MAX_PER_TASK = 10;
export const CONNECTION_MIN_STRENGTH = 0.03;
export const CONNECTION_SECOND_ORDER_DECAY = 0.45;
export const CONNECTION_LINK_HALF_LIFE_HOURS = 12;
export const CONNECTION_RECENCY_HALF_LIFE_DAYS = 21;
export const CONNECTION_BOOST_MAX = 1;
export const CONNECTION_BOOST_HALF_LIFE_HOURS = 3;
export const CONNECTION_BOOST_MIN_MULTIPLIER = 1.01;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function round(value, decimals = 3) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function validEntries(log) {
  return (Array.isArray(log) ? log : [])
    .filter(entry => entry && entry.taskId && Number.isFinite(Number(entry.completedAt)))
    .map(entry => ({
      taskId: String(entry.taskId),
      taskName: entry.taskName || 'Задача',
      completedAt: Number(entry.completedAt)
    }))
    .sort((a, b) => a.completedAt - b.completedAt);
}

function edgeStrength(weight, sourceTotal, targetTotal, totalWeight) {
  if (weight <= 0 || sourceTotal <= 0 || totalWeight <= 0) return 0;

  const probability = weight / sourceTotal;
  const baseRate = Math.max(0.01, (targetTotal || 0) / totalWeight);
  const confidence = weight / (weight + 1.5);
  // Если вторая задача встречается вообще везде, связь менее информативна.
  // Но даже при baseRate = 1 связь не обнуляется: это может быть
  // устойчивая последовательность из двух задач.
  const specificity = probability * (1 - baseRate * 0.25);

  return round(confidence * clamp(specificity, 0, 1));
}

/**
 * Направленный граф связей из последних выполнений.
 *
 * Жёсткого окна времени нет: чем дальше задачи друг от друга и чем старее
 * наблюдение, тем меньше вес. 3 часа после мытья посуды всё ещё дают связь.
 */
export function buildConnectionGraph(log, options = {}) {
  const now = Number(options.now) || Date.now();
  const lookback = clamp(
    Number(options.lookback) || CONNECTION_MAX_LOOKBACK,
    1,
    10
  );
  const maxEntries = Number(options.maxEntries) || CONNECTION_MAX_ENTRIES;
  const halfLifeHours = Number(options.halfLifeHours) || CONNECTION_LINK_HALF_LIFE_HOURS;
  const recencyHalfLifeDays = Number(options.recencyHalfLifeDays)
    || CONNECTION_RECENCY_HALF_LIFE_DAYS;
  const entries = validEntries(log).slice(-maxEntries);

  const rawEdges = new Map();
  const sourceTotals = new Map();
  const targetTotals = new Map();
  let totalWeight = 0;

  for (let index = 0; index < entries.length; index += 1) {
    const target = entries[index];

    for (let back = 1; back <= lookback; back += 1) {
      const source = entries[index - back];
      if (!source) break;
      if (source.taskId === target.taskId) continue;

      const gapHours = Math.max(0, target.completedAt - source.completedAt) / HOUR_MS;
      const ageDays = Math.max(0, now - target.completedAt) / DAY_MS;
      const gapDecay = Math.pow(0.5, gapHours / halfLifeHours);
      const recencyDecay = Math.pow(0.5, ageDays / recencyHalfLifeDays);
      const positionWeight = 1 / (1 + (back - 1) * 0.2);
      const weight = gapDecay * recencyDecay * positionWeight;
      if (weight <= 0.0001) continue;

      const key = `${source.taskId}\u0000${target.taskId}`;
      const item = rawEdges.get(key) || {
        fromTaskId: source.taskId,
        fromTaskName: source.taskName,
        toTaskId: target.taskId,
        toTaskName: target.taskName,
        count: 0,
        weight: 0,
        lastAt: 0
      };

      item.count += 1;
      item.weight += weight;
      item.lastAt = Math.max(item.lastAt, target.completedAt);
      item.fromTaskName = source.taskName || item.fromTaskName;
      item.toTaskName = target.taskName || item.toTaskName;

      rawEdges.set(key, item);
      sourceTotals.set(source.taskId, (sourceTotals.get(source.taskId) || 0) + weight);
      targetTotals.set(target.taskId, (targetTotals.get(target.taskId) || 0) + weight);
      totalWeight += weight;
    }
  }

  const edges = new Map();
  const bySource = new Map();
  const byTarget = new Map();

  for (const [key, item] of rawEdges) {
    const strength = edgeStrength(
      item.weight,
      sourceTotals.get(item.fromTaskId) || 0,
      targetTotals.get(item.toTaskId) || 0,
      totalWeight
    );

    if (strength <= 0) continue;

    const edge = {
      ...item,
      weight: round(item.weight),
      observations: Math.max(1, Math.round(item.weight)),
      strength,
      multiplier: getConnectionMultiplier(strength)
    };

    edges.set(key, edge);
    if (!bySource.has(edge.fromTaskId)) bySource.set(edge.fromTaskId, []);
    if (!byTarget.has(edge.toTaskId)) byTarget.set(edge.toTaskId, []);
    bySource.get(edge.fromTaskId).push(edge);
    byTarget.get(edge.toTaskId).push(edge);
  }

  for (const list of bySource.values()) {
    list.sort((a, b) => b.strength - a.strength || b.lastAt - a.lastAt);
  }
  for (const list of byTarget.values()) {
    list.sort((a, b) => b.strength - a.strength || b.lastAt - a.lastAt);
  }

  return {
    edges,
    bySource,
    byTarget,
    totalWeight: round(totalWeight)
  };
}

export function getConnectionMultiplier(activation) {
  const value = clamp(activation, 0, 1);
  return round(1 + CONNECTION_BOOST_MAX * value, 2);
}

export function decayConnectionActivation(
  activation,
  ageMs,
  halfLifeHours = CONNECTION_BOOST_HALF_LIFE_HOURS
) {
  const ageHours = Math.max(0, Number(ageMs) || 0) / HOUR_MS;
  const halfLife = Math.max(0.1, Number(halfLifeHours) || CONNECTION_BOOST_HALF_LIFE_HOURS);
  return clamp(activation, 0, 1) * Math.pow(0.5, ageHours / halfLife);
}

/**
 * Связи конкретной задачи для экрана «Связи»:
 * что обычно идёт после неё и после чего обычно идёт она.
 */
export function getConnectionsForTask(graph, taskId, options = {}) {
  const id = String(taskId);
  const max = Number(options.max) || CONNECTION_MAX_PER_TASK;
  const minStrength = Number.isFinite(Number(options.minStrength))
    ? Number(options.minStrength)
    : CONNECTION_MIN_STRENGTH;
  const targets = (graph.bySource.get(id) || [])
    .filter(edge => edge.strength >= minStrength)
    .slice(0, max);
  const sources = (graph.byTarget.get(id) || [])
    .filter(edge => edge.strength >= minStrength)
    .slice(0, max);

  return { targets, sources };
}

/**
 * Активация после выполнения задачи.
 * Прямые связи сильнее, связи через одну задачу — слабее.
 */
export function buildConnectionActivation(log, fromTaskId, options = {}) {
  const graph = options.graph || buildConnectionGraph(log, options);
  const id = String(fromTaskId);
  const secondOrderDecay = Number.isFinite(Number(options.secondOrderDecay))
    ? Number(options.secondOrderDecay)
    : CONNECTION_SECOND_ORDER_DECAY;
  const minActivation = Number.isFinite(Number(options.minActivation))
    ? Number(options.minActivation)
    : 0.02;
  const result = new Map();

  const register = (edge, activation, viaTaskName = '') => {
    if (!edge || edge.toTaskId === id || activation < minActivation) return;

    const current = result.get(edge.toTaskId);
    if (current && current.activation >= activation) return;

    result.set(edge.toTaskId, {
      taskId: edge.toTaskId,
      taskName: edge.toTaskName,
      activation: round(activation, 4),
      multiplier: getConnectionMultiplier(activation),
      direct: !viaTaskName,
      fromTaskId: id,
      fromTaskName: edge.fromTaskName,
      viaTaskId: viaTaskName ? edge.fromTaskId : null,
      viaTaskName: viaTaskName || '',
      count: edge.observations || edge.count || 1,
      observations: edge.observations || edge.count || 1,
      strength: edge.strength
    });
  };

  const direct = graph.bySource.get(id) || [];
  for (const edge of direct) {
    register(edge, edge.strength);
  }

  for (const edge of direct) {
    const nextEdges = graph.bySource.get(edge.toTaskId) || [];
    for (const next of nextEdges) {
      if (next.toTaskId === id) continue;
      const activation = edge.strength * next.strength * secondOrderDecay;
      register(next, activation, edge.toTaskName);
    }
  }

  return result;
}

/**
 * Быстрые переходы для карточки Тиндера: только задачи, которые сейчас
 * есть в колоде. Направление prev — «обычно идёт перед», next — «после».
 */
export function pickConnectionLinks(connections, availableIds, currentId, direction = 'next', limit = 2) {
  const available = new Set((availableIds || []).map(id => String(id)));
  const current = currentId ? String(currentId) : null;
  const list = direction === 'prev'
    ? (connections && connections.sources) || []
    : (connections && connections.targets) || [];
  const idKey = direction === 'prev' ? 'fromTaskId' : 'toTaskId';
  const nameKey = direction === 'prev' ? 'fromTaskName' : 'toTaskName';
  const result = [];
  const seen = new Set();

  for (const edge of list) {
    const taskId = String(edge[idKey] || '');
    if (!taskId || taskId === current) continue;
    if (!available.has(taskId)) continue;
    if (seen.has(taskId)) continue;

    seen.add(taskId);
    result.push({
      taskId,
      name: edge[nameKey] || 'Задача',
      multiplier: edge.multiplier,
      observations: edge.observations || edge.count || 1
    });

    if (result.length >= limit) break;
  }

  return result;
}

export function getConnectionTargets(log, fromTaskId, options = {}) {
  const graph = options.graph || buildConnectionGraph(log, options);
  return getConnectionsForTask(graph, fromTaskId, options).targets;
}

export function getConnectionSources(log, taskId, options = {}) {
  const graph = options.graph || buildConnectionGraph(log, options);
  return getConnectionsForTask(graph, taskId, options).sources;
}
