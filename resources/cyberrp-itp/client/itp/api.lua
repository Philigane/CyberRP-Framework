local Api = {}

Api.LEVEL = 3
Api.SYSTEM = "ImmersiveThirdPerson.ITPApi"
Api.HEADLOOK_SYSTEM = "TPPCameraHeadLook"
Api.SCOPE = "perspective"
Api.CAMERA_SCOPE = "camera"
Api.HEAD_SCOPE = "headLook"
Api.BODY_SCOPE = "bodySliders"
Api.AUDIO_SCOPE = "spatialAudio"
Api.GROUND_SCOPE = "groundLevel"
Api.SCOPE_WORDS = { [0] = "perspective", [1] = "camera", [2] = "headLook", [3] = "bodySliders", [4] = "spatialAudio",
                    [5] = "groundLevel" }
Api.SCOPE_INDEX = { perspective = 0, camera = 1, headLook = 2, bodySliders = 3, spatialAudio = 4, groundLevel = 5 }
Api.OWNER_MAX = 32
Api.ADDON_OWNERS = 64
Api.OWNER_NAMES = 1024
Api.KIND_LISTENERS = 32
Api.OWNER_CAP_WORDS = "too many owner names (64 per add-on - the owners without a dot count as one add-on -, 1024 in all, "
  .. "until the mods reload): reuse your owner names - one per feature"
Api.LISTENER_CAP_WORDS = "too many listeners for this event kind (32): one listener per add-on feature"
Api.PRIORITY_LIMIT = 1000000
Api.TTL_DEFAULT = 1.0
Api.TTL_MIN = 0.25
Api.TTL_MAX = 5.0
Api.BEAT_SECONDS = 0.1
Api.RETRY_SECONDS = 5.0
Api.FORCE_SECONDS = 0.25
Api.CLOCK_SECONDS = 0.1
Api.HITCH_SECONDS = 0.25
Api.IDLE_SECONDS = 1.0
Api.USE_WINDOW = 10.0
Api.LISTENER_THROWS = 3
Api.ROWS_SECONDS = 0.25

Api.STATUS = { effective = 2, shadowed = 1, released = 0, wall = -1, badArguments = -2, switchedOff = -3, full = -4,
               unknown = -5, blocked = -6 }

Api.CAPABILITIES = { "meta.read", "perspective.read", "perspective.keep", "perspective.firstPerson", "events.poll",
                     "events.listen", "events.push", "events.perspective", "events.session", "events.settings",
                     "events.lease", "events.workspot", "events.conversation", "settings.read", "animation.read",
                     "perspective.keepInteractions", "camera.read", "camera.framing", "events.camera", "headLook.read",
                     "headLook.target", "events.headLook", "bodySliders.read", "bodySliders.offset", "events.bodySliders",
                     "spatialAudio.read", "spatialAudio.frame", "events.spatialAudio", "groundLevel.read",
                     "groundLevel.offset", "events.groundLevel", "animation.bodyYawWrites", "animation.lastVault",
                     "animation.lastClimb", "animation.lastFall",
                     "perspective.sceneState" }

Api.EVENTS = { "perspectiveChanged", "overrideChanged", "transitionStart", "transitionEnd", "sessionStart", "sessionEnd",
               "settingsChanged", "leaseLost", "workspotStart", "workspotEnd", "conversationPartnerChanged",
               "framingChanged", "headLookChanged", "bodySlidersChanged", "spatialAudioChanged", "groundLevelChanged" }

Api.OVERRIDE_CODES = { none = 0, vehicle = 1, scene = 2, combat = 3, animation = 4, interaction = 5, addon = 6,
                       takeover = 7, replacer = 8 }
Api.OVERRIDE_WORDS = { [0] = "none", [1] = "vehicle", [2] = "scene", [3] = "combat", [4] = "animation", [5] = "interaction",
                       [6] = "addon", [7] = "takeover", [8] = "replacer" }
Api.TERM_WORDS = { [0] = "none", [1] = "workspot", [2] = "interaction", [3] = "scene" }
Api.LOST_REASONS = { [1] = "expired", [2] = "session", [3] = "user", [4] = "switchedOff" }
Api.BLOCK_KINDS = { "keep", "firstPerson", "framing", "lookAt", "bodyOffset", "audioFrame", "groundOffset" }
Api.BLOCKED_WORDS = "the player refused this request in the mod's settings (the API page, Add-on permissions)"
Api.MODE_WORDS = { [0] = "first", [1] = "third", [2] = "transition" }
Api.GENDER_WORDS = { [0] = "unknown", [1] = "female", [2] = "male" }
Api.WRITE_KINDS = { [1] = "step", [2] = "resync", [3] = "request" }
Api.LAST_VAULT_FIELDS = { [0] = "k", [1] = "flags", [2] = "vEntry", [3] = "d0", [4] = "w", [5] = "dFar", [6] = "dVan",
                          [7] = "vFit", [8] = "vClear", [9] = "vSet", [10] = "dFit", [11] = "dSet", [12] = "tC",
                          [13] = "tL", [14] = "hC", [15] = "p1", [16] = "landPast", [17] = "length", [26] = "vN",
                          [27] = "vPace", [28] = "auto", [29] = "d0Seen", [30] = "d0Release", [31] = "framesToEntry",
                          [32] = "dTried", [33] = "dProven", [34] = "failKind", [35] = "failAt", [36] = "failDz",
                          [37] = "refusedFrames", [38] = "simTime", [39] = "sprintAtEntry", [40] = "sprintDone",
                          [41] = "sprintDeferred", [42] = "sprintDeferWhy", [43] = "sprintHeading", [44] = "sprintStick",
                          [45] = "sprintSpeed", [46] = "sprintBackAfter", [47] = "kBand", [48] = "refused", [49] = "score",
                          [50] = "body", [51] = "a1", [52] = "b1", [53] = "xA1", [54] = "xB1", [55] = "a2", [56] = "b2",
                          [57] = "xA2", [58] = "xB2", [59] = "shiftA1", [60] = "shiftMax", [61] = "topZ", [62] = "behindZ",
                          [66] = "faceCos" }
Api.LAST_CLIMB_FIELDS = { [0] = "type", [1] = "auto", [2] = "hDur", [3] = "vDur", [4] = "maleLane", [5] = "height",
                          [6] = "simTime", [7] = "sprintAtEntry", [8] = "sprintDone", [9] = "sprintDeferred",
                          [10] = "sprintDeferWhy", [11] = "sprintHeading", [12] = "sprintStick", [13] = "sprintSpeed",
                          [14] = "sprintBackAfter" }
Api.LAST_FALL_FIELDS = { "seq", "commitAt", "commitFrame", "timer", "level", "remaining", "ground", "vz", "fromJump", "ease",
                         "easeOk", "commitOk", "judgedAgain", "detailed", "landedAt", "landedState", "droppedAt", "easeLoweredAt" }
Api.SCENE_FIELDS = { "tier", "liveTier", "kept", "mirror", "mirrorCreator", "cameraLatch", "cameraFirst", "cameraFirstHeld",
                     "cameraReadable", "transition", "verifiedCamera", "headOurs", "headGuard", "poke", "hold", "holdTerm",
                     "holdBare", "holdSince", "debts", "lastCameraCall", "lastRefused" }
Api.SCENE_KINDS = { tier = "n", liveTier = "n", kept = "b", mirror = "b", mirrorCreator = "b", cameraLatch = "b",
                    cameraFirst = "b", cameraFirstHeld = "b", cameraReadable = "b", transition = "t", verifiedCamera = "s",
                    headOurs = "b", headGuard = "b", poke = "p", hold = "w", holdTerm = "w", holdBare = "b", holdSince = "a",
                    debts = "d", lastCameraCall = "c", lastRefused = "c" }
Api.RECORD_WHOLE = { "k", "flags", "framesToEntry", "failKind", "refusedFrames", "sprintAtEntry", "sprintDeferred",
                     "sprintDeferWhy", "type", "kBand", "refused", "body" }

Api.WALL = { vehicle = 8, combat = 16, takeover = 32, outsideBody = 64, mirror = 128, photoMode = 256, notThirdPerson = 1024,
             shoulderHold = 2048, frontView = 4096, overrideStanding = 8192, stance = 16384, moving = 32768 }
Api.FLAG = { keep = 1, firstPerson = 2, instant = 4 }
Api.FRAMING_KEYS = { distance = 1, height = 2, side = 4, fov = 8, blend = 0 }
Api.AXIS = { distance = 1, height = 2, side = 4, fov = 8 }
Api.BLEND_DEFAULT = 0.25
Api.SOURCE_WORDS = { [0] = "none", [1] = "hold", [2] = "camera", [3] = "partner", [4] = "addon" }
Api.TARGET_KEYS = { x = true, y = true, z = true, w = true, entity = true }
Api.TWO32 = 4294967296
Api.BODY_PAIRS = 8
Api.LEASE_WORDS = { keep = "keep third person", firstPerson = "first person", framing = "camera framing",
                    lookAt = "head look", bodyOffset = "body-slider offsets", audioFrame = "sound direction",
                    groundOffset = "ground-level offset" }
Api.FRAME_KEYS = { heading = true, yaw = true, x = true, y = true, z = true, w = true }
Api.FRAME_WORDS = { [0] = "camera", [1] = "heading", [2] = "yaw", [3] = "point" }
Api.GROUND_LIMIT = 300
Api.HOLD_MIN = 0.5
Api.HOLD_MAX = 60.0
Api.TTL_WORDS = "bad lifetime (a number; the options table goes after it)"
Api.INSTANT_WORDS = "bad instant (a boolean; the options table goes after it)"

Api.SETTINGS_KEYS = { "nativeToggleKey", "nativeFreelookKey", "nativeQuickFppKey", "nativeShoulderKey", "nativeFrontKey",
                      "nativeProfileNextKey", "nativeProfilePrevKey", "tppCamera", "fov", "orbitAngle", "invertX", "invertY",
                      "spatialAudio", "customAnimations", "itemPickupAnim", "idleBreakAnim", "idleBreakTalk", "sprintStopAnim", "dashAirHold",
                      "sprintAutoVault", "headLook", "idleOrbit", "headToNpc", "holocallEyes", "holocallEyesColor", "switchAnimation",
                      "rememberPerspective", "cameraMotion", "autoPerspective", "notify", "tuning", "cameraProfiles", "motionProfiles",
                      "bodySliders", "apiAccess", "apiBlocks" }
Api.SETTINGS_ALIASES = { allowAddons = "apiAccess" }
Api.SETTINGS_FIELDS = {
  autoPerspective = { "lootAssist", "scannerFpp", "sceneTpp", "sceneTppScope", "interactionTpp", "elevatorTpp", "alertTpp" },
  tuning = { "turnToCameraOnMove", "turnToCameraTurnSeconds", "turnInPlace", "move360", "pickupRange", "groundLevelMm",
             "groundLevelEnabled", "stopFacing" },
  notify = { "switchConfirm", "cameraBlocked", "faults", "profileSwitch" },
  cameraMotion = { "enabled", "motionStrength", "dynamicDistance", "cinematicMotion", "advanced", "idleSway", "walkBob",
                   "jogBob", "walkShake", "jogShake", "sprintShake", "accelTilt", "landingShake", "slideTilt", "walkPull",
                   "jogPull", "sprintPull" },
  cameraProfiles = { "active", "hotkeyCount", "profiles" },
  motionProfiles = { "active", "profiles" },
  bodySliders = { "enabled", "editGender", "male", "female" },
}

Api.EVENT_INDEX = {}
for i, kind in ipairs(Api.EVENTS) do Api.EVENT_INDEX[kind] = i - 1 end
Api.PARTNER_BIT = 2 ^ Api.EVENT_INDEX.conversationPartnerChanged
Api.HEAD_BIT = 2 ^ Api.EVENT_INDEX.headLookChanged
Api.CAP_SET = {}
for _, name in ipairs(Api.CAPABILITIES) do Api.CAP_SET[name] = true end

local function hasBit(value, bit)
  return math.floor((tonumber(value) or 0) / bit) % 2 == 1
end

local function validOwner(owner)
  return type(owner) == "string" and #owner >= 1 and #owner <= Api.OWNER_MAX and owner ~= "None"
    and string.match(owner, "^[A-Za-z0-9_:%-][A-Za-z0-9_%.:%-]*$") ~= nil
end

