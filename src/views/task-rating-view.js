import { renderTimeEq } from './time-eq.js';
import { sourceLabel } from '../logic/task-rating.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function formatContribution(value) {
  const number = Number(value) || 0;
  return number.toFixed(2);
}

const DIRECTION_HINTS = {
  importance: {
    '1': 'Важное поднимает место',
    '-1': 'Менее важное поднимает место'
  },
  time: {
    '1': 'Длинное поднимает место',
    '-1': 'Короткое поднимает место'
  },
  difficulty: {
    '1': 'Сложное поднимает место',
    '-1': 'Простое поднимает место'
  }
};

function directionHint(criterion) {
  const hints = DIRECTION_HINTS[criterion.key];
  if (!hints) return 'Выше — значит важнее для колоды';
  return hints[criterion.direction > 0 ? '1' : '-1'];
}

function renderCriterion(criterion, meta) {
  const source = meta && meta.source ? sourceLabel(meta.source) : '';
  const rawLabel = criterion.key === 'time'
    ? meta.durationLabel || criterion.raw.toFixed(1)
    : criterion.raw.toFixed(1);
  const hint = directionHint(criterion);

  return `
    <div class="rating-criterion">
      <div class="rating-criterion-head">
        <span class="rating-criterion-name">${escapeHtml(criterion.label)}</span>
        <span class="rating-criterion-raw">${escapeHtml(rawLabel)}</span>
      </div>
      <div class="rating-bar" aria-hidden="true">
        <span class="rating-bar-fill" style="width:${Math.max(2, Math.min(100, criterion.directed * 10))}%;"></span>
      </div>
      <div class="rating-criterion-foot">
        <span>${escapeHtml(hint)}</span>
        <span>вес ${criterion.sharePercent}%${source ? ` · ${escapeHtml(source)}` : ''}</span>
      </div>
      <div class="rating-criterion-formula">
        <span class="rating-formula-prefix">В рейтинг:</span>
        <strong>${criterion.directed.toFixed(1)}</strong>
        <span>× ${criterion.sharePercent}% =</span>
        <strong>${formatContribution(criterion.contribution)}</strong>
      </div>
    </div>
  `;
}

function queueState(rating, modifiers = {}) {
  if (rating.quotaDone) {
    return {
      label: 'в конце',
      note: 'План на период выполнен — карточка ждёт следующий период.'
    };
  }

  if (rating.timerBoost >= 2000) {
    return {
      label: 'в начале',
      note: 'Таймер идёт, поэтому задача стоит первой.'
    };
  }

  if (rating.timerBoost >= 1000) {
    return {
      label: 'в начале',
      note: 'Таймер на паузе, поэтому задача идёт сразу после активного таймера.'
    };
  }

  if (rating.recoveryMultiplier < 1) {
    return {
      label: 'ниже обычного',
      note: `Идёт восстановление: ×${rating.recoveryMultiplier.toFixed(2)}. Приоритет растёт постепенно.`
    };
  }

  if (rating.connectionMultiplier > 1) {
    const from = modifiers.connection && modifiers.connection.fromTaskName;
    return {
      label: 'выше обычного',
      note: from
        ? `После «${from}» сработала связь ×${rating.connectionMultiplier.toFixed(2)}.`
        : 'Сработала связь между задачами.'
    };
  }

  if (rating.bonusActive) {
    return {
      label: 'выше обычного',
      note: 'После восстановления действует бонус +25%.'
    };
  }

  if (rating.cooldownMultiplier < 1) {
    return {
      label: 'ниже обычного',
      note: 'Задача ещё восстанавливается, поэтому показывается реже.'
    };
  }

  return {
    label: 'обычное',
    note: 'Сейчас ничего не меняет порядок карточек.'
  };
}

