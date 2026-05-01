/* ui.js - Core UI helpers, navigation, CRUD modals for Guru/Kelas/Mapel */

let currentPage = 'dashboard';
let calMonth = new Date().getMonth();
let calYear = new Date().getFullYear();
let editId = null;

function showToast(msg, type='info') {
    const c = document.getElementById('toastContainer');
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.innerHTML = '<i class="fas fa-' + (type==='success'?'check-circle':type==='error'?'exclamation-circle':'info-circle') + '"></i> ' + msg;
    c.appendChild(t);
    setTimeout(() => { t.classList.add('toast-exit'); setTimeout(() => t.remove(), 300); }, 3000);
}

function showPage(page) {
    currentPage = page;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + page).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
    if (window.innerWidth < 1024) { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebarOverlay').classList.remove('show'); }
    refreshPageData(page);
}

function toggleSidebar() {
    const s = document.getElementById('sidebar');
    const o = document.getElementById('sidebarOverlay');
    s.classList.toggle('open'); o.classList.toggle('show');
}

function toggleDarkMode() {
    const isDark = document.body.getAttribute('data-theme') === 'dark';
    document.body.setAttribute('data-theme', isDark ? '' : 'dark');
    document.getElementById('darkModeIcon').className = isDark ? 'fas fa-moon' : 'fas fa-sun';
    document.getElementById('settingDarkMode').checked = !isDark;
    saveSetting('darkMode', !isDark);
}

function openModal(title, bodyHtml, footerHtml) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFooter').innerHTML = footerHtml;
    document.getElementById('modalOverlay').classList.add('show');
}

function closeModal() { document.getElementById('modalOverlay').classList.remove('show'); document.getElementById('modalContent').classList.remove('modal-wide'); editId = null; }

async function refreshPageData(page) {
    if (page === 'dashboard') await renderDashboard();
    else if (page === 'guru') await renderGuruTable();
    else if (page === 'kelas') await renderKelasTable();
    else if (page === 'mapel') await renderMapelTable();
    else if (page === 'jadwal') await initJadwalPage();
    else if (page === 'kalender') await renderCalendar();
}

function refreshCurrentPage() { refreshPageData(currentPage); }

async function updateBadges() {
    document.getElementById('guruCount').textContent = await getCount(STORES.GURU);
    document.getElementById('kelasCount').textContent = await getCount(STORES.KELAS);
    document.getElementById('mapelCount').textContent = await getCount(STORES.MAPEL);
}

/* ========== GURU CRUD ========== */
function openGuruModal(guru) {
    editId = guru ? guru.id : null;
    const f = `
    <div class="form-row"><div class="form-group"><label>Nama Guru</label><input class="form-control" id="fGuruNama" value="${guru?.nama||''}"></div>
    <div class="form-group"><label>NIP</label><input class="form-control" id="fGuruNip" value="${guru?.nip||''}"></div></div>
    <div class="form-row"><div class="form-group"><label>Bidang Keahlian</label><input class="form-control" id="fGuruBidang" value="${guru?.bidang||''}"></div>
    <div class="form-group"><label>Nomor HP</label><input class="form-control" id="fGuruHp" value="${guru?.hp||''}"></div></div>
    <div class="form-group"><label>Status</label><select class="form-control" id="fGuruStatus"><option value="aktif" ${guru?.status!=='nonaktif'?'selected':''}>Aktif</option><option value="nonaktif" ${guru?.status==='nonaktif'?'selected':''}>Non-Aktif</option></select></div>`;
    openModal(editId ? 'Edit Guru' : 'Tambah Guru', f, '<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveGuru()"><i class="fas fa-save"></i> Simpan</button>');
}

async function saveGuru() {
    const d = { nama: document.getElementById('fGuruNama').value.trim(), nip: document.getElementById('fGuruNip').value.trim(), bidang: document.getElementById('fGuruBidang').value.trim(), hp: document.getElementById('fGuruHp').value.trim(), status: document.getElementById('fGuruStatus').value };
    if (!d.nama) { showToast('Nama guru wajib diisi','error'); return; }
    try {
        if (editId) { d.id = editId; await updateRecord(STORES.GURU, d); showToast('Guru berhasil diupdate','success'); }
        else { await addRecord(STORES.GURU, d); showToast('Guru berhasil ditambahkan','success'); }
        closeModal(); renderGuruTable(); updateBadges();
    } catch(e) { showToast('Error: '+e.message,'error'); }
}

async function deleteGuru(id) {
    if (!confirm('Hapus guru ini?')) return;
    await deleteRecord(STORES.GURU, id); showToast('Guru dihapus','success'); renderGuruTable(); updateBadges();
}

