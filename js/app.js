/**
 * SI-SPJ BOSP — Core Engine:
 * 1. Parser BKU ARKAS PDF & Excel Fokus Belanja Pengeluaran (Wajib Ada Kode Rekening & No. Bukti BKU)
 *    - Otomatis mengabaikan Dana Masuk (BBU), Tarik/Setor Bank, Pergeseran Uang, Saldo & Baris Pajak BKU
 * 2. Login Akun Google (OAuth 2.0) + Simpan Langsung ke Google Drive Akun Masing-Masing
 * 3. Pajak Daerah Manual & Pengaturan Lengkap Profil/Penyedia/Penerima
 */

const GOOGLE_CFG_KEY = 'si_spj_bosp_google_client_cfg_v1';
const BASE_STORAGE_PREFIX = 'si_spj_bosp_drive_user_';
const DRIVE_DATA_FILENAME = 'SI_SPJ_BOSP_Database.json';

// Isi dengan Google OAuth Client ID Anda agar semua user langsung bisa klik "Masuk dengan Google"
const DEFAULT_GOOGLE_CLIENT_ID = '';

const DEFAULT_STATE = {
  activeYear: '2026',
  paperSize: 'f4',
  profile: {
    dinas: 'PEMERINTAH KABUPATEN WONOGIRI\nDINAS PENDIDIKAN DAN KEBUDAYAAN',
    namaSekolah: 'SD NEGERI KALIANCAR',
    npsn: '20311342',
    alamat: 'Gadung Rejo, Kaliancar',
    desa: 'Kaliancar',
    kecamatan: 'Kec. Selogiri',
    kabupaten: 'Kab. Wonogiri',
    provinsi: 'Prov. Jawa Tengah',
    kodePos: '57652',
    logoBase64: '',
    ksNama: 'Rifan Budiyanto',
    ksNip: '197506132008011007',
    bendNama: 'Novi Susanto',
    bendNip: '198711062019021001',
    pemeriksaNama: 'Siti Aminah, S.Pd.',
    pemeriksaNip: '198504202014062002',
    fmtNota: '027/{NO}/NP-BOSP/{TA}',
    fmtBast: '027/{NO}/BAST-BOSP/{TA}',
    fmtSppd: '094/{NO}/SPPD-BOSP/{TA}'
  },
  rules: {
    batasMeterai: 5000000,
    batasPajakBarang: 2000000,
    batasHonor: 300000,
    tarifPPN: 11,
    tarifPPh22: 1.5,
    tarifPPh23: 2
  },
  vendors: [
    { id: 'v1', nama: 'PLN / PDAM / TELKOM (LANGGANAN DAYA & JASA)', pimpinan: 'Petugas Loket / PPOB', alamat: 'Selogiri, Wonogiri', npwp: '', statusPKP: 'Non-PKP', isSiplah: false },
    { id: 'v2', nama: 'TOKO ATK & FOTOCOPY SEJAHTERA', pimpinan: 'Hj. Ratna Sari', alamat: 'Pasar Selogiri Blok B-12', npwp: '45.123.890.4-532.000', statusPKP: 'Non-PKP', isSiplah: false },
    { id: 'v3', nama: 'CATERING BU MURNI', pimpinan: 'Murniati', alamat: 'Kaliancar, Selogiri', npwp: '', statusPKP: 'Non-PKP', isSiplah: false },
    { id: 'v4', nama: 'CV. CAHAYA PUSTAKA MANDIRI (SIPLah)', pimpinan: 'Budi Santoso', alamat: 'Jl. Ahmad Yani No. 45 Wonogiri', npwp: '02.456.789.1-532.000', statusPKP: 'PKP', isSiplah: true }
  ],
  recipients: [
    { id: 'r1', nama: 'Ahmad Fauzi, M.Pd.', jabatan: 'Narasumber Workshop Koding & AI', gol: 'Non-ASN', npwp: '78.901.234.5-532.000', defaultPph: 2.5 },
    { id: 'r2', nama: 'Joko Prasetyo', jabatan: 'Tukang Bangunan / Pemeliharaan', gol: 'Non-ASN', npwp: '', defaultPph: 0 }
  ],
  years: {
    '2026': { transactions: [] },
    '2027': { transactions: [] }
  }
};

