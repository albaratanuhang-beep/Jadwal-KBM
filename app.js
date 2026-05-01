/* app.js - Jadwal grid, dashboard, settings, init */

/* ========== JADWAL BLOK ========== */
async function initJadwalPage() {
    const sel = document.getElementById('jadwalMinggu');
    if (!sel.options.length) { for(let i=1;i<=18;i++) sel.innerHTML+=`<option value="${i}">Minggu ke-${i}</option>`; }
    const kelasSel = document.getElementById('jadwalKelas');
    const kelas = await getAllRecords(STORES.KELAS);
    kelasSel.innerHTML = '<option value="">-- Pilih Kelas --</option>' + 
        '<option value="all">Semua Kelas</option>' + 
        '<option value="all-x">Semua Kelas X</option>' + 
        '<option value="all-xi">Semua Kelas XI</option>' + 
        '<option value="all-xii">Semua Kelas XII</option>' + 
        kelas.map(k=>`<option value="${k.id}">${k.nama}</option>`).join('');
}

async function loadJadwalGrid() {
    const kelasVal = document.getElementById('jadwalKelas').value;
    const wrapper = document.getElementById('scheduleGridWrapper');
    const summaryBar = document.getElementById('jadwalSummaryBar');
    const legendEl = document.getElementById('jadwalLegend');

    if (!kelasVal) {
        wrapper.innerHTML = '<div class="empty-state jadwal-empty"><div class="empty-icon">📅</div><h3>Pilih kelas untuk melihat jadwal</h3><p>Gunakan filter di atas untuk memilih tahun ajaran, semester, minggu, dan kelas</p></div>';
        summaryBar.innerHTML = '';
        legendEl.innerHTML = '';
        return;
    }

    const tahun = document.getElementById('jadwalTahun').value;
    const sem = document.getElementById('jadwalSemester').value;
    const minggu = parseInt(document.getElementById('jadwalMinggu').value);
    const mapel = await getAllRecords(STORES.MAPEL);
    const guru = await getAllRecords(STORES.GURU);
    const allClasses = await getAllRecords(STORES.KELAS);
    
    let targetKelas = [];
    if (kelasVal === 'all') targetKelas = allClasses;
    else if (kelasVal === 'all-x') targetKelas = allClasses.filter(k=>k.tingkat==='X');
    else if (kelasVal === 'all-xi') targetKelas = allClasses.filter(k=>k.tingkat==='XI');
    else if (kelasVal === 'all-xii') targetKelas = allClasses.filter(k=>k.tingkat==='XII');
    else targetKelas = allClasses.filter(k=>k.id===parseInt(kelasVal));

    if (targetKelas.length === 0) {
        wrapper.innerHTML = '<div class="empty-state"><h3>Tidak ada data kelas</h3></div>';
        return;
    }

    const maxJam = parseInt(await getSetting('maxJam')) || 10;
    const maxJamJumat = parseInt(await getSetting('maxJamJumat')) || 6;
    const blokConfig = await getBlokHariConfig();

    const allJadwal = await getAllRecords(STORES.JADWAL);
    const allKelasMap = {};
    allClasses.forEach(k => allKelasMap[k.id] = k.nama);
    const guruConflicts = {};
    for (const jdwl of allJadwal) {
        if (jdwl.tahunAjaran === tahun && jdwl.semester === sem && jdwl.mingguKe === minggu) {
            if (jdwl.slots) {
                jdwl.slots.forEach(s => {
                    if (s.guruId) {
                        const key = `${s.guruId}_${s.hari}_${s.jam}`;
                        if (!guruConflicts[key]) guruConflicts[key] = [];
                        guruConflicts[key].push(allKelasMap[jdwl.kelasId] || 'Unknown');
                    }
                });
            }
        }
    }

    const JAM_MULAI = 7 * 60 + 30; // 07:30
    const DURASI = 45;
    const ISTIRAHAT_SETELAH = [4, 6];
    const DURASI_ISTIRAHAT = 15;

    function getTimeLabel(jam) {
        let menit = JAM_MULAI;
        for (let i = 1; i < jam; i++) {
            menit += DURASI;
            if (ISTIRAHAT_SETELAH.includes(i)) menit += DURASI_ISTIRAHAT;
        }
        const startH = Math.floor(menit / 60);
        const startM = menit % 60;
        const endMenit = menit + DURASI;
        const endH = Math.floor(endMenit / 60);
        const endM = endMenit % 60;
        return {
            start: `${String(startH).padStart(2,'0')}:${String(startM).padStart(2,'0')}`,
            end: `${String(endH).padStart(2,'0')}:${String(endM).padStart(2,'0')}`
        };
    }

    let legendHtml = '';
    if (blokConfig) {
        legendHtml = '<div class="jadwal-legend">' +
            '<span class="legend-item legend-jurusan"><span class="legend-dot"></span> Jurusan/Produktif</span>' +
            '<span class="legend-item legend-umum"><span class="legend-dot"></span> Mapel Umum</span>' +
            '<span class="legend-item legend-empty"><span class="legend-dot"></span> Belum Terisi</span>' +
            '</div>';
    } else {
        legendHtml = '<div class="jadwal-legend">' +
            '<span class="legend-item legend-filled"><span class="legend-dot"></span> Terisi</span>' +
            '<span class="legend-item legend-empty"><span class="legend-dot"></span> Belum Terisi</span>' +
            '</div>';
    }
    legendEl.innerHTML = legendHtml;

    let finalHtml = '';
    let globalTotalSlots = 0;
    
    for (const kelas of targetKelas) {
        const schedule = await getKelasSchedule(kelas.id, minggu, tahun, sem);

        const dayCounts = {};
        HARI_LIST.forEach(h => { dayCounts[h] = 0; });
        for (const h of HARI_LIST) {
            for (let j = 1; j <= maxJam; j++) {
                if (schedule[h]?.[j]?.mapelId) dayCounts[h]++;
            }
        }
        const totalSlots = Object.values(dayCounts).reduce((a, b) => a + b, 0);
        globalTotalSlots += totalSlots;

        if (targetKelas.length > 1) {
            finalHtml += `<div style="margin-top:24px; margin-bottom:8px; padding:10px 16px; background:var(--bg-lighter); font-weight:bold; border-radius:8px; border:1px solid var(--border); font-size:14px;"><i class="fas fa-school" style="color:var(--accent); margin-right:8px;"></i> Kelas: ${kelas.nama}</div>`;
        }

        let html = '<table class="schedule-grid" style="margin-bottom:24px;">';
        html += '<thead><tr><th class="jam-header"><div class="jam-header-content"><i class="fas fa-clock"></i><span>Jam</span></div></th>';
        HARI_LIST.forEach(h => {
            let headerClass = '';
            let dayLabel = h;
            let dayMax = h === 'Jumat' ? maxJamJumat : maxJam;
            let dayCount = dayCounts[h];
            let daySubLabel = `${dayCount}/${dayMax} jam`;
            if (blokConfig) {
                if (blokConfig.jurusan.includes(h)) {
                    headerClass = ' hari-jurusan-header';
                    daySubLabel = `🔧 ${dayCount}/${dayMax} jam`;
                } else if (blokConfig.umum.includes(h)) {
                    headerClass = ' hari-umum-header';
                    daySubLabel = `📘 ${dayCount}/${dayMax} jam`;
                }
            }
            html += `<th class="hari-header${headerClass}"><div class="hari-header-content"><span class="hari-name">${dayLabel}</span><span class="hari-sub">${daySubLabel}</span></div></th>`;
        });
        html += '</tr></thead><tbody>';

        for (let j = 1; j <= maxJam; j++) {
            if (ISTIRAHAT_SETELAH.includes(j - 1) && j > 1) {
                html += `<tr class="break-row"><td class="break-cell" colspan="${HARI_LIST.length + 1}"><div class="break-content"><i class="fas fa-coffee"></i> Istirahat <span class="break-time">${DURASI_ISTIRAHAT} menit</span></div></td></tr>`;
            }

            const time = getTimeLabel(j);
            html += `<tr class="schedule-row">`;
            html += `<td class="jam-cell"><div class="jam-cell-content"><span class="jam-number">${j}</span><span class="jam-time">${time.start}</span><span class="jam-time-end">${time.end}</span></div></td>`;

            HARI_LIST.forEach(h => {
                if (h === 'Jumat' && j > maxJamJumat) {
                    html += `<td class="slot-cell" style="background:var(--bg-card);"><div class="schedule-slot" style="cursor:not-allowed; border:1px dashed var(--border);"><div class="slot-empty" style="opacity:0.3;"><i class="fas fa-ban"></i></div></div></td>`;
                    return;
                }

                const sl = schedule[h]?.[j];
                let tdClass = '';
                if (blokConfig) {
                    if (blokConfig.jurusan.includes(h)) tdClass = ' td-jurusan';
                    else if (blokConfig.umum.includes(h)) tdClass = ' td-umum';
                }

                html += `<td class="slot-cell${tdClass}">`;
                if (targetKelas.length === 1) {
                    html += `<div class="schedule-slot" onclick="openSlotModal('${h}',${j})">`;
                } else {
                    html += `<div class="schedule-slot" style="cursor:default;">`; 
                }

                if (sl && sl.mapelId) {
                    const m = mapel.find(x => x.id === sl.mapelId);
                    const g = guru.find(x => x.id === sl.guruId);
                    const isJurusan = m?.kategori === 'jurusan';
                    const kategoriClass = isJurusan ? 'slot-jurusan' : 'slot-umum';
                    const mapelIcon = isJurusan ? 'fas fa-wrench' : 'fas fa-book';
                    
                    const cKey = `${g?.id}_${h}_${j}`;
                    const conflicts = guruConflicts[cKey] || [];
                    const isConflict = conflicts.length > 1;
                    const conflictWarning = isConflict ? `<div class="slot-conflict-warning" title="BENTROK! Guru mengajar juga di: ${conflicts.filter(c => c !== kelas.nama).join(', ')}"><i class="fas fa-exclamation-triangle"></i> BENTROK</div>` : '';

                    html += `<div class="slot-content ${kategoriClass} ${isConflict ? 'conflict' : ''}"><div class="slot-accent-bar"></div><div class="slot-inner"><span class="slot-mapel"><i class="${mapelIcon} slot-mapel-icon"></i>${m?.nama || '?'}</span><span class="slot-guru"><i class="fas fa-user-tie slot-guru-icon"></i>${g?.nama || '?'}</span>${sl.ruang ? `<span class="slot-ruang"><i class="fas fa-map-marker-alt slot-ruang-icon"></i>${sl.ruang}</span>` : ''}${conflictWarning}</div></div>`;
                } else {
                    html += '<div class="slot-empty"><i class="fas fa-plus"></i></div>';
                }
                html += '</div></td>';
            });
            html += '</tr>';
        }
        html += '</tbody></table>';
        finalHtml += html;
    }
    
    wrapper.innerHTML = finalHtml;

    if (targetKelas.length === 1) {
        const totalMax = maxJam * HARI_LIST.length;
        const fillPct = totalMax > 0 ? Math.round(globalTotalSlots / totalMax * 100) : 0;
        summaryBar.innerHTML = `<div class="jadwal-summary-cards"><div class="jsummary-card"><div class="jsummary-icon"><i class="fas fa-school"></i></div><div class="jsummary-text"><span class="jsummary-label">Kelas</span><span class="jsummary-value">${targetKelas[0].nama}</span></div></div><div class="jsummary-card"><div class="jsummary-icon accent"><i class="fas fa-calendar-day"></i></div><div class="jsummary-text"><span class="jsummary-label">Minggu ke</span><span class="jsummary-value">${minggu}</span></div></div><div class="jsummary-card"><div class="jsummary-icon green"><i class="fas fa-check-circle"></i></div><div class="jsummary-text"><span class="jsummary-label">Slot Terisi</span><span class="jsummary-value">${globalTotalSlots}/${totalMax}</span></div></div><div class="jsummary-card"><div class="jsummary-icon ${fillPct >= 80 ? 'green' : fillPct >= 40 ? 'orange' : 'red'}"><i class="fas fa-chart-pie"></i></div><div class="jsummary-text"><span class="jsummary-label">Terisi</span><span class="jsummary-value">${fillPct}%</span></div><div class="jsummary-bar"><div class="jsummary-bar-fill ${fillPct >= 80 ? 'green' : fillPct >= 40 ? 'orange' : 'red'}" style="width:${fillPct}%"></div></div></div></div>`;
        await showJadwalValidation(targetKelas[0].id, minggu, tahun, sem);
    } else {
        summaryBar.innerHTML = `<div style="padding:16px; background:var(--bg-lighter); border-radius:8px; font-weight:600;"><i class="fas fa-eye" style="margin-right:8px; color:var(--accent);"></i> Menampilkan ikhtisar jadwal untuk ${targetKelas.length} kelas sekaligus.</div>`;
        document.getElementById('jadwalValidation').innerHTML = '';
    }
}

