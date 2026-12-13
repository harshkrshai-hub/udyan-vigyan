window.UdyanQuiz = (() => {
  let dailyState = {
    mcqs: [],
    answers: {},
    streak: 0,
    score: 0,
    subjectFilter: 'all',
  };

  let runnerState = {
    test: null,
    questions: [],
    currentIndex: 0,
    answers: {},
    markedForReview: new Set(),
    secondsLeft: 0,
    timerId: null,
    startedAt: 0,
    result: null,
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadDailyMcqs(subject = 'all', limit = 6) {
    dailyState.subjectFilter = subject;
    const data = await window.UdyanAPI.get(
      `/api/mcqs?daily=1&subject=${encodeURIComponent(subject)}&limit=${limit}`
    );
    dailyState.mcqs = data.mcqs || [];
    return dailyState.mcqs;
  }

  function renderDailySection(container, subjects = [], { showAllControls = false } = {}) {
    if (!container) return;
    const answeredCount = Object.keys(dailyState.answers).length;
    const correctCount = Object.values(dailyState.answers).filter((a) => a.is_correct).length;

    container.innerHTML = `
      <div class="quiz-toolbar">
        <div class="pill-filters">
          <button class="filter-pill ${dailyState.subjectFilter === 'all' ? 'active' : ''}" data-quiz-subj="all" type="button">All Subjects</button>
          ${subjects
            .map(
              (s) => `
            <button class="filter-pill ${dailyState.subjectFilter === s.slug ? 'active' : ''}" data-quiz-subj="${s.slug}" type="button">
              ${s.code}. ${escapeHtml(s.name)}
            </button>`
            )
            .join('')}
        </div>
        <div class="quiz-score-badge">
          <span>Score: <strong>${correctCount}/${dailyState.mcqs.length}</strong></span>
          <span>Answered: <strong>${answeredCount}</strong></span>
        </div>
      </div>
      <div class="mcq-grid">
        ${
          dailyState.mcqs.length === 0
            ? '<div class="empty-state">No MCQs found for this subject yet. Check back soon or add questions from the Admin Dashboard.</div>'
            : dailyState.mcqs
                .map((q, idx) => {
                  const ans = dailyState.answers[q.id];
                  return `
                  <article class="mcq-card" data-mcq-id="${q.id}">
                    <div class="mcq-meta">
                      <span class="badge badge-green">${escapeHtml(q.subject_name)}</span>
                      <span class="badge badge-cream">${escapeHtml(q.difficulty)} • ${escapeHtml(q.exam_reference)}</span>
                    </div>
                    <h4 class="mcq-question"><span class="mcq-num">Q${idx + 1}.</span> ${escapeHtml(q.question)}</h4>
                    <div class="mcq-options">
                      ${['A', 'B', 'C', 'D']
                        .map((opt) => {
                          const text = q[`option_${opt.toLowerCase()}`];
                          let cls = 'mcq-option-btn';
                          if (ans) {
                            if (opt === ans.correct_option) cls += ' correct';
                            else if (opt === ans.selected_option && !ans.is_correct) cls += ' wrong';
                          }
                          return `
                            <button class="${cls}" type="button" data-mcq-id="${q.id}" data-opt="${opt}" ${ans ? 'disabled' : ''}>
                              <span class="opt-key">${opt}</span>
                              <span class="opt-val">${escapeHtml(text)}</span>
                            </button>`;
                        })
                        .join('')}
                    </div>
                    ${
                      ans
                        ? `<div class="mcq-explanation ${ans.is_correct ? 'is-right' : 'is-wrong'}">
                             <strong>${ans.is_correct ? 'Correct!' : `Incorrect — Answer is ${ans.correct_option}`}</strong>
                             <p>${escapeHtml(ans.explanation || 'Explanation verified for ICAR Horticulture syllabus.')}</p>
                           </div>`
                        : ''
                    }
                  </article>`;
                })
                .join('')
        }
      </div>
      ${
        !showAllControls
          ? `<div class="section-cta-row">
               <a href="#mcqs" class="btn btn-outline">Open Full Practice Bank →</a>
             </div>`
          : ''
      }
    `;

    container.querySelectorAll('[data-quiz-subj]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const subj = btn.dataset.quizSubj;
        await loadDailyMcqs(subj, showAllControls ? 50 : 4);
        renderDailySection(container, subjects, { showAllControls });
      });
    });

    container.querySelectorAll('.mcq-option-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mcqId = Number(btn.dataset.mcqId);
        const opt = btn.dataset.opt;
        if (dailyState.answers[mcqId]) return;
        try {
          const result = await window.UdyanAPI.post(`/api/mcqs/${mcqId}/check`, {
            selected_option: opt,
          });
          dailyState.answers[mcqId] = result;
          renderDailySection(container, subjects, { showAllControls });
        } catch (err) {
          window.UdyanApp?.toast(err.message, 'error');
        }
      });
    });
  }

  function formatTimer(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function stopTimer() {
    if (runnerState.timerId) {
      clearInterval(runnerState.timerId);
      runnerState.timerId = null;
    }
  }

  async function startMockTest(testId) {
    try {
      const data = await window.UdyanAPI.get(`/api/mock-tests/${testId}`);
      if (!data.questions || data.questions.length === 0) {
        window.UdyanApp?.toast('This mock test has no questions yet.', 'error');
        return;
      }

      stopTimer();
      runnerState = {
        test: data.mock_test,
        questions: data.questions,
        currentIndex: 0,
        answers: {},
        markedForReview: new Set(),
        secondsLeft: (data.mock_test.duration_minutes || 20) * 60,
        timerId: null,
        startedAt: Date.now(),
        result: null,
      };

      const modal = document.getElementById('test-modal');
      modal.hidden = false;
      document.body.classList.add('modal-open');

      runnerState.timerId = setInterval(() => {
        if (runnerState.secondsLeft <= 1) {
          runnerState.secondsLeft = 0;
          submitMockTest(true);
          return;
        }
        runnerState.secondsLeft -= 1;
        const timerEl = document.getElementById('cbt-timer-display');
        if (timerEl) {
          timerEl.textContent = formatTimer(runnerState.secondsLeft);
          if (runnerState.secondsLeft < 60) timerEl.classList.add('timer-urgent');
        }
      }, 1000);

      renderTestRunner();
    } catch (err) {
      window.UdyanApp?.toast(err.message, 'error');
    }
  }

  async function submitMockTest(autoSubmitted = false) {
    stopTimer();
    const timeTaken = Math.round((Date.now() - runnerState.startedAt) / 1000);
    try {
      const data = await window.UdyanAPI.post(`/api/mock-tests/${runnerState.test.id}/submit`, {
        answers: runnerState.answers,
        time_taken_seconds: timeTaken,
      });
      runnerState.result = data;
      renderTestResult(autoSubmitted);
    } catch (err) {
      window.UdyanApp?.toast(err.message, 'error');
    }
  }

  function closeMockTestModal() {
    stopTimer();
    const modal = document.getElementById('test-modal');
    if (modal) modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function renderTestRunner() {
    const container = document.getElementById('test-runner-container');
    if (!container || !runnerState.test) return;

    const q = runnerState.questions[runnerState.currentIndex];
    const selected = runnerState.answers[String(q.id)] || null;
    const isMarked = runnerState.markedForReview.has(q.id);

    container.innerHTML = `
      <div class="cbt-shell">
        <div class="cbt-topbar">
          <div>
            <span class="badge badge-cream">${escapeHtml(runnerState.test.exam_type)}</span>
            <h3 id="test-runner-title">${escapeHtml(runnerState.test.title)}</h3>
          </div>
          <div class="cbt-topbar-right">
            <div class="cbt-timer" id="cbt-timer-display">${formatTimer(runnerState.secondsLeft)}</div>
            <button class="btn btn-primary btn-sm" id="cbt-submit-btn" type="button">Submit Test</button>
            <button class="modal-close-inline" id="cbt-exit-btn" type="button" aria-label="Exit test">×</button>
          </div>
        </div>

        <div class="cbt-body">
          <div class="cbt-question-pane">
            <div class="cbt-q-header">
              <span class="cbt-q-index">Question ${runnerState.currentIndex + 1} of ${runnerState.questions.length}</span>
              <span class="badge badge-green">${escapeHtml(q.subject_name)} • +${runnerState.test.marks_per_question} / -${runnerState.test.negative_marks}</span>
            </div>
            <p class="cbt-q-text">${escapeHtml(q.question)}</p>

            <div class="cbt-options">
              ${['A', 'B', 'C', 'D']
                .map((opt) => {
                  const val = q[`option_${opt.toLowerCase()}`];
                  return `
                  <button class="cbt-option ${selected === opt ? 'selected' : ''}" data-cbt-opt="${opt}" type="button">
                    <span class="opt-key">${opt}</span>
                    <span class="opt-val">${escapeHtml(val)}</span>
                  </button>`;
                })
                .join('')}
            </div>

            <div class="cbt-footer-controls">
              <div class="cbt-left-btns">
                <button class="btn btn-outline btn-sm" id="cbt-clear-btn" type="button">Clear Response</button>
                <button class="btn btn-outline btn-sm" id="cbt-mark-btn" type="button">
                  ${isMarked ? 'Unmark Review' : 'Mark for Review'}
                </button>
              </div>
              <div class="cbt-nav-btns">
                <button class="btn btn-outline btn-sm" id="cbt-prev-btn" type="button" ${runnerState.currentIndex === 0 ? 'disabled' : ''}>← Previous</button>
                <button class="btn btn-primary btn-sm" id="cbt-next-btn" type="button" ${runnerState.currentIndex === runnerState.questions.length - 1 ? 'disabled' : ''}>Save & Next →</button>
              </div>
            </div>
          </div>

          <aside class="cbt-palette-pane">
            <h4>Question Palette</h4>
            <div class="cbt-legend">
              <span><i class="dot dot-answered"></i> Answered</span>
              <span><i class="dot dot-review"></i> Marked</span>
              <span><i class="dot dot-unseen"></i> Unanswered</span>
            </div>
            <div class="cbt-palette-grid">
              ${runnerState.questions
                .map((item, idx) => {
                  const isAns = Boolean(runnerState.answers[String(item.id)]);
                  const isRev = runnerState.markedForReview.has(item.id);
                  const cls = [
                    'palette-num',
                    idx === runnerState.currentIndex ? 'current' : '',
                    isRev ? 'review' : isAns ? 'answered' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return `<button class="${cls}" data-palette-idx="${idx}" type="button">${idx + 1}</button>`;
                })
                .join('')}
            </div>
          </aside>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-cbt-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runnerState.answers[String(q.id)] = btn.dataset.cbtOpt;
        renderTestRunner();
      });
    });

    container.querySelectorAll('[data-palette-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runnerState.currentIndex = Number(btn.dataset.paletteIdx);
        renderTestRunner();
      });
    });

    document.getElementById('cbt-clear-btn')?.addEventListener('click', () => {
      delete runnerState.answers[String(q.id)];
      renderTestRunner();
    });

    document.getElementById('cbt-mark-btn')?.addEventListener('click', () => {
      if (runnerState.markedForReview.has(q.id)) runnerState.markedForReview.delete(q.id);
      else runnerState.markedForReview.add(q.id);
      renderTestRunner();
    });

    document.getElementById('cbt-prev-btn')?.addEventListener('click', () => {
      if (runnerState.currentIndex > 0) {
        runnerState.currentIndex -= 1;
        renderTestRunner();
      }
    });

    document.getElementById('cbt-next-btn')?.addEventListener('click', () => {
      if (runnerState.currentIndex < runnerState.questions.length - 1) {
        runnerState.currentIndex += 1;
        renderTestRunner();
      }
    });

    document.getElementById('cbt-submit-btn')?.addEventListener('click', () => {
      if (confirm('Submit your mock test and view detailed ICAR scorecard?')) {
        submitMockTest(false);
      }
    });

    document.getElementById('cbt-exit-btn')?.addEventListener('click', () => {
      if (confirm('Exit this mock test? Your current progress will not be submitted.')) {
        closeMockTestModal();
      }
    });
  }

  function renderTestResult(autoSubmitted) {
    const container = document.getElementById('test-runner-container');
    const res = runnerState.result;
    if (!container || !res) return;

    const { summary, review, saved } = res;

    container.innerHTML = `
      <div class="cbt-result-shell">
        <div class="cbt-topbar">
          <div>
            <span class="badge badge-green">${autoSubmitted ? 'Time Up • Auto Submitted' : 'Mock Test Completed'}</span>
            <h3>${escapeHtml(res.mock_test.title)}</h3>
          </div>
          <button class="btn btn-primary btn-sm" id="cbt-close-result" type="button">Done & Close</button>
        </div>

        <div class="cbt-result-body">
          ${
            !saved
              ? `<div class="alert-banner">
                   Log in as a Student to save your mock test scores and track accuracy over time in your dashboard.
                 </div>`
              : `<div class="alert-banner alert-success">Scorecard saved to your Student Dashboard!</div>`
          }

          <div class="result-kpi-grid">
            <div class="kpi-card">
              <span>Net Score</span>
              <strong>${summary.score} / ${summary.total_marks}</strong>
            </div>
            <div class="kpi-card">
              <span>Accuracy</span>
              <strong>${summary.accuracy}%</strong>
            </div>
            <div class="kpi-card">
              <span>Correct</span>
              <strong class="text-green">${summary.correct_count}</strong>
            </div>
            <div class="kpi-card">
              <span>Wrong (-${res.mock_test.negative_marks})</span>
              <strong class="text-red">${summary.wrong_count}</strong>
            </div>
            <div class="kpi-card">
              <span>Unattempted</span>
              <strong>${summary.unattempted_count}</strong>
            </div>
          </div>

          <h4 class="review-heading">Detailed Answer Key & Explanations</h4>
          <div class="review-list">
            ${review
              .map(
                (item, idx) => `
              <div class="review-card ${item.selected_option ? (item.is_correct ? 'rev-correct' : 'rev-wrong') : 'rev-skip'}">
                <div class="review-top">
                  <span><strong>Q${idx + 1}.</strong> ${escapeHtml(item.subject_name)}</span>
                  <span class="badge ${item.selected_option ? (item.is_correct ? 'badge-green' : 'badge-red') : 'badge-cream'}">
                    ${item.selected_option ? (item.is_correct ? 'Correct (+4)' : `Wrong (Selected ${item.selected_option})`) : 'Skipped (0)'}
                  </span>
                </div>
                <p class="review-q">${escapeHtml(item.question)}</p>
                <p class="review-ans">
                  <strong>Correct Answer:</strong> (${item.correct_option}) ${escapeHtml(item[`option_${item.correct_option.toLowerCase()}`])}
                </p>
                <p class="review-exp">${escapeHtml(item.explanation)}</p>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('cbt-close-result')?.addEventListener('click', closeMockTestModal);
  }

  return {
    loadDailyMcqs,
    renderDailySection,
    startMockTest,
    closeMockTestModal,
  };
})();
