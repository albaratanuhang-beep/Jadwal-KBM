/**
 * export.js - Export / Import / Print Module
 * Handles PDF, Excel, JSON export and import operations
 */

/**
 * Export data to JSON file
 */
async function exportToJSON() {
    try {
        const data = await exportAllData();
        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `JadwalKBM_Backup_${formatDateForFile(new Date())}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Data berhasil diexport ke JSON', 'success');
    } catch (err) {
        showToast('Gagal export data: ' + err.message, 'error');
    }
}

/**
 * Import data from JSON file
 */
function importFromJSON() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        try {
            const text = await file.text();
            const data = JSON.parse(text);

            if (!data.guru && !data.kelas && !data.mapel && !data.jadwal) {
                showToast('Format file tidak valid', 'error');
                return;
            }

            if (confirm('Import data akan menimpa data yang ada. Lanjutkan?')) {
                await importAllData(data);
                showToast('Data berhasil diimport', 'success');
                refreshCurrentPage();
            }
        } catch (err) {
            showToast('Gagal import data: ' + err.message, 'error');
        }
    };
    input.click();
}

/**
 * Format date for filename
 */
function formatDateForFile(date) {
    return date.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Generate printable schedule for kelas
 */
async function printJadwalKelas(kelasId, mingguKe, tahunAjaran, semester) {
    const allKelas = await getAllRecords(STORES.KELAS);
    let targetKelas = [];
    let titleContext = '';
    
    if (kelasId === 'all') {
        targetKelas = allKelas;
        titleContext = 'SEMUA KELAS';
    } else if (kelasId === 'all-x') {
        targetKelas = allKelas.filter(k => k.tingkat === 'X');
        titleContext = 'SEMUA KELAS X';
    } else if (kelasId === 'all-xi') {
        targetKelas = allKelas.filter(k => k.tingkat === 'XI');
        titleContext = 'SEMUA KELAS XI';
    } else if (kelasId === 'all-xii') {
        targetKelas = allKelas.filter(k => k.tingkat === 'XII');
        titleContext = 'SEMUA KELAS XII';
    } else {
        targetKelas = allKelas.filter(k => k.id === kelasId);
        titleContext = `KELAS ${targetKelas[0]?.nama}`;
    }

    const allMapel = await getAllRecords(STORES.MAPEL);
    const allGuru = await getAllRecords(STORES.GURU);
    const maxJam = parseInt(await getSetting('maxJam')) || 10;
    const maxJamJumat = parseInt(await getSetting('maxJamJumat')) || 6;
    
    const identitasStr = await getSetting('identitasSekolah');
    const identitas = identitasStr ? JSON.parse(identitasStr) : {};
    
    const mapelCodes = {};
    const guruCodes = {};
    let mapelCounter = 0;
    let guruCounter = 1;
    
    function getAlphabet(index) {
        let res = '';
        while (index >= 0) {
            res = String.fromCharCode(65 + (index % 26)) + res;
            index = Math.floor(index / 26) - 1;
        }
        return res;
    }
    
    // Kelompokkan mapel sesuai kelas yang dicetak
    const activeTingkat = new Set(targetKelas.map(k => k.tingkat));
    const filteredMapel = allMapel.filter(m => {
        if (!m.tingkat || m.tingkat === 'Semua Tingkat') return true;
        if (m.tingkat === 'X dan XI') return activeTingkat.has('X') || activeTingkat.has('XI');
        return activeTingkat.has(m.tingkat);
    });

    const mapelUmum = filteredMapel.filter(m => m.kategori !== 'jurusan');
    const mapelJurusan = filteredMapel.filter(m => m.kategori === 'jurusan');
    
    mapelUmum.forEach(m => { mapelCodes[m.id] = getAlphabet(mapelCounter++); });
    mapelJurusan.forEach(m => { mapelCodes[m.id] = getAlphabet(mapelCounter++); });
    allGuru.forEach(g => { guruCodes[g.id] = guruCounter++; });

    let html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Cetak Jadwal KBM</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Arial:wght@400;700&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 10mm; font-size: 9px; color: #000; }
        .print-title { text-align: center; margin-bottom: 15px; }
        .print-title h1 { font-size: 13px; font-weight: 700; margin-bottom: 2px; text-transform: uppercase; }
        .print-title h2 { font-size: 13px; font-weight: 700; margin-bottom: 2px; text-transform: uppercase; }
        .print-title p { font-size: 12px; font-weight: 700; text-transform: uppercase; }
        
        .class-block { margin-bottom: 5px; }
        .class-header { font-weight: 700; font-size: 10px; background: #e0e0e0; padding: 2px 5px; border: 1px solid #000; border-bottom: none; text-transform: uppercase; }
        .jadwal-table { width: 100%; border-collapse: collapse; text-align: center; table-layout: fixed; }
        .jadwal-table th, .jadwal-table td { border: 1px solid #000; padding: 1px; overflow: hidden; white-space: nowrap; height:15px; }
        .jadwal-table td.hdr { width: 70px; text-align: left; font-weight: 700; padding-left: 3px; background: #f5f5f5; font-size:8px; }
        
        .row-hari td { font-weight: 700; background: #e8e8e8; font-size:9px; }
        
        .legends-container { display: flex; justify-content: space-between; margin-top: 15px; align-items: flex-start; }
        .legend-box { border: 1px solid #000; flex: 1; margin-right: 10px; }
        .legend-box:last-child { margin-right: 0; }
        .legend-title { font-weight: 700; text-align: center; padding: 2px; border-bottom: 1px solid #000; background: #f5f5f5; font-size:9px; }
        .legend-content { padding: 3px; display: flex; flex-wrap: wrap; font-size: 8px; }
        .legend-col { width: 50%; padding-right: 5px; }
        .legend-item { display: flex; margin-bottom: 1px; }
        .legend-item .code { font-weight: 700; width: 20px; }
        .legend-item .desc { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .legend-group { font-weight: 700; margin: 3px 0 1px 0; font-size: 8px; width: 100%; }
        
        .ttd-container { display: flex; justify-content: space-between; margin-top: 20px; padding: 0 50px; font-size:10px; }
        .ttd-box { text-align: center; }
        .ttd-box .name { font-weight: 700; text-decoration: underline; margin-top: 50px; }
        
        @media print {
            @page { size: landscape; margin: 5mm; }
            body { padding: 0; }
        }
    </style>
</head>
<body>
    <div class="print-title">
        <h1>JADWAL KEGIATAN BELAJAR MENGAJAR ${titleContext} SEMESTER ${semester.toUpperCase()}</h1>
        <h2>SMK NEGERI 2 TIDORE KEPULAUAN</h2>
        <p>TAHUN PELAJARAN ${tahunAjaran}</p>
    </div>
`;

    // Palette warna untuk baris HARI
    const rowColors = ['#ff9999', '#ffcc66', '#99cc99', '#66b3ff', '#cc99ff', '#ffb366', '#a3c2c2'];
    let classIndex = 0;

    // Blocks
    for (const kelas of targetKelas) {
        const schedule = await getKelasSchedule(kelas.id, mingguKe, tahunAjaran, semester);
        const color = rowColors[classIndex % rowColors.length];
        
        html += `<div class="class-block">
            <div class="class-header">PROGRAM KEAHLIAN : ${kelas.nama}</div>
            <table class="jadwal-table">`;
            
        html += `<tr class="row-hari"><td class="hdr" style="background:${color} !important;">HARI</td>`;
        HARI_LIST.forEach(h => { 
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            html += `<td colspan="${dayJam}" style="background:${color} !important;">${h.toUpperCase()}</td>`; 
        });
        html += `</tr>`;
        
        classIndex++;
        
        html += `<tr class="row-jam"><td class="hdr">JAM KBM</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            for(let j=1; j<=dayJam; j++) {
                html += `<td>${j}</td>`;
            }
        });
        html += `</tr>`;
        
        html += `<tr class="row-diklat"><td class="hdr">KODE DIKLAT</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            for(let j=1; j<=dayJam; j++) {
                const s = schedule[h]?.[j];
                html += `<td>${s && s.mapelId ? mapelCodes[s.mapelId] : 'XX'}</td>`;
            }
        });
        html += `</tr>`;
        
        html += `<tr class="row-guru"><td class="hdr">KODE GURU</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            for(let j=1; j<=dayJam; j++) {
                const s = schedule[h]?.[j];
                html += `<td>${s && s.guruId ? guruCodes[s.guruId] : 'XX'}</td>`;
            }
        });
        html += `</tr>`;
        
        html += `<tr class="row-ruang"><td class="hdr">RUANG</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            let j = 1;
            while(j <= dayJam) {
                const s = schedule[h]?.[j];
                const r = s && s.ruang ? s.ruang : '-';
                let colspan = 1;
                while(j + colspan <= dayJam) {
                    const nextS = schedule[h]?.[j + colspan];
                    const nextR = nextS && nextS.ruang ? nextS.ruang : '-';
                    if (r === nextR) colspan++;
                    else break;
                }
                html += `<td colspan="${colspan}">${r}</td>`;
                j += colspan;
            }
        });
        html += `</tr></table></div>`;
    }

    // Legends
    html += `<div class="legends-container">
        <div class="legend-box" style="flex: 1.5;">
            <div class="legend-title">KODE MATA PELAJARAN</div>
            <div class="legend-content">
                <div class="legend-col">
                    <div class="legend-group">A. Kelompok Mata Pelajaran Umum</div>`;
    
    mapelUmum.forEach(m => {
        html += `<div class="legend-item"><span class="code">${mapelCodes[m.id]}</span><span class="desc">${m.nama}</span></div>`;
    });
    
    html += `   </div><div class="legend-col">
                    <div class="legend-group">B. Kelompok Mata Pelajaran Kejuruan</div>`;
    mapelJurusan.forEach(m => {
        html += `<div class="legend-item"><span class="code">${mapelCodes[m.id]}</span><span class="desc">${m.nama}</span></div>`;
    });
    html += `   </div>
            </div>
        </div>
        <div class="legend-box" style="flex: 1;">
            <div class="legend-title">KODE GURU</div>
            <div class="legend-content">
                <div class="legend-col">`;
    const halfGuru = Math.ceil(allGuru.length / 2);
    allGuru.forEach((g, i) => {
        if (i === halfGuru) html += `</div><div class="legend-col">`;
        html += `<div class="legend-item"><span class="code">${guruCodes[g.id]}</span><span class="desc">${g.nama}</span></div>`;
    });
    html += `   </div>
            </div>
        </div>
    </div>`;

    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    html += `<div class="ttd-container">
        <div class="ttd-box">
            <p>Mengetahui</p>
            <p>Kepala Sekolah</p>
            <div class="name">${identitas.kepsek || '...................................'}</div>
            <p>NIP. ${identitas.nipKepsek || '...................'}</p>
        </div>
        <div class="ttd-box">
            <p>Tidore, ${dateStr}</p>
            <p>Wakasek Bidang Akademik</p>
            <div class="name">${identitas.wakasek || '...................................'}</div>
            <p>NIP. ${identitas.nipWakasek || '...................'}</p>
        </div>
    </div>`;

    html += `</body></html>`;
    openPrintWindow(html);
}

