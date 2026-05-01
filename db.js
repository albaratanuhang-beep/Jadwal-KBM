/**
 * db.js - IndexedDB Database Layer
 * Jadwal KBM SMK Negeri 2 Tidore Kepulauan
 * Handles all database operations using IndexedDB
 */

const DB_NAME = 'JadwalKBM_DB';
const DB_VERSION = 1;

const STORES = {
    GURU: 'guru',
    KELAS: 'kelas',
    MAPEL: 'mapel',
    JADWAL: 'jadwal',
    KALENDER: 'kalender',
    PENGATURAN: 'pengaturan'
};

let db = null;

/**
 * Initialize and open the IndexedDB database
 */
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (e) => {
            const database = e.target.result;

            // Guru store
            if (!database.objectStoreNames.contains(STORES.GURU)) {
                const guruStore = database.createObjectStore(STORES.GURU, { keyPath: 'id', autoIncrement: true });
                guruStore.createIndex('nama', 'nama', { unique: false });
                guruStore.createIndex('nip', 'nip', { unique: false });
                guruStore.createIndex('status', 'status', { unique: false });
            }

            // Kelas store
            if (!database.objectStoreNames.contains(STORES.KELAS)) {
                const kelasStore = database.createObjectStore(STORES.KELAS, { keyPath: 'id', autoIncrement: true });
                kelasStore.createIndex('nama', 'nama', { unique: false });
                kelasStore.createIndex('tingkat', 'tingkat', { unique: false });
                kelasStore.createIndex('jurusan', 'jurusan', { unique: false });
            }

            // Mapel store
            if (!database.objectStoreNames.contains(STORES.MAPEL)) {
                const mapelStore = database.createObjectStore(STORES.MAPEL, { keyPath: 'id', autoIncrement: true });
                mapelStore.createIndex('nama', 'nama', { unique: false });
                mapelStore.createIndex('guruId', 'guruId', { unique: false });
            }

            // Jadwal store
            if (!database.objectStoreNames.contains(STORES.JADWAL)) {
                const jadwalStore = database.createObjectStore(STORES.JADWAL, { keyPath: 'id', autoIncrement: true });
                jadwalStore.createIndex('tahunAjaran', 'tahunAjaran', { unique: false });
                jadwalStore.createIndex('semester', 'semester', { unique: false });
                jadwalStore.createIndex('mingguKe', 'mingguKe', { unique: false });
                jadwalStore.createIndex('kelasId', 'kelasId', { unique: false });
                jadwalStore.createIndex('hari', 'hari', { unique: false });
                jadwalStore.createIndex('composite', ['tahunAjaran', 'semester', 'mingguKe', 'kelasId'], { unique: false });
            }

            // Kalender store
            if (!database.objectStoreNames.contains(STORES.KALENDER)) {
                const kalenderStore = database.createObjectStore(STORES.KALENDER, { keyPath: 'id', autoIncrement: true });
                kalenderStore.createIndex('tahunAjaran', 'tahunAjaran', { unique: false });
                kalenderStore.createIndex('mingguKe', 'mingguKe', { unique: false });
                kalenderStore.createIndex('tipe', 'tipe', { unique: false });
            }

            // Pengaturan store
            if (!database.objectStoreNames.contains(STORES.PENGATURAN)) {
                database.createObjectStore(STORES.PENGATURAN, { keyPath: 'key' });
            }
        };

        request.onsuccess = (e) => {
            db = e.target.result;
            resolve(db);
        };

        request.onerror = (e) => {
            reject(e.target.error);
        };
    });
}

/**
 * Generic add record
 */
function addRecord(storeName, data) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        data.createdAt = new Date().toISOString();
        data.updatedAt = new Date().toISOString();
        const request = store.add(data);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Generic update record
 */
function updateRecord(storeName, data) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        data.updatedAt = new Date().toISOString();
        const request = store.put(data);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Generic delete record
 */
function deleteRecord(storeName, id) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get single record by ID
 */
function getRecord(storeName, id) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get all records from a store
 */
function getAllRecords(storeName) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get records by index
 */
