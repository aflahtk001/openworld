import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { placeName } from './names.js'
import path from 'node:path'

const MAX_REPORTS_STORED = 200

function normalizeFound(raw) {
  if (!Array.isArray(raw)) return []
  const out = new Set()
  for (const item of raw) {
    if (Number.isInteger(item) && item >= 0 && item <= 6) out.add(item)
  }
  return Array.from(out).sort((a, b) => a - b)
}

function normalizeVisited(raw) {
  const out = new Set(['King’s Landing'])
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        const clean = item.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 48)
        if (clean) out.add(placeName(clean))
      }
      if (out.size >= 50) break
    }
  }
  return Array.from(out)
}

function normalizeAvatar(raw) {
  const a = raw && typeof raw === 'object' ? raw : {}
  return {
    coat: typeof a.coat === 'string' && a.coat ? a.coat : 'indigo',
    scarf: typeof a.scarf === 'string' && a.scarf ? a.scarf : 'crimson',
    hat: typeof a.hat === 'string' && a.hat ? a.hat : 'straw',
  }
}

export function createStorage({
  dataDir = process.env.DATA_DIR || 'data',
  supabaseUrl = process.env.SUPABASE_URL || '',
  supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '',
  tablePrefix = process.env.SUPABASE_TABLE_PREFIX ?? 'lanterns_',
} = {}) {
  const cleanUrl = supabaseUrl.replace(/\/+$/, '')
  const isJwtKey = supabaseKey.split('.').length === 3
  const profilesTable = `${tablePrefix}profiles`
  const worldTable = `${tablePrefix}world_state`
  const reportsTable = `${tablePrefix}moderation_reports`
  const filePath = path.resolve(dataDir, 'world-state.json')
  let mode = cleanUrl && supabaseKey ? 'supabase' : 'file'

  const state = {
    profiles: {},
    sharedLanterns: [],
    reports: [],
    bannedNames: [],
    worldStats: {
      totalJoins: 0,
      eventsCompleted: 0,
    },
  }

  let dirty = false
  let flushQueued = false
  let writeChain = Promise.resolve()
  const dirtyProfiles = new Set()
  let dirtyWorld = false
  const pendingReports = []

  function applyLoadedState(loaded) {
    if (!loaded || typeof loaded !== 'object') return

    if (loaded.profiles && typeof loaded.profiles === 'object') {
      for (const [k, p] of Object.entries(loaded.profiles)) {
        if (!p || typeof p !== 'object' || typeof p.name !== 'string') continue
        const key = String(p.key || k).toLowerCase()
        state.profiles[key] = {
          key,
          name: p.name,
          avatar: normalizeAvatar(p.avatar),
          found: normalizeFound(p.found),
          visited: normalizeVisited(p.visited),
          stats: {
            visits: Number.isInteger(p.stats?.visits) ? p.stats.visits : 1,
            lastSeen: typeof p.stats?.lastSeen === 'number' ? p.stats.lastSeen : Date.now(),
          },
        }
      }
    }

    if (Array.isArray(loaded.sharedLanterns)) {
      state.sharedLanterns = normalizeFound(loaded.sharedLanterns)
    }

    if (Array.isArray(loaded.reports)) {
      state.reports = loaded.reports.slice(-MAX_REPORTS_STORED)
    }

    if (Array.isArray(loaded.bannedNames)) {
      const banned = new Set()
      for (const n of loaded.bannedNames) {
        if (typeof n === 'string' && n.trim()) banned.add(n.trim().toLowerCase())
      }
      state.bannedNames = Array.from(banned)
    }

    if (loaded.worldStats && typeof loaded.worldStats === 'object') {
      state.worldStats.totalJoins = Number.isInteger(loaded.worldStats.totalJoins)
        ? loaded.worldStats.totalJoins
        : 0
      state.worldStats.eventsCompleted = Number.isInteger(loaded.worldStats.eventsCompleted)
        ? loaded.worldStats.eventsCompleted
        : 0
    }
  }

  async function supabaseRequest(tablePath, options = {}) {
    const headers = {
      apikey: supabaseKey,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    }
    if (isJwtKey) {
      headers.Authorization = `Bearer ${supabaseKey}`
    }
    const res = await fetch(`${cleanUrl}/rest/v1/${tablePath}`, {
      ...options,
      headers,
    })
    if (!res.ok) {
      throw new Error(`Supabase ${tablePath} HTTP ${res.status}`)
    }
    const text = await res.text()
    return text ? JSON.parse(text) : null
  }

  async function loadFromSupabase() {
    const [profilesRows, worldRows, reportRows] = await Promise.all([
      supabaseRequest(`${profilesTable}?select=key,name,avatar,found,visited,visits,last_seen`),
      supabaseRequest(`${worldTable}?id=eq.main&select=shared_lanterns,banned_names,total_joins,events_completed`),
      supabaseRequest(`${reportsTable}?select=id,target_id,target_name,reporter_name,reason,details,ts&order=id.desc&limit=200`),
    ])

    const loaded = { profiles: {}, sharedLanterns: [], bannedNames: [], reports: [], worldStats: {} }
    if (Array.isArray(profilesRows)) {
      for (const row of profilesRows) {
        loaded.profiles[row.key] = {
          key: row.key,
          name: row.name,
          avatar: row.avatar,
          found: row.found,
          visited: row.visited,
          stats: { visits: row.visits, lastSeen: row.last_seen },
        }
      }
    }
    if (Array.isArray(worldRows) && worldRows[0]) {
      const w = worldRows[0]
      loaded.sharedLanterns = w.shared_lanterns || []
      loaded.bannedNames = w.banned_names || []
      loaded.worldStats = {
        totalJoins: w.total_joins || 0,
        eventsCompleted: w.events_completed || 0,
      }
    }
    if (Array.isArray(reportRows)) {
      loaded.reports = reportRows
        .slice()
        .reverse()
        .map((r) => ({
          id: r.id,
          targetId: r.target_id,
          targetName: r.target_name,
          reporterName: r.reporter_name,
          reason: r.reason,
          details: r.details,
          ts: r.ts,
        }))
    }
    applyLoadedState(loaded)
  }

  async function writeFileAtomic() {
    const snapshot = JSON.stringify(state, null, 2)
    await mkdir(path.dirname(filePath), { recursive: true })
    const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    await writeFile(tmpPath, snapshot, 'utf8')
    await rename(tmpPath, filePath)
  }

  async function syncSupabase() {
    if (mode !== 'supabase') return
    const keys = Array.from(dirtyProfiles)
    const syncWorld = dirtyWorld
    const batch = pendingReports.slice()
    dirtyProfiles.clear()
    dirtyWorld = false
    pendingReports.length = 0

    let sentProfiles = false
    let sentWorld = false
    let sentReports = false
    try {
      if (keys.length > 0) {
        const rows = keys
          .map((k) => state.profiles[k])
          .filter(Boolean)
          .map((p) => ({
            key: p.key,
            name: p.name,
            avatar: p.avatar,
            found: p.found,
            visited: p.visited,
            visits: p.stats.visits,
            last_seen: p.stats.lastSeen,
          }))
        if (rows.length > 0) {
          await supabaseRequest(`${profilesTable}?on_conflict=key`, {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates' },
            body: JSON.stringify(rows),
          })
        }
      }
      sentProfiles = true

      if (syncWorld) {
        await supabaseRequest(`${worldTable}?on_conflict=id`, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify([
            {
              id: 'main',
              shared_lanterns: state.sharedLanterns,
              banned_names: state.bannedNames,
              total_joins: state.worldStats.totalJoins,
              events_completed: state.worldStats.eventsCompleted,
            },
          ]),
        })
      }
      sentWorld = true

      if (batch.length > 0) {
        const reportRows = batch.map((r) => ({
          target_id: r.targetId,
          target_name: r.targetName,
          reporter_name: r.reporterName,
          reason: r.reason,
          details: r.details,
          ts: r.ts,
        }))
        await supabaseRequest(reportsTable, {
          method: 'POST',
          body: JSON.stringify(reportRows),
        })
      }
      sentReports = true
    } catch (err) {
      if (!sentProfiles) {
        for (const k of keys) dirtyProfiles.add(k)
      }
      if (!sentWorld && syncWorld) dirtyWorld = true
      if (!sentReports && batch.length > 0) pendingReports.unshift(...batch)
      console.warn('[storage] Supabase sync failed, queued for retry:', err?.message || err)
    }
  }

  function scheduleSave() {
    dirty = true
    if (flushQueued) return
    flushQueued = true
    queueMicrotask(() => {
      flushQueued = false
      void flush()
    })
  }

  async function init() {
    try {
      const raw = await readFile(filePath, 'utf8')
      applyLoadedState(JSON.parse(raw))
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        console.warn('[storage] Could not load local world-state.json:', err?.message || err)
      }
    }

    if (mode === 'supabase') {
      try {
        await loadFromSupabase()
      } catch (err) {
        console.warn('[storage] Supabase unavailable, falling back to local JSON file:', err?.message || err)
        mode = 'file'
      }
    }
  }

  function flush() {
    flushQueued = false
    if (!dirty && dirtyProfiles.size === 0 && !dirtyWorld && pendingReports.length === 0) {
      return writeChain
    }
    dirty = false
    writeChain = writeChain
      .then(async () => {
        await writeFileAtomic()
        await syncSupabase()
      })
      .catch((err) => {
        console.error('[storage] Failed to persist state:', err)
      })
    return writeChain
  }

  function getProfile(name) {
    if (typeof name !== 'string') return null
    const key = name.trim().toLowerCase()
    const found = state.profiles[key]
    if (!found) return null
    return {
      key: found.key,
      name: found.name,
      avatar: { ...found.avatar },
      found: [...found.found],
      visited: [...found.visited],
      stats: { ...found.stats },
    }
  }

  function saveProfile({ key, name, avatar, found, visited, stats }) {
    const cleanKey = (key || name || '').trim().toLowerCase()
    const profile = {
      key: cleanKey,
      name,
      avatar: normalizeAvatar(avatar),
      found: normalizeFound(found),
      visited: normalizeVisited(visited),
      stats: {
        visits: Number.isInteger(stats?.visits) ? stats.visits : 1,
        lastSeen: typeof stats?.lastSeen === 'number' ? stats.lastSeen : Date.now(),
      },
    }
    state.profiles[cleanKey] = profile
    dirtyProfiles.add(cleanKey)
    scheduleSave()
    return {
      key: profile.key,
      name: profile.name,
      avatar: { ...profile.avatar },
      found: [...profile.found],
      visited: [...profile.visited],
      stats: { ...profile.stats },
    }
  }

  function addSharedLantern(index) {
    if (!Number.isInteger(index) || index < 0 || index > 6) return false
    if (state.sharedLanterns.includes(index)) return false
    state.sharedLanterns = normalizeFound([...state.sharedLanterns, index])
    dirtyWorld = true
    scheduleSave()
    return true
  }

  function addReport(entry) {
    state.reports.push(entry)
    if (state.reports.length > MAX_REPORTS_STORED) {
      state.reports = state.reports.slice(-MAX_REPORTS_STORED)
    }
    pendingReports.push(entry)
    scheduleSave()
  }

  function isBanned(name) {
    if (typeof name !== 'string') return false
    return state.bannedNames.includes(name.trim().toLowerCase())
  }

  function setBanned(name, banned) {
    if (typeof name !== 'string' || !name.trim()) return false
    const key = name.trim().toLowerCase()
    const set = new Set(state.bannedNames)
    if (banned) set.add(key)
    else set.delete(key)
    state.bannedNames = Array.from(set)
    dirtyWorld = true
    scheduleSave()
    return true
  }

  function incrementStat(statKey) {
    if (statKey !== 'totalJoins' && statKey !== 'eventsCompleted') return
    state.worldStats[statKey] = (state.worldStats[statKey] || 0) + 1
    dirtyWorld = true
    scheduleSave()
  }

  return {
    getMode: () => mode,
    init,
    flush,
    getProfile,
    saveProfile,
    getSavedProfileCount: () => Object.keys(state.profiles).length,
    getSharedLanterns: () => [...state.sharedLanterns],
    addSharedLantern,
    getReports: () => state.reports.map((r) => ({ ...r })),
    addReport,
    isBanned,
    getBannedNames: () => [...state.bannedNames],
    setBanned,
    getWorldStats: () => ({ ...state.worldStats }),
    incrementStat,
  }
}