function renderModifiers(rating, modifiers) {
  const rows = [];

  if (rating.cooldownMultiplier !== 1) {
    rows.push({
      label: 'Восстановление',
      value: `× ${rating.cooldownMultiplier}`,
      note: modifiers.cooldownNote || 'Пока задача восстанавливается, карточка идёт ниже.'
    });
  } else {
    rows.push({
      label: 'Восстановление',
      value: 'не мешает',
      note: 'Задача уже восстановилась.'
    });
  }

  rows.push({
    label: 'Бонус после восстановления',
    value: rating.bonusActive ? '+25%' : 'нет',
    note: rating.bonusActive
      ? 'Поднимает карточку выше обычного.'
      : 'Сейчас не действует.'
  });

  rows.push({
    label: 'Таймер',
    value: rating.timerBoost > 0 ? 'в начале' : 'нет',
    note: rating.timerBoost > 0
      ? 'Запущенный таймер поднимает задачу в начало колоды.'
      : 'Таймер не запущен.'
  });

  if (rating.recoveryMultiplier < 1) {
    const recovery = modifiers.recovery || {};
    rows.push({
      label: 'Восстановление',
      value: `× ${rating.recoveryMultiplier.toFixed(2)}`,
      note: recovery.recoveryMinutes
        ? `Примерно ${Math.round(recovery.recoveryMinutes)} мин до обычного приоритета.`
        : 'Приоритет растёт постепенно.'
    });
  }

  if (rating.connectionMultiplier > 1) {
    const connection = modifiers.connection || {};
    const via = connection.viaTaskName
      ? `через «${connection.viaTaskName}»`
      : (connection.fromTaskName ? `после «${connection.fromTaskName}»` : '');
    rows.push({
      label: 'Связь',
      value: `× ${rating.connectionMultiplier.toFixed(2)}`,
      note: via
        ? `Связь ${via}. Наблюдений: ${connection.count || 0}.`
        : 'Связь между задачами.'
    });
  }

  if (rating.quotaDone) {
    rows.push({
      label: 'План на период',
      value: 'выполнен',
      note: 'Карточка уходит в конец, пока не начнётся новый период.'
    });
  }

  return rows.map(row => `
    <div class="rating-modifier-row">
      <span class="rating-modifier-label">${escapeHtml(row.label)}</span>
      <span class="rating-modifier-value">${escapeHtml(row.value)}</span>
      <span class="rating-modifier-note">${escapeHtml(row.note)}</span>
    </div>
  `).join('');
}

function renderConnectionRow(edge, name, direction) {
  return `
    <div class="rating-connection-row">
      <span class="rating-connection-name">${escapeHtml(name)}</span>
      <span class="rating-connection-multiplier">× ${Number(edge.multiplier || 1).toFixed(2)}</span>
      <span class="rating-connection-count">${direction} · наблюдений: ${edge.observations || edge.count || 0}</span>
    </div>
  `;
}

function renderConnections(connections) {
  const targets = connections && Array.isArray(connections.targets) ? connections.targets : [];
  const sources = connections && Array.isArray(connections.sources) ? connections.sources : [];

  if (!targets.length && !sources.length) {
    return `
      <div class="rating-empty">
        Пока нет устойчивых связей. Они появятся, когда задачи начнут повторяться в одном порядке.
      </div>
    `;
  }

  return `
    ${targets.length ? `
      <div class="rating-connection-group">
        <div class="rating-connection-title">После этой задачи чаще идут</div>
        ${targets.map(edge => renderConnectionRow(edge, edge.toTaskName, 'следующая')).join('')}
      </div>
    ` : ''}
    ${sources.length ? `
      <div class="rating-connection-group">
        <div class="rating-connection-title">Эта задача чаще идёт после</div>
        ${sources.map(edge => renderConnectionRow(edge, edge.fromTaskName, 'предыдущая')).join('')}
      </div>
    ` : ''}
  `;
}

function renderTimeSection(profile, summary, eqOptions) {
  if (!summary.hasData) {
    return `
      <div class="rating-empty">
        Пока нет наблюдений за временем. Выполни задачу или пройди калибровку — здесь появится график удобного времени.
      </div>
    `;
  }

  return `
    <div class="rating-eq-chart">
      ${renderTimeEq(profile, eqOptions)}
    </div>
    <div class="rating-time-grid">
      <div class="rating-time-item">
        <span class="rating-time-label">Сейчас</span>
        <span class="rating-time-value">${summary.currentLabel}</span>
        <span class="rating-time-note">подходит на ${summary.currentFit}%</span>
      </div>
      <div class="rating-time-item">
        <span class="rating-time-label">Удобнее всего</span>
        <span class="rating-time-value">${summary.peakLabel}</span>
        <span class="rating-time-note">лучший момент дня</span>
      </div>
      <div class="rating-time-item">
        <span class="rating-time-label">Реальные выполнения</span>
        <span class="rating-time-value">${summary.actualCount}</span>
        <span class="rating-time-note">по ним строится график</span>
      </div>
      <div class="rating-time-item">
        <span class="rating-time-label">Предположения</span>
        <span class="rating-time-value">${summary.subjectiveCount}</span>
        <span class="rating-time-note">из калибровки времени</span>
      </div>
    </div>
    <div class="rating-section-hint">
      ${summary.useMoodOnly
        ? 'Учтены реальные выполнения именно для этого настроения.'
        : 'Учтены все реальные выполнения, а предположения активного настроения усилены.'}
    </div>
  `;
}