async function openSlotModal(hari, jam) {
    const kelasId = parseInt(document.getElementById('jadwalKelas').value);
    const tahun = document.getElementById('jadwalTahun').value;
    const sem = document.getElementById('jadwalSemester').value;
    const minggu = parseInt(document.getElementById('jadwalMinggu').value);
    const mapel = await getAllRecords(STORES.MAPEL);
    const guru = await getAllRecords(STORES.GURU);
    const schedule = await getKelasSchedule(kelasId, minggu, tahun, sem);
    const current = schedule[hari]?.[jam];
    // Filter mapel based on blok hari config
    const blokConfig = await getBlokHariConfig();
    let filteredMapel = mapel;
    let dayInfo = '';
    if (blokConfig) {
        if (blokConfig.jurusan.includes(hari)) {
            filteredMapel = mapel.filter(m => m.kategori === 'jurusan');
            dayInfo = `<div class="slot-day-info slot-day-jurusan"><i class="fas fa-wrench"></i> Hari ini khusus <strong>Mapel Jurusan/Produktif</strong></div>`;
        } else if (blokConfig.umum.includes(hari)) {
            filteredMapel = mapel.filter(m => m.kategori !== 'jurusan');
            dayInfo = `<div class="slot-day-info slot-day-umum"><i class="fas fa-book"></i> Hari ini khusus <strong>Mapel Umum</strong></div>`;
        }
    }

    const mapelOpts = filteredMapel.map(m=>`<option value="${m.id}" ${current?.mapelId===m.id?'selected':''}>${m.nama}</option>`).join('');
    const guruOpts = guru.filter(g=>g.status==='aktif').map(g=>`<option value="${g.id}" ${current?.guruId===g.id?'selected':''}>${g.nama}</option>`).join('');

    const allJadwal = await getAllRecords(STORES.JADWAL);
    const ruangSet = new Set();
    allJadwal.forEach(j => { if(j.slots) j.slots.forEach(s => { if(s.ruang) ruangSet.add(s.ruang) }) });
    const datalistHtml = `<datalist id="ruangList">${Array.from(ruangSet).map(r => `<option value="${r}"></option>`).join('')}</datalist>`;

    const f = `<p style="margin-bottom:12px;font-size:13px;color:var(--text-light)"><strong>${hari}</strong> — Jam ke-${jam}</p>
    ${dayInfo}
    ${datalistHtml}
    <div class="form-group"><label>Mata Pelajaran</label><select class="form-control" id="fSlotMapel"><option value="">-- Kosongkan --</option>${mapelOpts}</select></div>
    <div class="form-group"><label>Guru</label><select class="form-control" id="fSlotGuru"><option value="">-- Pilih Guru --</option>${guruOpts}</select></div>
    <div class="form-group"><label>Ruang Pembelajaran</label><input type="text" class="form-control" id="fSlotRuang" list="ruangList" placeholder="Cth: Lab Komputer 1, R.101" value="${current?.ruang || ''}"></div>
    <div id="slotConflictMsg"></div>`;
    const footer = `<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveSlot('${hari}',${jam})"><i class="fas fa-save"></i> Simpan</button>`;
    openModal('Isi Jadwal', f, footer);

    // Auto-select guru from mapel
    document.getElementById('fSlotMapel').addEventListener('change', function() {
        const m = mapel.find(x=>x.id===parseInt(this.value));
        if (m && m.guruId) {
            document.getElementById('fSlotGuru').value = m.guruId;
            checkSlotConflictLive(hari, jam, kelasId, minggu, tahun, sem);
        }
    });

    // Live conflict check when guru changes
    document.getElementById('fSlotGuru').addEventListener('change', function() {
        checkSlotConflictLive(hari, jam, kelasId, minggu, tahun, sem);
    });

    // Check current state
    if (current?.guruId) checkSlotConflictLive(hari, jam, kelasId, minggu, tahun, sem);
}