function getByIndex(storeName, indexName, value) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const index = store.index(indexName);
        const request = index.getAll(value);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Clear all records from a store
 */
function clearStore(storeName) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get record count
 */
function getCount(storeName) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Export all data as JSON
 */
async function exportAllData() {
    const data = {};
    for (const key of Object.values(STORES)) {
        data[key] = await getAllRecords(key);
    }
    data.exportDate = new Date().toISOString();
    data.appVersion = '1.0.0';
    return data;
}

/**
 * Import data from JSON
 */
async function importAllData(data) {
    for (const storeName of Object.values(STORES)) {
        if (data[storeName] && Array.isArray(data[storeName])) {
            await clearStore(storeName);
            for (const record of data[storeName]) {
                await addRecord(storeName, record);
            }
        }
    }
}

/**
 * Reset entire database
 */
async function resetDatabase() {
    for (const storeName of Object.values(STORES)) {
        await clearStore(storeName);
    }
}

/**
 * Save setting
 */
function saveSetting(key, value) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORES.PENGATURAN, 'readwrite');
        const store = tx.objectStore(STORES.PENGATURAN);
        const request = store.put({ key, value, updatedAt: new Date().toISOString() });
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get setting
 */
function getSetting(key) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORES.PENGATURAN, 'readonly');
        const store = tx.objectStore(STORES.PENGATURAN);
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result ? request.result.value : null);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Auto backup to localStorage as fallback
 */
async function autoBackup() {
    try {
        const data = await exportAllData();
        const json = JSON.stringify(data);
        localStorage.setItem('jadwalKBM_autoBackup', json);
        localStorage.setItem('jadwalKBM_backupTime', new Date().toISOString());
        return true;
    } catch (err) {
        console.error('Auto backup failed:', err);
        return false;
    }
}

/**
 * Restore from auto backup
 */
async function restoreFromAutoBackup() {
    try {
        const json = localStorage.getItem('jadwalKBM_autoBackup');
        if (json) {
            const data = JSON.parse(json);
            await importAllData(data);
            return true;
        }
        return false;
    } catch (err) {
        console.error('Restore from backup failed:', err);
        return false;
    }
}

// Auto backup every 5 minutes
setInterval(autoBackup, 5 * 60 * 1000);

/**
 * Initialize default Guru data if database is empty or missing defaults
 */
async function initDefaultGuruData() {
    const existingGuru = await getAllRecords(STORES.GURU) || [];
    const existingNames = new Set(existingGuru.map(g => g.nama.toLowerCase()));

    const defaultGuru = [
        "Jainal Abd Rajak, S.Pd",
        "Emiati Midi, S.Pd",
        "Astuti Mochtar, S.Pd",
        "Maryam Sabtu, S.Pd",
        "Fatma W. ismail, S.Pd",
        "La Ode Minggu, S.Pd",
        "Boby H. Dwiantoro, S.PdI",
        "Rahma Yunus, S.Pd",
        "Lisna Wati Ahmad",
        "Rahmiah. S.Pd",
        "Rosnaeni Syahbuddin, S.Pd",
        "Irsyad Hardianto, S.Pd",
        "Ahmad Lahi, S.Pd",
        "Rusman Zulkarnain Habsyi, S.Pd",
        "Sernawati Siwa Siwan, S.Pd",
        "Nilawati Pangulu, S.Pd",
        "Safril Ismail. S.Pd/Muhlis Ade, S.Pd",
        "Yusraeny Ekamaya, S.Pd",
        "Lisna S. A. Karim, ST",
        "Fahmi Fandi Konoras, S.Pd",
        "Julia Sabtu, S.Pd",
        "Asni Ishak, S.Pd",
        "Djaenab Ahmad, S.Pd",
        "Risna Kaim, S.Pd",
        "Yuslan Ibrahim, S.Pd, M.Si"
    ];

    let added = 0;
    for (const nama of defaultGuru) {
        if (!existingNames.has(nama.toLowerCase())) {
            await addRecord(STORES.GURU, {
                nama: nama,
                nip: "",
                bidang: "",
                hp: "",
                status: "aktif"
            });
            added++;
        }
    }
    
    if (added > 0) {
        console.log(`Inisialisasi: Berhasil menambahkan ${added} Guru default baru.`);
    }
}

