/**
 * scheduler.js - Jadwal Scheduling Engine
 * Handles schedule creation, validation, and conflict detection
 */

const HARI_LIST = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MAX_JAM = 10;

/**
 * Validate jadwal for conflicts
 * Returns array of conflict messages
 */
async function validateJadwal(jadwalEntry, allJadwal) {
    const conflicts = [];

    for (const existing of allJadwal) {
        if (existing.id === jadwalEntry.id) continue;
        if (existing.tahunAjaran !== jadwalEntry.tahunAjaran) continue;
        if (existing.semester !== jadwalEntry.semester) continue;
        if (existing.mingguKe !== jadwalEntry.mingguKe) continue;

        // Check each slot
        if (jadwalEntry.slots && existing.slots) {
            for (const slot of jadwalEntry.slots) {
                if (!slot.mapelId || !slot.guruId) continue;

                for (const exSlot of existing.slots) {
                    if (!exSlot.mapelId || !exSlot.guruId) continue;
                    if (slot.hari !== exSlot.hari) continue;
                    if (slot.jam !== exSlot.jam) continue;

                    // Guru conflict
                    if (slot.guruId === exSlot.guruId && jadwalEntry.kelasId !== existing.kelasId) {
                        const guru = await getRecord(STORES.GURU, slot.guruId);
                        const kelas1 = await getRecord(STORES.KELAS, jadwalEntry.kelasId);
                        const kelas2 = await getRecord(STORES.KELAS, existing.kelasId);
                        conflicts.push({
                            type: 'guru_conflict',
                            message: `Guru ${guru?.nama || 'Unknown'} bentrok pada ${slot.hari} jam ke-${slot.jam} antara kelas ${kelas1?.nama || ''} dan ${kelas2?.nama || ''}`,
                            severity: 'error'
                        });
                    }
                }
            }
        }
    }

    return conflicts;
}

/**
 * Check if guru has conflict at specific time - returns detail
 */
async function checkGuruConflict(guruId, hari, jam, mingguKe, tahunAjaran, semester, excludeKelasId) {
    const allJadwal = await getAllRecords(STORES.JADWAL);

    for (const jadwal of allJadwal) {
        if (jadwal.tahunAjaran !== tahunAjaran) continue;
        if (jadwal.semester !== semester) continue;
        if (jadwal.mingguKe !== mingguKe) continue;
        if (jadwal.kelasId === excludeKelasId) continue;

        if (jadwal.slots) {
            for (const slot of jadwal.slots) {
                if (slot.guruId === guruId && slot.hari === hari && slot.jam === jam) {
                    const kelas = await getRecord(STORES.KELAS, jadwal.kelasId);
                    return { conflicting: true, kelasNama: kelas?.nama || 'Unknown', kelasId: jadwal.kelasId };
                }
            }
        }
    }
    return null;
}

/**
 * Check if total jam per hari exceeds limit for a kelas
 */
async function checkJamExceedLimit(kelasId, mingguKe, tahunAjaran, semester) {
    const maxJam = parseInt(await getSetting('maxJam')) || MAX_JAM;
    const allJadwal = await getAllRecords(STORES.JADWAL);
    const jadwal = allJadwal.find(j =>
        j.kelasId === kelasId && j.mingguKe === mingguKe &&
        j.tahunAjaran === tahunAjaran && j.semester === semester
    );
    const warnings = [];
    if (!jadwal || !jadwal.slots) return warnings;

    const hariCount = {};
    for (const slot of jadwal.slots) {
        if (slot.mapelId) {
            hariCount[slot.hari] = (hariCount[slot.hari] || 0) + 1;
        }
    }
    for (const [hari, count] of Object.entries(hariCount)) {
        if (count > maxJam) {
            warnings.push({ hari, count, maxJam, type: 'jam_exceed' });
        }
    }
    return warnings;
}

/**
 * Find all guru conflicts for a kelas schedule
 */
async function findAllGuruConflicts(kelasId, mingguKe, tahunAjaran, semester) {
    const allJadwal = await getAllRecords(STORES.JADWAL);
    const jadwal = allJadwal.find(j =>
        j.kelasId === kelasId && j.mingguKe === mingguKe &&
        j.tahunAjaran === tahunAjaran && j.semester === semester
    );
    const conflicts = [];
    if (!jadwal || !jadwal.slots) return conflicts;

    for (const slot of jadwal.slots) {
        if (!slot.guruId || !slot.mapelId) continue;
        for (const other of allJadwal) {
            if (other.id === jadwal.id) continue;
            if (other.tahunAjaran !== tahunAjaran || other.semester !== semester || other.mingguKe !== mingguKe) continue;
            if (!other.slots) continue;
            for (const oSlot of other.slots) {
                if (oSlot.guruId === slot.guruId && oSlot.hari === slot.hari && oSlot.jam === slot.jam) {
                    const guru = await getRecord(STORES.GURU, slot.guruId);
                    const kelas2 = await getRecord(STORES.KELAS, other.kelasId);
                    conflicts.push({
                        type: 'guru_conflict',
                        guruNama: guru?.nama || '?',
                        hari: slot.hari,
                        jam: slot.jam,
                        kelasLain: kelas2?.nama || '?'
                    });
                }
            }
        }
    }
    return conflicts;
}