async function checkSlotConflictLive(hari, jam, kelasId, minggu, tahun, sem) {
    const guruId = parseInt(document.getElementById('fSlotGuru').value);
    const msgEl = document.getElementById('slotConflictMsg');
    if (!guruId) { msgEl.innerHTML = ''; return; }

    const conflict = await checkGuruConflict(guruId, hari, jam, minggu, tahun, sem, kelasId);
    if (conflict) {
        msgEl.innerHTML = `<div class="validation-alert validation-error"><span>🚫</span> <strong>BENTROK!</strong> Guru ini sudah mengajar di kelas <strong>${conflict.kelasNama}</strong> pada waktu yang sama.</div>`;
    } else {
        msgEl.innerHTML = `<div class="validation-alert validation-ok"><span>✅</span> Tidak ada bentrok. Guru tersedia.</div>`;
    }
}

async function saveSlot(hari, jam) {
    const kelasId = parseInt(document.getElementById('jadwalKelas').value);
    const tahun = document.getElementById('jadwalTahun').value;
    const sem = document.getElementById('jadwalSemester').value;
    const minggu = parseInt(document.getElementById('jadwalMinggu').value);
    const mapelId = parseInt(document.getElementById('fSlotMapel').value)||null;
    const guruId = parseInt(document.getElementById('fSlotGuru').value)||null;
    const ruang = document.getElementById('fSlotRuang').value.trim();

    // Validasi: Guru bentrok
    if (guruId && mapelId) {
        const conflict = await checkGuruConflict(guruId, hari, jam, minggu, tahun, sem, kelasId);
        if (conflict) {
            showToast(`Guru bentrok! Sudah mengajar di ${conflict.kelasNama} pada ${hari} jam ke-${jam}`,'error');
            return;
        }
    }

    // Validasi: Mapel harus punya guru
    if (mapelId && !guruId) {
        showToast('Pilih guru pengampu untuk mata pelajaran ini','warning');
        return;
    }

    // Validasi: Jam melebihi batas per hari
    if (mapelId) {
        const maxJam = parseInt(await getSetting('maxJam')) || MAX_JAM;
        const maxJamJumat = parseInt(await getSetting('maxJamJumat')) || 6;
        const currentMax = hari === 'Jumat' ? maxJamJumat : maxJam;

        if (jam > currentMax) {
            showToast(`Ditolak! Jam ke-${jam} melebihi batas maksimal ${currentMax} jam pada hari ${hari}`,'error');
            return;
        }
        const allJ = await getAllRecords(STORES.JADWAL);
        const existing = allJ.find(j=>j.kelasId===kelasId&&j.mingguKe===minggu&&j.tahunAjaran===tahun&&j.semester===sem);
        if (existing && existing.slots) {
            const hariSlots = existing.slots.filter(s=>s.hari===hari&&s.mapelId&&!(s.hari===hari&&s.jam===jam));
            if (hariSlots.length >= currentMax) {
                showToast(`Ditolak! Hari ${hari} sudah penuh (${currentMax} jam). Tidak bisa menambah lagi.`,'error');
                return;
            }
        }
    }

    let allJadwal = await getAllRecords(STORES.JADWAL);
    let jadwal = allJadwal.find(j=>j.kelasId===kelasId&&j.mingguKe===minggu&&j.tahunAjaran===tahun&&j.semester===sem);

    if (!jadwal) {
        jadwal = { kelasId, mingguKe:minggu, tahunAjaran:tahun, semester:sem, slots:[] };
        const id = await addRecord(STORES.JADWAL, jadwal);
        jadwal.id = id;
        jadwal = await getRecord(STORES.JADWAL, id);
    }

    if (!jadwal.slots) jadwal.slots = [];
    jadwal.slots = jadwal.slots.filter(s=>!(s.hari===hari&&s.jam===jam));
    if (mapelId) jadwal.slots.push({ hari, jam, mapelId, guruId, ruang });
    await updateRecord(STORES.JADWAL, jadwal);

    closeModal();
    loadJadwalGrid();
    showToast('Jadwal disimpan','success');
}

