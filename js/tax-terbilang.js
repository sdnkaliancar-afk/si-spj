/**
 * SI-SPJ BOSP — Modul Terbilang Rupiah, Narasi Tanggal Indonesia & Kalkulator Pajak
 */

const TAX_UTILS = {
  /**
   * Konversi Angka ke Kalimat Terbilang Bahasa Indonesia
   */
  terbilangAngka(nilai) {
    const angka = Math.floor(Math.abs(Number(nilai) || 0));
    const bilangan = [
      '', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima',
      'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'
    ];

    if (angka < 12) {
      return bilangan[angka];
    } else if (angka < 20) {
      return this.terbilangAngka(angka - 10) + ' Belas';
    } else if (angka < 100) {
      return this.terbilangAngka(Math.floor(angka / 10)) + ' Puluh ' + this.terbilangAngka(angka % 10);
    } else if (angka < 200) {
      return 'Seratus ' + this.terbilangAngka(angka - 100);
    } else if (angka < 1000) {
      return this.terbilangAngka(Math.floor(angka / 100)) + ' Ratus ' + this.terbilangAngka(angka % 100);
    } else if (angka < 2000) {
      return 'Seribu ' + this.terbilangAngka(angka - 1000);
    } else if (angka < 1000000) {
      return this.terbilangAngka(Math.floor(angka / 1000)) + ' Ribu ' + this.terbilangAngka(angka % 1000);
    } else if (angka < 1000000000) {
      return this.terbilangAngka(Math.floor(angka / 1000000)) + ' Juta ' + this.terbilangAngka(angka % 1000000);
    } else if (angka < 1000000000000) {
      return this.terbilangAngka(Math.floor(angka / 1000000000)) + ' Miliar ' + this.terbilangAngka(angka % 1000000000);
    }
    return '';
  },

  terbilangRupiah(nilai) {
    const num = Math.round(Number(nilai) || 0);
    if (num === 0) return 'Nol Rupiah';
    const hasil = this.terbilangAngka(num).replace(/\s+/g, ' ').trim();
    return `${hasil} Rupiah`;
  },

  formatRupiah(nilai) {
    const num = Math.round(Number(nilai) || 0);
    return 'Rp ' + num.toLocaleString('id-ID');
  },

  formatAngka(nilai) {
    const num = Math.round(Number(nilai) || 0);
    return num.toLocaleString('id-ID');
  },

  /**
   * Format Tanggal YYYY-MM-DD ke "12 Januari 2026"
   */
  formatTanggalIndo(isoDate) {
    if (!isoDate) return '-';
    const bulanNama = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const tahun = parts[0];
    const bulanIdx = parseInt(parts[1], 10) - 1;
    const hari = parseInt(parts[2], 10);
    return `${hari} ${bulanNama[bulanIdx] || parts[1]} ${tahun}`;
  },

  /**
   * Narasi Lengkap untuk BAST:
   * "Pada hari ini Senin tanggal Dua Belas bulan Januari tahun Dua Ribu Dua Puluh Enam"
   */
  tanggalKeNarasiBAST(isoDate) {
    if (!isoDate) return 'Pada hari ini ........ tanggal ........ bulan ........ tahun ........';
    const hariNama = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const bulanNama = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const d = new Date(isoDate + 'T00:00:00');
    if (isNaN(d.getTime())) return isoDate;

    const hari = hariNama[d.getDay()];
    const tglKata = this.terbilangAngka(d.getDate()).trim();
    const bulan = bulanNama[d.getMonth()];
    const tahunKata = this.terbilangAngka(d.getFullYear()).trim();

    return `Pada hari ini <strong>${hari}</strong> tanggal <strong>${tglKata}</strong> bulan <strong>${bulan}</strong> tahun <strong>${tahunKata}</strong>`;
  },

  /**
   * Kalkulator Pajak BOSP Berdasarkan Parameter Regulasi Fleksibel
   */
  hitungPajakTransaksi(nominalBruto, skema, rules, hasNPWP = true) {
    const bruto = Math.round(Number(nominalBruto) || 0);
    const batasBarang = Number(rules.batasPajakBarang) || 2000000;
    const tarifPPN = (Number(rules.tarifPPN) || 11) / 100;
    const tarifPPh22 = (Number(rules.tarifPPh22) || 1.5) / 100;
    const tarifPPh23 = (Number(rules.tarifPPh23) || 2) / 100;
    const tarifPB1 = (Number(rules.tarifPB1) || 10) / 100;

    let ppn = 0;
    let pph21 = 0;
    let pph22 = 0;
    let pph23 = 0;
    let pb1 = 0;
    let keterangan = 'Tidak dikenakan pemungutan/pemotongan pajak oleh bendahara.';

    switch (skema) {
      case 'BARANG_NON_SIPLAH_PKP':
        if (bruto > batasBarang) {
          const dpp = Math.round(bruto / (1 + tarifPPN));
          ppn = Math.round(dpp * tarifPPN);
          const rate22 = hasNPWP ? tarifPPh22 : tarifPPh22 * 2;
          pph22 = Math.round(dpp * rate22);
          keterangan = `Belanja Barang PKP > ${this.formatRupiah(batasBarang)}: Dipungut PPN & PPh 22.`;
        } else {
          keterangan = `Belanja Barang <= ${this.formatRupiah(batasBarang)}: Bebas pungut PPN/PPh 22 bendahara.`;
        }
        break;

      case 'BARANG_NON_SIPLAH_NON_PKP':
        if (bruto > batasBarang) {
          const rate22 = hasNPWP ? tarifPPh22 : tarifPPh22 * 2;
          pph22 = Math.round(bruto * rate22);
          keterangan = `Belanja Barang Non-PKP > ${this.formatRupiah(batasBarang)}: Dipungut PPh Pasal 22.`;
        } else {
          keterangan = `Belanja Barang Non-PKP <= ${this.formatRupiah(batasBarang)}: Tidak dipungut PPh 22.`;
        }
        break;

      case 'BARANG_SIPLAH':
        keterangan = 'Transaksi via SIPLah: PPN & PPh Pasal 22 dipungut dan disetor oleh Mitra SIPLah (PMK 58/2022).';
        break;

      case 'MAKAN_MINUM':
        pb1 = Math.round(bruto * tarifPB1);
        const rate23Mamin = hasNPWP ? tarifPPh23 : tarifPPh23 * 2;
        pph23 = Math.round(bruto * rate23Mamin);
        keterangan = `Belanja Makan/Minum Katering: Pajak Daerah/PB1 (${rules.tarifPB1}%) & PPh Pasal 23 (${hasNPWP ? rules.tarifPPh23 : rules.tarifPPh23 * 2}%).`;
        break;

      case 'JASA_BADAN':
        const rate23Jasa = hasNPWP ? tarifPPh23 : tarifPPh23 * 2;
        pph23 = Math.round(bruto * rate23Jasa);
        keterangan = `Jasa Pemeliharaan/Servis Badan Usaha: Dipotong PPh Pasal 23.`;
        break;

      case 'HONOR_PNS_GOL3':
        pph21 = Math.round(bruto * 0.05);
        keterangan = 'Honorarium ASN Golongan III: Dipotong PPh Pasal 21 Final 5%.';
        break;

      case 'HONOR_PNS_GOL4':
        pph21 = Math.round(bruto * 0.15);
        keterangan = 'Honorarium ASN Golongan IV: Dipotong PPh Pasal 21 Final 15%.';
        break;

      case 'HONOR_NON_ASN_NPWP':
        pph21 = Math.round(bruto * 0.5 * 0.05); // 50% x 5% = 2.5%
        keterangan = 'Honorarium/Upah Non-ASN (NPWP/NIK valid): PPh 21 (5% x 50% Bruto = 2,5%).';
        break;

      case 'HONOR_NON_ASN_NON_NPWP':
        pph21 = Math.round(bruto * 0.5 * 0.06); // 50% x 6% = 3%
        keterangan = 'Honorarium/Upah Non-ASN Tanpa NPWP: PPh 21 (6% x 50% Bruto = 3%).';
        break;

      default:
        keterangan = 'Tidak dikenakan potongan pajak.';
        break;
    }

    const totalPajak = ppn + pph21 + pph22 + pph23 + pb1;
    const bersih = bruto - totalPajak;

    return {
      bruto,
      ppn,
      pph21,
      pph22,
      pph23,
      pb1,
      totalPajak,
      bersih,
      keterangan
    };
  }
};