const APP = {
  state: null,
  currentEditingTxId: null,
  googleTokenClient: null,
  googleAccessToken: null,
  currentUser: null,
  driveFileId: null,
  driveSyncTimer: null,

  async init() {
    this.removeAutoPb1FromDom();
    this.injectGoogleDriveAuthUI();
    await this.initGoogleIdentity();

    await this.loadUserIsolatedState();
    this.sanitizeExistingStoredTransactions();

    document.querySelectorAll('input[type="file"]').forEach(inp => {
      if (inp.getAttribute('onchange') && inp.getAttribute('onchange').includes('handleBKUUpload')) {
        inp.setAttribute('accept', '.pdf,.xlsx,.xls,.csv,application/pdf');
      }
    });

    this.injectExportBkuButton();
    this.injectEnhancedModalSections();
    this.syncYearDropdown();
    this.setPaperSize(this.state.paperSize || 'f4');
    this.loadSettingsToForm();
    this.renderMasterTables();
    this.refreshAllViews();
    this.runQuickTaxCalc();
  },

  /* ========================================================================
     HAPUS PENGATURAN PAJAK DAERAH OTOMATIS DARI TAMPILAN HTML
     ======================================================================== */
  removeAutoPb1FromDom() {
    const pb1Rule = document.getElementById('rule-pb1');
    if (pb1Rule && pb1Rule.parentElement) {
      pb1Rule.parentElement.remove();
    }

    ['calcJenis', 'modalTaxScheme'].forEach(selId => {
      const sel = document.getElementById(selId);
      if (sel) {
        Array.from(sel.options).forEach(opt => {
          const valUp = opt.value.toUpperCase();
          const txtUp = opt.textContent.toUpperCase();
          if (valUp.includes('PB1') || txtUp.includes('PB1') || txtUp.includes('PAJAK DAERAH')) {
            opt.remove();
          }
        });
      }
    });

    const taxTable = document.getElementById('taxRecapTableBody')?.parentElement;
    if (taxTable) {
      taxTable.querySelectorAll('th').forEach(th => {
        if (th.textContent.toUpperCase().includes('PB1') || th.textContent.toUpperCase().includes('DAERAH')) {
          th.textContent = 'Pajak Daerah (Manual)';
        }
      });
    }
  },

  /* ========================================================================
     LOGIN AKUN GOOGLE & PENYIMPANAN LANGSUNG KE GOOGLE DRIVE AKUN USER
     ======================================================================== */
  getGoogleClientId() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(GOOGLE_CFG_KEY) || '{}');
    } catch (e) {
      saved = {};
    }
    return (saved.clientId || DEFAULT_GOOGLE_CLIENT_ID || '').trim();
  },

  getCurrentStorageKey() {
    if (this.currentUser && this.currentUser.sub) {
      return `${BASE_STORAGE_PREFIX}${this.currentUser.sub}`;
    }
    return `${BASE_STORAGE_PREFIX}guest_local`;
  },

  injectGoogleDriveAuthUI() {
    if (!document.getElementById('googleAuthTopBar')) {
      const topBar = document.createElement('div');
      topBar.id = 'googleAuthTopBar';
      topBar.className = 'bg-slate-900 text-white px-4 py-2 text-xs border-b border-slate-700 print:hidden';
      topBar.innerHTML = `
        <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="inline-block w-2 h-2 rounded-full bg-amber-400" id="authStatusDot"></span>
            <span id="authUserDisplay" class="font-medium text-slate-200">Belum masuk Akun Google</span>
            <span id="driveSyncBadge" class="hidden text-[10px] px-2 py-0.5 rounded bg-emerald-900/90 text-emerald-300 border border-emerald-700">Drive Tersinkron</span>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="APP.openGoogleConfigModal()" class="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1 rounded border border-slate-600">
              ⚙ Google Client ID
            </button>
            <button type="button" id="btnGoogleSignInTop" onclick="APP.signInWithGoogle()" class="bg-white hover:bg-slate-100 text-slate-900 px-3 py-1 rounded font-semibold text-[11px] inline-flex items-center gap-1.5 shadow-sm">
              <span class="text-emerald-700 font-extrabold">G</span><span>Masuk dengan Google (Drive)</span>
            </button>
            <button type="button" id="btnGoogleSyncNow" onclick="APP.syncToGoogleDriveNow()" class="hidden bg-emerald-700 hover:bg-emerald-600 text-white px-2.5 py-1 rounded font-semibold text-[11px]">
              ↻ Simpan ke Drive
            </button>
            <button type="button" id="btnGoogleSignOutTop" onclick="APP.signOutGoogle()" class="hidden bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 rounded font-semibold text-[11px]">
              Keluar Akun
            </button>
          </div>
        </div>
      `;
      document.body.insertBefore(topBar, document.body.firstChild);
    }

    if (!document.getElementById('googleLoginGateOverlay')) {
      const gate = document.createElement('div');
      gate.id = 'googleLoginGateOverlay';
      gate.className = 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm hidden items-center justify-center p-4 print:hidden';
      gate.innerHTML = `
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
          <div class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto font-bold text-lg">
            BOSP
          </div>
          <div>
            <h2 class="text-lg font-bold text-slate-900">Masuk dengan Akun Google</h2>
            <p class="text-xs text-slate-600 mt-1 leading-relaxed">
              Setiap pengguna menyimpan data BKU, profil sekolah, dan SPJ langsung ke file <strong>SI_SPJ_BOSP_Database.json</strong> di <strong>Google Drive akun masing-masing</strong> sehingga aman dan tidak bertubrukan saat digunakan bersamaan.
            </p>
          </div>
          <button type="button" onclick="APP.signInWithGoogle()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 shadow">
            <span class="bg-white text-emerald-700 font-extrabold w-5 h-5 rounded-full inline-flex items-center justify-center text-xs">G</span>
            <span>Masuk dengan Akun Google & Hubungkan Drive</span>
          </button>
          <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <button type="button" onclick="APP.openGoogleConfigModal()" class="underline hover:text-slate-800">Atur Google Client ID</button>
            <button type="button" onclick="APP.continueOfflineGuest()" class="underline hover:text-slate-800">Lanjut Mode Lokal (Perangkat Ini)</button>
          </div>
        </div>
      `;
      document.body.appendChild(gate);
    }

    if (!document.getElementById('googleClientConfigModal')) {
      const cfgModal = document.createElement('div');
      cfgModal.id = 'googleClientConfigModal';
      cfgModal.className = 'fixed inset-0 z-50 bg-slate-950/70 hidden items-center justify-center p-4 print:hidden';
      cfgModal.innerHTML = `
        <div class="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-3 text-xs">
          <div class="flex items-center justify-between border-b pb-2">
            <h3 class="font-bold text-sm text-slate-900">Konfigurasi Google OAuth & Google Drive</h3>
            <button type="button" onclick="APP.closeGoogleConfigModal()" class="text-slate-500 hover:text-slate-800 font-bold">✕</button>
          </div>
          <p class="text-slate-600 leading-relaxed">
            Masukkan <strong>Google OAuth 2.0 Client ID</strong> dari Google Cloud Console (dengan <em>Google Drive API</em> aktif). Data tiap pengguna akan otomatis tersimpan di Google Drive akunnya sendiri.
          </p>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Google OAuth Client ID</label>
            <input type="text" id="cfgGoogleClientId" placeholder="1234567890-xxxxxxxx.apps.googleusercontent.com" class="w-full border rounded px-2.5 py-1.5 font-mono" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="APP.closeGoogleConfigModal()" class="px-3 py-1.5 rounded border text-slate-600">Batal</button>
            <button type="button" onclick="APP.saveGoogleConfig()" class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">Simpan & Aktifkan</button>
          </div>
        </div>
      `;
      document.body.appendChild(cfgModal);
    }
  },

  openGoogleConfigModal() {
    document.getElementById('cfgGoogleClientId').value = this.getGoogleClientId();
    const m = document.getElementById('googleClientConfigModal');
    m.classList.remove('hidden');
    m.classList.add('flex');
  },

  closeGoogleConfigModal() {
    const m = document.getElementById('googleClientConfigModal');
    m.classList.add('hidden');
    m.classList.remove('flex');
  },

  async saveGoogleConfig() {
    const clientId = document.getElementById('cfgGoogleClientId').value.trim();
    localStorage.setItem(GOOGLE_CFG_KEY, JSON.stringify({ clientId }));
    this.closeGoogleConfigModal();
    this.googleTokenClient = null;
    await this.initGoogleIdentity();
    alert('Google Client ID tersimpan. Silakan klik "Masuk dengan Google (Drive)".');
  },

  async initGoogleIdentity() {
    const clientId = this.getGoogleClientId();
    const displayEl = document.getElementById('authUserDisplay');
    const gate = document.getElementById('googleLoginGateOverlay');

    const savedSession = sessionStorage.getItem('si_spj_google_session');
    if (savedSession) {
      try {
        const parsedSess = JSON.parse(savedSession);
        if (parsedSess.accessToken && parsedSess.user && parsedSess.expiresAt > Date.now()) {
          this.googleAccessToken = parsedSess.accessToken;
          this.currentUser = parsedSess.user;
          this.updateAuthBarDisplay();
        }
      } catch (e) {
        sessionStorage.removeItem('si_spj_google_session');
      }
    }

    if (!clientId) {
      displayEl.textContent = 'Mode Lokal (Klik "⚙ Google Client ID" untuk mengaktifkan Login Google & Simpan ke Drive)';
      return;
    }

    try {
      if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
        await this.loadExternalScript('https://accounts.google.com/gsi/client');
      }

      this.googleTokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile',
        callback: async (tokenResponse) => {
          if (tokenResponse && tokenResponse.access_token) {
            this.googleAccessToken = tokenResponse.access_token;
            const expiresAt = Date.now() + ((Number(tokenResponse.expires_in) || 3500) * 1000);
            await this.fetchGoogleUserProfile();
            sessionStorage.setItem('si_spj_google_session', JSON.stringify({
              accessToken: this.googleAccessToken,
              user: this.currentUser,
              expiresAt
            }));
            this.updateAuthBarDisplay();
            await this.loadUserIsolatedState();
            this.sanitizeExistingStoredTransactions();
            this.syncYearDropdown();
            this.loadSettingsToForm();
            this.renderMasterTables();
            this.refreshAllViews();
          }
        }
      });

      if (!this.currentUser && !sessionStorage.getItem('si_spj_skip_gate')) {
        gate.classList.remove('hidden');
        gate.classList.add('flex');
      }
    } catch (err) {
      console.error('Gagal memuat Google Identity Services:', err);
      displayEl.textContent = 'Mode Lokal (Gagal memuat pustaka Google Login)';
    }
  },

  async fetchGoogleUserProfile() {
    if (!this.googleAccessToken) return;
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${this.googleAccessToken}` }
    });
    if (res.ok) {
      this.currentUser = await res.json();
    }
  },

  updateAuthBarDisplay() {
    const displayEl = document.getElementById('authUserDisplay');
    const btnIn = document.getElementById('btnGoogleSignInTop');
    const btnOut = document.getElementById('btnGoogleSignOutTop');
    const btnSync = document.getElementById('btnGoogleSyncNow');
    const dot = document.getElementById('authStatusDot');
    const gate = document.getElementById('googleLoginGateOverlay');

    if (this.currentUser) {
      const name = this.currentUser.name || this.currentUser.email || 'Pengguna Google';
      const email = this.currentUser.email || '';
      displayEl.innerHTML = `Akun Google: <strong class="text-emerald-300">${name}</strong> (${email}) — Drive Pribadi Aktif`;
      dot.className = 'inline-block w-2 h-2 rounded-full bg-emerald-400';
      btnIn.classList.add('hidden');
      btnIn.classList.remove('inline-flex');
      btnOut.classList.remove('hidden');
      if (btnSync) btnSync.classList.remove('hidden');
      gate.classList.add('hidden');
      gate.classList.remove('flex');
    } else {
      displayEl.textContent = 'Belum masuk Akun Google (Data tersimpan lokal di browser ini)';
      dot.className = 'inline-block w-2 h-2 rounded-full bg-amber-400';
      btnIn.classList.remove('hidden');
      btnIn.classList.add('inline-flex');
      btnOut.classList.add('hidden');
      if (btnSync) btnSync.classList.add('hidden');
    }
  },

  continueOfflineGuest() {
    sessionStorage.setItem('si_spj_skip_gate', '1');
    const gate = document.getElementById('googleLoginGateOverlay');
    gate.classList.add('hidden');
    gate.classList.remove('flex');
  },

  async signInWithGoogle() {
    const clientId = this.getGoogleClientId();
    if (!clientId) {
      this.openGoogleConfigModal();
      return;
    }
    if (!this.googleTokenClient) {
      await this.initGoogleIdentity();
    }
    if (this.googleTokenClient) {
      this.googleTokenClient.requestAccessToken({ prompt: 'consent' });
    }
  },

  async signOutGoogle() {
    if (this.googleAccessToken && window.google?.accounts?.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(this.googleAccessToken, () => {});
      } catch (e) {}
    }
    this.googleAccessToken = null;
    this.currentUser = null;
    this.driveFileId = null;
    sessionStorage.removeItem('si_spj_google_session');
    sessionStorage.removeItem('si_spj_skip_gate');

    const badge = document.getElementById('driveSyncBadge');
    if (badge) badge.classList.add('hidden');

    this.updateAuthBarDisplay();
    await this.loadUserIsolatedState();
    this.syncYearDropdown();
    this.loadSettingsToForm();
    this.renderMasterTables();
    this.refreshAllViews();
  },

  /* ========================================================================
     BACA & SIMPAN DATA JSON LANGSUNG KE GOOGLE DRIVE AKUN MASING-MASING
     ======================================================================== */
  async findOrLoadFromGoogleDrive() {
    if (!this.googleAccessToken) return null;
    const badge = document.getElementById('driveSyncBadge');

    try {
      const q = encodeURIComponent(`name='${DRIVE_DATA_FILENAME}' and trashed=false`);
      const listRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?spaces=drive&q=${q}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`,
        { headers: { Authorization: `Bearer ${this.googleAccessToken}` } }
      );
      if (!listRes.ok) return null;

      const listData = await listRes.json();
      const files = listData.files || [];
      if (files.length === 0) {
        this.driveFileId = null;
        return null;
      }

      this.driveFileId = files[0].id;
      const fileRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${this.driveFileId}?alt=media`,
        { headers: { Authorization: `Bearer ${this.googleAccessToken}` } }
      );
      if (!fileRes.ok) return null;

      const payload = await fileRes.json();
      if (badge) {
        badge.classList.remove('hidden');
        badge.textContent = 'Drive Tersinkron';
      }
      return payload;
    } catch (e) {
      console.warn('Gagal membaca data dari Google Drive:', e);
      return null;
    }
  },

  async saveToGoogleDrive() {
    if (!this.googleAccessToken || !this.currentUser) return;
    const badge = document.getElementById('driveSyncBadge');
    if (badge) {
      badge.classList.remove('hidden');
      badge.textContent = 'Menyimpan ke Drive...';
    }

    try {
      const metadata = {
        name: DRIVE_DATA_FILENAME,
        description: 'Database Aplikasi SI-SPJ BOSP (Otomatis)'
      };

      const boundary = '-------si_spj_bosp_drive_multipart';
      const delimiter = `\r\n--${boundary}\r\n`;
      const closeDelim = `\r\n--${boundary}--`;

      const multipartBody =
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) +
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(this.state) +
        closeDelim;

      const url = this.driveFileId
        ? `https://www.googleapis.com/upload/drive/v3/files/${this.driveFileId}?uploadType=multipart`
        : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

      const method = this.driveFileId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${this.googleAccessToken}`,
          'Content-Type': `multipart/related; boundary="${boundary}"`
        },
        body: multipartBody
      });

      if (res.ok) {
        const result = await res.json();
        if (result.id) this.driveFileId = result.id;
        if (badge) badge.textContent = 'Drive Tersinkron';
      } else if (res.status === 401) {
        if (badge) badge.textContent = 'Sesi Drive Berakhir (Klik Masuk Ulang)';
      } else {
        if (badge) badge.textContent = 'Tersimpan Lokal';
      }
    } catch (e) {
      console.warn('Gagal menyimpan ke Google Drive:', e);
      if (badge) badge.textContent = 'Tersimpan Lokal';
    }
  },

  async syncToGoogleDriveNow() {
    await this.saveToGoogleDrive();
    alert(`Data berhasil disimpan ke file "${DRIVE_DATA_FILENAME}" di Google Drive akun Anda.`);
  },

  async loadUserIsolatedState() {
    const userKey = this.getCurrentStorageKey();
    let localData = null;

    const rawLocal = localStorage.getItem(userKey);
    if (rawLocal) {
      try {
        localData = JSON.parse(rawLocal);
      } catch (e) {
        localData = null;
      }
    } else if (!this.currentUser) {
      const legacy = localStorage.getItem('si_spj_bosp_v1');
      if (legacy) {
        try {
          localData = JSON.parse(legacy);
        } catch (e) {
          localData = null;
        }
      }
    }

    if (this.currentUser && this.googleAccessToken) {
      const driveData = await this.findOrLoadFromGoogleDrive();
      if (driveData && driveData.years) {
        localData = driveData;
        localStorage.setItem(userKey, JSON.stringify(localData));
      } else if (localData) {
        this.state = localData;
        await this.saveToGoogleDrive();
      }
    }

    this.state = localData || structuredClone(DEFAULT_STATE);
    if (!this.state.years[this.state.activeYear]) {
      this.state.years[this.state.activeYear] = { transactions: [] };
    }
  },

  saveState() {
    const userKey = this.getCurrentStorageKey();
    localStorage.setItem(userKey, JSON.stringify(this.state));

    if (this.currentUser && this.googleAccessToken) {
      clearTimeout(this.driveSyncTimer);
      this.driveSyncTimer = setTimeout(() => {
        this.saveToGoogleDrive();
      }, 900);
    }
  },

  /* ========================================================================
     INJEKSI TOMBOL EKSPOR BKU KE EXCEL (.XLSX)
     ======================================================================== */
  injectExportBkuButton() {
    if (document.getElementById('btnExportBkuExcel')) return;

    const clearBtn = document.querySelector('#view-bku button[onclick*="clearYearTransactions"]');
    const sampleBtn = document.querySelector('#view-bku button[onclick*="loadSampleBKU"]');
    const anchorBtn = clearBtn || sampleBtn;

    const exportBtn = document.createElement('button');
    exportBtn.id = 'btnExportBkuExcel';
    exportBtn.type = 'button';
    exportBtn.onclick = () => this.exportBKUExcel();
    exportBtn.className = 'bg-teal-700 hover:bg-teal-800 text-white px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition';
    exportBtn.innerHTML = `<i data-lucide="file-spreadsheet" class="w-4 h-4"></i><span>Ekspor Belanja BKU (.xlsx)</span>`;

    if (anchorBtn && anchorBtn.parentElement) {
      anchorBtn.parentElement.insertBefore(exportBtn, anchorBtn);
    } else {
      const searchInp = document.getElementById('searchBKU');
      if (searchInp && searchInp.parentElement) {
        searchInp.parentElement.appendChild(exportBtn);
      }
    }
  },

  getFilteredBkuTransactions() {
    const txs = this.getActiveYearData().transactions || [];
    const bulan = document.getElementById('filterBulan')?.value || 'ALL';
    const jenis = document.getElementById('filterJenis')?.value || 'ALL';
    const keyword = (document.getElementById('searchBKU')?.value || '').toLowerCase();

    return txs.filter(t => {
      if (!this.isValidBelanjaBku(t)) return false;
      if (bulan !== 'ALL' && (!t.tanggal || t.tanggal.slice(5, 7) !== bulan)) return false;
      if (jenis === 'PAJAK' && !t.isTaxRow) return false;
      if (keyword && !(
        (t.uraian || '').toLowerCase().includes(keyword) ||
        (t.kodeRekening || '').toLowerCase().includes(keyword) ||
        (t.noBukti || '').toLowerCase().includes(keyword) ||
        (t.kodeKegiatan || '').toLowerCase().includes(keyword)
      )) {
        return false;
      }
      return true;
    });
  },

  exportBKUExcel() {
    if (typeof XLSX === 'undefined') {
      alert('Pustaka Excel (SheetJS) belum termuat. Periksa koneksi internet Anda lalu muat ulang halaman.');
      return;
    }

    const rowsData = this.getFilteredBkuTransactions();
    if (!rowsData || rowsData.length === 0) {
      alert('Belum ada data belanja BKU yang dapat diekspor.');
      return;
    }

    const p = this.state.profile || {};
    const yr = this.state.activeYear;
    const bulanSel = document.getElementById('filterBulan');
    const bulanLabel = (bulanSel && bulanSel.value !== 'ALL')
      ? bulanSel.options[bulanSel.selectedIndex].text.replace(/\s+/g, '_')
      : 'Semua_Bulan';

    const aoa = [
      ['REKAPITULASI BELANJA / PENGELUARAN BKU DANA BOSP'],
      [`Nama Sekolah   : ${p.namaSekolah || '-'}`],
      [`NPSN           : ${p.npsn || '-'}`],
      [`Tahun Anggaran : ${yr} (${bulanLabel.replace(/_/g, ' ')})`],
      [],
      [
        'NO',
        'TANGGAL',
        'KODE KEGIATAN',
        'KODE REKENING',
        'NO. BUKTI BKU',
        'URAIAN BELANJA',
        'PENERIMA / TOKO',
        'PENGELUARAN (Rp)',
        'KATEGORI'
      ]
    ];

    let totalKeluar = 0;

    rowsData.forEach((tx, idx) => {
      const signee = this.getSigneeDisplayInfo(tx);
      const penerimaStr = signee.nama
        ? (signee.jabatan && signee.jabatan !== signee.nama ? `${signee.nama} (${signee.jabatan})` : signee.nama)
        : '-';

      const keluar = Number(tx.pengeluaran) || 0;
      totalKeluar += keluar;

      aoa.push([
        idx + 1,
        tx.tanggal || '-',
        tx.kodeKegiatan || '-',
        tx.kodeRekening || '-',
        tx.noBukti || '-',
        tx.uraian || '-',
        penerimaStr,
        keluar,
        tx.category || '-'
      ]);
    });

    aoa.push([
      '',
      '',
      '',
      '',
      '',
      'JUMLAH BELANJA / PENGELUARAN',
      '',
      totalKeluar,
      ''
    ]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 13 },
      { wch: 15 },
      { wch: 22 },
      { wch: 15 },
      { wch: 50 },
      { wch: 28 },
      { wch: 18 },
      { wch: 15 }
    ];

    const startRowIdx = 6;
    const endRowIdx = startRowIdx + rowsData.length;
    for (let r = startRowIdx; r <= endRowIdx; r++) {
      const cellRef = XLSX.utils.encode_cell({ r, c: 7 });
      if (ws[cellRef] && typeof ws[cellRef].v === 'number') {
        ws[cellRef].z = '#,##0';
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Belanja_BKU_${yr}`);

    const safeSchool = (p.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Belanja_BKU_BOSP_${yr}_${bulanLabel}_${safeSchool}.xlsx`;
    XLSX.writeFile(wb, fileName);
  },

  /* ========================================================================
     VALIDASI KHUSUS BELANJA BKU (PENGELUARAN + NO REKENING + NO BUKTI BKU)
     ======================================================================== */
  isValidBelanjaBku(tx) {
    if (!tx) return false;
    const keluar = Number(tx.pengeluaran) || 0;
    const terima = Number(tx.penerimaan) || 0;
    if (keluar <= 0 || terima > 0) return false;

    const uraian = String(tx.uraian || '').toLowerCase().trim();
    const rek = String(tx.kodeRekening || '').trim();
    const bukti = String(tx.noBukti || '').toUpperCase().trim();

    // Abaikan dana masuk (BBU), tarik/setor tunai bank, pergeseran uang, saldo & bunga bank
    if (
      bukti.startsWith('BBU') ||
      uraian.startsWith('tarik tunai') ||
      uraian.startsWith('setor tunai') ||
      uraian.startsWith('pergeseran uang') ||
      uraian.startsWith('terima dana') ||
      uraian.startsWith('saldo bank') ||
      uraian.startsWith('saldo tunai') ||
      uraian.startsWith('saldo awal') ||
      uraian === 'bunga bank' ||
      uraian === 'pajak bunga'
    ) {
      return false;
    }

    // Abaikan baris pungut/setor pajak BKU (rekening 2.1.01...)
    if (
      rek.startsWith('2.1.01') ||
      uraian.startsWith('pungut pajak') ||
      uraian.startsWith('setor pajak') ||
      uraian.startsWith('terima pph') ||
      uraian.startsWith('setor pph') ||
      uraian.startsWith('terima ppn') ||
      uraian.startsWith('setor ppn')
    ) {
      return false;
    }

    // Wajib memiliki Kode Rekening Belanja (contoh: 5.1.02.01.01.0024 atau 5.2.02...)
    const hasValidRek = Boolean(rek && rek !== '-' && /^[456]\.\d(?:\.\d{2}){2,4}(?:\.\d{2,4})?$/.test(rek));

    // Wajib memiliki No. Bukti BKU (contoh: BPU01, BPK01, dll.)
    const hasValidBukti = Boolean(bukti && bukti !== '-' && !bukti.startsWith('BBU'));

    return hasValidRek && hasValidBukti;
  },

  sanitizeExistingStoredTransactions() {
    if (!this.state || !this.state.years) return;
    let changed = false;

    Object.keys(this.state.years).forEach(yr => {
      const list = this.state.years[yr]?.transactions;
      if (!Array.isArray(list)) return;

      const filteredList = [];
      list.forEach(tx => {
        const cleaned = this.disentangleBkuColumns(
          tx.kodeKegiatan,
          tx.kodeRekening,
          tx.noBukti,
          tx.uraian
        );
        if (
          cleaned.kodeKegiatan !== tx.kodeKegiatan ||
          cleaned.kodeRekening !== tx.kodeRekening ||
          cleaned.noBukti !== tx.noBukti ||
          cleaned.uraian !== tx.uraian
        ) {
          tx.kodeKegiatan = cleaned.kodeKegiatan;
          tx.kodeRekening = cleaned.kodeRekening;
          tx.noBukti = cleaned.noBukti;
          tx.uraian = cleaned.uraian;
          changed = true;
        }

        const cls = this.classifyTransaction(tx);
        tx.category = cls.category;
        tx.isTaxRow = cls.isTaxRow;
        tx.isMutation = cls.isMutation;

        if (this.isValidBelanjaBku(tx)) {
          filteredList.push(tx);
        } else {
          changed = true;
        }
      });

      this.state.years[yr].transactions = filteredList;
    });

    if (changed) this.saveState();
  },

  getActiveYearData() {
    const yr = this.state.activeYear;
    if (!this.state.years[yr]) {
      this.state.years[yr] = { transactions: [] };
    }
    return this.state.years[yr];
  },

  showUploadStatus(msg) {
    let banner = document.getElementById('bkuUploadStatusBanner');
    if (!msg) {
      if (banner) banner.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'bkuUploadStatusBanner';
      banner.className = 'fixed bottom-4 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2.5 border border-emerald-500';
      document.body.appendChild(banner);
    }
    banner.innerHTML = `<span class="inline-block w-3 h-3 rounded-full bg-emerald-400 animate-ping"></span><span>${msg}</span>`;
  },

  /* ========================================================================
     INJEKSI UI EDIT: DATA BKU, TOKO/PENJUAL, PENERIMA & PAJAK DAERAH MANUAL
     ======================================================================== */
  injectEnhancedModalSections() {
    const modal = document.getElementById('txDetailModal');
    if (!modal || document.getElementById('manualBkuEditSection')) return;

    const docChkBox = document.getElementById('modalDocCheckboxes');
    const formContainer = docChkBox ? docChkBox.parentElement : null;
    if (!formContainer) return;

    const bkuSec = document.createElement('div');
    bkuSec.id = 'manualBkuEditSection';
    bkuSec.className = 'bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5';
    bkuSec.innerHTML = `
      <div class="text-xs font-bold text-slate-700 uppercase tracking-wide">Data Transaksi BKU ARKAS (No. Bukti BKU, Kode Kegiatan, Kode Rekening & Nominal)</div>
      <div class="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Tanggal BKU</label>
          <input type="date" id="modalBkuTanggal" class="w-full border rounded px-2.5 py-1.5 bg-white" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">No. Bukti BKU (ARKAS)</label>
          <input type="text" id="modalBkuNoBukti" class="w-full border rounded px-2.5 py-1.5 bg-white font-mono font-bold text-slate-900" placeholder="BPU01" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Kode Kegiatan (ARKAS)</label>
          <input type="text" id="modalBkuKodeKeg" class="w-full border rounded px-2.5 py-1.5 bg-white font-mono" placeholder="06.07.01." />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Kode Rekening (ARKAS)</label>
          <input type="text" id="modalBkuKodeRek" class="w-full border rounded px-2.5 py-1.5 bg-white font-mono" placeholder="5.1.02.01.01.0024" />
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <div class="md:col-span-2">
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Uraian Kegiatan BKU</label>
          <input type="text" id="modalBkuUraian" class="w-full border rounded px-2.5 py-1.5 bg-white" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Nilai Pengeluaran (Rp)</label>
          <input type="number" id="modalBkuPengeluaran" class="w-full border rounded px-2.5 py-1.5 bg-white font-bold text-emerald-700" />
        </div>
      </div>
    `;
    formContainer.insertBefore(bkuSec, docChkBox.parentElement.firstChild);

    const vSel = document.getElementById('modalVendorSelect');
    if (vSel && vSel.parentElement) {
      const vendorWrapper = vSel.parentElement;
      const manualStoreDiv = document.createElement('div');
      manualStoreDiv.id = 'manualStoreSection';
      manualStoreDiv.className = 'md:col-span-2 bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-2.5 mt-1';
      manualStoreDiv.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-amber-900">Identitas & Tanda Tangan Penjual / Toko / Penyedia</span>
          <button type="button" onclick="APP.fillManualStoreFromMaster()" class="text-[11px] bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded font-medium">
            Salin dari Master Penyedia
          </button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">Nama Toko / Penyedia</label>
            <input type="text" id="modalStoreNama" oninput="APP.syncSigneePlaceholder()" placeholder="Ketik nama toko / penyedia..." class="w-full border rounded px-2.5 py-1.5 bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">Nama Pemilik / Penandatangan Toko</label>
            <input type="text" id="modalStorePimpinan" oninput="APP.syncSigneePlaceholder()" placeholder="Nama pemilik / penjual yang tanda tangan..." class="w-full border rounded px-2.5 py-1.5 bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">Alamat Toko / Penyedia</label>
            <input type="text" id="modalStoreAlamat" placeholder="Alamat lengkap toko..." class="w-full border rounded px-2.5 py-1.5 bg-white" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">NPWP (Opsional)</label>
              <input type="text" id="modalStoreNpwp" placeholder="Kosongkan jika non-NPWP" class="w-full border rounded px-2.5 py-1.5 bg-white font-mono" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">Status PKP</label>
              <select id="modalStorePkp" class="w-full border rounded px-2 py-1.5 bg-white">
                <option value="Non-PKP">Non-PKP</option>
                <option value="PKP">PKP</option>
              </select>
            </div>
          </div>
        </div>
        <div class="pt-1.5 border-t border-amber-200/80 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          <div>
            <label class="block text-[11px] font-semibold text-amber-950 mb-0.5">Nama Tanda Tangan Penerima (Kwitansi / BAST / Tanda Terima)</label>
            <input type="text" id="modalCustomSigneeNama" placeholder="Otomatis dari pemilik toko / penerima honor, atau ketik manual..." class="w-full border border-amber-300 rounded px-2.5 py-1.5 bg-white font-semibold" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-amber-950 mb-0.5">Keterangan / Jabatan Penandatangan Penerima</label>
            <input type="text" id="modalCustomSigneeJabatan" placeholder="Contoh: Pemilik Toko / Narasumber / Tukang / Penerima..." class="w-full border border-amber-300 rounded px-2.5 py-1.5 bg-white" />
          </div>
        </div>
      `;
      vendorWrapper.parentElement.insertBefore(manualStoreDiv, vendorWrapper.nextSibling);
    }

    const recBox = document.getElementById('modalRecipientsContainer');
    if (recBox && recBox.parentElement && !document.getElementById('masterRecipientQuickAddBar')) {
      const quickBar = document.createElement('div');
      quickBar.id = 'masterRecipientQuickAddBar';
      quickBar.className = 'flex flex-wrap items-center gap-2 mb-2 text-xs bg-emerald-50/70 border border-emerald-200 rounded p-2';
      quickBar.innerHTML = `
        <span class="font-semibold text-emerald-900">Tambah dari Master Penerima Honor/Upah:</span>
        <select id="modalMasterRecipientSelect" class="border rounded px-2 py-1 bg-white text-xs flex-1 min-w-[180px]"></select>
        <button type="button" onclick="APP.addRecipientFromMaster()" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded font-semibold text-[11px]">
          + Masukkan ke Daftar
        </button>
      `;
      recBox.parentElement.insertBefore(quickBar, recBox);
    }

    const taxSel = document.getElementById('modalTaxScheme');
    if (taxSel && taxSel.parentElement) {
      const taxWrapper = taxSel.parentElement;
      const manualTaxDiv = document.createElement('div');
      manualTaxDiv.id = 'manualTaxSection';
      manualTaxDiv.className = 'md:col-span-3 bg-blue-50/60 border border-blue-200 rounded-lg p-3 space-y-2.5 mt-1';
      manualTaxDiv.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-blue-900">Pengaturan Pajak Negara (PPN / PPh)</span>
          <select id="modalTaxMode" onchange="APP.toggleManualTaxInputs()" class="border border-blue-300 rounded px-2.5 py-1 text-xs font-semibold bg-white text-blue-900">
            <option value="BEBAS">Tidak Kena Pajak Negara (Rp 0)</option>
            <option value="MANUAL">Input Nominal PPN / PPh Manual</option>
            <option value="AUTO">Hitung Otomatis dari Skema Pajak Negara</option>
          </select>
        </div>
        <div id="manualTaxInputsGrid" class="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs hidden">
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">PPN (Rp)</label>
            <input type="number" id="modalManualPPN" value="0" min="0" class="w-full border rounded px-2 py-1.5 bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">PPh 21 (Rp)</label>
            <input type="number" id="modalManualPPh21" value="0" min="0" class="w-full border rounded px-2 py-1.5 bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">PPh 22 (Rp)</label>
            <input type="number" id="modalManualPPh22" value="0" min="0" class="w-full border rounded px-2 py-1.5 bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">PPh 23 (Rp)</label>
            <input type="number" id="modalManualPPh23" value="0" min="0" class="w-full border rounded px-2 py-1.5 bg-white" />
          </div>
        </div>
        <div class="pt-2 border-t border-blue-200/80 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="text-[11px] font-bold text-blue-950">Penambahan Pajak Daerah (Mekanisme Manual)</span>
              <p class="text-[10px] text-slate-500">Tambahkan pajak daerah secara manual jika transaksi dikenai pajak daerah (misal: Pajak Restoran/Makan Minum, Pajak Parkir, Retribusi Daerah).</p>
            </div>
            <button type="button" onclick="APP.addRegionalTaxRow()" class="bg-blue-700 hover:bg-blue-800 text-white px-2.5 py-1 rounded text-[11px] font-semibold">
              + Tambah Pajak Daerah
            </button>
          </div>
          <div id="modalRegionalTaxesContainer" class="space-y-1.5"></div>
        </div>
      `;
      taxWrapper.parentElement.insertBefore(manualTaxDiv, taxWrapper.nextSibling);
    }
  },

  addRegionalTaxRow(taxItem = { nama: '', nominal: 0 }) {
    const box = document.getElementById('modalRegionalTaxesContainer');
    if (!box) return;
    const row = document.createElement('div');
    row.className = 'grid grid-cols-12 gap-2 items-center regional-tax-row text-xs';
    row.innerHTML = `
      <input type="text" list="regionalTaxSuggestions" placeholder="Jenis Pajak Daerah (contoh: Pajak Restoran / Makan Minum)..." value="${taxItem.nama || ''}" class="col-span-7 border rounded px-2.5 py-1.5 bg-white rtax-nama" />
      <input type="number" min="0" placeholder="Nominal Pajak Daerah (Rp)" value="${taxItem.nominal || 0}" class="col-span-4 border rounded px-2.5 py-1.5 bg-white font-semibold rtax-nominal" />
      <button type="button" onclick="this.parentElement.remove()" class="col-span-1 text-rose-600 font-bold text-center">✕</button>
    `;
    if (!document.getElementById('regionalTaxSuggestions')) {
      const dl = document.createElement('datalist');
      dl.id = 'regionalTaxSuggestions';
      dl.innerHTML = `
        <option value="Pajak Restoran / Makan Minum (Pajak Daerah)">
        <option value="Pajak Jasa Katering (Pajak Daerah)">
        <option value="Pajak Parkir (Pajak Daerah)">
        <option value="Pajak Reklame (Pajak Daerah)">
        <option value="Retribusi Daerah">
      `;
      document.body.appendChild(dl);
    }
    box.appendChild(row);
  },

  fillManualStoreFromMaster() {
    const vId = document.getElementById('modalVendorSelect')?.value;
    const v = this.state.vendors.find(x => x.id === vId);
    if (!v) {
      alert('Pilih salah satu penyedia pada dropdown Master Penyedia terlebih dahulu.');
      return;
    }
    document.getElementById('modalStoreNama').value = v.nama || '';
    document.getElementById('modalStorePimpinan').value = v.pimpinan || '';
    document.getElementById('modalStoreAlamat').value = v.alamat || '';
    document.getElementById('modalStoreNpwp').value = v.npwp || '';
    document.getElementById('modalStorePkp').value = v.statusPKP || 'Non-PKP';

    const signeeInp = document.getElementById('modalCustomSigneeNama');
    if (signeeInp && !signeeInp.value.trim()) {
      signeeInp.value = (v.pimpinan && v.pimpinan !== '-') ? v.pimpinan : v.nama;
    }
    const signeeJab = document.getElementById('modalCustomSigneeJabatan');
    if (signeeJab && !signeeJab.value.trim()) {
      signeeJab.value = v.nama || 'Penyedia / Penjual';
    }
  },

  addRecipientFromMaster() {
    const rId = document.getElementById('modalMasterRecipientSelect')?.value;
    const r = this.state.recipients.find(x => x.id === rId);
    if (!r) return;
    this.addModalRecipientRow({
      nama: r.nama,
      jabatan: r.jabatan,
      vol: 1,
      satuan: 'Kali',
      tarif: 0,
      pphRate: r.defaultPph || 0
    });
    const signeeInp = document.getElementById('modalCustomSigneeNama');
    if (signeeInp && !signeeInp.value.trim()) {
      signeeInp.value = r.nama;
    }
    const signeeJab = document.getElementById('modalCustomSigneeJabatan');
    if (signeeJab && !signeeJab.value.trim()) {
      signeeJab.value = r.jabatan || 'Penerima';
    }
  },

  syncSigneePlaceholder() {
    const pimpinan = document.getElementById('modalStorePimpinan')?.value.trim();
    const toko = document.getElementById('modalStoreNama')?.value.trim();
    const signeeInp = document.getElementById('modalCustomSigneeNama');
    if (signeeInp) {
      signeeInp.placeholder = pimpinan || toko || 'Ketik nama penandatangan penerima...';
    }
  },

  toggleManualTaxInputs() {
    const mode = document.getElementById('modalTaxMode')?.value || 'BEBAS';
    const grid = document.getElementById('manualTaxInputsGrid');
    if (grid) {
      if (mode === 'MANUAL') grid.classList.remove('hidden');
      else grid.classList.add('hidden');
    }
  },

  /* ========================================================================
     MANAJEMEN MULTI-TAHUN ANGGARAN & NAVIGASI
     ======================================================================== */
  syncYearDropdown() {
    const sel = document.getElementById('activeYearSelect');
    const existingYears = Object.keys(this.state.years);
    const defaultYears = ['2026', '2027', '2028', '2029', '2030'];
    const allYears = Array.from(new Set([...defaultYears, ...existingYears])).sort();

    sel.innerHTML = allYears.map(y => `<option value="${y}" class="text-slate-900">${y}</option>`).join('');
    sel.value = this.state.activeYear;

    document.querySelectorAll('.lbl-year').forEach(el => {
      el.textContent = this.state.activeYear;
    });
  },

  switchYear(year) {
    this.state.activeYear = String(year);
    if (!this.state.years[this.state.activeYear]) {
      this.state.years[this.state.activeYear] = { transactions: [] };
    }
    this.saveState();
    this.syncYearDropdown();
    this.refreshAllViews();
  },

  addCustomYear() {
    const yr = prompt('Masukkan Tahun Anggaran baru (contoh: 2031):');
    if (yr && /^\d{4}$/.test(yr.trim())) {
      this.switchYear(yr.trim());
    }
  },

  setPaperSize(size) {
    this.state.paperSize = size;
    document.body.classList.remove('paper-f4', 'paper-a4');
    document.body.classList.add(size === 'a4' ? 'paper-a4' : 'paper-f4');
    const sel = document.getElementById('paperSizeSelect');
    if (sel) sel.value = size;
    this.saveState();
  },

  switchTab(tabName) {
    ['bku', 'spj', 'pajak', 'master', 'settings'].forEach(t => {
      document.getElementById(`view-${t}`).classList.add('hidden');
      document.getElementById(`tab-${t}`).classList.remove('active');
    });
    document.getElementById(`view-${tabName}`).classList.remove('hidden');
    document.getElementById(`tab-${tabName}`).classList.add('active');

    if (tabName === 'spj') {
      this.populateSPJSelector();
      this.renderSPJPreview();
    } else if (tabName === 'pajak') {
      this.renderTaxRecapTable();
    }
    if (window.lucide) lucide.createIcons();
  },

  refreshAllViews() {
    this.updateDashboardStats();
    this.renderBKUTable();
    this.populateSPJSelector();
    this.renderTaxRecapTable();
    if (window.lucide) lucide.createIcons();
  },

  /* ========================================================================
     NORMALISASI ANGKA KODE REKENING & PEMBERSIHAN NO. BUKTI BKU ARKAS
     ======================================================================== */
  normalizeKodeRekening(raw) {
    if (!raw) return '';
    let s = String(raw)
      .replace(/[oO]/g, '0')
      .replace(/[lI]/g, '1')
      .replace(/\s+/g, '')
      .replace(/,+/g, '.')
      .replace(/\.{2,}/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .trim();

    if (!s || s === '-') return '';

    const m6 = s.match(/([2456]\.\d\.\d{2}\.\d{2}\.\d{2}\.\d{3,4})/);
    if (m6) {
      const parts = m6[1].split('.');
      if (parts[5] && parts[5].length === 3) parts[5] = parts[5].padStart(4, '0');
      return parts.join('.');
    }

    const digits = s.replace(/\D/g, '');
    if (digits.length === 12 && /^[2456]/.test(digits)) {
      return `${digits[0]}.${digits[1]}.${digits.slice(2, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}.${digits.slice(8, 12)}`;
    }

    const mGen = s.match(/([2456](?:\.\d{1,4}){3,5})/);
    if (mGen) return mGen[1];

    return '';
  },

  extractVoucherCodeOnly(raw) {
    if (!raw) return { code: '', leftover: '' };
    const text = String(raw).replace(/\s+/g, ' ').trim();
    if (!text || text === '-') return { code: '', leftover: '' };

    const mPrefix = text.match(/^(.*?)\b((?:BPU|BBU|BPK|STS|SP2D|KWT|BKM|BKK)\s*[0-9A-Z\-\/\.]{1,18})\b(.*)$/i);
    if (mPrefix) {
      const cleanCode = mPrefix[2].replace(/\s+/g, '').toUpperCase();
      const leftover = `${mPrefix[1]} ${mPrefix[3]}`.replace(/\s+/g, ' ').trim();
      return { code: cleanCode, leftover };
    }

    const proseKeywords = /\b(saldo|bank|tunai|bulan|belanja|jasa|terima|tarik|setor|pungut|pajak|honor|upah|pembayaran|pengadaan|bunga|pergeseran|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i;
    if (proseKeywords.test(text)) {
      return { code: '', leftover: text };
    }

    if (/^[A-Z0-9\-\/\.]{2,20}$/i.test(text) && !/^\d{2}\.\d{2}\.\d{2}\.?$/.test(text) && !/^\d(?:\.\d{1,4}){3,5}\.?$/.test(text)) {
      return { code: text, leftover: '' };
    }

    return { code: '', leftover: text };
  },

  disentangleBkuColumns(rawKeg, rawRek, rawBukti, rawUraian) {
    let keg = String(rawKeg ?? '').replace(/\s+/g, '').trim();
    let rek = String(rawRek ?? '').replace(/\s+/g, '').trim();
    let bukti = String(rawBukti ?? '').replace(/\s+/g, ' ').trim();
    let uraian = String(rawUraian ?? '').replace(/\s+/g, ' ').trim();

    const reKegExact = /^(\d{2}\.\d{2}\.\d{2}\.?)$/;
    const reKegInText = /(\d{2}\.\d{2}\.\d{2}\.?)/;

    let finalKeg = '';
    let finalRek = '';
    let finalBukti = '';
    const extraUraianParts = [];

    if (keg && keg !== '-') {
      if (reKegExact.test(keg)) {
        finalKeg = keg;
      } else {
        const rekFromKeg = this.normalizeKodeRekening(keg);
        if (rekFromKeg) {
          finalRek = rekFromKeg;
        } else {
          const vKeg = this.extractVoucherCodeOnly(keg);
          if (vKeg.code) finalBukti = vKeg.code;
          if (vKeg.leftover) extraUraianParts.push(vKeg.leftover);
        }
      }
    }

    if (rek && rek !== '-') {
      const normRek = this.normalizeKodeRekening(rek);
      if (normRek) {
        finalRek = normRek;
      } else if (reKegExact.test(rek)) {
        if (!finalKeg) finalKeg = rek;
      } else {
        const vRek = this.extractVoucherCodeOnly(rek);
        if (vRek.code && !finalBukti) finalBukti = vRek.code;
        if (vRek.leftover) extraUraianParts.push(vRek.leftover);
      }
    }

    if (bukti && bukti !== '-') {
      const normRekBukti = this.normalizeKodeRekening(bukti.replace(/\s+/g, ''));
      if (normRekBukti && !finalRek) {
        finalRek = normRekBukti;
      } else if (reKegExact.test(bukti.replace(/\s+/g, '')) && !finalKeg) {
        finalKeg = bukti.replace(/\s+/g, '');
      } else {
        const vBukti = this.extractVoucherCodeOnly(bukti);
        if (vBukti.code) {
          finalBukti = vBukti.code;
        }
        if (vBukti.leftover) {
          extraUraianParts.push(vBukti.leftover);
        }
      }
    }

    if (extraUraianParts.length > 0) {
      const prefixUraian = extraUraianParts.join(' ').trim();
      if (prefixUraian && !uraian.toLowerCase().startsWith(prefixUraian.toLowerCase())) {
        uraian = `${prefixUraian} ${uraian}`.replace(/\s+/g, ' ').trim();
      }
    }

    // Pemulihan otomatis jika Kode Rekening atau No. Bukti ikut terbawa ke dalam Uraian
    if (!finalRek) {
      const mUraianRek = uraian.match(/\b([2456]\.\d(?:\.\d{2}){2,4}(?:\.\d{2,4})?)\b/);
      if (mUraianRek) {
        finalRek = this.normalizeKodeRekening(mUraianRek[1]);
        uraian = uraian.replace(mUraianRek[1], ' ').replace(/\s+/g, ' ').trim();
      }
    } else if (uraian.startsWith(finalRek + ' ')) {
      uraian = uraian.slice(finalRek.length).trim();
    }

    if (!finalKeg) {
      const mUraianKeg = uraian.match(/^(\d{2}\.\d{2}\.\d{2}\.?)\s+(.+)$/);
      if (mUraianKeg) {
        finalKeg = mUraianKeg[1];
        uraian = mUraianKeg[2].trim();
      }
    } else if (uraian.startsWith(finalKeg + ' ')) {
      uraian = uraian.slice(finalKeg.length).trim();
    }

    if (!finalBukti) {
      const mUraianBukti = uraian.match(/\b((?:BPU|BBU|BPK|STS|SP2D|KWT|BKM|BKK)\s*[0-9A-Z\-\/\.]{1,18})\b/i);
      if (mUraianBukti) {
        finalBukti = mUraianBukti[1].replace(/\s+/g, '').toUpperCase();
        uraian = uraian.replace(mUraianBukti[1], ' ').replace(/\s+/g, ' ').trim();
      }
    } else {
      const reLeadBukti = new RegExp(`^${finalBukti.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+`, 'i');
      uraian = uraian.replace(reLeadBukti, '').trim();
    }

    if (!finalKeg) {
      const narrowPool = [keg, rek].join(' ');
      const cleanPool = finalRek ? narrowPool.replace(finalRek, ' ') : narrowPool;
      const mKeg = cleanPool.match(reKegInText);
      if (mKeg) finalKeg = mKeg[1];
    }

    return {
      kodeKegiatan: finalKeg || '-',
      kodeRekening: finalRek || '-',
      noBukti: finalBukti || '-',
      uraian: uraian.replace(/\s+/g, ' ').trim()
    };
  },

  /* ========================================================================
     RULE ENGINE KLASIFIKASI TRANSAKSI BELANJA BKU ARKAS
     ======================================================================== */
  classifyTransaction(tx) {
    const uraian = (tx.uraian || '').toLowerCase().trim();
    const rek = (tx.kodeRekening || '').toLowerCase().trim();
    const bukti = (tx.noBukti || '').toUpperCase().trim();

    const isMutation =
      uraian.startsWith('tarik tunai') ||
      uraian.startsWith('setor tunai') ||
      uraian.startsWith('pergeseran uang') ||
      uraian.startsWith('saldo bank') ||
      uraian.startsWith('saldo tunai') ||
      uraian.startsWith('saldo awal') ||
      uraian === 'bunga bank' ||
      uraian === 'pajak bunga';

    if (isMutation) {
      return { category: 'MUTASI', docs: [], taxScheme: 'BEBAS', isTaxRow: false, isMutation: true };
    }

    if ((tx.penerimaan > 0 && tx.pengeluaran === 0 && !uraian.startsWith('pungut') && !uraian.startsWith('terima ppn') && !uraian.startsWith('terima pph')) || bukti.startsWith('BBU')) {
      return { category: 'PENERIMAAN', docs: [], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    const isTaxRow =
      rek.startsWith('2.1.01') ||
      uraian.startsWith('pungut pajak') ||
      uraian.startsWith('setor pajak') ||
      uraian.startsWith('terima pph') ||
      uraian.startsWith('setor pph') ||
      uraian.startsWith('terima ppn') ||
      uraian.startsWith('setor ppn');

    if (isTaxRow) {
      return { category: 'PAJAK_BKU', docs: ['10'], taxScheme: 'BEBAS', isTaxRow: true, isMutation: false };
    }

    if (
      uraian.includes('listrik') ||
      uraian.includes('tagihan air') ||
      uraian.includes('jasa air') ||
      uraian.includes('internet') ||
      uraian.includes('kawat/faksimili') ||
      rek.includes('5.1.02.02.01.0061') ||
      rek.includes('5.1.02.02.01.0060') ||
      rek.includes('5.1.02.02.01.0063')
    ) {
      return { category: 'DAYA_JASA', docs: ['1', '2', '5'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    if (rek.includes('5.1.02.04') || uraian.includes('sppd') || uraian.includes('perjalanan dinas') || uraian.includes('transport rapat')) {
      return { category: 'SPPD', docs: ['1', '2', '7'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    if (rek.includes('5.1.02.02.01.0003') || rek.includes('5.1.02.02.01.0029') || uraian.includes('honor') || uraian.includes('narasumber') || uraian.includes('pelatih') || uraian.includes('ekstrakurikuler')) {
      return { category: 'HONOR', docs: ['1', '2', '6', '8'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    if (uraian.includes('upah') || uraian.includes('tukang') || uraian.includes('kebersihan') || uraian.includes('pengecatan') || uraian.includes('perbaikan ringan')) {
      return { category: 'UPAH_JASA', docs: ['1', '2', '3', '4', '8', '9'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    if (rek.includes('5.1.02.01.01.0052') || rek.includes('5.1.02.01.01.0055') || uraian.includes('makan') || uraian.includes('minum') || uraian.includes('snack') || uraian.includes('konsumsi')) {
      return { category: 'MAKAN_MINUM', docs: ['1', '2', '3', '4', '5', '8'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    if (rek.startsWith('5.2') || uraian.includes('laptop') || uraian.includes('personal computer') || uraian.includes('printer') || uraian.includes('buku') || uraian.includes('lemari') || uraian.includes('meja')) {
      return { category: 'MODAL', docs: ['1', '2', '3', '4', '5', '8'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    return {
      category: 'BARANG',
      docs: ['1', '2', '3', '4', '5'],
      taxScheme: 'BEBAS',
      isTaxRow: false,
      isMutation: false
    };
  },

  validateCompliance(tx) {
    const warnings = [];
    const rules = this.state.rules;

    if (tx.pengeluaran >= Number(rules.batasMeterai)) {
      warnings.push(`Wajib Meterai Rp10.000 (>= ${TAX_UTILS.formatRupiah(rules.batasMeterai)})`);
    }
    const namaToko = (tx.namaTokoManual || '').trim();
    const hasRecipients = Array.isArray(tx.recipients) && tx.recipients.length > 0;
    if (!namaToko && !tx.vendorId && !hasRecipients && !['HONOR', 'SPPD'].includes(tx.category)) {
      warnings.push('Nama Toko / Penerima belum diisi (klik Edit)');
    }
    if (tx.category === 'HONOR' && tx.recipients) {
      const over = tx.recipients.some(r => Number(r.tarif) > Number(rules.batasHonor));
      if (over) {
        warnings.push(`Tarif honor melebihi batas acuan (${TAX_UTILS.formatRupiah(rules.batasHonor)})`);
      }
    }
    return warnings;
  },

  /* ========================================================================
     NORMALISASI TANGGAL & ANGKA KHUSUS FORMAT ARKAS
     ======================================================================== */
  normalizeDate(raw, fallbackDate = null) {
    if (!raw && fallbackDate) return fallbackDate;
    if (!raw) return `${this.state.activeYear}-01-15`;
    if (typeof raw === 'number') {
      const utcDays = Math.floor(raw - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      return d.toISOString().slice(0, 10);
    }
    const str = String(raw).trim();
    const m = str.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (m) {
      return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    const m2 = str.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (m2) {
      return `${m2[1]}-${m2[2].padStart(2, '0')}-${m2[3].padStart(2, '0')}`;
    }
    return fallbackDate || `${this.state.activeYear}-01-15`;
  },

  parseNumber(val) {
    if (typeof val === 'number') return Math.round(val);
    if (!val) return 0;

    let str = String(val).replace(/Rp\.?\s*/gi, '').trim();
    if (!str || str === '-') return 0;

    str = str.replace(/([.,])\s+(\d{2})$/, '$1$2');
    str = str.replace(/(\d{3})\s+00$/, '$1,00');

    const numToken = str.match(/[0-9][0-9.,]*/);
    if (!numToken) return 0;
    str = numToken[0];

    const decMatch = str.match(/^(.+)[.,](\d{2})$/);
    if (decMatch) {
      const intPart = decMatch[1];
      if (/^\d{1,3}([.,]\d{3})*$/.test(intPart) || /^\d+$/.test(intPart)) {
        const cleanInt = intPart.replace(/[.,]/g, '');
        const n = parseInt(cleanInt, 10);
        return isNaN(n) ? 0 : n;
      }
    }

    const digitsOnly = str.replace(/[.,]/g, '');
    const parsed = parseInt(digitsOnly, 10);
    return isNaN(parsed) ? 0 : parsed;
  },

  buildTransactionObject(rawObj, seqIndex) {
    const cleanCols = this.disentangleBkuColumns(
      rawObj.kodeKegiatan,
      rawObj.kodeRekening,
      rawObj.noBukti,
      rawObj.uraian
    );

    const baseTx = {
      id: 'tx_' + Date.now() + '_' + seqIndex + '_' + Math.random().toString(36).slice(2, 6),
      rowOrder: seqIndex,
      tanggal: rawObj.tanggal,
      tanggalPesan: rawObj.tanggal,
      kodeKegiatan: cleanCols.kodeKegiatan,
      kodeRekening: cleanCols.kodeRekening,
      noBukti: cleanCols.noBukti,
      uraian: cleanCols.uraian || '(Tanpa Uraian)',
      penerimaan: 0,
      pengeluaran: rawObj.pengeluaran || 0,
      saldo: rawObj.saldo || 0,
      vendorId: '',
      namaTokoManual: '',
      pimpinanTokoManual: '',
      alamatTokoManual: '',
      npwpTokoManual: '',
      statusPkpManual: 'Non-PKP',
      customSigneeNama: '',
      customSigneeJabatan: '',
      noInvoice: '',
      taxMode: 'BEBAS',
      taxScheme: 'BEBAS',
      manualTaxes: { ppn: 0, pph21: 0, pph22: 0, pph23: 0 },
      regionalTaxes: [],
      kodeBilling: '',
      ntpn: '',
      items: [{ nama: cleanCols.uraian || '(Tanpa Uraian)', vol: 1, satuan: 'Paket', harga: rawObj.pengeluaran || 0 }],
      recipients: [],
      sppd: {
        nama: this.state.profile.ksNama,
        tujuan: 'Dinas Pendidikan',
        lama: 1,
        harian: 0,
        transport: rawObj.pengeluaran || 0,
        penginapan: 0
      },
      photos: []
    };

    const cls = this.classifyTransaction(baseTx);
    baseTx.category = cls.category;
    baseTx.activeDocs = cls.docs;
    baseTx.taxScheme = 'BEBAS';
    baseTx.isTaxRow = cls.isTaxRow;
    baseTx.isMutation = cls.isMutation;

    return baseTx;
  },

  /* ========================================================================
     DYNAMIC SCRIPT LOADER (PDF.JS, TESSERACT.JS OCR, GOOGLE IDENTITY)
     ======================================================================== */
  loadExternalScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Gagal memuat pustaka: ${src}`));
      document.head.appendChild(s);
    });
  },

  async ensurePdfJsLoaded() {
    if (!window.pdfjsLib) {
      await this.loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    }
    if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    return window.pdfjsLib;
  },

  async runOcrOnPdfPages(pdf, pageWidths) {
    this.showUploadStatus('Memuat mesin pembaca OCR untuk dokumen PDF...');
    if (!window.Tesseract) {
      await this.loadExternalScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    }

    const worker = await Tesseract.createWorker('eng');
    const ocrItems = [];

    try {
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        this.showUploadStatus(`Memindai halaman ${pageNum} dari ${pdf.numPages}...`);
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.8 });
        pageWidths[pageNum] = viewport.width;

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;
        const result = await worker.recognize(canvas);

        const words = result?.data?.words || [];
        for (const w of words) {
          const text = (w.text || '').trim();
          if (!text) continue;
          ocrItems.push({
            page: pageNum,
            vx: w.bbox.x0,
            vxCenter: (w.bbox.x0 + w.bbox.x1) / 2,
            vxEnd: w.bbox.x1,
            vy: (w.bbox.y0 + w.bbox.y1) / 2,
            text
          });
        }
      }
    } finally {
      await worker.terminate();
    }

    return ocrItems;
  },

  /* ========================================================================
     EKSTRAKSI PROFIL SEKOLAH & PEJABAT OTOMATIS DARI ITEM PDF ARKAS
     ======================================================================== */
  extractMetadataFromItems(allItems) {
    const p = this.state.profile;
    let updated = false;

    const rows = [];
    for (const it of allItems) {
      let r = rows.find(row => row.page === it.page && Math.abs(row.vy - it.vy) <= 6);
      if (!r) { r = { page: it.page, vy: it.vy, items: [] }; rows.push(r); }
      r.items.push(it);
    }
    rows.sort((a, b) => (a.page - b.page) || (a.vy - b.vy));
    rows.forEach(r => r.items.sort((a, b) => a.vx - b.vx));

    for (let i = 0; i < rows.length; i++) {
      const lineText = rows[i].items.map(it => it.text).join(' ').replace(/\s+/g, ' ').trim();

      const npsnMatch = lineText.match(/NPSN\s*:\s*(\d{8})/i);
      if (npsnMatch) { p.npsn = npsnMatch[1]; updated = true; }

      const sekolahMatch = lineText.match(/Nama Sekolah\s*:\s*(.+)$/i);
      if (sekolahMatch && !sekolahMatch[1].includes('Halaman')) {
        p.namaSekolah = sekolahMatch[1].trim();
        updated = true;
      }

      const desaKecMatch = lineText.match(/Desa\/Kecamatan\s*:\s*(.+)$/i);
      if (desaKecMatch) {
        const parts = desaKecMatch[1].split(',');
        p.alamat = parts[0]?.trim() || p.alamat;
        if (parts[1]) p.kecamatan = parts[1].trim();
        updated = true;
      }

      const kabMatch = lineText.match(/Kabupaten\s*\/\s*Kota\s*:\s*(.+)$/i);
      if (kabMatch) { p.kabupaten = kabMatch[1].trim(); updated = true; }

      const provMatch = lineText.match(/Provinsi\s*:\s*(.+)$/i);
      if (provMatch) { p.provinsi = provMatch[1].trim(); updated = true; }

      if (/^[NΝ][IΙ1l]P\.?\s*[0-9]/i.test(lineText) && i > 0) {
        const nipClean = lineText.replace(/^[NΝ][IΙ1l]P\.?\s*/i, '').replace(/\s+/g, '');
        const currX = rows[i].items[0].vx;
        const prevItems = rows[i - 1].items;
        const closestName = prevItems
          .filter(it => Math.abs(it.vx - currX) < 120)
          .map(it => it.text)
          .join(' ')
          .trim();

        if (currX < 400) {
          if (nipClean.length >= 15) p.ksNip = nipClean;
          if (closestName && !closestName.toLowerCase().includes('kepala')) p.ksNama = closestName;
        } else {
          if (nipClean.length >= 15) p.bendNip = nipClean;
          if (closestName && !closestName.toLowerCase().includes('bendahara')) p.bendNama = closestName;
        }
        updated = true;
      }
    }

    if (updated) this.loadSettingsToForm();
  },

  calibrateColBoundsFromData(pItems, headerY, footerY, pageWidth, baseBounds) {
    const bodyItems = pItems.filter(it => it.vy > headerY + 6 && it.vy < footerY);
    const median = (arr) => {
      if (arr.length === 0) return null;
      const s = [...arr].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)];
    };

    const kegXs = [];
    const rekXs = [];
    const buktiXs = [];

    for (const it of bodyItems) {
      const txt = it.text.replace(/\s+/g, '');
      const cx = it.vxCenter ?? it.vx;
      if (cx > pageWidth * 0.55) continue;

      if (/^\d{2}\.\d{2}\.\d{2}\.?$/.test(txt)) {
        kegXs.push(cx);
      } else if (/^[2456]\.\d(?:\.\d{2}){2,4}(?:\.\d{2,4})?\.?$/.test(txt)) {
        rekXs.push(cx);
      } else if (/^(?:BPU|BBU|BPK|STS|SP2D|KWT|BKM|BKK)[A-Z0-9\-\/\._]*$/i.test(txt)) {
        buktiXs.push(cx);
      }
    }

    const medKeg = median(kegXs);
    const medRek = median(rekXs);
    const medBukti = median(buktiXs);

    if (medKeg && medRek && medKeg < medRek) {
      baseBounds.divKegRek = (medKeg + medRek) / 2;
    }
    if (medRek && medBukti && medRek < medBukti) {
      baseBounds.divRekBukti = (medRek + medBukti) / 2;
      baseBounds.divBuktiUraian = medBukti + (pageWidth * 0.024);
    } else if (medBukti) {
      baseBounds.divBuktiUraian = medBukti + (pageWidth * 0.024);
    }

    return baseBounds;
  },

  /* ========================================================================
     DETEKSI KOLOM ANGKA RATA-KANAN (PENERIMAAN, PENGELUARAN, SALDO)
     ======================================================================== */
  detectMoneyRightEdges(bodyItems, pageWidth, colBounds) {
    const numTokens = bodyItems
      .filter(it => {
        const cx = it.vxCenter ?? it.vx;
        const t = it.text.trim();
        return cx >= colBounds.divUraianTerima && /^[0-9.,oO]+$/.test(t) && /[0-9]/.test(t);
      })
      .sort((a, b) => (Math.abs(a.vy - b.vy) <= 5 ? a.vx - b.vx : a.vy - b.vy));

    const merged = [];
    for (const it of numTokens) {
      const cleanTxt = it.text.trim().replace(/[oO]/g, '0');
      const prev = merged[merged.length - 1];
      if (
        prev &&
        Math.abs(prev.vy - it.vy) <= 5 &&
        (it.vx - prev.vxEnd) < (pageWidth * 0.025)
      ) {
        prev.text += cleanTxt;
        prev.vxEnd = Math.max(prev.vxEnd, it.vxEnd);
        prev.cx = (prev.vx + prev.vxEnd) / 2;
      } else {
        merged.push({
          vx: it.vx,
          vxEnd: it.vxEnd,
          cx: it.vxCenter ?? it.vx,
          vy: it.vy,
          text: cleanTxt
        });
      }
    }

    const rightEdges = merged.map(m => m.vxEnd).sort((a, b) => a - b);
    const clusters = [];
    for (const re of rightEdges) {
      const lastC = clusters[clusters.length - 1];
      if (lastC && Math.abs(re - lastC.mean) <= (pageWidth * 0.04)) {
        lastC.values.push(re);
        lastC.mean = lastC.values.reduce((s, v) => s + v, 0) / lastC.values.length;
      } else {
        clusters.push({ values: [re], mean: re });
      }
    }

    return {
      mergedTokens: merged,
      rightEdges: clusters.map(c => c.mean).sort((a, b) => a - b)
    };
  },

  extractAmountsFromMoneyRow(rowTokens, rightEdges, pageWidth, colBounds, hasBelanjaMarkers = false) {
    if (!rowTokens || rowTokens.length === 0) {
      return { penerimaan: 0, pengeluaran: 0, saldo: 0 };
    }

    // Jika terdeteksi tepat 3 kolom rata-kanan (Penerimaan, Pengeluaran, Saldo)
    if (rightEdges.length === 3) {
      let penerimaan = 0, pengeluaran = 0, saldo = 0;
      for (const tok of rowTokens) {
        const val = this.parseNumber(tok.text);
        const d0 = Math.abs(tok.vxEnd - rightEdges[0]);
        const d1 = Math.abs(tok.vxEnd - rightEdges[1]);
        const d2 = Math.abs(tok.vxEnd - rightEdges[2]);
        const minD = Math.min(d0, d1, d2);
        if (minD === d0) penerimaan = Math.max(penerimaan, val);
        else if (minD === d1) pengeluaran = Math.max(pengeluaran, val);
        else saldo = Math.max(saldo, val);
      }
      return { penerimaan, pengeluaran, saldo };
    }

    // Jika terdeteksi 2 kolom rata-kanan (misal kolom Penerimaan kosong pada halaman belanja, sehingga hanya Pengeluaran & Saldo)
    if (rightEdges.length === 2) {
      let leftVal = 0, rightVal = 0;
      for (const tok of rowTokens) {
        const val = this.parseNumber(tok.text);
        const d0 = Math.abs(tok.vxEnd - rightEdges[0]);
        const d1 = Math.abs(tok.vxEnd - rightEdges[1]);
        if (d0 <= d1) leftVal = Math.max(leftVal, val);
        else rightVal = Math.max(rightVal, val);
      }

      // Cek apakah kolom kiri berada di area Pengeluaran atau memiliki penanda Kode Rekening / No. Bukti Belanja
      const isLeftKeluar = hasBelanjaMarkers || (rightEdges[0] >= colBounds.divTerimaKeluar - (pageWidth * 0.02));
      if (isLeftKeluar) {
        return { penerimaan: 0, pengeluaran: leftVal, saldo: rightVal };
      }
      return { penerimaan: leftVal, pengeluaran: 0, saldo: rightVal };
    }

    // Cadangan berbasis posisi X
    let penerimaan = 0, pengeluaran = 0, saldo = 0;
    for (const tok of rowTokens) {
      const val = this.parseNumber(tok.text);
      const refX = tok.vxEnd || tok.cx;
      if (refX < colBounds.divTerimaKeluar + (pageWidth * 0.015) && !hasBelanjaMarkers) {
        penerimaan = Math.max(penerimaan, val);
      } else if (refX < colBounds.divKeluarSaldo + (pageWidth * 0.015)) {
        pengeluaran = Math.max(pengeluaran, val);
      } else {
        saldo = Math.max(saldo, val);
      }
    }
    return { penerimaan, pengeluaran, saldo };
  },

  /* ========================================================================
     PARSER BKU ARKAS FORMAT PDF — FOKUS BELANJA (NO REKENING & NO BUKTI BKU)
     ======================================================================== */
  async parseBKUPdf(arrayBuffer) {
    const pdfjs = await this.ensurePdfJsLoaded();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

    let allItems = [];
    const pageWidths = {};

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      pageWidths[pageNum] = viewport.width;
      const textContent = await page.getTextContent();

      for (const item of textContent.items) {
        const text = (item.str || '').trim();
        if (!text) continue;
        const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        const w = (item.width || 0) * viewport.scale;
        allItems.push({ page: pageNum, vx, vxCenter: vx + w / 2, vxEnd: vx + w, vy, text });
      }
    }

    if (allItems.length === 0) {
      allItems = await this.runOcrOnPdfPages(pdf, pageWidths);
    }

    if (allItems.length === 0) {
      throw new Error('Tidak ada teks yang terbaca dari file PDF tersebut.');
    }

    this.extractMetadataFromItems(allItems);

    const datePattern = /(\d{2}[-\/]\d{2}[-\/]\d{4})/;
    const txRows = [];
    let lastKnownDate = `${this.state.activeYear}-01-15`;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const pageWidth = pageWidths[pageNum] || 842;
      const pItems = allItems.filter(it => it.page === pageNum);

      let headerY = 0;
      let footerY = 999999;
      let colBounds = null;

      const headerCandidates = pItems.filter(it =>
        ['tanggal', 'kegiatan', 'rekening', 'bukti', 'uraian', 'urajan', 'penerimaan', 'pengeluaran', 'saldo']
          .some(kw => it.text.toLowerCase().includes(kw))
      );

      const tglHeader = headerCandidates.find(it => it.text.toLowerCase().includes('tanggal'));
      if (tglHeader) {
        headerY = tglHeader.vy;
        const sameRowHeaders = headerCandidates.filter(it => Math.abs(it.vy - headerY) <= (pageWidth * 0.035));

        const getHeaderCenter = (kws, fallbackRatio) => {
          const matches = sameRowHeaders.filter(it => kws.some(kw => it.text.toLowerCase().includes(kw)));
          if (matches.length === 0) return pageWidth * fallbackRatio;
          const sum = matches.reduce((acc, m) => acc + (m.vxCenter ?? m.vx), 0);
          return sum / matches.length;
        };

        const cTgl = getHeaderCenter(['tanggal'], 0.06);
        const cKeg = getHeaderCenter(['kegiatan'], 0.15);
        const cRek = getHeaderCenter(['rekening'], 0.26);
        const cBukti = getHeaderCenter(['bukti'], 0.36);
        const cUraian = getHeaderCenter(['uraian', 'urajan'], 0.52);
        const cTerima = getHeaderCenter(['penerimaan'], 0.70);
        const cKeluar = getHeaderCenter(['pengeluaran'], 0.82);
        const cSaldo = getHeaderCenter(['saldo'], 0.93);

        colBounds = {
          divTglKeg: (cTgl + cKeg) / 2,
          divKegRek: (cKeg + cRek) / 2,
          divRekBukti: (cRek + cBukti) / 2,
          divBuktiUraian: (cBukti + cUraian) / 2 - (pageWidth * 0.03),
          divUraianTerima: cTerima - (pageWidth * 0.075),
          divTerimaKeluar: (cTerima + cKeluar) / 2,
          divKeluarSaldo: (cKeluar + cSaldo) / 2
        };
      } else {
        colBounds = {
          divTglKeg: pageWidth * 0.11,
          divKegRek: pageWidth * 0.21,
          divRekBukti: pageWidth * 0.32,
          divBuktiUraian: pageWidth * 0.39,
          divUraianTerima: pageWidth * 0.62,
          divTerimaKeluar: pageWidth * 0.76,
          divKeluarSaldo: pageWidth * 0.88
        };
      }

      const stopItems = pItems.filter(it => {
        const low = it.text.toLowerCase().trim();
        const cx = it.vxCenter ?? it.vx;
        return it.vy > headerY + (pageWidth * 0.02) && (
          ((low === 'jumlah' || low === 'jumlah pengeluaran' || low === 'jumlah penerimaan') && cx < colBounds.divUraianTerima) ||
          low.startsWith('pada hari') ||
          low.startsWith('halaman') ||
          low.includes('npsn:')
        );
      });
      if (stopItems.length > 0) {
        footerY = Math.min(...stopItems.map(it => it.vy)) - 4;
      }

      colBounds = this.calibrateColBoundsFromData(pItems, headerY, footerY, pageWidth, colBounds);

      const bodyItems = pItems.filter(it => it.vy > (headerY + 6) && it.vy < footerY);
      if (bodyItems.length === 0) continue;

      const { mergedTokens, rightEdges } = this.detectMoneyRightEdges(bodyItems, pageWidth, colBounds);

      const moneyRows = [];
      for (const tok of mergedTokens) {
        let mRow = moneyRows.find(r => Math.abs(r.vy - tok.vy) <= 5.5);
        if (!mRow) {
          mRow = { vy: tok.vy, tokens: [] };
          moneyRows.push(mRow);
        }
        mRow.tokens.push(tok);
      }
      moneyRows.sort((a, b) => a.vy - b.vy);

      if (moneyRows.length === 0) continue;

      for (let i = 0; i < moneyRows.length; i++) {
        const currMoney = moneyRows[i];
        const prevMoney = i > 0 ? moneyRows[i - 1] : null;
        const nextMoney = i < moneyRows.length - 1 ? moneyRows[i + 1] : null;

        const bandTop = prevMoney
          ? Math.max(headerY + 6, currMoney.vy - Math.min(9, (currMoney.vy - prevMoney.vy) * 0.35))
          : Math.max(headerY + 6, currMoney.vy - (pageWidth * 0.03));

        const bandBottom = nextMoney
          ? Math.min(footerY, nextMoney.vy - Math.min(7, (nextMoney.vy - currMoney.vy) * 0.35))
          : footerY;

        const bandItems = bodyItems
          .filter(it => it.vy >= bandTop && it.vy < bandBottom)
          .sort((a, b) => (Math.abs(a.vy - b.vy) <= 5 ? a.vx - b.vx : a.vy - b.vy));

        const dateItem = bandItems.find(it => (it.vxCenter ?? it.vx) < colBounds.divKegRek && datePattern.test(it.text));
        if (dateItem) {
          const dm = dateItem.text.match(datePattern);
          if (dm) {
            lastKnownDate = this.normalizeDate(dm[1], lastKnownDate);
          }
        }
        const extractedDate = lastKnownDate;

        const cols = { keg: '', rek: '', bukti: '', uraian: '' };

        for (const it of bandItems) {
          if (i === 0 && /^[1-8]$/.test(it.text) && it.vy < currMoney.vy - 6) continue;

          const cx = it.vxCenter ?? it.vx;
          if (cx >= colBounds.divUraianTerima) continue;

          if (cx < colBounds.divTglKeg) {
            const afterDate = it.text.replace(datePattern, '').trim();
            if (afterDate) cols.keg += afterDate;
          } else if (cx < colBounds.divKegRek) {
            cols.keg += it.text;
          } else if (cx < colBounds.divRekBukti) {
            cols.rek += it.text;
          } else if (cx < colBounds.divBuktiUraian) {
            const vChk = this.extractVoucherCodeOnly(it.text);
            if (vChk.code) cols.bukti += ' ' + vChk.code;
            if (vChk.leftover) cols.uraian += ' ' + vChk.leftover;
          } else {
            cols.uraian += ' ' + it.text;
          }
        }

        const verified = this.disentangleBkuColumns(cols.keg, cols.rek, cols.bukti, cols.uraian);
        const hasBelanjaMarkers =
          verified.kodeRekening !== '-' &&
          /^[456]\./.test(verified.kodeRekening) &&
          verified.noBukti !== '-' &&
          !verified.noBukti.startsWith('BBU');

        const amounts = this.extractAmountsFromMoneyRow(
          currMoney.tokens,
          rightEdges,
          pageWidth,
          colBounds,
          hasBelanjaMarkers
        );

        const candidate = {
          tanggal: extractedDate,
          kodeKegiatan: verified.kodeKegiatan,
          kodeRekening: verified.kodeRekening,
          noBukti: verified.noBukti,
          uraian: verified.uraian || '(Belanja BKU)',
          penerimaan: amounts.penerimaan,
          pengeluaran: amounts.pengeluaran,
          saldo: amounts.saldo
        };

        // Hanya simpan jika merupakan PENGELUARAN BELANJA yang memiliki Kode Rekening & No. Bukti BKU
        if (this.isValidBelanjaBku(candidate)) {
          txRows.push(candidate);
        }
      }
    }

    return txRows.map((r, idx) => this.buildTransactionObject(r, idx));
  },

  /* ========================================================================
     PARSER BKU ARKAS FORMAT EXCEL / CSV — FOKUS BELANJA (NO REKENING & NO BUKTI)
     ======================================================================== */
  parseBKUExcel(arrayBuffer) {
    const data = new Uint8Array(arrayBuffer);
    const workbook = XLSX.read(data, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    let headerIdx = rows.findIndex(r =>
      r.some(cell => String(cell).toLowerCase().includes('tanggal')) &&
      r.some(cell => String(cell).toLowerCase().includes('uraian') || String(cell).toLowerCase().includes('urajan') || String(cell).toLowerCase().includes('pengeluaran'))
    );
    if (headerIdx === -1) headerIdx = 0;

    const headers = rows[headerIdx].map(h => String(h).toLowerCase().replace(/\s+/g, ' ').trim());
    const idxTgl = headers.findIndex(h => h.includes('tanggal'));
    const idxKeg = headers.findIndex(h => h.includes('kegiatan'));
    const idxRek = headers.findIndex(h => h.includes('rekening'));
    const idxBukti = headers.findIndex(h => h.includes('bukti'));
    const idxUraian = headers.findIndex(h => h.includes('uraian') || h.includes('urajan'));
    const idxTerima = headers.findIndex(h => h.includes('penerimaan') || h.includes('debet'));
    const idxKeluar = headers.findIndex(h => h.includes('pengeluaran') || h.includes('kredit'));
    const idxSaldo = headers.findIndex(h => h.includes('saldo'));

    const parsed = [];
    let lastValidDate = `${this.state.activeYear}-01-15`;
    let lastValidUraian = '';

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!Array.isArray(r) || r.every(c => String(c).trim() === '')) continue;

      const uCol = idxUraian >= 0 ? idxUraian : 4;
      let rawUraian = String(r[uCol] || '').trim();
      if (!rawUraian && uCol + 1 < r.length && (idxTerima < 0 || uCol + 1 < idxTerima)) {
        rawUraian = String(r[uCol + 1] || '').trim();
      }

      const lowUraian = rawUraian.toLowerCase();
      if (lowUraian === 'jumlah' || lowUraian === 'jumlah pengeluaran' || lowUraian === 'jumlah penerimaan' || lowUraian.startsWith('saldo awal')) {
        continue;
      }

      const rawTglCell = r[idxTgl >= 0 ? idxTgl : 0];
      const tgl = this.normalizeDate(rawTglCell, lastValidDate);
      if (rawTglCell) lastValidDate = tgl;

      const penerimaan = this.parseNumber(r[idxTerima >= 0 ? idxTerima : 5]);
      const pengeluaran = this.parseNumber(r[idxKeluar >= 0 ? idxKeluar : 6]);
      const saldo = this.parseNumber(r[idxSaldo >= 0 ? idxSaldo : 7]);

      if (rawUraian) {
        lastValidUraian = rawUraian;
      }

      // Jika baris adalah kelanjutan teks uraian belanja dari baris atas (tanpa nominal baru)
      if (penerimaan === 0 && pengeluaran === 0) {
        if (rawUraian && parsed.length > 0 && !rawTglCell) {
          parsed[parsed.length - 1].uraian = `${parsed[parsed.length - 1].uraian} ${rawUraian}`.replace(/\s+/g, ' ').trim();
        }
        continue;
      }

      const effectiveUraian = rawUraian || lastValidUraian || '(Belanja BKU)';

      const verified = this.disentangleBkuColumns(
        r[idxKeg >= 0 ? idxKeg : 1],
        r[idxRek >= 0 ? idxRek : 2],
        r[idxBukti >= 0 ? idxBukti : 3],
        effectiveUraian
      );

      const candidate = {
        tanggal: tgl,
        kodeKegiatan: verified.kodeKegiatan,
        kodeRekening: verified.kodeRekening,
        noBukti: verified.noBukti,
        uraian: verified.uraian,
        penerimaan,
        pengeluaran,
        saldo
      };

      // Hanya masukkan jika merupakan BELANJA (pengeluaran > 0, ada Kode Rekening & No. Bukti BKU)
      if (this.isValidBelanjaBku(candidate)) {
        parsed.push(this.buildTransactionObject(candidate, parsed.length));
      }
    }
    return parsed;
  },

  /* ========================================================================
     HANDLER UNGGAH BKU
     ======================================================================== */
  handleBKUUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        this.showUploadStatus('Membaca seluruh belanja BKU (ber-No. Rekening & No. Bukti)...');
        const parsed = isPdf
          ? await this.parseBKUPdf(e.target.result)
          : this.parseBKUExcel(e.target.result);

        this.showUploadStatus(null);

        if (!parsed || parsed.length === 0) {
          alert(
            'Tidak ditemukan transaksi belanja BKU (yang memiliki Kode Rekening & No. Bukti BKU) pada file tersebut.\n\n' +
            'Catatan: Dana masuk (BBU) dan tarik/setor bank otomatis diabaikan.'
          );
          return;
        }

        const firstDate = parsed[0].tanggal;
        const detectedYear = /^\d{4}/.test(firstDate) ? firstDate.slice(0, 4) : this.state.activeYear;

        if (!this.state.years[detectedYear]) {
          this.state.years[detectedYear] = { transactions: [] };
        }

        const existingTxs = this.state.years[detectedYear].transactions;
        let finalTxs = parsed;

        if (existingTxs.length > 0) {
          const mergeChoice = confirm(
            `Sudah terdapat ${existingTxs.length} transaksi belanja BKU pada TA ${detectedYear}.\n\n` +
            `• Klik OK untuk MENGGABUNGKAN bulan baru ini dengan data yang sudah ada.\n` +
            `• Klik Cancel untuk MENGGANTI seluruh data TA ${detectedYear} dengan file ini.`
          );
          if (mergeChoice) {
            const existingSigCounts = new Map();
            existingTxs.forEach(t => {
              const sig = `${t.tanggal}|${t.noBukti}|${t.kodeKegiatan}|${t.kodeRekening}|${t.uraian}|${t.pengeluaran}`;
              existingSigCounts.set(sig, (existingSigCounts.get(sig) || 0) + 1);
            });

            const parsedSigSeen = new Map();
            const addedTxs = [];
            for (const t of parsed) {
              const sig = `${t.tanggal}|${t.noBukti}|${t.kodeKegiatan}|${t.kodeRekening}|${t.uraian}|${t.pengeluaran}`;
              const seenCount = (parsedSigSeen.get(sig) || 0) + 1;
              parsedSigSeen.set(sig, seenCount);
              if (seenCount > (existingSigCounts.get(sig) || 0)) {
                addedTxs.push(t);
              }
            }

            finalTxs = [...existingTxs, ...addedTxs].sort((a, b) => {
              const cmpDate = a.tanggal.localeCompare(b.tanggal);
              if (cmpDate !== 0) return cmpDate;
              return (a.rowOrder ?? 0) - (b.rowOrder ?? 0);
            });
          }
        }

        this.state.activeYear = detectedYear;
        this.state.years[detectedYear] = { transactions: finalTxs };
        this.saveState();
        this.syncYearDropdown();
        this.refreshAllViews();

        const totalKeluarAll = parsed.reduce((s, t) => s + (Number(t.pengeluaran) || 0), 0);
        alert(
          `Berhasil mengimpor ${parsed.length} transaksi belanja BKU untuk TA ${detectedYear}!\n` +
          `• Total Nominal Belanja Tercatat: ${TAX_UTILS.formatRupiah(totalKeluarAll)}\n` +
          `(Dana masuk & tarik/setor bank otomatis tidak diikutsertakan)`
        );
      } catch (err) {
        this.showUploadStatus(null);
        console.error(err);
        alert('Gagal membaca file BKU: ' + (err.message || 'Pastikan format file valid dan tidak terproteksi password.'));
      }
      event.target.value = '';
    };

    reader.readAsArrayBuffer(file);
  },

  loadSampleBKU() {
    const yr = this.state.activeYear;
    const samples = [
      {
        tanggal: `${yr}-01-23`,
        kodeKegiatan: '06.07.01.',
        kodeRekening: '5.1.02.02.01.0061',
        noBukti: 'BPU01',
        uraian: 'Belanja Jasa Listrik-Belanja Jasa Listrik',
        penerimaan: 0,
        pengeluaran: 150000,
        saldo: 21940000
      },
      {
        tanggal: `${yr}-02-23`,
        kodeKegiatan: '06.07.01.',
        kodeRekening: '5.1.02.02.01.0061',
        noBukti: 'BPU73',
        uraian: 'Belanja Jasa Listrik-Belanja Jasa Listrik',
        penerimaan: 0,
        pengeluaran: 155000,
        saldo: 21785000
      }
    ];

    const enriched = samples.map((s, idx) => this.buildTransactionObject(s, idx));
    this.state.years[yr] = { transactions: enriched };
    this.saveState();
    this.refreshAllViews();
  },

  clearYearTransactions() {
    if (confirm(`Hapus seluruh data belanja BKU pada Tahun Anggaran ${this.state.activeYear}?`)) {
      this.state.years[this.state.activeYear] = { transactions: [] };
      this.saveState();
      this.refreshAllViews();
    }
  },

  /* ========================================================================
     RENDER DASHBOARD & TABEL BKU
     ======================================================================== */
  updateDashboardStats() {
    const txs = this.getActiveYearData().transactions.filter(t => this.isValidBelanjaBku(t));
    const totalKeluar = txs.reduce((s, t) => s + (Number(t.pengeluaran) || 0), 0);
    const lastSaldo = txs.length > 0 ? (txs[txs.length - 1].saldo || 0) : 0;

    document.getElementById('stat-penerimaan').textContent = 'Diabaikan (Fokus Belanja)';
    document.getElementById('stat-pengeluaran').textContent = TAX_UTILS.formatRupiah(totalKeluar);
    document.getElementById('stat-saldo').textContent = lastSaldo > 0 ? TAX_UTILS.formatRupiah(lastSaldo) : '-';
    document.getElementById('stat-jumlah-tx').textContent = `${txs.length} Belanja BKU`;
  },

  getSigneeDisplayInfo(tx) {
    const customNama = (tx.customSigneeNama || '').trim();
    const customJabatan = (tx.customSigneeJabatan || '').trim();

    if (customNama) {
      return { nama: customNama, jabatan: customJabatan };
    }

    if (Array.isArray(tx.recipients) && tx.recipients.length > 0) {
      if (tx.recipients.length === 1) {
        return {
          nama: tx.recipients[0].nama || '',
          jabatan: tx.recipients[0].jabatan || 'Penerima'
        };
      }
      return {
        nama: `${tx.recipients[0].nama}, dkk (${tx.recipients.length} orang)`,
        jabatan: tx.recipients[0].jabatan || 'Para Penerima'
      };
    }

    if ((tx.namaTokoManual || '').trim() !== '') {
      const pimpinan = (tx.pimpinanTokoManual || '').trim();
      const toko = tx.namaTokoManual.trim();
      return {
        nama: (pimpinan && pimpinan !== '-') ? pimpinan : toko,
        jabatan: toko
      };
    }

    if (tx.vendorId) {
      const v = this.state.vendors.find(x => x.id === tx.vendorId);
      if (v) {
        return {
          nama: (v.pimpinan && v.pimpinan !== '-') ? v.pimpinan : v.nama,
          jabatan: v.nama
        };
      }
    }

    return { nama: '', jabatan: '' };
  },

  renderBKUTable() {
    const tbody = document.getElementById('bkuTableBody');
    const filtered = this.getFilteredBkuTransactions();

    const docNames = {
      '1': 'Kwitansi', '2': 'A2', '3': 'Nota', '4': 'BAST', '5': 'Invoice',
      '6': 'Honor', '7': 'SPPD', '8': 'Foto', '9': 'Upah', '10': 'Pajak'
    };

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">Belum ada data belanja BKU yang sesuai filter. Unggah file BKU ARKAS (.pdf atau .xlsx) untuk memulai.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((tx, idx) => {
      const badges = (tx.activeDocs || []).map(d =>
        `<span class="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded text-[10px] font-medium mr-1 mb-1">${docNames[d] || d}</span>`
      ).join('');

      const signee = this.getSigneeDisplayInfo(tx);
      const warnings = this.validateCompliance(tx);
      const complianceHtml = warnings.length === 0
        ? `<span class="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] font-semibold">✓ Siap Cetak</span>`
        : warnings.map(w => `<div class="text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[10px] mb-1">⚠ ${w}</div>`).join('');

      return `
        <tr class="hover:bg-slate-50 align-top">
          <td class="p-3 whitespace-nowrap">
            <div class="text-[10px] text-slate-400 font-semibold">#${idx + 1}</div>
            <div class="font-semibold text-slate-800">${TAX_UTILS.formatTanggalIndo(tx.tanggal)}</div>
            <div class="text-[11px] text-slate-700 font-mono">No. Bukti: <strong>${tx.noBukti}</strong></div>
          </td>
          <td class="p-3">
            <div class="text-[11px] font-mono text-emerald-700 font-semibold">No. Keg: ${tx.kodeKegiatan} • No. Rek: ${tx.kodeRekening}</div>
            <div class="text-slate-800 font-medium mt-0.5">${tx.uraian}</div>
            ${signee.nama ? `<div class="text-[11px] text-slate-600 mt-0.5">Penerima / Toko: <strong>${signee.nama}</strong>${signee.jabatan && signee.jabatan !== signee.nama ? ` (${signee.jabatan})` : ''}</div>` : ''}
          </td>
          <td class="p-3 text-right whitespace-nowrap">
            <div class="text-[10px] uppercase tracking-wider text-slate-400">Pengeluaran</div>
            <div class="font-bold text-slate-900">${TAX_UTILS.formatRupiah(tx.pengeluaran)}</div>
          </td>
          <td class="p-3 max-w-xs">${badges || '-'}</td>
          <td class="p-3 max-w-xs">${complianceHtml}</td>
          <td class="p-3 text-center whitespace-nowrap">
            <div class="flex items-center justify-center gap-1.5">
              <button onclick="APP.openTxModal('${tx.id}')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded font-semibold text-[11px]" title="Edit No. BKU, Rekening, Penerima/Toko, Pajak Daerah">Edit</button>
              <button onclick="APP.jumpToSPJ('${tx.id}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded font-semibold text-[11px]">Cetak SPJ</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  },

  /* ========================================================================
     PRATINJAU, CETAK & EKSPOR WORD 10 DOKUMEN SPJ
     ======================================================================== */
  populateSPJSelector() {
    const sel = document.getElementById('spjTransactionSelect');
    const prevVal = sel.value;
    const txs = this.getActiveYearData().transactions.filter(t => this.isValidBelanjaBku(t));

    sel.innerHTML = txs.map((t, idx) =>
      `<option value="${t.id}">[${idx + 1}] ${t.noBukti} | Keg: ${t.kodeKegiatan} | Rek: ${t.kodeRekening} — ${t.uraian.slice(0, 42)} (${TAX_UTILS.formatRupiah(t.pengeluaran)})</option>`
    ).join('');

    if (txs.length === 0) {
      sel.innerHTML = `<option value="">-- Belum ada transaksi pengeluaran --</option>`;
    } else if (prevVal && txs.some(t => t.id === prevVal)) {
      sel.value = prevVal;
    }
  },

  jumpToSPJ(txId) {
    this.switchTab('spj');
    document.getElementById('spjTransactionSelect').value = txId;
    document.getElementById('spjDocTypeSelect').value = 'ALL_ACTIVE';
    this.renderSPJPreview();
  },

  getTransactionRegionalTaxes(tx) {
    const list = Array.isArray(tx.regionalTaxes) ? tx.regionalTaxes : (Array.isArray(tx.customTaxes) ? tx.customTaxes : []);
    return list.filter(c => Number(c.nominal) > 0);
  },

  buildDocContext(tx, indexSeq) {
    const year = this.state.activeYear;
    const profile = this.state.profile;
    const rules = this.state.rules;
    const signee = this.getSigneeDisplayInfo(tx);

    let vendor = null;
    if ((tx.namaTokoManual || '').trim() !== '') {
      vendor = {
        id: 'manual',
        nama: tx.namaTokoManual.trim(),
        pimpinan: signee.nama || (tx.pimpinanTokoManual || '').trim() || '-',
        alamat: (tx.alamatTokoManual || '').trim() || '-',
        npwp: (tx.npwpTokoManual || '').trim(),
        statusPKP: tx.statusPkpManual || 'Non-PKP',
        isSiplah: false
      };
    } else if (tx.vendorId) {
      const baseV = this.state.vendors.find(v => v.id === tx.vendorId);
      if (baseV) {
        vendor = {
          ...baseV,
          pimpinan: signee.nama || baseV.pimpinan
        };
      }
    } else if (signee.nama) {
      vendor = {
        id: 'signee_custom',
        nama: signee.jabatan || signee.nama,
        pimpinan: signee.nama,
        alamat: '-',
        npwp: '',
        statusPKP: 'Non-PKP',
        isSiplah: false
      };
    }

    const padNo = String(indexSeq + 1).padStart(3, '0');
    const nomorNota = (profile.fmtNota || '027/{NO}/NP-BOSP/{TA}').replace('{NO}', padNo).replace('{TA}', year);
    const nomorBAST = (profile.fmtBast || '027/{NO}/BAST-BOSP/{TA}').replace('{NO}', padNo).replace('{TA}', year);
    const nomorSPPD = (profile.fmtSppd || '094/{NO}/SPPD-BOSP/{TA}').replace('{NO}', padNo).replace('{TA}', year);

    const hasNPWP = vendor ? Boolean(vendor.npwp && vendor.npwp.trim().length > 5) : true;
    const bruto = Number(tx.pengeluaran) || 0;
    const taxMode = tx.taxMode || (tx.taxScheme && tx.taxScheme !== 'BEBAS' ? 'AUTO' : 'BEBAS');

    const regionalTaxes = this.getTransactionRegionalTaxes(tx);
    const regionalTaxTotal = regionalTaxes.reduce((sum, c) => sum + (Number(c.nominal) || 0), 0);

    let tax = {
      bruto,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pb1: regionalTaxTotal,
      regionalTaxes,
      regionalTaxTotal,
      totalPajak: regionalTaxTotal,
      bersih: Math.max(0, bruto - regionalTaxTotal),
      keterangan: regionalTaxTotal > 0 ? 'Termasuk Pajak Daerah (input manual).' : 'Tidak dikenakan pemungutan/pemotongan pajak.'
    };

    if (taxMode === 'MANUAL') {
      const m = tx.manualTaxes || {};
      const ppn = Number(m.ppn) || 0;
      const pph21 = Number(m.pph21) || 0;
      const pph22 = Number(m.pph22) || 0;
      const pph23 = Number(m.pph23) || 0;
      const totalPajak = ppn + pph21 + pph22 + pph23 + regionalTaxTotal;
      tax = {
        bruto,
        ppn,
        pph21,
        pph22,
        pph23,
        pb1: regionalTaxTotal,
        regionalTaxes,
        regionalTaxTotal,
        totalPajak,
        bersih: Math.max(0, bruto - totalPajak),
        keterangan: totalPajak > 0 ? 'Pajak diinput manual sesuai bukti setor.' : 'Tidak dikenakan pajak.'
      };
    } else if (taxMode === 'AUTO') {
      const autoRes = TAX_UTILS.hitungPajakTransaksi(bruto, tx.taxScheme, { ...rules, tarifPB1: 0 }, hasNPWP);
      let pph21 = autoRes.pph21 || 0;
      if ((tx.category === 'HONOR' || tx.category === 'UPAH_JASA') && tx.recipients && tx.recipients.length > 0) {
        let pphTotal = 0;
        tx.recipients.forEach(r => {
          const b = (Number(r.vol) || 1) * (Number(r.tarif) || 0);
          pphTotal += Math.round(b * ((Number(r.pphRate) || 0) / 100));
        });
        pph21 = pphTotal;
      }
      const totalPajak = (autoRes.ppn || 0) + pph21 + (autoRes.pph22 || 0) + (autoRes.pph23 || 0) + regionalTaxTotal;
      tax = {
        bruto,
        ppn: autoRes.ppn || 0,
        pph21,
        pph22: autoRes.pph22 || 0,
        pph23: autoRes.pph23 || 0,
        pb1: regionalTaxTotal,
        regionalTaxes,
        regionalTaxTotal,
        totalPajak,
        bersih: Math.max(0, bruto - totalPajak),
        keterangan: autoRes.keterangan
      };
    }

    const items = (tx.items && tx.items.length > 0)
      ? tx.items
      : [{ nama: tx.uraian, vol: 1, satuan: 'Paket', harga: bruto }];

    return {
      year,
      profile,
      rules,
      vendor,
      signee,
      kodeKegiatan: tx.kodeKegiatan || '-',
      kodeRekening: tx.kodeRekening || '-',
      noBukti: tx.noBukti || '-',
      nomorNota,
      nomorBAST,
      nomorSPPD,
      tax,
      items
    };
  },

  applyUserOverridesToRenderedSPJ(canvas, tx, ctx) {
    const sheets = canvas.querySelectorAll('.spj-sheet');
    if (!sheets.length) return;

    const signeeNama = ctx.signee?.nama || '';

    sheets.forEach(sheet => {
      sheet.querySelectorAll('td, div, span, p').forEach(el => {
        if (el.children.length > 0) return;
        const txt = el.textContent.trim();

        if (signeeNama && /^\.{6,}$/.test(txt)) {
          el.textContent = signeeNama;
          el.style.fontWeight = 'bold';
          el.style.textDecoration = 'underline';
        }
        if (signeeNama && /^\(\s*\.{5,}\s*\)$/.test(txt)) {
          el.textContent = `(${signeeNama})`;
          el.style.fontWeight = 'bold';
        }
      });

      if (ctx.tax.regionalTaxTotal > 0 && !sheet.querySelector('.manual-regional-tax-note')) {
        const sheetTxt = sheet.textContent.toUpperCase();
        if (sheetTxt.includes('LEMBAR A2') || sheetTxt.includes('SURAT SETORAN') || sheetTxt.includes('BUKTI PEMUNGUTAN') || sheetTxt.includes('PAJAK')) {
          const noteDiv = document.createElement('div');
          noteDiv.className = 'manual-regional-tax-note';
          noteDiv.style.cssText = 'margin-top:8px; padding:6px 8px; border:1px solid #94a3b8; background:#f8fafc; font-size:9pt;';
          const detailList = ctx.tax.regionalTaxes
            .map(r => `${r.nama}: <strong>${TAX_UTILS.formatRupiah(r.nominal)}</strong>`)
            .join(' | ');
          noteDiv.innerHTML = `<strong>Rincian Pajak Daerah (Manual):</strong> ${detailList}`;
          const ttdGrid = sheet.querySelector('.ttd-grid');
          if (ttdGrid) {
            sheet.insertBefore(noteDiv, ttdGrid);
          } else {
            sheet.appendChild(noteDiv);
          }
        }
      }

      if (!sheet.querySelector('.arkas-ref-strip')) {
        const refStrip = document.createElement('div');
        refStrip.className = 'arkas-ref-strip';
        refStrip.style.cssText = 'font-size:8.5pt; color:#334155; border-bottom:1px dashed #94a3b8; padding-bottom:4px; margin-bottom:8px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;';
        refStrip.innerHTML = `
          <span><strong>No. Bukti BKU:</strong> ${tx.noBukti || '-'}</span>
          <span><strong>Kode Kegiatan:</strong> ${tx.kodeKegiatan || '-'}</span>
          <span><strong>Kode Rekening:</strong> ${tx.kodeRekening || '-'}</span>
        `;
        const kop = sheet.querySelector('.kop-surat');
        if (kop && kop.nextSibling) {
          sheet.insertBefore(refStrip, kop.nextSibling);
        } else {
          sheet.insertBefore(refStrip, sheet.firstChild);
        }
      }
    });
  },

  renderSPJPreview() {
    const canvas = document.getElementById('spjPreviewCanvas');
    const txId = document.getElementById('spjTransactionSelect').value;
    const docChoice = document.getElementById('spjDocTypeSelect').value;

    const belanjaTxs = this.getActiveYearData().transactions.filter(t => this.isValidBelanjaBku(t));
    const txIdx = belanjaTxs.findIndex(t => t.id === txId);

    if (txIdx === -1) {
      canvas.innerHTML = `<div class="bg-white p-12 rounded shadow text-center text-slate-400">Pilih transaksi pengeluaran pada menu di atas untuk melihat pratinjau dokumen SPJ.</div>`;
      return;
    }

    const tx = belanjaTxs[txIdx];
    const ctx = this.buildDocContext(tx, txIdx);
    const docsToRender = docChoice === 'ALL_ACTIVE' ? (tx.activeDocs || ['1', '2']) : [docChoice];

    const renderMap = {
      '1': () => SPJ_TEMPLATES.doc1_Kwitansi(tx, ctx),
      '2': () => SPJ_TEMPLATES.doc2_LembarA2(tx, ctx),
      '3': () => SPJ_TEMPLATES.doc3_NotaPesanan(tx, ctx),
      '4': () => SPJ_TEMPLATES.doc4_BAST(tx, ctx),
      '5': () => SPJ_TEMPLATES.doc5_Invoice(tx, ctx),
      '6': () => SPJ_TEMPLATES.doc6_TandaTerimaHonor(tx, ctx),
      '7': () => SPJ_TEMPLATES.doc7_SPPD(tx, ctx),
      '8': () => SPJ_TEMPLATES.doc8_Dokumentasi(tx, ctx),
      '9': () => SPJ_TEMPLATES.doc9_UpahJasa(tx, ctx),
      '10': () => SPJ_TEMPLATES.doc10_Pajak(tx, ctx)
    };

    canvas.innerHTML = docsToRender.map(d => (renderMap[d] ? renderMap[d]() : '')).join('');
    this.applyUserOverridesToRenderedSPJ(canvas, tx, ctx);
  },

  printSPJ() {
    const content = document.getElementById('spjPreviewCanvas').innerHTML;
    const printBox = document.getElementById('printOnlyContainer');
    printBox.innerHTML = content;
    window.print();
  },

  exportWordDoc() {
    const content = document.getElementById('spjPreviewCanvas').innerHTML;
    const txId = document.getElementById('spjTransactionSelect').value;
    const tx = this.getActiveYearData().transactions.find(t => t.id === txId);
    const safeBukti = (tx ? tx.noBukti : 'Dokumen').replace(/[\\\/:*?"<>|]/g, '-');
    const fileName = `SPJ_BOSP_${this.state.activeYear}_${safeBukti}.doc`;

    const wordHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office'
            xmlns:w='urn:schemas-microsoft-com:office:word'
            xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset="utf-8" />
        <title>Ekspor SPJ BOSP</title>
        <style>
          body { font-family: 'Times New Roman', serif; font-size: 11pt; }
          .spj-sheet { page-break-after: always; margin-bottom: 24pt; }
          .kop-surat { border-bottom: 3px double #000; padding-bottom: 6pt; margin-bottom: 12pt; text-align: center; }
          .kop-logo { width: 55pt; height: 55pt; float: left; }
          .instansi { font-size: 12pt; font-weight: bold; }
          .sekolah { font-size: 14pt; font-weight: bold; }
          .alamat { font-size: 9pt; font-style: italic; }
          table { width: 100%; border-collapse: collapse; margin: 8pt 0; }
          .spj-table th, .spj-table td { border: 1px solid #000; padding: 4pt 6pt; }
          .spj-table th { background-color: #f1f5f9; font-weight: bold; }
          .spj-form-table td { border: none; padding: 2pt 4pt; }
          .terbilang-box, .nominal-box { border: 1px solid #000; padding: 5pt 8pt; font-weight: bold; background-color: #f8fafc; }
          .meterai-box { border: 1px dashed #666; padding: 6pt; font-size: 8pt; text-align: center; width: 65pt; margin: 4pt auto; }
          .ttd-grid { width: 100%; display: table; margin-top: 20pt; }
          .ttd-col { display: table-cell; width: 50%; text-align: center; vertical-align: top; }
          .ttd-space { height: 48pt; }
          .foto-card img { width: 220pt; height: 150pt; }
        </style>
      </head>
      <body>${content}</body>
      </html>
    `;

    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  /* ========================================================================
     MODAL LENGKAPI RINCIAN TRANSAKSI
     ======================================================================== */
  openCurrentTxModal() {
    const txId = document.getElementById('spjTransactionSelect').value;
    if (txId) this.openTxModal(txId);
  },

  openTxModal(txId) {
    this.injectEnhancedModalSections();
    const tx = this.getActiveYearData().transactions.find(t => t.id === txId);
    if (!tx) return;
    this.currentEditingTxId = txId;

    document.getElementById('modalTxSubtitle').textContent = `No. Bukti: ${tx.noBukti} • No. Keg: ${tx.kodeKegiatan} • No. Rek: ${tx.kodeRekening}`;

    if (document.getElementById('modalBkuTanggal')) {
      document.getElementById('modalBkuTanggal').value = tx.tanggal || '';
      document.getElementById('modalBkuNoBukti').value = tx.noBukti || '';
      document.getElementById('modalBkuKodeKeg').value = tx.kodeKegiatan || '';
      document.getElementById('modalBkuKodeRek').value = tx.kodeRekening || '';
      document.getElementById('modalBkuUraian').value = tx.uraian || '';
      document.getElementById('modalBkuPengeluaran').value = tx.pengeluaran || 0;
    }

    const allDocs = [
      { id: '1', label: '1. Kwitansi' },
      { id: '2', label: '2. Lembar A2' },
      { id: '3', label: '3. Nota Pesanan' },
      { id: '4', label: '4. BAST' },
      { id: '5', label: '5. Invoice/Faktur' },
      { id: '6', label: '6. Tanda Terima Honor' },
      { id: '7', label: '7. Tanda Terima SPPD' },
      { id: '8', label: '8. Dokumentasi Foto' },
      { id: '9', label: '9. Tanda Terima Upah' },
      { id: '10', label: '10. Bukti Pajak' }
    ];
    document.getElementById('modalDocCheckboxes').innerHTML = allDocs.map(d => `
      <label class="flex items-center gap-1.5 bg-white p-2 rounded border border-slate-200 cursor-pointer">
        <input type="checkbox" name="modalDocChk" value="${d.id}" ${(tx.activeDocs || []).includes(d.id) ? 'checked' : ''} class="rounded text-emerald-600" />
        <span class="text-[11px] font-medium">${d.label}</span>
      </label>
    `).join('');

    const vSel = document.getElementById('modalVendorSelect');
    vSel.innerHTML = `<option value="">-- Input Toko / Penerima Secara Manual di Bawah --</option>` +
      this.state.vendors.map(v => `<option value="${v.id}">${v.nama} (${v.statusPKP})</option>`).join('');
    vSel.value = tx.vendorId || '';

    const rMasterSel = document.getElementById('modalMasterRecipientSelect');
    if (rMasterSel) {
      rMasterSel.innerHTML = `<option value="">-- Pilih dari Master Penerima Honor/Upah --</option>` +
        this.state.recipients.map(r => `<option value="${r.id}">${r.nama} — ${r.jabatan}</option>`).join('');
    }

    if (document.getElementById('modalStoreNama')) {
      document.getElementById('modalStoreNama').value = tx.namaTokoManual || '';
      document.getElementById('modalStorePimpinan').value = tx.pimpinanTokoManual || '';
      document.getElementById('modalStoreAlamat').value = tx.alamatTokoManual || '';
      document.getElementById('modalStoreNpwp').value = tx.npwpTokoManual || '';
      document.getElementById('modalStorePkp').value = tx.statusPkpManual || 'Non-PKP';
      document.getElementById('modalCustomSigneeNama').value = tx.customSigneeNama || '';
      document.getElementById('modalCustomSigneeJabatan').value = tx.customSigneeJabatan || '';
      this.syncSigneePlaceholder();
    }

    document.getElementById('modalTanggalPesan').value = tx.tanggalPesan || tx.tanggal;
    document.getElementById('modalNoInvoice').value = tx.noInvoice || '';
    document.getElementById('modalTaxScheme').value = tx.taxScheme || 'BEBAS';
    document.getElementById('modalBilling').value = tx.kodeBilling || '';
    document.getElementById('modalNTPN').value = tx.ntpn || '';

    if (document.getElementById('modalTaxMode')) {
      const mode = tx.taxMode || (tx.taxScheme && tx.taxScheme !== 'BEBAS' ? 'AUTO' : 'BEBAS');
      document.getElementById('modalTaxMode').value = mode;
      const m = tx.manualTaxes || { ppn: 0, pph21: 0, pph22: 0, pph23: 0 };
      document.getElementById('modalManualPPN').value = m.ppn || 0;
      document.getElementById('modalManualPPh21').value = m.pph21 || 0;
      document.getElementById('modalManualPPh22').value = m.pph22 || 0;
      document.getElementById('modalManualPPh23').value = m.pph23 || 0;
      this.toggleManualTaxInputs();
    }

    const regTaxBox = document.getElementById('modalRegionalTaxesContainer');
    if (regTaxBox) {
      regTaxBox.innerHTML = '';
      this.getTransactionRegionalTaxes(tx).forEach(rt => this.addRegionalTaxRow(rt));
    }

    const itemsBox = document.getElementById('modalItemsContainer');
    itemsBox.innerHTML = '';
    (tx.items || []).forEach(it => this.addModalItemRow(it));

    const recBox = document.getElementById('modalRecipientsContainer');
    recBox.innerHTML = '';
    (tx.recipients || []).forEach(r => this.addModalRecipientRow(r));

    const sppd = tx.sppd || {};
    document.getElementById('modalSppdNama').value = sppd.nama || '';
    document.getElementById('modalSppdTujuan').value = sppd.tujuan || '';
    document.getElementById('modalSppdLama').value = sppd.lama || 1;
    document.getElementById('modalSppdHarian').value = sppd.harian || 0;
    document.getElementById('modalSppdTransport').value = sppd.transport || 0;
    document.getElementById('modalSppdPenginapan').value = sppd.penginapan || 0;

    this.renderModalPhotos(tx.photos || []);

    const modal = document.getElementById('txDetailModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
  },

  closeTxModal() {
    const modal = document.getElementById('txDetailModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    this.currentEditingTxId = null;
  },

  addModalItemRow(item = { nama: '', vol: 1, satuan: 'Unit', harga: 0 }) {
    const box = document.getElementById('modalItemsContainer');
    const row = document.createElement('div');
    row.className = 'grid grid-cols-12 gap-2 items-center item-row';
    row.innerHTML = `
      <input type="text" placeholder="Nama Barang/Jasa" value="${item.nama}" class="col-span-5 border rounded px-2.5 py-1.5 it-nama" />
      <input type="number" placeholder="Vol" value="${item.vol}" class="col-span-2 border rounded px-2.5 py-1.5 it-vol" />
      <input type="text" placeholder="Satuan" value="${item.satuan}" class="col-span-2 border rounded px-2.5 py-1.5 it-satuan" />
      <input type="number" placeholder="Harga" value="${item.harga}" class="col-span-2 border rounded px-2.5 py-1.5 it-harga" />
      <button type="button" onclick="this.parentElement.remove()" class="col-span-1 text-rose-600 font-bold text-center">✕</button>
    `;
    box.appendChild(row);
  },

  addModalRecipientRow(rec = { nama: '', jabatan: '', vol: 1, satuan: 'JP', tarif: 0, pphRate: 0 }) {
    const box = document.getElementById('modalRecipientsContainer');
    const row = document.createElement('div');
    row.className = 'grid grid-cols-12 gap-2 items-center rec-row';
    row.innerHTML = `
      <input type="text" placeholder="Nama Penerima" value="${rec.nama}" class="col-span-3 border rounded px-2 py-1.5 rec-nama" />
      <input type="text" placeholder="Jabatan/Tugas" value="${rec.jabatan}" class="col-span-3 border rounded px-2 py-1.5 rec-jabatan" />
      <input type="number" placeholder="Vol" value="${rec.vol}" class="col-span-1 border rounded px-2 py-1.5 rec-vol" />
      <input type="text" placeholder="Sat" value="${rec.satuan}" class="col-span-1 border rounded px-2 py-1.5 rec-satuan" />
      <input type="number" placeholder="Tarif" value="${rec.tarif}" class="col-span-2 border rounded px-2 py-1.5 rec-tarif" />
      <input type="number" step="0.1" placeholder="PPh%" value="${rec.pphRate}" class="col-span-1 border rounded px-2 py-1.5 rec-pph" title="Tarif PPh 21 (%)" />
      <button type="button" onclick="this.parentElement.remove()" class="col-span-1 text-rose-600 font-bold text-center">✕</button>
    `;
    box.appendChild(row);
  },

  handleActivityPhotos(event) {
    const tx = this.getActiveYearData().transactions.find(t => t.id === this.currentEditingTxId);
    if (!tx) return;
    const files = Array.from(event.target.files).slice(0, 4);
    if (!tx.photos) tx.photos = [];

    files.forEach(file => {
      if (tx.photos.length >= 4) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 600;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.72);
          tx.photos.push({ dataUrl: compressed, caption: file.name.replace(/\.[^/.]+$/, '') });
          this.renderModalPhotos(tx.photos);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
    event.target.value = '';
  },

  renderModalPhotos(photos) {
    const box = document.getElementById('modalPhotosContainer');
    box.innerHTML = photos.map((p, idx) => `
      <div class="border rounded-lg p-2 bg-slate-50 space-y-1.5">
        <img src="${p.dataUrl}" class="w-full h-24 object-cover rounded" />
        <input type="text" value="${p.caption}" onchange="APP.updatePhotoCaption(${idx}, this.value)" class="w-full border rounded px-2 py-1 text-[11px]" placeholder="Keterangan foto..." />
        <button type="button" onclick="APP.removePhoto(${idx})" class="text-rose-600 text-[10px] underline">Hapus Foto</button>
      </div>
    `).join('');
  },

  updatePhotoCaption(idx, val) {
    const tx = this.getActiveYearData().transactions.find(t => t.id === this.currentEditingTxId);
    if (tx && tx.photos[idx]) tx.photos[idx].caption = val;
  },

  removePhoto(idx) {
    const tx = this.getActiveYearData().transactions.find(t => t.id === this.currentEditingTxId);
    if (tx) {
      tx.photos.splice(idx, 1);
      this.renderModalPhotos(tx.photos);
    }
  },

  saveTxModalDetails() {
    const tx = this.getActiveYearData().transactions.find(t => t.id === this.currentEditingTxId);
    if (!tx) return;

    if (document.getElementById('modalBkuTanggal')) {
      const oldPengeluaran = tx.pengeluaran;
      tx.tanggal = document.getElementById('modalBkuTanggal').value || tx.tanggal;
      tx.noBukti = document.getElementById('modalBkuNoBukti').value.trim() || tx.noBukti;
      tx.kodeKegiatan = document.getElementById('modalBkuKodeKeg').value.trim() || '-';
      tx.kodeRekening = document.getElementById('modalBkuKodeRek').value.trim() || '-';
      tx.uraian = document.getElementById('modalBkuUraian').value.trim() || tx.uraian;
      tx.pengeluaran = Number(document.getElementById('modalBkuPengeluaran').value) || 0;

      if (tx.items && tx.items.length === 1 && tx.items[0].harga === oldPengeluaran) {
        tx.items[0].harga = tx.pengeluaran;
        tx.items[0].nama = tx.uraian;
      }
    }

    tx.activeDocs = Array.from(document.querySelectorAll('input[name="modalDocChk"]:checked')).map(c => c.value);
    tx.vendorId = document.getElementById('modalVendorSelect').value;

    if (document.getElementById('modalStoreNama')) {
      tx.namaTokoManual = document.getElementById('modalStoreNama').value.trim();
      tx.pimpinanTokoManual = document.getElementById('modalStorePimpinan').value.trim();
      tx.alamatTokoManual = document.getElementById('modalStoreAlamat').value.trim();
      tx.npwpTokoManual = document.getElementById('modalStoreNpwp').value.trim();
      tx.statusPkpManual = document.getElementById('modalStorePkp').value;
      tx.customSigneeNama = document.getElementById('modalCustomSigneeNama').value.trim();
      tx.customSigneeJabatan = document.getElementById('modalCustomSigneeJabatan').value.trim();
    }

    tx.tanggalPesan = document.getElementById('modalTanggalPesan').value;
    tx.noInvoice = document.getElementById('modalNoInvoice').value;
    tx.taxScheme = document.getElementById('modalTaxScheme').value;
    tx.kodeBilling = document.getElementById('modalBilling').value;
    tx.ntpn = document.getElementById('modalNTPN').value;

    const regTaxRows = Array.from(document.querySelectorAll('#modalRegionalTaxesContainer .regional-tax-row'));
    tx.regionalTaxes = regTaxRows.map(r => ({
      nama: r.querySelector('.rtax-nama').value.trim() || 'Pajak Daerah',
      nominal: Number(r.querySelector('.rtax-nominal').value) || 0
    })).filter(c => c.nominal > 0);
    delete tx.customTaxes;

    if (document.getElementById('modalTaxMode')) {
      tx.taxMode = document.getElementById('modalTaxMode').value;
      tx.manualTaxes = {
        ppn: Number(document.getElementById('modalManualPPN').value) || 0,
        pph21: Number(document.getElementById('modalManualPPh21').value) || 0,
        pph22: Number(document.getElementById('modalManualPPh22').value) || 0,
        pph23: Number(document.getElementById('modalManualPPh23').value) || 0
      };
      const hasStateTax = tx.taxMode === 'MANUAL'
        ? Object.values(tx.manualTaxes).some(v => v > 0)
        : (tx.taxMode === 'AUTO' && tx.taxScheme !== 'BEBAS');
      const hasAnyTax = hasStateTax || tx.regionalTaxes.length > 0;

      if (hasAnyTax && !tx.activeDocs.includes('10')) {
        tx.activeDocs.push('10');
      } else if (!hasAnyTax) {
        tx.activeDocs = tx.activeDocs.filter(d => d !== '10');
      }
    }

    const itemRows = Array.from(document.querySelectorAll('#modalItemsContainer .item-row'));
    tx.items = itemRows.map(r => ({
      nama: r.querySelector('.it-nama').value,
      vol: Number(r.querySelector('.it-vol').value) || 1,
      satuan: r.querySelector('.it-satuan').value || 'Unit',
      harga: Number(r.querySelector('.it-harga').value) || 0
    })).filter(i => i.nama.trim() !== '');

    const recRows = Array.from(document.querySelectorAll('#modalRecipientsContainer .rec-row'));
    tx.recipients = recRows.map(r => ({
      nama: r.querySelector('.rec-nama').value,
      jabatan: r.querySelector('.rec-jabatan').value,
      vol: Number(r.querySelector('.rec-vol').value) || 1,
      satuan: r.querySelector('.rec-satuan').value || 'JP',
      tarif: Number(r.querySelector('.rec-tarif').value) || 0,
      pphRate: Number(r.querySelector('.rec-pph').value) || 0
    })).filter(r => r.nama.trim() !== '');

    tx.sppd = {
      nama: document.getElementById('modalSppdNama').value,
      tujuan: document.getElementById('modalSppdTujuan').value,
      lama: Number(document.getElementById('modalSppdLama').value) || 1,
      harian: Number(document.getElementById('modalSppdHarian').value) || 0,
      transport: Number(document.getElementById('modalSppdTransport').value) || 0,
      penginapan: Number(document.getElementById('modalSppdPenginapan').value) || 0
    };

    this.saveState();
    this.closeTxModal();
    this.refreshAllViews();
    this.renderSPJPreview();
  },

  /* ========================================================================
     MODUL PAJAK & REKAPITULASI
     ======================================================================== */
  runQuickTaxCalc() {
    const nominal = document.getElementById('calcNominal').value;
    const jenis = document.getElementById('calcJenis').value;
    const hasNPWP = document.getElementById('calcHasNPWP').checked;
    const res = TAX_UTILS.hitungPajakTransaksi(nominal, jenis, { ...this.state.rules, tarifPB1: 0 }, hasNPWP);
    const totalPajakNegara = (res.ppn || 0) + (res.pph21 || 0) + (res.pph22 || 0) + (res.pph23 || 0);
    const bersih = Math.max(0, res.bruto - totalPajakNegara);

    document.getElementById('quickTaxResult').innerHTML = `
      <div class="flex justify-between"><span>Nilai Bruto:</span><strong>${TAX_UTILS.formatRupiah(res.bruto)}</strong></div>
      <div class="flex justify-between text-slate-600"><span>PPN:</span><span>${TAX_UTILS.formatRupiah(res.ppn)}</span></div>
      <div class="flex justify-between text-slate-600"><span>PPh Pasal 21:</span><span>${TAX_UTILS.formatRupiah(res.pph21)}</span></div>
      <div class="flex justify-between text-slate-600"><span>PPh Pasal 22:</span><span>${TAX_UTILS.formatRupiah(res.pph22)}</span></div>
      <div class="flex justify-between text-slate-600"><span>PPh Pasal 23:</span><span>${TAX_UTILS.formatRupiah(res.pph23)}</span></div>
      <div class="border-t pt-1.5 flex justify-between text-rose-700 font-bold"><span>Total Pajak Negara:</span><span>${TAX_UTILS.formatRupiah(totalPajakNegara)}</span></div>
      <div class="flex justify-between text-emerald-700 font-bold"><span>Dibayarkan Bersih:</span><span>${TAX_UTILS.formatRupiah(bersih)}</span></div>
      <p class="text-[11px] text-slate-500 pt-1 italic">${res.keterangan} (Pajak Daerah diinput manual pada menu Edit Transaksi)</p>
    `;
  },

  renderTaxRecapTable() {
    const tbody = document.getElementById('taxRecapTableBody');
    const txs = this.getActiveYearData().transactions.filter(t => this.isValidBelanjaBku(t));

    if (txs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Belum ada transaksi pengeluaran untuk direkapitulasi pajaknya.</td></tr>`;
      return;
    }

    let totPPN = 0, totPPh = 0, totPajakDaerah = 0;

    const rowsHtml = txs.map((tx, idx) => {
      const ctx = this.buildDocContext(tx, idx);
      const t = ctx.tax;
      const pphGabungan = t.pph21 + t.pph22 + t.pph23;
      const pDaerah = t.regionalTaxTotal || 0;
      totPPN += t.ppn;
      totPPh += pphGabungan;
      totPajakDaerah += pDaerah;

      const regLabel = (t.regionalTaxes || []).length > 0
        ? `<div class="text-[10px] text-blue-700 mt-0.5">${t.regionalTaxes.map(c => `${c.nama}: ${TAX_UTILS.formatAngka(c.nominal)}`).join(', ')}</div>`
        : '';

      return `
        <tr class="hover:bg-slate-50">
          <td class="p-2.5 whitespace-nowrap">
            <div class="font-semibold">${TAX_UTILS.formatTanggalIndo(tx.tanggal)}</div>
            <div class="text-[10px] font-mono text-slate-500">${tx.noBukti}</div>
          </td>
          <td class="p-2.5">${tx.uraian}</td>
          <td class="p-2.5 text-right">${TAX_UTILS.formatAngka(t.ppn)}</td>
          <td class="p-2.5 text-right">${TAX_UTILS.formatAngka(pphGabungan)}</td>
          <td class="p-2.5 text-right">${TAX_UTILS.formatAngka(pDaerah)}${regLabel}</td>
          <td class="p-2.5 text-[11px]">
            ${t.totalPajak === 0
              ? '<span class="text-slate-400">Tidak Kena Pajak</span>'
              : `<div>Billing: <strong>${tx.kodeBilling || '-'}</strong></div><div>NTPN: <strong class="text-emerald-700">${tx.ntpn || 'Belum Setor'}</strong></div>`
            }
          </td>
        </tr>
      `;
    }).join('');

    tbody.innerHTML = rowsHtml + `
      <tr class="bg-slate-100 font-bold">
        <td colspan="2" class="p-2.5 text-right">TOTAL PAJAK TAHUN ANGGARAN ${this.state.activeYear}</td>
        <td class="p-2.5 text-right">${TAX_UTILS.formatRupiah(totPPN)}</td>
        <td class="p-2.5 text-right">${TAX_UTILS.formatRupiah(totPPh)}</td>
        <td class="p-2.5 text-right">${TAX_UTILS.formatRupiah(totPajakDaerah)}</td>
        <td class="p-2.5 text-emerald-800">Grand Total: ${TAX_UTILS.formatRupiah(totPPN + totPPh + totPajakDaerah)}</td>
      </tr>
    `;
  },

  printTaxRecap() {
    const profile = this.state.profile;
    const year = this.state.activeYear;
    const tableHtml = document.getElementById('taxRecapTableBody').parentElement.outerHTML;

    const sheet = `
      <div class="spj-sheet">
        ${SPJ_TEMPLATES.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:14px;">
          <div style="font-size:13pt; font-weight:bold; text-decoration:underline;">REKAPITULASI PEMUNGUTAN DAN PENYETORAN PAJAK DANA BOSP</div>
          <div style="font-size:10.5pt; font-weight:bold;">TAHUN ANGGARAN ${year}</div>
        </div>
        ${tableHtml.replace('class="w-full text-left border-collapse text-xs"', 'class="spj-table"')}
        ${SPJ_TEMPLATES.renderSignatureBlock(profile, TAX_UTILS.formatTanggalIndo(new Date().toISOString().slice(0, 10)), 'Bendahara Dana BOSP', profile.bendNama, profile.bendNip, false)}
      </div>
    `;
    document.getElementById('printOnlyContainer').innerHTML = sheet;
    window.print();
  },

  /* ========================================================================
     DATABASE MASTER PENYEDIA & PENERIMA
     ======================================================================== */
  renderMasterTables() {
    const vBody = document.getElementById('vendorTableBody');
    vBody.innerHTML = this.state.vendors.map((v, i) => `
      <tr>
        <td class="p-2"><strong>${v.nama}</strong><br/><span class="text-slate-500">${v.pimpinan} • ${v.alamat}</span></td>
        <td class="p-2 font-mono">${v.npwp || '-'}</td>
        <td class="p-2"><span class="px-2 py-0.5 rounded text-[10px] font-semibold ${v.statusPKP === 'PKP' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'}">${v.statusPKP}</span> ${v.isSiplah ? '<span class="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800">SIPLah</span>' : ''}</td>
        <td class="p-2 text-center"><button onclick="APP.deleteVendor(${i})" class="text-rose-600 font-bold">✕</button></td>
      </tr>
    `).join('');

    const rBody = document.getElementById('recipientTableBody');
    rBody.innerHTML = this.state.recipients.map((r, i) => `
      <tr>
        <td class="p-2"><strong>${r.nama}</strong></td>
        <td class="p-2">${r.jabatan}</td>
        <td class="p-2">${r.gol} • PPh ${r.defaultPph}%</td>
        <td class="p-2 text-center"><button onclick="APP.deleteRecipient(${i})" class="text-rose-600 font-bold">✕</button></td>
      </tr>
    `).join('');
  },

  addVendorPrompt() {
    const nama = prompt('Nama Toko / Penyedia:');
    if (!nama) return;
    const pimpinan = prompt('Nama Pemilik / Pimpinan:') || '-';
    const alamat = prompt('Alamat Toko:') || '-';
    const npwp = prompt('NPWP Toko (kosongkan jika tidak ada):') || '';
    const isPKP = confirm('Apakah toko ini berstatus PKP (Pengusaha Kena Pajak)? Klik OK jika PKP, Cancel jika Non-PKP.');
    const isSiplah = confirm('Apakah penyedia terdaftar di Mitra SIPLah?');

    this.state.vendors.push({
      id: 'v_' + Date.now(),
      nama,
      pimpinan,
      alamat,
      npwp,
      statusPKP: isPKP ? 'PKP' : 'Non-PKP',
      isSiplah
    });
    this.saveState();
    this.renderMasterTables();
  },

  deleteVendor(idx) {
    this.state.vendors.splice(idx, 1);
    this.saveState();
    this.renderMasterTables();
  },

  addRecipientPrompt() {
    const nama = prompt('Nama Lengkap Penerima Honor / Tukang:');
    if (!nama) return;
    const jabatan = prompt('Jabatan / Unsur (contoh: Narasumber / Tukang):') || '-';
    const gol = prompt('Golongan / Status (ASN Gol III / ASN Gol IV / Non-ASN):') || 'Non-ASN';
    const defaultPph = parseFloat(prompt('Tarif Potongan PPh 21 (%) — contoh: 0, 2.5, 5, atau 15:') || '0') || 0;

    this.state.recipients.push({
      id: 'r_' + Date.now(),
      nama,
      jabatan,
      gol,
      npwp: '',
      defaultPph
    });
    this.saveState();
    this.renderMasterTables();
  },

  deleteRecipient(idx) {
    this.state.recipients.splice(idx, 1);
    this.saveState();
    this.renderMasterTables();
  },

  /* ========================================================================
     PENGATURAN SEKOLAH, LOGO BASE64, ATURAN & BACKUP JSON
     ======================================================================== */
  loadSettingsToForm() {
    const p = this.state.profile;
    const r = this.state.rules;

    document.getElementById('set-dinas').value = p.dinas || '';
    document.getElementById('set-sekolah').value = p.namaSekolah || '';
    document.getElementById('set-npsn').value = p.npsn || '';
    document.getElementById('set-kodepos').value = p.kodePos || '';
    document.getElementById('set-alamat').value = p.alamat || '';
    document.getElementById('set-desa').value = p.desa || '';
    document.getElementById('set-kecamatan').value = p.kecamatan || '';
    document.getElementById('set-kabupaten').value = p.kabupaten || '';
    document.getElementById('set-provinsi').value = p.provinsi || '';
    document.getElementById('set-ks-nama').value = p.ksNama || '';
    document.getElementById('set-ks-nip').value = p.ksNip || '';
    document.getElementById('set-bend-nama').value = p.bendNama || '';
    document.getElementById('set-bend-nip').value = p.bendNip || '';
    document.getElementById('set-pemeriksa-nama').value = p.pemeriksaNama || '';
    document.getElementById('set-pemeriksa-nip').value = p.pemeriksaNip || '';
    document.getElementById('set-fmt-nota').value = p.fmtNota || '';
    document.getElementById('set-fmt-bast').value = p.fmtBast || '';
    document.getElementById('set-fmt-sppd').value = p.fmtSppd || '';

    if (p.logoBase64) {
      const img = document.getElementById('preview-logo');
      img.src = p.logoBase64;
      img.classList.remove('hidden');
    }

    document.getElementById('rule-meterai').value = r.batasMeterai;
    document.getElementById('rule-batas-pajak-barang').value = r.batasPajakBarang;
    document.getElementById('rule-batas-honor').value = r.batasHonor;
    document.getElementById('rule-ppn').value = r.tarifPPN;
    document.getElementById('rule-pph22').value = r.tarifPPh22;
    document.getElementById('rule-pph23').value = r.tarifPPh23;
  },

  handleLogoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.state.profile.logoBase64 = e.target.result;
      const img = document.getElementById('preview-logo');
      img.src = e.target.result;
      img.classList.remove('hidden');
      this.saveState();
    };
    reader.readAsDataURL(file);
  },

  removeLogo() {
    this.state.profile.logoBase64 = '';
    const img = document.getElementById('preview-logo');
    img.src = '';
    img.classList.add('hidden');
    this.saveState();
  },

  saveSettings(event) {
    event.preventDefault();
    const p = this.state.profile;
    p.dinas = document.getElementById('set-dinas').value;
    p.namaSekolah = document.getElementById('set-sekolah').value;
    p.npsn = document.getElementById('set-npsn').value;
    p.kodePos = document.getElementById('set-kodepos').value;
    p.alamat = document.getElementById('set-alamat').value;
    p.desa = document.getElementById('set-desa').value;
    p.kecamatan = document.getElementById('set-kecamatan').value;
    p.kabupaten = document.getElementById('set-kabupaten').value;
    p.provinsi = document.getElementById('set-provinsi').value;
    p.ksNama = document.getElementById('set-ks-nama').value;
    p.ksNip = document.getElementById('set-ks-nip').value;
    p.bendNama = document.getElementById('set-bend-nama').value;
    p.bendNip = document.getElementById('set-bend-nip').value;
    p.pemeriksaNama = document.getElementById('set-pemeriksa-nama').value;
    p.pemeriksaNip = document.getElementById('set-pemeriksa-nip').value;
    p.fmtNota = document.getElementById('set-fmt-nota').value;
    p.fmtBast = document.getElementById('set-fmt-bast').value;
    p.fmtSppd = document.getElementById('set-fmt-sppd').value;

    const r = this.state.rules;
    r.batasMeterai = Number(document.getElementById('rule-meterai').value) || 5000000;
    r.batasPajakBarang = Number(document.getElementById('rule-batas-pajak-barang').value) || 2000000;
    r.batasHonor = Number(document.getElementById('rule-batas-honor').value) || 300000;
    r.tarifPPN = Number(document.getElementById('rule-ppn').value) || 11;
    r.tarifPPh22 = Number(document.getElementById('rule-pph22').value) || 1.5;
    r.tarifPPh23 = Number(document.getElementById('rule-pph23').value) || 2;

    this.saveState();
    this.refreshAllViews();
    alert('Pengaturan Sekolah dan Parameter Regulasi berhasil disimpan!');
  },

  exportBackupJSON() {
    const yr = this.state.activeYear;
    const payload = {
      app: 'SI-SPJ-BOSP',
      exportedAt: new Date().toISOString(),
      year: yr,
      profile: this.state.profile,
      rules: this.state.rules,
      vendors: this.state.vendors,
      recipients: this.state.recipients,
      yearData: this.getActiveYearData()
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_SI_SPJ_BOSP_TA_${yr}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  importBackupJSON(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (parsed.app !== 'SI-SPJ-BOSP' || !parsed.yearData) {
          alert('Format file backup JSON tidak dikenali.');
          return;
        }
        const yr = String(parsed.year || this.state.activeYear);
        if (parsed.profile) this.state.profile = parsed.profile;
        if (parsed.rules) this.state.rules = parsed.rules;
        if (parsed.vendors) this.state.vendors = parsed.vendors;
        if (parsed.recipients) this.state.recipients = parsed.recipients;
        this.state.years[yr] = parsed.yearData;
        this.state.activeYear = yr;

        this.sanitizeExistingStoredTransactions();
        this.saveState();
        this.syncYearDropdown();
        this.loadSettingsToForm();
        this.renderMasterTables();
        this.refreshAllViews();
        alert(`Backup Tahun Anggaran ${yr} berhasil dipulihkan!`);
      } catch (err) {
        alert('Gagal membaca file JSON.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }
};

document.addEventListener('DOMContentLoaded', () => APP.init());