async function showJadwalValidation(kelasId, minggu, tahun, sem) {
    const el = document.getElementById('jadwalValidation');
    const issues = await runFullValidation(kelasId, minggu, tahun, sem);

    if (!issues.length) {
        el.innerHTML = '<div class="card"><div class="card-body"><div class="validation-alert validation-ok">✅ <strong>Validasi OK</strong> — Tidak ada masalah ditemukan pada jadwal ini.</div></div></div>';
        return;
    }

    const errors = issues.filter(i => i.type === 'error');
    const warnings = issues.filter(i => i.type === 'warning');
    const infos = issues.filter(i => i.type === 'info');

    let html = '<div class="card"><div class="card-header"><h2>🔍 Validasi Otomatis</h2><span style="font-size:12px;color:var(--text-light)">' + issues.length + ' masalah ditemukan</span></div><div class="card-body">';

    if (errors.length) {
        html += '<div class="validation-section"><h4 style="color:var(--danger);margin-bottom:8px">🚫 Error (' + errors.length + ')</h4>';
        errors.forEach(i => { html += `<div class="validation-alert validation-error">${i.icon} <strong>${i.category}:</strong> ${i.message}</div>`; });
        html += '</div>';
    }
    if (warnings.length) {
        html += '<div class="validation-section"><h4 style="color:var(--warning);margin-bottom:8px">⚠️ Peringatan (' + warnings.length + ')</h4>';
        warnings.forEach(i => { html += `<div class="validation-alert validation-warning">${i.icon} <strong>${i.category}:</strong> ${i.message}</div>`; });
        html += '</div>';
    }
    if (infos.length) {
        html += '<div class="validation-section"><h4 style="color:var(--info);margin-bottom:8px">📚 Informasi (' + infos.length + ')</h4>';
        infos.forEach(i => { html += `<div class="validation-alert validation-info">${i.icon} <strong>${i.category}:</strong> ${i.message}</div>`; });
        html += '</div>';
    }

    html += '</div></div>';
    el.innerHTML = html;
}

