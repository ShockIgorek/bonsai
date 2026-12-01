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

function renderCriterion(criterion, meta) {
  const source = meta && meta.source ? sourceLabel(meta.source) : '';
  const direction = `${criterion.directionLabel} — лучше`;
  const rawLabel = criterion.key === 'time'
    ? meta.durationLabel || criterion.raw.toFixed(1)
    : criterion.raw.toFixed(1);

  return `
    <div class="rating-criterion">
      <div class="rating-criterion-head">
        <span class="rating-criterion-name">${escapeHtml(criterion.label)}</span>
        <span class="rating-criterion-raw">${escapeHtml(rawLabel)}</span>
      </div>
      <div class="rating-bar" aria-hidden="true">
        <span class="rating-bar-fill" style="width:${Math.max(2, Math.min(100, criterion.raw * 10))}%;"></span>
      </div>
      <div class="rating-criterion-foot">
        <span>${escapeHtml(direction)}</span>
        <span>вес ${criterion.sharePercent}%${source ? ` · ${escapeHtml(source)}` : ''}</span>
      </div>
      <div class="rating-criterion-formula">
        ${criterion.direction > 0 ? '' : `10 − ${criterion.raw.toFixed(1)} = `}
        <strong>${criterion.directed.toFixed(2)}</strong>
        <span>× ${criterion.sharePercent}%</span>
        <span class="rating-equals">=</span>
        <strong>${formatContribution(criterion.contribution)}</strong>
      </div>
    </div>
  `;
}

function renderModifiers(rating, modifiers) {
  const rows = [];

  if (rating.cooldownMultiplier !== 1) {
    rows.push({
      label: 'Кулдаун',
      value: `× ${rating.cooldownMultiplier}`,
      note: modifiers.cooldownNote || 'задача ещё восстанавливается'
    });
  } else {
    rows.push({ label: 'Кулдаун', value: '× 1', note: 'не снижает приоритет' });
  }

  rows.push({
    label: 'Бонус восстановления',
    value: rating.bonusActive ? '× 1.25' : '× 1',
    note: rating.bonusActive ? 'действует после восстановления' : 'сейчас не действует'
  });

  rows.push({
    label: 'Таймер',
    value: rating.timerBoost > 0 ? `+ ${rating.timerBoost}` : '0',
    note: rating.timerBoost > 0
      ? 'поднимает в начало колоды'
      : 'таймер не запущен'
  });

  if (rating.quotaDone) {
    rows.push({
      label: 'Квота',
      value: 'в конец',
      note: 'квота на период закрыта'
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

function renderTimeSection(profile, summary, eqOptions) {
  if (!summary.hasData) {
    return `
      <div class="rating-empty">
        Пока нет точек времени. Выполни задачу или пройди калибровку — здесь появится кривая предпочтений.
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
        <span class="rating-time-note">совпадение ${summary.currentFit}%</span>
      </div>
      <div class="rating-time-item">
        <span class="rating-time-label">Лучшее время</span>
        <span class="rating-time-value">${summary.peakLabel}</span>
        <span class="rating-time-note">пик кривой ${summary.peakFit}%</span>
      </div>
      <div class="rating-time-item">
        <span class="rating-time-label">Точки</span>
        <span class="rating-time-value">${summary.actualCount} + ${summary.subjectiveCount}</span>
        <span class="rating-time-note">факт + субъективные</span>
      </div>
      <div class="rating-time-item">
        <span class="rating-time-label">Профиль</span>
        <span class="rating-time-value">${summary.useMoodOnly ? 'настроения' : 'общий'}</span>
        <span class="rating-time-note">${summary.useMoodOnly ? 'достаточно фактов настроения' : 'с усилением активного настроения'}</span>
      </div>
    </div>
  `;
}

/**
 * Разбор рейтинга: формула, источники, время суток и поправки колоды.
 * Чистая функция, чтобы её можно было проверять без DOM.
 */
export function renderRatingBreakdown(data) {
  const rating = data.rating;
  const summary = data.summary;
  const criteria = rating.criteria.map((criterion) => {
    const meta = data.criteriaMeta && data.criteriaMeta[criterion.key]
      ? data.criteriaMeta[criterion.key]
      : {};
    return renderCriterion(criterion, meta);
  }).join('');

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
          <div class="rating-hero-value">${rating.base.toFixed(1)}</div>
          <div class="rating-hero-copy">
            <div class="rating-hero-label">из 10 · базовый рейтинг</div>
            <div class="rating-hero-formula">
              ${rating.criteria.map(criterion => formatContribution(criterion.contribution)).join(' + ')}
              <span>= ${rating.baseExact.toFixed(2)}</span>
            </div>
            <div class="rating-hero-note">
              ${escapeHtml(data.moodName ? `Веса настроения «${data.moodName}»` : 'Текущие веса сортировки')}
            </div>
          </div>
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Из чего складывается</div>
          ${criteria}
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Время суток и эквалайзер</div>
          ${renderTimeSection(data.profile, summary, data.eqOptions || { interactive: true })}
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Поправки колоды</div>
          <div class="rating-modifiers">
            ${renderModifiers(rating, data.modifiers || {})}
          </div>
          <div class="rating-deck-result">
            <span>Итог для сортировки</span>
            <strong>${rating.deckScore.toFixed(2)}</strong>
          </div>
          <div class="rating-section-hint">
            Базовая цифра на карточке не включает кулдаун, бонус и таймер — они меняются каждую минуту.
          </div>
        </div>

        <div class="rating-section">
          <div class="rating-section-title">Полезное</div>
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
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  return close;
}
