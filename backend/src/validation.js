const STATUSES = ['active', 'completed', 'on_hold'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  // Round-trip check rejects impossible dates such as 2026-02-31.
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function isNonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validateStatus(status) {
  if (!STATUSES.includes(status)) {
    return `status must be one of: ${STATUSES.join(', ')}`;
  }
  return null;
}

/**
 * Validates the body of POST /api/projects.
 * Returns { errors: string[], value } - value is only meaningful when errors is empty.
 */
function validateNewProject(body) {
  const errors = [];

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a JSON object'], value: null };
  }

  const { title, status, deadline, budget, spentAmount } = body;

  if (typeof title !== 'string' || title.trim().length === 0) {
    errors.push('title is required and must be a non-empty string');
  }

  const statusError = validateStatus(status);
  if (statusError) errors.push(statusError);

  // deadline is optional: undefined / null / "" all mean "no deadline".
  let normalisedDeadline = null;
  if (deadline !== undefined && deadline !== null && deadline !== '') {
    if (isRealIsoDate(deadline)) {
      normalisedDeadline = deadline;
    } else {
      errors.push('deadline must be a valid ISO date (YYYY-MM-DD) or null');
    }
  }

  if (!isNonNegativeNumber(budget)) {
    errors.push('budget is required and must be a number greater than or equal to 0');
  }

  if (!isNonNegativeNumber(spentAmount)) {
    errors.push('spentAmount is required and must be a number greater than or equal to 0');
  }

  return {
    errors,
    value: {
      title: typeof title === 'string' ? title.trim() : title,
      status,
      deadline: normalisedDeadline,
      budget,
      spentAmount,
    },
  };
}

module.exports = { STATUSES, validateStatus, validateNewProject, isRealIsoDate };
