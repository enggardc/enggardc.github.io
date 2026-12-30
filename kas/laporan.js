// Membuat laporan Excel dan PDF. Pustakanya baru dimuat saat tombol ditekan.
window.Laporan = (() => {
  const muat = {};
  const skrip = f => muat[f] ??= new Promise((ok, gagal) => {
    const s = document.createElement('script');
    s.src = 'pustaka/' + f; s.onload = ok;
    s.onerror = () => { delete muat[f]; s.remove(); gagal(new Error(f)); };
    document.head.append(s);
  });
  const unduh = (isi, jenis, nama) => {
    const u = URL.createObjectURL(new Blob([isi], { type: jenis })), a = document.createElement('a');
    a.href = u; a.download = nama; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  };
  const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const rp = n => (n < 0 ? '-' : '') + 'Rp' + nf.format(Math.abs(n));
  const tgl = s => s.split('-').reverse().join('/');
  const jml = (a, j) => a.reduce((s, t) => s + (t.jenis === j ? t.jumlah : 0), 0);
  const rekap = (a, j) => {
    const m = {};
    for (const t of a) if (t.jenis === j) m[t.kategori] = (m[t.kategori] || 0) + t.jumlah;
    return Object.entries(m).sort((p, q) => q[1] - p[1]);
  };

  // d = { judul, periode, dicetak, awal, baris (urut tanggal), dana: null | { total, bmt, bri }, nama }
  async function excel(d) {
    await skrip('exceljs.min.js');
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Laporan', {
      views: [{ state: 'frozen', ySplit: 6 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '6:6' },
    });
    const RP = '#,##0;[Red]-#,##0', garis = { style: 'thin', color: { argb: 'FFBFC5CA' } }, kotak = { top: garis, bottom: garis, left: garis, right: garis };
    const isi = (r, w) => r.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: w } }; });
    const kepala = r => { r.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }; isi(r, 'FF101418'); r.eachCell(c => { c.alignment = { vertical: 'middle', wrapText: true, horizontal: /\(Rp\)/.test(c.value) ? 'right' : 'left' }; }); };
    ws.columns = [5, 13, 48, 30, 18, 16, 16, 17, 18].map(width => ({ width }));
    ws.getCell('A1').value = d.judul; ws.getCell('A1').font = { name: 'Calibri', bold: true, size: 15 };
    ws.getCell('A2').value = 'Periode: ' + d.periode;
    ws.getCell('A3').value = 'Dicetak: ' + d.dicetak;
    kepala(Object.assign(ws.getRow(6), { values: ['No', 'Tanggal', 'Keterangan', 'Kategori', 'No. bukti', 'Masuk (Rp)', 'Keluar (Rp)', 'Saldo (Rp)', 'Ket. tanggal'] }));
    ws.getRow(7).values = ['', '', 'Saldo sebelum periode ini', '', '', null, null, d.awal, ''];
    let r = 7, saldo = d.awal;
    d.baris.forEach((t, i) => {
      r++; const masuk = t.jenis === 'masuk'; saldo += masuk ? t.jumlah : -t.jumlah;
      const [y, m, h] = t.tanggal.split('-');
      ws.getRow(r).values = [i + 1, new Date(Date.UTC(y, m - 1, h)), t.ket || t.kategori, t.kategori, t.bukti || '', masuk ? t.jumlah : null, masuk ? null : t.jumlah,
        { formula: `H${r - 1}+F${r}-G${r}`, result: saldo }, t.perkiraan ? 'Perkiraan' : ''];
    });
    const akhir = r, jm = jml(d.baris, 'masuk'), jk = jml(d.baris, 'keluar'), T = r + 1;
    ws.getRow(T).values = ['', '', 'Jumlah', '', '', { formula: `SUM(F7:F${akhir})`, result: jm }, { formula: `SUM(G7:G${akhir})`, result: jk }, { formula: `H${akhir}`, result: saldo }, ''];
    for (let i = 7; i <= T; i++) for (let k = 1; k <= 9; k++) {
      const c = ws.getCell(i, k); c.border = kotak; c.alignment = { vertical: 'top', wrapText: k === 3 || k === 4 };
      if (k === 2) c.numFmt = 'dd/mm/yyyy'; if (k > 5 && k < 9) c.numFmt = RP;
    }
    ws.getRow(T).font = { name: 'Calibri', size: 11, bold: true }; isi(ws.getRow(T), 'FFFFD84A');

    const w2 = wb.addWorksheet('Rekap', { pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    w2.columns = [{ width: 42 }, { width: 20 }];
    const tambah = (a, b) => { const x = w2.addRow([a, b]); x.getCell(2).numFmt = RP; return x; };
    w2.addRow([d.judul]).font = { name: 'Calibri', bold: true, size: 15 }; w2.addRow(['Periode: ' + d.periode]); w2.addRow([]);
    kepala(w2.addRow(['Ringkasan', 'Jumlah (Rp)']));
    tambah('Saldo sebelum periode ini', { formula: 'Laporan!H7', result: d.awal });
    tambah('Pemasukan', { formula: `Laporan!F${T}`, result: jm });
    tambah('Pengeluaran', { formula: `Laporan!G${T}`, result: jk });
    tambah('Saldo akhir', { formula: 'B5+B6-B7', result: saldo }).font = { name: 'Calibri', size: 11, bold: true };
    for (const [j, nama, kol] of [['masuk', 'Pemasukan per kategori', 'F'], ['keluar', 'Pengeluaran per kategori', 'G']]) {
      const a = rekap(d.baris, j); if (!a.length) continue;
      w2.addRow([]); kepala(w2.addRow([nama, 'Jumlah (Rp)']));
      for (const [k, n] of a) { const x = w2.rowCount + 1; tambah(k, { formula: `SUMIFS(Laporan!${kol}$8:${kol}$${akhir},Laporan!D$8:D$${akhir},A${x})`, result: n }); }
    }
    if (d.dana) {
      w2.addRow([]); kepala(w2.addRow(['Posisi dana saat dicetak', 'Jumlah (Rp)']));
      tambah('BMT', d.dana.bmt); tambah('BRI Koprodi', d.dana.bri);
      const x = w2.rowCount; tambah('Dana total', { formula: `B${x - 1}+B${x}`, result: d.dana.total }).font = { name: 'Calibri', size: 11, bold: true };
    }
    unduh(await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', d.nama + '.xlsx');
  }

  async function pdf(d) {
    await skrip('jspdf.umd.min.js'); await skrip('jspdf.plugin.autotable.min.js');
    // Huruf bawaan PDF hanya mengenal aksara Latin.
    const s = x => String(x ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/gu, '');
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), hitam = [16, 20, 24], kuning = [255, 216, 74], K = 14, L = 182;
    doc.setProperties({ title: d.judul + ' ' + d.periode });
    doc.setFont('helvetica', 'bold').setFontSize(16).text(s(d.judul), K, 18);
    doc.setFont('helvetica', 'normal').setFontSize(10).text('Periode: ' + s(d.periode), K, 25).text('Dicetak: ' + s(d.dicetak), K + L, 25, { align: 'right' });
    const jm = jml(d.baris, 'masuk'), jk = jml(d.baris, 'keluar'), dasar = { margin: { left: K, right: K, top: 14, bottom: 16 }, theme: 'grid', rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.6, textColor: hitam, lineColor: [205, 210, 215], lineWidth: 0.15 }, headStyles: { fillColor: hitam, textColor: 255 } };
    const kartu = (y, a) =>
      doc.autoTable({ ...dasar, startY: y, head: [a.map(x => x[0])], body: [a.map(x => rp(x[1]))], theme: 'plain',
          headStyles: { fontStyle: 'normal', fontSize: 9, fillColor: kuning, textColor: hitam, cellPadding: { top: 2.5, left: 3, right: 2, bottom: 0 } },
          bodyStyles: { fontStyle: 'bold', fontSize: 11.5, fillColor: kuning, cellPadding: { top: 0.5, left: 3, right: 2, bottom: 2.5 } },
          columnStyles: Object.fromEntries(a.map((_, i) => [i, { cellWidth: L / a.length }])) });
    const y = () => doc.lastAutoTable.finalY;
    kartu(30, [['Saldo sebelumnya', d.awal], ['Pemasukan', jm], ['Pengeluaran', jk], ['Saldo akhir', d.awal + jm - jk]]);
    if (d.dana) kartu(y() + 3, [['Dana total saat dicetak', d.dana.total], ['BMT', d.dana.bmt], ['BRI Koprodi', d.dana.bri]]);
    let saldo = d.awal;
    const kanan = { halign: 'right', cellWidth: 23 };
    doc.autoTable({ ...dasar, startY: y() + 6,
      head: [['No', 'Tanggal', 'Keterangan', 'Kategori', 'Masuk', 'Keluar', 'Saldo']],
      body: d.baris.map((t, i) => { const m = t.jenis === 'masuk'; saldo += m ? t.jumlah : -t.jumlah;
        return [i + 1, tgl(t.tanggal) + (t.perkiraan ? '*' : ''), s(t.ket || t.kategori) + (t.bukti ? '\nBukti: ' + s(t.bukti) : ''), s(t.kategori), m ? nf.format(t.jumlah) : '', m ? '' : nf.format(t.jumlah), nf.format(saldo)]; }),
      foot: [['', '', 'Jumlah', '', nf.format(jm), nf.format(jk), nf.format(d.awal + jm - jk)]], showFoot: 'lastPage', footStyles: { fillColor: kuning, textColor: hitam },
      columnStyles: { 0: { cellWidth: 9, halign: 'right' }, 1: { cellWidth: 20 }, 3: { cellWidth: 32 }, 4: kanan, 5: kanan, 6: kanan },
      didParseCell: c => { if (c.section !== 'body' && (c.column.index > 3 || !c.column.index)) c.cell.styles.halign = 'right'; } });
    let b = y() + 5;
    if (d.baris.some(t => t.perkiraan)) { if (b > 280) { doc.addPage(); b = 18; } doc.setFontSize(8.5).text('* Tanggal perkiraan.', K, b); b += 5; }
    // Dua rekap berdampingan.
    const rk = [['Pemasukan per kategori', rekap(d.baris, 'masuk')], ['Pengeluaran per kategori', rekap(d.baris, 'keluar')]].filter(x => x[1].length);
    if (b + 9 + Math.max(...rk.map(x => x[1].length)) * 7 > 280) { doc.addPage(); b = 14; }
    const hal = doc.getCurrentPageInfo().pageNumber;
    rk.forEach(([nama, a], i) => {
      doc.setPage(hal);
      doc.autoTable({ ...dasar, startY: b, margin: { ...dasar.margin, left: K + i * 94 }, tableWidth: 88, head: [[nama, 'Jumlah']], body: a.map(([k, n]) => [s(k), rp(n)]),
        columnStyles: { 1: { cellWidth: 28 } }, didParseCell: c => { if (c.column.index === 1) c.cell.styles.halign = 'right'; } });
    });
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8.5).text(`Halaman ${i} dari ${n}`, K + L, 288, { align: 'right' });
    unduh(doc.output('blob'), 'application/pdf', d.nama + '.pdf');
  }
  return { excel, pdf };
})();