/**
 * Generate printable schedule for guru
 */
async function printJadwalGuru(guruId, mingguKe, tahunAjaran, semester) {
    const guru = await getRecord(STORES.GURU, guruId);
    const schedule = await getGuruSchedule(guruId, mingguKe, tahunAjaran, semester);
    const allMapel = await getAllRecords(STORES.MAPEL);
    const allKelas = await getAllRecords(STORES.KELAS);

    const mapelMap = {};
    allMapel.forEach(m => mapelMap[m.id] = m);
    const kelasMap = {};
    allKelas.forEach(k => kelasMap[k.id] = k);

    let html = getPrintHeader();
    html += `
        <div class="print-title">
            <h1>JADWAL MENGAJAR</h1>
            <h2>SMK NEGERI 2 TIDORE KEPULAUAN</h2>
            <p>Guru: <strong>${guru?.nama || '-'}</strong> (${guru?.nip || '-'}) | Tahun Ajaran: <strong>${tahunAjaran}</strong> | Semester: <strong>${semester === 'ganjil' ? 'Ganjil' : 'Genap'}</strong> | Minggu ke-<strong>${mingguKe}</strong></p>
        </div>
        <table class="print-table">
            <thead>
                <tr>
                    <th>Jam</th>
                    ${HARI_LIST.map(h => `<th>${h}</th>`).join('')}
                </tr>
            </thead>
            <tbody>`;

    for (let jam = 1; jam <= MAX_JAM; jam++) {
        html += `<tr><td class="jam-cell">Jam ${jam}</td>`;
        for (const hari of HARI_LIST) {
            const slot = schedule[hari]?.[jam];
            if (slot && slot.mapelId) {
                const mapel = mapelMap[slot.mapelId];
                const kelas = kelasMap[slot.kelasId];
                html += `<td><strong>${mapel?.nama || '-'}</strong><br><small>${kelas?.nama || '-'}</small></td>`;
            } else {
                html += `<td>-</td>`;
            }
        }
        html += `</tr>`;
    }

    html += `</tbody></table>`;
    html += getPrintFooter();
    openPrintWindow(html);
}

