/**
 * js/app.js — Điều phối chính của Web học Tiếng Anh 10 (V1)
 */
(function () {
  const PARTS = [
    { id: 'vocab', label: 'I. Vocabulary' },
    { id: 'grammar', label: 'II. Grammar' },
    { id: 'listening', label: 'III. Listening' },
    { id: 'reading', label: 'IV. Reading' },
    { id: 'writing', label: 'V. Writing' },
    { id: 'speaking', label: 'VI. Speaking' }
  ];

  const units = window.UNITS_DATA || [];
  let currentStudent = window.AppStorage.getStudent();
  let progress = currentStudent ? window.AppStorage.getProgress(currentStudent.phone) : { units: {} };
  let activeUnitIdx = 0;
  let activePartId = 'vocab';

  // Listening state
  let listeningMode = 'study'; // 'study' | 'exam'
  let examStarted = false;
  let examEnded = false;
  let activeAudioEl = null;

  // DOM refs
  const unitListEl = document.getElementById('unitList');
  const unitTitleEl = document.getElementById('unitTitle');
  const unitSubtitleEl = document.getElementById('unitSubtitle');
  const unitProgressTextEl = document.getElementById('unitProgressText');
  const unitProgressBarEl = document.getElementById('unitProgressBar');
  const partTabsEl = document.getElementById('partTabs');
  const partContentEl = document.getElementById('partContent');
  const studentPillEl = document.getElementById('studentPill');

  const loginModal = document.getElementById('loginModal');
  const loginForm = document.getElementById('loginForm');
  const inputFullName = document.getElementById('inputFullName');
  const inputPhone = document.getElementById('inputPhone');
  const inputClassName = document.getElementById('inputClassName');
  const classNameGroup = document.getElementById('classNameGroup');
  const inputPassword = document.getElementById('inputPassword');
  const passwordLabel = document.getElementById('passwordLabel');
  const loginError = document.getElementById('loginError');
  const openSheetSettingsBtn = document.getElementById('openSheetSettingsBtn');
  const openAccountManagerBtn = document.getElementById('openAccountManagerBtn');

  const accountManagerModal = document.getElementById('accountManagerModal');
  const createStudentForm = document.getElementById('createStudentForm');
  const mgrFullName = document.getElementById('mgrFullName');
  const mgrPhone = document.getElementById('mgrPhone');
  const mgrClass = document.getElementById('mgrClass');
  const mgrPass = document.getElementById('mgrPass');
  const mgrStatusMsg = document.getElementById('mgrStatusMsg');
  const studentsTableBody = document.getElementById('studentsTableBody');

  const sheetModal = document.getElementById('sheetModal');
  const inputWebhookUrl = document.getElementById('inputWebhookUrl');
  const sheetStatusMsg = document.getElementById('sheetStatusMsg');

  const voiceSelect = document.getElementById('voiceSelect');
  const rateSelect = document.getElementById('rateSelect');

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeAttr(str) {
    return String(str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
  }

  function normalizeAns(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  }

  function getUnitProgress(unitId) {
    if (!progress.units[unitId]) {
      progress.units[unitId] = { parts: {} };
    }
    return progress.units[unitId];
  }

  function isPartCompleted(unitId, partId) {
    const up = getUnitProgress(unitId);
    return !!(up.parts[partId] && up.parts[partId].completed);
  }

  function isUnitCompleted(unitIdx) {
    const u = units[unitIdx];
    if (!u) return false;
    return PARTS.every(p => isPartCompleted(u.id, p.id));
  }

  function isTeacherUser() {
    return window.AppStorage.isTeacher(currentStudent);
  }

  function isAdminTeacherUser() {
    return window.AppStorage.isAdminTeacher(currentStudent);
  }

  function isUnitUnlocked(unitIdx) {
    if (isTeacherUser()) return true;
    if (unitIdx === 0) return true;
    return isUnitCompleted(unitIdx - 1);
  }

  function isPartUnlocked(unitId, partId) {
    if (isTeacherUser()) return true;
    const idx = PARTS.findIndex(p => p.id === partId);
    if (idx <= 0) return true;
    return isPartCompleted(unitId, PARTS[idx - 1].id);
  }

  function countCompletedParts(unitId) {
    return PARTS.filter(p => isPartCompleted(unitId, p.id)).length;
  }

  async function markPartCompleted(unit, partId, score, total, extra) {
    const up = getUnitProgress(unit.id);
    const percent = total > 0 ? Math.round((score / total) * 100) : 100;
    up.parts[partId] = {
      completed: true,
      score,
      total,
      percent,
      ...(extra || {}),
      updatedAt: new Date().toISOString()
    };
    window.AppStorage.saveProgress(currentStudent.phone, progress);

    const partObj = PARTS.find(p => p.id === partId);
    const res = await window.AppStorage.syncToGoogleSheet({
      fullName: currentStudent.fullName,
      phone: currentStudent.phone,
      className: currentStudent.className || '',
      unitId: unit.id,
      unitTitle: unit.title,
      partId,
      partName: partObj ? partObj.label : partId,
      listeningMode: extra && extra.listeningMode ? extra.listeningMode : '',
      score,
      total,
      percent,
      status: 'completed',
      details: extra || null
    });

    renderSidebar();
    renderUnitHeader();
    renderPartTabs();
    return res;
  }

  function initVoices() {
    const populate = () => {
      const list = window.AppAudio.loadVoices();
      voiceSelect.innerHTML = '';
      if (list.length === 0) {
        const opt = document.createElement('option');
        opt.textContent = 'Mặc định trình duyệt';
        voiceSelect.appendChild(opt);
        return;
      }
      list.forEach((v, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = `${v.name} (${v.lang})`;
        if (v.lang === 'en-GB') opt.selected = true;
        voiceSelect.appendChild(opt);
      });
      window.AppAudio.setVoiceIndex(voiceSelect.value);
    };
    populate();
    if ('speechSynthesis' in window && speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = populate;
    }
    voiceSelect.addEventListener('change', () => window.AppAudio.setVoiceIndex(voiceSelect.value));
    rateSelect.addEventListener('change', () => window.AppAudio.setSpeechRate(rateSelect.value));
  }

  function renderStudentPill() {
    if (currentStudent) {
      if (isTeacherUser()) {
        const badge = isAdminTeacherUser() ? 'Admin GV' : 'GV';
        studentPillEl.textContent = `${badge}: ${currentStudent.fullName} • ${currentStudent.phone}`;
        openSheetSettingsBtn.style.display = 'inline-flex';
        openAccountManagerBtn.style.display = isAdminTeacherUser() ? 'inline-flex' : 'none';
      } else {
        const cls = currentStudent.className ? ` (${currentStudent.className})` : '';
        studentPillEl.textContent = `${currentStudent.fullName}${cls} • ${currentStudent.phone}`;
        openSheetSettingsBtn.style.display = 'none';
        openAccountManagerBtn.style.display = 'none';
      }
    } else {
      studentPillEl.textContent = 'Chưa đăng nhập';
      openSheetSettingsBtn.style.display = 'none';
      openAccountManagerBtn.style.display = 'none';
    }
  }

  function renderSidebar() {
    unitListEl.innerHTML = '';
    units.forEach((u, idx) => {
      const unlocked = isUnitUnlocked(idx);
      const doneCount = countCompletedParts(u.id);
      const completed = doneCount === PARTS.length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'unit-btn' + (idx === activeUnitIdx ? ' active' : '') + (!unlocked ? ' locked' : '');
      btn.disabled = !unlocked;
      const shortTitle = u.title.split(':')[0] || `Unit ${idx + 4}`;
      const subTitle = (u.title.split(':')[1] || '').trim();
      btn.innerHTML = `
        <div>
          <span class="unit-btn-title">${escapeHtml(shortTitle)}</span>
          <span class="unit-btn-sub">${escapeHtml(subTitle)}</span>
        </div>
        <span class="status-pill">${!unlocked ? '🔒 Khóa' : completed ? '✓ Xong' : `${doneCount}/6`}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) return;
        stopAnyAudio();
        activeUnitIdx = idx;
        activePartId = 'vocab';
        renderAll();
      });
      unitListEl.appendChild(btn);
    });
  }

  function renderUnitHeader() {
    const u = units[activeUnitIdx];
    if (!u) return;
    unitTitleEl.textContent = u.title;
    unitSubtitleEl.textContent = u.subtitle;
    const done = countCompletedParts(u.id);
    const pct = Math.round((done / PARTS.length) * 100);
    unitProgressTextEl.textContent = `Tiến độ: ${done}/${PARTS.length} phần (${pct}%)`;
    unitProgressBarEl.style.width = `${pct}%`;
  }

  function renderPartTabs() {
    const u = units[activeUnitIdx];
    if (!u) return;
    partTabsEl.innerHTML = '';
    PARTS.forEach(p => {
      const unlocked = isPartUnlocked(u.id, p.id);
      const done = isPartCompleted(u.id, p.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'part-tab' +
        (p.id === activePartId ? ' active' : '') +
        (!unlocked ? ' locked' : '') +
        (done ? ' done' : '');
      btn.disabled = !unlocked;
      btn.innerHTML = `${!unlocked ? '🔒 ' : done ? '✓ ' : ''}${escapeHtml(p.label)}`;
      btn.addEventListener('click', () => {
        if (!unlocked) return;
        stopAnyAudio();
        activePartId = p.id;
        renderPartTabs();
        renderPartContent();
      });
      partTabsEl.appendChild(btn);
    });
  }

  function stopAnyAudio() {
    window.AppAudio.stopSpeech();
    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl = null;
    }
  }

  function renderPartContent() {
    const u = units[activeUnitIdx];
    if (!u) return;
    if (activePartId === 'vocab') renderVocabPart(u);
    else if (activePartId === 'grammar') renderGrammarPart(u);
    else if (activePartId === 'listening') renderListeningPart(u);
    else if (activePartId === 'reading') renderReadingPart(u);
    else if (activePartId === 'writing') renderWritingPart(u);
    else if (activePartId === 'speaking') renderSpeakingPart(u);
  }

  // ---------------- PART I: VOCABULARY ----------------
  function renderVocabPart(u) {
    const topicHtml = u.vocab.topic.map(v => `
      <div class="card">
        <div>
          <div class="vocab-word">${escapeHtml(v.word)}</div>
          ${v.ipa ? `<div class="vocab-ipa">${escapeHtml(v.ipa)}</div>` : ''}
          <div class="vocab-meaning">${escapeHtml(v.meaning)}</div>
        </div>
        <div class="card-actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="window.AppAudio.speak('${escapeAttr(v.word.replace(/\([^)]*\)/g, '').trim())}')">🔊 Nghe</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.speak('${escapeAttr(v.word.replace(/\([^)]*\)/g, '').trim())}', 0.65)">🐢 Chậm</button>
        </div>
      </div>
    `).join('');

    const phraseHtml = u.vocab.phrases.map(v => `
      <div class="card">
        <div>
          <div style="font-size:0.75rem; font-weight:700; opacity:0.75;">${escapeHtml(v.type)}</div>
          <div class="vocab-word">${escapeHtml(v.word)}</div>
          ${v.ipa ? `<div class="vocab-ipa">${escapeHtml(v.ipa)}</div>` : ''}
          <div class="vocab-meaning">${escapeHtml(v.meaning)}</div>
        </div>
        <div class="card-actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="window.AppAudio.speak('${escapeAttr(v.word)}')">🔊 Nghe</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.speak('${escapeAttr(v.word)}', 0.65)">🐢 Chậm</button>
        </div>
      </div>
    `).join('');

    const wfRows = u.vocab.wordForm.map(w => `
      <tr>
        <td><strong>${escapeHtml(w.root)}</strong></td>
        <td>${escapeHtml(w.derivatives)}</td>
        <td>
          ${escapeHtml(w.pattern)}
          <div style="margin-top:4px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.speak('${escapeAttr(w.root)}')">🔊 Nghe từ gốc</button>
          </div>
        </td>
      </tr>
    `).join('');

    const exHtml = u.vocab.exercises.map((ex, exIdx) => `
      <div class="exercise-box">
        <div class="exercise-title">${escapeHtml(ex.title)}</div>
        ${ex.items.map((item, qIdx) => `
          <div class="q-item">
            <div class="q-prompt">${escapeHtml(item)}</div>
            <input type="text" class="q-input vocab-ans-input" data-ex="${exIdx}" data-q="${qIdx}" placeholder="Nhập đáp án..." />
            <span class="vocab-fb" id="vfb_${exIdx}_${qIdx}"></span>
          </div>
        `).join('')}
      </div>
    `).join('');

    partContentEl.innerHTML = `
      <div class="section-block">
        <h3 class="section-heading">A.0. Flashcards — Học thuộc từ vựng trước khi làm bài tập</h3>
        <div class="flashcard-wrap">
          <div class="flashcard-toolbar">
            <div class="flashcard-filters" id="fcFilters">
              <button type="button" class="btn btn-primary btn-sm" data-fc-filter="all">Tất cả</button>
              <button type="button" class="btn btn-outline btn-sm" data-fc-filter="topic">Từ vựng chủ đề</button>
              <button type="button" class="btn btn-outline btn-sm" data-fc-filter="phrases">Cụm từ</button>
              <button type="button" class="btn btn-outline btn-sm" data-fc-filter="unlearned">Chưa thuộc</button>
            </div>
            <div style="font-weight:700; font-size:0.86rem;" id="fcCounter">Thẻ 1 / 1</div>
          </div>
          <div class="flashcard-stage" id="fcStage" title="Nhấn để lật thẻ">
            <div id="fcCardBody"></div>
          </div>
          <div class="flashcard-controls">
            <button type="button" class="btn btn-outline btn-sm" id="fcPrevBtn">← Trước</button>
            <button type="button" class="btn btn-outline btn-sm" id="fcMarkBtn">✓ Đánh dấu đã thuộc</button>
            <button type="button" class="btn btn-outline btn-sm" id="fcShuffleBtn">🔀 Xáo trộn</button>
            <button type="button" class="btn btn-primary btn-sm" id="fcNextBtn">Tiếp →</button>
          </div>
        </div>
      </div>
      <div class="section-block">
        <h3 class="section-heading">A.1. Topic Vocabulary (Từ vựng chủ đề — tích hợp IPA &amp; âm thanh)</h3>
        <div class="vocab-grid">${topicHtml}</div>
      </div>
      <div class="section-block">
        <h3 class="section-heading">A.2. Phrasal Verbs &amp; Prepositional Phrases</h3>
        <div class="vocab-grid">${phraseHtml}</div>
      </div>
      <div class="section-block">
        <h3 class="section-heading">A.3. Word Formation &amp; Word Patterns</h3>
        <table class="data-table">
          <thead><tr><th>Từ gốc</th><th>Từ loại &amp; IPA</th><th>Cấu trúc đi kèm</th></tr></thead>
          <tbody>${wfRows}</tbody>
        </table>
      </div>
      <div class="section-block">
        <h3 class="section-heading">B. Practice Exercises (Hoàn thành để mở khóa Part II)</h3>
        ${exHtml}
        <div id="vocabSummary" style="margin-bottom:12px; font-weight:700;"></div>
        <button type="button" class="btn btn-primary" id="submitVocabBtn">Nộp bài Từ vựng &amp; Mở khóa Part II →</button>
      </div>
    `;

    initFlashcards(u);

    document.getElementById('submitVocabBtn').addEventListener('click', async () => {
      const inputs = Array.from(document.querySelectorAll('.vocab-ans-input'));
      const key = window.ANSWER_KEYS && window.ANSWER_KEYS[u.id] && window.ANSWER_KEYS[u.id].vocab;
      let score = 0;
      let total = inputs.length;
      inputs.forEach(inp => {
        const exIdx = parseInt(inp.dataset.ex, 10);
        const qIdx = parseInt(inp.dataset.q, 10);
        const fb = document.getElementById(`vfb_${exIdx}_${qIdx}`);
        if (key && key[exIdx] && key[exIdx][qIdx] !== undefined) {
          const expected = key[exIdx][qIdx];
          if (normalizeAns(inp.value) === normalizeAns(expected)) {
            score++;
            fb.innerHTML = `<span class="feedback-tag feedback-ok">✓ Chính xác</span>`;
          } else {
            fb.innerHTML = `<span class="feedback-tag feedback-err">Đáp án: ${escapeHtml(expected)}</span>`;
          }
        } else {
          if (inp.value.trim()) score++;
          fb.innerHTML = `<span class="feedback-tag feedback-ok">Đã ghi nhận</span>`;
        }
      });
      const syncRes = await markPartCompleted(u, 'vocab', score, total);
      document.getElementById('vocabSummary').textContent =
        `Kết quả: ${score}/${total} câu. Phần II (Grammar) đã được mở khóa!` +
        (syncRes.synced ? ' (Đã đồng bộ Google Sheet)' : '');
    });
  }

  // ---------------- PART II: GRAMMAR ----------------
  function renderGrammarPart(u) {
    const rulesHtml = u.grammar.rules.map(r => `
      <div class="alert-box">
        ${escapeHtml(r)}
      </div>
    `).join('');

    const exHtml = u.grammar.exercises.map((ex, exIdx) => `
      <div class="exercise-box">
        <div class="exercise-title">${escapeHtml(ex.title)}</div>
        ${ex.items.map((item, qIdx) => {
          if (item && typeof item === 'object' && Array.isArray(item.options)) {
            return `
              <div class="q-item">
                <div class="q-prompt">${escapeHtml(item.prompt)}</div>
                <div class="mc-options">
                  ${item.options.map(opt => {
                    const letter = opt.charAt(0);
                    return `
                      <label class="mc-option">
                        <input type="radio" name="gq_${exIdx}_${qIdx}" value="${letter}" class="gram-mc-input" data-ex="${exIdx}" data-q="${qIdx}" />
                        <span>${escapeHtml(opt)}</span>
                      </label>
                    `;
                  }).join('')}
                </div>
                <span class="gram-fb" id="gfb_${exIdx}_${qIdx}"></span>
              </div>
            `;
          }
          return `
            <div class="q-item">
              <div class="q-prompt">${escapeHtml(item)}</div>
              <input type="text" class="q-input gram-ans-input" data-ex="${exIdx}" data-q="${qIdx}" placeholder="Nhập đáp án..." style="width:100%; max-width:460px;" />
              <span class="gram-fb" id="gfb_${exIdx}_${qIdx}"></span>
            </div>
          `;
        }).join('')}
      </div>
    `).join('');

    partContentEl.innerHTML = `
      <div class="section-block">
        <h3 class="section-heading">A. Grammar Reference</h3>
        ${rulesHtml}
      </div>
      <div class="section-block">
        <h3 class="section-heading">B. Practice Exercises (Hoàn thành để mở khóa Part III)</h3>
        ${exHtml}
        <div id="gramSummary" style="margin-bottom:12px; font-weight:700;"></div>
        <button type="button" class="btn btn-primary" id="submitGramBtn">Nộp bài Ngữ pháp &amp; Mở khóa Part III →</button>
      </div>
    `;

    document.getElementById('submitGramBtn').addEventListener('click', async () => {
      const key = window.ANSWER_KEYS && window.ANSWER_KEYS[u.id] && window.ANSWER_KEYS[u.id].grammar;
      let score = 0;
      let total = 0;

      u.grammar.exercises.forEach((ex, exIdx) => {
        ex.items.forEach((item, qIdx) => {
          total++;
          const fb = document.getElementById(`gfb_${exIdx}_${qIdx}`);
          let val = '';
          if (item && typeof item === 'object' && Array.isArray(item.options)) {
            const checked = document.querySelector(`input[name="gq_${exIdx}_${qIdx}"]:checked`);
            val = checked ? checked.value : '';
          } else {
            const inp = document.querySelector(`.gram-ans-input[data-ex="${exIdx}"][data-q="${qIdx}"]`);
            val = inp ? inp.value : '';
          }
          if (key && key[exIdx] && key[exIdx][qIdx] !== undefined) {
            const expected = key[exIdx][qIdx];
            if (normalizeAns(val) === normalizeAns(expected)) {
              score++;
              if (fb) fb.innerHTML = `<span class="feedback-tag feedback-ok">✓ Chính xác</span>`;
            } else {
              if (fb) fb.innerHTML = `<span class="feedback-tag feedback-err">Đáp án: ${escapeHtml(expected)}</span>`;
            }
          } else {
            if (val.trim()) score++;
            if (fb) fb.innerHTML = `<span class="feedback-tag feedback-ok">Đã ghi nhận</span>`;
          }
        });
      });
      const syncRes = await markPartCompleted(u, 'grammar', score, total);
      document.getElementById('gramSummary').textContent =
        `Kết quả: ${score}/${total} câu. Phần III (Listening) đã được mở khóa!` +
        (syncRes.synced ? ' (Đã đồng bộ Google Sheet)' : '');
    });
  }

  // ---------------- PART III: LISTENING (2 MODES: STUDY / EXAM) ----------------
  function renderListeningPart(u) {
    examStarted = false;
    examEnded = false;

    const instHtml = u.listening.instructions.map(x => `<li>${escapeHtml(x)}</li>`).join('');

    let qCounter = 0;
    const sectionsHtml = u.listening.sections.map(sec => {
      let bodyHtml = '';
      let i = 0;
      while (i < sec.items.length) {
        const line = sec.items[i];
        // Check if this is an MC question like "6. What is..."
        if (/^\d+\.\s+/.test(line)) {
          const qNumMatch = line.match(/^(\d+)\./);
          const qNum = qNumMatch ? parseInt(qNumMatch[1], 10) : (++qCounter);
          const opts = [];
          let j = i + 1;
          while (j < sec.items.length && /^[A-C]\.\s+/.test(sec.items[j])) {
            opts.push(sec.items[j]);
            j++;
          }
          if (opts.length > 0) {
            bodyHtml += `
              <div class="q-item">
                <div class="q-prompt">${escapeHtml(line)}</div>
                <div class="mc-options">
                  ${opts.map(o => {
                    const letter = o.charAt(0);
                    return `
                      <label class="mc-option">
                        <input type="radio" name="lq_${qNum}" value="${letter}" class="list-mc-input" data-q="${qNum}" />
                        <span>${escapeHtml(o)}</span>
                      </label>
                    `;
                  }).join('')}
                </div>
                <span id="lfb_${qNum}"></span>
              </div>
            `;
            i = j;
            continue;
          }
        }
        // Check if line contains numbered blank (1), (2), ...
        const blankMatches = [...line.matchAll(/\((\d+)\)\s*_+/g)];
        if (blankMatches.length > 0) {
          bodyHtml += `<div class="q-item"><div class="q-prompt">${escapeHtml(line)}</div>`;
          blankMatches.forEach(m => {
            const qNum = parseInt(m[1], 10);
            bodyHtml += `
              <div style="margin-top:6px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong>(${qNum})</strong>
                <input type="text" class="q-input list-text-input" data-q="${qNum}" placeholder="Câu (${qNum})..." />
                <span id="lfb_${qNum}"></span>
              </div>
            `;
          });
          bodyHtml += `</div>`;
        } else {
          bodyHtml += `<p style="margin:8px 0;">${escapeHtml(line)}</p>`;
        }
        i++;
      }

      return `
        <div class="exercise-box">
          <div class="exercise-title">${escapeHtml(sec.title)}</div>
          ${sec.intro ? `<p style="font-size:0.9rem; margin-bottom:10px;"><em>${escapeHtml(sec.intro)}</em></p>` : ''}
          ${bodyHtml}
        </div>
      `;
    }).join('');

    partContentEl.innerHTML = `
      <div class="section-block">
        <h3 class="section-heading">PART III. LISTENING — Chọn chế độ nghe</h3>
        <div class="listening-mode-bar">
          <div>
            <strong>Chế độ hiện tại:</strong>
            <span id="listeningModeLabel" style="font-weight:800; color:var(--blue-700);">
              ${listeningMode === 'study' ? 'HỌC (Tua đi tua lại thoải mái)' : 'THI (Chỉ phát 1 lần duy nhất)'}
            </span>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn ${listeningMode === 'study' ? 'btn-primary' : 'btn-outline'} btn-sm" id="modeStudyBtn">🎧 Chế độ Học</button>
            <button type="button" class="btn ${listeningMode === 'exam' ? 'btn-primary' : 'btn-outline'} btn-sm" id="modeExamBtn">📝 Chế độ Thi (1 lần)</button>
          </div>
        </div>

        <div class="audio-player-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <strong>File nghe: ${escapeHtml(u.title)}</strong>
            <span id="audioTimeText" style="font-family:'JetBrains Mono', monospace; font-size:0.86rem;">00:00 / 00:00</span>
          </div>
          <div id="examWarning" class="alert-box" style="margin-top:10px; ${listeningMode === 'exam' ? '' : 'display:none;'}">
            ⚠ <strong>Chế độ Thi:</strong> Audio chỉ được phát <strong>1 lần duy nhất</strong>. Không thể tua lại, tạm dừng hoặc phát lại sau khi kết thúc.
          </div>
          <audio id="listeningAudio" ${u.audio ? `src="${escapeHtml(u.audio)}" preload="metadata"` : ''}></audio>
          ${u.audio ? '' : '<div class="alert-box" style="margin-top:10px;">ℹ File MP3 của Unit này đang được cập nhật. Thầy/cô và học sinh có thể tham khảo phần <strong>Tapescript</strong> bên dưới để luyện nghe.</div>'}
          <div class="audio-controls">
            <button type="button" class="btn btn-primary btn-sm" id="audioPlayBtn">▶ Phát</button>
            <button type="button" class="btn btn-outline btn-sm" id="audioPauseBtn">⏸ Tạm dừng</button>
            <button type="button" class="btn btn-outline btn-sm" id="audioBack10Btn">⏪ -10s</button>
            <button type="button" class="btn btn-outline btn-sm" id="audioFwd10Btn">+10s ⏩</button>
            <input type="range" id="audioSeek" class="seek-slider" min="0" max="100" value="0" />
            <select id="audioSpeed" style="padding:5px 8px; border:1px solid var(--blue-200); border-radius:6px;">
              <option value="0.75">0.75x</option>
              <option value="1" selected>1.0x</option>
              <option value="1.25">1.25x</option>
            </select>
          </div>
        </div>

        ${instHtml ? `<ul style="margin:0 0 16px 20px; font-size:0.9rem;">${instHtml}</ul>` : ''}
        ${sectionsHtml}

        ${u.listening.tapescripts && u.listening.tapescripts.length ? `
          <details style="margin-bottom:16px;" id="tapescriptBox">
            <summary style="cursor:pointer; font-weight:700; color:var(--blue-700);">📄 Xem Tapescript (chỉ dùng ở chế độ Học)</summary>
            <div class="sample-box" style="margin-top:8px;">
              ${u.listening.tapescripts.map(t => {
                if (t && typeof t === 'object') {
                  return `<div style="margin-bottom:12px;"><strong>${escapeHtml(t.title || '')}</strong><p style="margin-top:4px; white-space:pre-line;">${escapeHtml(t.text || '')}</p></div>`;
                }
                return `<p style="margin-bottom:8px;">${escapeHtml(t)}</p>`;
              }).join('')}
            </div>
          </details>
        ` : ''}

        <div id="listeningSummary" style="margin-bottom:12px; font-weight:700;"></div>
        <button type="button" class="btn btn-primary" id="submitListeningBtn">Nộp bài Nghe &amp; Mở khóa Part IV →</button>
      </div>
    `;

    const audio = document.getElementById('listeningAudio');
    activeAudioEl = audio;
    const playBtn = document.getElementById('audioPlayBtn');
    const pauseBtn = document.getElementById('audioPauseBtn');
    const backBtn = document.getElementById('audioBack10Btn');
    const fwdBtn = document.getElementById('audioFwd10Btn');
    const seekEl = document.getElementById('audioSeek');
    const speedEl = document.getElementById('audioSpeed');
    const timeEl = document.getElementById('audioTimeText');
    const tapescriptBox = document.getElementById('tapescriptBox');

    function syncPlayerUI() {
      const hasAudio = Boolean(u.audio);
      const isExam = listeningMode === 'exam';
      pauseBtn.disabled = !hasAudio || isExam;
      backBtn.disabled = !hasAudio || isExam;
      fwdBtn.disabled = !hasAudio || isExam;
      seekEl.disabled = !hasAudio || isExam;
      speedEl.disabled = !hasAudio || isExam;
      if (tapescriptBox) tapescriptBox.style.display = isExam ? 'none' : 'block';
      if (!hasAudio) {
        playBtn.disabled = true;
        playBtn.textContent = 'Chưa có file MP3';
      } else if (isExam && examEnded) {
        playBtn.disabled = true;
        playBtn.textContent = '✓ Đã phát xong (1/1 lần)';
      } else if (isExam && examStarted) {
        playBtn.disabled = true;
        playBtn.textContent = '🔊 Đang phát (Chế độ Thi)...';
      } else {
        playBtn.disabled = false;
        playBtn.textContent = '▶ Phát';
      }
    }

    document.getElementById('modeStudyBtn').addEventListener('click', () => {
      if (listeningMode === 'study') return;
      audio.pause();
      audio.currentTime = 0;
      listeningMode = 'study';
      renderListeningPart(u);
    });

    document.getElementById('modeExamBtn').addEventListener('click', () => {
      if (listeningMode === 'exam') return;
      audio.pause();
      audio.currentTime = 0;
      listeningMode = 'exam';
      renderListeningPart(u);
    });

    playBtn.addEventListener('click', () => {
      if (listeningMode === 'exam') {
        if (examStarted || examEnded) return;
        examStarted = true;
        audio.playbackRate = 1.0;
      }
      audio.play();
      syncPlayerUI();
    });

    pauseBtn.addEventListener('click', () => {
      if (listeningMode === 'exam') return;
      audio.pause();
    });

    backBtn.addEventListener('click', () => {
      if (listeningMode === 'exam') return;
      audio.currentTime = Math.max(0, audio.currentTime - 10);
    });

    fwdBtn.addEventListener('click', () => {
      if (listeningMode === 'exam') return;
      audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10);
    });

    seekEl.addEventListener('input', () => {
      if (listeningMode === 'exam' || !audio.duration) return;
      audio.currentTime = (seekEl.value / 100) * audio.duration;
    });

    speedEl.addEventListener('change', () => {
      if (listeningMode === 'exam') return;
      audio.playbackRate = parseFloat(speedEl.value) || 1.0;
    });

    audio.addEventListener('timeupdate', () => {
      const dur = audio.duration || 0;
      timeEl.textContent = `${window.AppAudio.formatTime(audio.currentTime)} / ${window.AppAudio.formatTime(dur)}`;
      if (dur > 0) seekEl.value = Math.round((audio.currentTime / dur) * 100);
    });

    audio.addEventListener('ended', () => {
      if (listeningMode === 'exam') {
        examEnded = true;
        syncPlayerUI();
      }
    });

    syncPlayerUI();

    document.getElementById('submitListeningBtn').addEventListener('click', async () => {
      const key = window.ANSWER_KEYS && window.ANSWER_KEYS[u.id] && window.ANSWER_KEYS[u.id].listening;
      let score = 0;
      let total = 15;

      for (let q = 1; q <= 15; q++) {
        const fb = document.getElementById(`lfb_${q}`);
        const textInp = document.querySelector(`.list-text-input[data-q="${q}"]`);
        const radioInp = document.querySelector(`input[name="lq_${q}"]:checked`);
        const userVal = textInp ? textInp.value : (radioInp ? radioInp.value : '');

        if (key && key[q] !== undefined) {
          if (normalizeAns(userVal) === normalizeAns(key[q])) {
            score++;
            if (fb) fb.innerHTML = `<span class="feedback-tag feedback-ok">✓ Đúng</span>`;
          } else {
            if (fb) fb.innerHTML = `<span class="feedback-tag feedback-err">Đáp án: ${escapeHtml(key[q])}</span>`;
          }
        } else {
          if (userVal.trim()) score++;
          if (fb) fb.innerHTML = `<span class="feedback-tag feedback-ok">Đã ghi nhận</span>`;
        }
      }

      const modeLabel = listeningMode === 'exam' ? 'Thi (1 lần)' : 'Học';
      const syncRes = await markPartCompleted(u, 'listening', score, total, { listeningMode: modeLabel });
      document.getElementById('listeningSummary').textContent =
        `Kết quả Nghe (${modeLabel}): ${score}/${total} câu. Phần IV (Reading) đã được mở khóa!` +
        (syncRes.synced ? ' (Đã đồng bộ Google Sheet)' : '');
    });
  }

  // ---------------- PART IV: READING ----------------
  function renderReadingPart(u) {
    const passagesHtml = u.reading.passages.map((p, pIdx) => `
      <div class="section-block">
        <p style="font-weight:700; margin-bottom:8px;">${escapeHtml(p.instruction)}</p>
        <div class="passage-box">
          ${p.title ? `<h4>${escapeHtml(p.title)}</h4>` : ''}
          ${p.paragraphs.map(para => `<p>${escapeHtml(para)}</p>`).join('')}
          ${p.source ? `<p style="font-size:0.84rem; opacity:0.8;"><em>${escapeHtml(p.source)}</em></p>` : ''}
        </div>
        ${p.questions.map((q, qIdx) => {
          const m = q.prompt.match(/Question\s+(\d+)/i);
          const qNum = m ? parseInt(m[1], 10) : (pIdx * 8 + qIdx + 1);
          return `
            <div class="exercise-box">
              <div class="q-prompt">${escapeHtml(q.prompt)}</div>
              <div class="mc-options">
                ${q.options.map(opt => {
                  const letter = opt.charAt(0);
                  return `
                    <label class="mc-option">
                      <input type="radio" name="rq_${qNum}" value="${letter}" class="read-mc-input" data-q="${qNum}" />
                      <span>${escapeHtml(opt)}</span>
                    </label>
                  `;
                }).join('')}
              </div>
              <div id="rfb_${qNum}"></div>
            </div>
          `;
        }).join('')}
      </div>
    `).join('');

    partContentEl.innerHTML = `
      <h3 class="section-heading">PART IV. READING COMPREHENSION</h3>
      ${passagesHtml}
      <div id="readingSummary" style="margin-bottom:12px; font-weight:700;"></div>
      <button type="button" class="btn btn-primary" id="submitReadingBtn">Nộp bài Đọc hiểu &amp; Mở khóa Part V →</button>
    `;

    document.getElementById('submitReadingBtn').addEventListener('click', async () => {
      const key = window.ANSWER_KEYS && window.ANSWER_KEYS[u.id] && window.ANSWER_KEYS[u.id].reading;
      const allQs = u.reading.passages.reduce((acc, p) => acc + p.questions.length, 0) || 18;
      let score = 0;

      for (let q = 1; q <= allQs; q++) {
        const fb = document.getElementById(`rfb_${q}`);
        const checked = document.querySelector(`input[name="rq_${q}"]:checked`);
        const val = checked ? checked.value : '';
        if (key && key[q] !== undefined) {
          if (val === key[q]) {
            score++;
            if (fb) fb.innerHTML = `<span class="feedback-tag feedback-ok">✓ Chính xác</span>`;
          } else {
            if (fb) fb.innerHTML = `<span class="feedback-tag feedback-err">Đáp án: ${escapeHtml(key[q])}</span>`;
          }
        } else {
          if (val) score++;
          if (fb) fb.innerHTML = `<span class="feedback-tag feedback-ok">Đã ghi nhận</span>`;
        }
      }

      const syncRes = await markPartCompleted(u, 'reading', score, allQs);
      document.getElementById('readingSummary').textContent =
        `Kết quả Đọc hiểu: ${score}/${allQs} câu. Phần V (Writing) đã được mở khóa!` +
        (syncRes.synced ? ' (Đã đồng bộ Google Sheet)' : '');
    });
  }

  // ---------------- PART V: WRITING (WITH SAMPLE AUDIO) ----------------
  function renderWritingPart(u) {
    const tasksHtml = u.writing.tasks.map((t, idx) => `
      <div class="exercise-box">
        <div class="exercise-title">${escapeHtml(t.title)}</div>
        <p>${escapeHtml(t.prompt)}</p>
        <textarea class="writing-textarea" id="writeTask_${idx}" placeholder="Viết bài của bạn vào đây..."></textarea>
        <div style="font-size:0.82rem; margin-top:4px;" id="wordCount_${idx}">Số từ: 0</div>
      </div>
    `).join('');

    const samples = (u.writing.samples && u.writing.samples.length)
      ? u.writing.samples
      : u.writing.tasks.map((t, idx) => ({
          title: `Gợi ý đọc mẫu Task ${idx + 1}`,
          text: t.prompt
        }));

    const samplesHtml = samples.map(s => `
      <div class="sample-box">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <strong>${escapeHtml(s.title)}</strong>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-primary btn-sm" onclick="window.AppAudio.speak('${escapeAttr(s.text)}')">🔊 Nghe bài mẫu</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.speak('${escapeAttr(s.text)}', 0.75)">🐢 Nghe chậm</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.stopSpeech()">⏹ Dừng</button>
          </div>
        </div>
        <p>${escapeHtml(s.text)}</p>
      </div>
    `).join('');

    partContentEl.innerHTML = `
      <div class="section-block">
        <h3 class="section-heading">PART V. WRITING — Thực hành viết</h3>
        ${tasksHtml}
      </div>
      <div class="section-block">
        <h3 class="section-heading">Bài mẫu &amp; Âm thanh (Sample Writing Audio)</h3>
        ${samplesHtml}
      </div>
      <div id="writingSummary" style="margin-bottom:12px; font-weight:700;"></div>
      <button type="button" class="btn btn-primary" id="submitWritingBtn">Lưu bài viết &amp; Mở khóa Part VI →</button>
    `;

    u.writing.tasks.forEach((_, idx) => {
      const ta = document.getElementById(`writeTask_${idx}`);
      const wc = document.getElementById(`wordCount_${idx}`);
      ta.addEventListener('input', () => {
        const words = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
        wc.textContent = `Số từ: ${words}`;
      });
    });

    document.getElementById('submitWritingBtn').addEventListener('click', async () => {
      const texts = u.writing.tasks.map((_, idx) => document.getElementById(`writeTask_${idx}`).value.trim());
      const syncRes = await markPartCompleted(u, 'writing', texts.filter(Boolean).length, u.writing.tasks.length || 2, {
        essays: texts
      });
      document.getElementById('writingSummary').textContent =
        'Đã lưu bài viết! Phần VI (Speaking) đã được mở khóa!' +
        (syncRes.synced ? ' (Đã đồng bộ Google Sheet)' : '');
    });
  }

  // ---------------- PART VI: SPEAKING (WITH AUDIO SAMPLES) ----------------
  function renderSpeakingPart(u) {
    const topicsHtml = u.speaking.topics.map(t => {
      const fullSpeakText = `${t.title}. ${t.ideas.map(i => i.replace(/^•\s*/, '')).join('. ')}`;
      return `
        <div class="exercise-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <div class="exercise-title" style="margin-bottom:0;">${escapeHtml(t.title)}</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-primary btn-sm" onclick="window.AppAudio.speak('${escapeAttr(fullSpeakText)}')">🔊 Nghe cả bài mẫu</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.stopSpeech()">⏹ Dừng</button>
            </div>
          </div>
          ${t.ideas.map(idea => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid var(--blue-100);">
              <span>${escapeHtml(idea)}</span>
              <button type="button" class="btn btn-outline btn-sm" onclick="window.AppAudio.speak('${escapeAttr(idea.replace(/^•\s*/, ''))}')">🔊</button>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');

    partContentEl.innerHTML = `
      <div class="section-block">
        <h3 class="section-heading">PART VI. SPEAKING — Luyện nói theo chủ đề (có âm thanh mẫu)</h3>
        ${topicsHtml}
      </div>
      <div id="speakingSummary" style="margin-bottom:12px; font-weight:700;"></div>
      <button type="button" class="btn btn-primary" id="completeSpeakingBtn">Hoàn thành Unit &amp; Mở khóa Unit tiếp theo →</button>
    `;

    document.getElementById('completeSpeakingBtn').addEventListener('click', async () => {
      const syncRes = await markPartCompleted(u, 'speaking', u.speaking.topics.length, u.speaking.topics.length);
      const nextUnit = units[activeUnitIdx + 1];
      document.getElementById('speakingSummary').textContent =
        (nextUnit
          ? `Chúc mừng! Bạn đã hoàn thành ${u.title}. ${nextUnit.title} đã được mở khóa!`
          : `Chúc mừng! Bạn đã hoàn thành toàn bộ chương trình Tiếng Anh 10 (Unit 4 – Unit 10)!`) +
        (syncRes.synced ? ' (Đã đồng bộ Google Sheet)' : '');
    });
  }

  function renderAll() {
    renderStudentPill();
    renderSidebar();
    renderUnitHeader();
    renderPartTabs();
    renderPartContent();
  }

  function initFlashcards(u) {
    const allCards = [
      ...u.vocab.topic.map((v, i) => ({ ...v, cat: 'topic', catLabel: 'Topic Vocabulary', key: `t_${i}` })),
      ...u.vocab.phrases.map((v, i) => ({ ...v, cat: 'phrases', catLabel: v.type || 'Phrase', key: `p_${i}` }))
    ];
    const up = getUnitProgress(u.id);
    if (!up.flashcardsLearned) up.flashcardsLearned = {};

    let filter = 'all';
    let deck = [...allCards];
    let idx = 0;
    let flipped = false;

    const stage = document.getElementById('fcStage');
    const body = document.getElementById('fcCardBody');
    const counter = document.getElementById('fcCounter');
    const markBtn = document.getElementById('fcMarkBtn');

    function rebuildDeck() {
      if (filter === 'all') deck = [...allCards];
      else if (filter === 'topic') deck = allCards.filter(c => c.cat === 'topic');
      else if (filter === 'phrases') deck = allCards.filter(c => c.cat === 'phrases');
      else if (filter === 'unlearned') deck = allCards.filter(c => !up.flashcardsLearned[c.key]);
      idx = 0;
      flipped = false;
      renderCard();
    }

    function renderCard() {
      const learnedCount = allCards.filter(c => up.flashcardsLearned[c.key]).length;
      if (deck.length === 0) {
        stage.classList.remove('flipped');
        counter.textContent = `Đã thuộc: ${learnedCount}/${allCards.length}`;
        body.innerHTML = `<div class="flashcard-meaning">Bạn đã thuộc hết các thẻ trong mục này!</div>`;
        markBtn.disabled = true;
        return;
      }
      markBtn.disabled = false;
      const card = deck[idx];
      const isLearned = Boolean(up.flashcardsLearned[card.key]);
      counter.textContent = `Thẻ ${idx + 1}/${deck.length} • Đã thuộc: ${learnedCount}/${allCards.length}`;
      markBtn.textContent = isLearned ? '✓ Đã thuộc (bỏ đánh dấu)' : '✓ Đánh dấu đã thuộc';
      markBtn.className = isLearned ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';

      const cleanWord = card.word.replace(/\([^)]*\)/g, '').trim();
      if (!flipped) {
        stage.classList.remove('flipped');
        body.innerHTML = `
          <div style="font-size:0.78rem; font-weight:700; opacity:0.75; margin-bottom:6px;">${escapeHtml(card.catLabel)}</div>
          <div class="flashcard-word">${escapeHtml(card.word)}</div>
          ${card.ipa ? `<div class="vocab-ipa" style="margin-top:8px;">${escapeHtml(card.ipa)}</div>` : ''}
          <div style="margin-top:14px; display:flex; gap:8px; justify-content:center;">
            <button type="button" class="btn btn-primary btn-sm fc-speak-btn" data-rate="1">🔊 Nghe</button>
            <button type="button" class="btn btn-outline btn-sm fc-speak-btn" data-rate="0.65">🐢 Chậm</button>
          </div>
          <div class="flashcard-hint">Nhấn vào thẻ để xem nghĩa tiếng Việt</div>
        `;
        body.querySelectorAll('.fc-speak-btn').forEach(b => {
          b.addEventListener('click', e => {
            e.stopPropagation();
            window.AppAudio.speak(cleanWord, parseFloat(b.dataset.rate));
          });
        });
      } else {
        stage.classList.add('flipped');
        body.innerHTML = `
          <div style="font-size:0.82rem; opacity:0.85; margin-bottom:8px;">${escapeHtml(card.word)} ${card.ipa ? `(${escapeHtml(card.ipa)})` : ''}</div>
          <div class="flashcard-meaning">${escapeHtml(card.meaning)}</div>
          <div class="flashcard-hint">Nhấn lại vào thẻ để quay về mặt từ vựng</div>
        `;
      }
    }

    stage.addEventListener('click', () => {
      if (deck.length === 0) return;
      flipped = !flipped;
      renderCard();
    });

    document.getElementById('fcPrevBtn').addEventListener('click', () => {
      if (deck.length === 0) return;
      idx = (idx - 1 + deck.length) % deck.length;
      flipped = false;
      renderCard();
    });

    document.getElementById('fcNextBtn').addEventListener('click', () => {
      if (deck.length === 0) return;
      idx = (idx + 1) % deck.length;
      flipped = false;
      renderCard();
    });

    document.getElementById('fcShuffleBtn').addEventListener('click', () => {
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      idx = 0;
      flipped = false;
      renderCard();
    });

    markBtn.addEventListener('click', () => {
      if (deck.length === 0) return;
      const card = deck[idx];
      up.flashcardsLearned[card.key] = !up.flashcardsLearned[card.key];
      if (currentStudent) {
        window.AppStorage.saveProgress(currentStudent.phone, progress);
      }
      if (filter === 'unlearned' && up.flashcardsLearned[card.key]) {
        rebuildDeck();
      } else {
        renderCard();
      }
    });

    document.querySelectorAll('[data-fc-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-fc-filter]').forEach(b => {
          b.className = 'btn btn-outline btn-sm';
        });
        btn.className = 'btn btn-primary btn-sm';
        filter = btn.dataset.fcFilter;
        rebuildDeck();
      });
    });

    renderCard();
  }

  // Modals & Events
  function updateLoginFieldsForPhone() {
    const isT = window.AppStorage.isTeacherPhone(inputPhone.value);
    if (isT) {
      classNameGroup.classList.add('hidden');
      passwordLabel.textContent = 'Mật khẩu giáo viên *';
      inputPassword.placeholder = 'Nhập mật khẩu giáo viên...';
      if (inputPassword.value === window.AppStorage.DEFAULT_STUDENT_PASS) {
        inputPassword.value = '';
      }
      const tName = window.AppStorage.getTeacherName(inputPhone.value);
      if (tName) {
        inputFullName.value = tName;
      }
    } else {
      classNameGroup.classList.remove('hidden');
      passwordLabel.textContent = `Mật khẩu * (Học sinh mặc định: ${window.AppStorage.DEFAULT_STUDENT_PASS})`;
      inputPassword.placeholder = 'Nhập mật khẩu...';
      if (!inputPassword.value) {
        inputPassword.value = window.AppStorage.DEFAULT_STUDENT_PASS;
      }
      const existing = window.AppStorage.findStudentAccount(inputPhone.value);
      if (existing) {
        inputFullName.value = existing.fullName || '';
        inputClassName.value = existing.className || '';
      }
    }
  }

  inputPhone.addEventListener('input', updateLoginFieldsForPhone);

  loginForm.addEventListener('submit', e => {
    e.preventDefault();
    loginError.textContent = '';
    const res = window.AppStorage.authenticateUser(
      inputFullName.value,
      inputPhone.value,
      inputPassword.value,
      inputClassName.value
    );
    if (!res.ok) {
      loginError.textContent = res.error;
      return;
    }
    currentStudent = res.user;
    progress = window.AppStorage.getProgress(currentStudent.phone);
    activeUnitIdx = 0;
    activePartId = 'vocab';
    loginModal.classList.add('hidden');
    renderAll();
  });

  document.getElementById('switchStudentBtn').addEventListener('click', () => {
    loginError.textContent = '';
    inputFullName.value = currentStudent ? currentStudent.fullName : '';
    inputPhone.value = currentStudent ? currentStudent.phone : '';
    inputClassName.value = currentStudent ? (currentStudent.className || '') : '';
    inputPassword.value = currentStudent && !isTeacherUser() ? window.AppStorage.DEFAULT_STUDENT_PASS : '';
    updateLoginFieldsForPhone();
    loginModal.classList.remove('hidden');
  });

  // Quản lý tài khoản học sinh (Admin Teachers only)
  function renderStudentsTable() {
    const list = window.AppStorage.getStudentsList();
    if (list.length === 0) {
      studentsTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Chưa có học sinh nào. Hãy tạo mới hoặc nạp từ Excel.</td></tr>';
      return;
    }
    studentsTableBody.innerHTML = list.map((s, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(s.fullName)}</strong></td>
        <td>${escapeHtml(s.phone)}</td>
        <td>${escapeHtml(s.className)}</td>
        <td><code>${escapeHtml(s.password || '123456')}</code></td>
        <td>
          <button type="button" class="btn btn-outline btn-sm del-stu-btn" data-phone="${escapeAttr(s.phone)}">Xóa</button>
        </td>
      </tr>
    `).join('');

    studentsTableBody.querySelectorAll('.del-stu-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const updated = window.AppStorage.deleteStudentAccount(btn.dataset.phone);
        renderStudentsTable();
        await window.AppStorage.syncStudentsToGoogleSheet(updated);
        mgrStatusMsg.textContent = '✓ Đã xóa tài khoản.';
      });
    });
  }

  openAccountManagerBtn.addEventListener('click', () => {
    if (!isAdminTeacherUser()) return;
    mgrStatusMsg.textContent = '';
    renderStudentsTable();
    accountManagerModal.classList.remove('hidden');
  });

  document.getElementById('closeAccountManagerBtn').addEventListener('click', () => {
    accountManagerModal.classList.add('hidden');
  });

  createStudentForm.addEventListener('submit', async e => {
    e.preventDefault();
    const rec = window.AppStorage.upsertStudentAccount({
      fullName: mgrFullName.value,
      phone: mgrPhone.value,
      className: mgrClass.value,
      password: mgrPass.value || '123456'
    });
    if (!rec) return;
    mgrFullName.value = '';
    mgrPhone.value = '';
    mgrClass.value = '';
    mgrPass.value = '123456';
    renderStudentsTable();
    const syncRes = await window.AppStorage.syncStudentsToGoogleSheet();
    mgrStatusMsg.textContent = `✓ Đã lưu ${rec.fullName} (${rec.phone})` + (syncRes.synced ? ' & đồng bộ Sheet' : '');
  });

  function exportRowsToExcel(rows, filename) {
    if (window.XLSX) {
      const ws = window.XLSX.utils.json_to_sheet(rows);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'HocSinh');
      window.XLSX.writeFile(wb, filename);
      return true;
    }
    // Fallback CSV UTF-8 BOM nếu chưa tải được XLSX CDN
    const headers = Object.keys(rows[0] || {});
    const csvLines = [
      headers.join(','),
      ...rows.map(r => headers.map(h => `"${String(r[h] || '').replace(/"/g, '""')}"`).join(','))
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename.replace(/\.xlsx$/, '.csv');
    a.click();
    return false;
  }

  document.getElementById('exportTemplateBtn').addEventListener('click', () => {
    const sampleRows = [
      { 'Họ và tên': 'Nguyễn Minh Anh', 'Số điện thoại': '0912345678', 'Lớp': '10B15', 'Mật khẩu': '123456' },
      { 'Họ và tên': 'Trần Quốc Bảo', 'Số điện thoại': '0987654321', 'Lớp': '10B17', 'Mật khẩu': '123456' }
    ];
    exportRowsToExcel(sampleRows, 'Mau_Danh_Sach_Hoc_Sinh.xlsx');
    mgrStatusMsg.textContent = '✓ Đã tải file mẫu danh sách!';
  });

  document.getElementById('exportStudentsBtn').addEventListener('click', () => {
    const list = window.AppStorage.getStudentsList();
    if (list.length === 0) {
      mgrStatusMsg.textContent = 'Danh sách trống, chưa có dữ liệu để xuất.';
      return;
    }
    const rows = list.map(s => ({
      'Họ và tên': s.fullName,
      'Số điện thoại': s.phone,
      'Lớp': s.className || '',
      'Mật khẩu': s.password || '123456'
    }));
    exportRowsToExcel(rows, 'Danh_Sach_Hoc_Sinh_Eng10.xlsx');
    mgrStatusMsg.textContent = `✓ Đã xuất ${rows.length} học sinh ra Excel!`;
  });

  document.getElementById('importExcelInput').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!window.XLSX) {
      mgrStatusMsg.textContent = 'Không tải được thư viện đọc Excel. Vui lòng kiểm tra kết nối mạng.';
      return;
    }
    const reader = new FileReader();
    reader.onload = async evt => {
      try {
        const wb = window.XLSX.read(evt.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawRows = window.XLSX.utils.sheet_to_json(ws, { defval: '' });
        const mapped = rawRows.map(r => {
          const keys = Object.keys(r);
          const getVal = candidates => {
            const k = keys.find(key => candidates.some(c => key.toLowerCase().includes(c)));
            return k ? String(r[k]).trim() : '';
          };
          return {
            fullName: getVal(['họ và tên', 'ho va ten', 'họ tên', 'ho ten', 'name', 'tên']),
            phone: getVal(['điện thoại', 'dien thoai', 'sđt', 'sdt', 'phone']),
            className: getVal(['lớp', 'lop', 'class']),
            password: getVal(['mật khẩu', 'mat khau', 'pass']) || '123456'
          };
        }).filter(x => x.fullName && x.phone);

        const res = window.AppStorage.importStudentsBulk(mapped);
        renderStudentsTable();
        const syncRes = await window.AppStorage.syncStudentsToGoogleSheet();
        mgrStatusMsg.textContent = `✓ Đã nạp: +${res.added} mới, cập nhật ${res.updated} (Tổng: ${res.total})` + (syncRes.synced ? ' & đồng bộ Sheet' : '');
      } catch (err) {
        mgrStatusMsg.textContent = 'Lỗi đọc file Excel: ' + err.message;
      }
      e.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  });

  document.getElementById('openSheetSettingsBtn').addEventListener('click', () => {
    inputWebhookUrl.value = window.AppStorage.getWebhookUrl();
    sheetStatusMsg.textContent = '';
    sheetModal.classList.remove('hidden');
  });

  document.getElementById('closeSheetModalBtn').addEventListener('click', () => {
    sheetModal.classList.add('hidden');
  });

  document.getElementById('saveSheetModalBtn').addEventListener('click', () => {
    window.AppStorage.setWebhookUrl(inputWebhookUrl.value);
    sheetStatusMsg.textContent = '✓ Đã lưu URL Google Sheet! Dữ liệu nộp bài sẽ tự động đồng bộ.';
  });

  // Boot
  initVoices();
  window.AppStorage.fetchStudentsFromGoogleSheet();
  if (!currentStudent) {
    loginModal.classList.remove('hidden');
  }
  renderAll();
})();
