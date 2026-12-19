(() => {
  'use strict';

  const API = '/api/projects';
  const STATUS_LABELS = { active: 'Active', completed: 'Completed', on_hold: 'On hold' };

  const $ = (id) => document.getElementById(id);
  const els = {
    toggleForm: $('toggle-form'),
    formSection: $('form-section'),
    form: $('project-form'),
    formError: $('form-error'),
    submitBtn: $('submit-btn'),
    cancelBtn: $('cancel-btn'),
    filter: $('status-filter'),
    listState: $('list-state'),
    table: $('projects-table'),
    body: $('projects-body'),
  };

  const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

  // ---------- Pure helpers ----------

  /** Today's calendar date in the user's local timezone as YYYY-MM-DD. */
  function todayLocalIso() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  }

  /**
   * Overdue = has a valid deadline, deadline date is before today, and project isn't completed.
   * Dates are compared as plain YYYY-MM-DD strings (no time or timezone involved),
   * so a project due today is NOT overdue. A null/invalid deadline is never overdue.
   */
  function isOverdue(project) {
    if (project.status === 'completed') return false;
    if (typeof project.deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(project.deadline)) return false;
    return project.deadline < todayLocalIso();
  }

  /** Over budget only when spent is strictly greater than budget. */
  function isOverBudget(project) {
    return project.spentAmount > project.budget;
  }

  function isAtBudgetLimit(project) {
    return project.spentAmount === project.budget;
  }

  function formatDeadline(deadline) {
    if (!deadline) return null;
    const [y, m, d] = deadline.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v);
    });
    children.forEach((c) => c && node.append(c));
    return node;
  }

  function badge(text, cls) {
    return el('span', { className: `badge ${cls}`, text });
  }

  // ---------- API ----------

  async function request(url, options) {
    let res;
    try {
      res = await fetch(url, options);
    } catch {
      throw new Error('Cannot reach the server. Is the backend running?');
    }
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.errors = (data && data.errors) || [err.message];
      throw err;
    }
    return data;
  }

  // ---------- Rendering ----------

  function showState(kind, message, retry) {
    els.listState.replaceChildren();
    els.table.hidden = true;
    if (!kind) return;

    if (kind === 'loading') {
      els.listState.append(el('div', { className: 'state-box' }, el('div', { className: 'spinner' }), el('div', { text: 'Loading projects…' })));
    } else if (kind === 'error') {
      const box = el('div', { className: 'state-box error', role: 'alert' }, el('div', { text: message }));
      const btn = el('button', { className: 'btn', type: 'button', text: 'Retry' });
      btn.addEventListener('click', retry);
      box.append(btn);
      els.listState.append(box);
    } else if (kind === 'empty') {
      els.listState.append(el('div', { className: 'state-box', text: message }));
    }
  }

  function renderRow(project) {
    const overdue = isOverdue(project);
    const overBudget = isOverBudget(project);
    const atLimit = isAtBudgetLimit(project);

    const tr = el('tr', { className: [overdue ? 'overdue' : '', overBudget ? 'over-budget' : ''].join(' ').trim() });

    tr.append(el('td', { text: project.title }));

    // Status (editable via PATCH)
    const select = el('select', { className: `status-select ${project.status}`, 'aria-label': `Status for ${project.title}` });
    Object.entries(STATUS_LABELS).forEach(([value, label]) => {
      const opt = el('option', { value, text: label });
      if (value === project.status) opt.selected = true;
      select.append(opt);
    });
    const rowError = el('div', { className: 'row-error', hidden: '' });
    select.addEventListener('change', async () => {
      select.disabled = true;
      rowError.hidden = true;
      try {
        await request(`${API}/${project.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: select.value }),
        });
        await loadProjects();
      } catch (err) {
        select.value = project.status;
        rowError.textContent = err.message;
        rowError.hidden = false;
        select.disabled = false;
      }
    });
    tr.append(el('td', {}, select, rowError));

    const deleteBtn = el('button', {
      className: 'btn btn-delete',
      type: 'button',
      text: 'Delete',
      'aria-label': `Delete ${project.title}`,
    });
    deleteBtn.addEventListener('click', async () => {
      if (!window.confirm(`Delete "${project.title}"?`)) return;
      deleteBtn.disabled = true;
      rowError.hidden = true;
      try {
        await request(`${API}/${project.id}`, { method: 'DELETE' });
        await loadProjects();
      } catch (err) {
        rowError.textContent = err.message;
        rowError.hidden = false;
        deleteBtn.disabled = false;
      }
    });
    tr.children[1].append(deleteBtn);

    // Deadline
    const deadlineCell = el('td');
    const formatted = formatDeadline(project.deadline);
    if (formatted) deadlineCell.append(document.createTextNode(formatted));
    else deadlineCell.append(el('span', { className: 'muted', text: 'No deadline' }));
    if (overdue) deadlineCell.append(badge('⚠ Overdue', 'badge-overdue'));
    tr.append(deadlineCell);

    // Budget & spent
    tr.append(el('td', { className: 'num', text: inr.format(project.budget) }));
    const spentCell = el('td', { className: 'num spent', text: inr.format(project.spentAmount) });
    if (overBudget) spentCell.append(badge('Over budget', 'badge-over-budget'));
    else if (atLimit) spentCell.append(badge('At limit', 'badge-at-limit'));
    tr.append(spentCell);

    return tr;
  }

  function renderProjects(projects) {
    els.body.replaceChildren(...projects.map(renderRow));
    els.table.hidden = false;
    els.listState.replaceChildren();
  }

  // ---------- Data loading ----------

  let loadCounter = 0;

  async function loadProjects() {
    const token = ++loadCounter; // ignore out-of-order responses when the filter changes quickly
    const status = els.filter.value;
    showState('loading');
    try {
      const url = status ? `${API}?status=${encodeURIComponent(status)}` : API;
      const projects = await request(url);
      if (token !== loadCounter) return;

      if (projects.length === 0) {
        const msg = status
          ? `No ${STATUS_LABELS[status].toLowerCase()} projects found.`
          : 'No projects yet. Add your first project to get started.';
        showState('empty', msg);
      } else {
        renderProjects(projects);
      }
    } catch (err) {
      if (token !== loadCounter) return;
      showState('error', err.message, loadProjects);
    }
  }

  // ---------- Form ----------

  function setFormOpen(open) {
    els.formSection.hidden = !open;
    els.toggleForm.setAttribute('aria-expanded', String(open));
    if (open) $('title').focus();
  }

  function showFormErrors(errors) {
    els.formError.replaceChildren();
    if (errors.length === 1) {
      els.formError.textContent = errors[0];
    } else {
      els.formError.append(el('div', { text: 'Please fix the following:' }), el('ul', {}, ...errors.map((e) => el('li', { text: e }))));
    }
    els.formError.hidden = false;
  }

  /** Builds the payload exactly as typed; the SERVER is the source of truth for validation. */
  function readForm() {
    const fd = new FormData(els.form);
    const num = (v) => (v === '' ? null : Number(v));
    return {
      title: fd.get('title'),
      status: fd.get('status'),
      deadline: fd.get('deadline') || null,
      budget: num(fd.get('budget')),
      spentAmount: num(fd.get('spentAmount')),
    };
  }

  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.formError.hidden = true;
    els.submitBtn.disabled = true;
    els.submitBtn.textContent = 'Saving…';
    try {
      await request(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(readForm()),
      });
      els.form.reset();
      setFormOpen(false);
      await loadProjects();
    } catch (err) {
      showFormErrors(err.errors || [err.message]);
    } finally {
      els.submitBtn.disabled = false;
      els.submitBtn.textContent = 'Create project';
    }
  });

  els.toggleForm.addEventListener('click', () => setFormOpen(els.formSection.hidden));
  els.cancelBtn.addEventListener('click', () => { els.formError.hidden = true; setFormOpen(false); });
  els.filter.addEventListener('change', loadProjects);

  loadProjects();
})();
