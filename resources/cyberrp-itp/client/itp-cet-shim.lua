-- CET compatibility shim for Immersive Third Person 2.0.1 by CybrDrake (Nexus 32203).
-- Maps the Cyber Engine Tweaks API used by ITP onto the CyberMP client Lua API.
-- ITP's own files are bundled after this shim (two patches, see dependencyWarning and workspotState).

local shim = { warned = {}, events = {}, inputs = {}, hotkeys = {}, errors = 0 }
__itpShim = shim
__ITP_MODULES = {}

local function log(text)
  local ok = pcall(mp.log, '[ITP shim] ' .. tostring(text))
  if not ok then pcall(print, '[ITP shim] ' .. tostring(text)) end
end
shim.log = log

local function once(key, text)
  if shim.warned[key] then return end
  shim.warned[key] = true
  log(text or key)
end
shim.once = once

-- ITP's dependency guard shows an on-screen warning when its redscript bridge or tweak records are
-- missing. Under CyberMP its .reds files are not compiled, so ITP runs Lua-only and the warning would
-- show on every session. build-itp-bundle.mjs routes the guard here: log it once, show nothing.
shim.dependencyWarning = function(message, scriptsMissing, tweaksMissing)
  once('dep-guard', 'dependency guard (warning hidden): scriptsMissing=' .. tostring(scriptsMissing)
    .. ' tweaksMissing=' .. tostring(tweaksMissing) .. ' - ' .. tostring(message))
end

-- ITP drops to first person while the player is in a workspot, unless an addon keeps third person
-- through its API, which needs the .reds. CyberRP emotes are workspots: report "not in a workspot"
-- so ITP stays in third person (the animation still plays). Patched in by build-itp-bundle.mjs.
-- Both metas are booleans, read fresh: a stale "no prop" would let ITP fetch a CyberRP prop out of a hand slot.
local function interactionFlag(key)
  local ok, value = pcall(mp.meta.getGlobal, key)
  return ok and value == true
end
shim.interactionActive = function()
  return interactionFlag('cyberrp:interactionTpp')
end
shim.interactionMask = function(term)
  return shim.interactionActive() and (term == 1 or term == 2 or term == 3)
end
shim.propHeld = function()
  return interactionFlag('cyberrp:interactionPropRight')
end

local workspot = { raw = 0 }
shim.workspotState = function(raw)
  raw = tonumber(raw) or 0
  if raw ~= workspot.raw then
    log('workspot state ' .. tostring(workspot.raw) .. ' -> ' .. tostring(raw)
      .. (raw ~= 0 and ' (kept in third person)' or ''))
    workspot.raw = raw
  end
  return 0
end

local function nowSeconds()
  local ok, ms = pcall(mp.getTimer)
  if ok and type(ms) == 'number' then return ms / 1000 end
  return 0
end

