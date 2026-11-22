/**
 * LOGIC CHÍNH ỨNG DỤNG THEO DÕI BẢO DƯỠNG XE MÁY (js/app.js)
 * Thuần JavaScript (ES6+), không framework, chạy offline hoàn toàn với localStorage + Service Worker.
 */

(function () {
  'use strict';

  const DATA = window.MOTO_DATA;
  const STORAGE_KEY = 'bdxm_app_state_v1';
  const CUSTOM_DB_KEY = 'bdxm_custom_vehicles_v1';
  const META_DB_KEY = 'bdxm_data_meta_v1';
  const GEMINI_KEY_STORAGE = 'bdxm_gemini_api_key';

  // ==================== TRẠNG THÁI ỨNG DỤNG ====================
  let state = {
    theme: 'system', // 'system' | 'light' | 'dark'
    activeTab: 'overview',
    activeBikeId: null,
    maintFilter: 'all', // 'all' | 'danger' | 'warn' | 'ok'
    historyView: 'list', // 'list' | 'stats'
    historyFilter: { bikeId: 'all', itemId: 'all', range: 'all' },
    bikes: [],
    logs: [], // { id, bikeId, date, km, items: [], cost, place, note }
    tipStates: {}, // { `${bikeId}_${ruleId}`: { status: 'done'|'dismissed'|'snoozed', until?: timestamp } }
    notificationsEnabled: false
  };

  let customVehicles = [];
  let dataMeta = {
    version: DATA.DATA_VERSION,
    updatedAt: DATA.DATA_UPDATED_AT
  };

  let chartInstances = { category: null, monthly: null };
  let pendingFileImportMode = null; // 'backup' | 'vehicles'

  // ==================== BỘ ICON SVG THỐNG NHẤT ====================
  const ICONS = {
    oil: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>',
    gear: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
    air: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"></path></svg>',
    coolant: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"></path></svg>',
    spark: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
    belt: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="12" r="4"></circle><circle cx="17" cy="12" r="3"></circle><path d="M7 8h10M7 16h10"></path></svg>',
    chain: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
    sprocket: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"></circle><circle cx="12" cy="12" r="2"></circle><path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path></svg>',
    brake: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="3"></circle><path d="M19 5l-3 3"></path></svg>',
    fluid: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h12v4l-2 2v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8L6 6V2z"></path></svg>',
    tire: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="4"></circle></svg>',
    battery: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="18" height="12" rx="2"></rect><line x1="22" y1="11" x2="22" y2="15"></line><line x1="6" y1="13" x2="10" y2="13"></line><line x1="14" y1="13" x2="18" y2="13"></line><line x1="16" y1="11" x2="16" y2="15"></line></svg>',
    'ev-battery': '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="18" height="12" rx="2"></rect><line x1="22" y1="11" x2="22" y2="15"></line><polyline points="11 10 9 13 13 13 11 16"></polyline></svg>',
    waterproof: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
    firmware: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"></rect><rect x="9" y="9" width="6" height="6"></rect></svg>',
    bulb: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"></path></svg>'
  };

  // ==================== TIỆN ÍCH CHUNG ====================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatVND(amount) {
    const n = Math.round(Number(amount) || 0);
    return n.toLocaleString('vi-VN') + ' ₫';
  }

  function formatNumber(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN');
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateVN(isoDate) {
    if (!isoDate) return 'Chưa rõ';
    const parts = String(isoDate).split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function daysBetween(isoStart, isoEnd) {
    const d1 = new Date(isoStart + 'T00:00:00');
    const d2 = new Date(isoEnd + 'T00:00:00');
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 0;
    return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ==================== LƯU TRỮ LOCALSTORAGE (AN TOÀN TRY/CATCH) ====================
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Không thể lưu dữ liệu vào bộ nhớ trình duyệt (bộ nhớ đầy hoặc chế độ riêng tư).', 'error');
    }
  }

  function saveCustomDB() {
    try {
      localStorage.setItem(CUSTOM_DB_KEY, JSON.stringify(customVehicles));
      localStorage.setItem(META_DB_KEY, JSON.stringify(dataMeta));
    } catch (e) {
      showToast('Không thể lưu kho dữ liệu xe tùy chỉnh.', 'error');
    }
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = Object.assign(state, parsed);
      }
      const rawCustom = localStorage.getItem(CUSTOM_DB_KEY);
      if (rawCustom) {
        const parsedCustom = JSON.parse(rawCustom);
        if (Array.isArray(parsedCustom)) customVehicles = parsedCustom;
      }
      const rawMeta = localStorage.getItem(META_DB_KEY);
      if (rawMeta) {
        const parsedMeta = JSON.parse(rawMeta);
        if (parsedMeta && parsedMeta.version) dataMeta = parsedMeta;
      }
    } catch (e) {
      console.warn('Lỗi đọc localStorage:', e);
    }

    if (state.bikes.length > 0 && !state.bikes.some((b) => b.id === state.activeBikeId)) {
      state.activeBikeId = state.bikes[0].id;
    }
  }

  function getGeminiApiKey() {
    try {
      return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
    } catch (e) {
      return '';
    }
  }

  function setGeminiApiKey(key) {
    try {
      if (key && key.trim()) {
        localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
      } else {
        localStorage.removeItem(GEMINI_KEY_STORAGE);
      }
    } catch (e) {
      showToast('Không thể lưu API key vào bộ nhớ cục bộ.', 'error');
    }
  }

  // Hợp nhất kho dữ liệu gốc + xe do người dùng nhập/thêm
  function getAllCatalogVehicles() {
    const map = new Map();
    DATA.VEHICLE_DATABASE.forEach((v) => map.set(v.id, v));
    customVehicles.forEach((v) => map.set(v.id, v));
    return Array.from(map.values());
  }

  function getActiveBike() {
    return state.bikes.find((b) => b.id === state.activeBikeId) || null;
  }

  function getItemMeta(itemId) {
    return DATA.MAINTENANCE_ITEMS.find((i) => i.id === itemId) || {
      id: itemId,
      ten: itemId,
      icon: 'gear',
      moTa: ''
    };
  }

  // ==================== CHỦ ĐỀ SÁNG / TỐI ====================
  function applyTheme() {
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = state.theme === 'system' ? (prefersDark ? 'dark' : 'light') : state.theme;
    document.documentElement.setAttribute('data-theme', resolved);

    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#0B1120' : '#EA580C');
    }

    const iconSvg = document.getElementById('theme-icon-svg');
    if (iconSvg) {
      iconSvg.innerHTML =
        resolved === 'dark'
          ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>'
          : '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>';
    }
  }

  // ==================== TOAST & BOTTOM SHEET (KHÔNG DÙNG ALERT) ====================
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function openSheet(title, htmlContent, onMount) {
    const backdrop = document.getElementById('sheet-backdrop');
    const titleEl = document.getElementById('sheet-title');
    const bodyEl = document.getElementById('sheet-body');
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    backdrop.classList.remove('hidden');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (typeof onMount === 'function') onMount(bodyEl);
  }

  function closeSheet() {
    const backdrop = document.getElementById('sheet-backdrop');
    backdrop.classList.add('hidden');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function openConfirmSheet(title, message, confirmLabel, onConfirm, danger = true) {
    openSheet(
      title,
      `<p style="margin:0 0 18px; color: var(--text-secondary);">${escapeHtml(message)}</p>
       <div class="form-row-2">
         <button type="button" class="btn btn-secondary" id="confirm-cancel-btn">Hủy</button>
         <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${escapeHtml(confirmLabel)}</button>
       </div>`,
      (body) => {
        body.querySelector('#confirm-cancel-btn').addEventListener('click', closeSheet);
        body.querySelector('#confirm-ok-btn').addEventListener('click', () => {
          closeSheet();
          onConfirm();
        });
      }
    );
  }

  // ==================== TÍNH TOÁN CHU KỲ & TRẠNG THÁI BẢO DƯỠNG ====================
  function isHarshCondition(bike, itemId) {
    const habits = bike.thoiQuen || [];
    if (habits.includes('pho-dong') && ['nhot-may', 'loc-gio', 'curoa-noi', 'ma-phanh'].includes(itemId)) {
      return true;
    }
    if (habits.includes('mua-ngap') && ['nhot-lap', 'boi-tron-xich', 'ma-phanh', 'kin-nuoc-xe-dien'].includes(itemId)) {
      return true;
    }
    if (habits.includes('cho-nang') && ['ma-phanh', 'lop-xe', 'curoa-noi', 'nhot-may'].includes(itemId)) {
      return true;
    }
    return false;
  }

  // Tính trạng thái chi tiết cho từng hạng mục của một xe
  function evaluateBikeMaintenance(bike) {
    const today = todayISO();
    const results = [];
    const schedule = bike.chuKyBaoDuong || {};
    const tracker = bike.mocBaoDuong || {};

    Object.keys(schedule).forEach((itemId) => {
      const cfg = schedule[itemId];
      if (!cfg) return;
      const meta = getItemMeta(itemId);
      const harsh = isHarshCondition(bike, itemId);
      const factor = harsh ? (cfg.heSoKhacNghiet || 0.8) : 1;

      const effectiveKm = Math.max(200, Math.round((cfg.km || 2000) * factor / 50) * 50);
      const effectiveMonths = Math.max(1, Math.round((cfg.thang || 3) * (harsh ? 0.85 : 1)));
      const effectiveDays = effectiveMonths * 30;

      const rec = tracker[itemId] || {
        kmLanCuoi: bike.kmHienTai || 0,
        ngayLanCuoi: bike.ngayMua || today
      };

      const kmDaDi = Math.max(0, (bike.kmHienTai || 0) - (rec.kmLanCuoi || 0));
      const kmConLai = effectiveKm - kmDaDi;
      const pctKmConLai = kmConLai / effectiveKm;

      const ngayDaQua = Math.max(0, daysBetween(rec.ngayLanCuoi || today, today));
      const ngayConLai = effectiveDays - ngayDaQua;
      const pctNgayConLai = ngayConLai / effectiveDays;

      // Cái nào đến trước (tỷ lệ còn lại thấp hơn) sẽ quyết định mức độ khẩn cấp
      const triggerBy = pctKmConLai <= pctNgayConLai ? 'km' : 'time';
      const minPctRemaining = Math.min(pctKmConLai, pctNgayConLai);
      const usedPct = Math.max(0, Math.min(100, Math.round((1 - minPctRemaining) * 100)));

      let status = 'ok';
      if (minPctRemaining <= 0) status = 'danger';
      else if (minPctRemaining <= 0.3) status = 'warn';

      results.push({
        itemId,
        meta,
        harsh,
        effectiveKm,
        effectiveMonths,
        kmLanCuoi: rec.kmLanCuoi || 0,
        ngayLanCuoi: rec.ngayLanCuoi || today,
        kmDaDi,
        kmConLai,
        ngayConLai,
        triggerBy,
        minPctRemaining,
        usedPct,
        status
      });
    });

    // Sắp xếp theo mức độ khẩn cấp nhất lên đầu
    results.sort((a, b) => a.minPctRemaining - b.minPctRemaining);
    return results;
  }

  // ==================== HỆ THỐNG ĐỀ XUẤT THÔNG MINH (RULES ENGINE) ====================
  const SMART_RULES = [
    {
      id: 'rule-smartkey',
      icon: 'battery',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => (bike.tags || []).includes('smartkey'),
      tieuDe: () => 'Chăm sóc khóa thông minh Smartkey',
      noiDung: () => 'Thay pin chìa khóa (CR2032) mỗi 1–2 năm/lần. Nếu xe khó nhận tín hiệu hoặc khó đề nổ, hãy kiểm tra cả pin remote và điện áp ắc quy.',
      lyDo: () => 'Xe của bạn được trang bị hệ thống Smartkey luôn tiêu thụ một lượng điện chờ nhỏ.'
    },
    {
      id: 'rule-idling-stop',
      icon: 'spark',
      uuTien: 'cao',
      dieuKien: ({ bike }) => (bike.tags || []).includes('idling-stop'),
      tieuDe: () => 'Kiểm tra ắc quy & củ đề cho Idling Stop',
      noiDung: () => 'Nên dùng ắc quy đúng chuẩn chuyên dụng và kiểm tra điện áp sớm hơn (mỗi 1,5–2 năm). Nếu Idling Stop không tự ngắt máy, kiểm tra ắc quy và cảm biến nhiệt.',
      lyDo: () => 'Tính năng Idling Stop khởi động lại động cơ liên tục khi dừng đèn đỏ, tạo tải lớn hơn cho ắc quy và củ đề.'
    },
    {
      id: 'rule-fi',
      icon: 'oil',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => bike.nhienLieu === 'fi' || (bike.tags || []).includes('phun-xang-dien-tu'),
      tieuDe: () => 'Vệ sinh kim phun, bướm ga & buồng đốt',
      noiDung: () => 'Vệ sinh kim phun xăng điện tử, họng ga và buồng đốt mỗi 15.000–20.000 km. Chọn trạm xăng uy tín và tránh để bình xăng cạn kiệt để bảo vệ bơm xăng.',
      lyDo: () => 'Xe dùng hệ thống phun xăng điện tử (FI) nhạy cảm với cặn bẩn trong nhiên liệu.'
    },
    {
      id: 'rule-carburetor',
      icon: 'air',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => bike.nhienLieu === 'che-hoa-khi' || (bike.tags || []).includes('che-hoa-khi'),
      tieuDe: () => 'Vệ sinh & căn chỉnh bình xăng con',
      noiDung: () => 'Vệ sinh chế hòa khí và chỉnh garanti mỗi 8.000–12.000 km hoặc khi xe khó nổ buổi sáng, hụt ga hay hao xăng bất thường.',
      lyDo: () => 'Xe dùng chế hòa khí dễ bám cặn xăng ở gíc-lơ sau thời gian dài sử dụng.'
    },
    {
      id: 'rule-abs',
      icon: 'brake',
      uuTien: 'cao',
      dieuKien: ({ bike }) => bike.coABS || (bike.tags || []).includes('abs'),
      tieuDe: () => 'Bảo dưỡng hệ thống phanh ABS đúng chuẩn',
      noiDung: () => 'Kiểm tra đĩa đọc và cảm biến tốc độ bánh xe, thay dầu phanh đúng hạn (2 năm/lần) và đúng tiêu chuẩn DOT của hãng. Tránh xịt vòi cao áp thẳng vào mắt cảm biến.',
      lyDo: () => 'Xe có hệ thống ABS cần dầu phanh sạch không lẫn ẩm để tránh kẹt cụm van thủy lực.'
    },
    {
      id: 'rule-liquid-cooling',
      icon: 'coolant',
      uuTien: 'cao',
      dieuKien: ({ bike }) => bike.lamMat === 'dung-dich',
      tieuDe: () => 'Theo dõi mực nước làm mát & két nước',
      noiDung: () => 'Kiểm tra mực nước bình phụ mỗi 2.000–3.000 km, kiểm tra rò rỉ ống dẫn, vệ sinh nhẹ lá tản nhiệt két nước và thay nước làm mát đúng định kỳ.',
      lyDo: () => 'Động cơ làm mát bằng dung dịch dễ quá nhiệt nếu thiếu nước hoặc nghẹt két tản nhiệt.'
    },
    {
      id: 'rule-cvt-belt',
      icon: 'belt',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => bike.loaiXe === 'tay-ga' && bike.truyenDong === 'day-curoa',
      tieuDe: () => 'Kiểm tra dây curoa, bi nồi & lò xo nồi',
      noiDung: () => 'Vệ sinh bộ nồi sau mỗi 8.000 km và kiểm tra độ nứt dây curoa, độ mòn bi nồi. Nếu hay chạy phố đông, nên kiểm tra sớm hơn khoảng 20%.',
      lyDo: () => 'Xe tay ga truyền động dây curoa sinh nhiệt cao khi đi chậm, kẹt xe liên tục.'
    },
    {
      id: 'rule-tubeless-tire',
      icon: 'tire',
      uuTien: 'thap',
      dieuKien: ({ bike }) => bike.loaiLop === 'khong-sam',
      tieuDe: () => 'Kiểm tra áp suất & đinh ghim lốp không săm',
      noiDung: () => `Kiểm tra áp suất lốp mỗi 2–4 tuần và soi đinh ghim định kỳ. Cỡ lốp tham khảo của xe: ${bike.coLop || 'xem thông số trên hông lốp'}.`,
      lyDo: () => 'Lốp không săm thường xuống hơi từ từ khi dính đinh nên dễ bị bỏ qua nếu không kiểm tra.'
    },
    {
      id: 'rule-manual-clutch',
      icon: 'chain',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => bike.loaiXe === 'con-tay',
      tieuDe: () => 'Bôi trơn, căn sên & kiểm tra cáp côn',
      noiDung: () => 'Vệ sinh, bôi trơn xích mỗi 500 km (hoặc ngay sau khi đi mưa), kiểm tra độ chùng sên và độ rơ tay côn/cáp côn để sang số mượt mà.',
      lyDo: () => 'Xe côn tay sử dụng xích trần và cáp côn chịu lực kéo lớn khi tăng tốc.'
    },
    {
      id: 'rule-ev-care',
      icon: 'ev-battery',
      uuTien: 'cao',
      dieuKien: ({ bike }) => bike.loaiXe === 'xe-dien',
      tieuDe: () => 'Thói quen sạc pin & kiểm tra kín nước xe điện',
      noiDung: () => 'Tránh để pin cạn về 0% quá lâu và tránh sạc đầy 100% khi không dùng xe nhiều tuần (nên giữ 50–70%). Định kỳ kiểm tra phanh, lốp, gioăng kín nước và cập nhật phần mềm/firmware.',
      lyDo: () => 'Tuổi thọ pin và an toàn điện là yếu tố quan trọng nhất trên xe máy điện.'
    },
    {
      id: 'rule-age-5',
      icon: 'bulb',
      uuTien: 'trung-binh',
      dieuKien: ({ ageYears }) => ageYears >= 5 && ageYears < 10,
      tieuDe: () => 'Kiểm tra lão hóa cho xe trên 5 năm',
      noiDung: () => 'Kiểm tra toàn diện hệ thống dây điện, các giắc nối, tình trạng ắc quy, ống dẫn xăng/nước làm mát bằng cao su và phớt giảm xóc.',
      lyDo: ({ ageYears }) => `Xe đã sử dụng khoảng ${ageYears} năm, các chi tiết cao su và điện bắt đầu lão hóa.`
    },
    {
      id: 'rule-age-10',
      icon: 'waterproof',
      uuTien: 'cao',
      dieuKien: ({ ageYears }) => ageYears >= 10,
      tieuDe: () => 'Tổng kiểm tra khung sườn & giảm xóc (xe > 10 năm)',
      noiDung: () => 'Kiểm tra gỉ sét khung sườn, chén cổ, bạc đạn bánh xe, độ nhún và rò dầu giảm xóc trước/sau cùng toàn bộ hệ thống phanh.',
      lyDo: ({ ageYears }) => `Xe đã vận hành khoảng ${ageYears} năm, cần đảm bảo độ cứng vững khung gầm để chạy an toàn.`
    },
    {
      id: 'rule-habit-city',
      icon: 'oil',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => bike.loaiXe !== 'xe-dien' && (bike.thoiQuen || []).includes('pho-dong'),
      tieuDe: () => 'Rút ngắn chu kỳ nhớt & lọc gió khi chạy phố đông',
      noiDung: () => 'Ứng dụng đã tự rút ngắn khoảng 20% chu kỳ nhớt máy và lọc gió do xe thường xuyên dừng-chạy, kẹt xe và hít nhiều khói bụi.',
      lyDo: () => 'Bạn đã bật thói quen "Chạy phố đông / kẹt xe" trong hồ sơ xe.'
    },
    {
      id: 'rule-habit-flood',
      icon: 'gear',
      uuTien: 'cao',
      dieuKien: ({ bike }) => (bike.thoiQuen || []).includes('mua-ngap'),
      tieuDe: () => 'Kiểm tra sau khi đi mưa & đường ngập nước',
      noiDung: () => bike.loaiXe === 'tay-ga'
        ? 'Kiểm tra nhớt láp xem có bị lẫn nước (màu trắng đục như cà phê sữa), kiểm tra vòng bi bánh xe và vệ sinh cụm phanh sau mùa mưa.'
        : 'Kiểm tra vòng bi bánh xe, xích tải, phanh và các giắc điện gầm xe sau khi đi đường ngập nước.',
      lyDo: () => 'Bạn đã bật thói quen "Hay đi mưa, đường bụi hoặc ngập nước".'
    },
    {
      id: 'rule-habit-heavy',
      icon: 'brake',
      uuTien: 'trung-binh',
      dieuKien: ({ bike }) => (bike.thoiQuen || []).includes('cho-nang'),
      tieuDe: () => 'Kiểm tra phanh, lốp & giảm xóc khi hay chở nặng',
      noiDung: () => 'Kiểm tra độ mòn má phanh sớm hơn, bơm đúng áp suất lốp dành cho 2 người và chú ý độ nhún của phuộc sau.',
      lyDo: () => 'Bạn đã bật thói quen "Thường xuyên chở nặng / đi 2 người".'
    },
    {
      id: 'rule-repeat-issue',
      icon: 'bulb',
      uuTien: 'cao',
      dieuKien: ({ repeatedItem }) => Boolean(repeatedItem),
      tieuDe: ({ repeatedItem }) => `Hạng mục "${repeatedItem.ten}" lặp lại nhiều lần`,
      noiDung: ({ repeatedItem }) => `Bạn đã ghi nhận "${repeatedItem.ten}" ${repeatedItem.count} lần trong 90 ngày gần đây. Nên mang xe đến thợ uy tín kiểm tra nguyên nhân gốc thay vì chỉ thay thế tạm thời.`,
      lyDo: () => 'Phát hiện tần suất bảo dưỡng/sửa chữa bất thường từ lịch sử chi phí của bạn.'
    }
  ];

  function getSmartTips(bike, includeHandled = false) {
    const today = todayISO();
    const ageYears = bike.ngayMua ? Math.floor(daysBetween(bike.ngayMua, today) / 365) : 0;

    // Kiểm tra hạng mục lặp lại trong 90 ngày gần đây
    const recentLogs = state.logs.filter(
      (l) => l.bikeId === bike.id && daysBetween(l.date, today) <= 90
    );
    const counts = {};
    recentLogs.forEach((l) => {
      (l.items || []).forEach((id) => {
        counts[id] = (counts[id] || 0) + 1;
      });
    });
    let repeatedItem = null;
    Object.keys(counts).forEach((id) => {
      // Bỏ qua bôi trơn xích vì 90 ngày có thể bôi trơn 2-3 lần là bình thường
      if (id !== 'boi-tron-xich' && counts[id] >= 2 && !repeatedItem) {
        repeatedItem = { id, ten: getItemMeta(id).ten, count: counts[id] };
      }
    });

    const ctx = { bike, ageYears, repeatedItem };
    const priorityWeight = { cao: 3, 'trung-binh': 2, thap: 1 };
    const now = Date.now();

    const matched = [];
    SMART_RULES.forEach((rule) => {
      if (!rule.dieuKien(ctx)) return;
      const key = `${bike.id}_${rule.id}`;
      const st = state.tipStates[key];
      if (!includeHandled && st) {
        if (st.status === 'done' || st.status === 'dismissed') return;
        if (st.status === 'snoozed' && st.until && st.until > now) return;
      }
      matched.push({
        id: rule.id,
        key,
        icon: rule.icon,
        uuTien: rule.uuTien,
        tieuDe: rule.tieuDe(ctx),
        noiDung: rule.noiDung(ctx),
        lyDo: rule.lyDo(ctx),
        state: st || null
      });
    });

    matched.sort((a, b) => (priorityWeight[b.uuTien] || 0) - (priorityWeight[a.uuTien] || 0));
    return matched;
  }

  // ==================== THÔNG BÁO (NOTIFICATION API + BANNER) ====================
  function checkAndNotifyDueItems() {
    const bike = getActiveBike();
    const banner = document.getElementById('inapp-banner');
    if (!bike) {
      banner.classList.add('hidden');
      return;
    }

    const items = evaluateBikeMaintenance(bike);
    const overdue = items.filter((i) => i.status === 'danger');
    const soon = items.filter((i) => i.status === 'warn');
    const dueCount = overdue.length + soon.length;

    // Cập nhật chấm đỏ trên tab Bảo dưỡng
    const badge = document.getElementById('nav-badge-due');
    if (dueCount > 0) {
      badge.textContent = dueCount > 9 ? '9+' : String(dueCount);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    if (overdue.length > 0) {
      const topNames = overdue.slice(0, 2).map((i) => i.meta.ten).join(', ');
      banner.className = 'inapp-banner danger';
      banner.innerHTML = `<span><strong>${escapeHtml(bike.tenHienThi)}:</strong> ${overdue.length} mục quá hạn (${escapeHtml(topNames)}).</span>
        <button type="button" class="btn btn-sm btn-danger" id="banner-goto-maint">Xem</button>`;
      banner.querySelector('#banner-goto-maint').addEventListener('click', () => switchTab('maintenance'));
    } else if (soon.length > 0) {
      banner.className = 'inapp-banner';
      banner.innerHTML = `<span><strong>${escapeHtml(bike.tenHienThi)}:</strong> ${soon.length} hạng mục sắp đến hạn bảo dưỡng.</span>
        <button type="button" class="btn btn-sm btn-secondary" id="banner-goto-maint">Xem</button>`;
      banner.querySelector('#banner-goto-maint').addEventListener('click', () => switchTab('maintenance'));
    } else {
      banner.classList.add('hidden');
    }

    // Gửi Notification hệ thống (chỉ 1 lần mỗi phiên mở app nếu được cấp quyền)
    if (
      state.notificationsEnabled &&
      dueCount > 0 &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      !sessionStorage.getItem('bdxm_notified_session')
    ) {
      sessionStorage.setItem('bdxm_notified_session', '1');
      try {
        new Notification(`Nhắc bảo dưỡng: ${bike.tenHienThi}`, {
          body: overdue.length > 0
            ? `Có ${overdue.length} hạng mục đã quá hạn cần làm ngay.`
            : `Có ${soon.length} hạng mục sắp đến hạn bảo dưỡng.`,
          icon: 'icons/icon-192.png'
        });
      } catch (e) {
        // Một số trình duyệt di động yêu cầu SW để hiển thị notification, banner trong app đã xử lý thay thế
      }
    }
  }

  // ==================== CHUYỂN TAB ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach((btn) => btn.classList.remove('active'));

    const targetPanel = document.getElementById(`tab-${tabName}`);
    const targetNav = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
    if (targetPanel) targetPanel.classList.add('active');
    if (targetNav) targetNav.classList.add('active');

    const titles = {
      overview: ['Tổng quan', 'Theo dõi tình trạng xe máy'],
      maintenance: ['Bảo dưỡng', 'Lịch nhắc theo km và thời gian'],
      history: ['Lịch sử & Thống kê', 'Chi phí và nhật ký chăm sóc xe'],
      settings: ['Cài đặt', 'Dữ liệu xe, sao lưu & tùy chọn']
    };
    document.getElementById('header-title').textContent = titles[tabName][0];
    document.getElementById('header-subtitle').textContent = titles[tabName][1];

    // Ẩn FAB trên tab Cài đặt hoặc khi chưa có xe
    const fab = document.getElementById('fab-log-maintenance');
    if (tabName === 'settings' || state.bikes.length === 0) {
      fab.classList.add('hidden');
    } else {
      fab.classList.remove('hidden');
    }

    renderActiveTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderActiveTab() {
    checkAndNotifyDueItems();
    if (state.activeTab === 'overview') renderOverview();
    else if (state.activeTab === 'maintenance') renderMaintenance();
    else if (state.activeTab === 'history') renderHistory();
    else if (state.activeTab === 'settings') renderSettings();
  }

  // ==================== EMPTY STATE SVG ====================
  function renderEmptyStateHtml(title, desc, btnLabel, btnId) {
    return `
      <div class="empty-state">
        <svg class="empty-svg" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="52" fill="var(--primary-soft)"/>
          <circle cx="38" cy="76" r="14" stroke="var(--primary)" stroke-width="5"/>
          <circle cx="84" cy="76" r="14" stroke="var(--primary)" stroke-width="5"/>
          <path d="M38 76L54 52H74L84 76" stroke="var(--primary)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M52 52L46 42H58" stroke="var(--primary)" stroke-width="5" stroke-linecap="round"/>
          <path d="M74 52L80 42H88" stroke="var(--primary)" stroke-width="5" stroke-linecap="round"/>
        </svg>
        <h3 class="empty-title">${escapeHtml(title)}</h3>
        <p class="empty-desc">${escapeHtml(desc)}</p>
        ${btnLabel ? `<button type="button" class="btn btn-primary" id="${btnId}">${escapeHtml(btnLabel)}</button>` : ''}
      </div>
    `;
  }

  // ==================== RENDER TAB 1: TỔNG QUAN ====================
  function renderOverview() {
    const container = document.getElementById('overview-content');
    if (state.bikes.length === 0) {
      container.innerHTML = renderEmptyStateHtml(
        'Chưa có hồ sơ xe nào',
        'Thêm chiếc xe máy của bạn để ứng dụng tự động tính lịch thay nhớt, nhắc bảo dưỡng và gợi ý chăm sóc phù hợp.',
        '+ Thêm xe đầu tiên',
        'btn-empty-add-bike'
      );
      container.querySelector('#btn-empty-add-bike').addEventListener('click', () => openBikeFormSheet());
      return;
    }

    const bike = getActiveBike();
    const items = evaluateBikeMaintenance(bike);
    const urgentItems = items.filter((i) => i.status === 'danger' || i.status === 'warn');
    const tips = getSmartTips(bike, false);
    const topTips = tips.slice(0, 3);

    // Thanh chuyển đổi nhanh giữa nhiều xe
    const switcherHtml = `
      <div class="bike-switcher">
        ${state.bikes.map((b) => `
          <button type="button" class="bike-pill ${b.id === bike.id ? 'active' : ''}" data-select-bike="${b.id}">
            <span>${escapeHtml(b.tenHienThi)}</span>
          </button>
        `).join('')}
        <button type="button" class="bike-pill" id="btn-switcher-add">+ Thêm xe</button>
      </div>
    `;

    // Thẻ xe nổi bật (Hero)
    const heroHtml = `
      <div class="hero-bike-card">
        <div class="hero-top">
          <div>
            <h2 class="hero-bike-name">${escapeHtml(bike.tenHienThi)}</h2>
            <p class="hero-bike-meta">
              ${bike.bienSo ? `<span class="plate-badge">${escapeHtml(bike.bienSo)}</span>` : ''}
              <span>${escapeHtml(DATA.LABELS.loaiXe[bike.loaiXe] || bike.loaiXe)}</span>
              ${bike.dungTich ? `<span>• ${escapeHtml(bike.dungTich)}</span>` : ''}
            </p>
          </div>
          <button type="button" class="hero-info-btn" id="btn-open-bike-info">Thông tin xe</button>
        </div>
        <div class="hero-odo-row">
          <div>
            <div class="hero-odo-label">Số km hiện tại (ODO)</div>
            <div class="hero-odo-value">${formatNumber(bike.kmHienTai)}<span class="hero-odo-unit">km</span></div>
          </div>
          <button type="button" class="btn-hero-odo" id="btn-quick-odo">Cập nhật km</button>
        </div>
      </div>
    `;

    // Mục Cần làm sớm
    const urgentHtml = `
      <div class="section-head">
        <h3 class="section-title">Cần làm sớm (${urgentItems.length})</h3>
        <button type="button" class="section-link" id="link-all-maint">Xem tất cả →</button>
      </div>
      ${
        urgentItems.length === 0
          ? `<div class="card" style="display:flex;align-items:center;gap:12px;">
               <div class="maint-icon-wrap" style="background:var(--ok-soft);color:var(--ok);">${ICONS.waterproof}</div>
               <div>
                 <div style="font-weight:700;font-size:14.5px;">Xe đang ở trạng thái tốt!</div>
                 <div style="font-size:12.5px;color:var(--text-muted);">Chưa có hạng mục nào quá hạn hoặc sắp đến hạn.</div>
               </div>
             </div>`
          : urgentItems.slice(0, 4).map((item) => renderMaintCardHtml(item, true)).join('')
      }
    `;

    // Mục Gợi ý riêng cho xe của bạn (tối đa 3 thẻ ưu tiên cao nhất)
    const tipsHtml = `
      <div class="section-head">
        <h3 class="section-title">Gợi ý riêng cho xe của bạn</h3>
        ${tips.length > 0 ? `<button type="button" class="section-link" id="link-all-tips">Xem tất cả (${tips.length})</button>` : ''}
      </div>
      ${
        topTips.length === 0
          ? `<div class="card" style="font-size:13.5px;color:var(--text-muted);">Bạn đã xử lý hết các gợi ý hiện tại cho xe này.</div>`
          : topTips.map((tip) => renderTipCardHtml(tip)).join('')
      }
      <div class="disclaimer-box">${escapeHtml(DATA.DISCLAIMER_TEXT)}</div>
    `;

    // Tiến độ các hạng mục chính
    const overviewGridHtml = `
      <div class="section-head">
        <h3 class="section-title">Tất cả hạng mục (${items.length})</h3>
      </div>
      ${items.slice(0, 6).map((item) => renderMaintCardHtml(item, false)).join('')}
    `;

    container.innerHTML = switcherHtml + heroHtml + urgentHtml + tipsHtml + overviewGridHtml;

    // Gắn sự kiện
    container.querySelectorAll('[data-select-bike]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeBikeId = btn.dataset.selectBike;
        saveState();
        renderActiveTab();
      });
    });
    container.querySelector('#btn-switcher-add').addEventListener('click', () => openBikeFormSheet());
    container.querySelector('#btn-quick-odo').addEventListener('click', () => openQuickOdoSheet(bike));
    container.querySelector('#btn-open-bike-info').addEventListener('click', () => openBikeInfoSheet(bike));
    container.querySelector('#link-all-maint').addEventListener('click', () => switchTab('maintenance'));
    const allTipsBtn = container.querySelector('#link-all-tips');
    if (allTipsBtn) {
      allTipsBtn.addEventListener('click', () => openAllTipsSheet(bike));
    }

    bindMaintCardEvents(container, bike);
    bindTipCardEvents(container, bike);
  }

  function renderMaintCardHtml(item, compact) {
    const statusLabel =
      item.status === 'danger' ? 'Quá hạn' : item.status === 'warn' ? 'Sắp đến hạn' : 'Ổn định';

    const kmText =
      item.kmConLai <= 0
        ? `Quá ${formatNumber(Math.abs(item.kmConLai))} km`
        : `Còn ${formatNumber(item.kmConLai)} km`;

    const timeText =
      item.ngayConLai <= 0
        ? `Quá ${Math.abs(item.ngayConLai)} ngày`
        : item.ngayConLai > 60
        ? `Còn ~${Math.round(item.ngayConLai / 30)} tháng`
        : `Còn ${item.ngayConLai} ngày`;

    return `
      <div class="maint-card status-${item.status}" data-maint-card="${item.itemId}">
        <div class="maint-head">
          <div class="maint-icon-wrap">${ICONS[item.meta.icon] || ICONS.gear}</div>
          <div class="maint-info">
            <h4 class="maint-name">${escapeHtml(item.meta.ten)}</h4>
            <p class="maint-sub">Chu kỳ: ${formatNumber(item.effectiveKm)} km / ${item.effectiveMonths} tháng${item.harsh ? ' (đã rút ngắn)' : ''}</p>
          </div>
          <span class="status-pill ${item.status}">${statusLabel}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${item.status}" style="width:${item.usedPct}%"></div>
        </div>
        <div class="maint-foot">
          <span><strong>${kmText}</strong> • ${timeText}</span>
          <span>Lần cuối: ${formatDateVN(item.ngayLanCuoi)}</span>
        </div>
        ${
          !compact
            ? `<div class="maint-actions">
                 <button type="button" class="btn btn-sm btn-primary" style="flex:1" data-quick-done="${item.itemId}">Ghi nhận đã làm</button>
                 <button type="button" class="btn btn-sm btn-secondary" data-edit-cycle="${item.itemId}">Sửa chu kỳ</button>
               </div>`
            : ''
        }
      </div>
    `;
  }

  function renderTipCardHtml(tip) {
    const prioLabel = tip.uuTien === 'cao' ? 'Ưu tiên cao' : tip.uuTien === 'trung-binh' ? 'Nên chú ý' : 'Tham khảo';
    return `
      <div class="tip-card" data-tip-id="${tip.id}">
        <div class="tip-head">
          <div class="maint-icon-wrap" style="width:36px;height:36px;border-radius:11px;">${ICONS[tip.icon] || ICONS.bulb}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
              <h4 class="tip-title">${escapeHtml(tip.tieuDe)}</h4>
              <span class="tip-priority ${tip.uuTien}">${prioLabel}</span>
            </div>
            <p class="tip-body">${escapeHtml(tip.noiDung)}</p>
            <div class="tip-reason"><strong>Vì sao:</strong> ${escapeHtml(tip.lyDo)}</div>
          </div>
        </div>
        <div class="tip-actions">
          <button type="button" class="btn btn-sm btn-primary" data-tip-action="done" data-tip-key="${tip.key}">Đã làm</button>
          <button type="button" class="btn btn-sm btn-secondary" data-tip-action="snooze" data-tip-key="${tip.key}">Nhắc lại sau</button>
          <button type="button" class="btn btn-sm btn-secondary" data-tip-action="dismiss" data-tip-key="${tip.key}">Bỏ qua</button>
        </div>
      </div>
    `;
  }

  function bindMaintCardEvents(root, bike) {
    root.querySelectorAll('[data-quick-done]').forEach((btn) => {
      btn.addEventListener('click', () => openLogMaintenanceSheet([btn.dataset.quickDone]));
    });
    root.querySelectorAll('[data-edit-cycle]').forEach((btn) => {
      btn.addEventListener('click', () => openEditCycleSheet(bike, btn.dataset.editCycle));
    });
  }

  function bindTipCardEvents(root, bike, onUpdated) {
    root.querySelectorAll('[data-tip-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.tipAction;
        const key = btn.dataset.tipKey;
        if (action === 'done') {
          state.tipStates[key] = { status: 'done', at: Date.now() };
          showToast('Đã đánh dấu hoàn tất gợi ý!', 'success');
        } else if (action === 'snooze') {
          state.tipStates[key] = { status: 'snoozed', until: Date.now() + 14 * 24 * 60 * 60 * 1000 };
          showToast('Sẽ nhắc lại gợi ý này sau 14 ngày.', 'info');
        } else {
          state.tipStates[key] = { status: 'dismissed', at: Date.now() };
          showToast('Đã ẩn gợi ý này.', 'info');
        }
        saveState();
        if (typeof onUpdated === 'function') onUpdated();
        else renderOverview();
      });
    });
  }

  // ==================== RENDER TAB 2: BẢO DƯỠNG ====================
  function renderMaintenance() {
    const container = document.getElementById('maintenance-content');
    const bike = getActiveBike();
    if (!bike) {
      container.innerHTML = renderEmptyStateHtml(
        'Chưa chọn xe để theo dõi',
        'Hãy thêm xe máy của bạn trước để xem danh sách hạng mục và chu kỳ bảo dưỡng.',
        '+ Thêm xe ngay',
        'btn-maint-add-bike'
      );
      container.querySelector('#btn-maint-add-bike').addEventListener('click', () => openBikeFormSheet());
      return;
    }

    const allItems = evaluateBikeMaintenance(bike);
    const counts = {
      all: allItems.length,
      danger: allItems.filter((i) => i.status === 'danger').length,
      warn: allItems.filter((i) => i.status === 'warn').length,
      ok: allItems.filter((i) => i.status === 'ok').length
    };
    const filtered = state.maintFilter === 'all' ? allItems : allItems.filter((i) => i.status === state.maintFilter);

    container.innerHTML = `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <div style="font-size:12px;color:var(--text-muted);">Đang xem lịch bảo dưỡng của</div>
          <div style="font-size:16px;font-weight:800;">${escapeHtml(bike.tenHienThi)} • ${formatNumber(bike.kmHienTai)} km</div>
        </div>
        <button type="button" class="btn btn-sm btn-outline" id="btn-maint-odo">Cập nhật km</button>
      </div>

      <div class="chip-row">
        <button type="button" class="chip ${state.maintFilter === 'all' ? 'active' : ''}" data-mfilter="all">Tất cả (${counts.all})</button>
        <button type="button" class="chip ${state.maintFilter === 'danger' ? 'active' : ''}" data-mfilter="danger">Quá hạn (${counts.danger})</button>
        <button type="button" class="chip ${state.maintFilter === 'warn' ? 'active' : ''}" data-mfilter="warn">Sắp đến (${counts.warn})</button>
        <button type="button" class="chip ${state.maintFilter === 'ok' ? 'active' : ''}" data-mfilter="ok">Ổn định (${counts.ok})</button>
      </div>

      ${
        filtered.length === 0
          ? `<div class="card" style="text-align:center;color:var(--text-muted);padding:24px;">Không có hạng mục nào trong nhóm lọc này.</div>`
          : filtered.map((item) => renderMaintCardHtml(item, false)).join('')
      }

      <div class="disclaimer-box">${escapeHtml(DATA.DISCLAIMER_TEXT)}</div>
    `;

    container.querySelector('#btn-maint-odo').addEventListener('click', () => openQuickOdoSheet(bike));
    container.querySelectorAll('[data-mfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.maintFilter = btn.dataset.mfilter;
        renderMaintenance();
      });
    });
    bindMaintCardEvents(container, bike);
  }

  // ==================== RENDER TAB 3: LỊCH SỬ & THỐNG KÊ ====================
  function renderHistory() {
    const container = document.getElementById('history-content');
    if (state.bikes.length === 0) {
      container.innerHTML = renderEmptyStateHtml(
        'Chưa có dữ liệu lịch sử',
        'Thêm xe và ghi nhận lần bảo dưỡng đầu tiên để theo dõi chi phí và lịch sử thay thế.',
        '+ Thêm xe ngay',
        'btn-hist-add-bike'
      );
      container.querySelector('#btn-hist-add-bike').addEventListener('click', () => openBikeFormSheet());
      return;
    }

    const segmentHtml = `
      <div class="segment-control">
        <button type="button" class="segment-btn ${state.historyView === 'list' ? 'active' : ''}" data-hview="list">Nhật ký</button>
        <button type="button" class="segment-btn ${state.historyView === 'stats' ? 'active' : ''}" data-hview="stats">Thống kê chi phí</button>
      </div>
    `;

    // Bộ lọc dùng chung cho cả Nhật ký và Thống kê
    const f = state.historyFilter;
    const filterHtml = `
      <div class="card">
        <div class="form-row-2" style="margin-bottom:10px;">
          <div>
            <label class="form-label" for="flt-bike">Chọn xe</label>
            <select id="flt-bike" class="form-control">
              <option value="all">Tất cả các xe</option>
              ${state.bikes.map((b) => `<option value="${b.id}" ${f.bikeId === b.id ? 'selected' : ''}>${escapeHtml(b.tenHienThi)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" for="flt-range">Thời gian</label>
            <select id="flt-range" class="form-control">
              <option value="all" ${f.range === 'all' ? 'selected' : ''}>Tất cả</option>
              <option value="30d" ${f.range === '30d' ? 'selected' : ''}>30 ngày qua</option>
              <option value="90d" ${f.range === '90d' ? 'selected' : ''}>3 tháng qua</option>
              <option value="year" ${f.range === 'year' ? 'selected' : ''}>Năm nay</option>
            </select>
          </div>
        </div>
        <div>
          <label class="form-label" for="flt-item">Hạng mục</label>
          <select id="flt-item" class="form-control">
            <option value="all">Tất cả hạng mục</option>
            ${DATA.MAINTENANCE_ITEMS.map((i) => `<option value="${i.id}" ${f.itemId === i.id ? 'selected' : ''}>${escapeHtml(i.ten)}</option>`).join('')}
          </select>
        </div>
      </div>
    `;

    const filteredLogs = getFilteredLogs();

    let bodyHtml = '';
    if (state.historyView === 'list') {
      if (filteredLogs.length === 0) {
        bodyHtml = renderEmptyStateHtml(
          'Chưa có bản ghi phù hợp',
          'Nhấn nút "Ghi nhận" ở góc dưới để lưu lần thay nhớt hoặc bảo dưỡng mới. Mẹo: vuốt sang trái trên thẻ lịch sử để xóa nhanh.',
          '+ Ghi nhận bảo dưỡng',
          'btn-hist-log-now'
        );
      } else {
        bodyHtml = `<p class="form-hint" style="margin:0 0 10px;">Mẹo: Vuốt thẻ sang trái trên điện thoại để xóa nhanh, hoặc nhấn nút Sửa/Xóa.</p>` +
          filteredLogs.map((log) => {
            const bike = state.bikes.find((b) => b.id === log.bikeId);
            const itemTags = (log.items || []).map((id) => `<span class="history-tag">${escapeHtml(getItemMeta(id).ten)}</span>`).join('');
            return `
              <div class="swipe-wrapper" data-log-id="${log.id}">
                <div class="swipe-delete-bg">Xóa mục này</div>
                <div class="history-card" data-swipe-card="${log.id}">
                  <div class="history-top">
                    <div>
                      <div style="font-weight:800;font-size:15px;">${escapeHtml(bike ? bike.tenHienThi : 'Xe đã xóa')}</div>
                      <div class="history-meta">${formatDateVN(log.date)} • ODO ${formatNumber(log.km)} km${log.place ? ` • ${escapeHtml(log.place)}` : ''}</div>
                    </div>
                    <div class="history-cost">${formatVND(log.cost)}</div>
                  </div>
                  <div class="history-tags">${itemTags}</div>
                  ${log.note ? `<div style="margin-top:8px;font-size:13px;color:var(--text-secondary);">${escapeHtml(log.note)}</div>` : ''}
                  <div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end;">
                    <button type="button" class="btn btn-sm btn-secondary" data-edit-log="${log.id}">Sửa</button>
                    <button type="button" class="btn btn-sm btn-danger" data-del-log="${log.id}">Xóa</button>
                  </div>
                </div>
              </div>
            `;
          }).join('');
      }
    } else {
      bodyHtml = renderStatsHtml(filteredLogs);
    }

    container.innerHTML = segmentHtml + filterHtml + bodyHtml;

    // Sự kiện chuyển view & lọc
    container.querySelectorAll('[data-hview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.historyView = btn.dataset.hview;
        renderHistory();
      });
    });
    container.querySelector('#flt-bike').addEventListener('change', (e) => {
      state.historyFilter.bikeId = e.target.value;
      renderHistory();
    });
    container.querySelector('#flt-range').addEventListener('change', (e) => {
      state.historyFilter.range = e.target.value;
      renderHistory();
    });
    container.querySelector('#flt-item').addEventListener('change', (e) => {
      state.historyFilter.itemId = e.target.value;
      renderHistory();
    });

    const logNowBtn = container.querySelector('#btn-hist-log-now');
    if (logNowBtn) logNowBtn.addEventListener('click', () => openLogMaintenanceSheet());

    if (state.historyView === 'list') {
      container.querySelectorAll('[data-edit-log]').forEach((btn) => {
        btn.addEventListener('click', () => openLogMaintenanceSheet(null, btn.dataset.editLog));
      });
      container.querySelectorAll('[data-del-log]').forEach((btn) => {
        btn.addEventListener('click', () => confirmDeleteLog(btn.dataset.delLog));
      });
      bindSwipeToDelete(container);
    } else {
      renderStatsCharts(filteredLogs);
    }
  }

  function getFilteredLogs() {
    const f = state.historyFilter;
    const today = todayISO();
    const currentYear = today.slice(0, 4);

    return state.logs
      .filter((l) => {
        if (f.bikeId !== 'all' && l.bikeId !== f.bikeId) return false;
        if (f.itemId !== 'all' && !(l.items || []).includes(f.itemId)) return false;
        if (f.range === '30d' && daysBetween(l.date, today) > 30) return false;
        if (f.range === '90d' && daysBetween(l.date, today) > 90) return false;
        if (f.range === 'year' && !String(l.date).startsWith(currentYear)) return false;
        return true;
      })
      .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : (b.km || 0) - (a.km || 0)));
  }

  // Hỗ trợ cử chỉ vuốt sang trái để xóa trên điện thoại
  function bindSwipeToDelete(container) {
    container.querySelectorAll('[data-swipe-card]').forEach((card) => {
      let startX = 0;
      let startY = 0;
      let currentX = 0;
      let swiping = false;
      const logId = card.dataset.swipeCard;

      card.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        currentX = 0;
        swiping = false;
      }, { passive: true });

      card.addEventListener('touchmove', (e) => {
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (!swiping && Math.abs(dx) > Math.abs(dy) && dx < -12) {
          swiping = true;
        }
        if (swiping && dx < 0) {
          currentX = Math.max(-120, dx);
          card.style.transition = 'none';
          card.style.transform = `translateX(${currentX}px)`;
        }
      }, { passive: true });

      card.addEventListener('touchend', () => {
        card.style.transition = 'transform 0.2s ease';
        if (currentX <= -85) {
          card.style.transform = 'translateX(0)';
          confirmDeleteLog(logId);
        } else {
          card.style.transform = 'translateX(0)';
        }
      });
    });
  }

  function confirmDeleteLog(logId) {
    openConfirmSheet(
      'Xóa bản ghi bảo dưỡng?',
      'Hành động này sẽ xóa lần bảo dưỡng khỏi nhật ký chi phí và không thể hoàn tác.',
      'Xóa ngay',
      () => {
        state.logs = state.logs.filter((l) => l.id !== logId);
        saveState();
        showToast('Đã xóa bản ghi bảo dưỡng.', 'success');
        renderHistory();
      },
      true
    );
  }

  function computeStats(logs) {
    const today = todayISO();
    const curMonth = today.slice(0, 7);
    const curYear = today.slice(0, 4);

    let totalAll = 0;
    let totalMonth = 0;
    let totalYear = 0;
    const byCategory = {};
    const byMonth = {};

    logs.forEach((l) => {
      const cost = Number(l.cost) || 0;
      totalAll += cost;
      if (String(l.date).startsWith(curMonth)) totalMonth += cost;
      if (String(l.date).startsWith(curYear)) totalYear += cost;

      const ym = String(l.date || '').slice(0, 7) || 'Khác';
      byMonth[ym] = (byMonth[ym] || 0) + cost;

      const items = l.items && l.items.length ? l.items : ['khac'];
      const splitCost = cost / items.length;
      items.forEach((id) => {
        const label = getItemMeta(id).ten;
        byCategory[label] = (byCategory[label] || 0) + splitCost;
      });
    });

    // Tính chi phí trung bình mỗi 1.000 km
    let avgPer1000Km = 0;
    if (logs.length >= 2) {
      const kms = logs.map((l) => Number(l.km) || 0).filter((k) => k > 0);
      if (kms.length >= 2) {
        const span = Math.max(...kms) - Math.min(...kms);
        if (span >= 100) avgPer1000Km = (totalAll / span) * 1000;
      }
    } else if (logs.length === 1 && logs[0].km > 0) {
      avgPer1000Km = (totalAll / Math.max(logs[0].km, 1000)) * 1000;
    }

    return { totalAll, totalMonth, totalYear, avgPer1000Km, byCategory, byMonth };
  }

  function renderStatsHtml(logs) {
    if (logs.length === 0) {
      return renderEmptyStateHtml(
        'Chưa có số liệu thống kê',
        'Ghi nhận ít nhất 1 lần bảo dưỡng để xem tổng chi phí theo tháng, năm và biểu đồ phân bổ.',
        '+ Ghi nhận ngay',
        'btn-hist-log-now'
      );
    }

    const st = computeStats(logs);
    const hasChartJs = typeof window.Chart !== 'undefined';

    const catEntries = Object.entries(st.byCategory).sort((a, b) => b[1] - a[1]);
    const monthEntries = Object.entries(st.byMonth).sort((a, b) => a[0].localeCompare(b[0])).slice(-6);

    return `
      <div class="stats-grid">
        <div class="stat-box">
          <div class="stat-label">Tổng chi (bộ lọc)</div>
          <div class="stat-val" style="color:var(--primary);">${formatVND(st.totalAll)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">TB mỗi 1.000 km</div>
          <div class="stat-val">${st.avgPer1000Km > 0 ? formatVND(st.avgPer1000Km) : 'Chưa đủ km'}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Tháng này</div>
          <div class="stat-val">${formatVND(st.totalMonth)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Năm nay</div>
          <div class="stat-val">${formatVND(st.totalYear)}</div>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:6px;">Chi phí theo tháng</h3>
        ${hasChartJs ? '<div class="chart-wrap"><canvas id="chart-monthly"></canvas></div>' : '<p class="form-hint">Đang ở chế độ offline — hiển thị bảng số liệu chi tiết bên dưới.</p>'}
        <div class="spec-list" style="margin-top:10px;">
          ${monthEntries.map(([m, v]) => `<div class="spec-row"><span class="spec-key">Tháng ${escapeHtml(m)}</span><span class="spec-val">${formatVND(v)}</span></div>`).join('')}
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:6px;">Phân bổ theo hạng mục</h3>
        ${hasChartJs ? '<div class="chart-wrap"><canvas id="chart-category"></canvas></div>' : ''}
        <div class="spec-list" style="margin-top:10px;">
          ${catEntries.map(([k, v]) => `<div class="spec-row"><span class="spec-key">${escapeHtml(k)}</span><span class="spec-val">${formatVND(v)}</span></div>`).join('')}
        </div>
      </div>
    `;
  }

  function renderStatsCharts(logs) {
    if (typeof window.Chart === 'undefined' || logs.length === 0) return;

    if (chartInstances.monthly) chartInstances.monthly.destroy();
    if (chartInstances.category) chartInstances.category.destroy();

    const st = computeStats(logs);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#CBD5E1' : '#475569';
    const gridColor = isDark ? 'rgba(248,250,252,0.08)' : 'rgba(15,23,42,0.06)';

    const monthEntries = Object.entries(st.byMonth).sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
    const monthlyCtx = document.getElementById('chart-monthly');
    if (monthlyCtx) {
      chartInstances.monthly = new window.Chart(monthlyCtx, {
        type: 'bar',
        data: {
          labels: monthEntries.map(([m]) => m),
          datasets: [{
            label: 'Chi phí (VNĐ)',
            data: monthEntries.map(([, v]) => Math.round(v)),
            backgroundColor: '#EA580C',
            borderRadius: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { ticks: { color: textColor }, grid: { color: gridColor } }
          }
        }
      });
    }

    const catEntries = Object.entries(st.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const catCtx = document.getElementById('chart-category');
    if (catCtx) {
      chartInstances.category = new window.Chart(catCtx, {
        type: 'doughnut',
        data: {
          labels: catEntries.map(([k]) => k),
          datasets: [{
            data: catEntries.map(([, v]) => Math.round(v)),
            backgroundColor: ['#EA580C', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#64748B'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { color: textColor, boxWidth: 12 } }
          }
        }
      });
    }
  }

  // ==================== RENDER TAB 4: CÀI ĐẶT ====================
  function renderSettings() {
    const container = document.getElementById('settings-content');
    const apiKey = getGeminiApiKey();
    const totalCatalog = getAllCatalogVehicles().length;
    const notifPerm = 'Notification' in window ? Notification.permission : 'unsupported';

    container.innerHTML = `
      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px;">Giao diện & Thông báo</h3>
        <div class="setting-row">
          <div>
            <p class="setting-title">Chế độ màu</p>
            <p class="setting-desc">Tự theo hệ thống hoặc chọn thủ công</p>
          </div>
          <select id="set-theme" class="form-control" style="width:auto;min-width:138px;">
            <option value="system" ${state.theme === 'system' ? 'selected' : ''}>Theo hệ thống</option>
            <option value="light" ${state.theme === 'light' ? 'selected' : ''}>Sáng</option>
            <option value="dark" ${state.theme === 'dark' ? 'selected' : ''}>Tối</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <p class="setting-title">Nhắc lịch khi mở app</p>
            <p class="setting-desc">${notifPerm === 'denied' ? 'Trình duyệt đang chặn thông báo — sẽ dùng banner trong app.' : 'Dùng Notification API nếu trình duyệt cho phép.'}</p>
          </div>
          <button type="button" class="btn btn-sm ${state.notificationsEnabled ? 'btn-primary' : 'btn-secondary'}" id="btn-toggle-notif">
            ${state.notificationsEnabled ? 'Đang bật' : 'Đang tắt'}
          </button>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h3 class="section-title">Quản lý hồ sơ xe (${state.bikes.length})</h3>
          <button type="button" class="btn btn-sm btn-primary" id="btn-set-add-bike">+ Thêm xe</button>
        </div>
        ${
          state.bikes.length === 0
            ? '<p class="form-hint">Chưa có xe nào được lưu.</p>'
            : state.bikes.map((b) => `
                <div class="setting-row">
                  <div>
                    <p class="setting-title">${escapeHtml(b.tenHienThi)}</p>
                    <p class="setting-desc">${b.bienSo ? escapeHtml(b.bienSo) + ' • ' : ''}${formatNumber(b.kmHienTai)} km</p>
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-sm btn-secondary" data-edit-bike="${b.id}">Sửa</button>
                    <button type="button" class="btn btn-sm btn-danger" data-del-bike="${b.id}">Xóa</button>
                  </div>
                </div>
              `).join('')
        }
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:6px;">Cập nhật dữ liệu xe</h3>
        <p class="form-hint" style="margin-top:0;margin-bottom:12px;">
          Phiên bản dữ liệu: <strong>v${escapeHtml(dataMeta.version)}</strong> • Cập nhật: <strong>${formatDateVN(dataMeta.updatedAt)}</strong> • Kho hiện có <strong>${totalCatalog}</strong> dòng xe.
        </p>

        <div class="form-row-2" style="margin-bottom:10px;">
          <button type="button" class="btn btn-sm btn-secondary" id="btn-import-vehicles">Nhập file xe.json</button>
          <button type="button" class="btn btn-sm btn-secondary" id="btn-export-vehicles">Xuất file xe.json</button>
        </div>

        <button type="button" class="btn btn-sm btn-outline btn-block" id="btn-add-catalog-manual" style="margin-bottom:10px;">
          + Thêm dòng xe mới thủ công vào kho
        </button>

        <div style="padding-top:10px;border-top:1px solid var(--border);">
          <p class="setting-title" style="margin-bottom:4px;">Tra cứu đời xe mới bằng AI (tùy chọn)</p>
          <p class="setting-desc" style="margin-bottom:8px;">Dán Gemini API Key cá nhân (chỉ lưu trên máy bạn). Không có key ứng dụng vẫn hoạt động offline bình thường.</p>
          <div style="display:flex;gap:8px;margin-bottom:8px;">
            <input type="password" id="input-gemini-key" class="form-control" placeholder="Dán Gemini API Key..." value="${escapeHtml(apiKey)}">
            <button type="button" class="btn btn-sm btn-secondary" id="btn-save-gemini-key">Lưu</button>
          </div>
          ${
            apiKey
              ? `<button type="button" class="btn btn-sm btn-primary btn-block" id="btn-open-ai-lookup">Tra cứu thông tin xe bằng AI</button>`
              : ''
          }
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:8px;">Sao lưu & Xuất dữ liệu</h3>
        <div class="form-row-2" style="margin-bottom:10px;">
          <button type="button" class="btn btn-sm btn-secondary" id="btn-export-backup">Xuất JSON sao lưu</button>
          <button type="button" class="btn btn-sm btn-secondary" id="btn-import-backup">Nhập JSON khôi phục</button>
        </div>
        <button type="button" class="btn btn-sm btn-outline btn-block" id="btn-export-csv">Xuất lịch sử chi phí ra CSV (Excel)</button>
      </div>

      <div class="disclaimer-box">
        <strong>Lưu ý sử dụng:</strong> ${escapeHtml(DATA.DISCLAIMER_TEXT)} Toàn bộ dữ liệu của bạn được lưu trực tiếp trên trình duyệt điện thoại (localStorage) và hoạt động ngay cả khi tắt mạng.
      </div>
    `;

    // Gắn sự kiện Cài đặt
    container.querySelector('#set-theme').addEventListener('change', (e) => {
      state.theme = e.target.value;
      saveState();
      applyTheme();
      showToast('Đã cập nhật chế độ hiển thị.', 'success');
    });

    container.querySelector('#btn-toggle-notif').addEventListener('click', async () => {
      if (!('Notification' in window)) {
        showToast('Trình duyệt này không hỗ trợ Notification API, ứng dụng sẽ dùng banner nhắc trong app.', 'warn');
        return;
      }
      if (!state.notificationsEnabled) {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          state.notificationsEnabled = true;
          saveState();
          showToast('Đã bật thông báo nhắc lịch bảo dưỡng!', 'success');
        } else {
          state.notificationsEnabled = false;
          saveState();
          showToast('Quyền thông báo bị từ chối — ứng dụng sẽ nhắc bằng banner bên trong app.', 'warn');
        }
      } else {
        state.notificationsEnabled = false;
        saveState();
        showToast('Đã tắt thông báo hệ thống.', 'info');
      }
      renderSettings();
    });

    container.querySelector('#btn-set-add-bike').addEventListener('click', () => openBikeFormSheet());
    container.querySelectorAll('[data-edit-bike]').forEach((btn) => {
      btn.addEventListener('click', () => openBikeFormSheet(btn.dataset.editBike));
    });
    container.querySelectorAll('[data-del-bike]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = state.bikes.find((b) => b.id === btn.dataset.delBike);
        if (!target) return;
        openConfirmSheet(
          'Xóa hồ sơ xe?',
          `Xóa "${target.tenHienThi}" cùng toàn bộ lịch sử bảo dưỡng của xe này?`,
          'Xóa xe',
          () => {
            state.bikes = state.bikes.filter((b) => b.id !== target.id);
            state.logs = state.logs.filter((l) => l.bikeId !== target.id);
            state.activeBikeId = state.bikes[0] ? state.bikes[0].id : null;
            saveState();
            showToast('Đã xóa hồ sơ xe.', 'success');
            renderSettings();
          },
          true
        );
      });
    });

    // Nhập / Xuất dữ liệu xe & Sao lưu
    container.querySelector('#btn-import-vehicles').addEventListener('click', () => {
      pendingFileImportMode = 'vehicles';
      document.getElementById('hidden-file-input').click();
    });
    container.querySelector('#btn-export-vehicles').addEventListener('click', exportVehiclesJson);
    container.querySelector('#btn-add-catalog-manual').addEventListener('click', openAddCatalogVehicleSheet);

    container.querySelector('#btn-save-gemini-key').addEventListener('click', () => {
      const val = container.querySelector('#input-gemini-key').value;
      setGeminiApiKey(val);
      showToast(val.trim() ? 'Đã lưu Gemini API Key cục bộ trên máy bạn.' : 'Đã xóa Gemini API Key.', 'success');
      renderSettings();
    });
    const aiBtn = container.querySelector('#btn-open-ai-lookup');
    if (aiBtn) aiBtn.addEventListener('click', openAiLookupSheet);

    container.querySelector('#btn-export-backup').addEventListener('click', exportFullBackup);
    container.querySelector('#btn-import-backup').addEventListener('click', () => {
      pendingFileImportMode = 'backup';
      document.getElementById('hidden-file-input').click();
    });
    container.querySelector('#btn-export-csv').addEventListener('click', exportHistoryCSV);
  }

  // ==================== BOTTOM SHEETS NGHIỆP VỤ ====================

  // 1. Cập nhật số km nhanh
  function openQuickOdoSheet(bike) {
    openSheet(
      `Cập nhật km — ${bike.tenHienThi}`,
      `
        <form id="form-quick-odo">
          <div class="form-group">
            <label class="form-label" for="odo-input">Số km hiện tại trên đồng hồ (km)</label>
            <input type="number" id="odo-input" class="form-control" inputmode="numeric" min="${bike.kmHienTai || 0}" step="1" value="${bike.kmHienTai || 0}" required>
            <div class="form-hint">Số km trước đó: ${formatNumber(bike.kmHienTai)} km. Không được nhập nhỏ hơn số km hiện tại.</div>
          </div>
          <div class="chip-row">
            <button type="button" class="chip" data-add-km="100">+100 km</button>
            <button type="button" class="chip" data-add-km="500">+500 km</button>
            <button type="button" class="chip" data-add-km="1000">+1.000 km</button>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Lưu số km mới</button>
        </form>
      `,
      (body) => {
        const input = body.querySelector('#odo-input');
        input.focus();
        body.querySelectorAll('[data-add-km]').forEach((btn) => {
          btn.addEventListener('click', () => {
            input.value = (Number(input.value) || 0) + Number(btn.dataset.addKm);
          });
        });
        body.querySelector('#form-quick-odo').addEventListener('submit', (e) => {
          e.preventDefault();
          const newKm = Math.round(Number(input.value));
          if (isNaN(newKm) || newKm < (bike.kmHienTai || 0)) {
            showToast('Số km mới không được nhỏ hơn số km đã lưu trước đó.', 'error');
            return;
          }
          bike.kmHienTai = newKm;
          saveState();
          closeSheet();
          showToast(`Đã cập nhật ODO lên ${formatNumber(newKm)} km.`, 'success');
          renderActiveTab();
        });
      }
    );
  }

  // 2. Thêm / Sửa hồ sơ xe người dùng (chọn Hãng → Dòng xe → Đời xe → Tự điền)
  function openBikeFormSheet(editBikeId = null) {
    const existing = editBikeId ? state.bikes.find((b) => b.id === editBikeId) : null;
    const catalog = getAllCatalogVehicles();
    const brands = Array.from(new Set(catalog.map((v) => v.hang))).sort();

    const selectedTags = new Set(existing ? existing.tags || [] : []);
    const selectedHabits = new Set(existing ? existing.thoiQuen || [] : []);

    openSheet(
      existing ? 'Chỉnh sửa hồ sơ xe' : 'Thêm xe máy mới',
      `
        <form id="form-bike">
          ${
            !existing
              ? `
                <div class="form-row-2">
                  <div class="form-group">
                    <label class="form-label" for="bk-hang">Hãng xe</label>
                    <select id="bk-hang" class="form-control">
                      <option value="">-- Chọn hãng --</option>
                      ${brands.map((h) => `<option value="${escapeHtml(h)}">${escapeHtml(h)}</option>`).join('')}
                      <option value="__KHAC__">Khác (tự nhập)</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="bk-model">Dòng xe / Đời xe</label>
                    <select id="bk-model" class="form-control" disabled>
                      <option value="">Chọn hãng trước</option>
                    </select>
                  </div>
                </div>
                <div id="bk-trust-note" class="disclaimer-box hidden" style="margin-top:0;margin-bottom:12px;"></div>
              `
              : ''
          }

          <div class="form-group">
            <label class="form-label" for="bk-ten">Tên hiển thị của xe *</label>
            <input type="text" id="bk-ten" class="form-control" placeholder="VD: Honda Air Blade 160" value="${escapeHtml(existing ? existing.tenHienThi : '')}" required>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="bk-bienso">Biển số (tùy chọn)</label>
              <input type="text" id="bk-bienso" class="form-control" placeholder="VD: 75F1-123.45" value="${escapeHtml(existing ? existing.bienSo || '' : '')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="bk-ngaymua">Ngày mua / sử dụng</label>
              <input type="date" id="bk-ngaymua" class="form-control" value="${escapeHtml(existing ? existing.ngayMua || todayISO() : todayISO())}">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="bk-km">Số km hiện tại *</label>
              <input type="number" id="bk-km" class="form-control" inputmode="numeric" min="0" value="${existing ? existing.kmHienTai : 0}" required>
            </div>
            <div class="form-group">
              <label class="form-label" for="bk-loai">Loại xe</label>
              <select id="bk-loai" class="form-control">
                ${Object.entries(DATA.LABELS.loaiXe).map(([k, v]) => `<option value="${k}" ${existing && existing.loaiXe === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="bk-dungtich">Dung tích / Công suất</label>
              <input type="text" id="bk-dungtich" class="form-control" placeholder="VD: 125 cc hoặc 1.800 W" value="${escapeHtml(existing ? existing.dungTich || '' : '')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="bk-lammat">Làm mát</label>
              <select id="bk-lammat" class="form-control">
                ${Object.entries(DATA.LABELS.lamMat).map(([k, v]) => `<option value="${k}" ${existing && existing.lamMat === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="bk-nhienlieu">Nhiên liệu</label>
              <select id="bk-nhienlieu" class="form-control">
                ${Object.entries(DATA.LABELS.nhienLieu).map(([k, v]) => `<option value="${k}" ${existing && existing.nhienLieu === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="bk-truyendong">Truyền động</label>
              <select id="bk-truyendong" class="form-control">
                ${Object.entries(DATA.LABELS.truyenDong).map(([k, v]) => `<option value="${k}" ${existing && existing.truyenDong === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="bk-nhot">Nhớt khuyến nghị</label>
              <input type="text" id="bk-nhot" class="form-control" placeholder="VD: 10W-30 (JASO MB)" value="${escapeHtml(existing ? existing.nhotKhuyenNghi || '' : '')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="bk-lop">Loại lốp</label>
              <select id="bk-lop" class="form-control">
                <option value="khong-sam" ${existing && existing.loaiLop === 'khong-sam' ? 'selected' : ''}>Lốp không săm</option>
                <option value="co-sam" ${existing && existing.loaiLop === 'co-sam' ? 'selected' : ''}>Lốp có săm</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Tính năng & Công nghệ (chạm để bật/tắt theo xe thực tế)</label>
            <div class="chip-row" id="bk-tags-wrap">
              ${Object.entries(DATA.FEATURE_CATALOG).map(([k, info]) => `
                <button type="button" class="feature-chip ${selectedTags.has(k) ? 'selected' : ''}" data-toggle-tag="${k}">
                  ${escapeHtml(info.ten)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Thói quen sử dụng</label>
            <div class="check-grid">
              ${Object.entries(DATA.LABELS.thoiQuen).map(([k, label]) => `
                <label class="check-item">
                  <input type="checkbox" name="thoiQuen" value="${k}" ${selectedHabits.has(k) ? 'checked' : ''}>
                  <span>${escapeHtml(label)}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block">${existing ? 'Lưu thay đổi' : 'Thêm xe vào danh sách'}</button>
        </form>
      `,
      (body) => {
        let chosenCatalog = null;

        // Xử lý chọn Hãng → Dòng xe → Tự điền thông số
        const hangSelect = body.querySelector('#bk-hang');
        const modelSelect = body.querySelector('#bk-model');
        const trustNote = body.querySelector('#bk-trust-note');

        if (hangSelect && modelSelect) {
          hangSelect.addEventListener('change', () => {
            const hang = hangSelect.value;
            chosenCatalog = null;
            trustNote.classList.add('hidden');
            if (!hang || hang === '__KHAC__') {
              modelSelect.innerHTML = '<option value="">Tự nhập thông số bên dưới</option>';
              modelSelect.disabled = true;
              return;
            }
            const models = catalog.filter((v) => v.hang === hang);
            modelSelect.disabled = false;
            modelSelect.innerHTML =
              '<option value="">-- Chọn dòng xe --</option>' +
              models.map((m) => `<option value="${m.id}">${escapeHtml(m.dongXe)} (${escapeHtml(m.doiXe)})</option>`).join('');
          });

          modelSelect.addEventListener('change', () => {
            const m = catalog.find((v) => v.id === modelSelect.value);
            if (!m) return;
            chosenCatalog = m;
            body.querySelector('#bk-ten').value = `${m.hang} ${m.dongXe}`;
            body.querySelector('#bk-loai').value = m.loaiXe;
            body.querySelector('#bk-dungtich').value = m.dungTich || '';
            body.querySelector('#bk-lammat').value = m.lamMat || 'gio';
            body.querySelector('#bk-nhienlieu').value = m.nhienLieu || 'fi';
            body.querySelector('#bk-truyendong').value = m.truyenDong || 'xich';
            body.querySelector('#bk-nhot').value = m.nhotKhuyenNghi || '';
            body.querySelector('#bk-lop').value = m.loaiLop || 'khong-sam';

            selectedTags.clear();
            (m.tags || []).forEach((t) => selectedTags.add(t));
            body.querySelectorAll('[data-toggle-tag]').forEach((btn) => {
              btn.classList.toggle('selected', selectedTags.has(btn.dataset.toggleTag));
            });

            if (m.doTinCay === 'can-doi-chieu') {
              trustNote.innerHTML = `<strong>Lưu ý đối chiếu:</strong> Thông số của dòng xe này có thể khác nhau theo từng phiên bản/năm sản xuất. Vui lòng kiểm tra lại sổ bảo hành. ${escapeHtml(m.ghiChu || '')}`;
              trustNote.classList.remove('hidden');
            } else if (m.ghiChu) {
              trustNote.innerHTML = `<strong>Ghi chú dòng xe:</strong> ${escapeHtml(m.ghiChu)}`;
              trustNote.classList.remove('hidden');
            } else {
              trustNote.classList.add('hidden');
            }
          });
        }

        // Bật/tắt chip tính năng
        body.querySelectorAll('[data-toggle-tag]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const k = btn.dataset.toggleTag;
            if (selectedTags.has(k)) selectedTags.delete(k);
            else selectedTags.add(k);
            btn.classList.toggle('selected', selectedTags.has(k));
          });
        });

        body.querySelector('#form-bike').addEventListener('submit', (e) => {
          e.preventDefault();
          const tenHienThi = body.querySelector('#bk-ten').value.trim();
          const kmHienTai = Math.round(Number(body.querySelector('#bk-km').value));
          if (!tenHienThi) {
            showToast('Vui lòng nhập tên xe.', 'error');
            return;
          }
          if (isNaN(kmHienTai) || kmHienTai < 0) {
            showToast('Số km không được âm.', 'error');
            return;
          }

          const loaiXe = body.querySelector('#bk-loai').value;
          const lamMat = body.querySelector('#bk-lammat').value;
          const habits = Array.from(body.querySelectorAll('input[name="thoiQuen"]:checked')).map((i) => i.value);
          const tags = Array.from(selectedTags);

          if (existing) {
            const typeChanged = existing.loaiXe !== loaiXe || existing.lamMat !== lamMat;
            Object.assign(existing, {
              tenHienThi,
              bienSo: body.querySelector('#bk-bienso').value.trim().toUpperCase(),
              ngayMua: body.querySelector('#bk-ngaymua').value || todayISO(),
              kmHienTai,
              loaiXe,
              dungTich: body.querySelector('#bk-dungtich').value.trim(),
              lamMat,
              nhienLieu: body.querySelector('#bk-nhienlieu').value,
              truyenDong: body.querySelector('#bk-truyendong').value,
              nhotKhuyenNghi: body.querySelector('#bk-nhot').value.trim() || null,
              loaiLop: body.querySelector('#bk-lop').value,
              coABS: tags.includes('abs'),
              tags,
              thoiQuen: habits
            });
            if (typeChanged) {
              existing.chuKyBaoDuong = DATA.taoChuKy(loaiXe, lamMat);
            }
            showToast('Đã cập nhật thông tin xe!', 'success');
          } else {
            const baseSchedule = chosenCatalog
              ? JSON.parse(JSON.stringify(chosenCatalog.chuKyBaoDuong))
              : DATA.taoChuKy(loaiXe, lamMat);

            // Khởi tạo mốc bảo dưỡng ban đầu tại số km & ngày hiện tại
            const mocBaoDuong = {};
            const today = todayISO();
            Object.keys(baseSchedule).forEach((itemId) => {
              mocBaoDuong[itemId] = { kmLanCuoi: kmHienTai, ngayLanCuoi: today };
            });

            const newBike = {
              id: uid('bike'),
              catalogId: chosenCatalog ? chosenCatalog.id : null,
              tenHienThi,
              hang: chosenCatalog ? chosenCatalog.hang : 'Khác',
              dongXe: chosenCatalog ? chosenCatalog.dongXe : tenHienThi,
              doiXe: chosenCatalog ? chosenCatalog.doiXe : '',
              bienSo: body.querySelector('#bk-bienso').value.trim().toUpperCase(),
              ngayMua: body.querySelector('#bk-ngaymua').value || today,
              kmHienTai,
              loaiXe,
              dungTich: body.querySelector('#bk-dungtich').value.trim(),
              lamMat,
              nhienLieu: body.querySelector('#bk-nhienlieu').value,
              truyenDong: body.querySelector('#bk-truyendong').value,
              nhotKhuyenNghi: body.querySelector('#bk-nhot').value.trim() || null,
              dungTichNhotMay: chosenCatalog ? chosenCatalog.dungTichNhotMay : null,
              dungTichNhotLap: chosenCatalog ? chosenCatalog.dungTichNhotLap : null,
              loaiPhanh: chosenCatalog ? chosenCatalog.loaiPhanh : '',
              coABS: tags.includes('abs'),
              loaiLop: body.querySelector('#bk-lop').value,
              coLop: chosenCatalog ? chosenCatalog.coLop : '',
              doTinCay: chosenCatalog ? chosenCatalog.doTinCay : 'can-doi-chieu',
              tags,
              thoiQuen: habits,
              chuKyBaoDuong: baseSchedule,
              mocBaoDuong
            };
            state.bikes.push(newBike);
            state.activeBikeId = newBike.id;
            showToast(`Đã thêm xe "${tenHienThi}"!`, 'success');
          }

          saveState();
          closeSheet();
          renderActiveTab();
        });
      }
    );
  }

  // 3. Màn hình Thông tin xe + chip tính năng (chạm để xem lưu ý bảo dưỡng)
  function openBikeInfoSheet(bike) {
    const tags = bike.tags || [];
    openSheet(
      `Thông tin xe — ${bike.tenHienThi}`,
      `
        ${
          bike.doTinCay === 'can-doi-chieu'
            ? `<div class="inapp-banner" style="margin:0 0 12px;"><span>Dữ liệu dòng xe này ở mức <strong>cần đối chiếu</strong> — hãy kiểm tra sổ bảo hành chính hãng.</span></div>`
            : ''
        }
        <div class="spec-list" style="margin-bottom:14px;">
          <div class="spec-row"><span class="spec-key">Loại xe</span><span class="spec-val">${escapeHtml(DATA.LABELS.loaiXe[bike.loaiXe] || bike.loaiXe)}</span></div>
          ${bike.bienSo ? `<div class="spec-row"><span class="spec-key">Biển số</span><span class="spec-val">${escapeHtml(bike.bienSo)}</span></div>` : ''}
          ${bike.dungTich ? `<div class="spec-row"><span class="spec-key">Dung tích / Công suất</span><span class="spec-val">${escapeHtml(bike.dungTich)}</span></div>` : ''}
          <div class="spec-row"><span class="spec-key">Làm mát</span><span class="spec-val">${escapeHtml(DATA.LABELS.lamMat[bike.lamMat] || bike.lamMat)}</span></div>
          <div class="spec-row"><span class="spec-key">Nhiên liệu</span><span class="spec-val">${escapeHtml(DATA.LABELS.nhienLieu[bike.nhienLieu] || bike.nhienLieu)}</span></div>
          <div class="spec-row"><span class="spec-key">Truyền động</span><span class="spec-val">${escapeHtml(DATA.LABELS.truyenDong[bike.truyenDong] || bike.truyenDong)}</span></div>
          ${bike.nhotKhuyenNghi ? `<div class="spec-row"><span class="spec-key">Nhớt khuyến nghị</span><span class="spec-val">${escapeHtml(bike.nhotKhuyenNghi)}</span></div>` : ''}
          ${bike.dungTichNhotMay ? `<div class="spec-row"><span class="spec-key">Dung tích nhớt máy</span><span class="spec-val">${bike.dungTichNhotMay} lít</span></div>` : ''}
          ${bike.dungTichNhotLap ? `<div class="spec-row"><span class="spec-key">Dung tích nhớt láp</span><span class="spec-val">${bike.dungTichNhotLap} ml</span></div>` : ''}
          <div class="spec-row"><span class="spec-key">Loại lốp</span><span class="spec-val">${escapeHtml(DATA.LABELS.loaiLop[bike.loaiLop] || '')}</span></div>
          ${bike.coLop ? `<div class="spec-row"><span class="spec-key">Cỡ lốp tham khảo</span><span class="spec-val">${escapeHtml(bike.coLop)}</span></div>` : ''}
          <div class="spec-row"><span class="spec-key">Ngày mua</span><span class="spec-val">${formatDateVN(bike.ngayMua)}</span></div>
        </div>

        <h4 class="section-title" style="margin-bottom:8px;">Tính năng & Công nghệ (chạm chip để xem lưu ý)</h4>
        ${
          tags.length === 0
            ? '<p class="form-hint">Chưa gắn tính năng nào. Nhấn Chỉnh sửa hồ sơ xe để bật thêm.</p>'
            : `<div class="chip-row">
                ${tags.map((t) => {
                  const info = DATA.FEATURE_CATALOG[t];
                  return `<button type="button" class="feature-chip selected" data-feature-info="${t}">${escapeHtml(info ? info.ten : t)}</button>`;
                }).join('')}
              </div>
              <div id="feature-detail-box" class="card" style="background:var(--bg-subtle);border:none;font-size:13.5px;">
                Chạm vào một chip tính năng phía trên để xem lưu ý bảo dưỡng riêng.
              </div>`
        }

        <div style="margin-top:14px;">
          <button type="button" class="btn btn-primary btn-block" id="btn-info-edit-bike">Chỉnh sửa hồ sơ xe</button>
        </div>
      `,
      (body) => {
        const detailBox = body.querySelector('#feature-detail-box');
        body.querySelectorAll('[data-feature-info]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const info = DATA.FEATURE_CATALOG[btn.dataset.featureInfo];
            if (info && detailBox) {
              detailBox.innerHTML = `<strong>${escapeHtml(info.ten)} (${escapeHtml(info.moTa)}):</strong><br>${escapeHtml(info.luuY)}`;
            }
          });
        });
        body.querySelector('#btn-info-edit-bike').addEventListener('click', () => {
          closeSheet();
          openBikeFormSheet(bike.id);
        });
      }
    );
  }

  // 4. Xem tất cả gợi ý thông minh
  function openAllTipsSheet(bike) {
    const tips = getSmartTips(bike, false);
    openSheet(
      `Tất cả gợi ý cho ${bike.tenHienThi}`,
      `
        <div id="all-tips-wrap">
          ${tips.length === 0 ? '<p class="form-hint">Không còn gợi ý nào chưa xử lý.</p>' : tips.map((t) => renderTipCardHtml(t)).join('')}
        </div>
        <div class="disclaimer-box">${escapeHtml(DATA.DISCLAIMER_TEXT)}</div>
      `,
      (body) => {
        bindTipCardEvents(body, bike, () => {
          openAllTipsSheet(bike);
          renderOverview();
        });
      }
    );
  }

  // 5. Ghi nhận / Sửa lần bảo dưỡng (chọn nhiều hạng mục, tự reset mốc)
  function openLogMaintenanceSheet(preselectedItems = null, editLogId = null) {
    const bike = getActiveBike();
    if (!bike) {
      showToast('Hãy thêm xe trước khi ghi nhận bảo dưỡng.', 'warn');
      return;
    }

    const editLog = editLogId ? state.logs.find((l) => l.id === editLogId) : null;
    const targetBike = editLog ? state.bikes.find((b) => b.id === editLog.bikeId) || bike : bike;
    const availableIds = Object.keys(targetBike.chuKyBaoDuong || {});
    const preSet = new Set(editLog ? editLog.items || [] : preselectedItems || []);

    openSheet(
      editLog ? 'Sửa bản ghi bảo dưỡng' : `Ghi nhận bảo dưỡng — ${targetBike.tenHienThi}`,
      `
        <form id="form-log-maint">
          <div class="form-group">
            <label class="form-label">Chọn hạng mục đã thực hiện *</label>
            <div class="check-grid">
              ${availableIds.map((id) => {
                const meta = getItemMeta(id);
                return `
                  <label class="check-item">
                    <input type="checkbox" name="logItems" value="${id}" ${preSet.has(id) ? 'checked' : ''}>
                    <span>${escapeHtml(meta.ten)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="log-date">Ngày thực hiện *</label>
              <input type="date" id="log-date" class="form-control" value="${editLog ? editLog.date : todayISO()}" required>
            </div>
            <div class="form-group">
              <label class="form-label" for="log-km">Số km lúc làm *</label>
              <input type="number" id="log-km" class="form-control" inputmode="numeric" min="0" value="${editLog ? editLog.km : targetBike.kmHienTai}" required>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="log-cost">Chi phí (VNĐ)</label>
              <input type="number" id="log-cost" class="form-control" inputmode="numeric" min="0" step="1000" placeholder="VD: 150000" value="${editLog ? editLog.cost : ''}">
            </div>
            <div class="form-group">
              <label class="form-label" for="log-place">Nơi thực hiện</label>
              <input type="text" id="log-place" class="form-control" placeholder="HEAD, Yamaha Town..." value="${escapeHtml(editLog ? editLog.place || '' : '')}">
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="log-note">Ghi chú (loại nhớt, phụ tùng...)</label>
            <textarea id="log-note" class="form-control" rows="2" placeholder="VD: Thay nhớt tổng hợp 10W-30 0.8L">${escapeHtml(editLog ? editLog.note || '' : '')}</textarea>
          </div>

          <button type="submit" class="btn btn-primary btn-block">${editLog ? 'Lưu thay đổi' : 'Lưu & đặt lại mốc bảo dưỡng'}</button>
        </form>
      `,
      (body) => {
        body.querySelector('#form-log-maint').addEventListener('submit', (e) => {
          e.preventDefault();
          const checked = Array.from(body.querySelectorAll('input[name="logItems"]:checked')).map((i) => i.value);
          if (checked.length === 0) {
            showToast('Vui lòng chọn ít nhất 1 hạng mục bảo dưỡng.', 'error');
            return;
          }

          const date = body.querySelector('#log-date').value || todayISO();
          const km = Math.round(Number(body.querySelector('#log-km').value));
          const cost = Math.round(Number(body.querySelector('#log-cost').value || 0));
          const place = body.querySelector('#log-place').value.trim();
          const note = body.querySelector('#log-note').value.trim();

          if (isNaN(km) || km < 0) {
            showToast('Số km không hợp lệ.', 'error');
            return;
          }
          if (isNaN(cost) || cost < 0) {
            showToast('Chi phí không được là số âm.', 'error');
            return;
          }

          if (editLog) {
            Object.assign(editLog, { date, km, items: checked, cost, place, note });
            showToast('Đã cập nhật bản ghi bảo dưỡng.', 'success');
          } else {
            state.logs.unshift({
              id: uid('log'),
              bikeId: targetBike.id,
              date,
              km,
              items: checked,
              cost,
              place,
              note
            });

            // Tự động cập nhật số km hiện tại nếu số km ghi nhận lớn hơn
            if (km > (targetBike.kmHienTai || 0)) {
              targetBike.kmHienTai = km;
            }
            // Reset mốc bảo dưỡng của các hạng mục đã chọn
            if (!targetBike.mocBaoDuong) targetBike.mocBaoDuong = {};
            checked.forEach((id) => {
              const prev = targetBike.mocBaoDuong[id];
              if (!prev || km >= (prev.kmLanCuoi || 0)) {
                targetBike.mocBaoDuong[id] = { kmLanCuoi: km, ngayLanCuoi: date };
              }
            });
            showToast(`Đã ghi nhận ${checked.length} hạng mục & đặt lại chu kỳ!`, 'success');
          }

          saveState();
          closeSheet();
          renderActiveTab();
        });
      }
    );
  }

  // 6. Chỉnh sửa chu kỳ bảo dưỡng riêng cho từng hạng mục của xe
  function openEditCycleSheet(bike, itemId) {
    const meta = getItemMeta(itemId);
    const cfg = bike.chuKyBaoDuong[itemId] || { km: 2000, thang: 3, heSoKhacNghiet: 0.8 };
    const rec = (bike.mocBaoDuong && bike.mocBaoDuong[itemId]) || { kmLanCuoi: bike.kmHienTai, ngayLanCuoi: todayISO() };

    openSheet(
      `Tùy chỉnh — ${meta.ten}`,
      `
        <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);">${escapeHtml(meta.moTa)}</p>
        <form id="form-edit-cycle">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cyc-km">Chu kỳ theo km</label>
              <input type="number" id="cyc-km" class="form-control" inputmode="numeric" min="200" step="100" value="${cfg.km}" required>
            </div>
            <div class="form-group">
              <label class="form-label" for="cyc-thang">Chu kỳ theo tháng</label>
              <input type="number" id="cyc-thang" class="form-control" inputmode="numeric" min="1" max="60" value="${cfg.thang}" required>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cyc-last-km">Km lần làm gần nhất</label>
              <input type="number" id="cyc-last-km" class="form-control" inputmode="numeric" min="0" value="${rec.kmLanCuoi}" required>
            </div>
            <div class="form-group">
              <label class="form-label" for="cyc-last-date">Ngày làm gần nhất</label>
              <input type="date" id="cyc-last-date" class="form-control" value="${rec.ngayLanCuoi}" required>
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Lưu thiết lập chu kỳ</button>
        </form>
      `,
      (body) => {
        body.querySelector('#form-edit-cycle').addEventListener('submit', (e) => {
          e.preventDefault();
          const km = Math.round(Number(body.querySelector('#cyc-km').value));
          const thang = Math.round(Number(body.querySelector('#cyc-thang').value));
          const kmLanCuoi = Math.round(Number(body.querySelector('#cyc-last-km').value));
          const ngayLanCuoi = body.querySelector('#cyc-last-date').value || todayISO();

          if (km < 200 || thang < 1 || kmLanCuoi < 0) {
            showToast('Giá trị chu kỳ hoặc số km không hợp lệ.', 'error');
            return;
          }
          bike.chuKyBaoDuong[itemId] = Object.assign({}, cfg, { km, thang });
          if (!bike.mocBaoDuong) bike.mocBaoDuong = {};
          bike.mocBaoDuong[itemId] = { kmLanCuoi, ngayLanCuoi };
          saveState();
          closeSheet();
          showToast(`Đã cập nhật chu kỳ cho "${meta.ten}".`, 'success');
          renderActiveTab();
        });
      }
    );
  }

  // 7. Thêm dòng xe mới thủ công vào kho dữ liệu cục bộ
  function openAddCatalogVehicleSheet() {
    const selectedTags = new Set();
    openSheet(
      'Thêm dòng xe mới vào kho dữ liệu',
      `
        <form id="form-add-catalog">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cat-hang">Hãng xe *</label>
              <input type="text" id="cat-hang" class="form-control" placeholder="VD: Honda, VinFast..." required>
            </div>
            <div class="form-group">
              <label class="form-label" for="cat-dong">Tên dòng xe *</label>
              <input type="text" id="cat-dong" class="form-control" placeholder="VD: ADV 160" required>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cat-doi">Đời xe (năm SX)</label>
              <input type="text" id="cat-doi" class="form-control" placeholder="VD: 2024–2026" value="2024–2026">
            </div>
            <div class="form-group">
              <label class="form-label" for="cat-loai">Loại xe</label>
              <select id="cat-loai" class="form-control">
                ${Object.entries(DATA.LABELS.loaiXe).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cat-cc">Dung tích / Công suất</label>
              <input type="text" id="cat-cc" class="form-control" placeholder="156.9 cc">
            </div>
            <div class="form-group">
              <label class="form-label" for="cat-nhot">Nhớt khuyến nghị</label>
              <input type="text" id="cat-nhot" class="form-control" placeholder="10W-30 (JASO MB)">
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cat-lammat">Làm mát</label>
              <select id="cat-lammat" class="form-control">
                ${Object.entries(DATA.LABELS.lamMat).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="cat-nhienlieu">Nhiên liệu</label>
              <select id="cat-nhienlieu" class="form-control">
                ${Object.entries(DATA.LABELS.nhienLieu).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Chọn tính năng của dòng xe</label>
            <div class="chip-row">
              ${Object.entries(DATA.FEATURE_CATALOG).map(([k, info]) => `<button type="button" class="feature-chip" data-cat-tag="${k}">${escapeHtml(info.ten)}</button>`).join('')}
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Lưu vào kho dữ liệu</button>
        </form>
      `,
      (body) => {
        body.querySelectorAll('[data-cat-tag]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const k = btn.dataset.catTag;
            if (selectedTags.has(k)) selectedTags.delete(k);
            else selectedTags.add(k);
            btn.classList.toggle('selected', selectedTags.has(k));
          });
        });

        body.querySelector('#form-add-catalog').addEventListener('submit', (e) => {
          e.preventDefault();
          const hang = body.querySelector('#cat-hang').value.trim();
          const dongXe = body.querySelector('#cat-dong').value.trim();
          if (!hang || !dongXe) return;
          const loaiXe = body.querySelector('#cat-loai').value;
          const lamMat = body.querySelector('#cat-lammat').value;

          const newItem = {
            id: uid('custom_v'),
            hang,
            dongXe,
            doiXe: body.querySelector('#cat-doi').value.trim() || 'Mới',
            loaiXe,
            dungTich: body.querySelector('#cat-cc').value.trim(),
            lamMat,
            nhienLieu: body.querySelector('#cat-nhienlieu').value,
            truyenDong: loaiXe === 'tay-ga' ? 'day-curoa' : loaiXe === 'xe-dien' ? 'dong-co-moay-o' : 'xich',
            nhotKhuyenNghi: loaiXe === 'xe-dien' ? null : (body.querySelector('#cat-nhot').value.trim() || '10W-30 / 10W-40'),
            dungTichNhotMay: null,
            dungTichNhotLap: null,
            loaiPhanh: '',
            coABS: selectedTags.has('abs'),
            loaiLop: loaiXe === 'so' ? 'co-sam' : 'khong-sam',
            coLop: '',
            tags: Array.from(selectedTags),
            chuKyBaoDuong: DATA.taoChuKy(loaiXe, lamMat),
            doTinCay: 'can-doi-chieu',
            ghiChu: 'Dòng xe do người dùng tự thêm vào kho dữ liệu.'
          };

          customVehicles.push(newItem);
          dataMeta.updatedAt = todayISO();
          saveCustomDB();
          closeSheet();
          showToast(`Đã thêm "${hang} ${dongXe}" vào kho dữ liệu!`, 'success');
          renderSettings();
        });
      }
    );
  }

  // 8. Tra cứu thông tin đời xe mới bằng Gemini API (người dùng tự cung cấp API key)
  function openAiLookupSheet() {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      showToast('Vui lòng nhập và lưu Gemini API Key trong Cài đặt trước.', 'warn');
      return;
    }

    openSheet(
      'Tra cứu thông tin xe bằng AI',
      `
        <form id="form-ai-lookup">
          <div class="form-group">
            <label class="form-label" for="ai-query">Nhập tên hãng, dòng xe và đời xe</label>
            <input type="text" id="ai-query" class="form-control" placeholder="VD: Honda Stylo 160 2025 hoặc VinFast Klara Neo" required>
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btn-ai-run">Tra cứu ngay</button>
        </form>
        <div id="ai-result-area" style="margin-top:14px;"></div>
      `,
      (body) => {
        body.querySelector('#form-ai-lookup').addEventListener('submit', async (e) => {
          e.preventDefault();
          const query = body.querySelector('#ai-query').value.trim();
          const btn = body.querySelector('#btn-ai-run');
          const resultArea = body.querySelector('#ai-result-area');
          if (!query) return;

          btn.disabled = true;
          btn.textContent = 'Đang tra cứu...';
          resultArea.innerHTML = '<p class="form-hint">Đang kết nối Gemini AI để lấy thông số xe...</p>';

          try {
            const prompt = `Trả về duy nhất 1 JSON object hợp lệ (không bọc markdown, không giải thích thêm) cho xe máy tại Việt Nam: "${query}".
Các trường bắt buộc:
{
  "hang": "string",
  "dongXe": "string",
  "doiXe": "string",
  "loaiXe": "so | tay-ga | con-tay | xe-dien",
  "dungTich": "string",
  "lamMat": "gio | dung-dich | khong-ap-dung",
  "nhienLieu": "che-hoa-khi | fi | dien",
  "truyenDong": "xich | day-curoa | hop-so | dong-co-moay-o",
  "nhotKhuyenNghi": "string hoặc null nếu xe điện",
  "loaiLop": "co-sam | khong-sam",
  "coLop": "string",
  "tags": ["chỉ chọn trong: smartkey, idling-stop, abs, phanh-cbs, phun-xang-dien-tu, che-hoa-khi, esp, esp-plus, vva, blue-core, tcs, den-led, usb, bluetooth, hybrid, pin-lithium, bms, sac-nhanh"]
}`;

            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                tools: [{ google_search: {} }]
              })
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            const rawText = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
            const match = rawText.match(/\{[\s\S]*\}/);
            if (!match) throw new Error('Không trích xuất được JSON thông số.');

            const info = JSON.parse(match[0]);
            const loaiXe = ['so', 'tay-ga', 'con-tay', 'xe-dien'].includes(info.loaiXe) ? info.loaiXe : 'tay-ga';
            const lamMat = ['gio', 'dung-dich', 'khong-ap-dung'].includes(info.lamMat) ? info.lamMat : 'gio';
            const tags = Array.isArray(info.tags) ? info.tags.filter((t) => Boolean(DATA.FEATURE_CATALOG[t])) : [];

            const candidate = {
              id: uid('ai_v'),
              hang: info.hang || 'Khác',
              dongXe: info.dongXe || query,
              doiXe: info.doiXe || 'Mới',
              loaiXe,
              dungTich: info.dungTich || '',
              lamMat,
              nhienLieu: info.nhienLieu || (loaiXe === 'xe-dien' ? 'dien' : 'fi'),
              truyenDong: info.truyenDong || (loaiXe === 'tay-ga' ? 'day-curoa' : 'xich'),
              nhotKhuyenNghi: loaiXe === 'xe-dien' ? null : (info.nhotKhuyenNghi || '10W-30 / 10W-40'),
              dungTichNhotMay: null,
              dungTichNhotLap: null,
              loaiPhanh: '',
              coABS: tags.includes('abs'),
              loaiLop: info.loaiLop === 'co-sam' ? 'co-sam' : 'khong-sam',
              coLop: info.coLop || '',
              tags,
              chuKyBaoDuong: DATA.taoChuKy(loaiXe, lamMat),
              doTinCay: 'can-doi-chieu',
              ghiChu: 'Thông tin do AI tra cứu, hãy đối chiếu sách hướng dẫn của hãng.'
            };

            resultArea.innerHTML = `
              <div class="inapp-banner" style="margin:0 0 10px;">
                <span>Thông tin do AI tra cứu, hãy đối chiếu sách hướng dẫn của hãng trước khi sử dụng.</span>
              </div>
              <div class="spec-list" style="margin-bottom:12px;">
                <div class="spec-row"><span class="spec-key">Hãng & Dòng xe</span><span class="spec-val">${escapeHtml(candidate.hang)} ${escapeHtml(candidate.dongXe)} (${escapeHtml(candidate.doiXe)})</span></div>
                <div class="spec-row"><span class="spec-key">Loại xe</span><span class="spec-val">${escapeHtml(DATA.LABELS.loaiXe[candidate.loaiXe])}</span></div>
                <div class="spec-row"><span class="spec-key">Dung tích / Công suất</span><span class="spec-val">${escapeHtml(candidate.dungTich || 'Chưa rõ')}</span></div>
                <div class="spec-row"><span class="spec-key">Nhớt khuyến nghị</span><span class="spec-val">${escapeHtml(candidate.nhotKhuyenNghi || 'Không áp dụng')}</span></div>
                <div class="spec-row"><span class="spec-key">Tính năng</span><span class="spec-val">${tags.map((t) => DATA.FEATURE_CATALOG[t].ten).join(', ') || 'Chưa rõ'}</span></div>
              </div>
              <button type="button" class="btn btn-primary btn-block" id="btn-confirm-ai-save">Xác nhận & Lưu vào kho xe</button>
            `;

            resultArea.querySelector('#btn-confirm-ai-save').addEventListener('click', () => {
              customVehicles.push(candidate);
              dataMeta.updatedAt = todayISO();
              saveCustomDB();
              closeSheet();
              showToast(`Đã lưu "${candidate.hang} ${candidate.dongXe}" vào kho dữ liệu!`, 'success');
              renderSettings();
            });
          } catch (err) {
            resultArea.innerHTML = `<div class="inapp-banner danger" style="margin:0;"><span>Không tra cứu được (${escapeHtml(err.message)}). Kiểm tra lại kết nối mạng hoặc API Key.</span></div>`;
          } finally {
            btn.disabled = false;
            btn.textContent = 'Tra cứu ngay';
          }
        });
      }
    );
  }

  // ==================== XUẤT / NHẬP JSON & CSV ====================
  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportVehiclesJson() {
    const payload = {
      dataVersion: dataMeta.version,
      updatedAt: todayISO(),
      vehicles: getAllCatalogVehicles()
    };
    downloadTextFile(`xe-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('Đã xuất file xe.json!', 'success');
  }

  function exportFullBackup() {
    const payload = {
      app: 'bao-duong-xe-may',
      exportedAt: new Date().toISOString(),
      state,
      customVehicles,
      dataMeta
    };
    downloadTextFile(`sao-luu-bao-duong-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('Đã tải xuống file sao lưu JSON!', 'success');
  }

  function exportHistoryCSV() {
    if (state.logs.length === 0) {
      showToast('Chưa có lịch sử bảo dưỡng để xuất CSV.', 'warn');
      return;
    }
    const headers = ['Ngày', 'Xe', 'Biển số', 'Số km', 'Hạng mục', 'Chi phí (VNĐ)', 'Nơi làm', 'Ghi chú'];
    const rows = state.logs.map((l) => {
      const bike = state.bikes.find((b) => b.id === l.bikeId);
      const itemNames = (l.items || []).map((id) => getItemMeta(id).ten).join('; ');
      return [
        formatDateVN(l.date),
        bike ? bike.tenHienThi : 'Xe đã xóa',
        bike ? bike.bienSo || '' : '',
        l.km || 0,
        itemNames,
        l.cost || 0,
        l.place || '',
        l.note || ''
      ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',');
    });
    // Thêm UTF-8 BOM để Excel hiển thị đúng tiếng Việt có dấu
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    downloadTextFile(`lich-su-bao-duong-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('Đã xuất lịch sử chi phí ra file CSV!', 'success');
  }

  function handleFileImport(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (pendingFileImportMode === 'backup') {
          if (!parsed || !parsed.state || !Array.isArray(parsed.state.bikes)) {
            throw new Error('File không đúng định dạng sao lưu.');
          }
          state = Object.assign(state, parsed.state);
          if (Array.isArray(parsed.customVehicles)) customVehicles = parsed.customVehicles;
          if (parsed.dataMeta) dataMeta = parsed.dataMeta;
          saveState();
          saveCustomDB();
          applyTheme();
          showToast('Khôi phục dữ liệu thành công!', 'success');
          renderActiveTab();
        } else if (pendingFileImportMode === 'vehicles') {
          const incoming = Array.isArray(parsed) ? parsed : parsed.vehicles;
          if (!Array.isArray(incoming)) throw new Error('File xe.json phải chứa mảng vehicles.');

          const existingIds = new Set(getAllCatalogVehicles().map((v) => v.id));
          let addedCount = 0;
          let updatedCount = 0;
          const addedNames = [];

          incoming.forEach((v) => {
            if (!v || !v.hang || !v.dongXe) return;
            const id = v.id || uid('imp_v');
            const normalized = Object.assign(
              {
                id,
                doiXe: 'Mới',
                loaiXe: 'tay-ga',
                lamMat: 'gio',
                nhienLieu: 'fi',
                truyenDong: 'day-curoa',
                tags: [],
                doTinCay: 'can-doi-chieu'
              },
              v
            );
            if (!normalized.chuKyBaoDuong) {
              normalized.chuKyBaoDuong = DATA.taoChuKy(normalized.loaiXe, normalized.lamMat);
            }
            const idx = customVehicles.findIndex((c) => c.id === id);
            if (existingIds.has(id)) {
              if (idx >= 0) customVehicles[idx] = normalized;
              else customVehicles.push(normalized);
              updatedCount++;
            } else {
              customVehicles.push(normalized);
              addedCount++;
              addedNames.push(`${normalized.hang} ${normalized.dongXe}`);
            }
          });

          if (parsed.dataVersion) dataMeta.version = parsed.dataVersion;
          dataMeta.updatedAt = parsed.updatedAt || todayISO();
          saveCustomDB();

          // Hiển thị tóm tắt "Có gì mới" và hỏi có áp dụng cho xe đang có không
          const matchingBikes = state.bikes.filter((b) => incoming.some((v) => v.id && v.id === b.catalogId));
          openSheet(
            'Có gì mới trong dữ liệu xe',
            `
              <p style="margin:0 0 10px;">Đã gộp dữ liệu thành công (không ghi đè hồ sơ xe bạn đã tự sửa):</p>
              <ul style="margin:0 0 14px;padding-left:20px;color:var(--text-secondary);">
                <li>Thêm mới: <strong>${addedCount}</strong> dòng xe${addedNames.length ? ` (${escapeHtml(addedNames.slice(0, 4).join(', '))}${addedNames.length > 4 ? '...' : ''})` : ''}</li>
                <li>Cập nhật thông số: <strong>${updatedCount}</strong> dòng xe</li>
                <li>Phiên bản hiện tại: <strong>v${escapeHtml(dataMeta.version)}</strong></li>
              </ul>
              ${
                matchingBikes.length > 0
                  ? `<p style="font-size:13.5px;margin-bottom:12px;">Có <strong>${matchingBikes.length}</strong> xe trong hồ sơ của bạn trùng mã với dữ liệu mới. Bạn có muốn cập nhật chu kỳ khuyến nghị mới (giữ nguyên số km và lịch sử đã lưu) không?</p>
                     <div class="form-row-2">
                       <button type="button" class="btn btn-secondary" id="btn-skip-apply">Giữ nguyên</button>
                       <button type="button" class="btn btn-primary" id="btn-apply-new-specs">Áp dụng cập nhật</button>
                     </div>`
                  : `<button type="button" class="btn btn-primary btn-block" id="btn-skip-apply">Đóng</button>`
              }
            `,
            (body) => {
              body.querySelector('#btn-skip-apply').addEventListener('click', () => {
                closeSheet();
                renderSettings();
              });
              const applyBtn = body.querySelector('#btn-apply-new-specs');
              if (applyBtn) {
                applyBtn.addEventListener('click', () => {
                  matchingBikes.forEach((b) => {
                    const src = incoming.find((v) => v.id === b.catalogId);
                    if (src && src.chuKyBaoDuong) {
                      b.chuKyBaoDuong = Object.assign({}, src.chuKyBaoDuong, b.chuKyBaoDuong);
                    }
                  });
                  saveState();
                  closeSheet();
                  showToast('Đã bổ sung thông số mới cho các xe phù hợp!', 'success');
                  renderSettings();
                });
              }
            }
          );
        }
      } catch (err) {
        showToast('Lỗi đọc file JSON: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  }

  // ==================== ĐĂNG KÝ SERVICE WORKER & KHỞI CHẠY ====================
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Chưa đăng ký được Service Worker:', err);
      });
    }
  }

  function init() {
    loadStorage();
    applyTheme();
    registerServiceWorker();

    // Lắng nghe thay đổi chế độ sáng/tối của hệ thống
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (state.theme === 'system') applyTheme();
      });
    }

    // Sự kiện thanh điều hướng dưới cùng
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Nút đổi giao diện sáng/tối nhanh trên thanh tiêu đề
    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      state.theme = isDark ? 'light' : 'dark';
      saveState();
      applyTheme();
      if (state.activeTab === 'history' && state.historyView === 'stats') renderHistory();
    });

    // Nút thêm xe nhanh trên thanh tiêu đề
    document.getElementById('btn-add-bike-top').addEventListener('click', () => openBikeFormSheet());

    // Nút nổi FAB ghi nhận bảo dưỡng
    document.getElementById('fab-log-maintenance').addEventListener('click', () => openLogMaintenanceSheet());

    // Đóng Bottom Sheet khi bấm nút X hoặc bấm ra vùng tối
    document.getElementById('btn-sheet-close').addEventListener('click', closeSheet);
    document.getElementById('sheet-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop') closeSheet();
    });

    // Input file ẩn
    const fileInput = document.getElementById('hidden-file-input');
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        handleFileImport(fileInput.files[0]);
      }
      fileInput.value = '';
    });

    switchTab(state.activeTab || 'overview');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