/**
 * Разбор рейтинга: формула, источники, удобное время и влияние на очередь.
 * Чистая функция, чтобы её можно было проверять без DOM.
 */
export function renderRatingBreakdown(data) {
  const rating = data.rating;
  const summary = data.summary;
  const displayRating = Number.isFinite(Number(data.displayRating))
    ? Number(data.displayRating)
    : rating.base;
  const hasRecovery = displayRating < rating.base - 0.05;
  const criteria = rating.criteria.map((criterion) => {
    const meta = data.criteriaMeta && data.criteriaMeta[criterion.key]
      ? data.criteriaMeta[criterion.key]
      : {};
    return renderCriterion(criterion, meta);
  }).join('');

  const formulaOrder = ['importance', 'time', 'difficulty'];
  const formulaCriteria = rating.criteria
    .slice()
    .sort((a, b) => formulaOrder.indexOf(a.key) - formulaOrder.indexOf(b.key));
  const formula = formulaCriteria.map(criterion => `
    <span class="rating-formula-part">
      <strong>${formatContribution(criterion.contribution)}</strong>
      ${escapeHtml(criterion.label.toLowerCase())}
    </span>
  `).join('<span class="rating-formula-plus"> + </span>');
  const queue = queueState(rating, data.modifiers || {});

  return `
    <div class="modal-card rating-modal-card">
      <div class="modal-header rating-modal-header">
        <div class="rating-modal-heading">
          <h2 class="modal-title">Почему такой рейтинг?</h2>
          <div class="rating-modal-task">${escapeHtml(data.taskName)}</div>
          <div class="rating-modal-path">${escapeHtml(data.taskPath || '')}</div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body rating-body">
        <div class="rating-hero">
          <div class="rating-hero-value">${displayRating.toFixed(2)}</div>
          <div class="rating-hero-copy">
            <div class="rating-hero-label">${hasRecovery ? 'из 10 · текущий рейтинг' : 'из 10 · общий рейтинг'}</div>
            <div class="rating-hero-formula">
              ${formula}
              <span class="rating-formula-equals">= ${rating.baseExact.toFixed(2)}</span>
            </div>
            <div class="rating-hero-note">
              ${hasRecovery
                ? `Базовый ${rating.base.toFixed(2)} · восстановление ×${Number(rating.recoveryMultiplier || 1).toFixed(2)}`
                : escapeHtml(data.moodName ? `Для настроения «${data.moodName}»` : 'Для текущего настроения')}
            </div>
          </div>
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Что повлияло на цифру</div>
          ${data.tempoSummary ? `
            <div class="rating-tempo-note">
              <strong>${escapeHtml(data.tempoSummary)}</strong>
              <span>Это не универсальное правило — приложение подстраивается под ваши выборы.</span>
              ${data.canResetTempo ? `
                <button class="rating-tempo-reset" type="button" data-action="reset-tempo">
                  Сбросить темп
                </button>
              ` : ''}
            </div>
          ` : ''}
          ${criteria}
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Когда лучше делать</div>
          ${renderTimeSection(data.profile, summary, data.eqOptions || { interactive: true, legend: true })}
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Связи</div>
          ${renderConnections(data.connections)}
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Что меняет порядок карточек</div>
          <div class="rating-modifiers">
            ${renderModifiers(rating, data.modifiers || {})}
          </div>
          <div class="rating-deck-result">
            <span>Положение в очереди</span>
            <strong>${escapeHtml(queue.label)}</strong>
          </div>
          <div class="rating-section-hint">${escapeHtml(queue.note)}</div>
          <div class="rating-section-hint">
            Цифра на карточке — базовая. Восстановление, бонус и таймер меняют только порядок карточек.
          </div>
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Дополнительно</div>
          <div class="rating-facts">
            ${data.facts.map(fact => `
              <div class="rating-fact">
                <span>${escapeHtml(fact.label)}</span>
                <strong>${escapeHtml(fact.value)}</strong>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn-save" type="button" data-action="close" style="padding: 8px 16px; font-size: 14px;">
          Понятно
        </button>
      </div>
    </div>
  `;
}

export function openTaskRatingModal(data) {
  const overlay = document.createElement('div');
  overlay.className = 'rating-modal-overlay';
  overlay.innerHTML = renderRatingBreakdown(data);
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', close);
  });

  overlay.querySelector('[data-action="reset-tempo"]')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!window.confirm('Сбросить личный темп? Приложение снова начнёт учиться по новым выборам.')) {
      return;
    }
    if (typeof data.onResetTempo === 'function') data.onResetTempo();
    close();
  });

  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  return close;
}