async function renderGuruTable() {
    let guru = await getAllRecords(STORES.GURU);
    const filter = document.getElementById('filterJurusan')?.value;
    if (filter) guru = guru.filter(g => g.bidang === filter);
    const bidangSet = new Set(); (await getAllRecords(STORES.GURU)).forEach(g => { if(g.bidang) bidangSet.add(g.bidang); });
    const sel = document.getElementById('filterJurusan');
    if (sel) { const v=sel.value; sel.innerHTML='<option value="">Semua Bidang</option>'; bidangSet.forEach(b => sel.innerHTML+=`<option value="${b}">${b}</option>`); sel.value=v; }
    const tbody = document.getElementById('guruTableBody');
    if (!guru.length) { tbody.innerHTML='<tr><td colspan="7" class="text-center" style="padding:32px;color:var(--text-muted)">Belum ada data guru</td></tr>'; return; }
    tbody.innerHTML = guru.map((g,i) => `<tr><td>${i+1}</td><td><strong>${g.nama}</strong></td><td>${g.nip||'-'}</td><td>${g.bidang||'-'}</td><td>${g.hp||'-'}</td><td><span class="status-badge ${g.status==='aktif'?'active':'inactive'}">${g.status==='aktif'?'Aktif':'Non-Aktif'}</span></td><td><div class="btn-group"><button class="btn btn-outline btn-sm btn-icon" onclick='openGuruModal(${JSON.stringify(g)})' title="Edit"><i class="fas fa-edit"></i></button><button class="btn btn-danger btn-sm btn-icon" onclick="deleteGuru(${g.id})" title="Hapus"><i class="fas fa-trash"></i></button></div></td></tr>`).join('');
}

/* ========== IMPORT GURU EXCEL ========== */
let importGuruData = []; // Parsed rows for preview

function openImportGuruModal() {
    const body = `
    <div class="import-excel-zone" id="importDropZone">
        <div class="import-drop-area" id="dropArea">
            <div class="import-drop-icon"><i class="fas fa-cloud-upload-alt"></i></div>
            <h3>Drag & Drop file Excel di sini</h3>
            <p>atau klik untuk memilih file</p>
            <p class="import-hint">Format: .xlsx, .xls — Maks 5MB</p>
            <input type="file" id="fImportGuruFile" accept=".xlsx,.xls" style="display:none" onchange="handleGuruExcelFile(this.files[0])">
        </div>
    </div>
    <div id="importGuruSheetSelect" class="hidden"></div>
    <div id="importGuruMapping" class="hidden"></div>
    <div id="importGuruPreview" class="hidden"></div>
    <div id="importGuruStatus" class="hidden"></div>`;

    const footer = `
    <button class="btn btn-outline" onclick="closeModal()">Batal</button>
    <button class="btn btn-outline" id="btnImportDownloadTemplate" onclick="downloadGuruTemplate()" title="Download template Excel"><i class="fas fa-download"></i> Template</button>
    <button class="btn btn-primary hidden" id="btnImportGuruSave" onclick="saveImportedGuru()"><i class="fas fa-save"></i> Simpan <span id="importGuruCountBadge"></span></button>`;

    openModal('Import Data Guru dari Excel', body, footer);

    // Make modal wider for import
    document.getElementById('modalContent').classList.add('modal-wide');

    // Setup drag & drop
    setTimeout(() => {
        const dropArea = document.getElementById('dropArea');
        if (!dropArea) return;

        dropArea.addEventListener('click', () => document.getElementById('fImportGuruFile').click());

        dropArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropArea.classList.add('drag-over');
        });
        dropArea.addEventListener('dragleave', () => {
            dropArea.classList.remove('drag-over');
        });
        dropArea.addEventListener('drop', (e) => {
            e.preventDefault();
            dropArea.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file) handleGuruExcelFile(file);
        });
    }, 100);
}

function handleGuruExcelFile(file) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['xlsx','xls'].includes(ext)) {
        showToast('Format file tidak didukung. Gunakan .xlsx atau .xls','error');
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        showToast('Ukuran file terlalu besar. Maksimal 5MB','error');
        return;
    }

    // Show loading state
    const dropArea = document.getElementById('dropArea');
    dropArea.innerHTML = `
        <div class="import-loading">
            <div class="import-spinner"></div>
            <p>Membaca file <strong>${file.name}</strong>...</p>
        </div>`;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheetNames = workbook.SheetNames;

            // Show file info
            dropArea.innerHTML = `
                <div class="import-file-info">
                    <div class="import-file-icon"><i class="fas fa-file-excel"></i></div>
                    <div>
                        <strong>${file.name}</strong>
                        <small>${(file.size/1024).toFixed(1)} KB — ${sheetNames.length} sheet</small>
                    </div>
                    <button class="btn btn-outline btn-sm" onclick="openImportGuruModal()" title="Ganti file"><i class="fas fa-redo"></i></button>
                </div>`;

            if (sheetNames.length > 1) {
                // Show sheet selector
                const sheetSelect = document.getElementById('importGuruSheetSelect');
                sheetSelect.classList.remove('hidden');
                sheetSelect.innerHTML = `
                    <div class="form-group">
                        <label>Pilih Sheet</label>
                        <select class="form-control" id="fImportSheet" onchange="processGuruSheet()">
                            ${sheetNames.map((s,i) => `<option value="${i}">${s}</option>`).join('')}
                        </select>
                    </div>`;
                // Store workbook globally
                window._importWorkbook = workbook;
                processGuruSheet();
            } else {
                window._importWorkbook = workbook;
                document.getElementById('importGuruSheetSelect').classList.add('hidden');
                processGuruSheetData(workbook.Sheets[sheetNames[0]]);
            }
        } catch (err) {
            showToast('Gagal membaca file Excel: ' + err.message, 'error');
            dropArea.innerHTML = `
                <div class="import-drop-icon" style="color:var(--danger)"><i class="fas fa-exclamation-triangle"></i></div>
                <h3 style="color:var(--danger)">Gagal Membaca File</h3>
                <p>${err.message}</p>
                <button class="btn btn-outline btn-sm mt-8" onclick="openImportGuruModal()"><i class="fas fa-redo"></i> Coba Lagi</button>`;
        }
    };
    reader.readAsArrayBuffer(file);
}