/**
 * Run full validation for a kelas schedule - returns all issues
 */
async function runFullValidation(kelasId, mingguKe, tahunAjaran, semester) {
    const issues = [];

    // 1. Guru conflicts
    const guruConflicts = await findAllGuruConflicts(kelasId, mingguKe, tahunAjaran, semester);
    for (const c of guruConflicts) {
        issues.push({
            type: 'error',
            icon: '🚫',
            category: 'Guru Bentrok',
            message: `${c.guruNama} bentrok pada ${c.hari} jam ke-${c.jam} (juga mengajar di ${c.kelasLain})`
        });
    }

    // 2. Jam melebihi batas
    const jamWarnings = await checkJamExceedLimit(kelasId, mingguKe, tahunAjaran, semester);
    for (const w of jamWarnings) {
        issues.push({
            type: 'warning',
            icon: '⏰',
            category: 'Jam Melebihi Batas',
            message: `Hari ${w.hari}: ${w.count} jam terisi (maks ${w.maxJam} jam)`
        });
    }

    // 3. Blok hari violation check
    const blokConfig = await getBlokHariConfig();
    if (blokConfig) {
        const allJadwal = await getAllRecords(STORES.JADWAL);
        const jadwalKelas = allJadwal.find(j =>
            j.kelasId === kelasId && j.mingguKe === mingguKe &&
            j.tahunAjaran === tahunAjaran && j.semester === semester
        );
        if (jadwalKelas && jadwalKelas.slots) {
            const allMapel = await getAllRecords(STORES.MAPEL);
            const mapelMap = {};
            allMapel.forEach(m => mapelMap[m.id] = m);
            for (const slot of jadwalKelas.slots) {
                if (!slot.mapelId) continue;
                const m = mapelMap[slot.mapelId];
                if (!m) continue;
                const isHariJurusan = blokConfig.jurusan.includes(slot.hari);
                const isHariUmum = blokConfig.umum.includes(slot.hari);
                if (m.kategori === 'jurusan' && isHariUmum) {
                    issues.push({
                        type: 'warning',
                        icon: '🔧',
                        category: 'Blok Hari Salah',
                        message: `Mapel jurusan "${m.nama}" ditempatkan di hari ${slot.hari} (hari umum) - jam ke-${slot.jam}`
                    });
                } else if (m.kategori !== 'jurusan' && isHariJurusan) {
                    issues.push({
                        type: 'warning',
                        icon: '📘',
                        category: 'Blok Hari Salah',
                        message: `Mapel umum "${m.nama}" ditempatkan di hari ${slot.hari} (hari jurusan) - jam ke-${slot.jam}`
                    });
                }
            }
        }
    }

    // 4. Mapel belum memenuhi jam blok
    const mapelCheck = await checkMapelHoursFulfillment(kelasId, mingguKe, tahunAjaran, semester);
    const unfulfilled = mapelCheck.filter(r => r.required > 0 && !r.fulfilled);
    for (const r of unfulfilled) {
        issues.push({
            type: 'info',
            icon: '📚',
            category: 'Jam Mapel Kurang',
            message: `${r.mapel.nama}: baru ${r.used}/${r.required} jam (kurang ${r.remaining} jam)`
        });
    }

    return issues;
}

/**
 * Get total teaching hours for a guru in a week
 */
async function getGuruTeachingHours(guruId, mingguKe, tahunAjaran, semester) {
    const allJadwal = await getAllRecords(STORES.JADWAL);
    let totalHours = 0;

    for (const jadwal of allJadwal) {
        if (jadwal.tahunAjaran !== tahunAjaran) continue;
        if (jadwal.semester !== semester) continue;
        if (jadwal.mingguKe !== mingguKe) continue;

        if (jadwal.slots) {
            for (const slot of jadwal.slots) {
                if (slot.guruId === guruId && slot.mapelId) {
                    totalHours++;
                }
            }
        }
    }
    return totalHours;
}

/**
 * Get teaching load statistics for all guru
 */