function copySchedulePrompt() {
    const tahun = document.getElementById('jadwalTahun').value;
    const sem = document.getElementById('jadwalSemester').value;
    const minggu = parseInt(document.getElementById('jadwalMinggu').value);
    let opts=''; for(let i=1;i<=18;i++) if(i!==minggu) opts+=`<option value="${i}">Minggu ke-${i}</option>`;
    openModal('Salin Jadwal', `<p style="margin-bottom:12px">Salin jadwal dari minggu lain ke <strong>Minggu ke-${minggu}</strong></p><div class="form-group"><label>Dari Minggu</label><select class="form-control" id="fCopyFrom">${opts}</select></div>`,
        `<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="doCopySchedule(${minggu},'${tahun}','${sem}')">Salin</button>`);
}

async function doCopySchedule(toMinggu, tahun, sem) {
    const from = parseInt(document.getElementById('fCopyFrom').value);
    await copySchedule(from, toMinggu, tahun, sem);
    closeModal(); loadJadwalGrid(); showToast('Jadwal berhasil disalin','success');
}

function printCurrentJadwalKelas() {
    const kVal = document.getElementById('jadwalKelas').value;
    const k = isNaN(parseInt(kVal)) ? kVal : parseInt(kVal);
    const t=document.getElementById('jadwalTahun').value, s=document.getElementById('jadwalSemester').value, m=parseInt(document.getElementById('jadwalMinggu').value);
    if(!k){showToast('Pilih kelas dulu','warning');return;} printJadwalKelas(k,m,t,s);
}
function exportCurrentToExcel() {
    const kVal = document.getElementById('jadwalKelas').value;
    const k = isNaN(parseInt(kVal)) ? kVal : parseInt(kVal);
    const t=document.getElementById('jadwalTahun').value, s=document.getElementById('jadwalSemester').value, m=parseInt(document.getElementById('jadwalMinggu').value);
    if(!k){showToast('Pilih kelas dulu','warning');return;} exportToExcel(k,m,t,s);
}