function processGuruSheet() {
    const wb = window._importWorkbook;
    const idx = parseInt(document.getElementById('fImportSheet').value);
    const sheet = wb.Sheets[wb.SheetNames[idx]];
    processGuruSheetData(sheet);
}

function processGuruSheetData(sheet) {
    const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!jsonData.length || jsonData.length < 2) {
        showToast('Sheet kosong atau hanya berisi header', 'warning');
        return;
    }

    const headers = jsonData[0].map(h => String(h).trim());
    const rows = jsonData.slice(1).filter(r => r.some(c => String(c).trim() !== ''));

    if (!rows.length) {
        showToast('Tidak ada data ditemukan di sheet ini', 'warning');
        return;
    }

    // Show column mapping
    const mappingDiv = document.getElementById('importGuruMapping');
    mappingDiv.classList.remove('hidden');

    const fields = [
        { key: 'nama', label: 'Nama Guru', required: true },
        { key: 'nip', label: 'NIP', required: false },
        { key: 'bidang', label: 'Bidang Keahlian', required: false },
        { key: 'hp', label: 'No. HP', required: false },
        { key: 'status', label: 'Status', required: false }
    ];

    const colOptions = headers.map((h, i) => `<option value="${i}">${h || 'Kolom ' + (i+1)}</option>`).join('');

    // Auto-detect columns
    function autoDetect(key) {
        const aliases = {
            nama: ['nama','name','nama guru','teacher','guru','nama lengkap','nama_guru'],
            nip: ['nip','nip/nik','nik','nuptk','id number','nip_guru'],
            bidang: ['bidang','bidang keahlian','jurusan','keahlian','mapel','mata pelajaran','bidang_keahlian','subject'],
            hp: ['hp','no hp','no. hp','telepon','telp','phone','no_hp','handphone','nomor hp','no telepon'],
            status: ['status','ket','keterangan','aktif','status_guru']
        };
        const targets = aliases[key] || [key];
        const idx = headers.findIndex(h => targets.includes(h.toLowerCase()));
        return idx >= 0 ? idx : '';
    }

    let mappingHtml = '<div class="import-mapping-grid"><h4 style="margin-bottom:12px;font-size:13px;color:var(--text-light)"><i class="fas fa-columns"></i> Petakan Kolom Excel → Data Guru</h4>';
    fields.forEach(f => {
        const detected = autoDetect(f.key);
        mappingHtml += `
        <div class="import-mapping-row">
            <span class="mapping-label">${f.label} ${f.required ? '<span style="color:var(--danger)">*</span>' : ''}</span>
            <span class="mapping-arrow"><i class="fas fa-arrow-right"></i></span>
            <select class="form-control mapping-select" id="mapCol_${f.key}" onchange="previewGuruImport()">
                <option value="">-- Lewati --</option>
                ${colOptions}
            </select>
        </div>`;
        // Set detected value after render
        setTimeout(() => {
            const el = document.getElementById('mapCol_' + f.key);
            if (el && detected !== '') el.value = detected;
        }, 50);
    });
    mappingHtml += '</div>';
    mappingDiv.innerHTML = mappingHtml;

    // Store raw data
    window._importGuruHeaders = headers;
    window._importGuruRows = rows;

    // Preview after mapping auto-detect
    setTimeout(() => previewGuruImport(), 150);
}

