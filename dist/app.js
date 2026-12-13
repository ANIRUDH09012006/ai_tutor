import { renderAnswer } from '/_tutor/format.mjs';
import { bindSplitter, normalizeLayout, normalizeMode, sourceUrl, installDictation } from './learn-ui.mjs';

(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const key = 'veritas-tutor-notebooks-v1';
  function read(storageKey, fallback) {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  const samples = [
    { id: 'calculus', title: 'Calculus foundations', topics: 6, status: 'Active', theoryDone: 2, practiceDone: 4, mastery: 1, ...read('veritas-tutor-demo-v1', {}) },
    { id: 'chemistry', title: 'Organic chemistry', topics: 8, status: 'Ready' },
    { id: 'cloud', title: 'Cloud certification', topics: 12, status: 'Draft' },
  ];
  const notebooks = read(key, samples);
  const pending = new Map();
  const materialCache = new Map();
  const layoutKey = 'learn-workspace-layout-v1';
  let layout = normalizeLayout(read(layoutKey, {}));
  function applyLayout() {
    $('#splitWorkspace').style.setProperty('--main-ratio', layout.main + '%');
    $('#rightWorkspace').style.setProperty('--pdf-ratio', layout.pdf + '%');
    $('#columnSplitter').setAttribute('aria-valuenow', String(layout.main));
    $('#rowSplitter').setAttribute('aria-valuenow', String(layout.pdf));
    localStorage.setItem(layoutKey, JSON.stringify(layout));
  }
  bindSplitter($('#columnSplitter'), $('#splitWorkspace'), 'x', 30, 75, () => layout.main, value => { layout.main = value; applyLayout(); });
  bindSplitter($('#rowSplitter'), $('#rightWorkspace'), 'y', 25, 75, () => layout.pdf, value => { layout.pdf = value; applyLayout(); });
  $('#resetLayout').onclick = () => { layout = normalizeLayout({}); applyLayout(); };
  applyLayout();
  const themeKey = 'veritas-tutor-theme';
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('meta[name="theme-color"]').content = theme === 'dark' ? '#142b3d' : '#17364c';
    const button = $('#themeButton');
    button.textContent = theme === 'dark' ? '☀' : '☾';
    button.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    button.setAttribute('aria-label', button.title);
  }
  applyTheme(read(themeKey, 'dark') === 'light' ? 'light' : 'dark');
  $('#themeButton').onclick = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(themeKey, JSON.stringify(theme));
    applyTheme(theme);
  };
  const panes = {
    main: { log: $('#mainMessages'), input: $('#mainInput'), send: $('#mainSend') },
    side: { log: $('#sideMessages'), input: $('#sideInput'), send: $('#sideSend') },
  };
  for (const pane of Object.values(panes)) {
    pane.sample = [...pane.log.childNodes].map((node) => node.cloneNode(true));
  }

  let active;
  const save = () => localStorage.setItem(key, JSON.stringify(notebooks));
  let sourceShown = null;
  function syncSource() {
    const pane = $('#pdfPane'), content = $('#pdfContent'), right = $('#rightWorkspace');
    const page = active?.planSaved ? currentPage(active) : null;
    const file = page && (materialCache.get(active.id) || []).find(f => f.id === page.materialId);
    const visual = file?.visualStored ? {materialId:file.id, type:file.type, page:page.page, label:page.label} : null;
    const url = visual && sourceUrl(active.id, visual);
    const open = Boolean(url && active?.pdfOpen !== false);
    $('#pdfToggle').disabled = !url;
    $('#pdfToggle').textContent = open ? 'Hide PDF' : 'Show PDF';
    $('#pdfToggle').setAttribute('aria-expanded', String(open));
    pane.hidden = !open;
    $('#rowSplitter').hidden = !open;
    right.classList.toggle('source-opened', open);
    if (!url) {
      if (sourceShown) content.replaceChildren();
      sourceShown = null;
      $('#pdfExternal').removeAttribute('href');
      return;
    }
    $('#pdfPageTitle').textContent = visual.label;
    $('#pdfExternal').href = url;
    if (open && sourceShown !== url) {
      const frame = document.createElement(visual.type === 'pdf' ? 'iframe' : 'img');
      frame.title = visual.label;
      if (visual.type !== 'pdf') frame.alt = visual.label;
      frame.src = url;
      content.replaceChildren(frame);
      sourceShown = url;
    }
  }
  function toggleSource() {
    if (!active || $('#pdfToggle').disabled) return;
    active.pdfOpen = $('#pdfPane').hidden; save(); syncSource();
  }
  $('#pdfToggle').onclick = toggleSource;
  $('#pdfClose').onclick = toggleSource;
  const lessonPages = (book) => (materialCache.get(book.id) || []).flatMap((file) =>
    (file.pageNumbers || Array.from({ length: file.pages }, (_, index) => index + 1))
      .map((page) => ({ materialId: file.id, page, label: `${file.name} · p. ${page}`,
        unreadable: !file.visualStored && file.unreadablePages?.includes(page) })));
  const currentPage = (book) => lessonPages(book)[book.pageIndex ?? 0] ||
    (book.id === 'calculus' && !(materialCache.get(book.id) || []).length ? { materialId: 'sample', page: 4, label: 'Lecture 02 · p. 4' } : undefined);
  const currentTopic = (book) => book.planSaved ? book.plan?.topics[book.topicIndex ?? 0] : undefined;
  const courseHeading = (book) => book.planSaved
    ? currentPage(book) ? `${currentTopic(book)?.title || 'Study material'} · ${currentPage(book).label}` : 'Course complete'
    : 'Course setup';
  const progress = (book) => book.topics
    ? Math.round(50 * ((book.theoryDone ?? 0) / book.topics + (book.practiceDone ?? 0) / (book.topics * 3)))
    : 0;

  function renderLibrary() {
    const grid = $('#notebookGrid');
    grid.replaceChildren();
    for (const book of notebooks) {
      const card = document.createElement('button');
      card.className = 'notebook-card';
      const title = document.createElement('strong');
      title.textContent = book.title;
      const details = document.createElement('small');
      details.textContent = `${book.topics} ${book.topics === 1 ? 'topic' : 'topics'} · ${progress(book) === 100 ? 'Completed' : book.status} · ${progress(book)}%`;
      const track = document.createElement('span');
      track.className = 'progress-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'progress-fill';
      fill.style.display = 'block';
      fill.style.width = `${progress(book)}%`;
      track.append(fill);
      card.append(title, details, track);
      card.onclick = () => navigate(book.id);
      grid.append(card);
    }
    if (!notebooks.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No notebooks yet. Create one to add your study material.';
      grid.append(empty);
    }
  }

  async function loadMaterials(book) {
    const response = await fetch(`./api/notebooks/${encodeURIComponent(book.id)}/materials`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load materials.');
    materialCache.set(book.id, data.materials);
    if (active === book) { renderMaterials(); renderMainIntro(); renderProgress(); }
  }

  function renderMainIntro() {
    if (!active) return;
    const log = panes.main.log;
    const oldScroll = log.scrollTop;
    $('#topicTitle').textContent = courseHeading(active);
    $('#sourceActions').hidden = true;
    $('#plannerButton').hidden = !active.plan;
    $('#plannerButton').textContent = active.plan ? 'Review plan' : '';
    $('#makePlanButton').textContent = active.plan ? 'Review study plan' : 'Make study plan';
    $('#makePlanButton').disabled = false;
    log.replaceChildren();
    (active.messages?.main || []).forEach((message) => showMessage('main', message));
    log.scrollTop = oldScroll;
    updatePending('main');
    renderLessonControls();
    syncSource();
  }

  function renderMaterials() {
    const items = materialCache.get(active.id) || [];
    $('#materialCount').textContent = items.length;
    const list = $('#materialsList');
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p'); empty.textContent = 'No uploads yet.'; list.append(empty);
    }
    for (const item of items) {
      const row = document.createElement('div'); row.className = 'material-row';
      const label = document.createElement('span'); label.textContent = `${item.name} · ${item.pages} ${item.pages === 1 ? 'page' : 'pages'}${item.type === 'pdf' && !item.visualStored ? ' · re-upload to show original pages' : ''}`;
      const remove = document.createElement('button'); remove.className = 'danger-button'; remove.textContent = 'Remove';
      remove.onclick = async () => {
        if (!confirm(`Remove ${item.name} from this notebook?`)) return;
        const response = await fetch(`./api/notebooks/${encodeURIComponent(active.id)}/materials`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ materialId: item.id }) });
        if (!response.ok) { $('#uploadStatus').textContent = 'Could not remove this material.'; return; }
        await loadMaterials(active);
      };
      row.append(label, remove); list.append(row);
    }
    renderNotesPane();
  }

  function renderNotesPane() {
    if (!active) return;
    const items = materialCache.get(active.id) || [];
    const content = $('#notesContent'); content.replaceChildren();
    if (!items.length) { const empty = document.createElement('p'); empty.textContent = 'No notes yet. Add material to this notebook.'; content.append(empty); return; }
    for (const item of items) {
      const button = document.createElement('button'); button.className = 'note-entry'; button.textContent = `${item.name} · ${item.pages} page(s)`;
      button.onclick = async () => {
        content.replaceChildren();
        const loading = document.createElement('p'); loading.textContent = 'Opening notes…'; content.append(loading);
        try {
          const response = await fetch(`./api/notebooks/${encodeURIComponent(active.id)}/materials?materialId=${encodeURIComponent(item.id)}`);
          const data = await response.json(); if (!response.ok) throw new Error(data.error);
          content.replaceChildren();
          const back = document.createElement('button'); back.className = 'secondary-button'; back.textContent = '← All notes'; back.onclick = renderNotesPane; content.append(back);
          const title = document.createElement('h3'); title.textContent = item.name; content.append(title);
          for (const page of data.material.pages) {
            const heading = document.createElement('h4'); heading.textContent = `Page ${page.page}`;
            const text = document.createElement('p'); text.className = 'note-text'; text.textContent = page.text;
            content.append(heading, text);
          }
        } catch (error) { loading.textContent = error.message || 'Could not open notes.'; }
      };
      content.append(button);
    }
  }

  function setNotesPane(open) {
    $('#sideChatPane').hidden = open;
    $('#notesPane').hidden = !open;
    $('#notesPaneButton').setAttribute('aria-pressed', String(open));
    if (open) renderNotesPane();
  }

  function renderProgress() {
    $('#overallProgress').textContent = `${progress(active)}%`;
    $('#progressFill').style.width = `${progress(active)}%`;
    $('#theoryCount').textContent = `${active.theoryDone ?? 0}/${active.topics}`;
    $('#practiceCount').textContent = `${active.practiceDone ?? 0}/${active.topics * 3}`;
    $('#masteryCount').textContent = active.mastery ?? 0;
    const pageCount = lessonPages(active).length;
    $('#progressStatus').textContent = active.planSaved && pageCount
      ? `Page ${Math.min((active.pageIndex ?? 0) + 1, pageCount)} of ${pageCount}${active.checkpoint === 'stop' ? ' · saved' : ''}`
      : active.status;
  }

  function renderMode() {
    for (const button of $$('[data-mode]')) {
      const selected = button.dataset.mode === (active.mode ?? 'material');
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', selected);
    }
  }

  function showMessage(target, message) {
    const wrapper = document.createElement('div');
    wrapper.className = `message ${message.kind}`;
    const avatar = document.createElement('div');
    avatar.className = target === 'side' ? 'message-avatar side-avatar' : 'message-avatar';
    avatar.textContent = message.kind === 'learner' ? 'You' : target === 'side' ? '✦' : 'L';
    const body = document.createElement('div');
    body.className = 'message-body';
    const text = document.createElement('div');
    if (message.kind === 'tutor') {
      text.className = 'vt-formatted';
      text.append(renderAnswer(document, String(message.text || '')));
    } else {
      text.className = 'plain-message';
      text.textContent = message.text;
    }
    body.append(text);
    if (message.visual?.materialId) {
      const url = sourceUrl(active.id, message.visual);
      if (url) {
        const link = document.createElement('a');
        link.className = 'source-reference';
        link.href = url; link.target = '_blank'; link.rel = 'noopener';
        link.textContent = 'Source · ' + message.visual.label;
        body.append(link);
      }
    }
    if (message.outside || message.evidence) {
      const citation = document.createElement('div');
      citation.className = 'evidence';
      citation.textContent = message.outside ? 'Beyond your material · model background knowledge' : message.evidence.label;
      if (message.evidence) {
        const quote = document.createElement('q');
        quote.textContent = message.evidence.quote;
        citation.append(quote);
      }
      body.append(citation);
    }
    wrapper.append(avatar, body);
    panes[target].log.append(wrapper);
  }

  function appendMessage(book, target, message) {
    const log = panes[target].log;
    const history = (book.messages ??= {});
    (history[target] ??= []).push(message);
    if (active === book) {
      showMessage(target, message);
      log.scrollTop = log.scrollHeight;
    }
    save();
  }

  function updatePending(target) {
    const { log, send } = panes[target];
    log.querySelector('.chat-status')?.remove();
    const busy = pending.has(`${active.id}/${target}`);
    send.disabled = busy;
    if (busy) {
      const status = document.createElement('p');
      status.className = 'chat-status';
      status.setAttribute('role', 'status');
      status.textContent = 'Gemini is preparing a reply…';
      log.append(status);
      log.scrollTop = log.scrollHeight;
    }
  }

  function renderRoute(focus = false) {
    if (active) {
      active.scroll = Object.fromEntries(Object.entries(panes).map(([name, pane]) => [name, pane.log.scrollTop]));
      save();
    }
    active = notebooks.find((book) => location.hash === `#notebook/${book.id}`);
    document.body.classList.toggle('notebook-open', Boolean(active));
    $('#library').hidden = Boolean(active);
    $('#notebookWorkspace').hidden = !active;
    if (!active) {
      syncSource();
      document.body.classList.remove('focus-mode');
      renderLibrary();
      if (focus) $('#libraryTitle').focus({ preventScroll: true });
      return;
    }

    setNotesPane(false);

    $('#notebookTitle').textContent = active.title;
    $('#topicTitle').textContent = courseHeading(active);
    $('#sourceActions').hidden = true;
    $('#plannerButton').hidden = !active.plan;
    $('#plannerButton').textContent = active.plan ? 'Review plan' : '';
    $('#makePlanButton').textContent = active.plan ? 'Review study plan' : 'Make study plan';
    $('#paceSelect').value = normalizeMode(active.pace);
    $('#languageSelect').value = active.language ?? 'en';
    renderProgress();
    renderMode();
    for (const [target, pane] of Object.entries(panes)) {
      pane.log.replaceChildren();
      if (target === 'side') showMessage(target, { kind: 'tutor', text: 'Use this space for follow-up questions.' });
      pane.input.value = active.drafts?.[target] ?? '';
      const messages = active.messages?.[target] ?? [];
      messages.forEach((message) => showMessage(target, message));
      pane.log.scrollTop = active.scroll?.[target] ?? (messages.length ? pane.log.scrollHeight : 0);
      updatePending(target);
    }
    renderLessonControls();
    renderMaterials();
    syncSource();
    loadMaterials(active).catch(() => { if (active) $('#uploadStatus').textContent = 'Could not load materials from the local server.'; });
    if (focus) $('#notebookTitle').focus({ preventScroll: true });
  }

  function navigate(id) {
    history.pushState(null, '', id ? `#notebook/${id}` : location.pathname + location.search);
    renderRoute(true);
  }

  $('#backToLibrary').onclick = () => navigate();
  $('#materialsButton').onclick = () => { $('#uploadStatus').textContent = ''; $('#materialsDialog').showModal(); loadMaterials(active).catch((error) => { $('#uploadStatus').textContent = error.message; }); };
  $('#notesPaneButton').onclick = () => setNotesPane($('#notesPane').hidden);
  $('#closeNotesPane').onclick = () => setNotesPane(false);
  $('#addNotesFromPane').onclick = () => $('#materialsButton').click();
  $('#importWebsite').onclick = async () => {
    const address = $('#websiteUrl').value.trim(); if (!address) return;
    $('#uploadStatus').textContent = 'Importing website…';
    try {
      const response = await fetch(`./api/notebooks/${encodeURIComponent(active.id)}/materials`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: address.slice(0, 160), type: 'url', content: address }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      $('#uploadStatus').textContent = 'Website is ready. Ask the main tutor about it.'; $('#websiteUrl').value = ''; await loadMaterials(active);
    } catch (error) { $('#uploadStatus').textContent = error.message; }
  };
  $('#deleteNotebook').onclick = async () => {
    const book = active;
    if (!confirm(`Delete “${book.title}” and all its uploaded materials and chats? This cannot be undone.`)) return;
    const response = await fetch(`./api/notebooks/${encodeURIComponent(book.id)}`, { method: 'DELETE' });
    if (!response.ok) { alert('Could not delete the notebook. Try again.'); return; }
    notebooks.splice(notebooks.indexOf(book), 1);
    materialCache.delete(book.id);
    save(); navigate();
  };
  $('#materialFiles').onchange = async (event) => {
    const book = active;
    const input = event.target;
    const files = [...input.files];
    input.disabled = true;
    for (const file of files) {
      const type = file.name.toLowerCase().split('.').pop();
      if (!['pdf', 'docx', 'png', 'jpg', 'jpeg', 'webp', 'md', 'txt'].includes(type)) { $('#uploadStatus').textContent = `${file.name}: Unsupported file type.`; continue; }
      if (file.size > (['txt', 'md'].includes(type) ? 500_000 : 8_000_000)) { $('#uploadStatus').textContent = `${file.name}: File is too large.`; continue; }
      $('#uploadStatus').textContent = `Reading ${file.name}…`;
      try {
        const content = !['txt', 'md'].includes(type) ? await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); }) : await file.text();
        const response = await fetch(`./api/notebooks/${encodeURIComponent(book.id)}/materials`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, type, content }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Upload failed.');
        $('#uploadStatus').textContent = `${file.name} is ready. Ask the main tutor about it.`;
        await loadMaterials(book);
      } catch (error) { $('#uploadStatus').textContent = `${file.name}: ${error.message}`; }
    }
    input.value = ''; input.disabled = false;
  };
  window.addEventListener('popstate', () => renderRoute(true));
  window.addEventListener('pagehide', () => {
    if (!active) return;
    active.scroll = Object.fromEntries(Object.entries(panes).map(([name, pane]) => [name, pane.log.scrollTop]));
    save();
  });
  $('#newNotebook').onclick = () => $('#newNotebookDialog').showModal();
  $('#createNotebook').onclick = () => {
    const title = $('#newNotebookName').value.trim() || 'New study notebook';
    const book = { id: crypto.randomUUID(), title, goal: $('#newNotebookGoal').value.trim(), topics: 0, status: 'Draft' };
    notebooks.push(book);
    save();
    $('#newNotebookDialog').close();
    $('#newNotebookName').value = '';
    $('#newNotebookGoal').value = '';
    navigate(book.id);
  };
  for (const button of $$('[data-close]')) {
    button.onclick = () => $('#' + button.dataset.close).close();
  }
  $('#plannerButton').onclick = () => { renderPlanDialog(); $('#planDialog').showModal(); };
  $('#makePlanButton').onclick = async () => {
    if (!active) return;
    if (active.plan) { renderPlanDialog(); $('#planDialog').showModal(); return; }
    const button = $('#makePlanButton');
    button.disabled = true; button.textContent = 'Preparing…';
    try {
      const response = await fetch('./api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notebookId: active.id, language: active.language || 'en', goal: active.goal || '' }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create a plan.');
      active.plan = data.plan; active.planSaved = false; save();
      renderPlanDialog(); $('#planDialog').showModal();
      renderMainIntro();
    } catch (error) { alert(error.message); }
    finally { button.disabled = false; button.textContent = active?.plan ? 'Review study plan' : 'Make study plan'; }
  };
  $('#savePlanButton').onclick = () => {
    if (!active?.plan) return;
    active.planSaved = true; active.topics = active.plan.topics.length;
    Object.assign(active, { topicIndex: 0, pageIndex: 0, theoryDone: 0, practiceDone: 0, mastery: 0, status: 'Plan saved' });
    save(); renderProgress(); renderPlanDialog(); renderMainIntro(); $('#planDialog').close();
  };
  function renderPlanDialog() {
    const roadmap = $('#roadmap'); roadmap.replaceChildren();
    const plan = active?.plan;
    $('#planStatus').textContent = active?.planSaved ? 'Plan saved · teaching can begin.' : plan ? 'Review and save to begin teaching.' : 'No plan yet.';
    $('#savePlanButton').hidden = !plan || active?.planSaved;
    if (!plan) return;
    $('#planIntro').textContent = plan.summary || 'Proposed sequence based on your uploaded material.';
    plan.topics.forEach((topic, index) => {
      const row = document.createElement('div'); row.className = 'roadmap-item';
      const number = document.createElement('span'); number.textContent = String(index + 1).padStart(2, '0');
      const description = document.createElement('div');
      const title = document.createElement('strong'); title.textContent = topic.title;
      const detail = document.createElement('small'); detail.textContent = topic.description;
      description.append(title, detail); row.append(number, description); roadmap.append(row);
    });
  }
  $('#sourceButton').onclick = () => $('#sourceDialog').showModal();
  $('#paceSelect').onchange = (event) => { active.pace = event.target.value; save(); };
  $('#languageSelect').onchange = (event) => { active.language = event.target.value; save(); };
  for (const button of $$('[data-mode]')) {
    button.onclick = () => { active.mode = button.dataset.mode; renderMode(); save(); };
  }

  function renderLessonControls() {
    panes.main.log.querySelector('.checkpoint')?.remove();
    if (!active.planSaved || !currentPage(active) || pending.has(`${active.id}/main`)) return;
    if (currentPage(active).unreadable) {
      const notice = document.createElement('div');
      notice.className = 'checkpoint';
      const message = document.createElement('p');
      message.textContent = `${currentPage(active).label} has no readable text or stored visual. Re-upload the PDF to recover this page.`;
      const skip = document.createElement('button');
      skip.className = 'checkpoint-button stop';
      skip.dataset.action = 'stop';
      skip.textContent = 'Skip this page for now';
      notice.append(message, skip);
      panes.main.log.append(notice);
      return;
    }
    const index = active.pageIndex ?? 0;
    if (!active.messages?.main?.some((message) => message.lesson && message.pageIndex === index)) return;
    const template = panes.main.sample.find((node) => node.id === 'checkpoint');
    if (template) {
      const control = template.cloneNode(true);
      control.querySelector('.checkpoint-question strong').textContent = 'Do you understand this page?';
      control.querySelector('.checkpoint-question small').textContent = 'Your progress is saved. The next page starts only if you choose it.';
      control.querySelector('[data-action="next"]').textContent = 'Yes, next page';
      panes.main.log.append(control);
    }
  }

  panes.main.log.addEventListener('click', (event) => {
    if (event.target.closest('.cite-button')) $('#sourceDialog').showModal();
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action } = button.dataset;
    if (action !== 'again') {
      active.pageIndex = (active.pageIndex ?? 0) + 1;
      const next = currentPage(active);
      const planPosition = active.plan?.topics.findIndex((topic) => topic.source === next?.label);
      if (planPosition >= 0) active.topicIndex = planPosition;
      active.theoryDone = Math.min(active.topics, Math.round(active.topics * active.pageIndex / Math.max(lessonPages(active).length, 1)));
    }
    active.checkpoint = action;
    renderProgress();
    save();
    renderMainIntro();
    if (action === 'stop') return;
    if (action === 'next' && !currentPage(active)) return;
    sendMessage('main', action === 'again' ? 'Explain this page again more clearly and in detail.' : 'Teach the next page in my notes.');
  });

  for (const [target, pane] of Object.entries(panes)) {
    pane.input.oninput = () => { if (!active) return; (active.drafts ??= {})[target] = pane.input.value; save(); };
    installDictation(window, $('#'+target+'Mic'), pane.input, () => active?.language || 'en', $('#voiceStatus'));
    pane.send.onclick = () => sendMessage(target);
    pane.input.onkeydown = (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        pane.send.click();
      }
    };
  }

  async function sendMessage(target, instruction) {
      const pane = panes[target];
      const book = active;
      const value = instruction ?? pane.input.value.trim();
      const requestId = `${book.id}/${target}`;
      if (!value || pending.has(requestId)) return;
      const mode = target === 'main' ? 'material' : book.mode ?? 'material';
      const history = (book.messages?.[target] ?? [])
        .filter((message) => ['learner', 'tutor'].includes(message.kind) && message.mode === mode)
        .slice(-12).map((message) => ({ role: message.kind, text: message.text.slice(0, 1800) }));
      if (!instruction) {
        pane.input.value = '';
        (book.drafts ??= {})[target] = '';
      }
      pending.set(requestId, true);
      appendMessage(book, target, { text: value, kind: 'learner', mode });
      updatePending(target);
      if (target === 'main') renderLessonControls();
      let reply;
      try {
        const response = await fetch('./api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ notebookId: book.id, target, mode, language: book.language ?? 'en', pace: normalizeMode(book.pace), message: value, history, plan: target === 'main' && book.planSaved ? book.plan.topics : [], topicIndex: book.topicIndex ?? 0, currentPage: target === 'main' && book.planSaved ? currentPage(book) : null }),
        });
        const data = await response.json();
      if (!response.ok || typeof data.answer !== 'string') {
          reply = { text: data.error ?? 'The tutor could not answer. Try again.', kind: 'notice' };
        } else {
          reply = { text: data.answer, evidence: data.evidence, visual: data.visual, outside: data.outside, kind: 'tutor', mode, lesson: data.lesson, topicIndex: book.topicIndex ?? 0, pageIndex: book.pageIndex ?? 0 };
        }
      } catch {
        reply = { text: 'The tutor server is unavailable. Open the preview from the Node server and try again.', kind: 'notice' };
      } finally {
        pending.delete(requestId);
        if (active === book) updatePending(target);
      }
      appendMessage(book, target, reply);
      if (active === book && target === 'main') {
        renderLessonControls();
        syncSource();
        pane.log.scrollTop = pane.log.scrollHeight;
      }
  }

  function setFocusMode(enabled) {
    document.body.classList.toggle('focus-mode', enabled);
    const label = enabled ? 'Exit full screen' : 'Enter full screen';
    $('#focusButton').textContent = enabled ? 'Exit full screen' : 'Full screen';
    $('#focusButton').setAttribute('aria-label', label);
    $('#focusButton').title = label;
  }
  $('#focusButton').onclick = async () => {
    const enabled = !document.body.classList.contains('focus-mode');
    setFocusMode(enabled);
    try {
      if (enabled) await document.documentElement.requestFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      // The in-page focus layout also works when fullscreen is unavailable.
    }
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) setFocusMode(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.fullscreenElement) setFocusMode(false);
  });
  renderRoute();
})();