/* ========== PRINT/EXPORT DIALOGS ========== */
async function openPrintKelasDialog() {
    const kelas = await getAllRecords(STORES.KELAS);
    const opts = '<option value="all">-- Semua Kelas --</option>' + 
                 '<option value="all-x">-- Semua Kelas X --</option>' + 
                 '<option value="all-xi">-- Semua Kelas XI --</option>' + 
                 '<option value="all-xii">-- Semua Kelas XII --</option>' + 
                 kelas.map(k=>`<option value="${k.id}">${k.nama}</option>`).join('');
    let mOpts=''; for(let i=1;i<=18;i++) mOpts+=`<option value="${i}">Minggu ke-${i}</option>`;
    openModal('Cetak Jadwal Kelas',`
    <div class="form-group"><label>Kelas</label><select class="form-control" id="fPrintKelas">${opts}</select></div>
    <div class="form-row"><div class="form-group"><label>Tahun Ajaran</label><select class="form-control" id="fPrintTahun"><option>2025/2026</option><option selected>2026/2027</option></select></div>
    <div class="form-group"><label>Semester</label><select class="form-control" id="fPrintSem"><option value="ganjil">Ganjil</option><option value="genap">Genap</option></select></div></div>
    <div class="form-group"><label>Minggu</label><select class="form-control" id="fPrintMinggu">${mOpts}</select></div>`,
    `<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="doPrintKelas()"><i class="fas fa-print"></i> Cetak</button>`);
}
function doPrintKelas(){
    const kStr = document.getElementById('fPrintKelas').value;
    const k = kStr.startsWith('all') ? kStr : parseInt(kStr);
    const t=document.getElementById('fPrintTahun').value,s=document.getElementById('fPrintSem').value,m=parseInt(document.getElementById('fPrintMinggu').value);
    closeModal();
    printJadwalKelas(k,m,t,s);
}

async function openPrintGuruDialog() {
    const guru = await getAllRecords(STORES.GURU);
    const opts = guru.filter(g=>g.status==='aktif').map(g=>`<option value="${g.id}">${g.nama}</option>`).join('');
    let mOpts=''; for(let i=1;i<=18;i++) mOpts+=`<option value="${i}">Minggu ke-${i}</option>`;
    openModal('Cetak Jadwal Guru',`
    <div class="form-group"><label>Guru</label><select class="form-control" id="fPrintGuru">${opts}</select></div>
    <div class="form-row"><div class="form-group"><label>Tahun Ajaran</label><select class="form-control" id="fPrintGTahun"><option>2025/2026</option><option selected>2026/2027</option></select></div>
    <div class="form-group"><label>Semester</label><select class="form-control" id="fPrintGSem"><option value="ganjil">Ganjil</option><option value="genap">Genap</option></select></div></div>
    <div class="form-group"><label>Minggu</label><select class="form-control" id="fPrintGMinggu">${mOpts}</select></div>`,
    `<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="doPrintGuru()"><i class="fas fa-print"></i> Cetak</button>`);
}
function doPrintGuru(){const g=parseInt(document.getElementById('fPrintGuru').value),t=document.getElementById('fPrintGTahun').value,s=document.getElementById('fPrintGSem').value,m=parseInt(document.getElementById('fPrintGMinggu').value);closeModal();printJadwalGuru(g,m,t,s);}

async function openExportExcelDialog() {
    const kelas = await getAllRecords(STORES.KELAS);
    const opts = '<option value="all">-- Semua Kelas --</option>' + 
                 '<option value="all-x">-- Semua Kelas X --</option>' + 
                 '<option value="all-xi">-- Semua Kelas XI --</option>' + 
                 '<option value="all-xii">-- Semua Kelas XII --</option>' + 
                 kelas.map(k=>`<option value="${k.id}">${k.nama}</option>`).join('');
    let mOpts=''; for(let i=1;i<=18;i++) mOpts+=`<option value="${i}">Minggu ke-${i}</option>`;
    openModal('Export Excel',`
    <div class="form-group"><label>Kelas</label><select class="form-control" id="fExpKelas">${opts}</select></div>
    <div class="form-row"><div class="form-group"><label>Tahun Ajaran</label><select class="form-control" id="fExpTahun"><option>2025/2026</option><option selected>2026/2027</option></select></div>
    <div class="form-group"><label>Semester</label><select class="form-control" id="fExpSem"><option value="ganjil">Ganjil</option><option value="genap">Genap</option></select></div></div>
    <div class="form-group"><label>Minggu</label><select class="form-control" id="fExpMinggu">${mOpts}</select></div>`,
    `<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-success" onclick="doExportExcel()"><i class="fas fa-file-excel"></i> Export</button>`);
}
function doExportExcel(){
    const kStr = document.getElementById('fExpKelas').value;
    const k = kStr.startsWith('all') ? kStr : parseInt(kStr);
    const t=document.getElementById('fExpTahun').value,s=document.getElementById('fExpSem').value,m=parseInt(document.getElementById('fExpMinggu').value);
    closeModal();
    exportToExcel(k,m,t,s);
}

