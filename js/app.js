/**
 * SI-SPJ BOSP — Core Engine: Multi-Year Storage, ARKAS PDF & Excel Parser + Ekspor BKU .xlsx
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
    exportBtn.innerHTML = `<i data-lucide="file-spreadsheet" class="w-4 h-4"></i><span>Ekspor BKU (.xlsx)</span>`;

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
      if (bulan !== 'ALL' && (!t.tanggal || t.tanggal.slice(5, 7) !== bulan)) return false;
      if (jenis === 'BELANJA' && (t.pengeluaran <= 0 || t.isTaxRow || t.isMutation)) return false;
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
      alert('Belum ada data transaksi BKU yang dapat diekspor.');
      return;
    }

    const p = this.state.profile || {};
    const yr = this.state.activeYear;
    const bulanSel = document.getElementById('filterBulan');
    const bulanLabel = (bulanSel && bulanSel.value !== 'ALL')
      ? bulanSel.options[bulanSel.selectedIndex].text.replace(/\s+/g, '_')
      : 'Semua_Bulan';

    const aoa = [
      ['BUKU KAS UMUM (BKU) DANA BOSP — HASIL PEMBACAAN BERSIH'],
      [`Nama Sekolah : ${p.namaSekolah || '-'}`],
      [`NPSN         : ${p.npsn || '-'}`],
      [`Tahun Anggaran : ${yr} (${bulanLabel.replace(/_/g, ' ')})`],
      [],
      [
        'NO',
        'TANGGAL',
        'KODE KEGIATAN',
        'KODE REKENING',
        'NO. BUKTI',
        'URAIAN',
        'PENERIMA / TOKO',
        'PENERIMAAN (Rp)',
        'PENGELUARAN (Rp)',
        'SALDO (Rp)',
        'KATEGORI'
      ]
    ];

    let totalTerima = 0;
    let totalKeluar = 0;

    rowsData.forEach((tx, idx) => {
      const signee = this.getSigneeDisplayInfo(tx);
      const penerimaStr = signee.nama
        ? (signee.jabatan && signee.jabatan !== signee.nama ? `${signee.nama} (${signee.jabatan})` : signee.nama)
        : '-';

      const terima = Number(tx.penerimaan) || 0;
      const keluar = Number(tx.pengeluaran) || 0;
      const saldo = Number(tx.saldo) || 0;

      totalTerima += terima;
      totalKeluar += keluar;

      aoa.push([
        idx + 1,
        tx.tanggal || '-',
        tx.kodeKegiatan || '-',
        tx.kodeRekening || '-',
        tx.noBukti || '-',
        tx.uraian || '-',
        penerimaStr,
        terima,
        keluar,
        saldo,
        tx.category || '-'
      ]);
    });

    const lastSaldo = rowsData.length > 0 ? (Number(rowsData[rowsData.length - 1].saldo) || (totalTerima - totalKeluar)) : 0;

    aoa.push([
      '',
      '',
      '',
      '',
      '',
      'JUMLAH',
      '',
      totalTerima,
      totalKeluar,
      lastSaldo,
      ''
    ]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Atur lebar kolom agar rapi saat dibuka di Excel
    ws['!cols'] = [
      { wch: 5 },   // NO
      { wch: 13 },  // TANGGAL
      { wch: 15 },  // KODE KEGIATAN
      { wch: 22 },  // KODE REKENING
      { wch: 14 },  // NO. BUKTI
      { wch: 48 },  // URAIAN
      { wch: 28 },  // PENERIMA / TOKO
      { wch: 18 },  // PENERIMAAN
      { wch: 18 },  // PENGELUARAN
      { wch: 18 },  // SALDO
      { wch: 15 }   // KATEGORI
    ];

    // Format angka ribuan pada kolom H, I, J (indeks 7, 8, 9) mulai baris data ke-7 (index 6)
    const startRowIdx = 6;
    const endRowIdx = startRowIdx + rowsData.length;
    for (let r = startRowIdx; r <= endRowIdx; r++) {
      [7, 8, 9].forEach(c => {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        if (ws[cellRef] && typeof ws[cellRef].v === 'number') {
          ws[cellRef].z = '#,##0';
        }
      });
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `BKU_${yr}`);

    const safeSchool = (p.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `BKU_BOSP_${yr}_${bulanLabel}_${safeSchool}.xlsx`;
    XLSX.writeFile(wb, fileName);
  },

  sanitizeExistingStoredTransactions() {
    if (!this.state || !this.state.years) return;
    let changed = false;

    Object.keys(this.state.years).forEach(yr => {
      const list = this.state.years[yr]?.transactions;
      if (!Array.isArray(list)) return;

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
          const cls = this.classifyTransaction(tx);
          tx.category = cls.category;
          tx.isTaxRow = cls.isTaxRow;
          tx.isMutation = cls.isMutation;
          if (cls.isMutation) tx.activeDocs = [];
          changed = true;
        }
      });
    });

    if (changed) this.saveState();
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
     INJEKSI UI EDIT: DATA BKU, TOKO/PENJUAL, PENERIMA HONOR/UPAH & TTD PENERIMA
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
      manualTaxDiv.className = 'md:col-span-3 bg-blue-50/60 border border-blue-200 rounded-lg p-3 space-y-2 mt-1';
      manualTaxDiv.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-blue-900">Pengaturan Pajak Transaksi (Manual)</span>
          <select id="modalTaxMode" onchange="APP.toggleManualTaxInputs()" class="border border-blue-300 rounded px-2.5 py-1 text-xs font-semibold bg-white text-blue-900">
            <option value="BEBAS">Tidak Kena Pajak (Rp 0)</option>
            <option value="MANUAL">Kena Pajak — Input Nominal Manual</option>
            <option value="AUTO">Kena Pajak — Hitung Otomatis dari Skema</option>
          </select>
        </div>
        <div id="manualTaxInputsGrid" class="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs hidden">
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
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-0.5">Pajak Daerah PB1 (Rp)</label>
            <input type="number" id="modalManualPB1" value="0" min="0" class="w-full border rounded px-2 py-1.5 bg-white" />
          </div>
        </div>
      `;
      taxWrapper.parentElement.insertBefore(manualTaxDiv, taxWrapper.nextSibling);
    }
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

    const mGen = s.match(/(\d(?:\.\d{1,4}){3,5})/);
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

    if (!finalRek) {
      const mUraianRek = uraian.match(/^([2456]\.\d(?:\.\d{2}){4}(?:\.\d{3,4})?)\s+(.+)$/);
      if (mUraianRek) {
        finalRek = this.normalizeKodeRekening(mUraianRek[1]);
        uraian = mUraianRek[2].trim();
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
      const mUraianBukti = uraian.match(/^((?:BPU|BBU|BPK|STS|SP2D|KWT|BKM|BKK)\s*[0-9A-Z\-\/\.]{1,18})\s+(.+)$/i);
      if (mUraianBukti) {
        finalBukti = mUraianBukti[1].replace(/\s+/g, '').toUpperCase();
        uraian = mUraianBukti[2].trim();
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
     RULE ENGINE KLASIFIKASI TRANSAKSI BKU ARKAS
     ======================================================================== */
  classifyTransaction(tx) {
    const uraian = (tx.uraian || '').toLowerCase();
    const rek = (tx.kodeRekening || '').toLowerCase();
    const bukti = (tx.noBukti || '').toUpperCase();

    const isMutation =
      uraian.includes('tarik tunai') ||
      uraian.includes('setor tunai') ||
      uraian.includes('pergeseran uang') ||
      uraian.includes('saldo bank') ||
      uraian.includes('saldo tunai') ||
      uraian.includes('saldo awal') ||
      uraian.includes('bunga bank') ||
      uraian.includes('pajak bunga');

    if (isMutation) {
      return { category: 'MUTASI', docs: [], taxScheme: 'BEBAS', isTaxRow: false, isMutation: true };
    }

    if ((tx.penerimaan > 0 && tx.pengeluaran === 0 && !uraian.includes('pph') && !uraian.includes('ppn')) || bukti.startsWith('BBU')) {
      return { category: 'PENERIMAAN', docs: [], taxScheme: 'BEBAS', isTaxRow: false, isMutation: false };
    }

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
      uraian: cleanCols.uraian,
      penerimaan: rawObj.penerimaan || 0,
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
      manualTaxes: { ppn: 0, pph21: 0, pph22: 0, pph23: 0, pb1: 0 },
      kodeBilling: '',
      ntpn: '',
      items: [{ nama: cleanCols.uraian, vol: 1, satuan: 'Paket', harga: rawObj.pengeluaran || 0 }],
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
     DYNAMIC SCRIPT LOADER (PDF.JS & TESSERACT.JS OCR)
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

  /* ========================================================================
     KALIBRASI GARIS PEMISAH KOLOM DARI DATA BARIS BKU ARKAS
     ======================================================================== */
  calibrateColBoundsFromData(pItems, headerY, footerY, pageWidth, baseBounds) {
    const bodyItems = pItems.filter(it => it.vy > headerY + 8 && it.vy < footerY);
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
     EKSTRAKSI NOMINAL TERKUNCI PADA BARIS TANGGAL & KOLOM PENGELUARAN
     ======================================================================== */
  extractLockedRowAmounts(bandItems, anchorVy, pageWidth, colBounds) {
    const moneyAreaStart = colBounds.divUraianTerima;
    const rawNumItems = bandItems
      .filter(it => {
        const cx = it.vxCenter ?? it.vx;
        return cx >= moneyAreaStart && /^[0-9.,oO]+$/.test(it.text.trim()) && /[0-9]/.test(it.text);
      })
      .sort((a, b) => (Math.abs(a.vy - b.vy) <= 6 ? a.vx - b.vx : a.vy - b.vy));

    const mergedTokens = [];
    for (const it of rawNumItems) {
      const cleanTxt = it.text.trim().replace(/[oO]/g, '0');
      const cx = it.vxCenter ?? it.vx;
      const prev = mergedTokens[mergedTokens.length - 1];
      if (
        prev &&
        Math.abs(prev.vy - it.vy) <= 6 &&
        Math.abs(cx - prev.cx) < (pageWidth * 0.08) &&
        (prev.text.endsWith(',') || prev.text.endsWith('.') || /^[.,]?\d{2}$/.test(cleanTxt))
      ) {
        prev.text += cleanTxt;
        prev.cx = (prev.cx + cx) / 2;
      } else {
        mergedTokens.push({ vx: it.vx, cx, vy: it.vy, text: cleanTxt });
      }
    }

    const yTolerance = Math.max(12, pageWidth * 0.018);
    const alignedTokens = mergedTokens.filter(t => Math.abs(t.vy - anchorVy) <= yTolerance);
    const activeTokens = alignedTokens.length > 0 ? alignedTokens : mergedTokens;

    const pickBestInXRange = (minX, maxX) => {
      const cands = activeTokens.filter(t => t.cx >= minX && t.cx < maxX);
      if (cands.length === 0) return 0;
      cands.sort((a, b) => Math.abs(a.vy - anchorVy) - Math.abs(b.vy - anchorVy));
      return this.parseNumber(cands[0].text);
    };

    const penerimaan = pickBestInXRange(colBounds.divUraianTerima, colBounds.divTerimaKeluar);
    const pengeluaran = pickBestInXRange(colBounds.divTerimaKeluar, colBounds.divKeluarSaldo);
    const saldo = pickBestInXRange(colBounds.divKeluarSaldo, pageWidth + 50);

    return { penerimaan, pengeluaran, saldo };
  },

  /* ========================================================================
     PARSER BKU ARKAS FORMAT PDF — SETIAP BARIS DISIMPAN TERPISAH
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
        allItems.push({ page: pageNum, vx, vxCenter: vx + w / 2, vy, text });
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
          divUraianTerima: cTerima - (pageWidth * 0.055),
          divTerimaKeluar: (cTerima + cKeluar) / 2,
          divKeluarSaldo: (cKeluar + cSaldo) / 2
        };
      } else {
        colBounds = {
          divTglKeg: pageWidth * 0.11,
          divKegRek: pageWidth * 0.21,
          divRekBukti: pageWidth * 0.32,
          divBuktiUraian: pageWidth * 0.39,
          divUraianTerima: pageWidth * 0.64,
          divTerimaKeluar: pageWidth * 0.76,
          divKeluarSaldo: pageWidth * 0.88
        };
      }

      const stopItems = pItems.filter(it => {
        const low = it.text.toLowerCase();
        return it.vy > headerY + (pageWidth * 0.02) && (
          low === 'jumlah' ||
          low.startsWith('jumlah') ||
          low.startsWith('pada hari') ||
          low.startsWith('halaman') ||
          low.includes('npsn:')
        );
      });
      if (stopItems.length > 0) {
        footerY = Math.min(...stopItems.map(it => it.vy)) - 4;
      }

      colBounds = this.calibrateColBoundsFromData(pItems, headerY, footerY, pageWidth, colBounds);

      const anchors = pItems
        .filter(it =>
          it.vy > (headerY + 8) &&
          it.vy < footerY &&
          it.vx < (pageWidth * 0.20) &&
          datePattern.test(it.text)
        )
        .sort((a, b) => a.vy - b.vy);

      if (anchors.length === 0) continue;

      let prevRowBottomY = headerY + (pageWidth * 0.022);

      for (let i = 0; i < anchors.length; i++) {
        const currAnchor = anchors[i];
        const nextAnchor = i < anchors.length - 1 ? anchors[i + 1] : null;

        const bandTop = Math.max(prevRowBottomY, currAnchor.vy - (pageWidth * 0.045));

        const uraianAboveItems = pItems.filter(it =>
          it.vy >= bandTop &&
          it.vy <= currAnchor.vy &&
          (it.vxCenter ?? it.vx) >= colBounds.divBuktiUraian &&
          (it.vxCenter ?? it.vx) < colBounds.divUraianTerima
        );
        const topOfCell = uraianAboveItems.length > 0
          ? Math.min(...uraianAboveItems.map(it => it.vy))
          : currAnchor.vy - 8;

        const symmetricBottom = currAnchor.vy + Math.max(10, (currAnchor.vy - topOfCell) + 6);
        const maxAllowedBottom = nextAnchor ? (nextAnchor.vy - 6) : footerY;
        const bandBottom = Math.min(symmetricBottom, maxAllowedBottom, footerY);

        prevRowBottomY = bandBottom;

        const bandItems = pItems
          .filter(it => it.vy >= bandTop && it.vy < bandBottom)
          .sort((a, b) => (Math.abs(a.vy - b.vy) <= 5 ? a.vx - b.vx : a.vy - b.vy));

        const dm = currAnchor.text.match(datePattern);
        const extractedDate = dm ? dm[1] : currAnchor.text;

        const cols = { keg: '', rek: '', bukti: '', uraian: '' };

        for (const it of bandItems) {
          if (i === 0 && /^[1-8]$/.test(it.text) && it.vy < currAnchor.vy - 8) continue;

          if (it === currAnchor) {
            const afterDate = it.text.replace(datePattern, '').trim();
            if (afterDate) cols.keg += afterDate;
            continue;
          }

          const cx = it.vxCenter ?? it.vx;
          if (cx < colBounds.divTglKeg) {
            continue;
          } else if (cx < colBounds.divKegRek) {
            cols.keg += it.text;
          } else if (cx < colBounds.divRekBukti) {
            cols.rek += it.text;
          } else if (cx < colBounds.divBuktiUraian) {
            const vChk = this.extractVoucherCodeOnly(it.text);
            if (vChk.code) {
              cols.bukti += ' ' + vChk.code;
            }
            if (vChk.leftover) {
              cols.uraian += ' ' + vChk.leftover;
            }
          } else if (cx < colBounds.divUraianTerima) {
            cols.uraian += ' ' + it.text;
          }
        }

        const verified = this.disentangleBkuColumns(cols.keg, cols.rek, cols.bukti, cols.uraian);
        const amounts = this.extractLockedRowAmounts(bandItems, currAnchor.vy, pageWidth, colBounds);

        if (verified.uraian && (amounts.penerimaan > 0 || amounts.pengeluaran > 0 || amounts.saldo > 0)) {
          txRows.push({
            tanggal: this.normalizeDate(extractedDate),
            kodeKegiatan: verified.kodeKegiatan,
            kodeRekening: verified.kodeRekening,
            noBukti: verified.noBukti,
            uraian: verified.uraian,
            penerimaan: amounts.penerimaan,
            pengeluaran: amounts.pengeluaran,
            saldo: amounts.saldo
          });
        }
      }
    }

    return txRows.map((r, idx) => this.buildTransactionObject(r, idx));
  },

  /* ========================================================================
     PARSER BKU ARKAS FORMAT EXCEL / CSV — SETIAP BARIS TETAP TERPISAH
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
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const rawUraian = String(r[idxUraian >= 0 ? idxUraian : 4] || '').trim();
      if (!rawUraian || rawUraian.toLowerCase().startsWith('jumlah') || rawUraian.toLowerCase().startsWith('saldo awal')) continue;

      const tgl = this.normalizeDate(r[idxTgl >= 0 ? idxTgl : 0]);
      const penerimaan = this.parseNumber(r[idxTerima >= 0 ? idxTerima : 5]);
      const pengeluaran = this.parseNumber(r[idxKeluar >= 0 ? idxKeluar : 6]);
      const saldo = this.parseNumber(r[idxSaldo >= 0 ? idxSaldo : 7]);

      if (penerimaan === 0 && pengeluaran === 0) continue;

      const verified = this.disentangleBkuColumns(
        r[idxKeg >= 0 ? idxKeg : 1],
        r[idxRek >= 0 ? idxRek : 2],
        r[idxBukti >= 0 ? idxBukti : 3],
        rawUraian
      );

      parsed.push(this.buildTransactionObject({
        tanggal: tgl,
        kodeKegiatan: verified.kodeKegiatan,
        kodeRekening: verified.kodeRekening,
        noBukti: verified.noBukti,
        uraian: verified.uraian,
        penerimaan,
        pengeluaran,
        saldo
      }, parsed.length));
    }
    return parsed;
  },

  /* ========================================================================
     HANDLER UNGGAH BKU — MEMPERTAHANKAN SEMUA TRANSAKSI WALAU KEGIATAN SAMA
     ======================================================================== */
  handleBKUUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        this.showUploadStatus('Membaca file BKU ARKAS...');
        const parsed = isPdf
          ? await this.parseBKUPdf(e.target.result)
          : this.parseBKUExcel(e.target.result);

        this.showUploadStatus(null);

        if (!parsed || parsed.length === 0) {
          alert(
            'Tidak ditemukan baris transaksi BKU yang valid pada file tersebut.\n\n' +
            'Pastikan tabel memiliki kolom TANGGAL, KODE KEGIATAN, KODE REKENING, NO. BUKTI, URAIAN, PENERIMAAN, PENGELUARAN, SALDO.'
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
            `• Klik OK untuk MENGGABUNGKAN bulan baru ini dengan data yang sudah ada (kegiatan yang sama tetap tercatat masing-masing).\n` +
            `• Klik Cancel untuk MENGGANTI seluruh data TA ${detectedYear} dengan file ini.`
          );
          if (mergeChoice) {
            const existingSigCounts = new Map();
            existingTxs.forEach(t => {
              const sig = `${t.tanggal}|${t.noBukti}|${t.kodeKegiatan}|${t.kodeRekening}|${t.uraian}|${t.pengeluaran}|${t.penerimaan}`;
              existingSigCounts.set(sig, (existingSigCounts.get(sig) || 0) + 1);
            });

            const parsedSigSeen = new Map();
            const addedTxs = [];
            for (const t of parsed) {
              const sig = `${t.tanggal}|${t.noBukti}|${t.kodeKegiatan}|${t.kodeRekening}|${t.uraian}|${t.pengeluaran}|${t.penerimaan}`;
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

        const belanjaCount = parsed.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation).length;
        alert(`Berhasil mengimpor ${parsed.length} baris BKU (${belanjaCount} transaksi pengeluaran wajib SPJ) untuk Tahun Anggaran ${detectedYear}!`);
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
        tanggal: `${yr}-01-20`,
        kodeKegiatan: '-',
        kodeRekening: '-',
        noBukti: 'BBU01',
        uraian: `Terima Dana BOSP Tahap 1 ${yr}`,
        penerimaan: 22090000,
        pengeluaran: 0,
        saldo: 22090000
      },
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
    if (confirm(`Hapus seluruh data BKU pada Tahun Anggaran ${this.state.activeYear}?`)) {
      this.state.years[this.state.activeYear] = { transactions: [] };
      this.saveState();
      this.refreshAllViews();
    }
  },

  /* ========================================================================
     RENDER DASHBOARD & TABEL BKU (MENAMPILKAN MASING-MASING TRANSAKSI)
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
    document.getElementById('stat-jumlah-tx').textContent = `${belanjaCount} Pengeluaran`;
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
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">Tidak ada baris transaksi yang sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((tx, idx) => {
      const isBelanja = tx.pengeluaran > 0 && !tx.isTaxRow && !tx.isMutation;
      const badges = (tx.activeDocs || []).map(d =>
        `<span class="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded text-[10px] font-medium mr-1 mb-1">${docNames[d] || d}</span>`
      ).join('');

      const signee = this.getSigneeDisplayInfo(tx);
      const warnings = isBelanja ? this.validateCompliance(tx) : [];
      const complianceHtml = !isBelanja
        ? `<span class="text-slate-400 text-[11px]">${tx.isMutation ? 'Mutasi Kas/Bank' : tx.isTaxRow ? 'Pungut/Setor Pajak' : 'Penerimaan Dana'}</span>`
        : warnings.length === 0
          ? `<span class="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] font-semibold">✓ Siap Cetak</span>`
          : warnings.map(w => `<div class="text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[10px] mb-1">⚠ ${w}</div>`).join('');

      const nominalCell = tx.pengeluaran > 0
        ? `<div class="text-[10px] uppercase tracking-wider text-slate-400">Pengeluaran</div>
           <div class="font-bold text-slate-900">${TAX_UTILS.formatRupiah(tx.pengeluaran)}</div>`
        : tx.penerimaan > 0
          ? `<div class="text-[10px] uppercase tracking-wider text-emerald-600">Penerimaan</div>
             <div class="font-semibold text-emerald-700">+ ${TAX_UTILS.formatRupiah(tx.penerimaan)}</div>`
          : `<div class="text-[10px] uppercase tracking-wider text-slate-400">Saldo</div>
             <div class="font-semibold text-slate-600">${TAX_UTILS.formatRupiah(tx.saldo || 0)}</div>`;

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
          <td class="p-3 text-right whitespace-nowrap">${nominalCell}</td>
          <td class="p-3 max-w-xs">${badges || '-'}</td>
          <td class="p-3 max-w-xs">${complianceHtml}</td>
          <td class="p-3 text-center whitespace-nowrap">
            ${isBelanja ? `
              <div class="flex items-center justify-center gap-1.5">
                <button onclick="APP.openTxModal('${tx.id}')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded font-semibold text-[11px]" title="Edit No. BKU, Rekening, Penerima/Toko, Pajak">Edit</button>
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

    let tax = {
      bruto,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pb1: 0,
      totalPajak: 0,
      bersih: bruto,
      keterangan: 'Tidak dikenakan pemungutan/pemotongan pajak.'
    };

    if (taxMode === 'MANUAL') {
      const m = tx.manualTaxes || {};
      const ppn = Number(m.ppn) || 0;
      const pph21 = Number(m.pph21) || 0;
      const pph22 = Number(m.pph22) || 0;
      const pph23 = Number(m.pph23) || 0;
      const pb1 = Number(m.pb1) || 0;
      const totalPajak = ppn + pph21 + pph22 + pph23 + pb1;
      tax = {
        bruto,
        ppn,
        pph21,
        pph22,
        pph23,
        pb1,
        totalPajak,
        bersih: Math.max(0, bruto - totalPajak),
        keterangan: totalPajak > 0 ? 'Pajak diinput manual sesuai bukti setor.' : 'Tidak dikenakan pajak.'
      };
    } else if (taxMode === 'AUTO') {
      tax = TAX_UTILS.hitungPajakTransaksi(bruto, tx.taxScheme, rules, hasNPWP);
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

    const belanjaTxs = this.getActiveYearData().transactions.filter(t => t.pengeluaran > 0 && !t.isTaxRow && !t.isMutation);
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
      const m = tx.manualTaxes || { ppn: 0, pph21: 0, pph22: 0, pph23: 0, pb1: 0 };
      document.getElementById('modalManualPPN').value = m.ppn || 0;
      document.getElementById('modalManualPPh21').value = m.pph21 || 0;
      document.getElementById('modalManualPPh22').value = m.pph22 || 0;
      document.getElementById('modalManualPPh23').value = m.pph23 || 0;
      document.getElementById('modalManualPB1').value = m.pb1 || 0;
      this.toggleManualTaxInputs();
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

    if (document.getElementById('modalTaxMode')) {
      tx.taxMode = document.getElementById('modalTaxMode').value;
      tx.manualTaxes = {
        ppn: Number(document.getElementById('modalManualPPN').value) || 0,
        pph21: Number(document.getElementById('modalManualPPh21').value) || 0,
        pph22: Number(document.getElementById('modalManualPPh22').value) || 0,
        pph23: Number(document.getElementById('modalManualPPh23').value) || 0,
        pb1: Number(document.getElementById('modalManualPB1').value) || 0
      };
      const hasTax = tx.taxMode === 'MANUAL'
        ? Object.values(tx.manualTaxes).some(v => v > 0)
        : (tx.taxMode === 'AUTO' && tx.taxScheme !== 'BEBAS');

      if (hasTax && !tx.activeDocs.includes('10')) {
        tx.activeDocs.push('10');
      } else if (!hasTax) {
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
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Belum ada transaksi pengeluaran untuk direkapitulasi pajaknya.</td></tr>`;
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
