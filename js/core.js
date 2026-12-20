// =========================================================
// النواة المشتركة (Google Auth + LocalStorage + الفوتر + جلب البيانات)
// =========================================================
const PortalCore = {
  data: null,

  // رسم الفوتر التفاعلي مع زر الإبلاغ عن خطأ/ملاحظة تلقائياً في أسفل أي صفحة
  renderFooter() {
    if (document.querySelector(".dev-footer")) return;
    const footer = document.createElement("footer");
    footer.className = "dev-footer";
    footer.innerHTML = `
      <div class="footer-row">
        <div>
          تمت البرمجة والتطوير بواسطة:
          <span class="dev-trigger" onclick="PortalCore.toggleDevDetails(this)" title="اضغط لعرض معلومات التواصل">
            مرتضى حسين حسن
            <span class="arrow">▼</span>
          </span>
        </div>
        <button type="button" class="feedback-trigger" onclick="PortalCore.openFeedbackModal()" title="أبلغ عن خطأ تقني أو أرسل ملاحظة">
          <span>🛠️</span>
          <span>الإبلاغ عن خطأ / ملاحظة</span>
        </button>
      </div>
      <div id="devDetails" class="dev-details">
        <a href="mailto:murtadhaaltufaily@gmail.com" class="dev-contact-chip"><span>✉️</span><span>murtadhaaltufaily@gmail.com</span></a>
        <a href="tel:07864566840" class="dev-contact-chip"><span>📞</span><span>07864566840</span></a>
      </div>
    `;
    document.body.appendChild(footer);
    this.renderFeedbackModal();
  },

  // نافذة الإبلاغ عن الأخطاء والملاحظات (تعمل في جميع صفحات البوابة)
  renderFeedbackModal() {
    if (document.getElementById("fbModalOverlay")) return;
    const overlay = document.createElement("div");
    overlay.id = "fbModalOverlay";
    overlay.className = "fb-modal-overlay";
    overlay.innerHTML = `
      <div class="fb-modal" role="dialog" aria-modal="true" aria-labelledby="fbModalTitle">
        <div class="fb-modal-header">
          <h3 id="fbModalTitle">🛠️ الإبلاغ عن خطأ أو إرسال ملاحظة</h3>
          <button type="button" class="fb-close-btn" onclick="PortalCore.closeFeedbackModal()" aria-label="إغلاق">×</button>
        </div>
        <div class="fb-modal-body">
          <div id="fbPageBadge" class="fb-page-pill"></div>
          <form id="fbForm">
            <div class="fb-field">
              <label for="fbType">نوع البلاغ <span class="req">*</span></label>
              <select id="fbType" required>
                <option value="خطأ تقني في الاستمارة">خطأ تقني في الاستمارة</option>
                <option value="مشكلة في الأسماء أو المواد">مشكلة في الأسماء أو المواد</option>
                <option value="مشكلة في تسجيل الدخول أو الرفع">مشكلة في تسجيل الدخول أو الرفع</option>
                <option value="اقتراح تحسين">اقتراح تحسين</option>
                <option value="أخرى">أخرى</option>
              </select>
            </div>
            <div class="fb-field">
              <label for="fbMessage">وصف المشكلة أو الملاحظة <span class="req">*</span></label>
              <textarea id="fbMessage" rows="3" placeholder="اكتب تفاصيل الخطأ الذي واجهته أو ملاحظتك باختصار..." required></textarea>
            </div>
            <div class="fb-grid-2">
              <div class="fb-field">
                <label for="fbTeacher">الاسم (اختياري)</label>
                <input type="text" id="fbTeacher" placeholder="اسم التدريسي">
              </div>
              <div class="fb-field">
                <label for="fbEmail">البريد الإلكتروني (اختياري)</label>
                <input type="text" id="fbEmail" placeholder="example@gmail.com" style="direction:ltr;text-align:left;">
              </div>
            </div>
            <button type="submit" id="fbSubmitBtn" class="fb-submit-btn">إرسال البلاغ</button>
            <div id="fbStatus" class="fb-status"></div>
          </form>
        </div>
      </div>
    `;
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) PortalCore.closeFeedbackModal();
    });
    document.body.appendChild(overlay);
    document.getElementById("fbForm").addEventListener("submit", (e) => PortalCore.submitFeedback(e));
  },

  openFeedbackModal() {
    const overlay = document.getElementById("fbModalOverlay");
    if (!overlay) return;
    document.getElementById("fbPageBadge").textContent = "الصفحة الحالية: " + (document.title || window.location.pathname);

    // تعبئة الاسم والبريد تلقائياً إن توفرا
    const savedProfile = this.getSavedProfile();
    const auth = this.getValidAuth();
    const teacherEl = document.getElementById("fbTeacher");
    const emailEl = document.getElementById("fbEmail");
    if (savedProfile && savedProfile.teacher && !teacherEl.value) teacherEl.value = savedProfile.teacher;
    if (auth && auth.email && !emailEl.value) emailEl.value = auth.email;

    const statusEl = document.getElementById("fbStatus");
    statusEl.style.display = "none";
    overlay.classList.add("open");
  },

  closeFeedbackModal() {
    const overlay = document.getElementById("fbModalOverlay");
    if (overlay) overlay.classList.remove("open");
  },

  async submitFeedback(e) {
    e.preventDefault();
    const btn = document.getElementById("fbSubmitBtn");
    const statusEl = document.getElementById("fbStatus");
    const message = document.getElementById("fbMessage").value.trim();
    if (!message) return;

    btn.disabled = true;
    btn.textContent = "جاري الإرسال...";
    statusEl.style.display = "none";

    try {
      const response = await fetch(APP_CONFIG.SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          formId: "feedback",
          page: document.title || window.location.pathname,
          type: document.getElementById("fbType").value,
          message: message,
          teacher: document.getElementById("fbTeacher").value.trim(),
          email: document.getElementById("fbEmail").value.trim()
        })
      });

      if (!response.ok) throw new Error("تعذر الاتصال بالخادم.");
      const result = await response.json();
      if (!result || result.status !== "success") {
        throw new Error((result && result.message) ? result.message : "تعذر إرسال البلاغ.");
      }

      statusEl.textContent = "✓ تم استلام ملاحظتك بنجاح، شكراً لتعاونك في تحسين البوابة.";
      statusEl.className = "fb-status status-success";
      statusEl.style.display = "block";
      document.getElementById("fbMessage").value = "";

      setTimeout(() => {
        PortalCore.closeFeedbackModal();
      }, 1800);
    } catch (err) {
      statusEl.textContent = "فشل الإرسال: " + (err.message || "يرجى المحاولة مرة أخرى.");
      statusEl.className = "fb-status status-error";
      statusEl.style.display = "block";
    } finally {
      btn.disabled = false;
      btn.textContent = "إرسال البلاغ";
    }
  },

  toggleDevDetails(el) {
    el.classList.toggle("active");
    document.getElementById("devDetails").classList.toggle("open");
  },

  // فك تشفير JWT
  parseJwt(token) {
    try {
      const base64Url = token.split(".")[1];
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      const jsonPayload = decodeURIComponent(
        atob(base64).split("").map(c => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join("")
      );
      return JSON.parse(jsonPayload);
    } catch { return null; }
  },

  // إدارة جلسة Google Auth
  getValidAuth() {
    try {
      const saved = JSON.parse(localStorage.getItem(APP_CONFIG.STORAGE_AUTH_KEY) || "null");
      if (saved && saved.token && saved.exp * 1000 > Date.now()) return saved;
      localStorage.removeItem(APP_CONFIG.STORAGE_AUTH_KEY);
      return null;
    } catch { return null; }
  },

  saveAuth(credential) {
    const payload = this.parseJwt(credential);
    if (payload && payload.email) {
      localStorage.setItem(APP_CONFIG.STORAGE_AUTH_KEY, JSON.stringify({
        token: credential,
        email: payload.email,
        name: payload.name || "",
        picture: payload.picture || "",
        exp: payload.exp
      }));
      return true;
    }
    return false;
  },

  signOut() {
    localStorage.removeItem(APP_CONFIG.STORAGE_AUTH_KEY);
    if (window.google && google.accounts && google.accounts.id) {
      google.accounts.id.disableAutoSelect();
    }
  },

  initGoogleSignIn(buttonContainerId, onLoginSuccess) {
    const container = document.getElementById(buttonContainerId);
    if (!container) return;

    if (APP_CONFIG.GOOGLE_CLIENT_ID === "ضع_GOOGLE_CLIENT_ID_هنا") {
      container.innerHTML = '<div style="padding:10px;background:#fcf3cf;color:#7d6608;border-radius:6px;font-size:13px;font-weight:bold;">يرجى وضع GOOGLE_CLIENT_ID داخل ملف js/config.js</div>';
      return;
    }

    const tryInit = () => {
      if (window.google && google.accounts && google.accounts.id) {
        google.accounts.id.initialize({
          client_id: APP_CONFIG.GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (PortalCore.saveAuth(response.credential) && typeof onLoginSuccess === "function") {
              onLoginSuccess();
            }
          }
        });
        google.accounts.id.renderButton(container, {
          theme: "outline",
          size: "large",
          text: "signin_with",
          locale: "ar"
        });
      } else {
        setTimeout(tryInit, 200);
      }
    };
    tryInit();
  },

  // إدارة بيانات التدريسي في LocalStorage
  getSavedProfile() {
    try { return JSON.parse(localStorage.getItem(APP_CONFIG.STORAGE_PROFILE_KEY)) || null; } catch { return null; }
  },

  saveProfile(role, teacher) {
    localStorage.setItem(APP_CONFIG.STORAGE_PROFILE_KEY, JSON.stringify({ role, teacher }));
  },

  clearProfile() {
    localStorage.removeItem(APP_CONFIG.STORAGE_PROFILE_KEY);
  },

  // جلب البيانات والإعدادات وحالة الاستمارات من Apps Script
  async fetchPortalData() {
    const res = await fetch(APP_CONFIG.SCRIPT_URL);
    if (!res.ok) throw new Error("Network error");
    this.data = await res.json();
    return this.data;
  },

  // التحقق من حالة الاستمارة (هل هي مفتوحة أم مغلقة يدوياً أو تلقائياً بالتاريخ)
  checkFormStatus(formId) {
    if (!this.data || !this.data.forms) return { isOpen: true, message: "" };
    const formMeta = this.data.forms.find(f => f.id === formId);
    if (!formMeta) return { isOpen: true, message: "" };

    if (formMeta.status !== "مفتوحة") {
      return { isOpen: false, message: formMeta.closeMessage || "هذه الاستمارة مغلقة حالياً." };
    }
    if (formMeta.autoCloseDate) {
      const closeTime = new Date(formMeta.autoCloseDate + "T23:59:59").getTime();
      if (!isNaN(closeTime) && Date.now() > closeTime) {
        return { isOpen: false, message: formMeta.closeMessage || "انتهى الموعد المحدد لتقديم هذه الاستمارة." };
      }
    }
    return { isOpen: true, message: "", meta: formMeta };
  },

  // إرسال أي استمارة إلى Apps Script مع قراءة الرد الحقيقي من الخادم
  async submitForm(formId, payload) {
    const auth = this.getValidAuth();
    if (!auth) throw new Error("AUTH_EXPIRED");

    const fullPayload = {
      formId: formId,
      idToken: auth.token,
      ...payload
    };

    const response = await fetch(APP_CONFIG.SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(fullPayload)
    });

    if (!response.ok) {
      throw new Error("تعذر الاتصال بالخادم (رمز الخطأ: " + response.status + ")");
    }

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("استجابة غير متوقعة من الخادم. يرجى المحاولة لاحقاً أو مراجعة مسؤول النظام.");
    }

    if (!result || result.status !== "success") {
      throw new Error((result && result.message) ? result.message : "فشل حفظ البيانات في الخادم.");
    }

    return auth.email;
  }
};

document.addEventListener("DOMContentLoaded", () => PortalCore.renderFooter());