/**
 * Export schedule to CSV/Excel format
 */
async function exportToExcel(kelasId, mingguKe, tahunAjaran, semester) {
    const allKelas = await getAllRecords(STORES.KELAS);
    let targetKelas = [];
    let titleContext = '';
    
    if (kelasId === 'all') {
        targetKelas = allKelas;
        titleContext = 'SEMUA KELAS';
    } else if (kelasId === 'all-x') {
        targetKelas = allKelas.filter(k => k.tingkat === 'X');
        titleContext = 'SEMUA KELAS X';
    } else if (kelasId === 'all-xi') {
        targetKelas = allKelas.filter(k => k.tingkat === 'XI');
        titleContext = 'SEMUA KELAS XI';
    } else if (kelasId === 'all-xii') {
        targetKelas = allKelas.filter(k => k.tingkat === 'XII');
        titleContext = 'SEMUA KELAS XII';
    } else {
        targetKelas = allKelas.filter(k => k.id === kelasId);
        titleContext = `KELAS ${targetKelas[0]?.nama}`;
    }

    const allMapel = await getAllRecords(STORES.MAPEL);
    const allGuru = await getAllRecords(STORES.GURU);
    const maxJam = parseInt(await getSetting('maxJam')) || 10;
    const maxJamJumat = parseInt(await getSetting('maxJamJumat')) || 6;
    
    const identitasStr = await getSetting('identitasSekolah');
    const identitas = identitasStr ? JSON.parse(identitasStr) : {};
    
    const mapelCodes = {};
    const guruCodes = {};
    let mapelCounter = 0;
    let guruCounter = 1;
    
    function getAlphabet(index) {
        let res = '';
        while (index >= 0) {
            res = String.fromCharCode(65 + (index % 26)) + res;
            index = Math.floor(index / 26) - 1;
        }
        return res;
    }
    
    const activeTingkat = new Set(targetKelas.map(k => k.tingkat));
    const filteredMapel = allMapel.filter(m => {
        if (!m.tingkat || m.tingkat === 'Semua Tingkat') return true;
        if (m.tingkat === 'X dan XI') return activeTingkat.has('X') || activeTingkat.has('XI');
        return activeTingkat.has(m.tingkat);
    });
    
    const mapelUmum = filteredMapel.filter(m => m.kategori !== 'jurusan');
    const mapelJurusan = filteredMapel.filter(m => m.kategori === 'jurusan');
    
    mapelUmum.forEach(m => { mapelCodes[m.id] = getAlphabet(mapelCounter++); });
    mapelJurusan.forEach(m => { mapelCodes[m.id] = getAlphabet(mapelCounter++); });
    allGuru.forEach(g => { guruCodes[g.id] = guruCounter++; });

    const totalCols = HARI_LIST.reduce((sum, h) => sum + (h === 'Jumat' ? maxJamJumat : maxJam), 0) + 1;

    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
    <meta charset="utf-8" />
    <style>
        table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 10px; text-align: center; }
        th, td { border: 1px solid #000000; }
        .hdr { background-color: #f5f5f5; font-weight: bold; text-align: left; }
        .title { font-size: 14px; font-weight: bold; text-align: center; }
        .class-header { font-weight: bold; background-color: #e0e0e0; text-align: left; }
    </style>
</head>
<body>
    <table>
        <tr><td colspan="${totalCols}" class="title">JADWAL KEGIATAN BELAJAR MENGAJAR ${titleContext} SEMESTER ${semester.toUpperCase()}</td></tr>
        <tr><td colspan="${totalCols}" class="title">SMK NEGERI 2 TIDORE KEPULAUAN</td></tr>
        <tr><td colspan="${totalCols}" class="title">TAHUN PELAJARAN ${tahunAjaran}</td></tr>
        <tr><td colspan="${totalCols}"></td></tr>
    </table>`;

    const rowColors = ['#ff9999', '#ffcc66', '#99cc99', '#66b3ff', '#cc99ff', '#ffb366', '#a3c2c2'];
    let classIndex = 0;

    for (const kelas of targetKelas) {
        const schedule = await getKelasSchedule(kelas.id, mingguKe, tahunAjaran, semester);
        const color = rowColors[classIndex % rowColors.length];
        
        html += `<table>
            <tr><td colspan="${totalCols}" class="class-header">PROGRAM KEAHLIAN : ${kelas.nama}</td></tr>
            <tr><td class="hdr" style="background-color:${color};">HARI</td>`;
            
        HARI_LIST.forEach(h => { 
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            html += `<td colspan="${dayJam}" style="background-color:${color}; font-weight:bold;">${h.toUpperCase()}</td>`; 
        });
        html += `</tr><tr><td class="hdr">JAM KBM</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            for(let j=1; j<=dayJam; j++) {
                html += `<td>${j}</td>`;
            }
        });
        
        html += `</tr><tr><td class="hdr">KODE DIKLAT</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            for(let j=1; j<=dayJam; j++) {
                const s = schedule[h]?.[j];
                html += `<td>${s && s.mapelId ? mapelCodes[s.mapelId] : 'XX'}</td>`;
            }
        });
        
        html += `</tr><tr><td class="hdr">KODE GURU</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            for(let j=1; j<=dayJam; j++) {
                const s = schedule[h]?.[j];
                html += `<td>${s && s.guruId ? guruCodes[s.guruId] : 'XX'}</td>`;
            }
        });
        
        html += `</tr><tr><td class="hdr">RUANG</td>`;
        HARI_LIST.forEach(h => {
            const dayJam = h === 'Jumat' ? maxJamJumat : maxJam;
            let j = 1;
            while(j <= dayJam) {
                const s = schedule[h]?.[j];
                const r = s && s.ruang ? s.ruang : '-';
                let colspan = 1;
                while(j + colspan <= dayJam) {
                    const nextS = schedule[h]?.[j + colspan];
                    const nextR = nextS && nextS.ruang ? nextS.ruang : '-';
                    if (r === nextR) colspan++;
                    else break;
                }
                html += `<td colspan="${colspan}">${r}</td>`;
                j += colspan;
            }
        });
        html += `</tr></table><br>`;
        classIndex++;
    }

    // Legends
    html += `<table>
        <tr>
            <td colspan="${Math.floor(totalCols/2)}" class="class-header" style="text-align:center;">KODE MATA PELAJARAN</td>
            <td colspan="${Math.ceil(totalCols/2)}" class="class-header" style="text-align:center;">KODE GURU</td>
        </tr>
        <tr>
            <td colspan="${Math.floor(totalCols/2)}" style="text-align:left; vertical-align:top;">
                <b>A. Kelompok Mata Pelajaran Umum</b><br>`;
    mapelUmum.forEach(m => { html += `<b>${mapelCodes[m.id]}</b> - ${m.nama}<br>`; });
    html += `<br><b>B. Kelompok Mata Pelajaran Kejuruan</b><br>`;
    mapelJurusan.forEach(m => { html += `<b>${mapelCodes[m.id]}</b> - ${m.nama}<br>`; });
    
    html += `</td><td colspan="${Math.ceil(totalCols/2)}" style="text-align:left; vertical-align:top;">`;
    allGuru.forEach(g => { html += `<b>${guruCodes[g.id]}</b> - ${g.nama}<br>`; });
    html += `</td></tr></table><br>`;

    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    
    html += `<table>
        <tr>
            <td colspan="${Math.floor(totalCols/2)}" style="text-align:center; border:none;">Mengetahui<br>Kepala Sekolah<br><br><br><br><b><u>${identitas.kepsek || '...................................'}</u></b><br>NIP. ${identitas.nipKepsek || '...................'}</td>
            <td colspan="${Math.ceil(totalCols/2)}" style="text-align:center; border:none;">Tidore, ${dateStr}<br>Wakasek Bidang Akademik<br><br><br><br><b><u>${identitas.wakasek || '...................................'}</u></b><br>NIP. ${identitas.nipWakasek || '...................'}</td>
        </tr>
    </table></body></html>`;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Jadwal_${kelasId}_Minggu${mingguKe}_${tahunAjaran.replace('/','-')}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Jadwal berhasil diexport ke Excel', 'success');
}