function previewGuruImport() {
    const rows = window._importGuruRows;
    if (!rows || !rows.length) return;

    const namaCol = document.getElementById('mapCol_nama')?.value;
    const nipCol = document.getElementById('mapCol_nip')?.value;
    const bidangCol = document.getElementById('mapCol_bidang')?.value;
    const hpCol = document.getElementById('mapCol_hp')?.value;
    const statusCol = document.getElementById('mapCol_status')?.value;

    if (namaCol === '') {
        document.getElementById('importGuruPreview').classList.add('hidden');
        document.getElementById('btnImportGuruSave').classList.add('hidden');
        showToast('Kolom "Nama Guru" wajib dipetakan', 'warning');
        return;
    }

    importGuruData = [];
    let skipped = 0;

    rows.forEach(row => {
        const nama = String(row[parseInt(namaCol)] || '').trim();
        if (!nama) { skipped++; return; }

        const nip = nipCol !== '' ? String(row[parseInt(nipCol)] || '').trim() : '';
        const bidang = bidangCol !== '' ? String(row[parseInt(bidangCol)] || '').trim() : '';
        const hp = hpCol !== '' ? String(row[parseInt(hpCol)] || '').trim() : '';
        let status = statusCol !== '' ? String(row[parseInt(statusCol)] || '').trim().toLowerCase() : 'aktif';

        // Normalize status
        if (['aktif','active','ya','yes','1','true','a'].includes(status)) status = 'aktif';
        else if (['nonaktif','non-aktif','inactive','tidak','no','0','false','n'].includes(status)) status = 'nonaktif';
        else status = 'aktif';

        importGuruData.push({ nama, nip, bidang, hp, status });
    });

    const previewDiv = document.getElementById('importGuruPreview');
    previewDiv.classList.remove('hidden');

    // Status summary
    const statusHtml = document.getElementById('importGuruStatus');
    statusHtml.classList.remove('hidden');
    statusHtml.innerHTML = `
        <div class="import-status-bar">
            <div class="import-stat">
                <span class="import-stat-num">${importGuruData.length}</span>
                <span class="import-stat-label">Data Valid</span>
            </div>
            <div class="import-stat warn">
                <span class="import-stat-num">${skipped}</span>
                <span class="import-stat-label">Dilewati</span>
            </div>
            <div class="import-stat total">
                <span class="import-stat-num">${rows.length}</span>
                <span class="import-stat-label">Total Baris</span>
            </div>
        </div>`;

    // Show preview table (max 50 rows)
    const maxPreview = Math.min(importGuruData.length, 50);
    let tableHtml = `
    <div class="import-preview-header">
        <h4><i class="fas fa-eye"></i> Preview Data (${maxPreview} dari ${importGuruData.length})</h4>
    </div>
    <div class="table-wrapper" style="max-height:280px;overflow-y:auto">
        <table>
            <thead><tr><th>No</th><th>Nama</th><th>NIP</th><th>Bidang</th><th>No. HP</th><th>Status</th></tr></thead>
            <tbody>`;

    for (let i = 0; i < maxPreview; i++) {
        const g = importGuruData[i];
        tableHtml += `<tr>
            <td>${i + 1}</td>
            <td><strong>${g.nama}</strong></td>
            <td>${g.nip || '-'}</td>
            <td>${g.bidang || '-'}</td>
            <td>${g.hp || '-'}</td>
            <td><span class="status-badge ${g.status === 'aktif' ? 'active' : 'inactive'}">${g.status === 'aktif' ? 'Aktif' : 'Non-Aktif'}</span></td>
        </tr>`;
    }
    if (importGuruData.length > maxPreview) {
        tableHtml += `<tr><td colspan="6" class="text-center" style="padding:12px;color:var(--text-muted);font-style:italic">...dan ${importGuruData.length - maxPreview} data lainnya</td></tr>`;
    }
    tableHtml += '</tbody></table></div>';
    previewDiv.innerHTML = tableHtml;

    // Show save button
    const saveBtn = document.getElementById('btnImportGuruSave');
    saveBtn.classList.remove('hidden');
    document.getElementById('importGuruCountBadge').textContent = `(${importGuruData.length} guru)`;
}

async function saveImportedGuru() {
    if (!importGuruData.length) {
        showToast('Tidak ada data untuk disimpan', 'warning');
        return;
    }

    const saveBtn = document.getElementById('btnImportGuruSave');
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...';

    let saved = 0;
    let failed = 0;

    try {
        for (const guru of importGuruData) {
            try {
                await addRecord(STORES.GURU, { ...guru });
                saved++;
            } catch (e) {
                failed++;
                console.error('Failed to save guru:', guru.nama, e);
            }
        }

        closeModal();
        importGuruData = [];
        window._importWorkbook = null;
        window._importGuruHeaders = null;
        window._importGuruRows = null;

        if (failed > 0) {
            showToast(`${saved} guru berhasil diimpor, ${failed} gagal`, 'warning');
        } else {
            showToast(`${saved} guru berhasil diimpor dari Excel!`, 'success');
        }

        renderGuruTable();
        updateBadges();
        renderDashboard();
    } catch (e) {
        showToast('Error saat menyimpan: ' + e.message, 'error');
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fas fa-save"></i> Simpan';
    }
}