/* ========== DASHBOARD ========== */
async function renderDashboard() {
    const gCount = await getCount(STORES.GURU);
    const kCount = await getCount(STORES.KELAS);
    const mCount = await getCount(STORES.MAPEL);
    const jCount = await getCount(STORES.JADWAL);
    document.getElementById('dashboardStats').innerHTML = `
    <div class="stat-card"><div class="stat-icon blue"><i class="fas fa-chalkboard-teacher"></i></div><div class="stat-info"><h3>${gCount}</h3><p>Total Guru</p></div></div>
    <div class="stat-card"><div class="stat-icon green"><i class="fas fa-school"></i></div><div class="stat-info"><h3>${kCount}</h3><p>Total Kelas</p></div></div>
    <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-book"></i></div><div class="stat-info"><h3>${mCount}</h3><p>Mata Pelajaran</p></div></div>
    <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-calendar-week"></i></div><div class="stat-info"><h3>${jCount}</h3><p>Jadwal Dibuat</p></div></div>`;

    const sel = document.getElementById('dashMinggu');
    if (!sel.options.length || sel.options.length === 1) {
        sel.innerHTML = '<option value="">Semua Minggu</option>';
        for(let i=1; i<=18; i++) sel.innerHTML += `<option value="${i}">Minggu ke-${i}</option>`;
    }

    await renderTeachingLoad();
}

async function renderTeachingLoad() {
    const tahun = document.getElementById('dashTahun').value;
    const semester = document.getElementById('dashSemester').value;
    const mingguStr = document.getElementById('dashMinggu').value;
    const mingguKe = mingguStr ? parseInt(mingguStr) : null;

    const stats = await getTeachingLoadStats(tahun, semester, mingguKe);
    const el = document.getElementById('teachingLoadStats');
    if (!stats.length || !stats.some(s=>s.totalHours>0)) { 
        el.innerHTML='<div class="empty-state"><div class="empty-icon">📊</div><h3>Belum ada data</h3><p>Tambahkan jadwal untuk melihat statistik sesuai filter</p></div>'; 
        return; 
    }
    const maxH = Math.max(...stats.map(s=>s.totalHours), 1);
    el.innerHTML='<table><thead><tr><th>Guru</th><th>Jam Mengajar</th><th>Kelas</th><th>Beban</th></tr></thead><tbody>'+stats.filter(s=>s.totalHours>0).map(s=>{
        const pct=Math.round(s.totalHours/maxH*100);
        return `<tr><td><strong>${s.guru.nama}</strong></td><td>${s.totalHours} jam</td><td>${s.totalKelas} kelas</td><td><div class="load-bar-wrapper"><div class="load-bar"><div class="load-bar-fill${pct>80?' high':''}" style="width:${pct}%"></div></div><span style="font-size:11px;min-width:35px">${pct}%</span></div></td></tr>`;
    }).join('')+'</tbody></table>';
}

/* ========== SETTINGS ========== */
async function saveSettingMaxJam() { await saveSetting('maxJam', document.getElementById('settingMaxJam').value); showToast('Pengaturan disimpan','success'); }
async function saveSettingMaxJamJumat() { await saveSetting('maxJamJumat', document.getElementById('settingMaxJamJumat').value); showToast('Pengaturan Jam Jumat disimpan','success'); }
async function saveSettingAutoBackup() { await saveSetting('autoBackup', document.getElementById('settingAutoBackup').checked); }

async function saveSettingIdentitas() {
    const identitas = {
        kepsek: document.getElementById('settingKepsek').value.trim(),
        nipKepsek: document.getElementById('settingNipKepsek').value.trim(),
        wakasek: document.getElementById('settingWakasek').value.trim(),
        nipWakasek: document.getElementById('settingNipWakasek').value.trim()
    };
    await saveSetting('identitasSekolah', JSON.stringify(identitas));
    showToast('Identitas sekolah disimpan', 'success');
}

async function saveSettingLogo(input) {
    if (!input.files || !input.files[0]) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = async function(e) {
        const base64Str = e.target.result;
        await saveSetting('appLogo', base64Str);
        document.getElementById('appLogoImage').src = base64Str;
        showToast('Logo aplikasi berhasil diperbarui', 'success');
    };
    reader.readAsDataURL(file);
}

/* ========== BLOK HARI SETTINGS ========== */
async function saveSettingBlokHari() {
    const enabled = document.getElementById('settingBlokHari').checked;
    await saveSetting('blokHariEnabled', enabled);
    const configEl = document.getElementById('blokHariConfig');
    if (enabled) {
        configEl.classList.remove('hidden');
        renderBlokHariCheckboxes();
    } else {
        configEl.classList.add('hidden');
    }
    showToast(enabled ? 'Mode Blok Hari diaktifkan' : 'Mode Blok Hari dinonaktifkan', 'success');
}