/**
 * Get print HTML header
 */
function getPrintHeader() {
    return `<!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <title>Cetak Jadwal KBM</title>
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: 'Inter', sans-serif; padding: 20mm; color: #1a1a2e; }
            .print-title { text-align: center; margin-bottom: 24px; }
            .print-title h1 { font-size: 18px; font-weight: 700; margin-bottom: 4px; }
            .print-title h2 { font-size: 14px; font-weight: 600; margin-bottom: 8px; color: #1e3a5f; }
            .print-title p { font-size: 12px; color: #555; }
            .print-table { width: 100%; border-collapse: collapse; font-size: 11px; }
            .print-table th, .print-table td { border: 1px solid #333; padding: 6px 8px; text-align: center; vertical-align: top; }
            .print-table th { background: #1e3a5f; color: white; font-weight: 600; }
            .print-table td strong { display: block; font-size: 11px; }
            .print-table td small { color: #666; font-size: 9px; }
            .jam-cell { font-weight: 600; background: #f0f4f8; }
            .print-footer { margin-top: 40px; text-align: right; font-size: 11px; }
            .print-footer p { margin-bottom: 60px; }
            @media print { body { padding: 10mm; } }
        </style>
    </head>
    <body>`;
}

/**
 * Get print HTML footer
 */