local function validPriority(priority)
  return type(priority) == "number" and priority == math.floor(priority)
    and priority >= -Api.PRIORITY_LIMIT and priority <= Api.PRIORITY_LIMIT
end

local function resolveTtl(ttl)
  if ttl == nil then return Api.TTL_DEFAULT end
  if type(ttl) ~= "number" or ttl ~= ttl or ttl < 0 or ttl == math.huge then return nil end
  if ttl == 0 then return Api.TTL_DEFAULT end
  if ttl < Api.TTL_MIN then return Api.TTL_MIN end
  if ttl > Api.TTL_MAX then return Api.TTL_MAX end
  return ttl
end

local function holdOf(options)
  if options == nil then return nil end
  if type(options) ~= "table" then return false, "bad options (a table: { hold = seconds })" end
  for k in pairs(options) do
    if k ~= "hold" then return false, "bad option " .. tostring(k) .. " (hold)" end
  end
  local h = options.hold
  if h == nil then return nil end
  if type(h) ~= "number" or h ~= h or h < Api.HOLD_MIN or h > Api.HOLD_MAX then
    return false, "bad hold (0.5 to 60 seconds of the mod's real clock)"
  end
  return h
end

local function fieldOf(t, k)
  return t[k]
end

local function splitHash(h)
  local low = tonumber(h % Api.TWO32)
  if low < 0 then low = low + Api.TWO32 end
  local high = tonumber((h - low) / Api.TWO32)
  high = high - high % 1
  if high >= 2147483648 then high = high - Api.TWO32 end
  if high < -2147483648 then high = high + Api.TWO32 end
  if low >= 2147483648 then low = low - Api.TWO32 end
  return high, low
end

local function keyCode(k)
  if type(k) ~= "number" or k ~= k or k % 1 ~= 0 or k < 0 or k > 62 then return 63 end
  return k
end
local function packKeys(a, b, c, d)
  return keyCode(a) + 64 * keyCode(b) + 4096 * keyCode(c) + 262144 * keyCode(d)
end

local function finite(v)
  return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function readOnly(t)
  return setmetatable({}, {
    __index = t,
    __newindex = function() error("the Immersive Third Person API table is read-only", 2) end,
    __metatable = "read-only",
  })
end

