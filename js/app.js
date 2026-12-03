/**
 * SI-SPJ BOSP — Core Engine: Multi-Year Storage, ARKAS PDF & Excel Parser, Rule Engine & Exporters
 */

const STORAGE_KEY = 'si_spj_bosp_v1';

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
    tarifPPh23: 2,
    tarifPB1: 10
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

  init() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        this.state = JSON.parse(saved);
      } catch (e) {
        this.state = structuredClone(DEFAULT_STATE);
      }
    } else {
      this.state = structuredClone(DEFAULT_STATE);
    }

    if (!this.state.years[this.state.activeYear]) {
      this.state.years[this.state.activeYear] = { transactions: [] };
    }

    this.syncYearDropdown();
    this.setPaperSize(this.state.paperSize || 'f4');
    this.loadSettingsToForm();
    this.renderMasterTables();
    this.refreshAllViews();
    this.runQuickTaxCalc();
  },

  saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  },

  getActiveYearData() {
    const yr = this.state.activeYear;
    if (!this.state.years[yr]) {
      this.state.years[yr] = { transactions: [] };
    }
    return this.state.years[yr];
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
    lucide.createIcons();
  },

  refreshAllViews() {
    this.updateDashboardStats();
    this.renderBKUTable();
    this.populateSPJSelector();
    this.renderTaxRecapTable();
    lucide.createIcons();
  },

  /* ========================================================================
     RULE ENGINE KLASIFIKASI TRANSAKSI BKU ARKAS
     ======================================================================== */
  classifyTransaction(tx) {
    const uraian = (tx.uraian || '').toLowerCase();
    const rek = (tx.kodeRekening || '').toLowerCase();
    const bukti = (tx.noBukti || '').toUpperCase();

    // 1. Mutasi Kas/Bank (Saldo Awal, Tarik Tunai, Pergeseran Uang, Bunga Bank)
    const isMutation =
      uraian.includes('tarik tunai') ||
      uraian.includes('setor tunai') ||
      uraian.includes('pergeseran uang') ||
      uraian.includes('saldo bank bulan') ||
      uraian.includes('saldo tunai bulan') ||
      uraian.includes('bunga bank') ||
      uraian.includes('pajak bunga');

    if (isMutation) {
      return { category: 'MUTASI', docs: [], taxScheme: 'BEBAS', isTaxRow: false, isMutation: true };
    }

    // 2. Penerimaan Dana BOSP (BBU)
    if ((tx.penerimaan > 0 && tx.pengeluaran === 0 && !uraian.includes('pph') && !uraian.includes('ppn')) || bukti.startsWith('BBU')) {
      return { category: 'PENERIMAAN', docs: [], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    // 3. Baris Pungut / Terima / Setor Pajak di BKU ARKAS
    const isTaxRow =
      uraian.includes('pungut pajak') ||
      uraian.includes('setor pajak') ||
      uraian.includes('terima pph') ||
      uraian.includes('setor pph') ||
      uraian.includes('terima ppn') ||
      uraian.includes('setor ppn') ||
      uraian.includes('pph pasal') ||
      rek.startsWith('2.1.01');

    if (isTaxRow) {
      return { category: 'PAJAK_BKU', docs: ['10'], taxScheme: 'BEBAS', isTaxRow: true, isMutation: false };
    }

    // 4. Langganan Daya & Jasa (Listrik, Air, Internet/Telepon)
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

    // 5. Perjalanan Dinas / SPPD
    if (rek.includes('5.1.02.04') || uraian.includes('sppd') || uraian.includes('perjalanan dinas') || uraian.includes('transport rapat')) {
      return { category: 'SPPD', docs: ['1', '2', '7'], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

    // 6. Honorarium Narasumber / Pelatih
    if (rek.includes('5.1.02.02.01.0003') || rek.includes('5.1.02.02.01.0029') || uraian.includes('honor') || uraian.includes('narasumber') || uraian.includes('pelatih') || uraian.includes('ekstrakurikuler')) {
      return { category: 'HONOR', docs: ['1', '2', '6', '8', '10'], taxScheme: 'HONOR_NON_ASN_NPWP', isTaxRow: false, isMutation: false };
    }

    // 7. Upah Jasa / Tukang Harian
    if (uraian.includes('upah') || uraian.includes('tukang') || uraian.includes('kebersihan') || uraian.includes('pengecatan') || uraian.includes('perbaikan ringan')) {
      return { category: 'UPAH_JASA', docs: ['1', '2', '3', '4', '8', '9', '10'], taxScheme: 'HONOR_NON_ASN_NON_NPWP', isTaxRow: false, isMutation: false };
    }

    // 8. Belanja Makanan dan Minuman
    if (rek.includes('5.1.02.01.01.0052') || rek.includes('5.1.02.01.01.0055') || uraian.includes('makan') || uraian.includes('minum') || uraian.includes('snack') || uraian.includes('konsumsi')) {
      return { category: 'MAKAN_MINUM', docs: ['1', '2', '3', '4', '5', '8', '10'], taxScheme: 'MAKAN_MINUM', isTaxRow: false, isMutation: false };
    }

    // 9. Belanja Modal (Peralatan, Mesin, Laptop, Buku, Aset)
    if (rek.startsWith('5.2') || uraian.includes('laptop') || uraian.includes('personal computer') || uraian.includes('printer') || uraian.includes('buku') || uraian.includes('lemari') || uraian.includes('meja')) {
      return { category: 'MODAL', docs: ['1', '2', '3', '4', '5', '8', '10'], taxScheme: 'BARANG_SIPLAH', isTaxRow: false, isMutation: false };
    }

    // 10. Default Belanja Barang / ATK / Operasional
    return {
      category: 'BARANG',
      docs: ['1', '2', '3', '4', '5', '10'],
      taxScheme: tx.pengeluaran > this.state.rules.batasPajakBarang ? 'BARANG_NON_SIPLAH_NON_PKP' : 'BEBAS',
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
    if ((tx.category === 'BARANG' || tx.category === 'MODAL') && tx.pengeluaran > Number(rules.batasPajakBarang)) {
      const v = this.state.vendors.find(x => x.id === tx.vendorId);
      if (!v || !v.isSiplah) {
        warnings.push(`Nominal > ${TAX_UTILS.formatRupiah(rules.batasPajakBarang)}: Pastikan transaksi melalui SIPLah / cek pajak`);
      }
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
  normalizeDate(raw) {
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
    return `${this.state.activeYear}-01-15`;
  },

  parseNumber(val) {
    if (typeof val === 'number') return Math.round(val);
    if (!val) return 0;
    let str = String(val).replace(/Rp\.?\s*/gi, '').trim();
    if (!str || str === '-') return 0;

    if (/^[0-9.,]+$/.test(str)) {
      str = str.replace(/[.,]00$/, '');
      const digitsOnly = str.replace(/[.,]/g, '');
      const num = parseInt(digitsOnly, 10);
      return isNaN(num) ? 0 : num;
    }

    const fallback = parseFloat(str.replace(/[^0-9-]/g, ''));
    return isNaN(fallback) ? 0 : Math.round(fallback);
  },

  buildTransactionObject(rawObj, seqIndex) {
    const baseTx = {
      id: 'tx_' + Date.now() + '_' + seqIndex,
      tanggal: rawObj.tanggal,
      tanggalPesan: rawObj.tanggal,
      kodeKegiatan: rawObj.kodeKegiatan || '-',
      kodeRekening: rawObj.kodeRekening || '-',
      noBukti: rawObj.noBukti || '-',
      uraian: rawObj.uraian,
      penerimaan: rawObj.penerimaan || 0,
      pengeluaran: rawObj.pengeluaran || 0,
      saldo: rawObj.saldo || 0,
      vendorId: this.state.vendors[0]?.id || '',
      noInvoice: '',
      kodeBilling: '',
      ntpn: '',
      items: [{ nama: rawObj.uraian, vol: 1, satuan: 'Paket', harga: rawObj.pengeluaran || 0 }],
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
    baseTx.taxScheme = cls.taxScheme;
    baseTx.isTaxRow = cls.isTaxRow;
    baseTx.isMutation = cls.isMutation;

    if (cls.category === 'DAYA_JASA') {
      baseTx.vendorId = this.state.vendors.find(v => v.id === 'v1')?.id || baseTx.vendorId;
    } else if (cls.category === 'MAKAN_MINUM') {
      baseTx.vendorId = this.state.vendors.find(v => v.id === 'v3')?.id || baseTx.vendorId;
    } else if (cls.category === 'BARANG') {
      baseTx.vendorId = this.state.vendors.find(v => v.id === 'v2')?.id || baseTx.vendorId;
    } else if (cls.category === 'MODAL') {
      baseTx.vendorId = this.state.vendors.find(v => v.id === 'v4')?.id || baseTx.vendorId;
    }

    return baseTx;
  },

  /* ========================================================================
     EKSTRAKSI PROFIL SEKOLAH & PEJABAT OTOMATIS DARI PDF BKU ARKAS
     ======================================================================== */
  extractMetadataFromBKUPdf(allVisualLines) {
    const p = this.state.profile;
    let updated = false;

    for (let i = 0; i < allVisualLines.length; i++) {
      const lineText = allVisualLines[i].items.map(it => it.text).join(' ').replace(/\s+/g, ' ').trim();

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
    }

    const fullDocText = allVisualLines.map(l => l.items.map(it => it.text).join(' ')).join('\n');
    const nipMatches = [...fullDocText.matchAll(/[NΝ][IΙ]P\.?\s*([0-9\s]{18,22})/g)];
    if (nipMatches.length >= 2) {
      p.ksNip = nipMatches[0][1].replace(/\s+/g, '');
      p.bendNip = nipMatches[1][1].replace(/\s+/g, '');
      updated = true;
    }

    for (let i = 1; i < allVisualLines.length; i++) {
      const curr = allVisualLines[i].items.map(it => it.text).join(' ').trim();
      if (/^[NΝ][IΙ]P\.?\s*[0-9]/i.test(curr)) {
        const prevItems = allVisualLines[i - 1].items;
        const currX = allVisualLines[i].items[0].x;
        const closestName = prevItems
          .filter(it => Math.abs(it.x - currX) < 90)
          .map(it => it.text)
          .join(' ')
          .trim();

        if (closestName && !closestName.toLowerCase().includes('kepala') && !closestName.toLowerCase().includes('bendahara')) {
          if (currX < 380) p.ksNama = closestName;
          else p.bendNama = closestName;
          updated = true;
        }
      }
    }

    if (updated) {
      this.loadSettingsToForm();
    }
  },

  /* ========================================================================
     PARSER FALLBACK BERBASIS BARIS TEKS (JIKA KOORDINAT KOLOM BERGESER)
     ======================================================================== */
  parseBKUTextLinesFallback(allVisualLines) {
    const rawLines = allVisualLines.map(l => l.items.map(it => it.text).join(' ').replace(/\s+/g, ' ').trim());
    const dateStartRegex = /^(\d{2}[-\/]\d{2}[-\/]\d{4})\b\s*(.*)$/;
    const txRows = [];
    let current = null;

    for (const line of rawLines) {
      const low = line.toLowerCase();
      if (
        /^1\s+2\s+3\s+4\s+5\s+6\s+7\s+8$/.test(line) ||
        low.includes('buku kas umum') ||
        (low.includes('tanggal') && (low.includes('urajan') || low.includes('uraian'))) ||
        low.startsWith('kode kegiatan') ||
        low.startsWith('jumlah') ||
        low.startsWith('pada hari ini') ||
        low.startsWith('saldo buku kas') ||
        low.startsWith('terdiri dari') ||
        low.startsWith('saldo bank') ||
        low.startsWith('saldo kas tunai') ||
        low.includes('menyetujui') ||
        low.includes('kepala sekolah') ||
        low.includes('bendahara') ||
        /^[nν][iι]p\./i.test(line) ||
        low.startsWith('halaman ') ||
        low.includes('-npsn:')
      ) {
        if (low.startsWith('jumlah') || low.startsWith('pada hari ini')) {
          if (current) { txRows.push(current); current = null; }
        }
        continue;
      }

      const m = line.match(dateStartRegex);
      if (m) {
        if (current) txRows.push(current);

        const tglStr = m[1];
        let rest = m[2].trim();

        // Ekstrak 3 angka terakhir di ujung baris: PENERIMAAN PENGELUARAN SALDO
        const numsMatch = rest.match(/([0-9.,]+)\s+([0-9.,]+)\s+([0-9.,]+)\s*$/);
        let pTerima = 0, pKeluar = 0, pSaldo = 0;
        if (numsMatch) {
          pTerima = this.parseNumber(numsMatch[1]);
          pKeluar = this.parseNumber(numsMatch[2]);
          pSaldo = this.parseNumber(numsMatch[3]);
          rest = rest.slice(0, numsMatch.index).trim();
        }

        // Ekstrak Kode Kegiatan (misal 06.07.05.), Kode Rekening (misal 5.1.02.02.01.00), No Bukti (BPU05/BBU01)
        let kodeKegiatan = '-', kodeRekening = '-', noBukti = '-';
        const kegMatch = rest.match(/^(\d{2}\.\d{2}\.\d{2}\.?)\s*(.*)$/);
        if (kegMatch) {
          kodeKegiatan = kegMatch[1];
          rest = kegMatch[2].trim();
        }

        const rekMatch = rest.match(/^(\d(?:\.\d{1,2}){3,6})\s*(.*)$/);
        if (rekMatch) {
          kodeRekening = rekMatch[1];
          rest = rekMatch[2].trim();
        }

        const buktiMatch = rest.match(/^([A-Z]{2,4}\d{1,5})\b\s*(.*)$/);
        if (buktiMatch) {
          noBukti = buktiMatch[1];
          rest = buktiMatch[2].trim();
        }

        current = {
          tanggal: this.normalizeDate(tglStr),
          kodeKegiatan,
          kodeRekening,
          noBukti,
          uraian: rest,
          penerimaan: pTerima,
          pengeluaran: pKeluar,
          saldo: pSaldo
        };
      } else if (current) {
        // Jika baris lanjutan hanya berisi 2 digit sambungan kode rekening (contoh: "63" atau "02" atau "29")
        if (/^\d{2}$/.test(line) && current.kodeRekening !== '-') {
          current.kodeRekening += line;
        } else {
          current.uraian += ' ' + line;
        }
      }
    }

    if (current) txRows.push(current);
    return txRows;
  },

  /* ========================================================================
     PARSER BKU ARKAS FORMAT PDF (KOORDINAT VIEWPORT + FALLBACK TEKS)
     ======================================================================== */
  async parseBKUPdf(arrayBuffer) {
    if (!window.pdfjsLib) {
      throw new Error('Pustaka PDF.js belum termuat. Periksa koneksi internet Anda.');
    }

    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const allVisualLines = [];
    let pageWidth = 842;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      pageWidth = viewport.width;
      const textContent = await page.getTextContent();

      const linesMap = [];
      for (const item of textContent.items) {
        const text = item.str.trim();
        if (!text) continue;

        const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);

        let line = linesMap.find(l => Math.abs(l.vy - vy) <= 4.5);
        if (!line) {
          line = { page: pageNum, vy, items: [] };
          linesMap.push(line);
        }
        line.items.push({ x: vx, y: vy, text });
      }

      linesMap.sort((a, b) => a.vy - b.vy);
      linesMap.forEach(l => l.items.sort((a, b) => a.x - b.x));
      allVisualLines.push(...linesMap);
    }

    // Otomatis isi profil sekolah & pejabat dari PDF ARKAS
    this.extractMetadataFromBKUPdf(allVisualLines);

    // Deteksi posisi X kolom dari header tabel BKU ARKAS
    let colBounds = null;
    for (const line of allVisualLines) {
      const joined = line.items.map(i => i.text.toLowerCase()).join(' ');
      if (joined.includes('tanggal') && (joined.includes('urajan') || joined.includes('uraian') || joined.includes('penerimaan') || joined.includes('bukti'))) {
        const findX = (kws) => {
          const found = line.items.find(i => kws.some(kw => i.text.toLowerCase().includes(kw)));
          return found ? found.x : null;
        };
        const xKeg = findX(['kegiatan']) ?? (pageWidth * 0.12);
        const xRek = findX(['rekening']) ?? (pageWidth * 0.21);
        const xBukti = findX(['bukti']) ?? (pageWidth * 0.32);
        const xUraian = findX(['urajan', 'uraian']) ?? (pageWidth * 0.40);
        const xTerima = findX(['penerimaan']) ?? (pageWidth * 0.65);
        const xKeluar = findX(['pengeluaran']) ?? (pageWidth * 0.77);
        const xSaldo = findX(['saldo']) ?? (pageWidth * 0.88);

        colBounds = {
          kegStart: xKeg - 6,
          rekStart: xRek - 6,
          buktiStart: xBukti - 6,
          uraianStart: xUraian - 10,
          terimaStart: xTerima - 22,
          keluarStart: xKeluar - 22,
          saldoStart: xSaldo - 22
        };
        break;
      }
    }

    if (!colBounds) {
      colBounds = {
        kegStart: pageWidth * 0.115,
        rekStart: pageWidth * 0.205,
        buktiStart: pageWidth * 0.315,
        uraianStart: pageWidth * 0.395,
        terimaStart: pageWidth * 0.645,
        keluarStart: pageWidth * 0.765,
        saldoStart: pageWidth * 0.880
      };
    }

    // Tidak memakai '$' agar tetap terbaca meski tanggal & kolom berikutnya menyatu dalam 1 token
    const dateStartRegex = /^(\d{2}[-\/]\d{2}[-\/]\d{4})\b\s*(.*)$/;
    let txRows = [];
    let currentTx = null;

    for (const line of allVisualLines) {
      const fullText = line.items.map(i => i.text).join(' ').replace(/\s+/g, ' ').trim();
      const lowerText = fullText.toLowerCase();

      if (
        /^1\s+2\s+3\s+4\s+5\s+6\s+7\s+8$/.test(fullText) ||
        lowerText.includes('buku kas umum') ||
        (lowerText.includes('tanggal') && (lowerText.includes('urajan') || lowerText.includes('uraian'))) ||
        lowerText.startsWith('kode kegiatan') ||
        lowerText.startsWith('jumlah') ||
        lowerText.startsWith('pada hari ini') ||
        lowerText.startsWith('saldo buku kas') ||
        lowerText.startsWith('terdiri dari') ||
        lowerText.startsWith('saldo bank') ||
        lowerText.startsWith('saldo kas tunai') ||
        lowerText.includes('menyetujui') ||
        lowerText.includes('kepala sekolah') ||
        lowerText.includes('bendahara') ||
        /^[nν][iι]p\./i.test(fullText) ||
        lowerText.startsWith('halaman ') ||
        lowerText.includes('-npsn:')
      ) {
        if (lowerText.startsWith('jumlah') || lowerText.startsWith('pada hari ini')) {
          if (currentTx) {
            txRows.push(currentTx);
            currentTx = null;
          }
        }
        continue;
      }

      const dateItem = line.items.find(it => it.x < (pageWidth * 0.25) && dateStartRegex.test(it.text.trim()));

      if (dateItem) {
        if (currentTx) txRows.push(currentTx);

        const dm = dateItem.text.trim().match(dateStartRegex);
        const extractedDate = dm[1];
        const trailingInDateItem = dm[2] ? dm[2].trim() : '';

        const cols = { keg: trailingInDateItem, rek: '', bukti: '', uraian: '', terima: '', keluar: '', saldo: '' };
        for (const it of line.items) {
          if (it === dateItem) continue;
          if (it.x < colBounds.rekStart) cols.keg += it.text;
          else if (it.x < colBounds.buktiStart) cols.rek += it.text;
          else if (it.x < colBounds.uraianStart) cols.bukti += it.text;
          else if (it.x < colBounds.terimaStart) cols.uraian += ' ' + it.text;
          else if (it.x < colBounds.keluarStart) cols.terima += ' ' + it.text;
          else if (it.x < colBounds.saldoStart) cols.keluar += ' ' + it.text;
          else cols.saldo += ' ' + it.text;
        }

        let pTerima = this.parseNumber(cols.terima);
        let pKeluar = this.parseNumber(cols.keluar);
        let pSaldo = this.parseNumber(cols.saldo);

        if (pTerima === 0 && pKeluar === 0 && pSaldo === 0) {
          const rightNums = line.items
            .filter(it => it !== dateItem && it.x > (pageWidth * 0.50) && /^[0-9.,]+$/.test(it.text.trim()))
            .map(it => this.parseNumber(it.text));
          if (rightNums.length >= 3) {
            pTerima = rightNums[rightNums.length - 3];
            pKeluar = rightNums[rightNums.length - 2];
            pSaldo = rightNums[rightNums.length - 1];
          }
        }

        currentTx = {
          tanggal: this.normalizeDate(extractedDate),
          kodeKegiatan: cols.keg.trim() || '-',
          kodeRekening: cols.rek.trim() || '-',
          noBukti: cols.bukti.trim() || '-',
          uraian: cols.uraian.trim(),
          penerimaan: pTerima,
          pengeluaran: pKeluar,
          saldo: pSaldo
        };
      } else if (currentTx) {
        for (const it of line.items) {
          if (it.x >= colBounds.kegStart && it.x < colBounds.rekStart) {
            currentTx.kodeKegiatan = (currentTx.kodeKegiatan === '-' ? '' : currentTx.kodeKegiatan) + it.text;
          } else if (it.x >= colBounds.rekStart && it.x < colBounds.buktiStart) {
            currentTx.kodeRekening = (currentTx.kodeRekening === '-' ? '' : currentTx.kodeRekening) + it.text;
          } else if (it.x >= colBounds.buktiStart && it.x < colBounds.uraianStart) {
            currentTx.noBukti = (currentTx.noBukti === '-' ? '' : currentTx.noBukti) + it.text;
          } else if (it.x >= colBounds.uraianStart && it.x < colBounds.terimaStart) {
            currentTx.uraian += ' ' + it.text;
          } else if (it.x >= colBounds.terimaStart && it.x < colBounds.keluarStart && currentTx.penerimaan === 0) {
            currentTx.penerimaan = this.parseNumber(it.text);
          } else if (it.x >= colBounds.keluarStart && it.x < colBounds.saldoStart && currentTx.pengeluaran === 0) {
            currentTx.pengeluaran = this.parseNumber(it.text);
          } else if (it.x >= colBounds.saldoStart && currentTx.saldo === 0) {
            currentTx.saldo = this.parseNumber(it.text);
          }
        }
      }
    }

    if (currentTx) txRows.push(currentTx);

    let validRows = txRows.filter(r => r.uraian && (r.penerimaan > 0 || r.pengeluaran > 0));

    // Jika parser koordinat menghasilkan 0 baris, otomatis jalankan parser teks ARKAS
    if (validRows.length === 0) {
      const fallbackRows = this.parseBKUTextLinesFallback(allVisualLines);
      validRows = fallbackRows.filter(r => r.uraian && (r.penerimaan > 0 || r.pengeluaran > 0));
    }

    return validRows.map((r, idx) => this.buildTransactionObject({
      ...r,
      uraian: r.uraian.replace(/\s+/g, ' ').trim()
    }, idx));
  },

  /* ========================================================================
     PARSER BKU ARKAS FORMAT EXCEL / CSV (SHEETJS)
     ======================================================================== */
  parseBKUExcel(arrayBuffer) {
    const data = new Uint8Array(arrayBuffer);
    const workbook = XLSX.read(data, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    let headerIdx = rows.findIndex(r =>
      r.some(cell => String(cell).toLowerCase().includes('tanggal')) &&
      r.some(cell => String(cell).toLowerCase().includes('uraian') || String(cell).toLowerCase().includes('urajan'))
    );
    if (headerIdx === -1) headerIdx = 0;

    const headers = rows[headerIdx].map(h => String(h).toLowerCase().trim());
    const idxTgl = headers.findIndex(h => h.includes('tanggal'));
    const idxKeg = headers.findIndex(h => h.includes('kegiatan'));
    const idxRek = headers.findIndex(h => h.includes('rekening'));
    const idxBukti = headers.findIndex(h => h.includes('bukti'));
    const idxUraian = headers.findIndex(h => h.includes('uraian') || h.includes('urajan'));
    const idxTerima = headers.findIndex(h => h.includes('penerimaan') || h.includes('debet'));
    const idxKeluar = headers.findIndex(h => h.includes('pengeluaran') || h.includes('kredit'));
    const idxSaldo = headers.findIndex(h => h.includes('saldo'));

    const parsed = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const uraian = String(r[idxUraian >= 0 ? idxUraian : 4] || '').trim();
      if (!uraian || uraian.toLowerCase().startsWith('jumlah') || uraian.toLowerCase().startsWith('saldo awal')) continue;

      const tgl = this.normalizeDate(r[idxTgl >= 0 ? idxTgl : 0]);
      const penerimaan = this.parseNumber(r[idxTerima >= 0 ? idxTerima : 5]);
      const pengeluaran = this.parseNumber(r[idxKeluar >= 0 ? idxKeluar : 6]);
      const saldo = this.parseNumber(r[idxSaldo >= 0 ? idxSaldo : 7]);

      if (penerimaan === 0 && pengeluaran === 0) continue;

      parsed.push(this.buildTransactionObject({
        tanggal: tgl,
        kodeKegiatan: String(r[idxKeg >= 0 ? idxKeg : 1] || '-').trim(),
        kodeRekening: String(r[idxRek >= 0 ? idxRek : 2] || '-').trim(),
        noBukti: String(r[idxBukti >= 0 ? idxBukti : 3] || '-').trim(),
        uraian,
        penerimaan,
        pengeluaran,
        saldo
      }, parsed.length));
    }
    return parsed;
  },

  /* ========================================================================
     HANDLER UNGGAH BKU (MENDUKUNG GABUNG BULAN BERIKUTNYA TANPA MENIMPA)
     ======================================================================== */
  handleBKUUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const parsed = isPdf
          ? await this.parseBKUPdf(e.target.result)
          : this.parseBKUExcel(e.target.result);

        if (!parsed || parsed.length === 0) {
          alert(
            'Tidak ditemukan baris transaksi BKU yang valid pada file tersebut.\n\n' +
            'Pastikan file PDF bukan hasil scan kamera/gambar dan diunduh langsung dari menu Penatausahaan > Cetak > BKU pada aplikasi ARKAS.'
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
            `Sudah terdapat ${existingTxs.length} baris BKU pada TA ${detectedYear}.\n\n` +
            `• Klik OK untuk MENGGABUNGKAN bulan baru ini dengan data yang sudah ada.\n` +
            `• Klik Cancel untuk MENGGANTI seluruh data TA ${detectedYear} dengan file ini.`
          );
          if (mergeChoice) {
            const map = new Map();
            existingTxs.forEach(t => map.set(`${t.tanggal}|${t.noBukti}|${t.uraian}`, t));
            parsed.forEach(t => {
              const key = `${t.tanggal}|${t.noBukti}|${t.uraian}`;
              if (!map.has(key)) map.set(key, t);
            });
            finalTxs = Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
          }
        }

        this.state.activeYear = detectedYear;
        this.state.years[detectedYear] = { transactions: finalTxs };
        this.saveState();
        this.syncYearDropdown();
        this.refreshAllViews();

        const belanjaCount = parsed.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation).length;
        alert(`Berhasil mengimpor ${parsed.length} baris BKU (${belanjaCount} transaksi belanja wajib SPJ) untuk Tahun Anggaran ${detectedYear}!`);
      } catch (err) {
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
        id: `sample_${yr}_1`,
        tanggal: `${yr}-01-20`,
        tanggalPesan: `${yr}-01-20`,
        kodeKegiatan: '-',
        kodeRekening: '-',
        noBukti: 'BBU01',
        uraian: `Terima Dana BOSP Tahap 1 ${yr}`,
        penerimaan: 22090000,
        pengeluaran: 0,
        saldo: 22090000
      },
      {
        id: `sample_${yr}_2`,
        tanggal: `${yr}-01-23`,
        tanggalPesan: `${yr}-01-23`,
        kodeKegiatan: '06.07.01.',
        kodeRekening: '5.1.02.02.01.0061',
        noBukti: 'BPU01',
        uraian: 'Belanja Jasa Listrik-Belanja Jasa Listrik',
        penerimaan: 0,
        pengeluaran: 150000,
        saldo: 21940000,
        vendorId: 'v1',
        noInvoice: `PLN/${yr}/01`,
        items: [{ nama: 'Pembayaran Tagihan Listrik Bulan Januari', vol: 1, satuan: 'Bulan', harga: 150000 }]
      },
      {
        id: `sample_${yr}_3`,
        tanggal: `${yr}-02-25`,
        tanggalPesan: `${yr}-02-20`,
        kodeKegiatan: '05.09.02.',
        kodeRekening: '5.2.02.10.01.0002',
        noBukti: 'BPU12',
        uraian: 'Personal Computer-Laptop',
        penerimaan: 0,
        pengeluaran: 8500000,
        saldo: 11952350,
        vendorId: 'v4',
        noInvoice: `SIPLAH/${yr}/012`,
        items: [{ nama: 'Laptop Operasional Sekolah', vol: 1, satuan: 'Unit', harga: 8500000 }]
      },
      {
        id: `sample_${yr}_4`,
        tanggal: `${yr}-02-28`,
        tanggalPesan: `${yr}-02-28`,
        kodeKegiatan: '03.03.07.',
        kodeRekening: '5.1.02.02.01.0029',
        noBukti: 'BPU09',
        uraian: 'Honorarium Tenaga Ahli/Narasumber atau Pembahas, Moderator, Pembawa Acara, dan Panitia-Mengajar teori/praktek - WI/ Pengajar / Tutor',
        penerimaan: 0,
        pengeluaran: 450000,
        saldo: 11502350,
        recipients: [{ nama: 'Ahmad Fauzi, M.Pd.', jabatan: 'Narasumber', vol: 1, satuan: 'Kegiatan', tarif: 450000, pphRate: 2.5 }]
      }
    ];

    const enriched = samples.map((s, idx) => this.buildTransactionObject(s, idx));
    enriched.forEach((item, i) => {
      if (samples[i].items) item.items = samples[i].items;
      if (samples[i].noInvoice) item.noInvoice = samples[i].noInvoice;
      if (samples[i].vendorId) item.vendorId = samples[i].vendorId;
      if (samples[i].recipients) item.recipients = samples[i].recipients;
    });

    this.state.years[yr] = { transactions: enriched };
    this.saveState();
    this.refreshAllViews();
  },

  clearYearTransactions() {
    if (confirm(`Hapus seluruh data BKU pada Tahun Anggaran ${this.state.activeYear}?`)) {
      this.state.years[this.state.activeYear] = { transactions: [] };
      this.saveState();
      this.refreshAllViews();
    }
  },

  /* ========================================================================
     RENDER DASHBOARD & TABEL BKU
     ======================================================================== */
  updateDashboardStats() {
    const txs = this.getActiveYearData().transactions;
    const totalTerima = txs.reduce((s, t) => s + (!t.isMutation && !t.isTaxRow ? (Number(t.penerimaan) || 0) : 0), 0);
    const totalKeluar = txs.reduce((s, t) => s + (!t.isTaxRow && !t.isMutation ? (Number(t.pengeluaran) || 0) : 0), 0);
    const lastSaldo = txs.length > 0 ? (txs[txs.length - 1].saldo || (totalTerima - totalKeluar)) : 0;
    const belanjaCount = txs.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation).length;

    document.getElementById('stat-penerimaan').textContent = TAX_UTILS.formatRupiah(totalTerima);
    document.getElementById('stat-pengeluaran').textContent = TAX_UTILS.formatRupiah(totalKeluar);
    document.getElementById('stat-saldo').textContent = TAX_UTILS.formatRupiah(lastSaldo);
    document.getElementById('stat-jumlah-tx').textContent = `${belanjaCount} Transaksi`;
  },

  renderBKUTable() {
    const tbody = document.getElementById('bkuTableBody');
    const txs = this.getActiveYearData().transactions;
    const bulan = document.getElementById('filterBulan').value;
    const jenis = document.getElementById('filterJenis').value;
    const keyword = document.getElementById('searchBKU').value.toLowerCase();

    const docNames = {
      '1': 'Kwitansi', '2': 'A2', '3': 'Nota', '4': 'BAST', '5': 'Invoice',
      '6': 'Honor', '7': 'SPPD', '8': 'Foto', '9': 'Upah', '10': 'Pajak'
    };

    const filtered = txs.filter(t => {
      if (bulan !== 'ALL' && (!t.tanggal || t.tanggal.slice(5, 7) !== bulan)) return false;
      if (jenis === 'BELANJA' && (t.pengeluaran <= 0 || t.isTaxRow || t.isMutation)) return false;
      if (jenis === 'PAJAK' && !t.isTaxRow) return false;
      if (keyword && !(t.uraian.toLowerCase().includes(keyword) || t.kodeRekening.toLowerCase().includes(keyword) || t.noBukti.toLowerCase().includes(keyword))) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">Tidak ada baris transaksi yang sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(tx => {
      const isBelanja = tx.pengeluaran > 0 && !tx.isTaxRow && !tx.isMutation;
      const badges = (tx.activeDocs || []).map(d =>
        `<span class="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded text-[10px] font-medium mr-1 mb-1">${docNames[d] || d}</span>`
      ).join('');

      const warnings = isBelanja ? this.validateCompliance(tx) : [];
      const complianceHtml = !isBelanja
        ? `<span class="text-slate-400 text-[11px]">${tx.isMutation ? 'Mutasi Kas/Bank' : tx.isTaxRow ? 'Pungut/Setor Pajak' : 'Penerimaan'}</span>`
        : warnings.length === 0
          ? `<span class="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] font-semibold">✓ Sesuai Juknis</span>`
          : warnings.map(w => `<div class="text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[10px] mb-1">⚠ ${w}</div>`).join('');

      return `
        <tr class="hover:bg-slate-50">
          <td class="p-3 whitespace-nowrap">
            <div class="font-semibold text-slate-800">${TAX_UTILS.formatTanggalIndo(tx.tanggal)}</div>
            <div class="text-[11px] text-slate-500 font-mono">${tx.noBukti}</div>
          </td>
          <td class="p-3">
            <div class="text-[11px] font-mono text-emerald-700 font-semibold">${tx.kodeRekening} • Keg: ${tx.kodeKegiatan}</div>
            <div class="text-slate-800 font-medium mt-0.5">${tx.uraian}</div>
          </td>
          <td class="p-3 text-right whitespace-nowrap font-bold ${tx.penerimaan > 0 ? 'text-emerald-700' : 'text-slate-800'}">
            ${tx.penerimaan > 0 ? '+ ' + TAX_UTILS.formatRupiah(tx.penerimaan) : TAX_UTILS.formatRupiah(tx.pengeluaran)}
          </td>
          <td class="p-3 max-w-xs">${badges || '-'}</td>
          <td class="p-3 max-w-xs">${complianceHtml}</td>
          <td class="p-3 text-center whitespace-nowrap">
            ${isBelanja ? `
              <div class="flex items-center justify-center gap-1.5">
                <button onclick="APP.openTxModal('${tx.id}')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded font-semibold text-[11px]" title="Edit Item, Penerima, Foto">Edit</button>
                <button onclick="APP.jumpToSPJ('${tx.id}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded font-semibold text-[11px]">Cetak SPJ</button>
              </div>
            ` : '-'}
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
    const txs = this.getActiveYearData().transactions.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation);

    sel.innerHTML = txs.map((t, idx) =>
      `<option value="${t.id}">[${idx + 1}] ${t.noBukti} — ${t.uraian.slice(0, 55)} (${TAX_UTILS.formatRupiah(t.pengeluaran)})</option>`
    ).join('');

    if (txs.length === 0) {
      sel.innerHTML = `<option value="">-- Belum ada transaksi belanja --</option>`;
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

  buildDocContext(tx, indexSeq) {
    const year = this.state.activeYear;
    const profile = this.state.profile;
    const rules = this.state.rules;
    const vendor = this.state.vendors.find(v => v.id === tx.vendorId) || null;
    const padNo = String(indexSeq + 1).padStart(3, '0');

    const nomorNota = (profile.fmtNota || '027/{NO}/NP-BOSP/{TA}').replace('{NO}', padNo).replace('{TA}', year);
    const nomorBAST = (profile.fmtBast || '027/{NO}/BAST-BOSP/{TA}').replace('{NO}', padNo).replace('{TA}', year);
    const nomorSPPD = (profile.fmtSppd || '094/{NO}/SPPD-BOSP/{TA}').replace('{NO}', padNo).replace('{TA}', year);

    const hasNPWP = vendor ? Boolean(vendor.npwp && vendor.npwp.trim().length > 5) : true;
    const tax = TAX_UTILS.hitungPajakTransaksi(tx.pengeluaran, tx.taxScheme, rules, hasNPWP);

    if ((tx.category === 'HONOR' || tx.category === 'UPAH_JASA') && tx.recipients && tx.recipients.length > 0) {
      let pphTotal = 0;
      tx.recipients.forEach(r => {
        const b = (Number(r.vol) || 1) * (Number(r.tarif) || 0);
        pphTotal += Math.round(b * ((Number(r.pphRate) || 0) / 100));
      });
      tax.pph21 = pphTotal;
      tax.totalPajak = tax.ppn + tax.pph21 + tax.pph22 + tax.pph23 + tax.pb1;
      tax.bersih = tax.bruto - tax.totalPajak;
    }

    const items = (tx.items && tx.items.length > 0)
      ? tx.items
      : [{ nama: tx.uraian, vol: 1, satuan: 'Paket', harga: tx.pengeluaran }];

    return { year, profile, rules, vendor, nomorNota, nomorBAST, nomorSPPD, tax, items };
  },

  renderSPJPreview() {
    const canvas = document.getElementById('spjPreviewCanvas');
    const txId = document.getElementById('spjTransactionSelect').value;
    const docChoice = document.getElementById('spjDocTypeSelect').value;

    const belanjaTxs = this.getActiveYearData().transactions.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation);
    const txIdx = belanjaTxs.findIndex(t => t.id === txId);

    if (txIdx === -1) {
      canvas.innerHTML = `<div class="bg-white p-12 rounded shadow text-center text-slate-400">Pilih transaksi belanja pada menu di atas untuk melihat pratinjau dokumen SPJ.</div>`;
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
    const fileName = `SPJ_BOSP_${this.state.activeYear}_${tx ? tx.noBukti : 'Dokumen'}.doc`;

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
     MODAL LENGKAPI RINCIAN TRANSAKSI (ITEMS, PENERIMA, SPPD, FOTO)
     ======================================================================== */
  openCurrentTxModal() {
    const txId = document.getElementById('spjTransactionSelect').value;
    if (txId) this.openTxModal(txId);
  },

  openTxModal(txId) {
    const tx = this.getActiveYearData().transactions.find(t => t.id === txId);
    if (!tx) return;
    this.currentEditingTxId = txId;

    document.getElementById('modalTxSubtitle').textContent = `${tx.noBukti} • ${TAX_UTILS.formatTanggalIndo(tx.tanggal)} • ${TAX_UTILS.formatRupiah(tx.pengeluaran)}`;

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
    vSel.innerHTML = `<option value="">-- Tanpa Penyedia / Perorangan --</option>` +
      this.state.vendors.map(v => `<option value="${v.id}">${v.nama} (${v.statusPKP})</option>`).join('');
    vSel.value = tx.vendorId || '';

    document.getElementById('modalTanggalPesan').value = tx.tanggalPesan || tx.tanggal;
    document.getElementById('modalNoInvoice').value = tx.noInvoice || '';
    document.getElementById('modalTaxScheme').value = tx.taxScheme || 'BEBAS';
    document.getElementById('modalBilling').value = tx.kodeBilling || '';
    document.getElementById('modalNTPN').value = tx.ntpn || '';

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
    lucide.createIcons();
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

    tx.activeDocs = Array.from(document.querySelectorAll('input[name="modalDocChk"]:checked')).map(c => c.value);
    tx.vendorId = document.getElementById('modalVendorSelect').value;
    tx.tanggalPesan = document.getElementById('modalTanggalPesan').value;
    tx.noInvoice = document.getElementById('modalNoInvoice').value;
    tx.taxScheme = document.getElementById('modalTaxScheme').value;
    tx.kodeBilling = document.getElementById('modalBilling').value;
    tx.ntpn = document.getElementById('modalNTPN').value;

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
    const res = TAX_UTILS.hitungPajakTransaksi(nominal, jenis, this.state.rules, hasNPWP);

    document.getElementById('quickTaxResult').innerHTML = `
      <div class="flex justify-between"><span>Nilai Bruto:</span><strong>${TAX_UTILS.formatRupiah(res.bruto)}</strong></div>
      <div class="flex justify-between text-slate-600"><span>PPN:</span><span>${TAX_UTILS.formatRupiah(res.ppn)}</span></div>
      <div class="flex justify-between text-slate-600"><span>PPh Pasal 21:</span><span>${TAX_UTILS.formatRupiah(res.pph21)}</span></div>
      <div class="flex justify-between text-slate-600"><span>PPh Pasal 22:</span><span>${TAX_UTILS.formatRupiah(res.pph22)}</span></div>
      <div class="flex justify-between text-slate-600"><span>PPh Pasal 23:</span><span>${TAX_UTILS.formatRupiah(res.pph23)}</span></div>
      <div class="flex justify-between text-slate-600"><span>Pajak Daerah (PB1):</span><span>${TAX_UTILS.formatRupiah(res.pb1)}</span></div>
      <div class="border-t pt-1.5 flex justify-between text-rose-700 font-bold"><span>Total Pajak:</span><span>${TAX_UTILS.formatRupiah(res.totalPajak)}</span></div>
      <div class="flex justify-between text-emerald-700 font-bold"><span>Dibayarkan Bersih:</span><span>${TAX_UTILS.formatRupiah(res.bersih)}</span></div>
      <p class="text-[11px] text-slate-500 pt-1 italic">${res.keterangan}</p>
    `;
  },

  renderTaxRecapTable() {
    const tbody = document.getElementById('taxRecapTableBody');
    const txs = this.getActiveYearData().transactions.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation);

    if (txs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Belum ada transaksi belanja untuk direkapitulasi pajaknya.</td></tr>`;
      return;
    }

    let totPPN = 0, totPPh = 0, totPB1 = 0;

    const rowsHtml = txs.map((tx, idx) => {
      const ctx = this.buildDocContext(tx, idx);
      const t = ctx.tax;
      const pphGabungan = t.pph21 + t.pph22 + t.pph23;
      totPPN += t.ppn;
      totPPh += pphGabungan;
      totPB1 += t.pb1;

      return `
        <tr class="hover:bg-slate-50">
          <td class="p-2.5 whitespace-nowrap">
            <div class="font-semibold">${TAX_UTILS.formatTanggalIndo(tx.tanggal)}</div>
            <div class="text-[10px] font-mono text-slate-500">${tx.noBukti}</div>
          </td>
          <td class="p-2.5">${tx.uraian}</td>
          <td class="p-2.5 text-right">${TAX_UTILS.formatAngka(t.ppn)}</td>
          <td class="p-2.5 text-right">${TAX_UTILS.formatAngka(pphGabungan)}</td>
          <td class="p-2.5 text-right">${TAX_UTILS.formatAngka(t.pb1)}</td>
          <td class="p-2.5 text-[11px]">
            ${t.totalPajak === 0
              ? '<span class="text-slate-400">Bebas Pajak</span>'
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
        <td class="p-2.5 text-right">${TAX_UTILS.formatRupiah(totPB1)}</td>
        <td class="p-2.5 text-emerald-800">Grand Total: ${TAX_UTILS.formatRupiah(totPPN + totPPh + totPB1)}</td>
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
    document.getElementById('rule-pb1').value = r.tarifPB1;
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
    r.tarifPB1 = Number(document.getElementById('rule-pb1').value) || 10;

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
