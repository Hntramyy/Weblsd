(function () {
  "use strict";

  const content = document.getElementById("main-content");
  const titleNode = document.getElementById("page-title");
  const searchInput = document.getElementById("global-search");
  const toastNode = document.getElementById("toast");
  const storageKey = "lsd-study-progress-v1";
  const data = window.LSD_STUDY_DATA;
  let toastTimer;
  let filterText = "";
  let session = null;
  let currentView = "dashboard";

  const pageTitles = {
    dashboard: "Tổng quan",
    sets: "Danh sách bộ đề",
    textbook: "Đề từ giáo trình",
    lms: "Đề LMS",
    wrong: "Câu cần ôn lại",
    history: "Lịch sử làm bài"
  };

  function initialProgress() {
    return { history: [], wrongIds: [] };
  }

  function loadProgress() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return initialProgress();
      const parsed = JSON.parse(saved);
      return {
        history: Array.isArray(parsed.history) ? parsed.history : [],
        wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds : []
      };
    } catch (error) {
      showToast("Không đọc được tiến độ đã lưu. Bạn vẫn có thể ôn tập, nhưng lịch sử cũ chưa được nạp.", true);
      return initialProgress();
    }
  }

  let progress = loadProgress();

  function saveProgress() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch (error) {
      showToast("Không thể lưu tiến độ trên trình duyệt này. Hãy kiểm tra dung lượng lưu trữ.", true);
    }
    updateNavCounts();
  }

  function showToast(message, isError) {
    toastNode.textContent = message;
    toastNode.classList.toggle("is-error", Boolean(isError));
    toastNode.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastNode.classList.remove("is-visible"); }, 3400);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Thời điểm không xác định";
    return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function allQuestions() {
    return data.sets.reduce(function (items, set) {
      return items.concat(set.questions.map(function (question) {
        return Object.assign({ setId: set.id, setTitle: set.title, sourcePath: set.sourcePath }, question);
      }));
    }, []);
  }

  const questions = allQuestions();
  const questionById = new Map(questions.map(function (question) { return [question.id, question]; }));
  const setById = new Map(data.sets.map(function (set) { return [set.id, set]; }));

  function updateNavCounts() {
    const setCount = document.getElementById("set-count");
    const wrongCount = document.getElementById("wrong-count");
    if (setCount) setCount.textContent = data ? data.sets.filter(function (s) { return !s.isTextbookSet && !s.isLmsSet; }).length : "0";
    const tbCount = document.getElementById("textbook-count");
    if (tbCount) tbCount.textContent = data ? data.sets.filter(function (s) { return s.isTextbookSet; }).length : "0";
    const lmsCount = document.getElementById("lms-count");
    if (lmsCount) lmsCount.textContent = data ? data.sets.filter(function (s) { return s.isLmsSet; }).length : "0";
    if (wrongCount) wrongCount.textContent = progress.wrongIds.length;
  }

  function setView(view) {
    session = null;
    currentView = view;
    document.querySelectorAll(".nav-item").forEach(function (button) {
      button.classList.toggle("is-active", button.dataset.view === view);
    });
    document.querySelector(".sidebar").classList.remove("is-open");
    titleNode.textContent = pageTitles[view] || "Ôn tập";
    render();
  }

  function render() {
    if (!data || !Array.isArray(data.sets)) {
      content.innerHTML = '<div class="empty-state"><div class="empty-icon">!</div><h3>Không tải được dữ liệu bộ đề</h3><p>Hãy kiểm tra tệp study-data.js đang nằm cùng thư mục với index.html.</p></div>';
      return;
    }
    if (session) {
      if (session.finished) renderResult();
      else renderQuiz();
      return;
    }
    if (currentView === "dashboard") renderDashboard();
    else if (currentView === "sets") renderSets("files");
    else if (currentView === "textbook") renderSets("textbook");
    else if (currentView === "lms") renderSets("lms");
    else if (currentView === "wrong") renderWrong();
    else if (currentView === "history") renderHistory();
    else renderDashboard();
  }

  function renderDashboard() {
    const attempts = progress.history.length;
    const knownTotal = questions.filter(function (q) { return Number.isInteger(q.correctIndex) || q.kind === "flashcard"; }).length;
    const wrongCount = progress.wrongIds.length;
    const latest = progress.history.slice(0, 4);
    const featuredSets = data.sets.slice(0, 3);
    const recentMarkup = latest.length ? latest.map(renderActivity).join("") :
      '<div class="empty-state"><div class="empty-icon">◷</div><h3>Chưa có bài làm nào</h3><p>Bắt đầu từ một bộ đề hoặc trộn câu hỏi để tạo lượt ôn đầu tiên.</p></div>';
    content.innerHTML = `
      <section class="welcome">
        <div class="welcome-copy">
          <span class="welcome-tag">✦ &nbsp; HỌC THEO NHỊP CỦA BẠN</span>
          <h2>Mỗi câu đúng thêm một bước vững vàng.</h2>
          <p>Chọn bộ đề theo chương, luyện lại câu sai, hoặc trộn toàn bộ câu hỏi để ôn tập tổng hợp.</p>
          <div class="welcome-actions">
            <button class="button button-lime" data-view="sets">Khám phá bộ đề <span aria-hidden="true">→</span></button>
            <button class="button button-light" data-action="shuffle-all">Trộn đề tổng hợp</button>
          </div>
        </div>
        <div class="welcome-graphic" aria-hidden="true"><div class="book-illustration"><span>LS</span><small>ÔN TẬP</small></div></div>
      </section>

      <section class="stats-grid" aria-label="Thống kê học tập">
        <div class="stat-card"><span class="stat-icon">▤</span><span><strong class="stat-value">${data.sets.length}</strong><small class="stat-label">Bộ đề có câu hỏi</small></span></div>
        <div class="stat-card"><span class="stat-icon lime">✳</span><span><strong class="stat-value">${questions.length.toLocaleString("vi-VN")}</strong><small class="stat-label">Câu đã nhập</small></span></div>
        <div class="stat-card"><span class="stat-icon orange">◷</span><span><strong class="stat-value">${attempts}</strong><small class="stat-label">Lượt làm bài</small></span></div>
        <div class="stat-card"><span class="stat-icon rose">↻</span><span><strong class="stat-value">${wrongCount}</strong><small class="stat-label">Câu cần xem lại</small></span></div>
      </section>

      <div class="section-heading">
        <div><h2>Bắt đầu ôn tập</h2><p>Mở một bộ đề và làm theo tiến độ của bạn.</p></div>
        <button class="text-button" data-view="sets">Xem tất cả bộ đề →</button>
      </div>
      <section class="set-grid">${featuredSets.map(renderSetCard).join("")}</section>

      <section class="two-column">
        <div>
          <div class="section-heading"><div><h2>Lịch sử gần đây</h2><p>Các lượt làm bài gần nhất trên thiết bị này.</p></div><button class="text-button" data-view="history">Xem lịch sử →</button></div>
          <div class="panel"><div class="activity-list">${recentMarkup}</div></div>
        </div>
        <div>
          <div class="section-heading"><div><h2>Về đáp án & giải thích</h2><p>Dữ liệu được đối chiếu với tài liệu của bạn.</p></div></div>
          <div class="note-box"><span class="note-icon">ⓘ</span><div><strong>Không tự đoán đáp án</strong>Một số file chỉ có câu hỏi và lựa chọn, không kèm đáp án. Ở các câu đó, bạn có thể tự đánh dấu đúng/sai sau khi đối chiếu phần trích giáo trình.</div></div>
          <div class="note-box" style="margin-top:9px"><span class="note-icon">▧</span><div><strong>Giải thích có nguồn</strong>Mỗi câu hiển thị đoạn trích liên quan từ giáo trình và số trang PDF để bạn đọc lại ngữ cảnh.</div></div>
        </div>
      </section>`;
  }

  function renderActivity(attempt) {
    const score = attempt.gradedCount ? Math.round((attempt.correct / attempt.gradedCount) * 100) : null;
    const scoreText = score === null ? "—" : score + "%";
    return `<div class="activity-row">
      <div><div class="activity-title">${escapeHtml(attempt.title)}</div><div class="activity-meta">${escapeHtml(formatDate(attempt.finishedAt))} · ${attempt.total} câu</div></div>
      <div class="activity-score">${scoreText}</div>
    </div>`;
  }

  function renderSetCard(set) {
    const count = set.questions.length;
    const hasKey = set.questions.some(function (q) { return Number.isInteger(q.correctIndex); });
    const isFlash = set.questions.some(function (q) { return q.kind === "flashcard"; });
    const tag = isFlash ? '<span class="tag tag-flash">Có thẻ hỏi–đáp</span>' :
      (hasKey ? '<span class="tag tag-keyed">Có đáp án khóa</span>' : '<span class="tag">Tự chấm được</span>');
    return `<article class="set-card">
      <div class="set-card-top"><span class="set-icon">▤</span><span class="set-count">${count} câu</span></div>
      <h3>${escapeHtml(set.title)}</h3>
      <p>${escapeHtml(set.description || set.sourcePath)}</p>
      <div class="set-card-actions">
        <button class="button button-outline button-sm" data-start-set="${escapeHtml(set.id)}">Bắt đầu ôn</button>
        ${tag}
      </div>
    </article>`;
  }

  function renderSets(mode) {
    const baseSets = data.sets.filter(function (set) {
      if (mode === "textbook") return Boolean(set.isTextbookSet);
      if (mode === "lms") return Boolean(set.isLmsSet);
      return !set.isTextbookSet && !set.isLmsSet;
    });
    const filtered = baseSets.filter(function (set) {
      return !filterText || (set.title + " " + (set.topic || "") + " " + (set.description || "")).toLocaleLowerCase("vi").includes(filterText.toLocaleLowerCase("vi"));
    });
    const cards = filtered.length ? `<section class="set-grid">${filtered.map(renderSetCard).join("")}</section>` :
      '<div class="empty-state"><div class="empty-icon">⌕</div><h3>Không tìm thấy bộ đề phù hợp</h3><p>Thử một từ khóa khác hoặc xóa nội dung tìm kiếm.</p></div>';
    const heading = mode === "textbook"
      ? `<div><h2>${baseSets.length} bộ đề sát giáo trình PTIT</h2><p>Ra đề theo từng chuyên đề trọng tâm: Đại hội Đảng, Hội nghị Trung ương, Nghị quyết/Nghị định/Chỉ thị và Chương 1, 2, 3.</p></div>`
      : mode === "lms"
      ? `<div><h2>${baseSets.length} bộ đề LMS</h2><p>Ngân hàng câu hỏi ôn tập LMS theo từng chương (đã đảo thứ tự đáp án).</p></div>`
      : `<div><h2>${baseSets.length} bộ đề đã nhập</h2><p>Các bộ đề giữ nguyên tên file tài liệu gốc.</p></div>`;
    content.innerHTML = `
      <div class="page-toolbar">
        ${heading}
        <div class="toolbar-actions"><button class="button button-outline" data-action="shuffle-all">⤨ Trộn tất cả câu</button></div>
      </div>
      ${cards}`;
  }

  function renderWrong() {
    const wrong = progress.wrongIds.map(function (id) { return questionById.get(id); }).filter(Boolean);
    if (!wrong.length) {
      content.innerHTML = `<div class="page-toolbar"><div><h2>Ôn lại những câu chưa chắc</h2><p>Câu làm sai sẽ được gom ở đây cho lần ôn sau.</p></div></div>
        <div class="empty-state"><div class="empty-icon">✓</div><h3>Chưa có câu nào cần làm lại</h3><p>Khi trả lời sai hoặc tự đánh dấu sai, câu đó sẽ xuất hiện trong danh sách này.</p><button class="button button-outline" data-view="sets">Chọn bộ đề để luyện</button></div>`;
      return;
    }
    content.innerHTML = `<div class="page-toolbar">
      <div><h2>${wrong.length} câu cần ôn lại</h2><p>Trả lời đúng để gỡ câu khỏi danh sách này.</p></div>
      <div class="toolbar-actions"><button class="button button-lime" data-action="retry-wrong">Làm lại ${wrong.length} câu sai →</button></div>
    </div>
    <section class="set-grid">${wrong.slice(0, 12).map(function (q) {
      return `<article class="set-card"><div class="set-card-top"><span class="set-icon">↻</span><span class="set-count">Câu ${escapeHtml(q.number || "—")}</span></div>
        <h3>${escapeHtml(q.prompt)}</h3><p>${escapeHtml(q.setTitle)}</p><div class="set-card-actions"><button class="button button-outline button-sm" data-practice-one="${escapeHtml(q.id)}">Ôn câu này</button></div></article>`;
    }).join("")}</section>`;
  }

  function renderHistory() {
    if (!progress.history.length) {
      content.innerHTML = `<div class="page-toolbar"><div><h2>Nhật ký học tập</h2><p>Mỗi lượt hoàn thành được lưu trên thiết bị này.</p></div></div>
        <div class="empty-state"><div class="empty-icon">◷</div><h3>Lịch sử sẽ xuất hiện ở đây</h3><p>Hoàn thành một bộ đề để theo dõi số câu đúng, sai và chưa chấm.</p><button class="button button-outline" data-view="sets">Xem bộ đề</button></div>`;
      return;
    }
    content.innerHTML = `<div class="page-toolbar"><div><h2>${progress.history.length} lượt làm bài</h2><p>Lịch sử mới nhất hiển thị trước.</p></div></div>
      <section class="history-list">${progress.history.map(function (attempt) {
      const score = attempt.gradedCount ? Math.round(attempt.correct / attempt.gradedCount * 100) + "%" : "Chưa chấm";
      const detail = `${attempt.correct} đúng · ${attempt.wrong} sai · ${attempt.ungraded} chưa chấm`;
      return `<article class="history-card"><div class="history-info"><h3>${escapeHtml(attempt.title)}</h3><p>${escapeHtml(formatDate(attempt.finishedAt))} · ${attempt.total} câu · ${detail}</p></div>
          <div class="history-actions"><span class="history-score">${score}</span><button class="button button-outline button-sm" data-replay-history="${escapeHtml(attempt.id)}">Làm lại</button></div></article>`;
    }).join("")}</section>`;
  }

  function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startQuiz(ids, title, mode, shuffleItems) {
    const validIds = ids.filter(function (id) { return questionById.has(id); });
    if (!validIds.length) {
      showToast("Bộ đề này hiện chưa có câu hỏi để luyện.", true);
      return;
    }
    session = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      ids: shuffleItems ? shuffle(validIds) : validIds,
      title: title,
      mode: mode,
      cursor: 0,
      answers: {},
      startedAt: new Date().toISOString(),
      finished: false
    };
    document.querySelector(".sidebar").classList.remove("is-open");
    titleNode.textContent = title;
    render();
    content.focus();
  }

  function startSet(setId) {
    const set = setById.get(setId);
    if (!set) return;
    startQuiz(set.questions.map(function (q) { return q.id; }), set.title, "Bộ đề", false);
  }

  function currentQuestion() {
    return questionById.get(session.ids[session.cursor]);
  }

  function answerRecord(question) {
    return session.answers[question.id] || null;
  }

  function renderQuiz() {
    const question = currentQuestion();
    if (!question) {
      finishQuiz();
      return;
    }
    const record = answerRecord(question);
    const answered = Boolean(record && record.status);
    const revealed = Boolean(record && record.revealed);
    const knownKey = Number.isInteger(question.correctIndex);
    const progressPercent = Math.round(((session.cursor + 1) / session.ids.length) * 100);
    const options = Array.isArray(question.options) ? question.options : [];
    let answerNotice = "";
    if (record && record.status === "correct") {
      answerNotice = `<div class="answer-banner correct"><span>✓</span><div><strong>Chính xác!</strong>${knownKey ? `Đáp án ${String.fromCharCode(65 + question.correctIndex)} là đáp án trong khóa.` : "Bạn đã tự đánh dấu câu này là đúng."}</div></div>`;
    } else if (record && record.status === "wrong") {
      const keyText = knownKey ? `Đáp án đúng: ${String.fromCharCode(65 + question.correctIndex)}. ${escapeHtml(options[question.correctIndex])}` : "Câu này đã được bạn tự đánh dấu là cần ôn lại.";
      answerNotice = `<div class="answer-banner wrong"><span>↻</span><div><strong>Hãy xem lại câu này.</strong>${keyText}</div></div>`;
    } else if (record && record.selected !== undefined && !knownKey) {
      answerNotice = `<div class="answer-banner unkeyed"><span>ⓘ</span><div><strong>Tài liệu nguồn chưa có đáp án khóa cho câu này.</strong>Hãy đối chiếu đoạn giáo trình bên dưới, sau đó tự đánh dấu kết quả.</div></div>
        <div class="manual-grade"><button class="button button-success button-sm" data-grade="correct">Tự đánh dấu đúng</button><button class="button button-danger button-sm" data-grade="wrong">Tự đánh dấu sai</button></div>`;
    } else if (revealed) {
      answerNotice = `<div class="answer-banner unkeyed"><span>ⓘ</span><div><strong>Đáp án trong tài liệu</strong>${escapeHtml(question.answerText || "Không có đáp án được trích xuất.")} <span>— hãy tự đánh giá khả năng ghi nhớ.</span></div></div>
        <div class="manual-grade"><button class="button button-success button-sm" data-grade="correct">Đã nhớ</button><button class="button button-danger button-sm" data-grade="wrong">Chưa nhớ</button></div>`;
    }
    const optionMarkup = question.kind === "flashcard" ? `
      ${revealed ? `<div class="flashcard-answer">${escapeHtml(question.answerText || "Chưa có đáp án trong tệp.")}</div>` : `<button class="button button-outline" data-action="reveal-answer">Hiện đáp án</button>`}
    ` : `<div class="option-list">${options.map(function (option, index) {
      let classes = "option";
      if (record && record.selected === index) classes += " is-selected";
      if (record && knownKey && question.correctIndex === index) classes += " is-correct";
      if (record && knownKey && record.selected === index && record.status === "wrong") classes += " is-wrong";
      const letter = String.fromCharCode(65 + index);
      return `<button class="${classes}" data-option="${index}" ${answered ? "disabled" : ""}>
        <span class="option-letter">${letter}</span><span class="option-text">${escapeHtml(option)}</span>
      </button>`;
    }).join("")}</div>`;
    const explanation = question.explanation;
    const explanationMarkup = explanation && explanation.text ? `<section class="explanation">
      <div class="explanation-heading"><span>▧</span> Trích giáo trình tham khảo</div>
      <p>${escapeHtml(explanation.text)}</p>
      <span class="explanation-source">${escapeHtml(explanation.source || "Giáo trình")} · Trang PDF ${escapeHtml(explanation.page || "—")}</span>
    </section>` : `<section class="explanation"><div class="explanation-heading">Trích giáo trình tham khảo</div><p>Chưa tìm được đoạn trích phù hợp trong giáo trình đã nhập. Hãy mở tài liệu gốc để đối chiếu.</p></section>`;
    const sourceFile = `<span class="quiz-source">${escapeHtml(question.setTitle)}${question.topic ? ` · <strong>${escapeHtml(question.topic)}</strong>` : ""}</span>`;
    content.innerHTML = `<div class="quiz-shell">
      <div class="quiz-top">${sourceFile}<span class="quiz-counter">${session.cursor + 1} / ${session.ids.length}</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${progressPercent}%"></div></div>
      <article class="question-card">
        <div class="question-meta"><span class="question-number">CÂU HỎI ${String(session.cursor + 1).padStart(2, "0")}</span><span class="question-type">${question.kind === "flashcard" ? "Hỏi – đáp" : (knownKey ? "Có đáp án khóa" : "Tự chấm")}</span></div>
        <h2 class="question-prompt">${escapeHtml(question.prompt)}</h2>
        ${optionMarkup}
        ${answerNotice}
        ${(record && (record.status || record.selected !== undefined || revealed)) ? explanationMarkup : ""}
      </article>
      <div class="quiz-controls">
        <div class="quiz-controls-left"><button class="button button-outline" data-action="exit-quiz">Thoát bài</button></div>
        <div class="quiz-controls-right">
          <button class="button button-outline" data-action="previous" ${session.cursor === 0 ? "disabled" : ""}>← Câu trước</button>
          <button class="button button-lime" data-action="next">${session.cursor === session.ids.length - 1 ? "Hoàn thành" : "Câu tiếp theo →"}</button>
        </div>
      </div>
      <p class="quiz-bottom-note">${knownKey ? "Chọn một đáp án để xem kết quả và phần trích giáo trình." : "Sau khi chọn, đối chiếu phần trích giáo trình rồi tự đánh dấu kết quả."}</p>
    </div>`;
  }

  function chooseOption(index) {
    const question = currentQuestion();
    if (!question || answerRecord(question)) return;
    const selected = Number(index);
    if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length) return;
    if (Number.isInteger(question.correctIndex)) {
      const status = selected === question.correctIndex ? "correct" : "wrong";
      session.answers[question.id] = { selected: selected, status: status, answeredAt: new Date().toISOString() };
      setWrongStatus(question.id, status);
      renderQuiz();
    } else {
      session.answers[question.id] = { selected: selected, revealed: true, answeredAt: new Date().toISOString() };
      renderQuiz();
    }
  }

  function revealAnswer() {
    const question = currentQuestion();
    if (!question || question.kind !== "flashcard" || answerRecord(question)) return;
    session.answers[question.id] = { revealed: true, answeredAt: new Date().toISOString() };
    renderQuiz();
  }

  function gradeCurrent(status) {
    const question = currentQuestion();
    if (!question) return;
    const existing = answerRecord(question) || {};
    session.answers[question.id] = Object.assign({}, existing, {
      status: status,
      answeredAt: existing.answeredAt || new Date().toISOString()
    });
    setWrongStatus(question.id, status);
    renderQuiz();
  }

  function setWrongStatus(id, status) {
    const current = new Set(progress.wrongIds);
    if (status === "wrong") current.add(id);
    else current.delete(id);
    progress.wrongIds = Array.from(current);
    saveProgress();
  }

  function nextQuestion() {
    if (session.cursor >= session.ids.length - 1) {
      finishQuiz();
      return;
    }
    session.cursor += 1;
    renderQuiz();
    content.focus();
  }

  function finishQuiz() {
    if (!session || session.finished) return;
    const entries = Object.values(session.answers);
    const correct = entries.filter(function (answer) { return answer.status === "correct"; }).length;
    const wrong = entries.filter(function (answer) { return answer.status === "wrong"; }).length;
    const gradedCount = correct + wrong;
    const attempt = {
      id: session.id,
      title: session.title,
      mode: session.mode,
      setId: session.setId || null,
      finishedAt: new Date().toISOString(),
      total: session.ids.length,
      correct: correct,
      wrong: wrong,
      ungraded: session.ids.length - gradedCount,
      gradedCount: gradedCount,
      questionIds: session.ids.slice(),
      answers: session.answers
    };
    progress.history.unshift(attempt);
    progress.history = progress.history.slice(0, 50);
    saveProgress();
    session.finished = true;
    session.result = attempt;
    renderResult();
  }

  function renderResult() {
    const result = session.result;
    const score = result.gradedCount ? Math.round(result.correct / result.gradedCount * 100) : 0;
    const retryIds = result.questionIds.filter(function (id) {
      return result.answers[id] && result.answers[id].status === "wrong";
    });
    content.innerHTML = `<section class="result-card">
      <div class="result-badge">${result.wrong ? "↻" : "✓"}</div>
      <h2>Đã hoàn thành lượt ôn</h2>
      <p>${escapeHtml(result.title)} · ${escapeHtml(formatDate(result.finishedAt))}</p>
      <div class="result-stats">
        <div class="result-stat"><strong style="color:#2f8a5d">${result.correct}</strong><span>Đúng</span></div>
        <div class="result-stat"><strong style="color:#c04e4e">${result.wrong}</strong><span>Sai</span></div>
        <div class="result-stat"><strong>${result.ungraded}</strong><span>Chưa chấm</span></div>
      </div>
      <p>${result.gradedCount ? `Tỷ lệ đúng trên câu đã chấm: <strong>${score}%</strong>.` : "Lượt này chưa có câu nào được chấm."} Câu chưa có đáp án khóa không được tính vào tỷ lệ.</p>
      <div class="result-actions">
        ${retryIds.length ? `<button class="button button-lime" data-action="retry-session-wrong">Làm lại ${retryIds.length} câu sai</button>` : ""}
        <button class="button button-outline" data-action="replay-session">Làm lại bộ này</button>
        <button class="button button-outline" data-view="dashboard">Về tổng quan</button>
      </div>
    </section>`;
  }

  function retrySessionWrong() {
    const ids = session.result.questionIds.filter(function (id) {
      return session.result.answers[id] && session.result.answers[id].status === "wrong";
    });
    startQuiz(ids, "Làm lại câu sai · " + session.result.title, "Làm lại câu sai", false);
  }

  function replaySession() {
    const title = session.result.title;
    const ids = session.result.questionIds;
    startQuiz(ids, title, session.result.mode, false);
  }

  function replayHistory(historyId) {
    const attempt = progress.history.find(function (item) { return item.id === historyId; });
    if (!attempt) return;
    startQuiz(attempt.questionIds || [], attempt.title, attempt.mode, false);
  }

  function handleClick(event) {
    const target = event.target.closest("button, a");
    if (!target) return;
    if (target.dataset.view) {
      event.preventDefault();
      setView(target.dataset.view);
      return;
    }
    if (target.dataset.startSet) {
      startSet(target.dataset.startSet);
      return;
    }
    if (target.dataset.option !== undefined) {
      chooseOption(target.dataset.option);
      return;
    }
    if (target.dataset.grade) {
      gradeCurrent(target.dataset.grade);
      return;
    }
    if (target.dataset.practiceOne) {
      const question = questionById.get(target.dataset.practiceOne);
      if (question) startQuiz([question.id], question.setTitle + " · Ôn một câu", "Ôn câu sai", false);
      return;
    }
    if (target.dataset.replayHistory) {
      replayHistory(target.dataset.replayHistory);
      return;
    }
    const action = target.dataset.action;
    if (action === "shuffle-all") startQuiz(questions.map(function (q) { return q.id; }), "Ôn tổng hợp · Trộn tất cả câu", "Trộn đề", true);
    else if (action === "retry-wrong") startQuiz(progress.wrongIds, "Làm lại câu sai", "Làm lại câu sai", false);
    else if (action === "retry-session-wrong") retrySessionWrong();
    else if (action === "replay-session") replaySession();
    else if (action === "next") nextQuestion();
    else if (action === "previous" && session && session.cursor > 0) { session.cursor -= 1; renderQuiz(); }
    else if (action === "exit-quiz") { session = null; setView("dashboard"); }
    else if (action === "reveal-answer") revealAnswer();
    else if (action === "toggle-menu") document.querySelector(".sidebar").classList.toggle("is-open");
  }

  document.addEventListener("click", handleClick);
  searchInput.addEventListener("input", function () {
    filterText = searchInput.value.trim();
    if (currentView !== "sets") {
      currentView = "sets";
      session = null;
      document.querySelectorAll(".nav-item").forEach(function (button) {
        button.classList.toggle("is-active", button.dataset.view === "sets");
      });
      titleNode.textContent = pageTitles.sets;
    }
    renderSets();
  });
  document.addEventListener("keydown", function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      searchInput.focus();
    }
    if (session && !session.finished && event.key === "ArrowRight" && !event.target.matches("input, textarea")) nextQuestion();
  });

  updateNavCounts();
  render();
}());
