/**
 * SI-SPJ BOSP — Generator Template HTML untuk 10 Dokumen SPJ Resmi
 */

const SPJ_TEMPLATES = {
  /**
   * Kop Surat Dinamis Sekolah
   */
  renderKopSurat(profile) {
    const dinasLines = (profile.dinas || 'PEMERINTAH KABUPATEN/KOTA\nDINAS PENDIDIKAN DAN KEBUDAYAAN')
      .split('\n')
      .map(line => `<div>${line}</div>`)
      .join('');

    const logoHtml = profile.logoBase64
      ? `<img src="${profile.logoBase64}" alt="Logo" class="kop-logo" />`
      : '';

    return `
      <div class="kop-surat">
        ${logoHtml}
        <div class="kop-text">
          <div class="instansi">${dinasLines}</div>
          <div class="sekolah">${profile.namaSekolah || 'SD NEGERI CONTOH'}</div>
          <div class="alamat">
            ${profile.alamat || 'Alamat Sekolah'}, Desa/Kel. ${profile.desa || '-'}, Kec. ${profile.kecamatan || '-'},
            ${profile.kabupaten || '-'} ${profile.kodePos || ''} • NPSN: ${profile.npsn || '-'}
          </div>
        </div>
      </div>
    `;
  },

  /**
   * Blok Tanda Tangan Standar (Kepala Sekolah Kiri, Bendahara/Penerima Kanan)
   */
  renderSignatureBlock(profile, tanggalStr, rightTitle, rightName, rightNip = '', showMeterai = false) {
    return `
      <div class="ttd-grid">
        <div class="ttd-col">
          <div>Mengetahui / Menyetujui,</div>
          <div>Kepala Sekolah</div>
          <div class="ttd-space"></div>
          <div style="font-weight:bold; text-decoration:underline;">${profile.ksNama || '....................................'}</div>
          <div>NIP. ${profile.ksNip || '-'}</div>
        </div>
        <div class="ttd-col">
          <div>${profile.desa || profile.kabupaten || 'Tempat'}, ${tanggalStr}</div>
          <div>${rightTitle}</div>
          ${showMeterai ? `<div class="meterai-box">METERAI<br/>Rp10.000</div>` : `<div class="ttd-space"></div>`}
          <div style="font-weight:bold; text-decoration:underline;">${rightName || '....................................'}</div>
          ${rightNip ? `<div>NIP. ${rightNip}</div>` : ''}
        </div>
      </div>
    `;
  },

  /**
   * DOKUMEN 1: KWITANSI PEMBAYARAN
   */
  doc1_Kwitansi(tx, ctx) {
    const { profile, year, rules, vendor, tax } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const perluMeterai = tx.pengeluaran >= (Number(rules.batasMeterai) || 5000000);
    const penerimaNama = vendor ? `${vendor.pimpinan} (${vendor.nama})` : (tx.recipients?.[0]?.nama || 'Penerima Pembayaran');

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <table class="spj-form-table" style="font-size:10pt; margin-bottom:10px;">
          <tr>
            <td style="width:22%;">Tahun Anggaran</td><td style="width:2%;">:</td><td style="width:36%;"><strong>${year}</strong></td>
            <td style="width:18%;">No. Bukti BKU</td><td style="width:2%;">:</td><td style="width:20%;"><strong>${tx.noBukti || '-'}</strong></td>
          </tr>
          <tr>
            <td>Kode Rekening</td><td>:</td><td>${tx.kodeRekening || '-'}</td>
            <td>Kode Kegiatan</td><td>:</td><td>${tx.kodeKegiatan || '-'}</td>
          </tr>
        </table>

        <div style="text-align:center; font-size:14pt; font-weight:bold; text-decoration:underline; margin:14px 0;">
          KWITANSI / BUKTI PEMBAYARAN
        </div>

        <table class="spj-form-table" style="margin-top:12px;">
          <tr>
            <td style="width:26%;">Sudah Terima Dari</td>
            <td style="width:2%;">:</td>
            <td><strong>Bendahara Dana BOSP ${profile.namaSekolah}</strong></td>
          </tr>
          <tr>
            <td>Uang Sejumlah</td>
            <td>:</td>
            <td><div class="terbilang-box"># ${TAX_UTILS.terbilangRupiah(tx.pengeluaran)} #</div></td>
          </tr>
          <tr>
            <td>Untuk Pembayaran</td>
            <td>:</td>
            <td style="line-height:1.45;">${tx.uraian}</td>
          </tr>
        </table>

        <div style="margin: 18px 0;">
          <span style="font-weight:bold; margin-right:10px;">Terbilang :</span>
          <span class="nominal-box">${TAX_UTILS.formatRupiah(tx.pengeluaran)}</span>
          ${tax.totalPajak > 0 ? `<span style="font-size:9.5pt; margin-left:12px;">(Pajak dipungut/potong: ${TAX_UTILS.formatRupiah(tax.totalPajak)} | Bersih: ${TAX_UTILS.formatRupiah(tax.bersih)})</span>` : ''}
        </div>

        <div class="ttd-grid" style="margin-top:24px;">
          <div class="ttd-col" style="width:34%;">
            <div>Mengetahui / Setuju Dibayar,</div>
            <div>Kepala Sekolah</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${profile.ksNama}</div>
            <div>NIP. ${profile.ksNip || '-'}</div>
          </div>
          <div class="ttd-col" style="width:33%;">
            <div>Lunas Dibayar,</div>
            <div>Bendahara BOSP</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${profile.bendNama}</div>
            <div>NIP. ${profile.bendNip || '-'}</div>
          </div>
          <div class="ttd-col" style="width:33%;">
            <div>${profile.desa || profile.kabupaten}, ${tglStr}</div>
            <div>Yang Menerima,</div>
            ${perluMeterai ? `<div class="meterai-box">METERAI<br/>Rp10.000</div>` : `<div class="ttd-space"></div>`}
            <div style="font-weight:bold; text-decoration:underline;">${penerimaNama}</div>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * DOKUMEN 2: LEMBAR A2 (TANDA BUKTI PENGELUARAN)
   */
  doc2_LembarA2(tx, ctx) {
    const { profile, year, vendor, tax } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const penerima = vendor ? `${vendor.nama} (${vendor.pimpinan})` : (tx.recipients?.[0]?.nama || 'Terlampir');

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:12px;">
          <div style="font-size:13pt; font-weight:bold; text-decoration:underline;">TANDA BUKTI PENGELUARAN (LEMBAR A2)</div>
          <div style="font-size:10.5pt; font-weight:bold;">TAHUN ANGGARAN ${year}</div>
        </div>

        <table class="spj-table">
          <tr>
            <td style="width:32%; font-weight:bold;">Nomor Bukti Kas (BKU)</td>
            <td>${tx.noBukti || '-'}</td>
          </tr>
          <tr>
            <td style="font-weight:bold;">Tanggal Transaksi</td>
            <td>${tglStr}</td>
          </tr>
          <tr>
            <td style="font-weight:bold;">Kode Kegiatan / Sub Kegiatan</td>
            <td>${tx.kodeKegiatan || '-'}</td>
          </tr>
          <tr>
            <td style="font-weight:bold;">Kode Rekening Belanja</td>
            <td>${tx.kodeRekening || '-'}</td>
          </tr>
          <tr>
            <td style="font-weight:bold;">Uraian Pengeluaran</td>
            <td>${tx.uraian}</td>
          </tr>
          <tr>
            <td style="font-weight:bold;">Nama Penerima / Penyedia</td>
            <td>${penerima}</td>
          </tr>
        </table>

        <table class="spj-table" style="margin-top:14px;">
          <thead>
            <tr>
              <th style="width:65%;">Uraian Perhitungan Pembayaran</th>
              <th style="width:35%;">Jumlah (Rp)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Jumlah Kotor (Bruto)</strong></td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.bruto)}</td>
            </tr>
            <tr>
              <td style="padding-left:20px;">Potongan PPN</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.ppn)}</td>
            </tr>
            <tr>
              <td style="padding-left:20px;">Potongan PPh Pasal 21</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.pph21)}</td>
            </tr>
            <tr>
              <td style="padding-left:20px;">Potongan PPh Pasal 22</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.pph22)}</td>
            </tr>
            <tr>
              <td style="padding-left:20px;">Potongan PPh Pasal 23</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.pph23)}</td>
            </tr>
            <tr>
              <td style="padding-left:20px;">Potongan Pajak Daerah / PB1</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.pb1)}</td>
            </tr>
            <tr>
              <td><strong>Jumlah Potongan Pajak</strong></td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.totalPajak)}</td>
            </tr>
            <tr style="background:#f1f5f9;">
              <td><strong>JUMLAH BERSIH YANG DIBAYARKAN</strong></td>
              <td style="text-align:right; font-weight:bold; font-size:11.5pt;">${TAX_UTILS.formatRupiah(tax.bersih)}</td>
            </tr>
          </tbody>
        </table>

        <div class="terbilang-box" style="margin-top:10px;">
          Terbilang Bersih: # ${TAX_UTILS.terbilangRupiah(tax.bersih)} #
        </div>

        ${this.renderSignatureBlock(profile, tglStr, 'Bendahara Dana BOSP', profile.bendNama, profile.bendNip, false)}
      </div>
    `;
  },

  /**
   * DOKUMEN 3: NOTA PESANAN BARANG / JASA
   */
  doc3_NotaPesanan(tx, ctx) {
    const { profile, vendor, nomorNota, items } = ctx;
    const tglPesan = TAX_UTILS.formatTanggalIndo(tx.tanggalPesan || tx.tanggal);
    const tglKirim = TAX_UTILS.formatTanggalIndo(tx.tanggal);

    const rowsHtml = items.map((item, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${item.nama}</td>
        <td style="text-align:center;">${item.vol} ${item.satuan}</td>
        <td style="text-align:right;">${TAX_UTILS.formatAngka(item.harga)}</td>
        <td style="text-align:right;">${TAX_UTILS.formatAngka(item.vol * item.harga)}</td>
      </tr>
    `).join('');

    const total = items.reduce((sum, it) => sum + (it.vol * it.harga), 0);

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <table class="spj-form-table" style="margin-bottom:10px;">
          <tr>
            <td style="width:15%;">Nomor</td><td style="width:2%;">:</td><td style="width:43%;"><strong>${nomorNota}</strong></td>
            <td style="width:40%; text-align:right;">${profile.desa || profile.kabupaten}, ${tglPesan}</td>
          </tr>
          <tr>
            <td>Lampiran</td><td>:</td><td>-</td>
            <td>Kepada Yth.</td>
          </tr>
          <tr>
            <td>Perihal</td><td>:</td><td><strong>Pesanan Barang / Jasa</strong></td>
            <td><strong>${vendor ? vendor.nama : 'Penyedia Barang/Jasa'}</strong></td>
          </tr>
          <tr>
            <td></td><td></td><td></td>
            <td>di ${vendor ? vendor.alamat : 'Tempat'}</td>
          </tr>
        </table>

        <p style="margin-top:12px;">Dengan hormat,</p>
        <p style="text-align:justify;">
          Untuk keperluan operasional kegiatan sekolah pada <strong>${profile.namaSekolah}</strong>, bersama ini kami memesan barang/jasa dengan rincian sebagai berikut:
        </p>

        <table class="spj-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:44%;">Nama Barang / Spesifikasi</th>
              <th style="width:14%;">Volume</th>
              <th style="width:18%;">Harga Satuan (Rp)</th>
              <th style="width:18%;">Jumlah Harga (Rp)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr>
              <td colspan="4" style="text-align:right; font-weight:bold;">TOTAL PESANAN</td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(total)}</td>
            </tr>
          </tbody>
        </table>

        <p style="margin-top:10px;">
          Barang/jasa tersebut harap dapat dikirimkan selambat-lambatnya pada tanggal <strong>${tglKirim}</strong> dalam kondisi baik dan sesuai spesifikasi. Atas kerja samanya kami ucapkan terima kasih.
        </p>

        ${this.renderSignatureBlock(profile, tglPesan, 'Pejabat Pembuat Komitmen / Kepala Sekolah', profile.ksNama, profile.ksNip, false)}
      </div>
    `;
  },

  /**
   * DOKUMEN 4: BERITA ACARA SERAH TERIMA (BAST)
   */
  doc4_BAST(tx, ctx) {
    const { profile, vendor, nomorBAST, items } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const narasiTanggal = TAX_UTILS.tanggalKeNarasiBAST(tx.tanggal);

    const rowsHtml = items.map((item, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${item.nama}</td>
        <td style="text-align:center;">${item.vol} ${item.satuan}</td>
        <td style="text-align:center;">Baik / Lengkap</td>
      </tr>
    `).join('');

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:12px;">
          <div style="font-size:13pt; font-weight:bold; text-decoration:underline;">BERITA ACARA SERAH TERIMA BARANG / JASA</div>
          <div style="font-size:10.5pt;">Nomor: <strong>${nomorBAST}</strong></div>
        </div>

        <p style="text-align:justify;">
          ${narasiTanggal}, kami yang bertanda tangan di bawah ini:
        </p>

        <table class="spj-form-table" style="margin-left:12px;">
          <tr>
            <td style="width:24%;">1. Nama</td><td style="width:2%;">:</td><td><strong>${vendor ? vendor.pimpinan : 'Pimpinan Penyedia'}</strong></td>
          </tr>
          <tr>
            <td>&nbsp;&nbsp;&nbsp;&nbsp;Jabatan / Toko</td><td>:</td><td>Pemilik / Pimpinan ${vendor ? vendor.nama : 'Penyedia Barang/Jasa'}</td>
          </tr>
          <tr>
            <td>&nbsp;&nbsp;&nbsp;&nbsp;Alamat</td><td>:</td><td>${vendor ? vendor.alamat : '-'}</td>
          </tr>
          <tr>
            <td colspan="3">Selanjutnya disebut sebagai <strong>PIHAK PERTAMA (Yang Menyerahkan)</strong>.</td>
          </tr>
          <tr><td colspan="3" style="height:6px;"></td></tr>
          <tr>
            <td>2. Nama</td><td>:</td><td><strong>${profile.pemeriksaNama || profile.ksNama}</strong></td>
          </tr>
          <tr>
            <td>&nbsp;&nbsp;&nbsp;&nbsp;NIP</td><td>:</td><td>${profile.pemeriksaNip || profile.ksNip || '-'}</td>
          </tr>
          <tr>
            <td>&nbsp;&nbsp;&nbsp;&nbsp;Jabatan</td><td>:</td><td>Pemeriksa / Penerima Barang ${profile.namaSekolah}</td>
          </tr>
          <tr>
            <td colspan="3">Selanjutnya disebut sebagai <strong>PIHAK KEDUA (Yang Menerima)</strong>.</td>
          </tr>
        </table>

        <p style="text-align:justify; margin-top:8px;">
          PIHAK PERTAMA telah menyerahkan hasil pekerjaan/pengadaan barang kepada PIHAK KEDUA, dan PIHAK KEDUA telah memeriksa serta menerima dengan baik rincian barang/jasa sebagai berikut:
        </p>

        <table class="spj-table">
          <thead>
            <tr>
              <th style="width:8%;">No</th>
              <th style="width:52%;">Nama Barang / Jasa</th>
              <th style="width:18%;">Volume</th>
              <th style="width:22%;">Kondisi Pemeriksaan</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <p style="text-align:justify;">
          Demikian Berita Acara Serah Terima ini dibuat dengan sebenarnya untuk dipergunakan sebagai kelengkapan pertanggungjawaban keuangan Dana BOSP.
        </p>

        <div class="ttd-grid">
          <div class="ttd-col">
            <div>PIHAK KEDUA</div>
            <div>Yang Menerima / Memeriksa,</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${profile.pemeriksaNama || profile.ksNama}</div>
            <div>NIP. ${profile.pemeriksaNip || profile.ksNip || '-'}</div>
          </div>
          <div class="ttd-col">
            <div>${profile.desa || profile.kabupaten}, ${tglStr}</div>
            <div>PIHAK PERTAMA</div>
            <div>Yang Menyerahkan (${vendor ? vendor.nama : 'Penyedia'}),</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${vendor ? vendor.pimpinan : '....................................'}</div>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * DOKUMEN 5: INVOICE / FAKTUR PENYEDIA
   */
  doc5_Invoice(tx, ctx) {
    const { profile, vendor, items, tax } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const noInv = tx.noInvoice || `INV/${tx.tanggal?.replace(/-/g, '') || '001'}`;

    const rowsHtml = items.map((item, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${item.nama}</td>
        <td style="text-align:center;">${item.vol} ${item.satuan}</td>
        <td style="text-align:right;">${TAX_UTILS.formatAngka(item.harga)}</td>
        <td style="text-align:right;">${TAX_UTILS.formatAngka(item.vol * item.harga)}</td>
      </tr>
    `).join('');

    const subtotal = items.reduce((sum, it) => sum + (it.vol * it.harga), 0);

    return `
      <div class="spj-sheet">
        <div style="border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:flex-start;">
          <div>
            <div style="font-size:15pt; font-weight:bold; text-transform:uppercase;">${vendor ? vendor.nama : 'TOKO / PENYEDIA BARANG'}</div>
            <div style="font-size:10pt;">${vendor ? vendor.alamat : 'Alamat Penyedia'}</div>
            <div style="font-size:9.5pt;">NPWP: ${vendor ? (vendor.npwp || '-') : '-'} • Status: ${vendor ? vendor.statusPKP : 'Non-PKP'}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:16pt; font-weight:bold; letter-spacing:1px;">INVOICE / FAKTUR</div>
            <div style="font-size:10pt;">No: <strong>${noInv}</strong></div>
            <div style="font-size:10pt;">Tanggal: ${tglStr}</div>
          </div>
        </div>

        <div style="margin-bottom:12px;">
          <div>Kepada Yth:</div>
          <div style="font-weight:bold;">Bendahara Dana BOSP ${profile.namaSekolah}</div>
          <div>${profile.alamat}, ${profile.kecamatan}, ${profile.kabupaten}</div>
        </div>

        <table class="spj-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:44%;">Deskripsi Barang / Jasa</th>
              <th style="width:14%;">Qty</th>
              <th style="width:18%;">Harga Satuan (Rp)</th>
              <th style="width:18%;">Total (Rp)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr>
              <td colspan="4" style="text-align:right; font-weight:bold;">Subtotal</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(subtotal)}</td>
            </tr>
            <tr>
              <td colspan="4" style="text-align:right;">PPN (${vendor?.statusPKP === 'PKP' ? 'Termasuk/Dipungut' : 'Non-PKP'})</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.ppn)}</td>
            </tr>
            <tr style="background:#f1f5f9;">
              <td colspan="4" style="text-align:right; font-weight:bold; font-size:11.5pt;">GRAND TOTAL TAGIHAN</td>
              <td style="text-align:right; font-weight:bold; font-size:11.5pt;">${TAX_UTILS.formatRupiah(tx.pengeluaran)}</td>
            </tr>
          </tbody>
        </table>

        <div class="terbilang-box" style="margin-top:10px;">
          Terbilang: # ${TAX_UTILS.terbilangRupiah(tx.pengeluaran)} #
        </div>

        <div class="ttd-grid" style="margin-top:30px;">
          <div class="ttd-col">
            <div>Penerima Barang,</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${profile.bendNama}</div>
            <div>Bendahara BOSP</div>
          </div>
          <div class="ttd-col">
            <div>Hormat Kami,</div>
            <div>${vendor ? vendor.nama : 'Penyedia'}</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${vendor ? vendor.pimpinan : '....................................'}</div>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * DOKUMEN 6: TANDA TERIMA HONORARIUM
   */
  doc6_TandaTerimaHonor(tx, ctx) {
    const { profile, year } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const list = (tx.recipients && tx.recipients.length > 0)
      ? tx.recipients
      : [{ nama: 'Penerima Honor 1', jabatan: 'Narasumber / Pelatih', vol: 1, satuan: 'Keg', tarif: tx.pengeluaran, pphRate: 0 }];

    let sumBruto = 0;
    let sumPph = 0;
    let sumBersih = 0;

    const rowsHtml = list.map((r, idx) => {
      const bruto = Math.round((Number(r.vol) || 1) * (Number(r.tarif) || 0));
      const pph = Math.round(bruto * ((Number(r.pphRate) || 0) / 100));
      const bersih = bruto - pph;
      sumBruto += bruto;
      sumPph += pph;
      sumBersih += bersih;

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${r.nama}</strong><br/><span style="font-size:9pt;">${r.jabatan || '-'}</span></td>
          <td style="text-align:center;">${r.vol} ${r.satuan || 'JP'}</td>
          <td style="text-align:right;">${TAX_UTILS.formatAngka(r.tarif)}</td>
          <td style="text-align:right;">${TAX_UTILS.formatAngka(bruto)}</td>
          <td style="text-align:right;">${TAX_UTILS.formatAngka(pph)}</td>
          <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatAngka(bersih)}</td>
          <td style="height:34px;">${idx + 1}. ............</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:12px;">
          <div style="font-size:12.5pt; font-weight:bold; text-decoration:underline;">DAFTAR PENERIMAAN HONORARIUM</div>
          <div style="font-size:10.5pt; font-weight:bold; margin-top:2px;">${tx.uraian.toUpperCase()}</div>
          <div style="font-size:10pt;">Tahun Anggaran ${year} • Kode Rekening: ${tx.kodeRekening}</div>
        </div>

        <table class="spj-table" style="font-size:9.5pt;">
          <thead>
            <tr>
              <th style="width:5%;">No</th>
              <th style="width:24%;">Nama & Jabatan</th>
              <th style="width:9%;">Vol</th>
              <th style="width:12%;">Satuan (Rp)</th>
              <th style="width:13%;">Jumlah Kotor</th>
              <th style="width:11%;">PPh 21</th>
              <th style="width:13%;">Diterima Bersih</th>
              <th style="width:13%;">Tanda Tangan</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr style="background:#f1f5f9; font-weight:bold;">
              <td colspan="4" style="text-align:center;">JUMLAH TOTAL</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(sumBruto)}</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(sumPph)}</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(sumBersih)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>

        <div class="terbilang-box" style="margin-top:8px;">
          Terbilang Kotor: # ${TAX_UTILS.terbilangRupiah(sumBruto)} #
        </div>

        ${this.renderSignatureBlock(profile, tglStr, 'Lunas Dibayar, Bendahara BOSP', profile.bendNama, profile.bendNip, false)}
      </div>
    `;
  },

  /**
   * DOKUMEN 7: TANDA TERIMA SPPD (PERJALANAN DINAS)
   */
  doc7_SPPD(tx, ctx) {
    const { profile, year, nomorSPPD } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const sppd = tx.sppd || {};
    const pelaksana = sppd.nama || profile.ksNama;
    const tujuan = sppd.tujuan || 'Dinas Pendidikan Kabupaten/Kota';
    const lama = Number(sppd.lama) || 1;
    const harian = Number(sppd.harian) || 0;
    const transport = Number(sppd.transport) || tx.pengeluaran;
    const penginapan = Number(sppd.penginapan) || 0;
    const total = harian + transport + penginapan;

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:14px;">
          <div style="font-size:13pt; font-weight:bold; text-decoration:underline;">RINCIAN BIAYA & TANDA TERIMA PERJALANAN DINAS (SPPD)</div>
          <div style="font-size:10.5pt;">Nomor SPPD: <strong>${nomorSPPD}</strong> • Tahun Anggaran ${year}</div>
        </div>

        <table class="spj-form-table" style="margin-bottom:10px;">
          <tr><td style="width:28%;">Nama Pelaksana</td><td style="width:2%;">:</td><td><strong>${pelaksana}</strong></td></tr>
          <tr><td>Maksud Perjalanan Dinas</td><td>:</td><td>${tx.uraian}</td></tr>
          <tr><td>Tempat Tujuan</td><td>:</td><td>${tujuan}</td></tr>
          <tr><td>Tanggal Pelaksanaan</td><td>:</td><td>${tglStr} (${lama} Hari)</td></tr>
          <tr><td>Kode Rekening</td><td>:</td><td>${tx.kodeRekening}</td></tr>
        </table>

        <table class="spj-table">
          <thead>
            <tr>
              <th style="width:8%;">No</th>
              <th style="width:52%;">Perincian Biaya Perjalanan Dinas</th>
              <th style="width:20%;">Keterangan</th>
              <th style="width:20%;">Jumlah (Rp)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="text-align:center;">1</td>
              <td>Uang Harian Perjalanan Dinas (${lama} Hari)</td>
              <td style="text-align:center;">Sesuai Standar</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(harian)}</td>
            </tr>
            <tr>
              <td style="text-align:center;">2</td>
              <td>Biaya Transportasi / BBM / Tiket PP</td>
              <td style="text-align:center;">Riil / At Cost</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(transport)}</td>
            </tr>
            <tr>
              <td style="text-align:center;">3</td>
              <td>Biaya Penginapan / Hotel</td>
              <td style="text-align:center;">Riil</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(penginapan)}</td>
            </tr>
            <tr style="background:#f1f5f9; font-weight:bold;">
              <td colspan="3" style="text-align:right;">JUMLAH DITERIMA</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(total)}</td>
            </tr>
          </tbody>
        </table>

        <div class="terbilang-box" style="margin-top:8px;">
          Terbilang: # ${TAX_UTILS.terbilangRupiah(total)} #
        </div>

        <div class="ttd-grid">
          <div class="ttd-col">
            <div>Telah dibayar sejumlah uang tersebut di atas,</div>
            <div>Bendahara Dana BOSP</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${profile.bendNama}</div>
            <div>NIP. ${profile.bendNip || '-'}</div>
          </div>
          <div class="ttd-col">
            <div>${profile.desa || profile.kabupaten}, ${tglStr}</div>
            <div>Yang Menerima / Pelaksana SPPD,</div>
            <div class="ttd-space"></div>
            <div style="font-weight:bold; text-decoration:underline;">${pelaksana}</div>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * DOKUMEN 8: DOKUMENTASI KEGIATAN / BARANG
   */
  doc8_Dokumentasi(tx, ctx) {
    const { profile, year } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const photos = tx.photos || [];

    const cardsHtml = photos.length > 0
      ? photos.map((p, i) => `
          <div class="foto-card">
            <img src="${p.dataUrl}" alt="Foto ${i + 1}" />
            <div class="caption">${p.caption || `Dokumentasi Kegiatan ${i + 1}`}</div>
          </div>
        `).join('')
      : `
          <div class="foto-card" style="grid-column: span 2; padding:40px; color:#64748b;">
            Belum ada foto kegiatan yang diunggah. Klik tombol <strong>Lengkapi Rincian / Foto</strong> untuk melampirkan 2–4 foto.
          </div>
        `;

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:10px;">
          <div style="font-size:13pt; font-weight:bold; text-decoration:underline;">DOKUMENTASI KEGIATAN / BUKTI FISIK BARANG</div>
          <div style="font-size:10pt;">Tahun Anggaran ${year} • Tanggal: ${tglStr}</div>
        </div>

        <table class="spj-form-table" style="font-size:10pt;">
          <tr><td style="width:22%; font-weight:bold;">Nama Kegiatan / Belanja</td><td style="width:2%;">:</td><td>${tx.uraian}</td></tr>
          <tr><td style="font-weight:bold;">No. Bukti / Rekening</td><td>:</td><td>${tx.noBukti} / ${tx.kodeRekening}</td></tr>
        </table>

        <div class="foto-grid">
          ${cardsHtml}
        </div>

        ${this.renderSignatureBlock(profile, tglStr, 'Pelaksana / Bendahara BOSP', profile.bendNama, profile.bendNip, false)}
      </div>
    `;
  },

  /**
   * DOKUMEN 9: TANDA TERIMA UPAH JASA / TUKANG
   */
  doc9_UpahJasa(tx, ctx) {
    const { profile, year } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);
    const list = (tx.recipients && tx.recipients.length > 0)
      ? tx.recipients
      : [{ nama: 'Pekerja / Tukang 1', jabatan: 'Tukang / Pekerja Harian', vol: 1, satuan: 'HOK', tarif: tx.pengeluaran, pphRate: 0 }];

    let sumBruto = 0;
    let sumPph = 0;
    let sumBersih = 0;

    const rowsHtml = list.map((r, idx) => {
      const bruto = Math.round((Number(r.vol) || 1) * (Number(r.tarif) || 0));
      const pph = Math.round(bruto * ((Number(r.pphRate) || 0) / 100));
      const bersih = bruto - pph;
      sumBruto += bruto;
      sumPph += pph;
      sumBersih += bersih;

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${r.nama}</strong></td>
          <td>${r.jabatan || 'Pekerja Harian'}</td>
          <td style="text-align:center;">${r.vol} ${r.satuan || 'HOK'}</td>
          <td style="text-align:right;">${TAX_UTILS.formatAngka(r.tarif)}</td>
          <td style="text-align:right;">${TAX_UTILS.formatAngka(bruto)}</td>
          <td style="text-align:right;">${TAX_UTILS.formatAngka(pph)}</td>
          <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatAngka(bersih)}</td>
          <td style="height:34px;">${idx + 1}. ............</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:12px;">
          <div style="font-size:12.5pt; font-weight:bold; text-decoration:underline;">DAFTAR TANDA TERIMA UPAH KERJA / JASA TENAGA</div>
          <div style="font-size:10.5pt; font-weight:bold;">${tx.uraian.toUpperCase()}</div>
          <div style="font-size:10pt;">Tahun Anggaran ${year} • Kode Rekening: ${tx.kodeRekening}</div>
        </div>

        <table class="spj-table" style="font-size:9.5pt;">
          <thead>
            <tr>
              <th style="width:5%;">No</th>
              <th style="width:18%;">Nama Pekerja</th>
              <th style="width:15%;">Jenis Pekerjaan</th>
              <th style="width:9%;">Vol</th>
              <th style="width:11%;">Upah/Hari</th>
              <th style="width:11%;">Upah Kotor</th>
              <th style="width:9%;">PPh 21</th>
              <th style="width:11%;">Diterima</th>
              <th style="width:11%;">Tanda Tangan</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr style="background:#f1f5f9; font-weight:bold;">
              <td colspan="5" style="text-align:center;">TOTAL UPAH PEKERJA</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(sumBruto)}</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(sumPph)}</td>
              <td style="text-align:right;">${TAX_UTILS.formatAngka(sumBersih)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>

        <div class="terbilang-box" style="margin-top:8px;">
          Terbilang: # ${TAX_UTILS.terbilangRupiah(sumBersih)} #
        </div>

        ${this.renderSignatureBlock(profile, tglStr, 'Lunas Dibayar, Bendahara BOSP', profile.bendNama, profile.bendNip, false)}
      </div>
    `;
  },

  /**
   * DOKUMEN 10: LEMBAR PERHITUNGAN & BUKTI PUNGUT/SETOR PAJAK
   */
  doc10_Pajak(tx, ctx) {
    const { profile, year, vendor, tax } = ctx;
    const tglStr = TAX_UTILS.formatTanggalIndo(tx.tanggal);

    return `
      <div class="spj-sheet">
        ${this.renderKopSurat(profile)}
        <div style="text-align:center; margin-bottom:14px;">
          <div style="font-size:13pt; font-weight:bold; text-decoration:underline;">LEMBAR PERHITUNGAN & BUKTI PEMUNGUTAN / PENYETORAN PAJAK</div>
          <div style="font-size:10.5pt;">DANA BOSP TAHUN ANGGARAN ${year}</div>
        </div>

        <table class="spj-form-table">
          <tr><td style="width:28%; font-weight:bold;">No. Bukti BKU</td><td style="width:2%;">:</td><td>${tx.noBukti}</td></tr>
          <tr><td style="font-weight:bold;">Tanggal Transaksi</td><td>:</td><td>${tglStr}</td></tr>
          <tr><td style="font-weight:bold;">Uraian Transaksi</td><td>:</td><td>${tx.uraian}</td></tr>
          <tr><td style="font-weight:bold;">Wajib Pajak / Rekanan</td><td>:</td><td>${vendor ? `${vendor.nama} (NPWP: ${vendor.npwp || '-'})` : 'Penerima Terlampir'}</td></tr>
          <tr><td style="font-weight:bold;">Dasar Regulasi Pajak</td><td>:</td><td>${tax.keterangan}</td></tr>
        </table>

        <table class="spj-table" style="margin-top:12px;">
          <thead>
            <tr>
              <th>Jenis Pajak</th>
              <th>Dasar Pengenaan / Bruto</th>
              <th>Jumlah Pajak (Rp)</th>
              <th>Kode Billing & NTPN Setor</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>PPN (Pajak Pertambahan Nilai)</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.bruto)}</td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.ppn)}</td>
              <td rowspan="5" style="vertical-align:middle; text-align:center;">
                <div><strong>Kode Billing:</strong><br/>${tx.kodeBilling || 'Belum Diisi'}</div>
                <div style="margin-top:8px;"><strong>NTPN:</strong><br/>${tx.ntpn || 'Belum Diisi'}</div>
              </td>
            </tr>
            <tr>
              <td>PPh Pasal 21</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.bruto)}</td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.pph21)}</td>
            </tr>
            <tr>
              <td>PPh Pasal 22</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.bruto)}</td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.pph22)}</td>
            </tr>
            <tr>
              <td>PPh Pasal 23</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.bruto)}</td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.pph23)}</td>
            </tr>
            <tr>
              <td>Pajak Daerah / PB1 Restoran</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.bruto)}</td>
              <td style="text-align:right; font-weight:bold;">${TAX_UTILS.formatRupiah(tax.pb1)}</td>
            </tr>
            <tr style="background:#f1f5f9; font-weight:bold;">
              <td colspan="2" style="text-align:right;">TOTAL PAJAK DIPUNGUT / DIPOTONG</td>
              <td style="text-align:right;">${TAX_UTILS.formatRupiah(tax.totalPajak)}</td>
              <td style="text-align:center;">Status: ${tx.ntpn ? 'SUDAH SETOR' : 'TERCATAT'}</td>
            </tr>
          </tbody>
        </table>

        <div class="terbilang-box" style="margin-top:8px;">
          Terbilang Total Pajak: # ${TAX_UTILS.terbilangRupiah(tax.totalPajak)} #
        </div>

        ${this.renderSignatureBlock(profile, tglStr, 'Bendahara / Pemungut Pajak BOSP', profile.bendNama, profile.bendNip, false)}
      </div>
    `;
  }
};