function getPrintFooter() {
    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    return `
        <div class="print-footer">
            <p>Tidore Kepulauan, ${dateStr}</p>
            <p>Wakil Kepala Sekolah Bidang Kurikulum</p>
            <br><br><br>
            <p>_______________________________</p>
            <p>NIP. .................................</p>
        </div>
    </body>
    </html>`;
}

/**
 * Open print window
 */
function openPrintWindow(html) {
    const printWindow = window.open('', '_blank');
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => {
        printWindow.print();
    }, 500);
}

/**
 * Generate printable list of Mata Pelajaran grouped by Tingkat
 */
async function printMapel() {
    const allMapel = await getAllRecords(STORES.MAPEL);
    const allGuru = await getAllRecords(STORES.GURU);
    
    if (!allMapel || allMapel.length === 0) {
        showToast('Belum ada data mata pelajaran untuk dicetak.', 'warning');
        return;
    }

    const gMap = {};
    allGuru.forEach(g => gMap[g.id] = g.nama);
    
    // Group Mapel by Tingkat
    const groupedMapel = {
        'Semua Tingkat': [],
        'X': [],
        'XI': [],
        'X dan XI': [],
        'XII': []
    };
    
    allMapel.forEach(m => {
        let tingkat = m.tingkat || 'Semua Tingkat';
        if (!groupedMapel[tingkat]) groupedMapel[tingkat] = [];
        groupedMapel[tingkat].push(m);
    });
    
    const identitasStr = await getSetting('identitasSekolah');
    const identitas = identitasStr ? JSON.parse(identitasStr) : {};

    let html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Cetak Data Mata Pelajaran</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Arial:wght@400;700&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 15mm; font-size: 11px; color: #000; }
        .print-title { text-align: center; margin-bottom: 20px; }
        .print-title h1 { font-size: 16px; font-weight: 700; margin-bottom: 3px; text-transform: uppercase; }
        .print-title p { font-size: 12px; font-weight: 400; }
        
        .section-title { font-size: 13px; font-weight: 700; margin-top: 20px; margin-bottom: 8px; text-transform: uppercase; border-bottom: 2px solid #000; display: inline-block; padding-bottom: 2px; }
        
        .data-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        .data-table th, .data-table td { border: 1px solid #000; padding: 6px 8px; text-align: left; }
        .data-table th { background: #f0f0f0; font-weight: 700; text-align: center; }
        .data-table td.center { text-align: center; }
        
        @media print {
            @page { size: A4 portrait; margin: 10mm; }
        }
    </style>
</head>
<body onload="window.print()">
    <div class="print-title">
        <h1>DAFTAR MATA PELAJARAN</h1>
        <p>${identitas.nama || 'SMK Negeri 2 Tidore Kepulauan'}</p>
    </div>
`;

    // Render tables for each tingkat
    const tingkatanOrder = ['Semua Tingkat', 'X', 'XI', 'X dan XI', 'XII'];
    tingkatanOrder.forEach(tingkat => {
        const mapels = groupedMapel[tingkat];
        if (mapels && mapels.length > 0) {
            html += `<div class="section-title">MATA PELAJARAN ${tingkat === 'Semua Tingkat' ? 'UMUM / LINTAS TINGKAT' : 'KELAS ' + tingkat}</div>`;
            html += `
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;">No</th>
                        <th style="width: 35%;">Nama Mata Pelajaran</th>
                        <th style="width: 15%;">Kategori</th>
                        <th style="width: 15%;">Jam / Blok</th>
                        <th style="width: 30%;">Guru Pengampu</th>
                    </tr>
                </thead>
                <tbody>
            `;
            
            mapels.sort((a,b) => a.kategori.localeCompare(b.kategori) || a.nama.localeCompare(b.nama));
            
            mapels.forEach((m, idx) => {
                const katStr = m.kategori === 'jurusan' ? 'Jurusan/Produktif' : 'Umum';
                const guruName = gMap[m.guruId] || '-';
                html += `
                    <tr>
                        <td class="center">${idx + 1}</td>
                        <td>${m.nama}</td>
                        <td class="center">${katStr}</td>
                        <td class="center">${m.jamPerBlok || '-'} Jam</td>
                        <td>${guruName}</td>
                    </tr>
                `;
            });
            
            html += `</tbody></table>`;
        }
    });

    html += `</body></html>`;
    openPrintWindow(html);
}
