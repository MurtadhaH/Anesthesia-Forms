const SHEET_DATA = "البيانات";
const SHEET_SETTINGS = "الاعدادات";
const SHEET_MONTHLY_RESPONSES = "ردود_الإنجاز_الشهري";
const SHEET_SHARED_MEAL = "ردود_سفرة_القسم";
const SHEET_GRADE_SHEETS = "ردود_قوائم_الدرجات";
const SHEET_FEEDBACK = "البلاغات_والملاحظات";

// قراءة الإعدادات العامة وجدول الاستمارات من ورقة "الاعدادات"
function getSettingsAndForms(ss) {
  const settingsSheet = ss.getSheetByName(SHEET_SETTINGS);
  const settings = { academicYear: "", semester: "", announcement: "", rootDriveFolder: "" };
  const forms = [];

  if (!settingsSheet) return { settings, forms };

  const rows = settingsSheet.getDataRange().getValues();
  // الإعدادات العامة (الصفوف 2 إلى 5)
  if (rows.length >= 2) settings.academicYear = rows[1][1] ? rows[1][1].toString().trim() : "";
  if (rows.length >= 3) settings.semester = rows[2][1] ? rows[2][1].toString().trim() : "";
  if (rows.length >= 4) settings.announcement = rows[3][1] ? rows[3][1].toString().trim() : "";
  if (rows.length >= 5) settings.rootDriveFolder = rows[4][1] ? rows[4][1].toString().trim() : "";

  // جدول الاستمارات (يبدأ من الصف 7 أي index 6)
  for (let i = 6; i < rows.length; i++) {
    const id = rows[i][0] ? rows[i][0].toString().trim() : "";
    if (!id) continue;

    let autoCloseStr = "";
    if (rows[i][4] instanceof Date) {
      autoCloseStr = Utilities.formatDate(rows[i][4], ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    } else if (rows[i][4]) {
      autoCloseStr = rows[i][4].toString().trim();
    }

    forms.push({
      id: id,
      title: rows[i][1] ? rows[i][1].toString().trim() : "",
      description: rows[i][2] ? rows[i][2].toString().trim() : "",
      status: rows[i][3] ? rows[i][3].toString().trim() : "مفتوحة",
      autoCloseDate: autoCloseStr,
      closeMessage: rows[i][5] ? rows[i][5].toString().trim() : "",
      url: rows[i][6] ? rows[i][6].toString().trim() : ""
    });
  }

  return { settings, forms };
}

// استخراج معرف مجلد Drive سواء أدخل المستخدم الرابط الكامل أو الـ ID فقط
function extractDriveFolderId(input) {
  if (!input) return "";
  const str = input.toString().trim();
  const match = str.match(/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  const idParam = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam && idParam[1]) return idParam[1];
  return str;
}

// دالة عامة قابلة لإعادة الاستخدام في أي استمارة تستخدم ميزة رفع الملفات:
// تنشئ تلقائياً مجلداً فرعياً باسم الاستمارة داخل مجلد الرفع الرئيسي وتحفظ الملف بداخله
function saveUploadedFileToDrive(rootFolderInput, formFolderName, fileData, customPrefix) {
  if (!fileData || !fileData.base64) return { url: "", fileName: "" };

  const rootId = extractDriveFolderId(rootFolderInput);
  if (!rootId) throw new Error("لم يتم تحديد رابط أو معرف مجلد الرفع الرئيسي في ورقة الاعدادات (الخلية B5).");

  const rootFolder = DriveApp.getFolderById(rootId);
  const safeFolderName = (formFolderName || "ملفات_الاستمارات").replace(/[\/:*?"<>|]/g, "-").trim();

  // البحث عن مجلد باسم الاستمارة داخل المجلد الرئيسي أو إنشاؤه تلقائياً
  let targetFolder;
  const subFolders = rootFolder.getFoldersByName(safeFolderName);
  if (subFolders.hasNext()) {
    targetFolder = subFolders.next();
  } else {
    targetFolder = rootFolder.createFolder(safeFolderName);
  }

  // فك تشفير Base64 وحفظ الملف باسم منظم
  const decodedBytes = Utilities.base64Decode(fileData.base64);
  const originalName = fileData.name || "file";
  const extMatch = originalName.match(/(\.[^.]+)$/);
  const ext = extMatch ? extMatch[1] : "";
  const dateStamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd_HH-mm");
  const finalName = customPrefix ? `${customPrefix}_${dateStamp}${ext}` : `${dateStamp}_${originalName}`;

  const blob = Utilities.newBlob(decodedBytes, fileData.mimeType || "application/octet-stream", finalName);
  const savedFile = targetFolder.createFile(blob);

  return {
    url: savedFile.getUrl(),
    fileName: savedFile.getName()
  };
}

// دالة لاختبار ومنح صلاحية الكتابة الكاملة على Google Drive مرة واحدة من المحرر
function testDrivePermission() {
  const temp = DriveApp.createFile("test_perm.txt", "ok");
  temp.setTrashed(true);
  console.log("Full Drive Write Permission OK!");
}

// قراءة حجوزات وجبة القسم المشتركة
function getMealBookings(ss) {
  const mealSheet = ss.getSheetByName(SHEET_SHARED_MEAL);
  const bookings = [];
  if (!mealSheet) return bookings;

  const rows = mealSheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const teacher = rows[i][2] ? rows[i][2].toString().trim() : "";
    let mealDate = "";
    if (rows[i][4] instanceof Date) {
      mealDate = Utilities.formatDate(rows[i][4], ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    } else if (rows[i][4]) {
      mealDate = rows[i][4].toString().trim();
    }
    if (!mealDate || !teacher) continue;

    bookings.push({
      role: rows[i][1] ? rows[i][1].toString().trim() : "",
      teacher: teacher,
      date: mealDate,
      dayName: rows[i][5] ? rows[i][5].toString().trim() : "",
      dish: rows[i][6] ? rows[i][6].toString().trim() : ""
    });
  }
  return bookings;
}

// دالة GET الموحدة
function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dataSheet = ss.getSheetByName(SHEET_DATA);
  const rows = dataSheet.getDataRange().getValues();

  const malak = [];
  const lecturer = [];
  const subjects = { "الأول": [], "الثاني": [], "الثالث": [], "الرابع": [] };

  for (let i = 1; i < rows.length; i++) {
    const malakName = rows[i][0] ? rows[i][0].toString().trim() : "";
    const lecturerName = rows[i][1] ? rows[i][1].toString().trim() : "";
    const stage = rows[i][2] ? rows[i][2].toString().trim() : "";
    const subjectName = rows[i][3] ? rows[i][3].toString().trim() : "";

    if (malakName) malak.push(malakName);
    if (lecturerName) lecturer.push(lecturerName);
    if (stage && subjectName && subjects[stage]) {
      subjects[stage].push(subjectName);
    }
  }

  const { settings, forms } = getSettingsAndForms(ss);
  const mealBookings = getMealBookings(ss);

  // لا نرسل رابط مجلد Drive للواجهة حفاظاً على الخصوصية
  return ContentService.createTextOutput(JSON.stringify({
    teachers: { "ملاك": malak, "محاضر": lecturer },
    subjects: subjects,
    settings: {
      academicYear: settings.academicYear,
      semester: settings.semester,
      announcement: settings.announcement
    },
    forms: forms,
    mealBookings: mealBookings
  })).setMimeType(ContentService.MimeType.JSON);
}

// التحقق من توكن Google OAuth
function verifyGoogleToken(idToken) {
  if (!idToken) return { valid: false, email: "", status: "غير موثق" };
  try {
    const response = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken), {
      muteHttpExceptions: true
    });
    if (response.getResponseCode() === 200) {
      const payload = JSON.parse(response.getContentText());
      if (payload.email && (payload.email_verified === "true" || payload.email_verified === true)) {
        return { valid: true, email: payload.email, status: "موثق عبر Google" };
      }
    }
    return { valid: false, email: "", status: "توكن غير صالح" };
  } catch (err) {
    return { valid: false, email: "", status: "خطأ في التحقق" };
  }
}