function Api.new(host)
  local core = {}
  local cfg, st = host.config, host.state
  local S = {
    mode = 0, override = "none", transitionRef = nil, transitionDir = 1, session = false, allow = false,
    beat = 0, pushNow = true, settingsRev = 0, settingsSig = nil, settingsDirty = true,
    leaseClock = 0, clockBeat = 0,
    partner = false, partnerName = "", vehicleHold = false,
    keep = false, first = false, firstInstant = false,
    keepRead = false,
    eps = { { active = false, at = 0, tierStart = -1, peak = -1 }, { active = false, at = 0, tierStart = -1, peak = -1 },
            { active = false, at = 0, tierStart = -1, peak = -1 } },
    anim = { locomotion = 0, moving = false, move360 = false, stopFacing = false, climbing = false, gender = 0 },
    localSeq = {}, lastPayload = {}, refusals = {}, refusalCount = 0, rows = {}, rowsAt = nil,
    blockText = "", blockMods = {}, blockReqs = {}, blocksPushed = false, seen = {}, seenCount = 0, groups = {}, groupsAt = nil,
    blocksRev = nil,
    flags = 0,
    sysHeld = nil, ending = false, hlHeld = nil,
    failAt = { system = nil, headLook = nil }, rawClock = 0, forcedAt = nil,
    touchedAt = nil, listenerCount = 0, lastRev = nil, viewText = nil, view = nil,
    subKinds = 0,
    names = {},
    masks = { { up = false, masked = false }, { up = false, masked = false }, { up = false, masked = false } },
    ownerNames = {}, ownerNameCount = 0, addonOwners = {}, winnerNames = {}, winnerNameCount = 0, listenerOrder = 0,
    framing = nil, framingRev = nil, frameText = "", fInForce = false, fOwner = "", fWalls = 0, noneName = nil,
    framingDirty = false, pushedFWalls = nil,
    refusalAt = {}, refusalReg = {}, reachedAt = {}, refusalSeq = 0,
    frame = { owner = "", axes = 0, distance = 0, height = 0, side = 0, fov = 0, blend = 0.25, live = false },
    look = { owner = "", name = nil, kind = 0, x = 0, y = 0, z = 0, hi = 0, lo = 0, aim = nil, aimOwner = nil },
    lookRev = nil, lookText = "", lookDirty = false,
    hl = { source = 0, yaw = 0, pitch = 0, dist = 0, name = "" }, hlFrame = nil,
    hWalls = 0, hlSource = 0, hlOwner = "",
    pushedHWalls = nil, pushedHAim = nil, pushedHOwner = nil,
    stance = nil,
    body = { owner = "", count = 0, live = false, offsets = {} },
    audio = { owner = "", mode = 0, x = 0, y = 0, z = 0, live = false },
    ground = { owner = "", mm = 0, live = false },
    bodyText = "", audioText = "", groundText = "", leverRev = nil, leverDirty = false, leversOn = false,
    bWalls = 0, aWalls = 0, gWalls = 0, pushedBW = nil, pushedAW = nil, pushedGW = nil,
    bIn = false, bOwner = "", aIn = false, aOwner = "", gIn = false, gOwner = "",
    pairs = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    leverAnswers = { bodySliders = {}, spatialAudio = {}, groundLevel = {} }, leverAnswerCount = 0,
    holds = { perspective = {}, camera = {}, headLook = {}, bodySliders = {}, spatialAudio = {}, groundLevel = {} },
    holdCount = 0,
  }
  local sliders = host.sliders or {}
  local sliderIndex, sliderLimit = {}, {}
  for i, s in ipairs(sliders) do
    sliderIndex[s.key] = i - 1
    sliderLimit[s.key] = 2 * math.max(math.abs(tonumber(s.min) or 0), math.abs(tonumber(s.max) or 0))
    S.body.offsets[s.key] = 0
  end
  local climbStates = {}
  for _, name in ipairs({ "Climb", "Vault", "Ladder", "LadderSprint", "LadderSlide", "LadderJump" }) do
    climbStates[host.psmDetailed[name]] = true
  end
  S.look.name = nil
  local listeners, snapshots, payloads = {}, {}, {}
  for _, kind in ipairs(Api.EVENTS) do
    listeners[kind] = {}
    snapshots[kind] = {}
    payloads[kind] = { kind = kind, seq = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0, s0 = "" }
    S.lastPayload[kind] = { kind = kind, seq = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0, s0 = "" }
    S.localSeq[kind] = 0
  end

  local function byOrder(a, b)
    return a.order < b.order
  end

  local function rebuild(kind)
    local out = {}
    for _, entry in pairs(listeners[kind]) do out[#out + 1] = entry end
    table.sort(out, byOrder)
    snapshots[kind] = out
  end

  local drop = host.dropSystems
  local function failed(obj, name)
    local okF, fn = pcall(fieldOf, obj, name)
    if okF and fn == nil then return end
    local which = "system"
    if obj == S.hlHeld and obj ~= S.sysHeld then
      which = "headLook"
      S.hlHeld = nil
    elseif obj == S.sysHeld then
      S.sysHeld = nil
    end
    local now = S.rawClock
    local last = S.failAt[which]
    S.failAt[which] = now
    if drop then drop(last ~= nil and now - last >= 0 and now - last < Api.RETRY_SECONDS, which) end
  end
  local function call(obj, name, ...)
    local ok, v = host.call(obj, name, ...)
    if not ok and obj ~= nil then failed(obj, name) end
    return ok, v
  end

  local function liveSystem()
    if S.session and not st.sessionGapActive then
      local sys = host.system()
      if sys then S.sysHeld = sys end
      return sys
    end
    if S.session or S.ending then return S.sysHeld end
    return nil
  end
  local function system()
    local sys = liveSystem()
    if sys ~= nil or not S.session or st.sessionGapActive or S.ending then return sys end
    local now, last = S.rawClock, S.forcedAt
    if last ~= nil and now - last >= 0 and now - last < Api.FORCE_SECONDS then return nil end
    S.forcedAt = now
    if drop then drop(false, "system") end
    return liveSystem()
  end
  local function headLookSystem()
    if S.session and not st.sessionGapActive then
      local hl = host.headLook()
      if hl then S.hlHeld = hl end
      return hl
    end
    return nil
  end

  local paused = host.paused or function() return false end
  local function pushClock(sys)
    call(sys, "SetClock", S.leaseClock)
  end

  local function addonOf(owner)
    local dot = string.find(owner, ".", 1, true)
    if dot then return string.sub(owner, 1, dot - 1) end
    return owner
  end

  local register = host.cnameAdd or host.cname
  local function ownerName(owner)
    local n = S.ownerNames[owner]
    if n == nil then
      local dot = string.find(owner, ".", 1, true)
      local addon = dot and string.sub(owner, 1, dot - 1) or ""
      local named = S.addonOwners[addon] or 0
      if named >= Api.ADDON_OWNERS or S.ownerNameCount >= Api.OWNER_NAMES then return nil end
      n = register(owner)
      S.ownerNames[owner] = n
      S.ownerNameCount = S.ownerNameCount + 1
      S.addonOwners[addon] = named + 1
    end
    return n
  end

  local function winnerName(owner)
    local n = S.ownerNames[owner] or S.winnerNames[owner]
    if n == nil then
      if S.winnerNameCount >= 64 then
        S.winnerNames, S.winnerNameCount = {}, 0
      end
      n = register(owner)
      S.winnerNames[owner] = n
      S.winnerNameCount = S.winnerNameCount + 1
    end
    return n
  end

  local function nameOf(word)
    local n = S.names[word]
    if n == nil then
      n = host.cname(word)
      S.names[word] = n
    end
    return n
  end

  local function touch()
    S.touchedAt = host.clock()
  end

  local function revisionMoved(sys, rev)
    if rev > 0 then touch() end
    S.lastRev = rev
    local ok, kinds = call(sys, "SubscribedKinds")
    S.subKinds = (ok and type(kinds) == "number") and kinds or 0
  end

  local function inUse()
    if S.listenerCount > 0 then return true end
    local kinds = S.subKinds
    if kinds ~= 0 and (hasBit(kinds, Api.PARTNER_BIT) or hasBit(kinds, Api.HEAD_BIT)) then return true end
    local t = S.touchedAt
    if t == nil then return false end
    local age = host.clock() - t
    return age >= 0 and age < Api.USE_WINDOW
  end

  local function localRefusal(owner, text)
    if type(owner) ~= "string" then return end
    if S.refusals[owner] == nil then
      S.refusalCount = S.refusalCount + 1
      if S.refusalCount > 32 then
        S.refusals, S.refusalCount, S.refusalAt, S.refusalReg, S.reachedAt = {}, 1, {}, {}, {}
      end
    end
    S.refusals[owner] = text
    S.refusalSeq = S.refusalSeq + 1
    S.refusalAt[owner] = S.refusalSeq
    local words = nil
    local sys = liveSystem()
    local name = sys and ownerName(owner)
    if name then
      local ok, w = call(sys, "LastRefusal", name)
      if ok and type(w) == "string" then words = w end
    end
    S.refusalReg[owner] = words
  end

  local function unreachable(owner)
    localRefusal(owner, "the API's redscript half is not reachable (no game session, or a main mod older than the API)")
    return Api.STATUS.unknown
  end

  local function reached(owner)
    if S.refusals[owner] ~= nil then
      S.refusalSeq = S.refusalSeq + 1
      S.reachedAt[owner] = S.refusalSeq
    end
  end

  local function capped(owner)
    if ownerName(owner) ~= nil then return false end
    localRefusal(owner, Api.OWNER_CAP_WORDS)
    return true
  end

  local function pushBlocks(sys)
    local ok = call(sys, "SetBlockRules", S.blockText)
    if not ok then return end
    S.blocksPushed = true
    local okRev, rev = call(sys, "BlockRulesRevision")
    S.blocksRev = (okRev and type(rev) == "number") and rev or nil
  end
  local kindOrder = {}
  for i, kind in ipairs(Api.BLOCK_KINDS) do kindOrder[kind] = i end
  local function blocked(owner, kind)
    if S.blockText == "" then return false end
    return S.blockMods[addonOf(owner)] == true or S.blockReqs[owner .. "|" .. kind] == true
  end
  local function noteSeen(owner, kind)
    local row = S.seen[owner]
    if row == nil then
      if S.seenCount >= 32 then S.seen, S.seenCount = {}, 0 end
      row = {}
      S.seen[owner] = row
      S.seenCount = S.seenCount + 1
    end
    row[kind] = host.clock()
  end
  local function gateBlocked(owner, kind)
    noteSeen(owner, kind)
    if blocked(owner, kind) then
      localRefusal(owner, Api.BLOCKED_WORDS)
      return true
    end
    if not S.blocksPushed then
      local sys = system()
      if sys then pushBlocks(sys) end
    end
    return false
  end

  local FILL = {
    perspectiveChanged = function(p)
      p.modeCode = p.a0
      p.mode = Api.MODE_WORDS[p.a0] or "first"
      p.previous = Api.MODE_WORDS[p.a1] or "first"
    end,
    overrideChanged = function(p)
      p.override = p.s0
      p.previous = Api.OVERRIDE_WORDS[p.a1] or "none"
    end,
    transitionStart = function(p)
      p.toThirdPerson = p.a0 == 1
      p.duration = p.a1
    end,
    transitionEnd = function(p)
      p.toThirdPerson = p.a0 == 1
    end,
    settingsChanged = function(p)
      p.revision = p.a0
    end,
    leaseLost = function(p)
      p.owner = p.s0
      p.scope = Api.SCOPE_WORDS[p.a0] or Api.SCOPE
      p.reason = Api.LOST_REASONS[p.a1] or "expired"
    end,
    workspotStart = function(p)
      p.term = p.s0
      p.class = p.s0
      p.tier = p.a1
    end,
    workspotEnd = function(p)
      p.term = p.s0
      p.class = p.s0
      p.peakTier = p.a1
      p.duration = p.a2
    end,
    conversationPartnerChanged = function(p)
      p.present = p.a0 == 1
      p.name = p.s0
      p.distance = p.a1
      p.yaw = p.a2
    end,
    framingChanged = function(p)
      p.inForce = p.a0 == 1
      p.owner = p.s0
    end,
    headLookChanged = function(p)
      p.sourceCode = p.a0
      p.source = Api.SOURCE_WORDS[p.a0] or "none"
      p.inForce = p.a1 == 1
      p.name = p.s0
    end,
    bodySlidersChanged = function(p)
      p.inForce = p.a0 == 1
      p.count = p.a1
      p.owner = p.s0
    end,
    spatialAudioChanged = function(p)
      p.inForce = p.a0 == 1
      p.modeCode = p.a1
      p.mode = Api.FRAME_WORDS[p.a1] or "camera"
      p.owner = p.s0
    end,
    groundLevelChanged = function(p)
      p.inForce = p.a0 == 1
      p.mm = p.a1
      p.owner = p.s0
    end,
  }

  local function dispatch(kind, seq, a0, a1, a2, a3, s0)
    local list = snapshots[kind]
    local n = #list
    if n == 0 then return end
    local p = payloads[kind]
    p.seq, p.a0, p.a1, p.a2, p.a3, p.s0 = seq, a0, a1, a2, a3, s0
    local fill = FILL[kind]
    if fill then fill(p) end
    for i = 1, n do
      local entry = list[i]
      if entry.live then
        local ok, err = pcall(entry.fn, p)
        if not ok then
          entry.throws = entry.throws + 1
          if entry.throws >= Api.LISTENER_THROWS and entry.live then
            entry.live = false
            if listeners[kind][entry.owner] == entry then listeners[kind][entry.owner] = nil end
            S.listenerCount = math.max(0, S.listenerCount - 1)
            rebuild(kind)
            localRefusal(entry.owner, "the listener for " .. kind .. " was dropped after " .. Api.LISTENER_THROWS
              .. " errors: " .. tostring(err))
          end
        end
      end
    end
  end

  local function emit(kind, a0, a1, a2, a3, s0)
    local seq = nil
    local sys = liveSystem()
    if sys then
      local ok, v = call(sys, "EmitEventIndex", Api.EVENT_INDEX[kind], a0, a1, a2, a3, s0)
      if ok and type(v) == "number" and v >= 0 then seq = v end
    end
    if not seq then seq = S.localSeq[kind] + 1 end
    S.localSeq[kind] = seq
    local last = S.lastPayload[kind]
    last.seq, last.a0, last.a1, last.a2, last.a3, last.s0 = seq, a0, a1, a2, a3, s0
    dispatch(kind, seq, a0, a1, a2, a3, s0)
    return seq
  end

  local function endHold(scope, owner)
    local list = S.holds[scope]
    if list ~= nil and list[owner] ~= nil then
      list[owner] = nil
      S.holdCount = S.holdCount - 1
    end
  end

  local function holdsClear()
    if S.holdCount == 0 then return end
    for _, list in pairs(S.holds) do
      for owner in pairs(list) do list[owner] = nil end
    end
    S.holdCount = 0
  end

  local function holdAfter(sys, scope, owner, life, hold, status)
    if status <= -2 then return end
    endHold(scope, owner)
    if hold == nil then return end
    if status == -1 then
      local ok, held = call(sys, "LeaseStatus", ownerName(owner), nameOf(scope))
      if not ok or held ~= -1 then return end
    elseif status ~= 2 and status ~= 1 then
      return
    end
    local now = S.leaseClock
    S.holds[scope][owner] = { life = life, untilAt = now + hold, nextAt = now + life * 0.5, coverAt = now + life }
    S.holdCount = S.holdCount + 1
  end

  local function lostHold(sys, scope, owner)
    local list = S.holds[scope]
    if list == nil or list[owner] == nil then return end
    local ok, status = call(sys, "LeaseStatus", ownerName(owner), nameOf(scope))
    if ok and (status == 2 or status == 1 or status == -1) then return end
    endHold(scope, owner)
  end

  local function holdStep()
    local now = S.leaseClock
    local sys, pushed = nil, false
    for scope, list in pairs(S.holds) do
      for owner, h in pairs(list) do
        if now >= h.untilAt then
          endHold(scope, owner)
        elseif now >= h.nextAt and h.coverAt < h.untilAt then
          if sys == nil then sys = liveSystem() end
          if sys then
            local ttl = math.min(h.life, h.untilAt - now)
            if ttl < Api.TTL_MIN then ttl = Api.TTL_MIN end
            touch()
            if not pushed then
              pushClock(sys)
              pushed = true
            end
            local ok, status = call(sys, "Renew", ownerName(owner), nameOf(scope), ttl)
            if ok and type(status) == "number" then
              if status == 2 or status == 1 or status == -1 then
                h.nextAt, h.coverAt = now + h.life * 0.5, now + ttl
              else
                endHold(scope, owner)
              end
            end
          end
        end
      end
    end
  end

  local function holdLeft(scope, owner)
    local list = S.holds[scope]
    local h = list and list[owner]
    if h == nil then return nil end
    return math.max(0, h.untilAt - S.leaseClock)
  end

  local function dispatchLost(sys, lost)
    local n = 0
    for _ in string.gmatch(lost, "[^;]+") do n = n + 1 end
    local ok, top = call(sys, "EventSeq", nameOf("leaseLost"))
    if not ok or type(top) ~= "number" then top = S.localSeq.leaseLost + n end
    local k = 0
    for row in string.gmatch(lost, "[^;]+") do
      k = k + 1
      local owner, reason, scope = string.match(row, "^([^=]*)=([^=]*)=(.*)$")
      if owner == nil then owner, reason = string.match(row, "^(.-)=(.*)$") end
      local code = 1
      for c, word in pairs(Api.LOST_REASONS) do
        if word == reason then code = c end
      end
      local where = Api.SCOPE_INDEX[scope or ""] or 0
      if S.holdCount > 0 then lostHold(sys, Api.SCOPE_WORDS[where], owner or "") end
      local seq = top - n + k
      S.localSeq.leaseLost = math.max(S.localSeq.leaseLost, seq)
      local last = S.lastPayload.leaseLost
      last.seq, last.a0, last.a1, last.a2, last.a3, last.s0 = seq, where, code, 0, 0, owner or ""
      dispatch("leaseLost", seq, where, code, 0, 0, owner or "")
    end
  end

  local push

  local function overrideCode(word)
    return Api.OVERRIDE_CODES[word] or 0
  end

  local function keepWallBits(vehicleHold)
    local ap = st.autoPerspective
    local w = 0
    if vehicleHold or (ap.latched and ap.latched.vehicle) then w = w + Api.WALL.vehicle end
    if ap.combatRealLive or ap.forceOpenState or ap.personalLinkState or ap.turretRipOff or ap.relicLive or ap.guitarLive or ap.montageLive then
      w = w + Api.WALL.combat
    end
    if st.takeoverFppHandoff then w = w + Api.WALL.takeover end
    if host.outsideBody() then w = w + Api.WALL.outsideBody end
    if host.mirror() then w = w + Api.WALL.mirror end
    if ap.photoMode then w = w + Api.WALL.photoMode end
    return w
  end

  local function firstWallBits()
    local ap = st.autoPerspective
    local w = 0
    if ap.latched and ap.latched.vehicle then w = w + Api.WALL.vehicle end
    if st.takeoverFppHandoff then w = w + Api.WALL.takeover end
    if host.outsideBody() then w = w + Api.WALL.outsideBody end
    if ap.photoMode then w = w + Api.WALL.photoMode end
    return w
  end

  local frontView = host.frontView or function() return false end
  local function framingWallBits(full)
    local ap = st.autoPerspective
    local w = 0
    if S.mode ~= 1 then w = w + Api.WALL.notThirdPerson end
    if (ap and ap.photoMode) or st.photoModeWasActive == true then w = w + Api.WALL.photoMode end
    if st.shoulderHeld == true then w = w + Api.WALL.shoulderHold end
    if frontView() then w = w + Api.WALL.frontView end
    if full then
      if ap and ap.latched and ap.latched.vehicle then w = w + Api.WALL.vehicle end
      if st.takeoverFppHandoff then w = w + Api.WALL.takeover end
      if host.outsideBody() == true then w = w + Api.WALL.outsideBody end
      if host.mirror() == true then w = w + Api.WALL.mirror end
    end
    return w
  end

  local moving = host.moving or function() return false end
  local idleStance = host.idleStance or function() return true end
  local function stanceWalled()
    local idle = st.headLookIdleGate
    if idle ~= nil then return idle == false end
    return idleStance(S.stance, S.mode ~= 1) ~= true
  end
  local function headWallBits(full)
    local ap = st.autoPerspective
    local w = 0
    if S.mode ~= 1 then w = w + Api.WALL.notThirdPerson end
    if ap and ap.override ~= nil and ap.override ~= "none" then w = w + Api.WALL.overrideStanding end
    if stanceWalled() then w = w + Api.WALL.stance end
    if st.movementActive == true or moving() == true then w = w + Api.WALL.moving end
    if S.vehicleHold or (ap and ap.latched and ap.latched.vehicle) then w = w + Api.WALL.vehicle end
    if full then
      if st.takeoverFppHandoff then w = w + Api.WALL.takeover end
      if host.outsideBody() == true then w = w + Api.WALL.outsideBody end
      if host.mirror() == true then w = w + Api.WALL.mirror end
      if (ap and ap.photoMode) or st.photoModeWasActive == true then w = w + Api.WALL.photoMode end
    end
    return w
  end

  local function bodyWallBits()
    local w = 0
    if st.enabled ~= true then w = w + Api.WALL.notThirdPerson end
    return w
  end
  local function audioWallBits()
    local w = 0
    if st.enabled ~= true then w = w + Api.WALL.notThirdPerson end
    return w
  end
  local function groundWallBits()
    local w = 0
    if S.mode ~= 1 then w = w + Api.WALL.notThirdPerson end
    if S.vehicleHold then w = w + Api.WALL.vehicle end
    return w
  end

  local function tierNow()
    local ap = st.autoPerspective
    if ap and ap.sceneTierFailSince == nil then return ap.sceneTier or 0 end
    return -1
  end

  local function liveTerm()
    local eps = S.eps
    if eps[1].active then return 1 end
    if eps[2].active then return 2 end
    if eps[3].active then return 3 end
    return 0
  end

  local function episodeEnd(term, clock)
    local ep = S.eps[term]
    if not ep.active then return end
    ep.active = false
    emit("workspotEnd", term, ep.peak, math.max(0, clock - ep.at), 0, Api.TERM_WORDS[term])
  end

  local function episodeStart(term, clock)
    local ep = S.eps[term]
    ep.active, ep.at = true, clock
    ep.tierStart = tierNow()
    ep.peak = ep.tierStart
    if S.session then
      local sys = liveSystem()
      if sys then push(sys) end
    end
    emit("workspotStart", term, ep.tierStart, 0, 0, Api.TERM_WORDS[term])
  end

  local function judge(allow, flags)
    local keep = allow and hasBit(flags, Api.FLAG.keep)
    local walls = keep and keepWallBits(false) or 0
    S.keep = keep and walls == 0 and not S.vehicleHold
    S.keepRead = keep and walls == 0
    S.first = allow and hasBit(flags, Api.FLAG.firstPerson) and firstWallBits() == 0
    S.firstInstant = S.first and hasBit(flags, Api.FLAG.instant)
  end

  local function rejudge()
    local allow = cfg.apiAccess == true
    if not allow then return end
    local sys = liveSystem()
    if not sys then return end
    local okWin, f = call(sys, "WinnerFlags")
    if okWin and type(f) == "number" then
      S.flags = f
      judge(allow, f)
    end
  end

  core.pollGovernor = function(ap, vehicleHold)
    local allow = cfg.apiAccess == true
    S.vehicleHold = vehicleHold and true or false
    local sys = nil
    if inUse() then
      S.pushNow = true
    end
    if not allow then
      S.flags = 0
    else
      sys = liveSystem()
      if sys then
        local read = inUse() or (ap.workspotState or 0) ~= 0 or liveTerm() ~= 0
        local okRev, rev = call(sys, "Revision")
        if okRev and type(rev) == "number" then
          if rev ~= S.lastRev then
            revisionMoved(sys, rev)
            read = true
          end
          if read then
            local okWin, f = call(sys, "WinnerFlags")
            if okWin and type(f) == "number" then S.flags = f end
          else
            S.flags = 0
          end
        end
      end
    end
    judge(allow, S.flags)
    return S.keep
  end

  core.keepMask = function(term, raw)
    if __itpShim and __itpShim.interactionMask(term) then
      local mask = S.masks[term]
      if mask then mask.up, mask.masked = false, false end
      return true
    end
    local m = S.masks[term]
    if not m then return false end
    local ap = st.autoPerspective
    local clock = (ap and ap.clock) or 0
    if not raw then
      if m.up then episodeEnd(term, clock) end
      m.up, m.masked = false, false
      return false
    end
    if not m.up then
      m.up = true
      episodeStart(term, clock)
      rejudge()
      m.masked = S.keep and st.enabled == true
    else
      local ep = S.eps[term]
      local tier = tierNow()
      if ep.active and tier > ep.peak then ep.peak = tier end
      if not S.keep then m.masked = false end
    end
    return m.masked
  end

  core.firstLive = function()
    return S.first
  end

  core.firstInstant = function()
    return S.firstInstant
  end

  core.overrule = function()
    S.first, S.firstInstant = false, false
    if hasBit(S.flags, Api.FLAG.firstPerson) then S.flags = 0 end
    S.pushNow = true
    local sys = liveSystem()
    if sys then call(sys, "UserOverrule") end
    return true
  end

  core.markSettings = function()
    S.settingsDirty = true
  end

  local function settingsSignature(text)
    return (string.gsub(text or "", "\n  lastPerspectiveTpp = %a+,", ""))
  end

  core.noteSettings = function(text)
    local sig = settingsSignature(text)
    if S.settingsSig == nil then
      S.settingsSig = sig
      return
    end
    if sig ~= S.settingsSig then
      S.settingsSig = sig
      S.settingsRev = S.settingsRev + 1
      S.pushNow = true
      emit("settingsChanged", S.settingsRev, 0, 0, 0, "")
    end
  end

  local function settingsBits()
    local ap, cam, body = cfg.autoPerspective, cfg.camera, cfg.bodySliders
    local bits = 0
    if cfg.headLook == true then bits = bits + 1 end
    if cfg.headToNpc == true then bits = bits + 2 end
    if body and body.enabled == true then bits = bits + 4 end
    if cam and cam.spatialAudio == true then bits = bits + 8 end
    if cam and cam.groundLevelEnabled == true then bits = bits + 16 end
    bits = bits + 32 + 64
    if not (ap and ap.alertTpp == true) then bits = bits + 256 end
    if not (ap and ap.sceneTpp == true) then bits = bits + 128 end
    if not (ap and (ap.interactionTpp == true or ap.elevatorTpp == true)) then bits = bits + 512 end
    if ap and ap.scannerFpp == true then bits = bits + 1024 end
    if cfg.apiAccess == true then bits = bits + 2048 end
    return bits
  end

  push = function(sys)
    local player = host.player()
    local a = S.anim
    if player then
      local detailed = host.psmInt(player, "LocomotionDetailed")
      S.stance = detailed
      a.locomotion = detailed or 0
      a.moving = host.moving(player) and true or false
    else
      S.stance = nil
      a.locomotion, a.moving = 0, false
    end
    a.move360 = st.move360Present == true
    a.stopFacing = (st.stopFacing and st.stopFacing.active) == true
    a.climbing = climbStates[a.locomotion] == true
    if st.playerIsMale == true then
      a.gender = 2
    elseif st.playerIsMale == false then
      a.gender = 1
    else
      a.gender = 0
    end
    local ap = st.autoPerspective
    local wants = (ap and ap.userWantsTpp) and true or false
    local fw = framingWallBits(true)
    local ok, rulesRev = call(sys, "PushState", S.mode, overrideCode(S.override), wants, a.locomotion, a.moving, a.move360,
      a.stopFacing, a.climbing, a.gender, S.settingsRev, settingsBits(), keepWallBits(false), firstWallBits(), liveTerm(), fw)
    if ok then S.pushedFWalls = fw end
    if ok and S.allow and S.blocksPushed and S.blocksRev ~= nil and type(rulesRev) == "number" and rulesRev ~= S.blocksRev then
      pushBlocks(sys)
      local okLost, lost = call(sys, "SweepExpired")
      if okLost and type(lost) == "string" and lost ~= "" then dispatchLost(sys, lost) end
    end
  end

  local NO_OUT = { distance = 0, height = 0, side = 0, fov = 0, applied = 0 }
  local function pushFraming(sys)
    local fo = st.framingOut or NO_OUT
    local fw = framingWallBits(true)
    local ok, rev = call(sys, "PushFraming", tonumber(fo.distance) or 0, tonumber(fo.height) or 0, tonumber(fo.side) or 0,
      tonumber(fo.fov) or 0, tonumber(st.collisionZoom) or 0, tonumber(st.orbitYaw) or 0, tonumber(st.orbitPitch) or 0, fw)
    if ok then S.pushedFWalls = fw end
    if ok and type(rev) == "number" then return rev end
    return nil
  end

  local function readFraming(sys)
    local ok, text = call(sys, "FramingWinner")
    if not ok or type(text) ~= "string" then text = "" end
    if text == S.frameText then return end
    S.frameText = text
    local owner, axes, d, h, side, fov, blend = nil, nil, nil, nil, nil, nil, nil
    if text ~= "" then
      axes, d, h, side, fov, blend, owner = string.match(text, "^([^|]*)|([^|]*)|([^|]*)|([^|]*)|([^|]*)|([^|]*)|(.*)$")
    end
    if owner == nil or owner == "" then
      S.framing = nil
      return
    end
    local f = S.frame
    f.owner, f.axes = owner, tonumber(axes) or 0
    f.distance, f.height, f.side = tonumber(d) or 0, tonumber(h) or 0, tonumber(side) or 0
    f.fov, f.blend = tonumber(fov) or 0, tonumber(blend) or Api.BLEND_DEFAULT
    S.framing = f
  end

  local function framingStep()
    local walls = framingWallBits(false)
    if walls ~= S.fWalls then
      S.fWalls = walls
      S.pushNow = true
    end
    local f = S.frame
    local live = S.framing ~= nil and walls == 0
    f.live = live
    if live then
      if S.fInForce and S.fOwner ~= f.owner then
        local was = S.fOwner
        S.fInForce, S.fOwner = false, ""
        emit("framingChanged", 0, 0, 0, 0, was)
      end
      if not S.fInForce then
        S.fInForce, S.fOwner = true, f.owner
        emit("framingChanged", 1, 0, 0, 0, f.owner)
      end
    elseif S.fInForce then
      local was = S.fOwner
      S.fInForce, S.fOwner = false, ""
      emit("framingChanged", 0, 0, 0, 0, was)
    end
  end

  local function noneName()
    local name = S.noneName
    if name == nil then
      name = host.cname("None")
      S.noneName = name
    end
    return name
  end

  local function setLook(owner, kind, x, y, z, hi, lo)
    local L = S.look
    L.owner, L.kind, L.x, L.y, L.z, L.hi, L.lo = owner, kind, x, y, z, hi, lo
    if kind ~= 0 then
      L.name = winnerName(owner)
    else
      L.name = noneName()
    end
  end

  local function readLook(sys)
    local ok, text = call(sys, "HeadLookWinner")
    if not ok or type(text) ~= "string" then text = "" end
    if text == S.lookText then return end
    S.lookText = text
    local kind, x, y, z, hi, lo, owner = nil, nil, nil, nil, nil, nil, nil
    if text ~= "" then
      kind, x, y, z, hi, lo, owner = string.match(text, "^([^|]*)|([^|]*)|([^|]*)|([^|]*)|([^|]*)|([^|]*)|(.*)$")
    end
    if owner == nil or owner == "" then
      setLook("", 0, 0, 0, 0, 0, 0)
      return
    end
    setLook(owner, tonumber(kind) or 0, tonumber(x) or 0, tonumber(y) or 0, tonumber(z) or 0, tonumber(hi) or 0,
      tonumber(lo) or 0)
  end

  local function headAim()
    local L = S.look
    local aim = L.aim
    if (aim == 0 or aim == -1) and L.aimOwner == L.owner then return aim end
    return 1
  end

  local function lookInForce()
    return S.look.kind ~= 0 and headWallBits(true) == 0 and headAim() == 1
  end

  local function lookRead(hl)
    local r = S.hl
    local seq = st.frameSeq
    if seq ~= nil and S.hlFrame == seq then return end
    S.hlFrame = seq
    local ok, text = false, nil
    if hl then
      local okF, fn = pcall(fieldOf, hl, "ApiLookRead")
      if okF and fn ~= nil then ok, text = call(hl, "ApiLookRead") end
    end
    local src, yaw, pitch, dist, name = nil, nil, nil, nil, nil
    if ok and type(text) == "string" then
      src, yaw, pitch, dist, name = string.match(text, "^([^|]*)|([^|]*)|([^|]*)|([^|]*)|(.*)$")
    end
    if src == nil then
      r.source, r.yaw, r.pitch, r.dist, r.name = 0, 0, 0, 0, ""
      return
    end
    r.source, r.yaw, r.pitch, r.dist, r.name = tonumber(src) or 0, tonumber(yaw) or 0, tonumber(pitch) or 0,
      tonumber(dist) or 0, name
  end

  local function pushHeadLook(sys)
    local r, L = S.hl, S.look
    local walls = headWallBits(true)
    local name, aim, owner = L.name, headAim(), L.owner
    if L.kind == 0 or name == nil then name, aim, owner = noneName(), 1, "" end
    local ok, rev = call(sys, "PushHeadLook", r.source, r.yaw, r.pitch, r.dist, walls, name, aim)
    if ok then S.pushedHWalls, S.pushedHAim, S.pushedHOwner = walls, aim, owner end
    if ok and type(rev) == "number" then return rev end
    return nil
  end

  local function headPushStale()
    local L = S.look
    local aim, owner = 1, ""
    if L.kind ~= 0 and L.name ~= nil then aim, owner = headAim(), L.owner end
    return headWallBits(true) ~= S.pushedHWalls or aim ~= S.pushedHAim or (aim < 1 and owner ~= S.pushedHOwner)
  end

  local function pushedClear()
    S.pushedFWalls, S.pushedHWalls, S.pushedHAim, S.pushedHOwner = nil, nil, nil, nil
    S.pushedBW, S.pushedAW, S.pushedGW = nil, nil, nil
  end

  local function headEdge()
    local r, L = S.hl, S.look
    local owner = ""
    if L.kind ~= 0 then owner = L.owner end
    if r.source ~= S.hlSource or owner ~= S.hlOwner then
      S.hlSource, S.hlOwner = r.source, owner
      local s0 = owner
      if s0 == "" and r.source == 3 then s0 = r.name end
      emit("headLookChanged", r.source, lookInForce() and 1 or 0, 0, 0, s0)
    end
  end

  local function headReset(heard)
    setLook("", 0, 0, 0, 0, 0, 0)
    S.lookRev, S.lookText, S.lookDirty = nil, "", false
    local r = S.hl
    r.source, r.yaw, r.pitch, r.dist, r.name = 0, 0, 0, 0, ""
    S.hlFrame = nil
    if heard then headEdge() end
  end

  local function partnerStep()
    local present, name, dist, yaw = false, "", 0, 0
    if cfg.headToNpc == true then
      local hl = headLookSystem()
      if hl then
        local ok, text = call(hl, "ApiPartnerRead")
        if ok and type(text) == "string" and text ~= "" then
          local d, y, n = string.match(text, "^([^|]*)|([^|]*)|(.*)$")
          if n ~= nil then
            present, name, dist, yaw = true, n, tonumber(d) or 0, tonumber(y) or 0
          end
        end
      end
    end
    if present ~= S.partner or name ~= S.partnerName then
      S.partner, S.partnerName = present, name
      emit("conversationPartnerChanged", present and 1 or 0, dist, yaw, 0, name)
    end
  end

  local function pushLevers(sys)
    local bw, aw, gw = bodyWallBits(), audioWallBits(), groundWallBits()
    local A, G = st.spatialAudio, st.groundLevel
    local ok, rev = call(sys, "PushLevers", tonumber(A and A.facingYaw) or 0, tonumber(G and G.mmInForce) or 0, bw, aw, gw)
    if ok then S.pushedBW, S.pushedAW, S.pushedGW = bw, aw, gw end
    if ok and type(rev) == "number" then return rev end
    return nil
  end

  local function leverWallsMoved()
    return bodyWallBits() ~= S.pushedBW or audioWallBits() ~= S.pushedAW or groundWallBits() ~= S.pushedGW
  end

  local function leverPushStale(scope)
    if scope == Api.BODY_SCOPE then return bodyWallBits() ~= S.pushedBW end
    if scope == Api.AUDIO_SCOPE then return audioWallBits() ~= S.pushedAW end
    return groundWallBits() ~= S.pushedGW
  end

  local function leversOn()
    S.leversOn = S.body.owner ~= "" or S.audio.owner ~= "" or S.ground.owner ~= "" or S.bIn or S.aIn or S.gIn
  end

  local function setBody(owner, count)
    local B = S.body
    local offs = B.offsets
    for k in pairs(offs) do offs[k] = 0 end
    B.owner, B.count = owner, count
  end

  local function readLevers(sys)
    local ok, text = call(sys, "BodyOffsetWinner")
    if not ok or type(text) ~= "string" then text = "" end
    if text ~= S.bodyText then
      S.bodyText = text
      local list, owner = nil, nil
      if text ~= "" then list, owner = string.match(text, "^([^|]*)|(.*)$") end
      if owner == nil or owner == "" then
        setBody("", 0)
      else
        setBody(owner, 0)
        local B = S.body
        for idx, val in string.gmatch(list, "(%-?%d+):([^,]+)") do
          local s = sliders[(tonumber(idx) or -1) + 1]
          if s then
            B.offsets[s.key] = tonumber(val) or 0
            B.count = B.count + 1
          end
        end
      end
    end
    local okA, textA = call(sys, "AudioFrameWinner")
    if not okA or type(textA) ~= "string" then textA = "" end
    if textA ~= S.audioText then
      S.audioText = textA
      local A = S.audio
      local mode, x, y, z, owner = nil, nil, nil, nil, nil
      if textA ~= "" then mode, x, y, z, owner = string.match(textA, "^([^|]*)|([^|]*)|([^|]*)|([^|]*)|(.*)$") end
      if owner == nil or owner == "" then
        A.owner, A.mode, A.x, A.y, A.z = "", 0, 0, 0, 0
      else
        A.owner, A.mode, A.x, A.y, A.z = owner, tonumber(mode) or 0, tonumber(x) or 0, tonumber(y) or 0, tonumber(z) or 0
      end
    end
    local okG, textG = call(sys, "GroundOffsetWinner")
    if not okG or type(textG) ~= "string" then textG = "" end
    if textG ~= S.groundText then
      S.groundText = textG
      local G = S.ground
      local mm, owner = nil, nil
      if textG ~= "" then mm, owner = string.match(textG, "^([^|]*)|(.*)$") end
      if owner == nil or owner == "" then
        G.owner, G.mm = "", 0
      else
        G.owner, G.mm = owner, tonumber(mm) or 0
      end
    end
    leversOn()
  end

  local function leverEdge(kind, live, owner, a1, inKey, ownerKey)
    if live then
      if S[inKey] and S[ownerKey] ~= owner then
        local was = S[ownerKey]
        S[inKey], S[ownerKey] = false, ""
        emit(kind, 0, 0, 0, 0, was)
      end
      if not S[inKey] then
        S[inKey], S[ownerKey] = true, owner
        emit(kind, 1, a1, 0, 0, owner)
      end
    elseif S[inKey] then
      local was = S[ownerKey]
      S[inKey], S[ownerKey] = false, ""
      emit(kind, 0, 0, 0, 0, was)
    end
  end

  local function leverStep()
    local bw, aw, gw = bodyWallBits(), audioWallBits(), groundWallBits()
    if bw ~= S.bWalls or aw ~= S.aWalls or gw ~= S.gWalls then
      S.bWalls, S.aWalls, S.gWalls = bw, aw, gw
      S.pushNow = true
    end
    local B, A, G = S.body, S.audio, S.ground
    B.live = B.owner ~= "" and bw == 0
    A.live = A.owner ~= "" and aw == 0
    G.live = G.owner ~= "" and gw == 0
    leverEdge("bodySlidersChanged", B.live, B.owner, B.count, "bIn", "bOwner")
    leverEdge("spatialAudioChanged", A.live, A.owner, A.mode, "aIn", "aOwner")
    leverEdge("groundLevelChanged", G.live, G.owner, G.mm, "gIn", "gOwner")
    leversOn()
  end

  local function leverAnswered(scope, owner, status)
    local seen = S.leverAnswers[scope]
    if seen[owner] == status then return false end
    if seen[owner] == nil then
      S.leverAnswerCount = S.leverAnswerCount + 1
      if S.leverAnswerCount > 32 then
        for _, list in pairs(S.leverAnswers) do
          for k in pairs(list) do list[k] = nil end
        end
        S.leverAnswerCount = 1
      end
    end
    seen[owner] = status
    return true
  end

  local function leverReset(heard)
    for _, list in pairs(S.leverAnswers) do
      for k in pairs(list) do list[k] = nil end
    end
    S.leverAnswerCount = 0
    setBody("", 0)
    local A, G = S.audio, S.ground
    A.owner, A.mode, A.x, A.y, A.z = "", 0, 0, 0, 0
    G.owner, G.mm = "", 0
    S.bodyText, S.audioText, S.groundText, S.leverRev, S.leverDirty = "", "", "", nil, false
    if heard then
      leverStep()
    else
      S.body.live, A.live, G.live = false, false, false
      leversOn()
    end
  end

  core.tick = function(delta)
    if S.look.name == nil then S.look.name = noneName() end
    local demand = cfg.apiAccess == true or cfg.headToNpc == true
    local raw = math.max(delta or 0, 0)
    S.rawClock = S.rawClock + raw
    local d = math.min(raw, Api.HITCH_SECONDS)
    if d > 0 and (not demand or not paused()) then S.leaseClock = S.leaseClock + d end
    local tr = st.cameraTransition
    if tr ~= S.transitionRef then
      if S.transitionRef ~= nil then emit("transitionEnd", S.transitionDir, 0, 0, 0, "") end
      if tr ~= nil then
        S.transitionDir = (tr.kind == "exit") and 0 or 1
        emit("transitionStart", S.transitionDir, tonumber(tr.duration) or 0, 0, 0, "")
      end
      S.transitionRef = tr
    end
    local mode = tr and 2 or (st.enabled and 1 or 0)
    if mode ~= S.mode then
      local previous = S.mode
      S.mode = mode
      S.pushNow = true
      emit("perspectiveChanged", mode, previous, 0, 0, "")
    end
    local word = host.overrideWord()
    if word ~= S.override then
      local previous = S.override
      S.override = word
      S.pushNow = true
      emit("overrideChanged", overrideCode(word), overrideCode(previous), 0, 0, word)
    end
    local live = S.session
    if st.sessionGapActive then
      live = false
    elseif not live and host.player() ~= nil then
      live = true
    end
    if live ~= S.session then
      S.session = live
      S.pushNow = true
      if drop then drop(false) end
      holdsClear()
      pushedClear()
      if live then
        S.lastRev = nil
        S.blocksPushed = false
        S.flags = 0
        local startSys = liveSystem()
        if startSys then
          pushClock(startSys)
          push(startSys)
          pushLevers(startSys)
          call(startSys, "DropAll", 2)
          local okLost, lost = call(startSys, "SweepExpired")
          if okLost and type(lost) == "string" and lost ~= "" then dispatchLost(startSys, lost) end
        end
        S.framing, S.framingRev, S.frameText = nil, nil, ""
        headReset(false)
        leverReset(false)
        emit("sessionStart", 0, 0, 0, 0, "")
      else
        S.ending = true
        local clock = st.autoPerspective and st.autoPerspective.clock or 0
        for term = 1, 3 do
          episodeEnd(term, clock)
          S.masks[term].up, S.masks[term].masked = false, false
        end
        local endSys = liveSystem()
        if endSys then
          call(endSys, "DropAll", 2)
          local okLost, lost = call(endSys, "SweepExpired")
          if okLost and type(lost) == "string" and lost ~= "" then dispatchLost(endSys, lost) end
        end
        S.keep, S.keepRead, S.first, S.firstInstant = false, false, false, false
        S.flags = 0
        S.framing, S.framingRev, S.frameText = nil, nil, ""
        if S.fInForce then framingStep() end
        headReset(true)
        leverReset(true)
        emit("sessionEnd", 0, 0, 0, 0, "")
        S.ending, S.sysHeld, S.hlHeld = false, nil, nil
      end
    end
    if S.holdCount > 0 and S.session and cfg.apiAccess == true then holdStep() end
    S.beat = S.beat + (delta or 0)
    S.clockBeat = S.clockBeat + raw
    local clockDue = S.clockBeat >= Api.CLOCK_SECONDS
    if clockDue then
      S.clockBeat = S.clockBeat - Api.CLOCK_SECONDS
      if S.clockBeat >= Api.CLOCK_SECONDS then S.clockBeat = 0 end
    end
    if S.framingDirty then
      S.framingDirty = false
      if S.session and S.allow then
        local dirtySys = liveSystem()
        if dirtySys then readFraming(dirtySys) end
      end
    end
    if S.framing ~= nil or S.fInForce then framingStep() end
    if S.lookDirty then
      S.lookDirty = false
      if S.session and S.allow then
        local lookSys = liveSystem()
        if lookSys then readLook(lookSys) end
      end
    end
    if S.look.kind ~= 0 then
      local hw = headWallBits(false)
      if hw ~= S.hWalls then
        S.hWalls = hw
        S.pushNow = true
      end
    end
    if S.leverDirty then
      S.leverDirty = false
      if S.session and S.allow then
        local leverSys = liveSystem()
        if leverSys then readLevers(leverSys) end
      end
    end
    if S.leversOn then leverStep() end
    local using = inUse()
    local allow = cfg.apiAccess == true
    local cadence = using and Api.BEAT_SECONDS or Api.IDLE_SECONDS
    if S.beat < cadence and not S.pushNow and allow == S.allow then
      if clockDue and S.session and demand then
        local clockSys = liveSystem()
        if clockSys then pushClock(clockSys) end
      end
      return
    end
    S.beat, S.pushNow = 0, false
    local sys = liveSystem()
    if sys and not S.blocksPushed then pushBlocks(sys) end
    if sys then pushClock(sys) end
    if allow ~= S.allow then
      S.allow = allow
      if not allow then
        S.keep, S.keepRead, S.first, S.firstInstant = false, false, false, false
        S.flags = 0
        S.framing, S.framingRev, S.frameText = nil, nil, ""
        setLook("", 0, 0, 0, 0, 0, 0)
        S.lookRev, S.lookText = nil, ""
        leverReset(false)
        holdsClear()
        pushedClear()
        if sys then call(sys, "DropAll", 4) end
      end
    end
    if sys then
      local ok, lost = call(sys, "SweepExpired")
      if ok and type(lost) == "string" and lost ~= "" then dispatchLost(sys, lost) end
      local okRev, rev = call(sys, "Revision")
      if okRev and type(rev) == "number" and rev ~= S.lastRev then revisionMoved(sys, rev) end
    end
    if S.settingsDirty then
      S.settingsDirty = false
      local okText, text = pcall(host.settingsText)
      if okText and type(text) == "string" then core.noteSettings(text) end
    end
    if S.session and host.player() ~= nil then
      partnerStep()
      if sys then
        push(sys)
        local camRev = pushFraming(sys)
        if allow and camRev ~= nil and camRev ~= S.framingRev then
          S.framingRev = camRev
          readFraming(sys)
        end
        if S.framing ~= nil or S.fInForce then framingStep() end
        if S.mode == 1 or S.hl.source ~= 0 then lookRead(headLookSystem()) end
        local lookRev = pushHeadLook(sys)
        if allow and lookRev ~= nil and lookRev ~= S.lookRev then
          S.lookRev = lookRev
          readLook(sys)
        end
        headEdge()
        local leverRev = pushLevers(sys)
        if allow and leverRev ~= nil and leverRev ~= S.leverRev then
          S.leverRev = leverRev
          readLevers(sys)
        end
        if S.leversOn then leverStep() end
      end
    end
  end

  core.leaseLines = function()
    local now = host.clock()
    if S.rowsAt ~= nil and (now - S.rowsAt) >= 0 and (now - S.rowsAt) < Api.ROWS_SECONDS then return S.rows end
    S.rowsAt = now
    local rows = S.rows
    for i = #rows, 1, -1 do rows[i] = nil end
    local sys = liveSystem()
    if not sys then return rows end
    local ok, text = call(sys, "DescribeLeases")
    if not ok or type(text) ~= "string" then return rows end
    for row in string.gmatch(text, "[^;]+") do
      local owner, _scope, kind, prio, left, status = string.match(row, "^([^,]*),([^,]*),([^,]*),([^,]*),([^,]*),([^,]*)$")
      if owner then
        local word = (status == "2" and "in force")
          or (status == "1" and (kind == "lookAt" and "outranked, or outside V's view" or "outranked by another add-on"))
          or (status == "-1" and "waiting (blocked right now)") or "held"
        local what = Api.LEASE_WORDS[kind] or "keep third person"
        rows[#rows + 1] = string.format("%s - %s - priority %s - %s s - %s", owner, what, prio, left, word)
      end
    end
    return rows
  end

  core.setBlocks = function(rules)
    local mods, reqs, parts = {}, {}, {}
    if type(rules) == "table" then
      for _, rule in ipairs(rules) do
        if type(rule) == "string" and rule ~= "" then
          if string.find(rule, "|", 1, true) then reqs[rule] = true else mods[rule] = true end
          parts[#parts + 1] = rule
        end
      end
    end
    S.blockMods, S.blockReqs = mods, reqs
    local ruleText = ""
    if #parts > 0 then ruleText = ";" .. table.concat(parts, ";") .. ";" end
    if ruleText ~= S.blockText or not S.blocksPushed then
      S.blockText = ruleText
      S.blocksPushed = false
      S.pushNow = true
    end
    S.groupsAt = nil
  end

  core.requestGroups = function()
    local now = host.clock()
    if S.groupsAt ~= nil and (now - S.groupsAt) >= 0 and (now - S.groupsAt) < Api.ROWS_SECONDS then return S.groups end
    S.groupsAt = now
    local byAddon = {}
    local function note(owner, kind)
      local addon = addonOf(owner)
      local g = byAddon[addon]
      if g == nil then
        g = { addon = addon, blocked = S.blockMods[addon] == true, rows = {}, seenRow = {} }
        byAddon[addon] = g
      end
      local rule = owner .. "|" .. kind
      if not g.seenRow[rule] then
        g.seenRow[rule] = true
        g.rows[#g.rows + 1] = { owner = owner, kind = kind, rule = rule, blocked = S.blockReqs[rule] == true,
                                words = Api.LEASE_WORDS[kind] or kind }
      end
    end
    for owner, kinds in pairs(S.seen) do
      for kind in pairs(kinds) do note(owner, kind) end
    end
    for rule in pairs(S.blockReqs) do
      local owner, kind = string.match(rule, "^([^|]+)|([^|]+)$")
      if owner then note(owner, kind) end
    end
    for addon in pairs(S.blockMods) do
      if byAddon[addon] == nil then byAddon[addon] = { addon = addon, blocked = true, rows = {}, seenRow = {} } end
    end
    local sys = liveSystem()
    if sys then
      local ok, text = call(sys, "DescribeLeases")
      if ok and type(text) == "string" then
        for row in string.gmatch(text, "[^;]+") do
          local owner, _scope, kind = string.match(row, "^([^,]*),([^,]*),([^,]*),")
          if owner and owner ~= "" and kind and kind ~= "" then note(owner, kind) end
        end
      end
    end
    local groups = {}
    for _, g in pairs(byAddon) do
      g.seenRow = nil
      table.sort(g.rows, function(a, b)
        if a.owner ~= b.owner then return a.owner < b.owner end
        return (kindOrder[a.kind] or 99) < (kindOrder[b.kind] or 99)
      end)
      groups[#groups + 1] = g
    end
    table.sort(groups, function(a, b) return a.addon < b.addon end)
    S.groups = groups
    return groups
  end

  local perspective = {}
  perspective.get = function()
    local ap = st.autoPerspective
    return {
      mode = Api.MODE_WORDS[S.mode], modeCode = S.mode, transitioning = S.mode == 2, override = S.override,
      userWantsThirdPerson = (ap and ap.userWantsTpp) and true or false, keepInForce = S.keepRead,
      firstPersonInForce = S.first, workspot = Api.TERM_WORDS[liveTerm()],
    }
  end
  local function badSlot(owner, words)
    if validOwner(owner) then localRefusal(owner, words) end
    return Api.STATUS.badArguments
  end
  local function badOptions(owner, options)
    local hold, why = holdOf(options)
    if hold == false then
      localRefusal(owner, why)
      return true, nil
    end
    return false, hold
  end
  perspective.keepThirdPerson = function(owner, priority, ttl, options)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "keep") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "KeepThirdPerson", ownerName(owner), priority, life)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.SCOPE, owner, life, hold, status)
    return status
  end
  perspective.goFirstPerson = function(owner, priority, ttl, instant, options)
    local life = resolveTtl(ttl)
    if instant ~= nil and type(instant) ~= "boolean" then return badSlot(owner, Api.INSTANT_WORDS) end
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "firstPerson") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "GoFirstPerson", ownerName(owner), priority, life, instant == true)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.SCOPE, owner, life, hold, status)
    return status
  end
  perspective.renew = function(owner, ttl)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or life == nil then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(Api.SCOPE, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Renew", ownerName(owner), nameOf(Api.SCOPE), life)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  perspective.release = function(owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(Api.SCOPE, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Release", ownerName(owner), nameOf(Api.SCOPE))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  perspective.status = function(owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    local ok, status = call(sys, "LeaseStatus", ownerName(owner), nameOf(Api.SCOPE))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  local sceneState = host.sceneState
  local function sceneValue(kind, v)
    if kind == "n" then return finite(v) and v or 0 end
    if kind == "b" then return v == true end
    if kind == "s" then return type(v) == "string" and v or "" end
    if kind == "w" then return (type(v) == "string" and v ~= "") and v or "none" end
    if kind == "a" then return finite(v) and v or -1 end
    if kind == "d" then
      local t = type(v) == "table" and v or {}
      return { restore = t.restore == true, pop = t.pop == true }
    end
    if kind == "c" then
      local t = type(v) == "table" and v or {}
      return { site = (type(t.site) == "string" and t.site ~= "") and t.site or "none", ago = finite(t.ago) and t.ago or -1 }
    end
    if kind == "t" then
      local t = type(v) == "table" and v or {}
      return { kind = type(t.kind) == "string" and t.kind or "none", elapsed = finite(t.elapsed) and t.elapsed or 0,
               duration = finite(t.duration) and t.duration or 0 }
    end
    local t = type(v) == "table" and v or {}
    return { pending = t.pending == true, sinceRebind = finite(t.sinceRebind) and t.sinceRebind or -1 }
  end
  perspective.scene = function()
    if not S.session or type(sceneState) ~= "function" then return {} end
    local ok, raw = pcall(sceneState)
    if not ok or type(raw) ~= "table" then return {} end
    local out = {}
    for _, key in ipairs(Api.SCENE_FIELDS) do out[key] = sceneValue(Api.SCENE_KINDS[key], raw[key]) end
    return out
  end

  local function framingAxes(t)
    if type(t) ~= "table" then return nil, "bad framing (a table: { distance, height, side, fov, blend })" end
    local axes = 0
    for k, v in pairs(t) do
      local bit = Api.FRAMING_KEYS[k]
      if bit == nil then return nil, "bad framing key " .. tostring(k) .. " (distance, height, side, fov, blend)" end
      if type(v) ~= "number" or v ~= v or v == math.huge or v == -math.huge then
        return nil, "bad framing value for " .. tostring(k) .. " (a finite number)"
      end
      axes = axes + bit
    end
    return axes
  end

  local NO_EASE = { blend = 0 }
  local camera = {}
  camera.get = function()
    local fo = st.framingOut or NO_OUT
    local af = st.apiFraming or NO_EASE
    local cam = cfg.tppCamera or NO_OUT
    local f = S.framing
    local axes = f and f.axes or 0
    local walls = framingWallBits(true)
    return {
      base = { distance = math.abs(tonumber(cam.y) or -2.40), height = tonumber(cam.z) or 0, side = tonumber(cam.x) or 0,
               fov = tonumber(cfg.fov) or 0 },
      framing = { owner = f and f.owner or "", inForce = f ~= nil and walls == 0, blend = tonumber(af.blend) or 0,
                  blendTime = f and f.blend or nil,
                  distance = (f and hasBit(axes, Api.AXIS.distance)) and f.distance or nil,
                  height = (f and hasBit(axes, Api.AXIS.height)) and f.height or nil,
                  side = (f and hasBit(axes, Api.AXIS.side)) and f.side or nil,
                  fov = (f and hasBit(axes, Api.AXIS.fov)) and f.fov or nil },
      effective = { distance = tonumber(fo.distance) or 0, height = tonumber(fo.height) or 0, side = tonumber(fo.side) or 0,
                    fov = tonumber(fo.fov) or 0 },
      cleared = tonumber(st.collisionClearedLen), applied = tonumber(fo.applied) or 0,
      pull = tonumber(st.collisionZoom) or 0,
      orbit = { yaw = tonumber(st.orbitYaw) or 0, pitch = tonumber(st.orbitPitch) or 0 },
      shoulderHeld = st.shoulderHeld == true, frontView = frontView() == true, walls = walls,
      thirdPerson = S.mode == 1,
    }
  end
  camera.requestFraming = function(owner, priority, framing, ttl, options)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    local axes, why = framingAxes(framing)
    if axes == nil then
      localRefusal(owner, why)
      return Api.STATUS.badArguments
    end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "framing") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    if S.session and framingWallBits(true) ~= S.pushedFWalls then push(sys) end
    local ok, status = call(sys, "RequestFraming", ownerName(owner), priority, life, axes, framing.distance or 0,
      framing.height or 0, framing.side or 0, framing.fov or 0, framing.blend or 0)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.CAMERA_SCOPE, owner, life, hold, status)
    if status == 2 then
      local f = S.frame
      f.owner, f.axes = owner, axes
      f.distance, f.height, f.side = framing.distance or 0, framing.height or 0, framing.side or 0
      f.fov = framing.fov or 0
      f.blend = (framing.blend == nil or framing.blend == 0) and Api.BLEND_DEFAULT or framing.blend
      S.framing, S.frameText = f, nil
    elseif status >= -1 then
      S.framingDirty = true
    end
    return status
  end
  camera.renew = function(owner, ttl)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or life == nil then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(Api.CAMERA_SCOPE, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Renew", ownerName(owner), nameOf(Api.CAMERA_SCOPE), life)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  camera.release = function(owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(Api.CAMERA_SCOPE, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Release", ownerName(owner), nameOf(Api.CAMERA_SCOPE))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    S.framingDirty = true
    return status
  end
  camera.status = function(owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    if S.session and framingWallBits(true) ~= S.pushedFWalls then pushFraming(sys) end
    local ok, status = call(sys, "LeaseStatus", ownerName(owner), nameOf(Api.CAMERA_SCOPE))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end

  local function lookTarget(t)
    local tt = type(t)
    if tt ~= "table" and tt ~= "userdata" then return nil, "bad target (a table: { x, y, z } or { entity })" end
    if tt == "table" then
      for k in pairs(t) do
        if Api.TARGET_KEYS[k] == nil then return nil, "bad target key " .. tostring(k) .. " (x, y, z or entity)" end
      end
    end
    local okE, entity = pcall(fieldOf, t, "entity")
    if not okE then entity = nil end
    local okX, x = pcall(fieldOf, t, "x")
    local okY, y = pcall(fieldOf, t, "y")
    local okZ, z = pcall(fieldOf, t, "z")
    if not okX then x = nil end
    if not okY then y = nil end
    if not okZ then z = nil end
    if entity ~= nil then
      if x ~= nil or y ~= nil or z ~= nil then return nil, "bad target (a point or an entity, not both)" end
      local okH, h = pcall(fieldOf, entity, "hash")
      local th = type(h)
      if not okH or (th ~= "number" and th ~= "cdata") then
        return nil, "bad entity (an EntityID: the entity's GetEntityID())"
      end
      local okS, hi, lo = pcall(splitHash, h)
      if not okS or type(hi) ~= "number" or type(lo) ~= "number" then
        return nil, "bad entity (an EntityID: the entity's GetEntityID())"
      end
      return 2, 0, 0, 0, hi, lo
    end
    if not finite(x) or not finite(y) or not finite(z) then
      return nil, "bad point (x, y and z: finite numbers in the game's world frame)"
    end
    return 1, x, y, z, 0, 0
  end

  local headLook = {}
  headLook.get = function()
    lookRead(headLookSystem())
    local r, L = S.hl, S.look
    local walls = headWallBits(true)
    local held = L.kind ~= 0
    local aim = headAim()
    local inForce = held and walls == 0 and aim == 1
    local reason = ""
    if held and not inForce then
      if walls ~= 0 then
        reason = "a wall stands"
      elseif aim == 0 then
        reason = "outside the front cone"
      else
        reason = "the target entity is not found"
      end
    end
    return { engaged = st.headLookActive == true and st.headGateOn == true, source = Api.SOURCE_WORDS[r.source] or "none",
             sourceCode = r.source, yaw = r.yaw, pitch = r.pitch, distance = r.dist, name = r.name,
             owner = held and L.owner or "", inForce = inForce, reason = reason, walls = walls, thirdPerson = S.mode == 1 }
  end
  headLook.lookAt = function(owner, priority, target, ttl, options)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    local kind, x, y, z, hi, lo = lookTarget(target)
    if kind == nil then
      localRefusal(owner, x)
      return Api.STATUS.badArguments
    end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "lookAt") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    if S.session then
      if st.headLookIdleGate == nil then
        local player = host.player()
        if player then S.stance = host.psmInt(player, "LocomotionDetailed") else S.stance = nil end
      end
      pushHeadLook(sys)
    end
    local ok, status = call(sys, "RequestLookAt", ownerName(owner), priority, life, kind, x, y, z, hi, lo)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.HEAD_SCOPE, owner, life, hold, status)
    if status == 2 then
      setLook(owner, kind, x, y, z, hi, lo)
      S.lookText = nil
    elseif status >= -1 then
      S.lookDirty = true
    end
    return status
  end
  headLook.renew = function(owner, ttl)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or life == nil then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(Api.HEAD_SCOPE, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Renew", ownerName(owner), nameOf(Api.HEAD_SCOPE), life)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  headLook.release = function(owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(Api.HEAD_SCOPE, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Release", ownerName(owner), nameOf(Api.HEAD_SCOPE))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    S.lookDirty = true
    return status
  end
  headLook.status = function(owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    if S.session and headPushStale() then pushHeadLook(sys) end
    local ok, status = call(sys, "LeaseStatus", ownerName(owner), nameOf(Api.HEAD_SCOPE))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end

  local function leverRenew(scope, owner, ttl)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or life == nil then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(scope, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Renew", ownerName(owner), nameOf(scope), life)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  local function leverRelease(scope, owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    endHold(scope, owner)
    local sys = system()
    if not sys then return unreachable(owner) end
    reached(owner)
    pushClock(sys)
    local ok, status = call(sys, "Release", ownerName(owner), nameOf(scope))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    S.leverAnswers[scope][owner] = nil
    S.leverDirty = true
    return status
  end
  local function leverStatus(scope, owner)
    if not validOwner(owner) then return Api.STATUS.badArguments end
    if capped(owner) then return Api.STATUS.full end
    local sys = system()
    if not sys then return unreachable(owner) end
    if S.session and leverPushStale(scope) then pushLevers(sys) end
    local ok, status = call(sys, "LeaseStatus", ownerName(owner), nameOf(scope))
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    return status
  end
  local function leverSystem(owner)
    local sys = system()
    if not sys then return nil end
    reached(owner)
    pushClock(sys)
    if S.session and leverWallsMoved() then pushLevers(sys) end
    return sys
  end

  local function bodyPairs(t)
    if type(t) ~= "table" then return nil, "bad offsets (a table: { neck_length = 1.5, ... })" end
    local n = 0
    for k, v in pairs(t) do
      if sliderIndex[k] == nil then
        return nil, "bad slider " .. tostring(k) .. " (a body slider's name, as neck_length)"
      end
      if not finite(v) then return nil, "bad offset for " .. tostring(k) .. " (a finite number)" end
      local limit = sliderLimit[k]
      if v < -limit or v > limit then
        return nil, string.format("bad offset for %s (within twice the slider's range: -%g to %g)", k, limit, limit)
      end
      n = n + 1
    end
    if n < 1 or n > Api.BODY_PAIRS then return nil, "bad offsets (one to eight sliders a lease)" end
    local P = S.pairs
    for i = 1, 16, 2 do P[i], P[i + 1] = -1, 0 end
    local at = 1
    for i, s in ipairs(sliders) do
      local v = t[s.key]
      if v ~= nil then
        P[at], P[at + 1] = i - 1, v
        at = at + 2
      end
    end
    return n
  end

  local bodySliders = {}
  bodySliders.get = function()
    local body = cfg.bodySliders
    local B = st.bodySliders
    local applied = (B and B.values) or {}
    local values = {}
    for _, s in ipairs(sliders) do values[s.key] = tonumber(applied[s.key]) or 0 end
    local walls = bodyWallBits()
    local held = S.body.owner ~= ""
    local gender = B and B.gender
    if gender ~= "male" and gender ~= "female" then gender = "unknown" end
    local on = (body and body.enabled == true) or false
    return { enabled = on, userEnabled = on, gender = gender, values = values,
             owner = S.body.owner, inForce = held and walls == 0, walls = walls }
  end
  bodySliders.offset = function(owner, priority, offsets, ttl, options)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    local count, why = bodyPairs(offsets)
    if count == nil then
      localRefusal(owner, why)
      return Api.STATUS.badArguments
    end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "bodyOffset") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = leverSystem(owner)
    if not sys then return unreachable(owner) end
    local P = S.pairs
    local keysA = packKeys(P[1], P[3], P[5], P[7])
    local keysB = packKeys(P[9], P[11], P[13], P[15])
    local ok, status = call(sys, "RequestBodyOffset", ownerName(owner), priority, life, count, keysA, keysB, P[2], P[4],
      P[6], P[8], P[10], P[12], P[14], P[16])
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.BODY_SCOPE, owner, life, hold, status)
    if status == 2 then
      setBody(owner, count)
      local offs = S.body.offsets
      for i = 1, 2 * count, 2 do
        local s = sliders[P[i] + 1]
        if s then offs[s.key] = P[i + 1] end
      end
      S.bodyText = nil
      leversOn()
    end
    if leverAnswered(Api.BODY_SCOPE, owner, status) and status >= -1 and status ~= 2 then S.leverDirty = true end
    return status
  end
  bodySliders.renew = function(owner, ttl) return leverRenew(Api.BODY_SCOPE, owner, ttl) end
  bodySliders.release = function(owner) return leverRelease(Api.BODY_SCOPE, owner) end
  bodySliders.status = function(owner) return leverStatus(Api.BODY_SCOPE, owner) end

  local function frameOf(t)
    if type(t) ~= "table" then return nil, "bad frame (a table: { heading = true }, { yaw = degrees } or { x, y, z })" end
    for k in pairs(t) do
      if Api.FRAME_KEYS[k] == nil then return nil, "bad frame key " .. tostring(k) .. " (heading, yaw, or x, y, z)" end
    end
    local forms = 0
    if t.heading ~= nil then forms = forms + 1 end
    if t.yaw ~= nil then forms = forms + 1 end
    if t.x ~= nil or t.y ~= nil or t.z ~= nil then forms = forms + 1 end
    if forms ~= 1 then return nil, "bad frame (one of { heading = true }, { yaw = degrees }, { x, y, z })" end
    if t.heading ~= nil then
      if t.heading ~= true then return nil, "bad frame (heading = true)" end
      return 1, 0, 0, 0
    end
    if t.yaw ~= nil then
      if not finite(t.yaw) then return nil, "bad yaw (a finite number of degrees)" end
      return 2, t.yaw, 0, 0
    end
    if not finite(t.x) or not finite(t.y) or not finite(t.z) then
      return nil, "bad point (x, y and z: finite numbers in the game's world frame)"
    end
    return 3, t.x, t.y, t.z
  end

  local spatialAudio = {}
  spatialAudio.get = function()
    local cam = cfg.camera
    local A = st.spatialAudio
    local walls = audioWallBits()
    local held = S.audio.owner ~= ""
    local inForce = held and walls == 0
    local mode = inForce and S.audio.mode or 0
    local on = (cam and cam.spatialAudio == true) or false
    return { enabled = on, userEnabled = on, followsCamera = on and walls == 0 and not inForce,
             facingYaw = tonumber(A and A.facingYaw) or 0, mode = Api.FRAME_WORDS[mode] or "camera", modeCode = mode,
             owner = S.audio.owner, inForce = inForce, walls = walls }
  end
  spatialAudio.frame = function(owner, priority, frame, ttl, options)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    local mode, x, y, z = frameOf(frame)
    if mode == nil then
      localRefusal(owner, x)
      return Api.STATUS.badArguments
    end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "audioFrame") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = leverSystem(owner)
    if not sys then return unreachable(owner) end
    local ok, status = call(sys, "RequestAudioFrame", ownerName(owner), priority, life, mode, x, y, z)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.AUDIO_SCOPE, owner, life, hold, status)
    if status == 2 then
      local A = S.audio
      A.owner, A.mode, A.x, A.y, A.z = owner, mode, x, y, z
      S.audioText = nil
      leversOn()
    end
    if leverAnswered(Api.AUDIO_SCOPE, owner, status) and status >= -1 and status ~= 2 then S.leverDirty = true end
    return status
  end
  spatialAudio.renew = function(owner, ttl) return leverRenew(Api.AUDIO_SCOPE, owner, ttl) end
  spatialAudio.release = function(owner) return leverRelease(Api.AUDIO_SCOPE, owner) end
  spatialAudio.status = function(owner) return leverStatus(Api.AUDIO_SCOPE, owner) end

  local groundLevel = {}
  groundLevel.get = function()
    local cam = cfg.camera
    local G = st.groundLevel
    local walls = groundWallBits()
    local held = S.ground.owner ~= ""
    local on = (cam and cam.groundLevelEnabled == true) or false
    return { enabled = on, userEnabled = on, playerMm = tonumber(cam and cam.groundLevelMm) or 0,
             mmInForce = tonumber(G and G.mmInForce) or 0, owner = S.ground.owner, inForce = held and walls == 0,
             walls = walls }
  end
  groundLevel.offset = function(owner, priority, mm, ttl, options)
    local life = resolveTtl(ttl)
    if not validOwner(owner) or not validPriority(priority) then return Api.STATUS.badArguments end
    if life == nil then return badSlot(owner, Api.TTL_WORDS) end
    if not finite(mm) or mm < -Api.GROUND_LIMIT or mm > Api.GROUND_LIMIT then
      localRefusal(owner, "bad millimetres (a finite number from -300 to 300)")
      return Api.STATUS.badArguments
    end
    local bad, hold = badOptions(owner, options)
    if bad then return Api.STATUS.badArguments end
    if gateBlocked(owner, "groundOffset") then return Api.STATUS.blocked end
    if capped(owner) then return Api.STATUS.full end
    local sys = leverSystem(owner)
    if not sys then return unreachable(owner) end
    local ok, status = call(sys, "RequestGroundOffset", ownerName(owner), priority, life, mm)
    if not ok or type(status) ~= "number" then return unreachable(owner) end
    holdAfter(sys, Api.GROUND_SCOPE, owner, life, hold, status)
    if status == 2 then
      local G = S.ground
      G.owner, G.mm = owner, mm
      S.groundText = nil
      leversOn()
    end
    if leverAnswered(Api.GROUND_SCOPE, owner, status) and status >= -1 and status ~= 2 then S.leverDirty = true end
    return status
  end
  groundLevel.renew = function(owner, ttl) return leverRenew(Api.GROUND_SCOPE, owner, ttl) end
  groundLevel.release = function(owner) return leverRelease(Api.GROUND_SCOPE, owner) end
  groundLevel.status = function(owner) return leverStatus(Api.GROUND_SCOPE, owner) end

  local function deepCopy(value)
    if type(value) ~= "table" then return value end
    local out = {}
    for k, v in pairs(value) do out[k] = deepCopy(v) end
    return out
  end

  local function settingsView()
    local okText, text = pcall(host.settingsText)
    if not okText or type(text) ~= "string" then return nil end
    if text == S.viewText then return S.view end
    S.viewText, S.view = text, nil
    local compile = loadstring or load
    if not compile then return nil end
    local chunk = compile(text)
    if not chunk then return nil end
    local ok, all = pcall(chunk)
    if not ok or type(all) ~= "table" then return nil end
    local out = {}
    for _, key in ipairs(Api.SETTINGS_KEYS) do
      local value = all[key]
      local fields = Api.SETTINGS_FIELDS[key]
      if fields and type(value) == "table" then
        local kept = {}
        for _, f in ipairs(fields) do kept[f] = value[f] end
        value = kept
      end
      out[key] = value
    end
    S.view = out
    return out
  end

  local settings = {}
  settings.get = function(path)
    if path ~= nil and type(path) ~= "string" then return nil end
    local view = settingsView()
    if view == nil then return nil end
    local access = view.apiAccess
    if access == nil then access = cfg.apiAccess == true end
    if path == nil or path == "" then
      local out = deepCopy(view)
      out.apiAccess = access
      return out
    end
    path = Api.SETTINGS_ALIASES[path] or path
    if path == "apiAccess" then return access end
    local node = view
    for part in string.gmatch(path, "[^%.]+") do
      if type(node) ~= "table" then return nil end
      node = node[part]
      if node == nil then return nil end
    end
    return deepCopy(node)
  end
  settings.revision = function()
    return S.settingsRev
  end

  local animation = {}
  animation.get = function()
    local a = S.anim
    return { locomotion = a.locomotion, moving = a.moving, move360 = a.move360, stopFacing = a.stopFacing,
             climbing = a.climbing, gender = Api.GENDER_WORDS[a.gender] or "unknown" }
  end
  animation.bodyYawWrites = function(since)
    if since ~= nil and not finite(since) then return nil end
    local rec = st.bodyYawWrites
    local out = { seq = 0, frame = st.frameSeq or 0, clock = st.modClock or 0, dropped = 0, writes = {} }
    if type(rec) ~= "table" then return out end
    local seq, size = rec.seq or 0, rec.size or 0
    local first = math.max(seq - size + 1, 1)
    local from = first
    if since ~= nil then
      from = math.max(math.floor(since) + 1, 1)
      if from < first then
        out.dropped = first - from
        from = first
      end
    end
    out.seq = seq
    for n = from, seq do
      local i = ((n - 1) % size) + 1
      out.writes[#out.writes + 1] = { seq = n, kind = Api.WRITE_KINDS[rec.kind[i]] or "other", frame = rec.frame[i],
                                      yaw = rec.yaw[i], duration = rec.dur[i], clock = rec.clock[i] }
    end
    return out
  end

  local bridgeCall = host.bridgeCall or function() return false, nil end
  local function record(seqName, valueName, fields)
    local okSeq, seq = bridgeCall(seqName)
    if not okSeq or type(seq) ~= "number" or seq < 1 then return nil end
    local v = { seq = math.floor(seq) }
    for i, name in pairs(fields) do
      local ok, x = bridgeCall(valueName, i)
      if not ok or type(x) ~= "number" then return nil end
      v[name] = x
    end
    for _, name in ipairs(Api.RECORD_WHOLE) do
      if v[name] ~= nil then v[name] = math.floor(v[name] + 0.5) end
    end
    return v
  end
  animation.lastVault = function()
    local out = record("VaultRecordSeq", "VaultRecordValue", Api.LAST_VAULT_FIELDS)
    if not out then return { seq = 0 } end
    local p = {}
    for i = 18, 25 do
      local ok, x = bridgeCall("VaultRecordValue", i)
      if not ok or type(x) ~= "number" then return { seq = 0 } end
      p[i] = x
    end
    for i = 63, 65 do
      local ok, x = bridgeCall("VaultRecordValue", i)
      if not ok or type(x) ~= "number" then return { seq = 0 } end
      p[i] = x
    end
    out.pos = { x = p[18], y = p[19], z = p[20] }
    out.dir = { x = p[21], y = p[22] }
    out.dest = { x = p[23], y = p[24], z = p[25] }
    out.palm = { x = p[63], y = p[64], z = p[65] }
    out.auto = out.auto > 0.5
    out.sprintDone = out.sprintDone > 0.5
    return out
  end

  animation.lastClimb = function()
    local out = record("ClimbRecordSeq", "ClimbRecordValue", Api.LAST_CLIMB_FIELDS)
    if not out then return { seq = 0 } end
    out.auto = out.auto > 0.5
    out.maleLane = out.maleLane > 0.5
    out.sprintDone = out.sprintDone > 0.5
    return out
  end
  animation.lastFall = function()
    local rec = st.fallRecord
    if type(rec) ~= "table" or (rec.seq or 0) == 0 then return { seq = 0 } end
    local out = { frame = st.frameSeq or 0, clock = st.modClock or 0 }
    for _, key in ipairs(Api.LAST_FALL_FIELDS) do out[key] = rec[key] end
    return out
  end

  local events = {}
  events.on = function(kind, owner, fn)
    if type(kind) ~= "string" or not validOwner(owner) or type(fn) ~= "function" then return Api.STATUS.badArguments end
    if Api.EVENT_INDEX[kind] == nil then return Api.STATUS.unknown end
    local old = listeners[kind][owner]
    if old == nil then
      if #snapshots[kind] >= Api.KIND_LISTENERS then
        localRefusal(owner, Api.LISTENER_CAP_WORDS)
        return Api.STATUS.full
      end
      S.listenerCount = S.listenerCount + 1
    else
      old.live = false
    end
    S.listenerOrder = S.listenerOrder + 1
    listeners[kind][owner] = { fn = fn, throws = 0, live = true, owner = owner, order = S.listenerOrder }
    rebuild(kind)
    return Api.STATUS.effective
  end
  events.off = function(kind, owner)
    if type(kind) ~= "string" or not validOwner(owner) then return Api.STATUS.badArguments end
    if Api.EVENT_INDEX[kind] == nil then return Api.STATUS.unknown end
    local old = listeners[kind][owner]
    if old ~= nil then
      S.listenerCount = math.max(0, S.listenerCount - 1)
      old.live = false
      listeners[kind][owner] = nil
      rebuild(kind)
    end
    return Api.STATUS.released
  end
  events.seq = function(kind)
    if type(kind) ~= "string" or Api.EVENT_INDEX[kind] == nil then return -1 end
    local sys = system()
    if sys then
      local ok, v = call(sys, "EventSeq", nameOf(kind))
      if ok and type(v) == "number" then return v end
    end
    return S.localSeq[kind]
  end
  events.last = function(kind)
    if type(kind) ~= "string" or Api.EVENT_INDEX[kind] == nil then return nil end
    local sys = system()
    if sys then
      local name = nameOf(kind)
      local ok, seq = call(sys, "EventSeq", name)
      if ok and type(seq) == "number" then
        local out = { kind = kind, seq = seq, a0 = 0, a1 = 0, a2 = 0, a3 = 0, s0 = "" }
        local _, a0 = call(sys, "EventA", name, 0)
        local _, a1 = call(sys, "EventA", name, 1)
        local _, a2 = call(sys, "EventA", name, 2)
        local _, a3 = call(sys, "EventA", name, 3)
        local _, s0 = call(sys, "EventS", name)
        out.a0, out.a1, out.a2, out.a3 = tonumber(a0) or 0, tonumber(a1) or 0, tonumber(a2) or 0, tonumber(a3) or 0
        out.s0 = type(s0) == "string" and s0 or ""
        return out
      end
    end
    local last = S.lastPayload[kind]
    return { kind = kind, seq = last.seq, a0 = last.a0, a1 = last.a1, a2 = last.a2, a3 = last.a3, s0 = last.s0 }
  end

  local meta = {}
  meta.version = Api.LEVEL
  meta.hasCapability = function(name)
    return Api.CAP_SET[name] == true
  end
  meta.describeLeases = function()
    local out = {}
    local sys = system()
    if not sys then return out end
    if S.session then
      if framingWallBits(true) ~= S.pushedFWalls then pushFraming(sys) end
      if headPushStale() then pushHeadLook(sys) end
      if leverWallsMoved() then pushLevers(sys) end
    end
    local ok, text = call(sys, "DescribeLeases")
    if not ok or type(text) ~= "string" then return out end
    for row in string.gmatch(text, "[^;]+") do
      local owner, scope, kind, prio, left, status = string.match(row, "^([^,]*),([^,]*),([^,]*),([^,]*),([^,]*),([^,]*)$")
      if owner then
        out[#out + 1] = { owner = owner, scope = scope, kind = kind, priority = tonumber(prio) or 0,
                          secondsLeft = tonumber(left) or 0, status = tonumber(status) or 0,
                          holdLeft = holdLeft(scope, owner) }
      end
    end
    return out
  end
  meta.lastRefusal = function(owner)
    if not validOwner(owner) then return nil end
    local words = nil
    local sys = system()
    local name = sys and ownerName(owner)
    if name then
      local ok, text = call(sys, "LastRefusal", name)
      if ok and type(text) == "string" then words = text end
    end
    local mine = S.refusals[owner]
    if mine ~= nil and (S.reachedAt[owner] or 0) < (S.refusalAt[owner] or 0)
        and (S.refusalReg[owner] == nil or S.refusalReg[owner] == words) then
      return mine
    end
    if words ~= nil and words ~= "" then return words end
    return mine or ""
  end

  local capabilities = {}
  for i, name in ipairs(Api.CAPABILITIES) do capabilities[i] = name end

  local function touching(t)
    for k, v in pairs(t) do
      if type(v) == "function" then
        local fn = v
        t[k] = function(...)
          touch()
          return fn(...)
        end
      end
    end
    return t
  end

  core.frame = S.frame
  core.look = S.look
  core.body = S.body
  core.audio = S.audio
  core.ground = S.ground

  core.public = readOnly(touching({
    apiLevel = Api.LEVEL,
    capabilities = capabilities,
    isReady = function()
      local sys = system()
      if not sys then return false end
      local ok, ready = call(sys, "IsReady")
      return ok and ready == true
    end,
    perspective = readOnly(touching(perspective)),
    settings = readOnly(touching(settings)),
    animation = readOnly(touching(animation)),
    camera = readOnly(touching(camera)),
    headLook = readOnly(touching(headLook)),
    bodySliders = readOnly(touching(bodySliders)),
    spatialAudio = readOnly(touching(spatialAudio)),
    groundLevel = readOnly(touching(groundLevel)),
    events = readOnly(touching(events)),
    meta = readOnly(touching(meta)),
  }))
  return core
end

return Api