async function renderBlokHariCheckboxes() {
    const saved = await getSetting('blokHariConfig');
    const config = saved ? JSON.parse(saved) : { jurusan: ['Senin','Selasa','Rabu','Kamis'], umum: ['Jumat','Sabtu'] };

    const hariList = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];

    const jurusanEl = document.getElementById('hariJurusanCheckboxes');
    const umumEl = document.getElementById('hariUmumCheckboxes');

    jurusanEl.innerHTML = hariList.map(h => {
        const checked = config.jurusan.includes(h) ? 'checked' : '';
        return `<label class="hari-check-label"><input type="checkbox" value="${h}" ${checked} class="hari-check-jurusan"> ${h}</label>`;
    }).join('');

    umumEl.innerHTML = hariList.map(h => {
        const checked = config.umum.includes(h) ? 'checked' : '';
        return `<label class="hari-check-label"><input type="checkbox" value="${h}" ${checked} class="hari-check-umum"> ${h}</label>`;
    }).join('');
}

async function saveBlokHariConfig() {
    const jurusan = Array.from(document.querySelectorAll('.hari-check-jurusan:checked')).map(cb => cb.value);
    const umum = Array.from(document.querySelectorAll('.hari-check-umum:checked')).map(cb => cb.value);

    // Validate: no overlap
    const overlap = jurusan.filter(h => umum.includes(h));
    if (overlap.length > 0) {
        showToast(`Hari ${overlap.join(', ')} tidak boleh masuk di kedua kategori!`, 'error');
        return;
    }

    // Validate: at least 1 day each
    if (jurusan.length === 0 || umum.length === 0) {
        showToast('Minimal pilih 1 hari untuk tiap kategori', 'warning');
        return;
    }

    const config = { jurusan, umum };
    await saveSetting('blokHariConfig', JSON.stringify(config));
    showToast(`Hari Jurusan: ${jurusan.join(', ')} | Hari Umum: ${umum.join(', ')}`, 'success');
}

async function getBlokHariConfig() {
    const enabled = await getSetting('blokHariEnabled');
    if (!enabled) return null;
    const saved = await getSetting('blokHariConfig');
    return saved ? JSON.parse(saved) : { jurusan: ['Senin','Selasa','Rabu','Kamis'], umum: ['Jumat','Sabtu'] };
}

async function loadBlokHariSettings() {
    const enabled = await getSetting('blokHariEnabled');
    if (enabled) {
        document.getElementById('settingBlokHari').checked = true;
        document.getElementById('blokHariConfig').classList.remove('hidden');
        renderBlokHariCheckboxes();
    }
}

async function confirmResetDB() {
    if (!confirm('PERINGATAN: Semua data akan dihapus permanen. Lanjutkan?')) return;
    if (!confirm('Apakah Anda yakin? Tindakan ini tidak bisa dibatalkan.')) return;
    await resetDatabase();
    showToast('Database berhasil direset','success');
    refreshCurrentPage(); updateBadges();
}

/* ========== INIT ========== */
async function initApp() {
    try {
        await openDB();

        // One-time cleanup script to remove "Kelas " from class names
        const allClasses = await getAllRecords(STORES.KELAS) || [];
        for (const k of allClasses) {
            if (k.nama.startsWith("Kelas ")) {
                const newName = k.nama.replace("Kelas ", "").trim();
                console.log(`Mengubah nama kelas otomatis dari "${k.nama}" menjadi "${newName}"`);
                
                let tingkat = "X";
                if (newName.startsWith("XII ")) tingkat = "XII";
                else if (newName.startsWith("XI ")) tingkat = "XI";
                
                k.nama = newName;
                k.tingkat = tingkat;
                k.jurusan = newName.replace(`${tingkat} `, "").trim();
                
                await updateRecord(STORES.KELAS, k);
            }
        }

        await initDefaultGuruData();
        await initDefaultMapelData();
        await initDefaultKelasData();
        const dark = await getSetting('darkMode');
        if (dark) { document.body.setAttribute('data-theme','dark'); document.getElementById('darkModeIcon').className='fas fa-sun'; document.getElementById('settingDarkMode').checked=true; }
        const maxJam = await getSetting('maxJam');
        if (maxJam) document.getElementById('settingMaxJam').value = maxJam;
        const maxJamJumat = await getSetting('maxJamJumat');
        if (maxJamJumat) document.getElementById('settingMaxJamJumat').value = maxJamJumat;
        
        // Identitas Sekolah
        const savedLogo = await getSetting('appLogo');
        if (savedLogo) document.getElementById('appLogoImage').src = savedLogo;
        
        const identitasJson = await getSetting('identitasSekolah');
        if (identitasJson) {
            const identitas = JSON.parse(identitasJson);
            document.getElementById('settingKepsek').value = identitas.kepsek || '';
            document.getElementById('settingNipKepsek').value = identitas.nipKepsek || '';
            document.getElementById('settingWakasek').value = identitas.wakasek || '';
            document.getElementById('settingNipWakasek').value = identitas.nipWakasek || '';
        }
        
        await loadBlokHariSettings();
        await updateBadges();
        await renderDashboard();
        showToast('Aplikasi siap digunakan','success');
    } catch(e) { console.error(e); showToast('Error: '+e.message,'error'); }
}

document.addEventListener('DOMContentLoaded', initApp);