-- Diagnostics: what this runtime provides.
do
  local names = { 'Game', 'NewObject', 'GetSingleton', 'IsDefined', 'EnumInt', 'Enum', 'FromVariant', 'ToVariant',
    'CName', 'TweakDBID', 'ItemID', 'Vector4', 'EulerAngles', 'Quaternion', 'TweakDB', 'require', 'package',
    'load', 'loadstring', 'loadfile', 'dofile', 'io', 'os', 'debug', 'json', 'print', 'string', 'table', 'math',
    'AnimationControllerComponent' }
  local present, missing = {}, {}
  for _, name in ipairs(names) do
    local ok, value = pcall(function() return _G[name] end)
    if ok and value ~= nil then present[#present + 1] = name .. ':' .. type(value) else missing[#missing + 1] = name end
  end
  log('globals present: ' .. table.concat(present, ' '))
  log('globals missing: ' .. table.concat(missing, ' '))
  log('lua version: ' .. tostring(_VERSION) .. ' jit=' .. tostring(rawget(_G, 'jit') ~= nil))
end

-- print -> mp.log
print = function(...)
  local parts = {}
  for i = 1, select('#', ...) do parts[#parts + 1] = tostring((select(i, ...))) end
  pcall(mp.log, '[ITP] ' .. table.concat(parts, ' '))
end

-- CName / TweakDBID: CET uses CName.new(...); CyberMP exposes CName(...)
local function wrapCallable(name)
  local orig = rawget(_G, name)
  if orig == nil then once('missing:' .. name, name .. ' missing') return end
  if type(orig) == 'function' then
    _G[name] = setmetatable({ new = orig, add = function() end }, { __call = function(_, ...) return orig(...) end })
    once('wrap:' .. name, name .. '.new mapped to ' .. name .. '(...)')
  elseif type(orig) == 'table' then
    if rawget(orig, 'new') == nil then
      local ok = pcall(rawset, orig, 'new', function(...) return orig(...) end)
      once('wrap:' .. name, name .. '.new added to table ok=' .. tostring(ok))
    end
    if rawget(orig, 'add') == nil then pcall(rawset, orig, 'add', function() end) end
  else
    once('wrap:' .. name, name .. ' is ' .. type(orig) .. '; .new left as is')
  end
end
wrapCallable('CName')
wrapCallable('TweakDBID')

if rawget(_G, 'FromVariant') == nil then
  FromVariant = function(v) once('FromVariant', 'FromVariant missing: returning the value as is') return v end
end
if rawget(_G, 'Enum') == nil then
  Enum = { new = function(enumName, member)
    once('Enum.new', 'Enum.new missing: returning nil for ' .. tostring(enumName) .. '.' .. tostring(member))
    return nil
  end }
end

-- ImGui: stubbed (ITP draws its settings overlay in onDraw, which never runs here).
local function stubTable(label, value)
  return setmetatable({}, { __index = function(t, k)
    once('imgui:' .. label, label .. ' stubbed')
    if value == 'fn' then
      local f = function() return false, 0 end
      rawset(t, k, f)
      return f
    end
    return 0
  end })
end
ImGui = stubTable('ImGui', 'fn')
for _, n in ipairs({ 'ImGuiCol', 'ImGuiCond', 'ImGuiStyleVar', 'ImGuiWindowFlags', 'ImGuiHoveredFlags',
  'ImGuiTreeNodeFlags', 'ImGuiInputTextFlags', 'ImGuiSelectableFlags', 'ImGuiComboFlags', 'ImGuiTableFlags' }) do
  _G[n] = stubTable(n, 'value')
end

GetMod = function(name) once('GetMod:' .. tostring(name), 'GetMod(' .. tostring(name) .. ') -> nil') return nil end
GetDisplayResolution = function() once('GetDisplayResolution', 'GetDisplayResolution -> 1920x1080') return 1920, 1080 end

-- Virtual files backed by mp.localStorage (ITP saves settings.lua and profile backups).
local STORE = 'cyberrp-itp:file:'
local function storeGet(name)
  local ok, raw = pcall(mp.localStorage.get, STORE .. name)
  if not ok or raw == nil or raw == 'null' then return nil end
  if type(json) == 'table' and json.decode then
    local okD, value = pcall(json.decode, raw)
    if okD and type(value) == 'string' then return value end
  end
  if type(raw) == 'string' and raw:sub(1, 1) == '"' then once('store:raw', 'localStorage value is not decodable JSON') end
  return type(raw) == 'string' and raw or nil
end
local function storeSet(name, text)
  if text == nil or text == '' then pcall(mp.localStorage.delete, STORE .. name)
  else pcall(mp.localStorage.set, STORE .. name, text) end
  pcall(mp.localStorage.save)
end

local function openFile(name, mode)
  name = tostring(name)
  mode = mode or 'r'
  if mode:sub(1, 1) == 'r' then
    local text = storeGet(name)
    if text == nil then return nil, name .. ': No such file or directory' end
    local pos = 1
    local f = {}
    function f:read(fmt)
      fmt = fmt or '*l'
      if pos > #text then return nil end
      if fmt == '*a' or fmt == 'a' or fmt == '*all' then local s = text:sub(pos) pos = #text + 1 return s end
      local e = text:find('\n', pos, true)
      local line = text:sub(pos, (e or #text + 1) - 1)
      pos = (e or #text) + 1
      return line
    end
    function f:lines() return function() return f:read('*l') end end
    function f:close() return true end
    function f:write() return nil, 'read only' end
    return f
  end
  local buffer = {}
  if mode:sub(1, 1) == 'a' then buffer[1] = storeGet(name) or '' end
  local f = {}
  function f:write(...)
    for i = 1, select('#', ...) do buffer[#buffer + 1] = tostring((select(i, ...))) end
    return f
  end
  function f:close() storeSet(name, table.concat(buffer)) return true end
  function f:flush() return true end
  function f:read() return nil end
  return f
end

local realIo = rawget(_G, 'io')
io = { open = openFile, write = function() end, lines = function(name) local f = openFile(name) return f and f:lines() or function() end end }
once('io', 'io.open is virtual (mp.localStorage, prefix ' .. STORE .. '); real io present=' .. tostring(realIo ~= nil))

local compile = rawget(_G, 'load') or rawget(_G, 'loadstring')

-- Server-imposed settings (lot 4.1q): the cyberrp server publishes the synced global meta
-- cyberrp:itpSettings as "v1;key=value;..." (see resources/cyberrp/shared/itp-settings.ts). When ITP loads
-- settings.lua, those values are laid over the player's own file. The last value seen is kept in
-- localStorage, in case the meta has not arrived yet when ITP starts.
local SERVER_META = 'cyberrp:itpSettings'
local SERVER_CACHE = 'cyberrp-itp:server-settings'
local BOOL_KEYS = {
  lootAssist = { 'autoPerspective', 'lootAssist' }, scannerFpp = { 'autoPerspective', 'scannerFpp' },
  sceneTpp = { 'autoPerspective', 'sceneTpp' }, interactionTpp = { 'autoPerspective', 'interactionTpp' },
  elevatorTpp = { 'autoPerspective', 'elevatorTpp' }, alertTpp = { 'autoPerspective', 'alertTpp' },
  cameraMotion = { 'cameraMotion', 'enabled' }, headLook = { nil, 'headLook' }, idleBreakAnim = { nil, 'idleBreakAnim' },
}
local CAMERA_KEYS = { x = true, y = true, z = true, fov = true }

local function parseServerSettings(text)
  if type(text) ~= 'string' or text:sub(1, 3) ~= 'v1;' then return nil end
  local out = {}
  for key, value in text:gmatch('([%w_]+)=([^;]*)') do
    if BOOL_KEYS[key] then out[key] = value == '1' or value == 'true'
    elseif CAMERA_KEYS[key] then
      local n = tonumber(value)
      if n and n == n and n ~= math.huge and n ~= -math.huge then out[key] = n end
    end
  end
  return out
end

local function readServerSettings()
  local ok, value = pcall(mp.meta.getGlobal, SERVER_META)
  local text = ok and type(value) == 'string' and value or nil
  if text then
    pcall(mp.localStorage.set, SERVER_CACHE, text)
    pcall(mp.localStorage.save)
    log('server settings from meta: ' .. text)
  else
    local okC, cached = pcall(mp.localStorage.get, SERVER_CACHE)
    if okC and type(cached) == 'string' and cached:sub(1, 1) == '"' and type(json) == 'table' and json.decode then
      local okD, decoded = pcall(json.decode, cached)
      if okD then cached = decoded end
    end
    text = okC and type(cached) == 'string' and cached or nil
    log('server settings meta absent (ok=' .. tostring(ok) .. ' value=' .. tostring(value) .. '); cached copy: ' .. tostring(text))
  end
  return parseServerSettings(text), text
end
shim.serverSettingsText = function()
  local ok, value = pcall(mp.meta.getGlobal, SERVER_META)
  return ok and type(value) == 'string' and value or nil
end

local function overlayServerSettings(saved, server)
  for key, path in pairs(BOOL_KEYS) do
    if server[key] ~= nil then
      if path[1] then
        saved[path[1]] = type(saved[path[1]]) == 'table' and saved[path[1]] or {}
        saved[path[1]][path[2]] = server[key]
      else
        saved[path[2]] = server[key]
      end
    end
  end
  local camera = {}
  for key in pairs(CAMERA_KEYS) do camera[key] = server[key] end
  if next(camera) ~= nil then
    saved.tppCamera = type(saved.tppCamera) == 'table' and saved.tppCamera or {}
    for _, k in ipairs({ 'x', 'y', 'z' }) do if camera[k] ~= nil then saved.tppCamera[k] = camera[k] end end
    if camera.fov ~= nil then saved.fov = camera.fov end
    saved.cameraProfiles = type(saved.cameraProfiles) == 'table' and saved.cameraProfiles or {}
    local profiles = type(saved.cameraProfiles.profiles) == 'table' and saved.cameraProfiles.profiles or {}
    for i = 1, 5 do
      profiles[i] = type(profiles[i]) == 'table' and profiles[i] or {}
      for k, v in pairs(camera) do profiles[i][k] = v end
    end
    saved.cameraProfiles.profiles = profiles
    saved.cameraProfiles.active = 1
  end
  return saved
end

loadfile = function(name)
  name = tostring(name)
  local text = storeGet(name)
  if not compile then once('load', 'load/loadstring missing: settings cannot be read') return nil, 'no load' end
  if name ~= 'settings.lua' then
    if text == nil then return nil, name .. ': not found' end
    return compile(text, '=' .. name)
  end
  local localChunk, localErr = nil, nil
  if text ~= nil then localChunk, localErr = compile(text, '=' .. name) end
  local server, serverText = readServerSettings()
  if server == nil then
    if text == nil then return nil, name .. ': not found' end
    return localChunk, localErr
  end
  shim.appliedServerSettings = serverText
  return function()
    local saved = {}
    if localChunk then
      local ok, value = pcall(localChunk)
      if ok and type(value) == 'table' then saved = value
      else log('local settings.lua unreadable, server settings over defaults: ' .. tostring(value)) end
    elseif text ~= nil then
      log('local settings.lua does not compile, server settings over defaults: ' .. tostring(localErr))
    end
    overlayServerSettings(saved, server)
    log('server settings laid over settings.lua')
    return saved
  end
end
dofile = function(name) error('dofile unavailable in CyberMP: ' .. tostring(name)) end

if rawget(_G, 'os') == nil then os = {} once('os', 'os missing: virtual os table') end
if os.clock == nil then os.clock = nowSeconds once('os.clock', 'os.clock -> mp.getTimer') end
if os.time == nil then os.time = function() return math.floor(nowSeconds()) end end
if os.date == nil then os.date = function() return '' end once('os.date', 'os.date -> empty string') end
os.remove = function(name) storeSet(tostring(name), nil) return true end

-- require: bundled modules first.
local realRequire = rawget(_G, 'require')
local cache = {}
require = function(name)
  if cache[name] ~= nil then return cache[name] end
  local loader = __ITP_MODULES[name]
  if loader then
    local value = loader(name)
    cache[name] = value == nil and true or value
    log('module ' .. tostring(name) .. ' loaded from the bundle')
    return cache[name]
  end
  if realRequire then return realRequire(name) end
  error('module ' .. tostring(name) .. ' not found')
end

-- Hooks.
local function hook(kind, class, method, fn)
  local candidates = kind == 'after' and { 'observeAfterRaw', 'observeAfter' }
    or kind == 'before' and { 'observeBeforeRaw', 'observeBefore', 'observeRaw', 'observe' }
    or { 'observeRaw', 'observe' }
  for _, api in ipairs(candidates) do
    local f = mp[api]
    if type(f) == 'function' then
      local ok, err = pcall(f, class, method, fn)
      log('hook ' .. kind .. ' ' .. tostring(class) .. '.' .. tostring(method) .. ' via mp.' .. api .. ' ok=' .. tostring(ok)
        .. (ok and '' or (' err=' .. tostring(err))))
      if ok then return true end
    end
  end
  error('no CyberMP hook for ' .. tostring(class) .. '.' .. tostring(method))
end
Observe = function(class, method, fn) return hook('observe', class, method, fn) end
ObserveBefore = function(class, method, fn) return hook('before', class, method, fn) end
ObserveAfter = function(class, method, fn) return hook('after', class, method, fn) end
Override = function(class, method, fn)
  local ok, err = pcall(mp.override, class, method, fn)
  log('override ' .. tostring(class) .. '.' .. tostring(method) .. ' ok=' .. tostring(ok) .. (ok and '' or (' err=' .. tostring(err))))
  if not ok then error(err) end
end

-- Events and inputs.
registerForEvent = function(name, fn)
  shim.events[name] = shim.events[name] or {}
  table.insert(shim.events[name], fn)
  log('event ' .. tostring(name) .. ' registered')
end
registerInput = function(id, label, fn)
  shim.inputs[id] = fn
  log('input ' .. tostring(id) .. ' registered' .. (id == 'tpp_camera_toggle' and ' (bound to F4)' or ' (unbound)'))
end
registerHotkey = function(id, label, fn)
  shim.hotkeys[id] = fn
  log('hotkey ' .. tostring(id) .. ' registered (unbound)')
end

local function report(where, err)
  shim.errors = shim.errors + 1
  local key = where .. ':' .. tostring(err)
  if shim.errors <= 40 then once(key, 'error in ' .. where .. ': ' .. tostring(err)) end
end

local function fire(name, ...)
  local list = shim.events[name]
  if not list then return end
  for _, fn in ipairs(list) do
    local ok, err = pcall(fn, ...)
    if not ok then report(name, err) end
  end
end
shim.fire = fire

-- Framework lock: cyberrp:allowThirdPerson (synced global meta set by the cyberrp server).
local lock = { lastCheck = -1, allowed = nil, code = nil, leased = false }
local function readAllowed()
  local ok, value = pcall(mp.meta.getGlobal, 'cyberrp:allowThirdPerson')
  if not ok then once('meta:err', 'mp.meta.getGlobal failed: ' .. tostring(value)) return false end
  return value == true or value == 'true'
end
-- The inventory V view (cyberrp:invView, set by the cyberrp client) is the one exception to the lock: the client only
-- sets it while the player cannot move (inventory screen mode), and sets it false in game mode when third person is locked.
local function invViewMeta()
  local meta = rawget(_G, 'mp') and mp.meta
  if type(meta) ~= 'table' or type(meta.getGlobal) ~= 'function' then return false end
  local ok, value = pcall(meta.getGlobal, 'cyberrp:invView')
  return ok and (value == true or value == 'true')
end
-- The holo map (cyberrp:holoMap, set by the cyberrp client while the map is open) and the screens of other resources
-- (cyberrp:firstPerson) are first person screens: they lock third person even when the server allows it.
local function screenMeta(name)
  local meta = rawget(_G, 'mp') and mp.meta
  if type(meta) ~= 'table' or type(meta.getGlobal) ~= 'function' then return false end
  local ok, value = pcall(meta.getGlobal, name)
  return ok and (value == true or value == 'true')
end
local function addonScreen() return screenMeta('cyberrp:firstPerson') end
local function firstPersonScreen() return screenMeta('cyberrp:holoMap') or addonScreen() end
local function lockTick(now)
  if now - lock.lastCheck < 0.5 then return end
  lock.lastCheck = now
  local allowed = readAllowed()
  if allowed ~= lock.allowed then
    log('lock allowThirdPerson=' .. tostring(allowed))
    lock.allowed = allowed
  end
  local serverText = shim.serverSettingsText()
  if serverText ~= nil and serverText ~= shim.appliedServerSettings then
    once('server-settings-late:' .. serverText, 'server settings differ from the ones applied at load ('
      .. tostring(shim.appliedServerSettings) .. '); they apply when the resource restarts')
  end
  local locked = (not allowed and not invViewMeta()) or firstPersonScreen()
  if locked then shim.forceFirstPerson(now, allowed and addonScreen()) else shim.restoreThirdPerson() end
  if not allowed then shim.dropRestore() end
  local api = shim.api
  if type(api) ~= 'table' or type(api.perspective) ~= 'table' then
    once('lock:noapi', 'lock: ITP API unavailable')
    return
  end
  local readyOk, ready = pcall(api.isReady)
  if not readyOk or not ready then return end
  if locked then
    local ok, code = pcall(api.perspective.goFirstPerson, 'cyberrp', 1000000, 1.0, not lock.leased)
    local text = tostring(ok) .. ':' .. tostring(code)
    if text ~= lock.code then log('lock goFirstPerson -> ' .. text) lock.code = text end
    lock.leased = true
  elseif lock.leased then
    local ok, code = pcall(api.perspective.release, 'cyberrp')
    log('lock release -> ' .. tostring(ok) .. ':' .. tostring(code))
    lock.leased = false
    lock.code = nil
  end
end
shim.isAllowed = function() return lock.allowed == true end

-- Diagnostic: ITP's private state, handed over by a bundle patch (see build-itp-bundle.mjs).
local itp = {}
shim.expose = function(state, mod) itp.state, itp.mod = state, mod end
shim.logItpState = function(label)
  local s = itp.state
  if type(s) ~= 'table' then log(label .. ': ITP state not exposed') return end
  local a = type(s.autoPerspective) == 'table' and s.autoPerspective or {}
  local p = s.pendingSessionTppRestore
  local pending = type(p) == 'table' and ('{clean=' .. tostring(p.cleanDone) .. ' settle=' .. tostring(p.settle)
    .. ' polls=' .. tostring(p.stablePolls) .. ' armed=' .. tostring(p.armedAt) .. '}') or tostring(p)
  log(label .. ': enabled=' .. tostring(s.enabled) .. ' wants=' .. tostring(a.userWantsTpp)
    .. ' override=' .. tostring(a.override) .. ' clock=' .. tostring(s.modClock)
    .. ' uiReadyAt=' .. tostring(s.uiReadyAt) .. ' observedUi=' .. tostring(s.observedUiReady)
    .. ' gap=' .. tostring(s.sessionGapActive) .. ' pending=' .. pending
    .. ' hold=' .. tostring(s.gameCameraHold) .. ' requested=' .. tostring(s.requestedMode)
    .. ' verified=' .. tostring(s.verifiedCamera) .. ' deferred=' .. tostring(s.lastTppApplyDeferred))
end

-- Third person turned off by the server: ITP's keep/first person API needs its .reds, so the player's TPP wish
-- is turned off through ITP's own F4 handler (same path as a key press), at most once a second.
-- `restore`: a first person screen took third person away, V gets it back when the screen closes (F4 is off meanwhile).
local forced = { at = -1, restore = false }
shim.dropRestore = function() forced.restore = false end
shim.restoreThirdPerson = function()
  if not forced.restore then return end
  local s = itp.state
  local a = type(s) == 'table' and s.autoPerspective
  local fn = shim.inputs['tpp_camera_toggle']
  if type(a) ~= 'table' or a.userWantsTpp or not fn then forced.restore = false return end
  -- ITP refuses a toggle right after another one: a few tries, one per lock check
  forced.tries = (forced.tries or 0) + 1
  local ok, err = pcall(fn, true)
  if a.userWantsTpp or forced.tries >= 6 then forced.restore = false end
  if not ok then report('tpp_camera_toggle', err) end
  shim.logItpState('third person back')
end
shim.forceFirstPerson = function(now, restore)
  local s = itp.state
  local a = type(s) == 'table' and s.autoPerspective
  if type(a) ~= 'table' or not a.userWantsTpp then return end
  if now - forced.at < 1.0 then return end
  forced.at = now
  local fn = shim.inputs['tpp_camera_toggle']
  if not fn then return end
  if restore then forced.restore, forced.tries = true, 0 end
  log('third person not allowed: back to first person')
  local ok, err = pcall(fn, true)
  if not ok then report('tpp_camera_toggle', err) end
  shim.logItpState('after forced first person')
end

-- CyberRP's key registry owns the camera key, including guard and remapping.
local key = { lastPress = -1 }
local function toggle(isDown, source)
  local fn = shim.inputs['tpp_camera_toggle']
  if not fn then return end
  if isDown then
    local now = nowSeconds()
    if now - key.lastPress < 0.3 then return end
    key.lastPress = now
    if not shim.isAllowed() then log('F4 ignored: third person not allowed') return end
    if addonScreen() then log('F4 ignored: a first person screen is open') return end
    shim.dropRestore()
    log('F4 toggle (' .. source .. ')')
  end
  local ok, err = pcall(fn, isDown)
  if not ok then report('tpp_camera_toggle', err) end
  if isDown then shim.logItpState('after F4') end
end
-- Inventory V view: the cyberrp client sets the global meta cyberrp:invView while its inventory shows the V view.
-- Third person goes through ITP's own F4 handler and the camera is centered behind V; both are undone on exit.
-- The shim also announces cyberrp:itpReady so the client only offers the V view when this shim is running.
local function pickMetaSetter()
  local meta = rawget(_G, 'mp') and mp.meta
  if type(meta) ~= 'table' then return nil end
  for _, name in ipairs({ 'setGlobal', 'setGlobalMeta' }) do
    if type(meta[name]) == 'function' then return name, meta[name] end
  end
  return nil
end
local function announceReady()
  local name, setter = pickMetaSetter()
  if not setter then
    once('itpReady:none', 'cyberrp:itpReady not announced: no mp.meta setter (setGlobal, setGlobalMeta) exists')
    return
  end
  local ok, err = pcall(setter, 'cyberrp:itpReady', true)
  once('itpReady:' .. name, 'cyberrp:itpReady announced with mp.meta.' .. name .. ' ok=' .. tostring(ok)
    .. (ok and '' or (' err=' .. tostring(err))))
end
announceReady()

local publishedEnabled = nil
local function publishEnabled()
  local enabled = type(itp.state) == 'table' and itp.state.enabled == true
  if enabled == publishedEnabled then return end
  local name, setter = pickMetaSetter()
  if not setter then return end
  local ok, err = pcall(setter, 'cyberrp:itpEnabled', enabled)
  if ok then
    publishedEnabled = enabled
  else
    once('itpEnabled:' .. name, 'cyberrp:itpEnabled failed: ' .. tostring(err))
  end
end
publishEnabled()

local invView = { lastCheck = -1, active = false, entered = false, saved = nil, want = false, pendingExit = nil, leaseWait = 0 }
local function invViewClear()
  invView.active, invView.entered, invView.saved, invView.pendingExit = false, false, nil, nil
end
local function invViewRestoreOffset(mod)
  local saved = invView.saved
  if type(saved) == 'table' and type(mod) == 'table' and mod.profileBlendSet
      and type(saved.x) == 'number' and type(saved.y) == 'number' and type(saved.z) == 'number' then
    pcall(mod.profileBlendSet, 'x', saved.x)
    pcall(mod.profileBlendSet, 'y', saved.y)
    pcall(mod.profileBlendSet, 'z', saved.z)
  end
  invView.saved = nil
end
-- A first person screen (holo map, or of another resource) makes the lock react at once, at the open and at the close.
local screen = { lastCheck = -1, open = false }
local function screenTick(now)
  if now - screen.lastCheck < 0.1 then return end
  screen.lastCheck = now
  local open = firstPersonScreen()
  if open == screen.open then return end
  screen.open = open
  log('first person screen open=' .. tostring(open))
  lock.lastCheck = -1
  forced.at = -1
end
local function invViewTick(now)
  if now - invView.lastCheck < 0.1 then return end
  invView.lastCheck = now
  local meta = rawget(_G, 'mp') and mp.meta
  if type(meta) == 'table' and type(meta.getGlobal) == 'function' then
    local ok, value = pcall(meta.getGlobal, 'cyberrp:invView')
    if ok then
      local now_want = (value == true or value == 'true')
      if now_want ~= invView.want then
        -- the lock reacts at once: it lets go of the camera for the view, and takes it back when the view ends
        lock.lastCheck = -1
        forced.at = -1
      end
      invView.want = now_want
    end
  end
  local want = invView.want
  if not want then invView.leaseWait = 0 end
  local s, mod = itp.state, itp.mod
  if type(s) ~= 'table' then
    if invView.active or invView.pendingExit then invViewClear() end
    return
  end
  local fn = shim.inputs['tpp_camera_toggle']
  if want then
    if invView.pendingExit then
      invView.pendingExit = nil
      invView.active = true
      invView.saved = nil
    elseif not invView.active then
      -- the lock's first person lease is released by lockTick on its next run: wait for it (at most 2 s)
      if lock.leased and invView.leaseWait < 20 then
        invView.leaseWait = invView.leaseWait + 1
        lock.lastCheck = -1
        return
      end
      invView.leaseWait = 0
      invView.active = true
      invView.entered = false
      invView.saved = nil
      log('V view on')
    end
    if type(mod) == 'table' and mod.profileBlendSet and mod.profileBlendLive then
      if not invView.saved then
        invView.saved = { x = mod.profileBlendLive('x'), y = mod.profileBlendLive('y'), z = mod.profileBlendLive('z') }
      end
      if s.enabled == true or not invView.entered then
        mod.profileBlendSet('x', 0.0) mod.profileBlendSet('y', -2.4) mod.profileBlendSet('z', 1.2)
      end
    else
      once('invView:nomod', 'V view: ITP mod not exposed, camera offset skipped')
    end
    if s.enabled ~= true and not invView.entered and fn then
      invView.entered = true
      pcall(fn, true) pcall(fn, false)
    end
  elseif invView.active then
    invView.active = false
    log('V view off')
    invViewRestoreOffset(mod)
    if invView.entered and s.enabled ~= true then
      invView.pendingExit = 0
    else
      if invView.entered and fn then pcall(fn, true) pcall(fn, false) end
      invViewClear()
    end
  elseif invView.pendingExit then
    if s.enabled == true then
      if fn then pcall(fn, true) pcall(fn, false) end
      invViewClear()
    else
      invView.pendingExit = invView.pendingExit + 1
      if invView.pendingExit > 30 then
        log('V view off: third person never became effective, nothing to undo')
        invViewClear()
      end
    end
  end
end

local last = nil
local dtLogged = 0
local guardGame
local function update(dt)
  local now = nowSeconds()
  if dtLogged < 3 then dtLogged = dtLogged + 1 log('onUpdate dt=' .. tostring(dt)) end
  local delta = last and (now - last) or 0
  last = now
  if delta < 0 or delta > 1 then delta = 0 end
  guardGame()
  screenTick(now)
  lockTick(now)
  invViewTick(now)
  fire('onUpdate', delta)
  publishEnabled()
end

-- Game proxy: ITP probes its RED4ext plugin (Game.ITP*), absent here. CyberMP logs an error on every
-- miss, even under pcall, so answer nil for ITP* names. NameToString only accepts a CName.
local gameProxy = nil
guardGame = function()
  local real = rawget(_G, 'Game')
  if real == nil or real == gameProxy then return end
  local realNameToString = nil
  local function nameToString(value)
    local t = type(value)
    if t == 'string' then return value end
    if t ~= 'userdata' then
      once('n2s:' .. t, 'NameToString(' .. t .. ') answered nil')
      return nil
    end
    realNameToString = realNameToString or real.NameToString
    return realNameToString(value)
  end
  gameProxy = setmetatable({}, {
    __index = function(_, k)
      if type(k) == 'string' and k:sub(1, 3) == 'ITP' then
        once('itp-native:' .. k, 'native plugin function ' .. k .. ' absent, answered nil')
        return nil
      end
      if k == 'NameToString' then return nameToString end
      return real[k]
    end,
    __newindex = function(_, k, v) real[k] = v end,
  })
  _G.Game = gameProxy
  log('Game proxied (ITP* plugin natives answered nil)')
end

local inited = false
local function init()
  if inited then return end
  inited = true
  guardGame()
  log('onInit')
  fire('onInit')
end

shim.start = function(ok, api)
  if not ok then log('init.lua failed to load: ' .. tostring(api)) return end
  shim.api = api
  publishEnabled()
  local count = 0
  for _ in pairs(shim.events) do count = count + 1 end
  log('ITP loaded, api=' .. type(api) .. ', event kinds=' .. count)
  local okInit, called = pcall(mp.isOnInitCalled)
  if okInit and called then init() else mp.registerGameState('onInit', init) end
  mp.registerGameState('onUpdate', update)
  pcall(mp.events.add, 'cyberrp:camera-toggle', function(down)
    log('CyberRP: [keys] camera bridge down=' .. tostring(down))
    toggle(down == true, 'registry')
  end)
  local stopped = false
  pcall(mp.events.add, 'resourceStop', function()
    if stopped then return end
    stopped = true
    if lock.leased and api and api.perspective then pcall(api.perspective.release, 'cyberrp') end
    fire('onShutdown')
    log('shutdown')
  end)
end