// دالة POST الموحدة لاستقبال جميع الاستمارات
function doPost(e) {
  try {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = JSON.parse(e.postData.contents);
  const formId = data.formId || "monthly_progress";

  const { settings, forms } = getSettingsAndForms(ss);
  const formMeta = forms.find(f => f.id === formId);

  if (formMeta) {
    if (formMeta.status !== "مفتوحة") {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "الاستمارة مغلقة" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (formMeta.autoCloseDate) {
      const closeTime = new Date(formMeta.autoCloseDate + "T23:59:59").getTime();
      if (!isNaN(closeTime) && Date.now() > closeTime) {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "انتهى وقت الاستمارة" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
  }

  switch (formId) {
    case "monthly_progress": {
      const auth = verifyGoogleToken(data.idToken);
      if (!auth.valid) {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "فشل التحقق من حساب Google" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      const sheet = ss.getSheetByName(SHEET_MONTHLY_RESPONSES);
      sheet.appendRow([
        new Date(),
        data.role,
        data.teacher,
        data.stage,
        data.studyType,
        data.subject,
        data.subjectType,
        Number(data.plannedLectures),
        Number(data.actualLectures),
        Number(data.postponedLectures),
        Number(data.actualHours),
        Number(data.plannedQuizzes),
        Number(data.actualQuizzes),
        data.quizzesGraded,
        Number(data.avgAttendance),
        Number(data.completedTopics),
        Number(data.completionPercentage) / 100,
        data.onSchedule,
        data.pledge,
        auth.email,
        auth.status,
        settings.academicYear,
        settings.semester
      ]);
      return ContentService.createTextOutput(JSON.stringify({ status: "success", email: auth.email }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    case "grade_sheets": {
      const auth = verifyGoogleToken(data.idToken);
      if (!auth.valid) {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "فشل التحقق من حساب Google" }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      // التحقق من أن الملف المرفوع هو Excel حصراً (.xlsx / .xlsm / .xls)
      const uploadedName = (data.file && data.file.name) ? data.file.name.toString().toLowerCase().trim() : "";
      if (!(/\.(xlsx|xlsm|xls)$/.test(uploadedName))) {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "يُسمح برفع ملفات Excel فقط (.xlsx, .xlsm, .xls)" }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      // حفظ الملف تلقائياً في مجلد فرعي باسم الاستمارة داخل مجلد الرفع الرئيسي
      const folderName = (formMeta && formMeta.title) ? formMeta.title : "استمارة تسليم قوائم الدرجات";
      const filePrefix = `${data.stage}_${data.studyType}_${data.subject}_${data.subjectType}_${data.teacher}`
        .replace(/[\/:*?"<>|]/g, "-");
      const uploaded = saveUploadedFileToDrive(settings.rootDriveFolder, folderName, data.file, filePrefix);

      const sheet = ss.getSheetByName(SHEET_GRADE_SHEETS);
      sheet.appendRow([
        new Date(),
        data.role,
        data.teacher,
        data.stage,
        data.studyType,
        data.subject,
        data.subjectType,
        data.groups || "الكل",
        uploaded.url,
        uploaded.fileName,
        data.notes || "",
        auth.email,
        settings.academicYear,
        settings.semester
      ]);

      return ContentService.createTextOutput(JSON.stringify({ status: "success", fileUrl: uploaded.url }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    case "shared_meal": {
      const lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try {
        const mealSheet = ss.getSheetByName(SHEET_SHARED_MEAL);
        const existing = getMealBookings(ss);
        if (existing.some(b => b.date === data.mealDate)) {
          return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "هذا اليوم محجوز مسبقاً" }))
            .setMimeType(ContentService.MimeType.JSON);
        }
        mealSheet.appendRow([
          new Date(),
          data.role || "",
          data.teacher || "",
          data.email || "",
          data.mealDate || "",
          data.dayName || "",
          data.dish || ""
        ]);
        return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally {
        lock.releaseLock();
      }
    }

    case "feedback": {
      let fbSheet = ss.getSheetByName(SHEET_FEEDBACK);
      if (!fbSheet) {
        fbSheet = ss.insertSheet(SHEET_FEEDBACK);
        fbSheet.setRightToLeft(true);
        fbSheet.appendRow(["التاريخ والوقت", "الصفحة / الاستمارة", "نوع البلاغ", "التفاصيل", "اسم التدريسي", "البريد الإلكتروني", "حالة المعالجة"]);
      }
      const message = data.message ? data.message.toString().trim() : "";
      if (!message) {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "يرجى كتابة تفاصيل الملاحظة أو الخطأ." }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      fbSheet.appendRow([
        new Date(),
        data.page || "",
        data.type || "خطأ تقني",
        message,
        data.teacher || "",
        data.email || "",
        "جديد"
      ]);
      return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "استمارة غير معروفة" }))
    .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err && err.message ? err.message : "حدث خطأ داخلي في الخادم أثناء حفظ البيانات."
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
