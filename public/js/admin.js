window.UdyanAdmin = (() => {
  let state = {
    tab: 'overview',
    analytics: null,
    resources: [],
    mcqs: [],
    mockTests: [],
    announcements: [],
    students: [],
    messages: [],
    subjects: [],
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function loadAllAdminData(subjects) {
    state.subjects = subjects;
    const [analytics, resData, mcqData, testData, annData, stuData, msgData] = await Promise.all([
      window.UdyanAPI.get('/api/admin/analytics'),
      window.UdyanAPI.get('/api/resources?limit=100'),
      window.UdyanAPI.get('/api/mcqs?includeAnswers=1&limit=200'),
      window.UdyanAPI.get('/api/mock-tests'),
      window.UdyanAPI.get('/api/announcements'),
      window.UdyanAPI.get('/api/admin/students'),
      window.UdyanAPI.get('/api/admin/messages'),
    ]);

    state.analytics = analytics;
    state.resources = resData.resources || [];
    state.mcqs = mcqData.mcqs || [];
    state.mockTests = testData.mock_tests || [];
    state.announcements = annData.announcements || [];
    state.students = stuData.students || [];
    state.messages = msgData.messages || [];
  }

  async function render(root, subjects) {
    const user = window.UdyanApp.getUser();
    if (!user || user.role !== 'admin') {
      root.innerHTML = `
        <section class="section">
          <div class="container">
            <div class="card empty-state">
              <h2>Admin Access Required</h2>
              <p>Please sign in with Harsh Kumar's Admin credentials to access the Udyan Vigyan Admin Dashboard.</p>
              <button class="btn btn-primary" id="admin-login-trigger" type="button">Open Admin Login</button>
            </div>
          </div>
        </section>`;
      document.getElementById('admin-login-trigger')?.addEventListener('click', () => {
        window.UdyanApp.openAuthModal('login');
      });
      return;
    }

    root.innerHTML = `<section class="section"><div class="container"><div class="loading-box">Loading Admin Command Center...</div></div></section>`;
    try {
      await loadAllAdminData(subjects);
      drawDashboard(root);
    } catch (err) {
      root.innerHTML = `<section class="section"><div class="container"><div class="empty-state">Error: ${esc(err.message)}</div></div></section>`;
    }
  }

  function drawDashboard(root) {
    const totals = state.analytics?.totals || {};
    const bySubject = state.analytics?.by_subject || [];

    root.innerHTML = `
      <section class="dashboard-section">
        <div class="container">
          <div class="dash-header">
            <div>
              <span class="badge badge-green">Harsh Kumar • Admin Command Center</span>
              <h1>Udyan Vigyan Management Dashboard</h1>
              <p class="muted-text">Upload Horticulture study PDFs, publish ICAR PYQs, create MCQs & Mock Tests, and manage students.</p>
            </div>
            <button class="btn btn-primary" id="quick-go-upload" type="button">+ Upload New Resource</button>
          </div>

          <div class="dash-tabs" role="tablist">
            ${[
              ['overview', 'Overview'],
              ['resources', `Study Materials (${state.resources.length})`],
              ['mcqs', `MCQ Bank (${state.mcqs.length})`],
              ['tests', `Mock Tests (${state.mockTests.length})`],
              ['announcements', `Announcements (${state.announcements.length})`],
              ['students', `Students (${state.students.length})`],
              ['messages', `Messages (${totals.unread_messages || 0} unread)`],
            ]
              .map(
                ([key, label]) => `
              <button class="dash-tab ${state.tab === key ? 'active' : ''}" data-admin-tab="${key}" type="button">${label}</button>`
              )
              .join('')}
          </div>

          <div class="dash-content" id="admin-tab-body">
            ${renderTabContent(totals, bySubject)}
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.adminTab;
        drawDashboard(root);
      });
    });

    document.getElementById('quick-go-upload')?.addEventListener('click', () => {
      state.tab = 'resources';
      drawDashboard(root);
    });

    bindTabEvents(root);
  }

  function renderTabContent(totals, bySubject) {
    if (state.tab === 'overview') {
      return `
        <div class="kpi-grid">
          <div class="kpi-card"><span>Uploaded Resources</span><strong>${totals.resources || 0}</strong></div>
          <div class="kpi-card"><span>Total Downloads</span><strong>${totals.downloads || 0}</strong></div>
          <div class="kpi-card"><span>Registered Students</span><strong>${totals.students || 0}</strong></div>
          <div class="kpi-card"><span>MCQ Questions</span><strong>${totals.mcqs || 0}</strong></div>
          <div class="kpi-card"><span>Mock Tests</span><strong>${totals.mock_tests || 0}</strong></div>
          <div class="kpi-card"><span>Test Attempts</span><strong>${totals.attempts || 0}</strong></div>
        </div>

        <div class="card table-card">
          <h3>Subject-Wise Content & Engagement Breakdown</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Subject</th>
                  <th>Resources</th>
                  <th>Total Downloads</th>
                  <th>MCQs</th>
                </tr>
              </thead>
              <tbody>
                ${bySubject
                  .map(
                    (s) => `
                  <tr>
                    <td><span class="subject-code-pill">${esc(s.code)}</span></td>
                    <td><strong>${esc(s.name)}</strong></td>
                    <td>${s.resources}</td>
                    <td>${s.downloads}</td>
                    <td>${s.mcqs}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    if (state.tab === 'resources') {
      return `
        <div class="admin-two-col">
          <div class="card form-card">
            <h3>Upload Study Material / PYQ</h3>
            <form id="admin-upload-form" class="stacked-form">
              <label>
                Resource Title *
                <input type="text" name="title" placeholder="e.g., Citrus Rootstocks & Disorders Revision PDF" required />
              </label>
              <div class="form-row-2">
                <label>
                  Subject *
                  <select name="subject_id" required>
                    ${state.subjects.map((s) => `<option value="${s.id}">${s.code}. ${esc(s.name)}</option>`).join('')}
                  </select>
                </label>
                <label>
                  Category *
                  <select name="category" required>
                    <option value="notes">Study Notes</option>
                    <option value="pyq">Previous Year Question (PYQ)</option>
                    <option value="cheatsheet">Revision Cheat Sheet</option>
                    <option value="ebook">E-Book / Compendium</option>
                    <option value="syllabus">Exam Syllabus</option>
                  </select>
                </label>
              </div>
              <div class="form-row-2">
                <label>
                  Target Exam Tag
                  <input type="text" name="exam_tag" value="ICAR AIEEA PG" />
                </label>
                <label>
                  Year
                  <input type="number" name="year" value="2026" min="2010" max="2030" />
                </label>
              </div>
              <label>
                Description
                <textarea name="description" rows="3" placeholder="Brief overview of topics covered in this PDF..."></textarea>
              </label>
              <label class="file-drop-zone" id="file-drop-zone">
                <input type="file" name="file" id="admin-file-input" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg" required />
                <span id="file-drop-label">Drop PDF/DOCX/PPT here or click to browse (max 25 MB)</span>
              </label>
              <label class="checkbox-row">
                <input type="checkbox" name="is_popular" value="1" />
                <span>Feature in "Popular Study Materials" on Homepage</span>
              </label>
              <button class="btn btn-primary" type="submit">Upload & Publish Resource</button>
            </form>
          </div>

          <div class="card table-card">
            <h3>Manage Uploaded Files (${state.resources.length})</h3>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Subject</th>
                    <th>Type</th>
                    <th>Size</th>
                    <th>Downloads</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.resources
                    .map(
                      (r) => `
                    <tr>
                      <td>
                        <strong>${esc(r.title)}</strong>
                        <div class="tiny-meta">${esc(r.exam_tag)} ${r.year ? `• ${r.year}` : ''} ${r.is_popular ? '• ★ Popular' : ''}</div>
                      </td>
                      <td>${esc(r.subject_code)}. ${esc(r.subject_name)}</td>
                      <td><span class="badge badge-cream">${esc(r.category.toUpperCase())}</span></td>
                      <td>${formatBytes(r.file_size)}</td>
                      <td>${r.download_count}</td>
                      <td class="action-cell">
                        <button class="btn btn-outline btn-xs" data-toggle-popular="${r.id}" data-pop="${r.is_popular ? '0' : '1'}" type="button">
                          ${r.is_popular ? 'Unfeature' : 'Feature'}
                        </button>
                        <button class="btn btn-danger btn-xs" data-del-resource="${r.id}" type="button">Delete</button>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (state.tab === 'mcqs') {
      return `
        <div class="admin-two-col">
          <div class="card form-card">
            <h3>Add New Practice MCQ</h3>
            <form id="admin-mcq-form" class="stacked-form">
              <div class="form-row-2">
                <label>
                  Subject *
                  <select name="subject_id" required>
                    ${state.subjects.map((s) => `<option value="${s.id}">${s.code}. ${esc(s.name)}</option>`).join('')}
                  </select>
                </label>
                <label>
                  Difficulty
                  <select name="difficulty">
                    <option value="Easy">Easy</option>
                    <option value="Medium" selected>Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </label>
              </div>
              <label>
                Question *
                <textarea name="question" rows="3" required placeholder="Enter Horticulture MCQ statement..."></textarea>
              </label>
              <div class="form-row-2">
                <label>Option A *<input type="text" name="option_a" required /></label>
                <label>Option B *<input type="text" name="option_b" required /></label>
              </div>
              <div class="form-row-2">
                <label>Option C *<input type="text" name="option_c" required /></label>
                <label>Option D *<input type="text" name="option_d" required /></label>
              </div>
              <div class="form-row-2">
                <label>
                  Correct Option *
                  <select name="correct_option" required>
                    <option value="A">Option A</option>
                    <option value="B">Option B</option>
                    <option value="C">Option C</option>
                    <option value="D">Option D</option>
                  </select>
                </label>
                <label>
                  Exam Reference
                  <input type="text" name="exam_reference" value="ICAR AIEEA PG" />
                </label>
              </div>
              <label>
                Explanation
                <textarea name="explanation" rows="2" placeholder="Explain why this answer is scientifically correct..."></textarea>
              </label>
              <button class="btn btn-primary" type="submit">Add Question to Bank</button>
            </form>
          </div>

          <div class="card table-card">
            <h3>MCQ Question Bank (${state.mcqs.length})</h3>
            <div class="mcq-admin-list">
              ${state.mcqs
                .map(
                  (m, i) => `
                <div class="mcq-admin-item">
                  <div class="mcq-admin-top">
                    <span class="badge badge-green">${esc(m.subject_name)} • ${esc(m.difficulty)}</span>
                    <button class="btn btn-danger btn-xs" data-del-mcq="${m.id}" type="button">Delete</button>
                  </div>
                  <p><strong>#${i + 1}.</strong> ${esc(m.question)}</p>
                  <p class="tiny-meta">Correct: <strong>${m.correct_option}</strong> (${esc(m[`option_${m.correct_option.toLowerCase()}`])})</p>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (state.tab === 'tests') {
      return `
        <div class="admin-two-col">
          <div class="card form-card">
            <h3>Create New Mock Test</h3>
            <form id="admin-test-form" class="stacked-form">
              <label>
                Mock Test Title *
                <input type="text" name="title" required placeholder="e.g., ICAR JRF Pomology Mega Test #02" />
              </label>
              <label>
                Description
                <textarea name="description" rows="2" placeholder="Test instructions & syllabus coverage..."></textarea>
              </label>
              <div class="form-row-2">
                <label>
                  Duration (Minutes)
                  <input type="number" name="duration_minutes" value="20" min="5" max="180" />
                </label>
                <label>
                  Exam Type
                  <input type="text" name="exam_type" value="ICAR AIEEA PG Horticulture" />
                </label>
              </div>
              <div class="form-row-2">
                <label>
                  Marks / Correct
                  <input type="number" name="marks_per_question" value="4" step="0.5" />
                </label>
                <label>
                  Negative Marks
                  <input type="number" name="negative_marks" value="1" step="0.25" />
                </label>
              </div>
              <div class="mcq-picker">
                <strong>Select Questions for this Test (${state.mcqs.length} available):</strong>
                <div class="mcq-picker-list">
                  ${state.mcqs
                    .map(
                      (m) => `
                    <label class="checkbox-row">
                      <input type="checkbox" name="mcq_ids" value="${m.id}" />
                      <span>[${esc(m.subject_code)}] ${esc(m.question.slice(0, 90))}${m.question.length > 90 ? '...' : ''}</span>
                    </label>`
                    )
                    .join('')}
                </div>
              </div>
              <button class="btn btn-primary" type="submit">Publish Mock Test</button>
            </form>
          </div>

          <div class="card table-card">
            <h3>Published Mock Tests</h3>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Title</th><th>Duration</th><th>Questions</th><th>Attempts</th><th>Action</th></tr>
                </thead>
                <tbody>
                  ${state.mockTests
                    .map(
                      (t) => `
                    <tr>
                      <td><strong>${esc(t.title)}</strong><div class="tiny-meta">${esc(t.exam_type)}</div></td>
                      <td>${t.duration_minutes} mins</td>
                      <td>${t.question_count}</td>
                      <td>${t.attempt_count}</td>
                      <td><button class="btn btn-danger btn-xs" data-del-test="${t.id}" type="button">Delete</button></td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (state.tab === 'announcements') {
      return `
        <div class="admin-two-col">
          <div class="card form-card">
            <h3>Post Announcement</h3>
            <form id="admin-ann-form" class="stacked-form">
              <label>Title *<input type="text" name="title" required placeholder="e.g., ICAR AIEEA PG 2026 Application Notice" /></label>
              <label>
                Badge
                <select name="badge">
                  <option value="Important">Important</option>
                  <option value="New Notes">New Notes</option>
                  <option value="Mock Series">Mock Series</option>
                  <option value="Exam Alert">Exam Alert</option>
                </select>
              </label>
              <label>Message *<textarea name="body" rows="3" required></textarea></label>
              <label class="checkbox-row">
                <input type="checkbox" name="is_pinned" value="1" checked />
                <span>Pin to top of announcements</span>
              </label>
              <button class="btn btn-primary" type="submit">Publish Announcement</button>
            </form>
          </div>
          <div class="card table-card">
            <h3>Active Announcements</h3>
            <div class="ann-admin-list">
              ${state.announcements
                .map(
                  (a) => `
                <div class="mcq-admin-item">
                  <div class="mcq-admin-top">
                    <span class="badge badge-green">${esc(a.badge)} ${a.is_pinned ? '• Pinned' : ''}</span>
                    <button class="btn btn-danger btn-xs" data-del-ann="${a.id}" type="button">Delete</button>
                  </div>
                  <strong>${esc(a.title)}</strong>
                  <p>${esc(a.body)}</p>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (state.tab === 'students') {
      return `
        <div class="card table-card">
          <h3>Registered Students (${state.students.length})</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Target Exam</th><th>College / University</th><th>Tests Taken</th><th>Bookmarks</th></tr>
              </thead>
              <tbody>
                ${state.students
                  .map(
                    (s) => `
                  <tr>
                    <td><strong>${esc(s.name)}</strong></td>
                    <td>${esc(s.email)}</td>
                    <td>${esc(s.target_exam)}</td>
                    <td>${esc(s.college || '—')}</td>
                    <td>${s.attempts_count}</td>
                    <td>${s.bookmarks_count}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="card table-card">
        <h3>Student Contact Messages (${state.messages.length})</h3>
        <div class="ann-admin-list">
          ${state.messages
            .map(
              (msg) => `
            <div class="mcq-admin-item">
              <div class="mcq-admin-top">
                <span><strong>${esc(msg.name)}</strong> (${esc(msg.email)}) — <em>${esc(msg.subject)}</em></span>
                <div>
                  <span class="badge ${msg.status === 'unread' ? 'badge-red' : 'badge-green'}">${esc(msg.status)}</span>
                  ${
                    msg.status !== 'resolved'
                      ? `<button class="btn btn-outline btn-xs" data-resolve-msg="${msg.id}" type="button">Mark Resolved</button>`
                      : ''
                  }
                </div>
              </div>
              <p>${esc(msg.message)}</p>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function bindTabEvents(root) {
    const fileInput = document.getElementById('admin-file-input');
    const fileLabel = document.getElementById('file-drop-label');
    fileInput?.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0] && fileLabel) {
        fileLabel.textContent = `Selected: ${fileInput.files[0].name} (${formatBytes(fileInput.files[0].size)})`;
      }
    });

    document.getElementById('admin-upload-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(e.target);
      try {
        await window.UdyanAPI.post('/api/resources', formData);
        window.UdyanApp.toast('Study material uploaded and published!', 'success');
        await render(root, state.subjects);
      } catch (err) {
        window.UdyanApp.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-toggle-popular]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await window.UdyanAPI.patch(`/api/resources/${btn.dataset.togglePopular}`, {
            is_popular: btn.dataset.pop === '1',
          });
          await render(root, state.subjects);
        } catch (err) {
          window.UdyanApp.toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-del-resource]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this resource permanently?')) return;
        try {
          await window.UdyanAPI.del(`/api/resources/${btn.dataset.delResource}`);
          window.UdyanApp.toast('Resource deleted.', 'success');
          await render(root, state.subjects);
        } catch (err) {
          window.UdyanApp.toast(err.message, 'error');
        }
      });
    });

    document.getElementById('admin-mcq-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      try {
        await window.UdyanAPI.post('/api/mcqs', payload);
        window.UdyanApp.toast('MCQ added to question bank!', 'success');
        await render(root, state.subjects);
      } catch (err) {
        window.UdyanApp.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-del-mcq]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this MCQ?')) return;
        try {
          await window.UdyanAPI.del(`/api/mcqs/${btn.dataset.delMcq}`);
          await render(root, state.subjects);
        } catch (err) {
          window.UdyanApp.toast(err.message, 'error');
        }
      });
    });

    document.getElementById('admin-test-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const mcqIds = fd.getAll('mcq_ids').map(Number);
      if (mcqIds.length === 0) {
        window.UdyanApp.toast('Please select at least 1 MCQ for the mock test.', 'error');
        return;
      }
      try {
        await window.UdyanAPI.post('/api/mock-tests', {
          title: fd.get('title'),
          description: fd.get('description'),
          duration_minutes: Number(fd.get('duration_minutes')),
          exam_type: fd.get('exam_type'),
          marks_per_question: Number(fd.get('marks_per_question')),
          negative_marks: Number(fd.get('negative_marks')),
          mcq_ids: mcqIds,
        });
        window.UdyanApp.toast('Mock Test created & published!', 'success');
        await render(root, state.subjects);
      } catch (err) {
        window.UdyanApp.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-del-test]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this mock test?')) return;
        try {
          await window.UdyanAPI.del(`/api/mock-tests/${btn.dataset.delTest}`);
          await render(root, state.subjects);
        } catch (err) {
          window.UdyanApp.toast(err.message, 'error');
        }
      });
    });

    document.getElementById('admin-ann-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await window.UdyanAPI.post('/api/announcements', {
          title: fd.get('title'),
          badge: fd.get('badge'),
          body: fd.get('body'),
          is_pinned: Boolean(fd.get('is_pinned')),
        });
        window.UdyanApp.toast('Announcement published!', 'success');
        await render(root, state.subjects);
      } catch (err) {
        window.UdyanApp.toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-del-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await window.UdyanAPI.del(`/api/announcements/${btn.dataset.delAnn}`);
          await render(root, state.subjects);
        } catch (err) {
          window.UdyanApp.toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-resolve-msg]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await window.UdyanAPI.patch(`/api/admin/messages/${btn.dataset.resolveMsg}`, { status: 'resolved' });
          await render(root, state.subjects);
        } catch (err) {
          window.UdyanApp.toast(err.message, 'error');
        }
      });
    });
  }

  return { render };
})();