function downloadGuruTemplate() {
    const templateData = [
        ['Nama', 'NIP', 'Bidang Keahlian', 'No HP', 'Status'],
        ['Ahmad Fauzi, S.Pd', '198501012010011001', 'Teknik Komputer Jaringan', '081234567890', 'Aktif'],
        ['Siti Aminah, M.Pd', '197612152005022001', 'Akuntansi', '082345678901', 'Aktif'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(templateData);
    // Set column widths
    ws['!cols'] = [{ wch: 25 }, { wch: 22 }, { wch: 25 }, { wch: 16 }, { wch: 10 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Guru');
    XLSX.writeFile(wb, 'Template_Import_Guru.xlsx');
    showToast('Template berhasil diunduh', 'success');
}

/* ========== IMPORT MAPEL EXCEL ========== */
let importMapelData = [];

function openImportMapelModal() {
    const body = `
    <div class="import-excel-zone" id="importMapelDropZone">
        <div class="import-drop-area" id="mapelDropArea">
            <div class="import-drop-icon"><i class="fas fa-cloud-upload-alt"></i></div>
            <h3>Drag & Drop file Excel Mapel di sini</h3>
            <p>atau klik untuk memilih file</p>
            <p class="import-hint">Format: .xlsx, .xls — Maks 5MB</p>
            <input type="file" id="fImportMapelFile" accept=".xlsx,.xls" style="display:none" onchange="handleMapelExcelFile(this.files[0])">
        </div>
    </div>
    <div id="importMapelSheetSelect" class="hidden"></div>
    <div id="importMapelPreview" class="hidden"></div>
    <div id="importMapelStatus" class="hidden"></div>`;

    const footer = `
    <button class="btn btn-outline" onclick="closeModal()">Batal</button>
    <button class="btn btn-outline" onclick="downloadMapelTemplate()" title="Download template Excel"><i class="fas fa-download"></i> Template</button>
    <button class="btn btn-primary hidden" id="btnImportMapelSave" onclick="saveImportedMapel()"><i class="fas fa-save"></i> Simpan <span id="importMapelCountBadge"></span></button>`;

    openModal('Import Data Mapel dari Excel', body, footer);
    document.getElementById('modalContent').classList.add('modal-wide');

    setTimeout(() => {
        const dropArea = document.getElementById('mapelDropArea');
        if (!dropArea) return;
        dropArea.addEventListener('click', () => document.getElementById('fImportMapelFile').click());
        dropArea.addEventListener('dragover', (e) => { e.preventDefault(); dropArea.classList.add('drag-over'); });
        dropArea.addEventListener('dragleave', () => dropArea.classList.remove('drag-over'));
        dropArea.addEventListener('drop', (e) => {
            e.preventDefault(); dropArea.classList.remove('drag-over');
            if (e.dataTransfer.files[0]) handleMapelExcelFile(e.dataTransfer.files[0]);
        });
    }, 100);
}

function handleMapelExcelFile(file) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['xlsx','xls'].includes(ext)) { showToast('Format file harus .xlsx atau .xls', 'error'); return; }
    if (file.size > 5*1024*1024) { showToast('Ukuran file maks 5MB', 'error'); return; }

    const dropArea = document.getElementById('mapelDropArea');
    dropArea.innerHTML = `<div class="import-loading"><div class="import-spinner"></div><p>Membaca <strong>${file.name}</strong>...</p></div>`;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheetNames = workbook.SheetNames;

            dropArea.innerHTML = `
                <div class="import-file-info">
                    <div class="import-file-icon"><i class="fas fa-file-excel"></i></div>
                    <div><strong>${file.name}</strong><small>${(file.size/1024).toFixed(1)} KB — ${sheetNames.length} sheet</small></div>
                    <button class="btn btn-outline btn-sm" onclick="openImportMapelModal()"><i class="fas fa-redo"></i></button>
                </div>`;

            if (sheetNames.length > 1) {
                const sheetSelect = document.getElementById('importMapelSheetSelect');
                sheetSelect.classList.remove('hidden');
                sheetSelect.innerHTML = `<div class="form-group"><label>Pilih Sheet</label><select class="form-control" id="fImportMapelSheet" onchange="processMapelSheet()">${sheetNames.map((s,i) => `<option value="${i}">${s}</option>`).join('')}</select></div>`;
                window._importMapelWorkbook = workbook;
                processMapelSheet();
            } else {
                window._importMapelWorkbook = workbook;
                document.getElementById('importMapelSheetSelect').classList.add('hidden');
                processMapelSheetData(workbook.Sheets[sheetNames[0]]);
            }
        } catch (err) {
            showToast('Gagal membaca Excel: ' + err.message, 'error');
            dropArea.innerHTML = `<h3 style="color:var(--danger)">Gagal Membaca File</h3><button class="btn btn-outline btn-sm mt-8" onclick="openImportMapelModal()">Coba Lagi</button>`;
        }
    };
    reader.readAsArrayBuffer(file);
}

function processMapelSheet() {
    const wb = window._importMapelWorkbook;
    const idx = parseInt(document.getElementById('fImportMapelSheet').value);
    processMapelSheetData(wb.Sheets[wb.SheetNames[idx]]);
}

async function processMapelSheetData(sheet) {
    const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!jsonData.length || jsonData.length < 2) { showToast('Sheet kosong atau tidak ada data', 'warning'); return; }

    const rows = jsonData.slice(1).filter(r => r.some(c => String(c).trim() !== ''));
    if (!rows.length) { showToast('Tidak ada baris data di sheet ini', 'warning'); return; }

    const allGuru = await getAllRecords(STORES.GURU);
    importMapelData = [];
    
    for (const row of rows) {
        const nama = String(row[0]||'').trim();
        const jam = parseInt(row[1]) || 2;
        const katRaw = String(row[2]||'').trim().toLowerCase();
        const kategori = katRaw.includes('jurusan') || katRaw.includes('produktif') ? 'jurusan' : 'umum';
        const namaGuru = String(row[3]||'').trim().toLowerCase();
        
        let guruId = null;
        if (namaGuru) {
            const found = allGuru.find(g => g.nama.toLowerCase().includes(namaGuru));
            if (found) guruId = found.id;
        }

        if (nama) {
            importMapelData.push({ nama, jamPerBlok: jam, kategori, guruId });
        }
    }

    updateMapelPreview(allGuru);
}

function updateMapelPreview(allGuru) {
    const previewDiv = document.getElementById('importMapelPreview');
    const saveBtn = document.getElementById('btnImportMapelSave');
    const statusHtml = document.getElementById('importMapelStatus');

    if (!importMapelData.length) {
        previewDiv.classList.add('hidden');
        statusHtml.classList.remove('hidden');
        statusHtml.innerHTML = `<div class="alert error">0 data valid ditemukan. Periksa kembali Excel Anda.</div>`;
        saveBtn.classList.add('hidden');
        return;
    }

    statusHtml.classList.remove('hidden');
    statusHtml.innerHTML = `<div class="import-status-bar"><div class="import-stat-item"><span class="import-stat-num">${importMapelData.length}</span><span class="import-stat-label">Total Data Valid</span></div></div>`;

    let tableHtml = `<div class="mt-16"><h4><i class="fas fa-eye"></i> Preview Data</h4><div class="table-wrapper"><table style="font-size:12px;"><thead><tr><th>No</th><th>Mapel</th><th>Kategori</th><th>Jam</th><th>Guru Terdeteksi</th></tr></thead><tbody>`;

    for (let i = 0; i < Math.min(importMapelData.length, 50); i++) {
        const m = importMapelData[i];
        let guruName = '-';
        if (m.guruId) {
            const g = allGuru.find(x => x.id === m.guruId);
            if (g) guruName = `<span style="color:var(--success);font-weight:600;"><i class="fas fa-check-circle"></i> ${g.nama}</span>`;
        } else {
            guruName = `<span style="color:var(--warning);"><i class="fas fa-exclamation-circle"></i> Belum Dipilih</span>`;
        }

        tableHtml += `<tr><td>${i+1}</td><td><strong>${m.nama}</strong></td><td>${m.kategori==='jurusan'?'Jurusan':'Umum'}</td><td>${m.jamPerBlok}</td><td>${guruName}</td></tr>`;
    }
    
    if (importMapelData.length > 50) tableHtml += `<tr><td colspan="5" class="text-center">...dan ${importMapelData.length - 50} data lainnya</td></tr>`;

    tableHtml += `</tbody></table></div></div>`;
    previewDiv.innerHTML = tableHtml;
    previewDiv.classList.remove('hidden');

    document.getElementById('importMapelCountBadge').textContent = `(${importMapelData.length} mapel)`;
    saveBtn.classList.remove('hidden');
}