/**
 * Initialize default Mapel data if database is empty or missing defaults
 */
async function initDefaultMapelData() {
    const existingMapel = await getAllRecords(STORES.MAPEL) || [];
    const existingNames = new Set(existingMapel.map(m => m.nama.toLowerCase()));

    const defaultMapel = [
        { nama: "Pendidikan Agama dan Budi Pekerti", kategori: "umum" },
        { nama: "Pendidikan Pancasila", kategori: "umum" },
        { nama: "Bahasa Indonesia", kategori: "umum" },
        { nama: "Penjaskes", kategori: "umum" },
        { nama: "Sejarah", kategori: "umum" },
        { nama: "Seni Budaya", kategori: "umum" },
        { nama: "Muatan Lokal", kategori: "umum" },
        { nama: "Matematika", kategori: "umum" },
        { nama: "Bahasa Inggris", kategori: "umum" },
        { nama: "Informatika", kategori: "umum" },
        { nama: "Projek Ilmu Pengetahuan Alam dan Sosial", kategori: "umum" },
        { nama: "Dasar-Dasar Program Keahlian", kategori: "jurusan" },
        { nama: "PPKn", kategori: "umum" },
        { nama: "PJOK", kategori: "umum" },
        { nama: "Mata Pelajaran Konsentrasi Keahlian", kategori: "jurusan" },
        { nama: "Projek Kreatif dan Kewirausahaan", kategori: "jurusan" },
        { nama: "Mata Pelajaran Pilihan", kategori: "jurusan" },
        { nama: "PKL", kategori: "jurusan" },
        { nama: "Kebersihan Kelas/Lab/Bengkel", kategori: "umum" }
    ];

    let added = 0;
    for (const mapel of defaultMapel) {
        if (!existingNames.has(mapel.nama.toLowerCase())) {
            await addRecord(STORES.MAPEL, {
                nama: mapel.nama,
                kategori: mapel.kategori,
                tingkat: "Semua Tingkat",
                jamPerBlok: 2,
                guruId: null
            });
            added++;
        }
    }
    if (added > 0) {
        console.log(`Inisialisasi: Berhasil menambahkan ${added} Mapel default baru.`);
    }
}

/**
 * Initialize default Kelas data if missing
 */
async function initDefaultKelasData() {
    const existingKelas = await getAllRecords(STORES.KELAS) || [];
    const existingNames = new Set(existingKelas.map(k => k.nama.toLowerCase()));

    const defaultKelasList = [
        "X Teknik Konstruksi dan Perumahan",
        "XI Teknik Konstruksi dan Perumahan",
        "XII Teknik Konstruksi dan Perumahan",
        "X Teknik Ketenagalistrikan",
        "XI Teknik Ketenagalistrikan",
        "XII Teknik Ketenagalistrikan",
        "X Teknik Jaringan Komputer dan Telekomunikasi",
        "XI Teknik Jaringan Komputer dan Telekomunikasi",
        "XII Teknik Jaringan Komputer dan Telekomunikasi",
        "X Teknik Otomotif",
        "XI Teknik Otomotif",
        "XII Teknik Otomotif",
        "X Desain Permodelan dan Informasi Bangunan",
        "XI Desain Permodelan dan Informasi Bangunan",
        "XII Desain Permodelan dan Informasi Bangunan"
    ];

    let added = 0;
    for (const nama of defaultKelasList) {
        if (!existingNames.has(nama.toLowerCase())) {
            let tingkat = "X";
            if (nama.startsWith("XII ")) tingkat = "XII";
            else if (nama.startsWith("XI ")) tingkat = "XI";
            
            let jurusan = nama.replace(`${tingkat} `, "").trim();

            await addRecord(STORES.KELAS, {
                nama: nama,
                tingkat: tingkat,
                jurusan: jurusan
            });
            existingNames.add(nama.toLowerCase()); // Prevent duplicates in the same run
            added++;
        }
    }

    if (added > 0) {
        console.log(`Inisialisasi: Berhasil menambahkan ${added} Kelas default baru.`);
    }
}