async function getTeachingLoadStats(tahunAjaran, semester, mingguKe) {
    const allGuru = await getAllRecords(STORES.GURU);
    const allJadwal = await getAllRecords(STORES.JADWAL);
    const stats = [];

    for (const guru of allGuru) {
        if (guru.status !== 'aktif') continue;

        let totalHours = 0;
        const kelasSet = new Set();
        const mapelSet = new Set();

        for (const jadwal of allJadwal) {
            if (tahunAjaran && jadwal.tahunAjaran !== tahunAjaran) continue;
            if (semester && jadwal.semester !== semester) continue;
            if (mingguKe && jadwal.mingguKe !== parseInt(mingguKe)) continue;

            if (jadwal.slots) {
                for (const slot of jadwal.slots) {
                    if (slot.guruId === guru.id) {
                        totalHours++;
                        kelasSet.add(jadwal.kelasId);
                        if (slot.mapelId) mapelSet.add(slot.mapelId);
                    }
                }
            }
        }

        stats.push({
            guru,
            totalHours,
            totalKelas: kelasSet.size,
            totalMapel: mapelSet.size
        });
    }

    stats.sort((a, b) => b.totalHours - a.totalHours);
    return stats;
}

/**
 * Get mapel hours fulfillment check
 */
async function checkMapelHoursFulfillment(kelasId, mingguKe, tahunAjaran, semester) {
    const allJadwal = await getAllRecords(STORES.JADWAL);
    const allMapel = await getAllRecords(STORES.MAPEL);
    const results = [];

    const jadwalKelas = allJadwal.find(j =>
        j.kelasId === kelasId &&
        j.mingguKe === mingguKe &&
        j.tahunAjaran === tahunAjaran &&
        j.semester === semester
    );

    const mapelHoursUsed = {};
    if (jadwalKelas && jadwalKelas.slots) {
        for (const slot of jadwalKelas.slots) {
            if (slot.mapelId) {
                mapelHoursUsed[slot.mapelId] = (mapelHoursUsed[slot.mapelId] || 0) + 1;
            }
        }
    }

    for (const mapel of allMapel) {
        const used = mapelHoursUsed[mapel.id] || 0;
        const required = mapel.jamPerBlok || 0;
        results.push({
            mapel,
            used,
            required,
            fulfilled: used >= required,
            remaining: Math.max(0, required - used)
        });
    }

    return results;
}

/**
 * Copy schedule from one week to another
 */
async function copySchedule(fromMinggu, toMinggu, tahunAjaran, semester) {
    const allJadwal = await getAllRecords(STORES.JADWAL);
    const sourceJadwal = allJadwal.filter(j =>
        j.mingguKe === fromMinggu &&
        j.tahunAjaran === tahunAjaran &&
        j.semester === semester
    );

    // Remove existing jadwal for target week
    const existingTarget = allJadwal.filter(j =>
        j.mingguKe === toMinggu &&
        j.tahunAjaran === tahunAjaran &&
        j.semester === semester
    );

    for (const existing of existingTarget) {
        await deleteRecord(STORES.JADWAL, existing.id);
    }

    // Copy
    for (const jadwal of sourceJadwal) {
        const newJadwal = { ...jadwal };
        delete newJadwal.id;
        newJadwal.mingguKe = toMinggu;
        await addRecord(STORES.JADWAL, newJadwal);
    }
}

/**
 * Get schedule for a specific guru across all classes for a week
 */
async function getGuruSchedule(guruId, mingguKe, tahunAjaran, semester) {
    const allJadwal = await getAllRecords(STORES.JADWAL);
    const schedule = {};

    for (const hari of HARI_LIST) {
        schedule[hari] = {};
        for (let jam = 1; jam <= MAX_JAM; jam++) {
            schedule[hari][jam] = null;
        }
    }

    for (const jadwal of allJadwal) {
        if (jadwal.tahunAjaran !== tahunAjaran) continue;
        if (jadwal.semester !== semester) continue;
        if (jadwal.mingguKe !== mingguKe) continue;

        if (jadwal.slots) {
            for (const slot of jadwal.slots) {
                if (slot.guruId === guruId && slot.mapelId) {
                    schedule[slot.hari][slot.jam] = {
                        kelasId: jadwal.kelasId,
                        mapelId: slot.mapelId
                    };
                }
            }
        }
    }

    return schedule;
}

/**
 * Get schedule for a specific kelas for a week
 */
async function getKelasSchedule(kelasId, mingguKe, tahunAjaran, semester) {
    const allJadwal = await getAllRecords(STORES.JADWAL);

    const jadwal = allJadwal.find(j =>
        j.kelasId === kelasId &&
        j.mingguKe === mingguKe &&
        j.tahunAjaran === tahunAjaran &&
        j.semester === semester
    );

    const schedule = {};
    for (const hari of HARI_LIST) {
        schedule[hari] = {};
        for (let jam = 1; jam <= MAX_JAM; jam++) {
            schedule[hari][jam] = null;
        }
    }

    if (jadwal && jadwal.slots) {
        for (const slot of jadwal.slots) {
            schedule[slot.hari][slot.jam] = {
                mapelId: slot.mapelId,
                guruId: slot.guruId
            };
        }
    }

    return schedule;
}
