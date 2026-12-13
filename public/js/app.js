window.UdyanApp = (() => {
  let state = {
    user: window.UdyanAPI.getStoredUser(),
    subjects: [],
    stats: {},
    route: 'home',
    subjectSlug: null,
    materialFilter: {
      subject: 'all',
      category: 'all',
      search: '',
    },
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    if (!bytes) return 'PDF';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function toast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('toast-hide');
      setTimeout(() => el.remove(), 300);
    }, 3400);
  }

  function getUser() {
    return state.user;
  }

  async function refreshSession() {
    if (!window.UdyanAPI.getToken()) {
      state.user = null;
      return;
    }
    try {
      const data = await window.UdyanAPI.get('/api/auth/me');
      state.user = data.user;
      window.UdyanAPI.setSession(window.UdyanAPI.getToken(), data.user);
    } catch {
      window.UdyanAPI.clearSession();
      state.user = null;
    }
  }

  function renderNavAuth() {
    const navActions = document.getElementById('nav-actions');
    const drawerActions = document.getElementById('drawer-actions');
    if (!navActions) return;

    const html = state.user
      ? `
        ${
          state.user.role === 'admin'
            ? `<a href="#admin" class="btn btn-primary btn-sm">Admin Dashboard</a>`
            : `<a href="#student" class="btn btn-primary btn-sm">My Dashboard</a>`
        }
        <button class="btn btn-outline btn-sm" id="nav-logout-btn" type="button">Logout</button>
      `
      : `
        <button class="btn btn-outline btn-sm" id="nav-login-btn" type="button">Student Login</button>
        <button class="btn btn-primary btn-sm" id="nav-admin-btn" type="button">Admin Login</button>
      `;

    navActions.innerHTML = html;
    if (drawerActions) drawerActions.innerHTML = html;

    document.querySelectorAll('#nav-login-btn').forEach((b) =>
      b.addEventListener('click', () => openAuthModal('login'))
    );
    document.querySelectorAll('#nav-admin-btn').forEach((b) =>
      b.addEventListener('click', () => openAuthModal('login', 'admin'))
    );
    document.querySelectorAll('#nav-logout-btn').forEach((b) =>
      b.addEventListener('click', () => {
        window.UdyanAPI.clearSession();
        state.user = null;
        renderNavAuth();
        toast('Logged out successfully.', 'success');
        if (state.route === 'admin' || state.route === 'student') {
          window.location.hash = '#home';
        } else {
          routeToCurrent();
        }
      })
    );
  }

  function openAuthModal(tab = 'login', presetRole = null) {
    const modal = document.getElementById('auth-modal');
    modal.hidden = false;
    document.body.classList.add('modal-open');

    const tabs = modal.querySelectorAll('.auth-tab');
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.authTab === tab));

    const body = document.getElementById('auth-modal-body');
    if (tab === 'login') {
      body.innerHTML = `
        <h2 id="auth-modal-title">${presetRole === 'admin' ? 'Admin Login (Harsh Kumar)' : 'Welcome Back to Udyan Vigyan'}</h2>
        <p class="muted-text">Sign in to access saved notes, mock test scorecards, or the Admin Dashboard.</p>
        <form id="login-form" class="stacked-form">
          <label>
            Email Address
            <input type="email" name="email" id="login-email" required placeholder="you@example.com" />
          </label>
          <label>
            Password
            <input type="password" name="password" id="login-password" required placeholder="••••••••" />
          </label>
          <button class="btn btn-primary" type="submit">Sign In</button>
        </form>
        <div class="demo-credentials">
          <span>Quick Fill Demo Accounts:</span>
          <div class="demo-btn-row">
            <button class="btn btn-outline btn-xs" id="fill-student-demo" type="button">Demo Student</button>
            <button class="btn btn-outline btn-xs" id="fill-admin-demo" type="button">Admin (Harsh)</button>
          </div>
        </div>
      `;

      if (presetRole === 'admin') {
        document.getElementById('login-email').value = 'harsh@udyanvigyan.in';
      }

      document.getElementById('fill-student-demo')?.addEventListener('click', () => {
        document.getElementById('login-email').value = 'student@udyanvigyan.in';
        document.getElementById('login-password').value = 'Student@123';
      });
      document.getElementById('fill-admin-demo')?.addEventListener('click', () => {
        document.getElementById('login-email').value = 'harsh@udyanvigyan.in';
        document.getElementById('login-password').value = 'UdyanAdmin@2026';
      });

      document.getElementById('login-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const data = await window.UdyanAPI.post('/api/auth/login', {
            email: fd.get('email'),
            password: fd.get('password'),
          });
          window.UdyanAPI.setSession(data.token, data.user);
          state.user = data.user;
          closeAuthModal();
          renderNavAuth();
          toast(`Welcome, ${data.user.name}!`, 'success');
          if (data.user.role === 'admin') {
            window.location.hash = '#admin';
          } else {
            routeToCurrent();
          }
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    } else {
      body.innerHTML = `
        <h2 id="auth-modal-title">Create Student Account</h2>
        <p class="muted-text">Track your ICAR AIEEA PG Horticulture preparation, bookmarks, and mock test ranks.</p>
        <form id="register-form" class="stacked-form">
          <label>Full Name *<input type="text" name="name" required placeholder="e.g., Ananya Patel" /></label>
          <label>Email Address *<input type="email" name="email" required placeholder="ananya@example.com" /></label>
          <label>Password (min 6 chars) *<input type="password" name="password" required minlength="6" placeholder="Create password" /></label>
          <label>
            Target Examination
            <select name="target_exam">
              <option value="ICAR AIEEA PG Horticulture">ICAR AIEEA PG Horticulture</option>
              <option value="ICAR JRF Horticulture">ICAR JRF Horticulture</option>
              <option value="M.Sc. Horticulture Entrance">M.Sc. Horticulture Entrance</option>
              <option value="State Agriculture / BHU / GBPUAT">State Agriculture / BHU / GBPUAT</option>
            </select>
          </label>
          <label>College / University<input type="text" name="college" placeholder="e.g., IARI / TNAU / PAU / BHU" /></label>
          <button class="btn btn-primary" type="submit">Register & Start Learning</button>
        </form>
      `;

      document.getElementById('register-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const data = await window.UdyanAPI.post('/api/auth/register', Object.fromEntries(fd.entries()));
          window.UdyanAPI.setSession(data.token, data.user);
          state.user = data.user;
          closeAuthModal();
          renderNavAuth();
          toast('Account created! Welcome to Udyan Vigyan.', 'success');
          routeToCurrent();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  }

  function closeAuthModal() {
    document.getElementById('auth-modal').hidden = true;
    document.body.classList.remove('modal-open');
  }

  function openPreviewModal(resource) {
    const modal = document.getElementById('preview-modal');
    const title = document.getElementById('preview-title');
    const subtitle = document.getElementById('preview-subtitle');
    const dlBtn = document.getElementById('preview-download-btn');
    const wrap = document.getElementById('preview-frame-wrap');

    title.textContent = resource.title;
    subtitle.textContent = `${resource.subject_code}. ${resource.subject_name} • ${resource.exam_tag} ${resource.year ? `(${resource.year})` : ''}`;
    dlBtn.href = `/api/resources/${resource.id}/download`;

    const isPdf = (resource.mime_type || '').includes('pdf') || resource.original_name.toLowerCase().endsWith('.pdf');
    const isImg = /\.(png|jpe?g)$/i.test(resource.original_name);

    if (isPdf) {
      wrap.innerHTML = `<iframe class="pdf-iframe" src="/api/resources/${resource.id}/download?inline=1" title="${esc(resource.title)}"></iframe>`;
    } else if (isImg) {
      wrap.innerHTML = `<img class="preview-img" src="/api/resources/${resource.id}/download?inline=1" alt="${esc(resource.title)}" />`;
    } else {
      wrap.innerHTML = `
        <div class="empty-state">
          <p>Inline preview is available for PDF and image files. Click "Download File" above to open <strong>${esc(resource.original_name)}</strong>.</p>
        </div>`;
    }

    modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  function closePreviewModal() {
    const modal = document.getElementById('preview-modal');
    modal.hidden = true;
    document.getElementById('preview-frame-wrap').innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function renderResourceCard(r) {
    const catLabels = {
      notes: 'Study Notes',
      pyq: 'Solved PYQ',
      cheatsheet: 'Cheat Sheet',
      ebook: 'E-Book',
      syllabus: 'Syllabus',
    };
    return `
      <article class="resource-card">
        <div class="resource-card-top">
          <span class="badge badge-green">${esc(r.subject_code)}. ${esc(r.subject_name)}</span>
          <span class="badge badge-cream">${esc(catLabels[r.category] || r.category)}</span>
        </div>
        <h3 class="resource-title">${esc(r.title)}</h3>
        <p class="resource-desc">${esc(r.description)}</p>
        <div class="resource-meta">
          <span>${esc(r.exam_tag)}${r.year ? ` • ${r.year}` : ''}</span>
          <span>${formatBytes(r.file_size)} • ${r.download_count} downloads</span>
        </div>
        <div class="resource-actions">
          <button class="btn btn-outline btn-sm" data-preview-id="${r.id}" type="button">Preview</button>
          <a class="btn btn-primary btn-sm" href="/api/resources/${r.id}/download" target="_blank" rel="noopener">Download PDF</a>
          <button
            class="icon-btn ${r.is_bookmarked ? 'bookmarked' : ''}"
            data-bookmark-id="${r.id}"
            type="button"
            title="${r.is_bookmarked ? 'Remove bookmark' : 'Bookmark for revision'}"
            aria-label="Bookmark resource"
          >
            ${r.is_bookmarked ? '★' : '☆'}
          </button>
        </div>
      </article>
    `;
  }

  function bindResourceCardEvents(container, resourcesList) {
    const map = new Map(resourcesList.map((r) => [r.id, r]));
    container.querySelectorAll('[data-preview-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = map.get(Number(btn.dataset.previewId));
        if (res) openPreviewModal(res);
      });
    });

    container.querySelectorAll('[data-bookmark-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!state.user) {
          toast('Please log in as a student to bookmark study materials.', 'info');
          openAuthModal('login');
          return;
        }
        try {
          const data = await window.UdyanAPI.post(`/api/resources/${btn.dataset.bookmarkId}/bookmark`, {});
          btn.classList.toggle('bookmarked', data.bookmarked);
          btn.textContent = data.bookmarked ? '★' : '☆';
          toast(data.bookmarked ? 'Saved to your bookmarks.' : 'Removed from bookmarks.', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderHome(root) {
    root.innerHTML = `<section class="section"><div class="container"><div class="loading-box">Growing Udyan Vigyan resources...</div></div></section>`;

    const [statsData, popularData, latestData, pyqData, testsData, annData] = await Promise.all([
      window.UdyanAPI.get('/api/admin/stats'),
      window.UdyanAPI.get('/api/resources?popular=1&limit=4'),
      window.UdyanAPI.get('/api/resources?latest=1&limit=4'),
      window.UdyanAPI.get('/api/resources?category=pyq&limit=4'),
      window.UdyanAPI.get('/api/mock-tests'),
      window.UdyanAPI.get('/api/announcements'),
    ]);

    state.stats = statsData;
    const popular = popularData.resources || [];
    const latest = latestData.resources || [];
    const pyqs = pyqData.resources || [];
    const mockTests = testsData.mock_tests || [];
    const announcements = annData.announcements || [];
    await window.UdyanQuiz.loadDailyMcqs('all', 4);

    root.innerHTML = `
      <!-- HERO SECTION -->
      <section class="hero-section">
        <div class="hero-pattern" aria-hidden="true"></div>
        <div class="container hero-grid">
          <div class="hero-content fade-up">
            <div class="hero-eyebrow">
              <span class="pulse-dot"></span>
              UDYAN VIGYAN • By Harsh Kumar • ICAR AIEEA PG & JRF
            </div>
            <h1>Your Complete Guide to Horticulture Success</h1>
            <p class="hero-sub">
              Prepare smarter for ICAR AIEEA PG Horticulture with quality notes, previous year questions, MCQs, mock tests, and expert learning resources.
            </p>
            <div class="hero-cta-group">
              <a href="#materials" class="btn btn-cream">Explore Study Materials</a>
              <a href="#mcqs" class="btn btn-emerald">Practice MCQs</a>
              <a href="#pyqs" class="btn btn-ghost-light">Previous Year Questions</a>
              <button class="btn btn-outline-light" id="hero-login-btn" type="button">
                ${state.user ? (state.user.role === 'admin' ? 'Admin Dashboard' : 'My Student Portal') : 'Student Login'}
              </button>
            </div>
            <div class="hero-stats-strip">
              <div><strong>${statsData.total_resources || 0}+</strong><span>Curated PDFs</span></div>
              <div><strong>${statsData.total_mcqs || 0}+</strong><span>ICAR MCQs</span></div>
              <div><strong>${statsData.total_mock_tests || 0}</strong><span>Mock Tests</span></div>
              <div><strong>${statsData.total_downloads || 0}+</strong><span>Downloads</span></div>
            </div>
          </div>

          <div class="hero-visual fade-up">
            <div class="hero-showcase-card">
              <div class="showcase-header">
                ${window.UdyanLogo.render({ darkBg: false, compact: true })}
                <span class="badge badge-green">2026 Edition</span>
              </div>
              <p class="showcase-tagline">“Learn Horticulture, Grow Your Future.”</p>
              <div class="showcase-pillars">
                <a href="#subjects/pomology" class="pillar-chip"><span>A</span> Pomology (Fruit Science)</a>
                <a href="#subjects/olericulture" class="pillar-chip"><span>B</span> Olericulture (Vegetables)</a>
                <a href="#subjects/floriculture" class="pillar-chip"><span>C</span> Floriculture & Landscaping</a>
                <a href="#subjects/spices-plantation" class="pillar-chip"><span>D</span> Spices & Plantation Crops</a>
              </div>
              <div class="showcase-footer">
                <span>ICAR +4 / -1 CBT Simulator Included</span>
                <a href="#mock-tests">Take Mock →</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 1. POPULAR STUDY MATERIALS -->
      <section class="section" id="sec-popular">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker">01 • Most Downloaded</span>
              <h2>Popular Study Materials</h2>
            </div>
            <a href="#materials" class="btn btn-outline btn-sm">View All Materials →</a>
          </div>
          <div class="cards-grid-2" id="popular-grid">
            ${popular.map(renderResourceCard).join('')}
          </div>
        </div>
      </section>

      <!-- 2. LATEST UPLOADED NOTES -->
      <section class="section section-tinted" id="sec-latest">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker">02 • Fresh From Harsh</span>
              <h2>Latest Uploaded Notes</h2>
            </div>
            <a href="#materials" class="btn btn-outline btn-sm">Browse Library →</a>
          </div>
          <div class="cards-grid-2" id="latest-grid">
            ${latest.map(renderResourceCard).join('')}
          </div>
        </div>
      </section>

      <!-- 3. SUBJECT-WISE LEARNING (A-D) -->
      <section class="section" id="sec-subjects">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker">03 • ICAR Core Divisions</span>
              <h2>Subject-Wise Learning</h2>
              <p class="muted-text">Structured modules across all four pillars of Horticulture for ICAR AIEEA PG & JRF.</p>
            </div>
            <a href="#subjects" class="btn btn-outline btn-sm">Explore Subjects →</a>
          </div>
          <div class="subjects-grid">
            ${state.subjects
              .map((s) => {
                const topics = s.topics || [];
                return `
                <article class="subject-card">
                  <div class="subject-card-head">
                    <span class="subject-letter">${esc(s.code)}</span>
                    <div>
                      <span class="subject-sub">${esc(s.subtitle)}</span>
                      <h3>${esc(s.code)}. ${esc(s.name)}</h3>
                    </div>
                  </div>
                  <p class="subject-desc">${esc(s.description)}</p>
                  <ul class="topic-list">
                    ${topics.slice(0, 3).map((t) => `<li>${esc(t)}</li>`).join('')}
                  </ul>
                  <div class="subject-card-foot">
                    <span class="tiny-meta">${s.resource_count || 0} PDFs • ${s.mcq_count || 0} MCQs</span>
                    <a href="#subjects/${esc(s.slug)}" class="btn btn-primary btn-sm">Open ${esc(s.name)} →</a>
                  </div>
                </article>`;
              })
              .join('')}
          </div>
        </div>
      </section>

      <!-- 4. PREVIOUS YEAR QUESTIONS -->
      <section class="section section-tinted" id="sec-pyqs">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker">04 • Exam Archives</span>
              <h2>Previous Year Questions (PYQs)</h2>
              <p class="muted-text">Solved ICAR AIEEA PG & JRF Horticulture papers with verified answer keys.</p>
            </div>
            <a href="#pyqs" class="btn btn-outline btn-sm">All PYQ Papers →</a>
          </div>
          <div class="cards-grid-2" id="pyq-home-grid">
            ${pyqs.map(renderResourceCard).join('')}
          </div>
        </div>
      </section>

      <!-- 5. DAILY PRACTICE MCQS -->
      <section class="section" id="sec-mcqs">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker">05 • Interactive Practice</span>
              <h2>Daily Practice MCQs</h2>
              <p class="muted-text">Test your concepts with instant scientific explanations.</p>
            </div>
          </div>
          <div id="home-daily-mcq-wrap"></div>
        </div>
      </section>

      <!-- 6. MOCK TEST SERIES -->
      <section class="section section-dark" id="sec-mock-tests">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker kicker-light">06 • CBT Exam Simulator</span>
              <h2>Mock Test Series</h2>
              <p class="light-muted">Timed tests following the official ICAR +4 / -1 negative marking pattern.</p>
            </div>
            <a href="#mock-tests" class="btn btn-outline-light btn-sm">All Mock Tests →</a>
          </div>
          <div class="cards-grid-3">
            ${mockTests
              .map(
                (t) => `
              <article class="mock-card">
                <div class="mock-card-top">
                  <span class="badge badge-cream">${esc(t.exam_type)}</span>
                  <span class="mock-duration">${t.duration_minutes} mins</span>
                </div>
                <h3>${esc(t.title)}</h3>
                <p>${esc(t.description)}</p>
                <div class="mock-specs">
                  <span>${t.question_count} Questions</span>
                  <span>+${t.marks_per_question} / -${t.negative_marks}</span>
                  <span>${t.attempt_count} Attempts</span>
                </div>
                <button class="btn btn-cream" data-start-test="${t.id}" type="button">Start Mock Test →</button>
              </article>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- 7. IMPORTANT ANNOUNCEMENTS -->
      <section class="section" id="sec-announcements">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="section-kicker">07 • Notice Board</span>
              <h2>Important Announcements</h2>
            </div>
          </div>
          <div class="announcements-list">
            ${announcements
              .map(
                (a) => `
              <article class="announcement-card ${a.is_pinned ? 'is-pinned' : ''}">
                <div class="ann-head">
                  <span class="badge ${a.is_pinned ? 'badge-green' : 'badge-cream'}">${esc(a.badge)}</span>
                  <span class="tiny-meta">${new Date(a.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </div>
                <h3>${esc(a.title)}</h3>
                <p>${esc(a.body)}</p>
              </article>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- 8. ABOUT UDYAN VIGYAN -->
      <section class="section section-tinted" id="sec-about">
        <div class="container about-grid">
          <div class="about-card">
            <span class="section-kicker">08 • Our Mission</span>
            <h2>About Udyan Vigyan</h2>
            <p>
              Founded by <strong>Harsh Kumar</strong>, <strong>Udyan Vigyan</strong> (“Learn Horticulture, Grow Your Future.”)
              is a dedicated Horticulture EdTech platform built to simplify preparation for
              <strong>ICAR AIEEA PG Horticulture</strong>, <strong>ICAR JRF</strong>, and state M.Sc. Agriculture entrance exams.
            </p>
            <p>
              Instead of scattered PDFs and unverified answer keys, Udyan Vigyan organizes subject-wise notes across
              Pomology, Olericulture, Floriculture & Landscaping, and Spices & Plantation Crops alongside interactive CBT mock tests.
            </p>
            <div class="about-highlights">
              <div class="highlight-box"><strong>100% Exam-Aligned</strong><span>Based on latest ICAR PG Horticulture syllabus</span></div>
              <div class="highlight-box"><strong>Verified Explanations</strong><span>Scientific reasoning & institute references</span></div>
            </div>
          </div>
          <div class="founder-card">
            <div class="founder-avatar" aria-hidden="true">HK</div>
            <h3>Harsh Kumar</h3>
            <p class="founder-role">Founder & Lead Educator • Udyan Vigyan</p>
            <p class="founder-quote">
              “Strong fundamentals in Pomology, Olericulture, Floriculture, and Plantation Crops turn competitive exams into confidence.”
            </p>
            <div class="founder-tags">
              <span>ICAR AIEEA PG Mentor</span>
              <span>Horticulture Notes</span>
              <span>JRF Test Series</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 9. CONTACT AND SOCIAL MEDIA -->
      <section class="section" id="contact">
        <div class="container contact-grid">
          <div>
            <span class="section-kicker">09 • Reach Out</span>
            <h2>Contact & Social Media</h2>
            <p class="muted-text">
              Have a doubt on a Horticulture topic, want specific study notes uploaded, or need guidance for ICAR AIEEA PG? Send a message directly to Harsh Kumar.
            </p>
            <div class="social-cards">
              <a class="social-card" href="mailto:harsh@udyanvigyan.in">
                <strong>Email</strong>
                <span>harsh@udyanvigyan.in</span>
              </a>
              <a class="social-card" href="#materials">
                <strong>Telegram Study Channel</strong>
                <span>@UdyanVigyanByHarsh</span>
              </a>
              <a class="social-card" href="#mcqs">
                <strong>YouTube Lectures</strong>
                <span>Udyan Vigyan Horticulture</span>
              </a>
              <a class="social-card" href="#mock-tests">
                <strong>Instagram</strong>
                <span>@udyanvigyan.horti</span>
              </a>
            </div>
          </div>

          <div class="card form-card">
            <h3>Send a Message to Harsh</h3>
            <form id="contact-form" class="stacked-form">
              <div class="form-row-2">
                <label>Your Name *<input type="text" name="name" required placeholder="Full Name" /></label>
                <label>Email Address *<input type="email" name="email" required placeholder="you@example.com" /></label>
              </div>
              <label>Subject<input type="text" name="subject" placeholder="e.g., Request for Fruit Breeding Notes" /></label>
              <label>Message *<textarea name="message" rows="4" required placeholder="Write your question or feedback..."></textarea></label>
              <button class="btn btn-primary" type="submit">Send Message</button>
            </form>
          </div>
        </div>
      </section>
    `;

    document.getElementById('hero-login-btn')?.addEventListener('click', () => {
      if (!state.user) openAuthModal('login');
      else if (state.user.role === 'admin') window.location.hash = '#admin';
      else window.location.hash = '#student';
    });

    bindResourceCardEvents(document.getElementById('popular-grid'), popular);
    bindResourceCardEvents(document.getElementById('latest-grid'), latest);
    bindResourceCardEvents(document.getElementById('pyq-home-grid'), pyqs);

    window.UdyanQuiz.renderDailySection(document.getElementById('home-daily-mcq-wrap'), state.subjects, {
      showAllControls: false,
    });

    root.querySelectorAll('[data-start-test]').forEach((btn) => {
      btn.addEventListener('click', () => window.UdyanQuiz.startMockTest(Number(btn.dataset.startTest)));
    });

    document.getElementById('contact-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await window.UdyanAPI.post('/api/admin/contact', Object.fromEntries(fd.entries()));
        toast(res.message, 'success');
        e.target.reset();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function renderMaterialsPage(root, { forcedCategory = null } = {}) {
    if (forcedCategory) state.materialFilter.category = forcedCategory;
    const { subject, category, search } = state.materialFilter;

    root.innerHTML = `<section class="section"><div class="container"><div class="loading-box">Loading Study Library...</div></div></section>`;
    const params = new URLSearchParams({
      subject,
      category,
      search,
      limit: '100',
    });
    const data = await window.UdyanAPI.get(`/api/resources?${params.toString()}`);
    const resources = data.resources || [];

    root.innerHTML = `
      <section class="page-banner">
        <div class="container">
          <span class="section-kicker kicker-light">${forcedCategory === 'pyq' ? 'Exam Question Archives' : 'Udyan Vigyan Digital Library'}</span>
          <h1>${forcedCategory === 'pyq' ? 'Previous Year Questions (PYQs)' : 'Horticulture Study Materials & Notes'}</h1>
          <p class="light-muted">Filter by subject, resource type, or search keywords to preview and download PDFs.</p>
        </div>
      </section>
      <section class="section">
        <div class="container">
          <div class="filter-bar card">
            <input
              type="search"
              id="mat-search-input"
              value="${esc(search)}"
              placeholder="Search Mango, Rootstocks, Cauliflower, ICAR 2024..."
            />
            <select id="mat-subject-select">
              <option value="all">All Subjects (A–D)</option>
              ${state.subjects
                .map((s) => `<option value="${s.slug}" ${subject === s.slug ? 'selected' : ''}>${s.code}. ${esc(s.name)}</option>`)
                .join('')}
            </select>
            <select id="mat-category-select">
              <option value="all" ${category === 'all' ? 'selected' : ''}>All Categories</option>
              <option value="notes" ${category === 'notes' ? 'selected' : ''}>Study Notes</option>
              <option value="pyq" ${category === 'pyq' ? 'selected' : ''}>PYQ Papers</option>
              <option value="cheatsheet" ${category === 'cheatsheet' ? 'selected' : ''}>Cheat Sheets</option>
              <option value="ebook" ${category === 'ebook' ? 'selected' : ''}>E-Books</option>
              <option value="syllabus" ${category === 'syllabus' ? 'selected' : ''}>Syllabus</option>
            </select>
            <button class="btn btn-primary btn-sm" id="mat-apply-btn" type="button">Filter</button>
          </div>

          <div class="results-count">${resources.length} resource(s) available</div>
          <div class="cards-grid-2" id="materials-list-grid">
            ${
              resources.length === 0
                ? '<div class="empty-state">No study materials match your current filter. Try clearing the search box.</div>'
                : resources.map(renderResourceCard).join('')
            }
          </div>
        </div>
      </section>
    `;

    const applyFilters = () => {
      state.materialFilter.search = document.getElementById('mat-search-input').value.trim();
      state.materialFilter.subject = document.getElementById('mat-subject-select').value;
      state.materialFilter.category = document.getElementById('mat-category-select').value;
      renderMaterialsPage(root, { forcedCategory: null });
    };

    document.getElementById('mat-apply-btn')?.addEventListener('click', applyFilters);
    document.getElementById('mat-subject-select')?.addEventListener('change', applyFilters);
    document.getElementById('mat-category-select')?.addEventListener('change', applyFilters);
    document.getElementById('mat-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyFilters();
    });

    bindResourceCardEvents(document.getElementById('materials-list-grid'), resources);
  }

  async function renderSubjectsPage(root, slug = null) {
    const activeSlug = slug || state.subjects[0]?.slug || 'pomology';
    const activeSubject = state.subjects.find((s) => s.slug === activeSlug) || state.subjects[0];

    if (!activeSubject) {
      root.innerHTML = `<section class="section"><div class="container"><div class="empty-state">No subjects loaded.</div></div></section>`;
      return;
    }

    const [resData] = await Promise.all([
      window.UdyanAPI.get(`/api/resources?subject=${encodeURIComponent(activeSubject.slug)}&limit=50`),
      window.UdyanQuiz.loadDailyMcqs(activeSubject.slug, 20),
    ]);
    const resources = resData.resources || [];

    root.innerHTML = `
      <section class="page-banner">
        <div class="container">
          <span class="section-kicker kicker-light">Subject-Wise Study Materials</span>
          <h1>${esc(activeSubject.code)}. ${esc(activeSubject.name)} — ${esc(activeSubject.subtitle)}</h1>
          <p class="light-muted">${esc(activeSubject.description)}</p>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="subject-switcher">
            ${state.subjects
              .map(
                (s) => `
              <a href="#subjects/${esc(s.slug)}" class="subject-pill ${s.slug === activeSubject.slug ? 'active' : ''}">
                <span>${esc(s.code)}</span> ${esc(s.name)}
              </a>`
              )
              .join('')}
          </div>

          <div class="card syllabus-strip">
            <h3>Core Syllabus Focus Areas in ${esc(activeSubject.name)}</h3>
            <div class="syllabus-tags">
              ${(activeSubject.topics || []).map((t) => `<span class="badge badge-green">${esc(t)}</span>`).join('')}
            </div>
          </div>

          <h2 class="sub-block-title">Downloadable Notes & PYQs (${resources.length})</h2>
          <div class="cards-grid-2" id="subject-res-grid">
            ${
              resources.length === 0
                ? '<div class="empty-state">No PDFs uploaded in this subject yet.</div>'
                : resources.map(renderResourceCard).join('')
            }
          </div>

          <h2 class="sub-block-title">Practice MCQs — ${esc(activeSubject.name)}</h2>
          <div id="subject-mcq-wrap"></div>
        </div>
      </section>
    `;

    bindResourceCardEvents(document.getElementById('subject-res-grid'), resources);
    window.UdyanQuiz.renderDailySection(document.getElementById('subject-mcq-wrap'), state.subjects, {
      showAllControls: true,
    });
  }

  async function renderMcqsPage(root) {
    await window.UdyanQuiz.loadDailyMcqs('all', 50);
    root.innerHTML = `
      <section class="page-banner">
        <div class="container">
          <span class="section-kicker kicker-light">Interactive Question Bank</span>
          <h1>Daily Practice MCQs</h1>
          <p class="light-muted">Practice ICAR AIEEA PG & JRF Horticulture questions with instant answer checking and scientific explanations.</p>
        </div>
      </section>
      <section class="section">
        <div class="container" id="full-mcq-container"></div>
      </section>
    `;
    window.UdyanQuiz.renderDailySection(document.getElementById('full-mcq-container'), state.subjects, {
      showAllControls: true,
    });
  }

  async function renderMockTestsPage(root) {
    const data = await window.UdyanAPI.get('/api/mock-tests');
    const tests = data.mock_tests || [];
    root.innerHTML = `
      <section class="page-banner">
        <div class="container">
          <span class="section-kicker kicker-light">CBT Exam Simulator</span>
          <h1>ICAR Horticulture Mock Test Series</h1>
          <p class="light-muted">Real-time countdown timer, question palette, mark-for-review, and +4 / -1 negative marking analysis.</p>
        </div>
      </section>
      <section class="section">
        <div class="container">
          <div class="cards-grid-3">
            ${tests
              .map(
                (t) => `
              <article class="mock-card mock-card-light">
                <div class="mock-card-top">
                  <span class="badge badge-green">${esc(t.exam_type)}</span>
                  <span class="mock-duration">${t.duration_minutes} mins</span>
                </div>
                <h3>${esc(t.title)}</h3>
                <p>${esc(t.description)}</p>
                <div class="mock-specs">
                  <span>${t.question_count} Questions</span>
                  <span>+${t.marks_per_question} / -${t.negative_marks}</span>
                  <span>${t.attempt_count} Attempts</span>
                </div>
                <button class="btn btn-primary" data-start-test="${t.id}" type="button">Launch Test Simulator →</button>
              </article>`
              )
              .join('')}
          </div>
        </div>
      </section>
    `;
    root.querySelectorAll('[data-start-test]').forEach((btn) => {
      btn.addEventListener('click', () => window.UdyanQuiz.startMockTest(Number(btn.dataset.startTest)));
    });
  }

  async function renderStudentPortal(root) {
    if (!state.user) {
      openAuthModal('login');
      root.innerHTML = `<section class="section"><div class="container"><div class="empty-state">Please log in to view your Student Dashboard.</div></div></section>`;
      return;
    }

    const data = await window.UdyanAPI.get('/api/admin/student/dashboard');
    const bookmarks = data.bookmarks || [];
    const attempts = data.attempts || [];

    const avgPct =
      attempts.length > 0
        ? Math.round(
            attempts.reduce((acc, a) => acc + (a.total_marks > 0 ? (a.score / a.total_marks) * 100 : 0), 0) /
              attempts.length
          )
        : 0;

    root.innerHTML = `
      <section class="dashboard-section">
        <div class="container">
          <div class="dash-header">
            <div>
              <span class="badge badge-green">Student Portal • ${esc(state.user.target_exam)}</span>
              <h1>Welcome, ${esc(state.user.name)}</h1>
              <p class="muted-text">${esc(state.user.college || 'ICAR AIEEA PG Horticulture Aspirant')}</p>
            </div>
            <a href="#mock-tests" class="btn btn-primary">Take a Mock Test →</a>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card"><span>Mock Tests Attempted</span><strong>${attempts.length}</strong></div>
            <div class="kpi-card"><span>Average Score %</span><strong>${avgPct}%</strong></div>
            <div class="kpi-card"><span>Bookmarked Notes</span><strong>${bookmarks.length}</strong></div>
          </div>

          <div class="card table-card">
            <h3>My Mock Test History</h3>
            ${
              attempts.length === 0
                ? '<p class="muted-text">No mock tests attempted yet. Launch a mock test from the Mock Test Series page!</p>'
                : `<div class="table-wrap">
                    <table class="data-table">
                      <thead><tr><th>Test Name</th><th>Score</th><th>Correct / Wrong</th><th>Date</th></tr></thead>
                      <tbody>
                        ${attempts
                          .map(
                            (a) => `
                          <tr>
                            <td><strong>${esc(a.test_title)}</strong></td>
                            <td><strong>${a.score} / ${a.total_marks}</strong></td>
                            <td>${a.correct_count} ✓ / ${a.wrong_count} ✗</td>
                            <td>${new Date(a.completed_at).toLocaleString('en-IN')}</td>
                          </tr>`
                          )
                          .join('')}
                      </tbody>
                    </table>
                  </div>`
            }
          </div>

          <h2 class="sub-block-title">Saved Study Materials (${bookmarks.length})</h2>
          <div class="cards-grid-2" id="student-bookmarks-grid">
            ${
              bookmarks.length === 0
                ? '<div class="empty-state">Click the star (☆) icon on any PDF note or PYQ to save it here for quick revision.</div>'
                : bookmarks.map((b) => renderResourceCard({ ...b, is_bookmarked: true })).join('')
            }
          </div>
        </div>
      </section>
    `;

    bindResourceCardEvents(document.getElementById('student-bookmarks-grid'), bookmarks);
  }

  async function routeToCurrent() {
    const rawHash = (window.location.hash || '#home').replace(/^#/, '');
    const [route, param] = rawHash.split('/');
    state.route = route || 'home';
    state.subjectSlug = param || null;

    document.querySelectorAll('.nav-link').forEach((link) => {
      link.classList.toggle('active', link.dataset.route === state.route);
    });

    const drawer = document.getElementById('mobile-drawer');
    if (drawer) drawer.hidden = true;

    const root = document.getElementById('app-root');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (state.route === 'materials') {
      await renderMaterialsPage(root, { forcedCategory: 'all' });
    } else if (state.route === 'pyqs') {
      await renderMaterialsPage(root, { forcedCategory: 'pyq' });
    } else if (state.route === 'subjects') {
      await renderSubjectsPage(root, state.subjectSlug);
    } else if (state.route === 'mcqs') {
      await renderMcqsPage(root);
    } else if (state.route === 'mock-tests') {
      await renderMockTestsPage(root);
    } else if (state.route === 'admin') {
      await window.UdyanAdmin.render(root, state.subjects);
    } else if (state.route === 'student') {
      await renderStudentPortal(root);
    } else {
      await renderHome(root);
      if (state.route === 'contact') {
        setTimeout(() => {
          document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    }
  }

  async function init() {
    document.getElementById('nav-brand-link').innerHTML = window.UdyanLogo.render({ darkBg: false });
    document.getElementById('footer-logo').innerHTML = window.UdyanLogo.render({ darkBg: true });

    await refreshSession();
    renderNavAuth();

    try {
      const subData = await window.UdyanAPI.get('/api/resources/subjects');
      state.subjects = subData.subjects || [];
    } catch (err) {
      toast('Could not load subjects from server.', 'error');
    }

    // Bind modals & mobile menu
    document.getElementById('auth-modal-close')?.addEventListener('click', closeAuthModal);
    document.getElementById('preview-modal-close')?.addEventListener('click', closePreviewModal);
    document.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => openAuthModal(tab.dataset.authTab));
    });

    const menuBtn = document.getElementById('mobile-menu-btn');
    const drawer = document.getElementById('mobile-drawer');
    menuBtn?.addEventListener('click', () => {
      const isHidden = drawer.hidden;
      drawer.hidden = !isHidden;
      menuBtn.setAttribute('aria-expanded', String(isHidden));
    });

    window.addEventListener('hashchange', routeToCurrent);
    await routeToCurrent();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    getUser,
    openAuthModal,
    toast,
  };
})();