async function saveImportedMapel() {
    if (!importMapelData.length) return;
    const saveBtn = document.getElementById('btnImportMapelSave');
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...';

    let saved = 0; let failed = 0;
    try {
        for (const mapel of importMapelData) {
            try { await addRecord(STORES.MAPEL, mapel); saved++; } 
            catch (e) { failed++; }
        }
        closeModal();
        importMapelData = [];
        window._importMapelWorkbook = null;
        if (failed > 0) showToast(`${saved} mapel diimpor, ${failed} gagal`, 'warning');
        else showToast(`${saved} mapel berhasil diimpor!`, 'success');
        renderMapelTable();
        updateBadges();
        renderDashboard();
    } catch (e) {
        showToast('Error: ' + e.message, 'error');
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fas fa-save"></i> Simpan';
    }
}

function downloadMapelTemplate() {
    const templateData = [
        ['Nama Mata Pelajaran', 'Jumlah Jam', 'Kategori', 'Nama Guru Pengampu (Opsional)'],
        ['Pendidikan Agama Islam', 3, 'umum', 'Ahmad Fauzi'],
        ['Dasar TJKT', 12, 'jurusan', ''],
        ['Bahasa Indonesia', 4, 'umum', ''],
    ];
    const ws = XLSX.utils.aoa_to_sheet(templateData);
    ws['!cols'] = [{ wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 35 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Mapel');
    XLSX.writeFile(wb, 'Template_Import_Mapel.xlsx');
    showToast('Template berhasil diunduh', 'success');
}

/* ========== KELAS CRUD ========== */
function openKelasModal(kelas) {
    editId = kelas ? kelas.id : null;
    const f = `
    <div class="form-group"><label>Nama Kelas</label><input class="form-control" id="fKelasNama" value="${kelas?.nama||''}" placeholder="Contoh: X TKJ 1"></div>
    <div class="form-row"><div class="form-group"><label>Tingkat</label><select class="form-control" id="fKelasTingkat"><option value="X" ${kelas?.tingkat==='X'?'selected':''}>X</option><option value="XI" ${kelas?.tingkat==='XI'?'selected':''}>XI</option><option value="XII" ${kelas?.tingkat==='XII'?'selected':''}>XII</option></select></div>
    <div class="form-group"><label>Jurusan</label><input class="form-control" id="fKelasJurusan" value="${kelas?.jurusan||''}" placeholder="TKJ, TKR, AKL, dll"></div></div>`;
    openModal(editId ? 'Edit Kelas' : 'Tambah Kelas', f, '<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveKelas()"><i class="fas fa-save"></i> Simpan</button>');
}

async function saveKelas() {
    const d = { nama: document.getElementById('fKelasNama').value.trim(), tingkat: document.getElementById('fKelasTingkat').value, jurusan: document.getElementById('fKelasJurusan').value.trim() };
    if (!d.nama) { showToast('Nama kelas wajib diisi','error'); return; }
    try {
        if (editId) { d.id = editId; await updateRecord(STORES.KELAS, d); showToast('Kelas berhasil diupdate','success'); }
        else { await addRecord(STORES.KELAS, d); showToast('Kelas berhasil ditambahkan','success'); }
        closeModal(); renderKelasTable(); updateBadges();
    } catch(e) { showToast('Error: '+e.message,'error'); }
}

async function deleteKelas(id) {
    if (!confirm('Hapus kelas ini?')) return;
    await deleteRecord(STORES.KELAS, id); showToast('Kelas dihapus','success'); renderKelasTable(); updateBadges();
}

async function renderKelasTable() {
    const kelas = await getAllRecords(STORES.KELAS);
    const tbody = document.getElementById('kelasTableBody');
    if (!kelas.length) { tbody.innerHTML='<tr><td colspan="5" class="text-center" style="padding:32px;color:var(--text-muted)">Belum ada data kelas</td></tr>'; return; }
    tbody.innerHTML = kelas.map((k,i) => `<tr><td>${i+1}</td><td><strong>${k.nama}</strong></td><td>${k.tingkat||'-'}</td><td>${k.jurusan||'-'}</td><td><div class="btn-group"><button class="btn btn-outline btn-sm btn-icon" onclick='openKelasModal(${JSON.stringify(k)})' title="Edit"><i class="fas fa-edit"></i></button><button class="btn btn-danger btn-sm btn-icon" onclick="deleteKelas(${k.id})" title="Hapus"><i class="fas fa-trash"></i></button></div></td></tr>`).join('');
}

/* ========== MAPEL CRUD ========== */
async function openMapelModal(mapel) {
    editId = mapel ? mapel.id : null;
    const guru = await getAllRecords(STORES.GURU);
    const guruOpts = guru.filter(g=>g.status==='aktif').map(g => `<option value="${g.id}" ${mapel?.guruId===g.id?'selected':''}>${g.nama}</option>`).join('');
    const f = `
    <div class="form-group"><label>Nama Mata Pelajaran</label><input class="form-control" id="fMapelNama" value="${mapel?.nama||''}"></div>
    <div class="form-row">
        <div class="form-group"><label>Tingkat Kelas</label><select class="form-control" id="fMapelTingkat">
            <option value="Semua Tingkat" ${mapel?.tingkat==='Semua Tingkat'||!mapel?.tingkat?'selected':''}>Semua Tingkat</option>
            <option value="X" ${mapel?.tingkat==='X'?'selected':''}>Kelas X</option>
            <option value="XI" ${mapel?.tingkat==='XI'?'selected':''}>Kelas XI</option>
            <option value="X dan XI" ${mapel?.tingkat==='X dan XI'?'selected':''}>Kelas X dan XI</option>
            <option value="XII" ${mapel?.tingkat==='XII'?'selected':''}>Kelas XII</option>
        </select></div>
        <div class="form-group"><label>Guru Pengampu</label><select class="form-control" id="fMapelGuru"><option value="">-- Pilih Guru --</option>${guruOpts}</select></div>
    </div>
    <div class="form-row">
        <div class="form-group"><label>Jumlah Jam Per Blok</label><input type="number" class="form-control" id="fMapelJam" value="${mapel?.jamPerBlok||2}" min="1" max="40"></div>
        <div class="form-group"><label>Kategori Mapel</label><select class="form-control" id="fMapelKategori"><option value="umum" ${mapel?.kategori!=='jurusan'?'selected':''}>📘 Mapel Umum</option><option value="jurusan" ${mapel?.kategori==='jurusan'?'selected':''}>🔧 Mapel Jurusan/Produktif</option></select></div>
    </div>`;
    openModal(editId ? 'Edit Mapel' : 'Tambah Mapel', f, '<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveMapel()"><i class="fas fa-save"></i> Simpan</button>');
}

async function saveMapel() {
    const d = { 
        nama: document.getElementById('fMapelNama').value.trim(), 
        tingkat: document.getElementById('fMapelTingkat').value,
        guruId: parseInt(document.getElementById('fMapelGuru').value)||null, 
        jamPerBlok: parseInt(document.getElementById('fMapelJam').value)||2, 
        kategori: document.getElementById('fMapelKategori').value 
    };
    if (!d.nama) { showToast('Nama mapel wajib diisi','error'); return; }
    try {
        if (editId) { d.id = editId; await updateRecord(STORES.MAPEL, d); showToast('Mapel berhasil diupdate','success'); }
        else { await addRecord(STORES.MAPEL, d); showToast('Mapel berhasil ditambahkan','success'); }
        closeModal(); renderMapelTable(); updateBadges();
    } catch(e) { showToast('Error: '+e.message,'error'); }
}

async function deleteMapel(id) {
    if (!confirm('Hapus mapel ini?')) return;
    await deleteRecord(STORES.MAPEL, id); showToast('Mapel dihapus','success'); renderMapelTable(); updateBadges();
}

async function renderMapelTable() {
    const mapel = await getAllRecords(STORES.MAPEL);
    const guru = await getAllRecords(STORES.GURU);
    const gMap = {}; guru.forEach(g => gMap[g.id]=g.nama);
    const tbody = document.getElementById('mapelTableBody');
    if (!mapel.length) { tbody.innerHTML='<tr><td colspan="6" class="text-center" style="padding:32px;color:var(--text-muted)">Belum ada data mapel</td></tr>'; return; }
    tbody.innerHTML = mapel.map((m,i) => {
        const katBadge = m.kategori === 'jurusan'
            ? '<span class="kategori-badge kategori-jurusan">🔧 Jurusan</span>'
            : '<span class="kategori-badge kategori-umum">📘 Umum</span>';
        return `<tr><td>${i+1}</td><td><strong>${m.nama}</strong></td><td><span class="badge" style="background:var(--bg-lighter);color:var(--text-main)">${m.tingkat||'Semua Tingkat'}</span></td><td>${gMap[m.guruId]||'-'}</td><td>${m.jamPerBlok||'-'} jam</td><td>${katBadge}</td><td><div class="btn-group"><button class="btn btn-outline btn-sm btn-icon" onclick='openMapelModal(${JSON.stringify(m)})' title="Edit"><i class="fas fa-edit"></i></button><button class="btn btn-danger btn-sm btn-icon" onclick="deleteMapel(${m.id})" title="Hapus"><i class="fas fa-trash"></i></button></div></td></tr>`;
    }).join('');
}

/* ========== KALENDER ========== */
function openKalenderModal(item) {
    editId = item ? item.id : null;
    const f = `
    <div class="form-row"><div class="form-group"><label>Tanggal Mulai</label><input type="date" class="form-control" id="fKalStart" value="${item?.startDate||''}"></div>
    <div class="form-group"><label>Tanggal Selesai</label><input type="date" class="form-control" id="fKalEnd" value="${item?.endDate||''}"></div></div>
    <div class="form-row"><div class="form-group"><label>Tipe</label><select class="form-control" id="fKalTipe"><option value="kbm" ${item?.tipe==='kbm'?'selected':''}>KBM Aktif</option><option value="ujian" ${item?.tipe==='ujian'?'selected':''}>Ujian</option><option value="libur" ${item?.tipe==='libur'?'selected':''}>Libur</option><option value="prakerin" ${item?.tipe==='prakerin'?'selected':''}>Prakerin/PKL</option></select></div>
    <div class="form-group"><label>Keterangan</label><input class="form-control" id="fKalKet" value="${item?.keterangan||''}"></div></div>`;
    openModal(editId ? 'Edit Kalender' : 'Tambah Kalender', f, '<button class="btn btn-outline" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveKalender()"><i class="fas fa-save"></i> Simpan</button>');
}

async function saveKalender() {
    const d = { startDate: document.getElementById('fKalStart').value, endDate: document.getElementById('fKalEnd').value, tipe: document.getElementById('fKalTipe').value, keterangan: document.getElementById('fKalKet').value.trim() };
    if (!d.startDate || !d.endDate) { showToast('Tanggal wajib diisi','error'); return; }
    try {
        if (editId) { d.id = editId; await updateRecord(STORES.KALENDER, d); showToast('Kalender diupdate','success'); }
        else { await addRecord(STORES.KALENDER, d); showToast('Kalender ditambahkan','success'); }
        closeModal(); renderCalendar();
    } catch(e) { showToast('Error: '+e.message,'error'); }
}

async function deleteKalender(id) {
    if (!confirm('Hapus item ini?')) return;
    await deleteRecord(STORES.KALENDER, id); showToast('Item dihapus','success'); renderCalendar();
}

async function renderCalendar() {
    const items = await getAllRecords(STORES.KALENDER);
    const title = document.getElementById('calendarTitle');
    const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    title.textContent = months[calMonth] + ' ' + calYear;

    const grid = document.getElementById('calendarGrid');
    const days = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
    let html = days.map(d => `<div class="calendar-header-cell">${d}</div>`).join('');

    const first = new Date(calYear, calMonth, 1);
    const last = new Date(calYear, calMonth + 1, 0);
    const startDay = first.getDay();
    const today = new Date();

    for (let i = 0; i < startDay; i++) {
        const d = new Date(calYear, calMonth, -startDay + i + 1);
        html += `<div class="calendar-cell other-month"><span class="cal-date">${d.getDate()}</span></div>`;
    }
    for (let d = 1; d <= last.getDate(); d++) {
        const date = new Date(calYear, calMonth, d);
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const ds = `${y}-${m}-${day}`;
        const isToday = date.toDateString() === today.toDateString();
        let label = '';
        for (const it of items) {
            if (ds >= it.startDate && ds <= it.endDate) {
                const labels = {kbm:'KBM',ujian:'Ujian',libur:'Libur',prakerin:'PKL'};
                label = `<div class="cal-label ${it.tipe}">${labels[it.tipe]||it.tipe}</div>`;
                break;
            }
        }
        html += `<div class="calendar-cell${isToday?' today':''}"><span class="cal-date">${d}</span>${label}</div>`;
    }
    grid.innerHTML = html;

    // Render table
    const tbody = document.getElementById('kalenderTableBody');
    if (!items.length) { tbody.innerHTML='<tr><td colspan="6" class="text-center" style="padding:24px;color:var(--text-muted)">Belum ada data</td></tr>'; return; }
    const tipeLabels = {kbm:'KBM Aktif',ujian:'Ujian',libur:'Libur',prakerin:'Prakerin/PKL'};
    tbody.innerHTML = items.map((it,i) => `<tr><td>${i+1}</td><td>${it.startDate}</td><td>${it.endDate}</td><td><span class="cal-label ${it.tipe}" style="position:static;padding:3px 8px">${tipeLabels[it.tipe]||it.tipe}</span></td><td>${it.keterangan||'-'}</td><td><div class="btn-group"><button class="btn btn-outline btn-sm btn-icon" onclick='openKalenderModal(${JSON.stringify(it)})'><i class="fas fa-edit"></i></button><button class="btn btn-danger btn-sm btn-icon" onclick="deleteKalender(${it.id})"><i class="fas fa-trash"></i></button></div></td></tr>`).join('');
}

function prevMonth() { calMonth--; if(calMonth<0){calMonth=11;calYear--;} renderCalendar(); }
function nextMonth() { calMonth++; if(calMonth>11){calMonth=0;calYear++;} renderCalendar(); }

/* ========== GLOBAL SEARCH ========== */
async function handleGlobalSearch(q) {
    if (!q.trim()) return;
    q = q.toLowerCase();
    const guru = await getAllRecords(STORES.GURU);
    const kelas = await getAllRecords(STORES.KELAS);
    const mapel = await getAllRecords(STORES.MAPEL);
    if (guru.some(g => g.nama.toLowerCase().includes(q))) { showPage('guru'); return; }
    if (kelas.some(k => k.nama.toLowerCase().includes(q))) { showPage('kelas'); return; }
    if (mapel.some(m => m.nama.toLowerCase().includes(q))) { showPage('mapel'); return; }
}
