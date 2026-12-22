local mod = {}

mod.loadModule = function(name)
  local okRequire, required = pcall(require, name)
  if okRequire and type(required) == "table" then return required end
  local source = debug and debug.getinfo and debug.getinfo(1, "S") or nil
  local sourcePath = source and source.source or ""
  if string.sub(sourcePath, 1, 1) == "@" then sourcePath = string.sub(sourcePath, 2) end
  local directory = string.match(sourcePath, "^(.*)[/\\]")
  local loaded = nil
  if directory then
    local okFile
    okFile, loaded = pcall(dofile, directory .. "/" .. name .. ".lua")
    if okFile and type(loaded) == "table" then return loaded end
  end
  local reason = name .. ".lua unavailable: " .. tostring(required) .. " / " .. tostring(loaded)
  return nil, reason
end

local CameraMotion = assert(mod.loadModule("camera_motion"))

mod.profileDefaults = {
  x = 0.40,
  y = -1.50,
  z = 1.50,
  fov = 60,
  shoulder = 0.0,
  vertical = 0.0,
  sens = 1.0,
  speed = 1.0,
}

mod.psmDetailed = {
  NotInBaseLocomotion = 0, Stand = 1, AimWalk = 2, Crouch = 3, Sprint = 4, Slide = 5, SlideFall = 6, Dodge = 7,
  Climb = 8, Vault = 9, Ladder = 10, LadderSprint = 11, LadderSlide = 12, LadderJump = 13, Fall = 14,
  AirThrusters = 15, AirHover = 16, SuperheroFall = 17, Jump = 18, DoubleJump = 19, ChargeJump = 20, HoverJump = 21,
  DodgeAir = 22, RegularLand = 23, HardLand = 24, VeryHardLand = 25, DeathLand = 26, SuperheroLand = 27,
  SuperheroLandRecovery = 28, Knockdown = 29, CrouchSprint = 30, Felled = 31,
}
mod.psmLocomotion = {
  Default = 0, Crouch = 1, Sprint = 2, Kereznikov = 3, Jump = 5, Vault = 6, Dodge = 7, DodgeAir = 8, Workspot = 9,
  Slide = 10, SlideFall = 11, CrouchSprint = 12, CrouchDodge = 13,
}

mod.psmDetailedSet = function(names)
  local set = {}
  for _, name in ipairs(names) do
    set[mod.psmDetailed[name]] = true
  end
  return set
end

local config = {
  transitionDuration = 1.10,
  transitionEnterDuration = 2.0,
  transitionClearHeight = 1.0,
  transitionLiftHeight = 1.0,
  transitionArchOverHead = 0.40,
  transitionLiftMin = 0.25,
  transitionLiftLead = 1.0,
  transitionSeatDistance = 0.20,
  transitionLiftPower = 0,
  fppRestoreCleanupDelay = 0.30,
  tppDeactivateDelay = 0.35,
  orbitAngle = mod.profileDefaults.shoulder,
  idleOrbit = true,
  idleOrbitGrace = 0.30,
  cameraBlendTime = 0.20,
  fov = mod.profileDefaults.fov,
  bodyStack = {
    healthCheckInterval = 2.0,
    reapplyMinInterval = 5.0,
    cameraFailHysteresis = 3
  },
  nativeToggleKey = "",
  nativeFreelookKey = "",
  nativeQuickFppKey = "",
  nativeShoulderKey = "",
  nativeFrontKey = "",
  nativeProfileNextKey = "",
  nativeProfilePrevKey = "",
  verticalAngle = mod.profileDefaults.vertical,
  switchSpeedScale = mod.profileDefaults.speed,
  customAnimations = true,
  switchAnimation = true,
  rememberPerspective = true,
  headLook = true,
  headToNpc = false,
  holocallEyes = false,
  holocallEyesColor = "Red",
  apiBlocks = {},
  apiAccess = false,
  idleBreakAnim = true,
  idleBreakTalk = false,
  sprintStopAnim = true,
  dashAirHold = false,
  sprintAutoVault = false,
  shoulderZoom = {
    distance = 0.80,
    side = 0.45,
    height = 1.60,
    fov = 42,
    easeIn = 0.12,
    easeOut = 0.20,
  },
  notify = {
    switchConfirm = true,
    cameraBlocked = true,
    faults = true,
    profileSwitch = true,
  },
  cameraProfiles = {
    active = 1,
    hotkeyCount = 5,
    profiles = {},
  },
  motionProfiles = {
    active = 1,
    profiles = {},
  },
  autoPerspective = {
    combatExitDelay = 1.25,
    combatHolsterExitDelay = 0.30,
    sceneExitDelay = 1.50,
    sceneQuickExitDelay = 0.30,
    vehicleExitDelay = 0.40,
    interactionEnterDelay = 0.10,
    interactionExitDelay = 1.00,
    autoSwitchMinInterval = 0.50,
    signalPollInterval = 0.10,
    interactionEnterRadius = 1.4,
    interactionExitRadius = 2.0,
    interactionBandBelowM = 1.0,
    interactionBandAboveM = 2.2,
    cursorQueryRadius = 4.0,
    interactionMaxSpeedMps = 2.2,
    combatBlendTime = 0.01,
    sceneTransitionDuration = 0.60,
    lootAssist = true,
    lootAssistPull = 1 / 3,
    lootAssistRadius = 1.5,
    scannerFpp = false,
    sceneTpp = false,
    sceneTppScope = 1,
    interactionTpp = false,
    elevatorTpp = false,
    alertTpp = false,
    frontArcHalfAngleDeg = 30
  },
  itemPickupAnim = true,
  itemPickupPulseSeconds = 2.0,
  consumableIdlePulseSeconds = 0.5,
  consumableIdleMaxSeconds = 2.60,
  consumableGateGraceSeconds = 0.30,
  consumableYawSign = -1.0,
  consumableYawScale = 1.0,
  dashHeldHandoff = 0.50,
  dashGlideMinSpeed = 3.5,
  dashClipSkill = 2.0833333,
  dashExitBack = 0.875,
  dashClipBack = 2.0833333,
  dashClipSide = 2.0833333,
  consumableBandJogSpeed = 3.4,
  consumableBandSprintSpeed = 6.3,
  consumableYawRateDegPerSec = 480.0,
  seamTune = { exitFrame = 45.0 },
  seamTuneBuff = { exitFrame = 40.0 },
  consumableMoveYieldFloorSeconds = 0.200000003,
  sessionRestoreDelay = 1.0,
  sessionRestoreUiWaitMax = 6.0,
  tppUnavailableRetrySeconds = 5.0,
  sessionRestoreHardCap = 12.0,
  cameraMotion = {
    enabled = true,
    motionStrength = 1.0,
    dynamicDistance = true,
    distanceResponse = 0.25,
    distanceReturnResponse = 0.70,
    distanceMoveDeadzone = 0.30,
    distanceWalkSpeed = 2.20,
    distanceJogSpeed = 5.80,
    distanceSprintSpeed = 7.20,
    cinematicMotion = true,
    advanced = false,
    idleSway = 2.00,
    walkBob = 1.00,
    jogBob = 1.00,
    walkShake = 0.25,
    jogShake = 0.50,
    sprintShake = 1.50,
    accelTilt = 2.00,
    landingShake = 1.00,
    slideTilt = 20.00,
    walkPull = 0.25,
    jogPull = 0.50,
    sprintPull = 0.75,
    heightStrength = 1.0,
  },
  camera = {
    horizontalSensitivity = 8.0,
    verticalSensitivity = 6.0,
    controllerSensitivity = 120.0,
    sensitivityScale = mod.profileDefaults.sens,
    pitchMin = -70.0,
    pitchMax = 55.0,
    turnSpeed = 540.0,
    movementDeadzone = 0.20,
    analogHoldTime = 0.15,
    collisionZoomInSpeed = 5.0,
    collisionZoomOutSpeed = 2.5,
    cameraCollisionRadius = 0.22,
    cameraCollisionGap = 0.14,
    cameraCollisionOutSpeed = 3.5,
    cameraCollisionDeadband = 0.02,
    cameraCollisionGroups = { "PhotoModeCamera", "Collider", "PlayerBlocker" },
    cameraCollisionOpenSpaceCadence = 2,
    cameraCollisionOpenSpaceQuietFrames = 10,
    cameraCollisionMinLength = 0.45,
    invertY = false,
    invertX = false,
    turnToCameraOnMove = true,
    move360 = false,
    pickupRange = 1.0,
    groundLevelMm = 0,
    groundLevelEnabled = false,
    stopFacing = true,
    spatialAudio = false,
    turnToCameraTurnSeconds = 0.30,
    turnInPlace = false,
    turnToCameraDeadband = 2.0,
    turnToCameraTimeout = 1.0,
  },
  bodySliders = { enabled = false, editGender = "Male", male = {}, female = {} },
  tppCamera = {
    x = mod.profileDefaults.x,
    y = mod.profileDefaults.y,
    z = mod.profileDefaults.z,
    w = 1.00
  }
}

for index = 1, 5 do
  local row = {}
  for key, value in pairs(mod.profileDefaults) do
    row[key] = value
  end
  config.cameraProfiles.profiles[index] = row
end

mod.motionProfileKeys = { "enabled", "motionStrength", "dynamicDistance", "cinematicMotion", "advanced",
                          "idleSway", "walkBob", "jogBob", "walkShake", "jogShake", "sprintShake", "accelTilt",
                          "landingShake", "slideTilt", "walkPull", "jogPull", "sprintPull" }
for index = 1, 3 do
  local row = {}
  for _, key in ipairs(mod.motionProfileKeys) do
    row[key] = config.cameraMotion[key]
  end
  config.motionProfiles.profiles[index] = row
end

mod.bodySliderRoster = {
  { key = "neck_length", group = "head", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "neck_forward", group = "head", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "neck_side", group = "head", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "head_forward", group = "head", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "head_side", group = "head", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "chest_length", group = "torso", min = -6, max = 6, step = 0.1, format = "%.0f mm", display = 10, composite = { upper_chest_length = 0.5, lower_chest_length = 0.5 } },
  { key = "chest_forward", group = "torso", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "chest_side", group = "torso", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "waist_length", group = "torso", min = -6, max = 6, step = 0.1, format = "%.0f mm", display = 10, composite = { upper_waist_length = 0.5, lower_waist_length = 0.5 } },
  { key = "waist_forward", group = "torso", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "waist_side", group = "torso", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "torso_forward", group = "torso", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "torso_side", group = "torso", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "upper_chest_length", group = "torso", min = -3, max = 3, step = 0.1, format = "%.0f mm", display = 10, floatMin = -4, floatMax = 6 },
  { key = "lower_chest_length", group = "torso", min = -3, max = 3, step = 0.1, format = "%.0f mm", display = 10, floatMin = -4, floatMax = 6 },
  { key = "upper_waist_length", group = "torso", min = -3, max = 3, step = 0.1, format = "%.0f mm", display = 10, floatMin = -4, floatMax = 6 },
  { key = "lower_waist_length", group = "torso", min = -3, max = 3, step = 0.1, format = "%.0f mm", display = 10, floatMin = -4, floatMax = 6 },
  { key = "shoulder_width", group = "arms", min = -6, max = 6, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "shoulder_height", group = "arms", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "shoulder_depth", group = "arms", min = -5, max = 5, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "upper_arm", group = "arms", min = -6, max = 6, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "elbow_forward", group = "arms", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "elbow_out", group = "arms", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "forearm", group = "arms", min = -6, max = 6, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "wrist_forward", group = "arms", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "wrist_out", group = "arms", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "hand_size", group = "arms", min = -2, max = 2, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "hip_width", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "hip_height", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "hip_depth", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "thigh", group = "legs", min = -8, max = 8, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "knee_forward", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "knee_out", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "shin", group = "legs", min = -8, max = 8, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "ankle_forward", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "ankle_out", group = "legs", min = -4, max = 4, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "foot_length", group = "legs", min = -1, max = 1, step = 0.1, format = "%.0f mm", display = 10 },
  { key = "arm_carriage", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "torso_lean", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "pelvis_tilt", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "head_tilt", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "shoulder_roll", group = "posture", min = -15, max = 15, step = 1, format = "%.0f deg" },
  { key = "head_turn", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "head_roll", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "spine_twist", group = "posture", min = -25, max = 25, step = 1, format = "%.0f deg" },
  { key = "arm_twist", group = "posture", min = -15, max = 15, step = 1, format = "%.0f deg" },
  { key = "knee_twist", group = "posture", min = -15, max = 15, step = 1, format = "%.0f deg" },
}
mod.bodySliderGroups = {
  { id = "head", title = "Head and neck" },
  { id = "torso", title = "Torso" },
  { id = "arms", title = "Shoulders and arms" },
  { id = "legs", title = "Hips and legs" },
  { id = "posture", title = "Posture" },
}
mod.bodyEditItems = { "Male", "Female" }
mod.sceneTppScopeItems = { "Conversations and sit-downs", "Everything" }
mod.sceneKept = function(tier)
  if __itpShim.interactionActive() then return true end
  local ap = config.autoPerspective
  return ap.sceneTpp == true and (ap.sceneTppScope == 2 or (tier or 0) <= 4)
end
mod.bodySliderByKey = {}
mod.bodySliderFloats = {}
for _, slider in ipairs(mod.bodySliderRoster) do
  mod.bodySliderByKey[slider.key] = slider
  config.bodySliders.male[slider.key] = 0.0
  config.bodySliders.female[slider.key] = 0.0
  if not slider.composite then mod.bodySliderFloats[#mod.bodySliderFloats + 1] = slider end
end
for _, slider in ipairs(mod.bodySliderRoster) do
  for into, share in pairs(slider.composite or {}) do
    local row = mod.bodySliderByKey[into]
    row.feeds = row.feeds or {}
    row.feeds[#row.feeds + 1] = slider.key
    row.feeds[#row.feeds + 1] = share
  end
end
mod.bodySliderApiOrder = {
  "neck_length", "neck_forward", "neck_side", "head_forward", "head_side", "chest_length", "chest_forward", "chest_side",
  "waist_length", "waist_forward", "waist_side", "torso_forward", "torso_side", "shoulder_width", "shoulder_height",
  "shoulder_depth", "upper_arm", "elbow_forward", "elbow_out", "forearm", "wrist_forward", "wrist_out", "hip_width",
  "hip_height", "hip_depth", "thigh", "knee_forward", "knee_out", "shin", "ankle_forward", "ankle_out", "arm_carriage",
  "torso_lean", "pelvis_tilt", "head_tilt",
  "foot_length", "hand_size", "upper_chest_length", "lower_chest_length", "upper_waist_length", "lower_waist_length",
  "shoulder_roll", "head_turn", "head_roll", "spine_twist", "arm_twist", "knee_twist",
}
mod.bodySliderApiRoster = {}
for i, key in ipairs(mod.bodySliderApiOrder) do
  mod.bodySliderApiRoster[i] = mod.bodySliderByKey[key]
end

mod.bodyYawRecord = function(size)
  local rec = { seq = 0, size = size, kind = {}, frame = {}, yaw = {}, dur = {}, clock = {} }
  for i = 1, size do
    rec.kind[i], rec.frame[i], rec.yaw[i], rec.dur[i], rec.clock[i] = 0, 0, 0, 0, 0
  end
  return rec
end

mod.fallRecord = function()
  return { seq = 0, commitAt = -1, commitFrame = 0, timer = 0, level = 0, remaining = -1, ground = -3, vz = 0,
           fromJump = false, ease = false, easeOk = false, commitOk = false, judgedAgain = false, detailed = 0,
           landedAt = -1, landedState = 0, droppedAt = -1, easeLoweredAt = -1 }
end

local state = {
  enabled = false,
  requestedMode = "FPP",
  verifiedCamera = "FPP",
  overlayOpen = false,
  cameraTransition = nil,
  cameraVerifyTimer = 0,
  tppHeadEquipped = false,
  orbitYaw = 0,
  orbitPitch = 0,
  lookX = 0,
  lookXCamera = 0,
  lookYCamera = 0,
  controllerLookXCamera = 0,
  controllerLookYCamera = 0,
  lookY = 0,
  controllerLookX = 0,
  controllerLookY = 0,
  moveForward = false,
  moveBack = false,
  moveLeft = false,
  moveRight = false,
  analogX = 0,
  analogY = 0,
  analogTimer = 0,
  analogLastMag = 0,
  movementActive = false,
  freeLookHeld = false,
  freeLook360Held = false,
  freeLook360NoticeAsked = false,
  frontHeld = false,
  idleTime = 0,
  idleOrbitActive = false,
  moveKeyUpSeen = false,
  moveReleaseEdge = false,
  idleOrbitTrusted = false,
  idleOrbitTrustedAt = 0,
  moveAligning = false,
  moveAlignSource = nil,
  move360Present = false,
  move360 = {
    rawX = 0.0, rawY = 0.0,
    keyF = 0, keyB = 0, keyL = 0, keyR = 0,
    wasOn = false,
    allowed = false, active = false, angle = 0.0, hold = false,
    pubAngle = nil, turnVel = 0.0,
    graceLeft = 0,
    landGraceLeft = 0,
    needReseed = false,
    prevDodging = false,
    frame = 0,
    fwdMirror = nil, fwdPushedAt = -9999,
    redsAllowed = nil, redsPushedAt = -9999,
    natPresent = nil, natSilent = 0, natArmed = false, natArmTries = 0, natMode = -1,
    natNoticed = false,
    natRefusalNoticed = false,
  },
  pickupRange = {
    wasOn = false,
    offPushed = false,
    frame = 0,
    lastLootKey = nil,
    natPresent = nil, natSilent = 0, natArmed = false, natArmTries = 0,
    natArmAt = -9999,
    natNoticed = false,
    refusalNoticed = false,
  },
  armHeal = {
    absent = false,
    slotText = nil,
    dueAt = nil,
    deactivateNext = false,
    readAt = nil,
    readOk = false,
    cool = {},
  },
  groundLevel = {
    owed = false,
    mmInForce = 0,
  },
  holocallEyes = {
    owed = false,
    colour = nil,
    onCall = false,
    readAt = nil,
  },
  bodySliders = {
    written = {},
    values = {},
    gender = nil,
    stamp = 0,
    live = false,
    zeroed = false,
    on = false,
  },
  spatialAudio = {
    on = false,
    turned = false,
    retryAt = 0,
    checkAt = 0,
    puppet = nil,
    listener = nil,
    head = nil,
    cameraSystem = nil,
    quat = nil,
    quatMutable = nil,
    facingYaw = 0,
  },
  profileBlend = nil,
  moveAlignTargetWorldYaw = 0,
  stopFacing = { armed = false, active = false, yaw = 0, target = 0, rate = 0, seconds = 0, armedSeconds = 0,
                 waitStop = false, commandedYaw = nil },
  stopFacingRelease = false,
  stopFacingHold = false,
  stopFacingLastAngle = nil,
  stopFacingLastSpeed = 0,
  bodyYawWrites = mod.bodyYawRecord(16),
  fallRecord = mod.fallRecord(),
  fallRecordLandWait = false,
  fallGroundLast = -3,
  knockdownTurnFrame = -1,
  knockdownTurnValue = false,
  sprintStopFollowActive = false,
  sprintStopFollowLanding = false,
  sprintStopFollowRun = false,
  sprintStopFollowSeconds = 0,
  sprintStopFollowPending = false,
  sprintStopFollowPendingAt = 0,
  sprintGaitAt = nil,
  sprintGaitWord = false,
  sprintJumpAt = nil,
  sprintJumpLandedAt = nil,
  sprintJumpBegun = false,
  sprintJumpClock = 0,
  sprintJumpHandAt = nil,
  sprintJumpClaimed = false,
  sprintJumpHoldUntil = nil,
  sprintJumpFemale = false,
  sprintJumpPrevDetailed = nil,
  sprintJumpMirror = nil,
  landRunMirror = nil,
  landRunAir = false,
  landRunEntered = false,
  landRunGait = nil,
  landRunLastGait = nil,
  landRunMaxDown = 0,
  landRunAt = nil,
  landRunLevel = 0.0,
  landRunReleasedAt = nil,
  landRunBegun = false,
  landRunMale = false,
  landRunOnUntil = nil,
  landRunHoldUntil = nil,
  dashAirPrev = nil,
  dashAirArmed = false,
  dashAirReleased = 0.0,
  dashAirReleaseMirror = nil,
  vaultSprintPrev = nil,
  vaultSprintUp = false,
  vaultSprintHold = false,
  vaultSprintBack = false,
  vaultSprintEndedAt = nil,
  vaultSprintMirror = nil,
  vaultSprintPending = false,
  vaultSprintOurs = false,
  vaultClipSeqBase = nil,
  vaultSprintLevel = nil,
  vaultSprintEnteredAt = nil,
  vaultSprintClipLen = nil,
  dashBridgeAutoVault = nil,
  moveAlignElapsed = 0,
  moveAlignStartAbs = 0,
  moveAlignObeyedFor = 0,
  moveAlignObeyed = false,
  moveAlignStartBodyYaw = 0,
  moveAlignRate = 0,
  moveAlignDir = 1,
  moveAlignConsumed = 0,
  moveAlignBodyStarted = false,
  moveAlignInjected = false,
  moveAlignFrame = 0,
  moveAlignWallPrev = nil,
  moveAlignCommandedYaw = nil,
  turnWindowLive = false,
  turnWindowWanted = false,
  turnWindowSeconds = 0,
  turnWindowRateSeen = 0,
  turnWindowTotal = 0,
  turnWindowStartCleared = false,
  turnWindowStartTries = 0,
  prevMovementActive = false,
  moveAlignEdgePending = false,
  uiReadyAt = nil,
  observedUiReady = false,
  mirrorScreenOpen = false,
  observedMirrorScreen = false,
  mirrorChoicePending = false,
  mirrorChoiceUntil = 0,
  mirrorChoiceSig = nil,
  mirrorOfferSeen = false,
  mirrorRepickSig = nil,
  observedMirrorReplicas = false,
  mirrorReplicaKeys = nil,
  mirrorReplicas = nil,
  cameraMotionWasHardLanding = false,
  pendingFppRestore = false,
  pendingFppCleanup = nil,
  pendingTppDeactivate = nil,
  takeoverFppHandoff = nil,
  pendingTakeoverHeadCheck = nil,
  pendingTakeoverHandoff = nil,
  dashGetUpYielded = false,
  pendingFacialMute = nil,
  modClock = 0.0,
  pendingTppAnimPoke = nil,
  photoModePollTimer = 0,
  photoModeWasActive = false,

  pickupPulseUntil = nil,
  pickupGestureUntil = nil,
  pickupGestureAwaitStop = false,
  pickupPulseGround = nil,

  consumableHealSerial = 0,
  consumableIdleUntil = nil,
  consumableGateUntil = nil,
  consumableGateLatched = false,
  consumableGateSerial = 0,
  consumableGraceUntil = nil,
  consumableGraceSerial = 0,
  consumableMoveBand = false,
  consumableHealAt = nil,
  consumableMoveOkMirror = nil,
  consumableMoveOkLandedAt = nil,
  consumableYieldLatched = false,
  consumableYawLast = 0.0,
  consumableYawCurrent = 0.0,
  consumableDirSlot = nil,
  consumableItemKind = 0,
  consumableTuneFired = false,
  consumableGatePublished = false,
  consumableGateEnabledMirror = nil,
  consumableGateRepushAt = nil,
  consumableTppMirror = nil,

  collisionZoom = 0,
  apiFraming = { zoom = 0, blend = 0, tau = 0.25, tDistance = 0, tHeight = 0, tSide = 0, tFov = 0, rDistance = 0,
                 rHeight = 0, rSide = 0, rFov = 0, wDistance = 0, wHeight = 0, wSide = 0, wFov = 0 },
  framingOut = { distance = 0, height = 0, side = 0, fov = 0, applied = 0 },
  observedActions = false,
  liveBodyOwnerFppFoundCount = 0,
  liveBodyOwnerFppEnabledAfterCount = 0,
  liveBodyOwnerNativeTppFullBodyFoundCount = 0,
  liveBodyOwnerNativeTppFullBodyEnabledCount = 0,
  liveBodyOwnerNativeFullBodyCurrentlyEnabled = false,
  liveBodyOwnerNativeArmFoundCount = 0,
  liveBodyOwnerNativeArmEnabledCount = 0,
  armIntegrityStrikes = 0,
  bodyReadiness = "not checked",
  bodyReadinessTimer = 0,
  bodyReadinessElapsed = 0,
  nativeFullBodyReadyConsecutive = 0,
  bodyResult = "PENDING",
  visibleRenderAppliedForCurrentTpp = false,
  bodyStackAppliedAt = 0,
  bodyStackWatchdogTimer = 0,
  cameraVerifyFailStreak = 0,
  autoPerspective = {
    userWantsTpp = false,
    override = "none",
    clock = 0,
    pollTimer = 0,
    lastAutoSwitchAt = -1000,
    raw = { vehicle = false, scene = false, combat = false, interaction = false },
    rawSince = { vehicle = 0, scene = 0, combat = 0, interaction = 0 },
    rawClearSince = { vehicle = 0, scene = 0, combat = 0, interaction = 0 },
    latched = { vehicle = false, scene = false, combat = false, interaction = false },
    sceneTier = 0,
    sceneLiveTier = 0,
    sceneGoneSince = nil,
    sceneQuickExit = false,
    sceneQuickSince = nil,
    sceneReleased = false,
    alertReleased = false,
    sceneMirror = false,
    sceneCameraFirst = false,
    workspotReleased = nil,
    vehicleState = 0,
    combatState = 0,
    weaponDrawn = false,
    combatWeaponOnly = false,
    gadgetState = 0,
    cyberwareState = 0,
    workspotState = 0,
    forceOpenState = false,
    personalLinkState = false,
    turretRipOff = false,
    relicSickness = 0,
    relicPrevious = nil,
    relicEpisode = 0,
    relicSince = nil,
    relicLive = false,
    guitarGate = nil,
    guitarTierRead = false,
    guitarSitRead = false,
    guitarSat = false,
    guitarSitDone = false,
    guitarHeld = nil,
    guitarLive = false,
    montageGate = nil,
    montageRead = false,
    montageCheckAt = nil,
    montageLowSince = nil,
    montagePast = false,
    montageLive = false,
    animationOnly = false,
    animationLive = false,
    combatRealLive = false,
    combatLatchHeld = false,
    terminalActive = false,
    zoomDevice = false,
    controllingDevice = false,
    terminalNearby = false,
    insideElevator = false,
    photoMode = false
  },
}

local cameraMotion = CameraMotion.new(config.cameraMotion)

local function safeCallQuiet(callback, ...)
  local ok, result = pcall(callback, ...)
  if ok then
    return true, result
  end

  return false, nil
end

local function safeCall(label, callback, quiet)
  return safeCallQuiet(callback)
end

local function finiteNumber(value, fallback)
  local n = tonumber(value)
  if n == nil or n ~= n or n == math.huge or n == -math.huge then
    return fallback
  end
  return n
end

local function guardStep(name, fn, arg)
  return (pcall(fn, arg))
end

local function makeCName(value)
  if CName and CName.new then
    return CName.new(value)
  end

  return value
end

local function makeTweakDBID(value)
  if TweakDBID and TweakDBID.new then
    return TweakDBID.new(value)
  end

  return value
end

mod.rawIndex = function(t, k)
  return t[k]
end

local function vectorComponent(vector, key, fallback)
  if not vector then
    return fallback
  end

  local ok, value = pcall(mod.rawIndex, vector, key)

  if ok and value ~= nil then
    return value
  end

  return fallback
end

local function copyVector4(vector)
  if not vector then
    return nil
  end

  return {
    x = vectorComponent(vector, "x", 0),
    y = vectorComponent(vector, "y", 0),
    z = vectorComponent(vector, "z", 0),
    w = vectorComponent(vector, "w", 1)
  }
end

local function makeVector4(values)
  local x = values.x or 0
  local y = values.y or 0
  local z = values.z or 0
  local w = values.w or 1

  if Vector4 and Vector4.new then
    return Vector4.new(x, y, z, w)
  end

  if ToVector4 then
    return ToVector4({ x = x, y = y, z = z, w = w })
  end

  return { x = x, y = y, z = z, w = w }
end

mod.fillVector = function(v, x, y, z)
  v.x, v.y, v.z = x, y, z
end

mod.sweepEndpoints = function(fx, fy, fz, tx, ty, tz)
  if mod.sweepVectorsMutable == false then
    return makeVector4({ x = fx, y = fy, z = fz }), makeVector4({ x = tx, y = ty, z = tz })
  end
  local from, to = mod.sweepFrom, mod.sweepTo
  if from == nil then
    from = makeVector4({ x = fx, y = fy, z = fz })
    to = makeVector4({ x = tx, y = ty, z = tz })
    local proved = pcall(mod.fillVector, from, fx + 1, fy, fz) and pcall(mod.fillVector, to, tx, ty, tz + 1)
      and vectorComponent(from, "x", nil) == fx + 1 and vectorComponent(to, "z", nil) == tz + 1
      and pcall(mod.fillVector, from, fx, fy, fz) and pcall(mod.fillVector, to, tx, ty, tz)
      and vectorComponent(from, "x", nil) == fx and vectorComponent(to, "z", nil) == tz
    if proved then
      mod.sweepVectorsMutable = true
      mod.sweepFrom, mod.sweepTo = from, to
      return from, to
    end
    mod.sweepVectorsMutable = false
    return makeVector4({ x = fx, y = fy, z = fz }), makeVector4({ x = tx, y = ty, z = tz })
  end
  if pcall(mod.fillVector, from, fx, fy, fz) and pcall(mod.fillVector, to, tx, ty, tz) then
    return from, to
  end
  mod.sweepVectorsMutable = false
  mod.sweepFrom, mod.sweepTo = nil, nil
  return makeVector4({ x = fx, y = fy, z = fz }), makeVector4({ x = tx, y = ty, z = tz })
end

local function makeNeutralQuaternion()
  if Quaternion and Quaternion.new then
    return Quaternion.new(0, 0, 0, 1)
  end

  return { i = 0, j = 0, k = 0, r = 1 }
end

local function makeEulerAngles(roll, pitch, yaw)
  if EulerAngles and EulerAngles.new then
    return EulerAngles.new(roll or 0, pitch or 0, yaw or 0)
  end

  return { roll = roll or 0, pitch = pitch or 0, yaw = yaw or 0 }
end

local function quaternionFromEuler(roll, pitch, yaw)
  local euler = makeEulerAngles(roll, pitch, yaw)

  if GetSingleton then
    local eulerSingleton = state.eulerSingleton
    if eulerSingleton == nil then
      local okSingleton, got = pcall(GetSingleton, "EulerAngles")
      if okSingleton and got and got.ToQuat then
        eulerSingleton = got
        state.eulerSingleton = got
      end
    end
    if eulerSingleton ~= nil then
      local okQuat, quat = pcall(eulerSingleton.ToQuat, eulerSingleton, euler)
      if okQuat and quat then
        return quat
      end
      state.eulerSingleton = nil
    end
  end

  if euler and euler.ToQuat then
    local okQuat, quat = safeCallQuiet(function()
      return euler:ToQuat()
    end)

    if okQuat and quat then
      return quat
    end
  end

  return makeNeutralQuaternion()
end

mod.quatRotate = function(i, j, k, r, vx, vy, vz)
  local tx = 2 * ((j * vz) - (k * vy))
  local ty = 2 * ((k * vx) - (i * vz))
  local tz = 2 * ((i * vy) - (j * vx))
  return vx + (r * tx) + ((j * tz) - (k * ty)),
    vy + (r * ty) + ((k * tx) - (i * tz)),
    vz + (r * tz) + ((i * ty) - (j * tx))
end

local function transformVectorByQuaternion(quat, vector)
  if GetSingleton then
    local quatSingleton = state.quatSingleton
    if quatSingleton == nil then
      local okSingleton, got = pcall(GetSingleton, "Quaternion")
      if okSingleton and got and got.Transform then
        quatSingleton = got
        state.quatSingleton = got
      end
    end
    if quatSingleton ~= nil then
      local okTransform, transformed = pcall(quatSingleton.Transform, quatSingleton, quat, vector)
      if okTransform and transformed then
        return transformed
      end
      state.quatSingleton = nil
    end
  end

  if quat and quat.Transform then
    local okTransform, transformed = safeCallQuiet(function()
      return quat:Transform(vector)
    end)

    if okTransform and transformed then
      return transformed
    end
  end

  local x, y, z = mod.quatRotate(vectorComponent(quat, "i", 0), vectorComponent(quat, "j", 0),
    vectorComponent(quat, "k", 0), vectorComponent(quat, "r", 1),
    vectorComponent(vector, "x", 0), vectorComponent(vector, "y", 0), vectorComponent(vector, "z", 0))
  return { x = x, y = y, z = z, w = vectorComponent(vector, "w", 0) }
end

local function clamp(value, minValue, maxValue)
  if value < minValue then
    return minValue
  end

  if value > maxValue then
    return maxValue
  end

  return value
end

local function normalizeDegrees(value)
  return ((value + 180) % 360) - 180
end

local function atan2(y, x)
  if math.atan2 then
    return math.atan2(y, x)
  end

  return math.atan(y, x)
end

local function approachValue(current, target, maxStep)
  local delta = target - current
  if math.abs(delta) <= maxStep then
    return target, delta
  end

  if delta > 0 then
    return current + maxStep, maxStep
  end

  return current - maxStep, -maxStep
end

local function lerpValue(startValue, endValue, progress)
  return startValue + ((endValue - startValue) * progress)
end

local function easeInOutCubic(progress)
  if progress < 0.5 then
    return 4 * progress * progress * progress
  end

  local shifted = (-2 * progress) + 2
  return 1 - ((shifted * shifted * shifted) / 2)
end

local function interpolateVector4(startValues, endValues, progress)
  return {
    x = lerpValue(startValues.x or 0, endValues.x or 0, progress),
    y = lerpValue(startValues.y or 0, endValues.y or 0, progress),
    z = lerpValue(startValues.z or 0, endValues.z or 0, progress),
    w = lerpValue(startValues.w or 1, endValues.w or 1, progress)
  }
end

local function cubicBezierVector4(p0, p1, p2, p3, t)
  local u = 1 - t
  local w0 = u * u * u
  local w1 = 3 * u * u * t
  local w2 = 3 * u * t * t
  local w3 = t * t * t
  return {
    x = (w0 * (p0.x or 0)) + (w1 * (p1.x or 0)) + (w2 * (p2.x or 0)) + (w3 * (p3.x or 0)),
    y = (w0 * (p0.y or 0)) + (w1 * (p1.y or 0)) + (w2 * (p2.y or 0)) + (w3 * (p3.y or 0)),
    z = (w0 * (p0.z or 0)) + (w1 * (p1.z or 0)) + (w2 * (p2.z or 0)) + (w3 * (p3.z or 0)),
    w = 1
  }
end

mod.easeTransitionPosition = function(progress, kind, power)
  local p = progress or 0
  if p < 0 then
    p = 0
  elseif p > 1 then
    p = 1
  end
  if not power or power < 1 then
    return easeInOutCubic(p)
  end
  if kind == "exit" then
    return p ^ power
  end
  return 1 - ((1 - p) ^ power)
end

mod.transitionSeat = function(eye, liftHeight)
  local distance = config.transitionSeatDistance or 0
  if not eye or distance <= 0 then
    return eye
  end
  local lead = config.transitionLiftLead or 0
  local lift = liftHeight or config.transitionLiftHeight or 0
  local length = math.sqrt((lead * lead) + (lift * lift))
  if length <= 0 then
    return { x = eye.x, y = eye.y, z = eye.z + distance, w = 1 }
  end
  return { x = eye.x, y = eye.y + (lead / length) * distance, z = eye.z + (lift / length) * distance, w = 1 }
end

mod.transitionArchLift = function(seat, target, eye)
  local liftMax = config.transitionLiftHeight or 1.0
  local liftMin = math.min(config.transitionLiftMin or 0.25, liftMax)
  local over = config.transitionArchOverHead
  if not seat or not target or not eye or not over or over <= 0 then
    return liftMax
  end
  local lead = config.transitionLiftLead or 0
  local y0 = seat.y or 0
  local yb = target.y or 0
  local eyeY = eye.y or 0
  local eyeZ = eye.z or 0
  if yb >= eyeY then
    return liftMin
  end
  local function curveY(t)
    local u = 1 - t
    return (u * u * u * y0) + (3 * u * u * t * (y0 + lead)) + (3 * u * t * t * yb) + (t * t * t * yb)
  end
  local lo, hi = 0.02, 0.98
  if curveY(lo) <= eyeY or curveY(hi) >= eyeY then
    return liftMax
  end
  for _ = 1, 32 do
    local mid = 0.5 * (lo + hi)
    if curveY(mid) > eyeY then
      lo = mid
    else
      hi = mid
    end
  end
  local t = 0.5 * (lo + hi)
  local u = 1 - t
  local a = (u * u * u) + (3 * u * u * t)
  local b = (3 * u * t * t) + (t * t * t)
  local c = 3 * t * u
  if c <= 0.001 then
    return liftMax
  end
  local lift = ((eyeZ + over) - (a * (seat.z or 0)) - (b * (target.z or 0))) / c
  if lift < liftMin then
    return liftMin
  elseif lift > liftMax then
    return liftMax
  end
  return lift
end

local function getPlayer()
  if not Game or not Game.GetPlayer then
    return nil
  end
  local seq = state.frameSeq or 0
  if state.playerFrame == seq and state.playerCached ~= nil then
    return state.playerCached
  end

  local ok, player = pcall(Game.GetPlayer)
  if ok and player then
    state.playerFrame = seq
    state.playerCached = player
    return player
  end

  return nil
end

mod.playerFrameRead = function(player, method)
  if not player then return nil end
  local seq = state.frameSeq or 0
  local memo = state.playerReadMemo
  if memo == nil then
    memo = { answers = {} }
    state.playerReadMemo = memo
  end
  local answers = memo.answers
  if memo.seq ~= seq or memo.player ~= player then
    memo.seq = seq
    memo.player = player
    for name in pairs(answers) do
      answers[name] = nil
    end
  end
  local v = answers[method]
  if v == nil then
    v = false
    local okFn, fn = pcall(mod.fieldOf, player, method)
    if okFn and fn then
      local okRead, r = pcall(fn, player)
      if okRead and r ~= nil then v = r end
    end
    answers[method] = v
  end
  if v == false then return nil end
  return v
end

local function getTransactionSystem()
  if not Game or not Game.GetTransactionSystem then
    return nil
  end

  local ok, transactionSystem = pcall(Game.GetTransactionSystem)
  if ok then
    return transactionSystem
  end

  return nil
end

local function getScriptableSystem(systemName)
  if not Game or not Game.GetScriptableSystemsContainer then
    return nil
  end
  local seq = state.frameSeq or 0
  local cache = state.systemCache
  if not cache then
    cache = {}
    state.systemCache = cache
  end
  if state.systemCacheSeq ~= seq then
    for name in pairs(cache) do
      cache[name] = nil
    end
    state.systemCacheSeq = seq
  end
  local hit = cache[systemName]
  if hit ~= nil then
    if hit == false then
      return nil
    end
    return hit
  end

  local okContainer, container = pcall(Game.GetScriptableSystemsContainer)
  if not okContainer or not container then
    cache[systemName] = false
    return nil
  end

  local names = mod.systemCNames
  if not names then
    names = {}
    mod.systemCNames = names
  end
  local cname = names[systemName]
  if cname == nil then
    cname = makeCName(systemName)
    names[systemName] = cname
  end
  local okSystem, system = mod.callMethod(container, "Get", cname)

  if okSystem and system then
    cache[systemName] = system
    return system
  end
  cache[systemName] = false
  return nil
end

local function getComponent(player, componentName)
  if not player then
    return nil
  end
  local seq = state.frameSeq or 0
  local cache = state.componentCache
  if not cache then
    cache = {}
    state.componentCache = cache
  end
  if state.componentCacheSeq ~= seq then
    for name in pairs(cache) do
      cache[name] = nil
    end
    state.componentCacheSeq = seq
  end
  local hit = cache[componentName]
  if hit ~= nil then
    if hit == false then
      return nil
    end
    return hit
  end

  local ok, component = mod.callMethod(player, "FindComponentByName", componentName)
  if not ok or not component then
    local names = mod.componentCNames
    if not names then
      names = {}
      mod.componentCNames = names
    end
    local cname = names[componentName]
    if cname == nil then
      cname = makeCName(componentName)
      names[componentName] = cname
    end
    ok, component = mod.callMethod(player, "FindComponentByName", cname)
  end

  if ok and component then
    cache[componentName] = component
    return component
  end
  cache[componentName] = false
  return nil
end

local function isVerifiedTppCamera()
  return state.verifiedCamera == "TPP"
end

local function isFreeLookActive()
  return state.freeLookHeld == true or state.idleOrbitActive == true
      or state.moveAligning == true
      or state.move360Present == true
      or state.stopFacingHold == true
      or state.frontHeld == true
      or state.onLadder == true
      or mod.knockdownHoldsOrbit()
end

local function resetBodyReadiness(reason)
  state.bodyReadiness = reason or "not checked"
  state.bodyReadinessTimer = 0
  state.bodyReadinessElapsed = 0
  state.nativeFullBodyReadyConsecutive = 0
  state.bodyResult = "PENDING"
  state.liveBodyOwnerFppEnabledAfterCount = 0
  state.liveBodyOwnerNativeTppFullBodyFoundCount = 0
  state.liveBodyOwnerNativeTppFullBodyEnabledCount = 0
  state.liveBodyOwnerNativeFullBodyCurrentlyEnabled = false
  state.liveBodyOwnerNativeArmFoundCount = 0
  state.liveBodyOwnerNativeArmEnabledCount = 0
end

local function refreshBodyReadinessFields(pending)
  local tppCameraOk = isVerifiedTppCamera()
  local tppRepresentationOk = state.enabled and tppCameraOk and state.tppHeadEquipped
  local nativeFullBodyFound = state.liveBodyOwnerNativeTppFullBodyFoundCount > 0
  local nativeFullBodyCurrentlyEnabled = state.liveBodyOwnerNativeTppFullBodyEnabledCount > 0
  local trueFppDisabled = state.liveBodyOwnerFppEnabledAfterCount == 0
    or state.liveBodyOwnerFppFoundCount == 0
  local runtimeOk = tppCameraOk
    and tppRepresentationOk
    and nativeFullBodyFound
    and nativeFullBodyCurrentlyEnabled
    and trueFppDisabled

  state.liveBodyOwnerNativeFullBodyCurrentlyEnabled = nativeFullBodyCurrentlyEnabled

  if pending then
    state.bodyResult = "PENDING"
  elseif runtimeOk then
    state.bodyResult = "PASS"
  else
    state.bodyResult = "FAIL"
  end
end

local function blockBodySwitchIfCameraUnverified(reason)
  if state.enabled and not isVerifiedTppCamera() then
    refreshBodyReadinessFields(false)
    return true
  end

  return false
end

local function trySetComponentEnabled(component, enabled)
  if not component then
    return false, "missing"
  end

  local okToggle = safeCallQuiet(function()
    return component:Toggle(enabled)
  end)

  if okToggle then
    return true, "Toggle"
  end

  for _, propertyName in ipairs({ "isEnabled", "enabled" }) do
    local okProperty, propertyValue = safeCallQuiet(function()
      component[propertyName] = enabled
      return component[propertyName]
    end)

    if okProperty and propertyValue == enabled then
      return true, propertyName
    end
  end

  return false, "toggle unavailable"
end

local function getTppCamera(player)
  local tppCamera = getComponent(player, 'tppCamera')
  return tppCamera
end

local function getFppCamera(player)
  return getComponent(player, 'camera')
end

local verifyCameraState
local applyVisibleRenderStackAfterVerifiedCamera
local finishFppRestore
local setTppHeadFacialMuted

mod.setField = function(t, k, v)
  t[k] = v
end

local function setCameraHeadingLock(camera, enabled)
  if not camera then
    return
  end
  pcall(mod.setField, camera, "headingLocked", enabled)
end

mod.setFreeLookLimits = function(camera)
  camera.yawMaxLeft = 3600
  camera.yawMaxRight = -3600
  camera.pitchMax = 100
  camera.pitchMin = -100
end

local function setCameraFreeLookLimits(camera)
  if not camera then
    return
  end
  pcall(mod.setFreeLookLimits, camera)
end

local function updatePlayerCameraHeadingLock(player, tppCamera)
  if state.verifiedCamera == "FAILED" or not mod.tppCameraIsRendering(player) then
    if state.headingLockOwned then
      state.headingLockOwned = false
      setCameraHeadingLock(getFppCamera(player), false)
      setCameraHeadingLock(tppCamera, false)
    end
    return
  end
  state.headingLockOwned = true
  local locked = isFreeLookActive()
  local fppCamera = getFppCamera(player)

  setCameraHeadingLock(fppCamera, locked)
  setCameraHeadingLock(tppCamera, locked)
  setCameraFreeLookLimits(tppCamera)
end

local isPlayerInAnyMenuUncached
local function isPlayerInAnyMenu()
  local seq = state.frameSeq or 0
  if state.inMenuSeq == seq then
    return state.inMenuCached
  end
  local inMenu = isPlayerInAnyMenuUncached()
  state.inMenuSeq = seq
  state.inMenuCached = inMenu
  return inMenu
end

function isPlayerInAnyMenuUncached()
  if Game and Game.GetSystemRequestsHandler then
    local handler = state.srHandler
    if handler == nil then
      local okHandler, got = pcall(Game.GetSystemRequestsHandler)
      if okHandler and got then
        handler = got
        state.srHandler = got
      end
    end
    if handler ~= nil then
      local okPaused, paused = mod.callMethod(handler, "IsGamePaused")
      state.gamePausedSeq = state.frameSeq
      state.gamePausedValue = okPaused and paused == true
      if not okPaused then
        state.srHandler = nil
      elseif paused then
        return true
      end
    end
  end

  if Game and Game.GetBlackboardSystem and Game.GetAllBlackboardDefs then
    local uiBb = state.uiBb
    if uiBb == nil then
      local okDefs, defs = pcall(function()
        local all = Game.GetAllBlackboardDefs()
        return all and all.UI_System or nil
      end)
      if okDefs and defs then
        local okBb, bb = pcall(function()
          return Game.GetBlackboardSystem():Get(defs)
        end)
        if okBb and bb then
          uiBb = bb
          state.uiBb = bb
          state.uiInMenuId = defs.IsInMenu
        end
      end
    end
    if uiBb ~= nil then
      local okMenu, inMenu = mod.callMethod(uiBb, "GetBool", state.uiInMenuId)
      if not okMenu then
        state.uiBb = nil
        state.uiInMenuId = nil
      elseif inMenu then
        return true
      end
    end
  end

  return false
end

local function getActionName(action)
  if not action or not ListenerAction or not ListenerAction.GetName then
    return nil
  end

  local okName, rawName = pcall(ListenerAction.GetName, action)

  if not okName or not rawName then
    return nil
  end

  if Game and Game.NameToString then
    local okString, actionName = pcall(Game.NameToString, rawName)

    if okString then
      return actionName
    end
  end

  return tostring(rawName)
end

local function getActionValue(action)
  if not action or not ListenerAction or not ListenerAction.GetValue then
    return 0
  end

  local okValue, value = pcall(ListenerAction.GetValue, action)

  if okValue and value ~= nil then
    return value
  end

  return 0
end

mod.handledActions = {
  mouse_x = true, mouse_y = true, CameraMouseX = true, CameraMouseY = true,
  right_stick_x = true, right_stick_y = true, CameraX = true, CameraY = true,
  left_stick_x = true, left_stick_y = true, MoveX = true, MoveY = true,
  world_map_menu_move_horizontal = true, world_map_menu_move_vertical = true,
  Forward = true, Back = true, Left = true, Right = true,
}

mod.move360CaptureNamed = function(action, actionName, actionValue)
  local m = state.move360
  if actionName == "MoveX" then
    m.rawX = tonumber(actionValue) or 0.0
  elseif actionName == "MoveY" then
    m.rawY = tonumber(actionValue) or 0.0
  elseif actionName == "Forward" then
    m.keyF = mod.move360PressEdge(action, actionValue)
  elseif actionName == "Back" then
    m.keyB = mod.move360PressEdge(action, actionValue)
  elseif actionName == "Left" then
    m.keyL = mod.move360PressEdge(action, actionValue)
  elseif actionName == "Right" then
    m.keyR = mod.move360PressEdge(action, actionValue)
  end
end

mod.move360Capture = function(action)
  local actionName = getActionName(action)
  if actionName == "MoveX" or actionName == "MoveY" or actionName == "Forward" or actionName == "Back"
     or actionName == "Left" or actionName == "Right" then
    mod.move360CaptureNamed(action, actionName, getActionValue(action))
  end
end

mod.move360PressEdge = function(action, actionValue)
  local kind = nil
  if action and ListenerAction and ListenerAction.GetType then
    local okType, rawType = pcall(ListenerAction.GetType, action)
    if okType and rawType ~= nil then
      if Game and Game.NameToString then
        local okName, name = pcall(Game.NameToString, rawType)
        if okName and name ~= nil and name ~= "" then kind = tostring(name) end
      end
      if kind == nil then kind = tostring(rawType) end
    end
  end
  if kind then
    if string.find(kind, "PRESSED", 1, true) then return 1 end
    if string.find(kind, "RELEASED", 1, true) then return 0 end
  end
  return (math.abs(actionValue or 0) > 0.5) and 1 or 0
end

local function setDigitalMove(actionName, actionValue)
  local pressed = math.abs(actionValue or 0) > 0.01

  if actionName == "Forward" then
    state.moveForward = pressed
    if not pressed then state.moveKeyUpSeen = true end
    return true
  end

  if actionName == "Back" then
    state.moveBack = pressed
    if not pressed then state.moveKeyUpSeen = true end
    return true
  end

  if actionName == "Left" then
    state.moveLeft = pressed
    if not pressed then state.moveKeyUpSeen = true end
    return true
  end

  if actionName == "Right" then
    state.moveRight = pressed
    if not pressed then state.moveKeyUpSeen = true end
    return true
  end

  return false
end

mod.clearDigitalMoveLatches = function(reason)
  state.moveForward = false
  state.moveBack = false
  state.moveLeft = false
  state.moveRight = false
  state.moveKeyUpSeen = false
  state.moveReleaseEdge = false
  state.idleOrbitTrusted = false
  state.analogLastMag = 0
end

mod.analogSampleDelivered = function()
  local x = state.analogX or 0
  local y = state.analogY or 0
  local mag = math.sqrt((x * x) + (y * y))
  local dz = config.camera.movementDeadzone
  if mag <= dz and (state.analogLastMag or 0) > dz then
    state.moveKeyUpSeen = true
  end
  state.analogLastMag = mag
end

mod.gameCameraMoveSeen = function(action)
  local name = getActionName(action)
  if name == "Forward" or name == "Back" or name == "Left" or name == "Right" or name == "MoveX" or name == "MoveY"
     or name == "left_stick_x" or name == "left_stick_y" then
    local value = tonumber(getActionValue(action)) or 0
    local held = math.abs(value) > config.camera.movementDeadzone
    if held then
      state.gameCameraMoveAt = state.frameClock or 0
    end
    local keys = state.gameCameraHeldKeys
    if keys == nil then
      keys = {}
      state.gameCameraHeldKeys = keys
    end
    if held ~= (keys[name] == true) then
      keys[name] = held or nil
      state.gameCameraHeldCount = (state.gameCameraHeldCount or 0) + (held and 1 or -1)
    end
  end
end

local function handlePlayerAction(action)
  if not state.enabled or isPlayerInAnyMenu() then
    if state.gameCameraHold ~= nil then
      mod.gameCameraMoveSeen(action)
    end
    if config.camera.move360 then
      mod.move360Capture(action)
    end
    return
  end

  local actionName = getActionName(action)
  if not actionName or not mod.handledActions[actionName] then
    return
  end
  local actionValue = getActionValue(action)
  mod.move360CaptureNamed(action, actionName, actionValue)

  if actionName == "mouse_x" then
    state.lookX = state.lookX + (config.camera.invertX and -actionValue or actionValue)
    return
  end
  if actionName == "mouse_y" then
    state.lookY = state.lookY + (config.camera.invertY and -actionValue or actionValue)
    return
  end
  if actionName == "right_stick_x" then
    state.controllerLookX = state.controllerLookX + (config.camera.invertX and -actionValue or actionValue)
    return
  end
  if actionName == "right_stick_y" then
    state.controllerLookY = state.controllerLookY + (config.camera.invertY and -actionValue or actionValue)
    return
  end

  if actionName == "CameraMouseX" then
    state.lookXCamera = state.lookXCamera + (config.camera.invertX and -actionValue or actionValue)
    return
  end
  if actionName == "CameraMouseY" then
    state.lookYCamera = state.lookYCamera + (config.camera.invertY and -actionValue or actionValue)
    return
  end
  if actionName == "CameraX" then
    state.controllerLookXCamera = state.controllerLookXCamera + (config.camera.invertX and -actionValue or actionValue)
    return
  end
  if actionName == "CameraY" then
    state.controllerLookYCamera = state.controllerLookYCamera + (config.camera.invertY and -actionValue or actionValue)
    return
  end

  if setDigitalMove(actionName, actionValue) then
    return
  end

  if actionName == "left_stick_x" or actionName == "MoveX" or actionName == "world_map_menu_move_horizontal" then
    state.analogX = actionValue
    state.analogTimer = config.camera.analogHoldTime
    mod.analogSampleDelivered()
    return
  end
  if actionName == "left_stick_y" or actionName == "MoveY" or actionName == "world_map_menu_move_vertical" then
    state.analogY = actionValue
    state.analogTimer = config.camera.analogHoldTime
    mod.analogSampleDelivered()
  end
end

local function observePlayerActions()
  if state.observedActions or not Observe then
    return
  end

  local okObs = pcall(function()
    Observe('PlayerPuppet', 'OnAction', function(_, action)
      pcall(handlePlayerAction, action)
    end)
  end)
  if okObs then
    state.observedActions = true
  end
end

mod.observeUiReady = function()
  if state.observedUiReady or not Observe then
    return
  end
  local ok = pcall(function()
    Observe('QuestTrackerGameController', 'OnInitialize', function()
      if state.uiReadyAt == nil then
        state.uiReadyAt = state.modClock or 0
      end
    end)
  end)
  if ok then
    state.observedUiReady = true
  end
end

mod.onTakeOverRepresentation = function(enable)
  local player = getPlayer()
  if not player then
    return
  end
  local open = enable and true or false
  if open and (state.enabled or state.requestedMode == "TPP" or state.cameraTransition ~= nil) then
    open = mod.beginTakeoverFppHandoff(player) and true or false
  end
  if not enable then
    mod.endTakeoverFppHandoff("takeover end")
  end
  local why = open and ((state.takeoverFppHandoff and "takeover edge (handed to first person)") or "takeover edge (first person)")
    or (enable and "takeover edge (third person live)" or "takeover end")
  if open then mod.noteTakeoverWindow() end
  mod.setTppTakeoverWrapper(player, open, why)
  mod.setTppVanillaRep(player, open, why)
end

mod.observeTakeOverControl = function()
  if state.observedTakeOver or not Observe then
    return
  end
  local ok = pcall(function()
    Observe('TakeOverControlSystem', 'EnablePlayerTPPRepresenation', function(_, enable)
      pcall(mod.onTakeOverRepresentation, enable)
    end)
  end)
  if ok then
    state.observedTakeOver = true
  end
end

mod.loadSexNote = function(name, female)
  state.loadSexName, state.loadSexAsk, state.loadSexCancel = name, female, nil
end

mod.observeLoads = function()
  if state.observedLoads or not Observe then
    return
  end
  state.observedLoads = true
  local function watch(class, method, handler)
    pcall(Observe, class, method, function(owner, argument)
      pcall(handler, owner, argument)
    end)
  end
  watch('LoadGameMenuGameController', 'LoadGame', function(_, item)
    local name = item.m_metadata.internalName
    if type(name) == "string" and name ~= "" then
      mod.loadSexNote(name, nil)
    end
  end)
  watch('LoadGameMenuGameController', 'OnLoadSaveInGameCanceled', function()
    state.loadSexCancel = true
  end)
  watch('SingleplayerMenuGameController', 'OnSaveMetadataReady', function(_, info)
    if info.saveIndex == 0 then
      local name = info.internalName
      state.loadSexContinue = (type(name) == "string" and name ~= "") and name or nil
    end
  end)
  watch('SingleplayerMenuGameController', 'HandleMenuItemActivate', function(menu, data)
    local action = data.action
    local word = tostring(action)
    local okValue, value = pcall(mod.fieldOf, action, "value")
    if okValue and value ~= nil then
      word = word .. " " .. tostring(value)
    end
    if string.find(word, "QuickLoad", 1, true) == nil then
      return
    end
    if menu.m_isModded == true and (tonumber(menu.m_savesCount) or 0) > 0 and state.loadSexContinue ~= nil then
      mod.loadSexNote(state.loadSexContinue, nil)
    end
  end)
  watch('characterCreationSummaryMenu', 'OnOutroComplete', function(menu)
    local okMale, male = mod.callMethod(menu.m_characterCustomizationState, "IsBodyGenderMale")
    if okMale and type(male) == "boolean" then
      mod.loadSexNote(nil, not male)
    end
  end)
end

local function isMalePlayer(player, puppetKey)
  if not player then
    return false
  end
  if state.playerIsMale ~= nil then
    return state.playerIsMale
  end
  if not player.GetResolvedGenderName then
    return false
  end

  local ok, gender = pcall(function()
    return player:GetResolvedGenderName()
  end)

  if not ok then
    return false
  end

  if string.find(tostring(gender), "ale", 1, true) == nil then
    return false
  end
  state.playerIsMale = (string.find(tostring(gender), "Female") == nil)
  if puppetKey == nil then
    local okKey, key = pcall(mod.spatialAudioPuppetKey, player)
    puppetKey = okKey and key or nil
  end
  state.redirectSexKey = puppetKey
  if state.lastSexFemale ~= not state.playerIsMale then
    state.lastSexFemale = not state.playerIsMale
    mod.nativeSettingsDirty, mod.nativeSettingsSaveTimer = true, 0
  end
  return state.playerIsMale
end

mod.gameTppHeadRecord = function(player)
  if isMalePlayer(player) then
    return "Items.PlayerMaTppHead"
  end
  return "Items.PlayerWaTppHead"
end

local function getTppHeadRecord(player)
  if mod.tppHeadCloneMissing then
    return mod.gameTppHeadRecord(player)
  end
  if isMalePlayer(player) then
    return "Items.ImmersiveThirdPersonMaTppHead"
  end
  return "Items.ImmersiveThirdPersonWaTppHead"
end

local function getGameItemID(itemRecord)
  if not GetSingleton then
    return nil
  end

  local okSingleton, gameItemID = safeCallQuiet(function()
    return GetSingleton('gameItemID')
  end)

  if not okSingleton or not gameItemID or not gameItemID.FromTDBID then
    return nil
  end

  local okItem, itemID = safeCallQuiet(function()
    return gameItemID:FromTDBID(makeTweakDBID(itemRecord))
  end)

  if okItem then
    return itemID
  end

  return nil
end

local function addItemToInventory(player, transactionSystem, itemRecord, itemID)
  if transactionSystem and transactionSystem.HasItem and itemID then
    local okHasItem, hasItem = safeCallQuiet(function()
      return transactionSystem:HasItem(player, itemID)
    end)

    if okHasItem and hasItem then
      return true
    end
  end

  if not Game or not Game.AddToInventory then
    return false
  end

  safeCall("Game.AddToInventory(" .. itemRecord .. ")", function()
    return Game.AddToInventory(itemRecord, 1)
  end)

  return true
end

local function equipItemToSlot(player, itemRecord, slotRecord)
  local transactionSystem = getTransactionSystem()
  local itemID = getGameItemID(itemRecord)

  if not transactionSystem or not itemID or not transactionSystem.AddItemToSlot then
    return false
  end

  addItemToInventory(player, transactionSystem, itemRecord, itemID)

  local okCall, nativeOk = safeCall("TransactionSystem:AddItemToSlot(" .. itemRecord .. " -> " .. slotRecord .. ")", function()
    return transactionSystem:AddItemToSlot(player, makeTweakDBID(slotRecord), itemID)
  end)

  return okCall and nativeOk ~= false
end

local function removeTppHead(player)
  if state.takeoverFppHandoff then
    return false
  end
  local transactionSystem = getTransactionSystem()
  if not transactionSystem or not transactionSystem.RemoveItemFromSlot then
    return false
  end

  local okCall, nativeOk = safeCall("TransactionSystem:RemoveItemFromSlot(AttachmentSlots.TppHead)", function()
    return transactionSystem:RemoveItemFromSlot(player, makeTweakDBID('AttachmentSlots.TppHead'), true, true, true)
  end)
  local removed = okCall and nativeOk ~= false
  if removed then
    state.tppHeadEquipped = false
  end
  return removed
end

local function equipTppHead(player)
  removeTppHead(player)

  if not mod.tppHeadCloneRead then
    local clone = getTppHeadRecord(player)
    local okRecord, record = pcall(function()
      return TweakDB:GetRecord(clone)
    end)
    if okRecord then
      mod.tppHeadCloneRead = true
      if record == nil then
        mod.tppHeadCloneMissing = true
      end
    end
  end
  local itemRecord = getTppHeadRecord(player)
  local ok = equipItemToSlot(player, itemRecord, "AttachmentSlots.TppHead")
  state.tppHeadEquipped = ok

  return ok
end

local getVisibleRenderBridge
local getTppHeadItemEntity
local autoReadPsmInt

local function getTppHeadSlotOwner(player)
  local transactionSystem = getTransactionSystem()
  if not transactionSystem or not transactionSystem.GetItemInSlot then
    return "unknown"
  end
  local ok, item = safeCallQuiet(function()
    return transactionSystem:GetItemInSlot(player, makeTweakDBID("AttachmentSlots.TppHead"))
  end)
  if not ok then
    return "unknown"
  end
  if item == nil then
    return "empty"
  end
  local okHash, isOurs = safeCallQuiet(function()
    local itemId = item:GetItemID()
    if itemId == nil or itemId.id == nil then
      return false
    end
    local ourId = makeTweakDBID(getTppHeadRecord(player))
    if ourId ~= nil and itemId.id.hash == ourId.hash then
      return true
    end
    local gameId = makeTweakDBID(mod.gameTppHeadRecord(player))
    return gameId ~= nil and itemId.id.hash == gameId.hash
  end)
  if not okHash then
    return "unknown"
  end
  return isOurs and "ours" or "game"
end

local function removeTppHeadIfOurs(player, reason)
  local owner = getTppHeadSlotOwner(player)
  if owner == "ours" then
    if not removeTppHead(player) then
      return false
    end
    local after = getTppHeadSlotOwner(player)
    if after == "ours" or after == "unknown" then
      return false
    end
    return true
  end
  if owner == "unknown" then
    return false
  end
  state.tppHeadEquipped = false
  return true
end

local function handMirrorHeadToGame(player)
  if state.takeoverFppHandoff then
    return false
  end
  if mod.outsideBody() then
    return false
  end
  removeTppHeadIfOurs(player, "mirror hand-back")
  local ok = equipItemToSlot(player, "Items.PlayerFppHead", "AttachmentSlots.TppHead")
  state.tppHeadEquipped = false
  state.pendingMirrorHeadVerify = { delay = 0.10, attempts = 0, maxAttempts = 10,
                                    epoch = state.switchEpoch }
  return ok
end

mod.ensureEngineFppHead = function(player, reason)
  if state.takeoverFppHandoff then
    return true
  end
  if mod.outsideBody() then
    return true
  end
  local owner = getTppHeadSlotOwner(player)
  if owner == "unknown" then
    return false
  end
  if owner == "ours" then
    removeTppHead(player)
    owner = getTppHeadSlotOwner(player)
    if owner == "unknown" then
      return false
    end
    if owner == "ours" then
      return false
    end
  end
  if owner == "empty" then
    equipItemToSlot(player, "Items.PlayerFppHead", "AttachmentSlots.TppHead")
    owner = getTppHeadSlotOwner(player)
    if owner == "unknown" then
      return false
    end
  end
  state.tppHeadEquipped = (owner == "ours")
  return owner ~= "ours"
end

mod.updatePhotoModeHeadRestore = function()
  local job = state.photoModeHeadRestore
  if not job then
    return
  end
  if not state.enabled then
    state.photoModeHeadRestore = nil
    return
  end
  if mod.outsideBody() then
    state.photoModeHeadRestore = nil
    return
  end
  local now = state.modClock or 0
  if now < (job.at or 0) then
    return
  end
  job.passes = (job.passes or 0) + 1
  local player = getPlayer()
  local owner = player and getTppHeadSlotOwner(player) or "unknown"
  if owner == "game" then
    if not job.muteArmed then
      job.muteArmed = true
      state.pendingFacialMute = { delay = 0.25, attempts = 0 }
    end
  elseif owner ~= "ours" and owner ~= "unknown" then
    equipTppHead(player)
    state.pendingFacialMute = { delay = 0.50, attempts = 0 }
  end
  if job.passes >= 3 or (owner ~= "unknown" and job.passes >= 2) then
    state.photoModeHeadRestore = nil
  else
    job.at = now + 0.50
  end
end

local function updateMirrorHeadVerify(delta)
  local pending = state.pendingMirrorHeadVerify
  if not pending then
    return
  end
  if state.takeoverFppHandoff then
    state.pendingMirrorHeadVerify = nil
    return
  end
  if mod.outsideBody() then
    state.pendingMirrorHeadVerify = nil
    return
  end
  if pending.epoch and pending.epoch ~= state.switchEpoch then
    state.pendingMirrorHeadVerify = nil
    return
  end
  pending.delay = (pending.delay or 0) - (delta or 0)
  if pending.delay > 0 then
    return
  end
  pending.delay = 0.10
  pending.attempts = (pending.attempts or 0) + 1
  local player = getPlayer()
  if player then
    local owner = getTppHeadSlotOwner(player)
    if owner == "ours" then
      removeTppHead(player)
    elseif owner == "empty" and pending.attempts >= 5 and not pending.lastResortDone then
      pending.lastResortDone = true
      equipItemToSlot(player, "Items.PlayerFppHead", "AttachmentSlots.TppHead")
    end
  end
  if pending.attempts >= (pending.maxAttempts or 10) then
    state.pendingMirrorHeadVerify = nil
  end
end

local function cnameToNameString(value)
  local text = tostring(value)
  local commentName = string.match(text, "%-%-%[%[%s*(.-)%s*%-%-%]%]")
  if commentName and commentName ~= "" then
    return commentName
  end

  local quotedName = string.match(text, 'CName%("([^"]+)"%)')
  if quotedName and quotedName ~= "" then
    return quotedName
  end

  return text
end

function getVisibleRenderBridge()
  return getScriptableSystem("TPPCameraVisibleRenderBridge")
end

mod.fieldOf = function(obj, key)
  return obj[key]
end

mod.callMethod = function(obj, name, ...)
  if obj == nil then return false, nil end
  local okFn, fn = pcall(mod.fieldOf, obj, name)
  if not okFn or not fn then return false, nil end
  return safeCallQuiet(fn, obj, ...)
end

mod.callGlobal = function(tbl, name, ...)
  if tbl == nil then return false, nil end
  local okFn, fn = pcall(mod.fieldOf, tbl, name)
  if not okFn or not fn then return false, nil end
  return safeCallQuiet(fn, ...)
end

mod.bridgeCall = function(method, ...)
  local bridge = getVisibleRenderBridge()
  if not bridge then return true, nil end
  local okFn, fn = pcall(mod.fieldOf, bridge, method)
  if not okFn then return false, nil end
  if not fn then return true, nil end
  return safeCallQuiet(fn, bridge, ...)
end

mod.bridgeCallLanded = function(method, ...)
  local bridge = getVisibleRenderBridge()
  if not bridge then return true, nil end
  local okFn, fn = pcall(mod.fieldOf, bridge, method)
  if not okFn then return false, nil end
  if not fn then return true, nil end
  local ok = safeCallQuiet(fn, bridge, ...)
  if ok then return true, true end
  return false, nil
end

mod.getNotifySystem = function()
  local system = getScriptableSystem("TPPCameraNotifySystem")
  if system and system.NotifyDeferredToggle then
    return system
  end
  return nil
end

mod.profileBlendSeconds = 0.60

mod.profileBlendKeys = { "x", "y", "z", "fov", "shoulder", "vertical" }

mod.profileBlendLive = function(key)
  if key == "x" then return config.tppCamera.x end
  if key == "y" then return config.tppCamera.y end
  if key == "z" then return config.tppCamera.z end
  if key == "fov" then return config.fov end
  if key == "shoulder" then return config.orbitAngle or 0 end
  return config.verticalAngle or 0
end

mod.profileBlendSet = function(key, value)
  if key == "x" then config.tppCamera.x = value
  elseif key == "y" then config.tppCamera.y = value
  elseif key == "z" then config.tppCamera.z = value
  elseif key == "fov" then config.fov = value
  elseif key == "shoulder" then config.orbitAngle = value
  else config.verticalAngle = value end
end

mod.profileBlendEpsilon = function(key)
  if key == "fov" then return 0.5 end
  return 1e-4
end

mod.profileBlendChosen = function(key)
  local b = state.profileBlend
  if b ~= nil and b.expected[key] ~= nil then
    if math.abs((tonumber(mod.profileBlendLive(key)) or 0) - b.expected[key]) <= mod.profileBlendEpsilon(key) then
      return b.to[key]
    end
    b.expected[key] = nil
  end
  return mod.profileBlendLive(key)
end

mod.profileApplyScalars = function(prof)
  config.camera.sensitivityScale = clamp(finiteNumber(prof.sens, 1.0), 0.2, 3.0)
  config.switchSpeedScale = clamp(finiteNumber(prof.speed, 1.0), 0.5, 2.5)
end

mod.profileRanges = { fov = { 20, 120 }, shoulder = { -60, 60 }, vertical = { -30, 30 } }
mod.profileClampKey = function(key, value)
  local range = mod.profileRanges[key]
  if range == nil then return value end
  if key == "fov" then value = math.floor(value + 0.5) end
  return clamp(value, range[1], range[2])
end

mod.profileBlendStart = function(prof)
  mod.profileApplyScalars(prof)
  local from, to, expected, moves = {}, {}, {}, false
  for _, key in ipairs(mod.profileBlendKeys) do
    local live = mod.profileBlendLive(key)
    local target = finiteNumber(prof[key], (key == "shoulder" or key == "vertical") and 0 or live)
    target = mod.profileClampKey(key, target)
    from[key], to[key], expected[key] = live, target, live
    if math.abs(target - (tonumber(live) or 0)) > mod.profileBlendEpsilon(key) then moves = true end
  end
  if not moves or (not state.enabled and state.cameraTransition == nil) then
    state.profileBlend = nil
    for _, key in ipairs(mod.profileBlendKeys) do mod.profileBlendSet(key, to[key]) end
    return
  end
  state.profileBlend = { t = 0, dur = mod.profileBlendSeconds, from = from, to = to, expected = expected }
end

mod.updateProfileBlend = function(delta)
  local b = state.profileBlend
  if b == nil then return end
  if state.cameraTransition ~= nil then
    return
  end
  if not state.enabled then
    for _, key in ipairs(mod.profileBlendKeys) do
      local chosen = mod.profileBlendChosen(key)
      if b.expected[key] ~= nil then mod.profileBlendSet(key, chosen) end
    end
    state.profileBlend = nil
    return
  end
  local dur = (tonumber(b.dur) or 0) > 0 and b.dur or mod.profileBlendSeconds
  b.t = (b.t or 0) + math.max(0, tonumber(delta) or 0)
  local done = b.t >= dur
  local eased = easeInOutCubic(math.min(b.t / dur, 1.0))
  local riding = false
  for _, key in ipairs(mod.profileBlendKeys) do
    local want = b.expected[key]
    if want ~= nil then
      if math.abs((tonumber(mod.profileBlendLive(key)) or 0) - want) > mod.profileBlendEpsilon(key) then
        b.expected[key] = nil
      else
        local value = lerpValue(b.from[key], b.to[key], eased)
        if key == "fov" then value = math.floor(value + 0.5) end
        if done then value = b.to[key] end
        mod.profileBlendSet(key, value)
        b.expected[key] = value
        riding = true
      end
    end
  end
  if done or not riding then state.profileBlend = nil end
end

mod.profileCapture = function(prof)
  prof.x = mod.profileBlendChosen("x")
  prof.y = mod.profileBlendChosen("y")
  prof.z = mod.profileBlendChosen("z")
  prof.fov = mod.profileBlendChosen("fov")
  prof.shoulder = mod.profileBlendChosen("shoulder")
  prof.vertical = mod.profileBlendChosen("vertical")
  prof.sens = config.camera.sensitivityScale or 1.0
  prof.speed = config.switchSpeedScale or 1.0
end

mod.profileApply = function(prof)
  config.tppCamera.x = finiteNumber(prof.x, config.tppCamera.x)
  config.tppCamera.y = finiteNumber(prof.y, config.tppCamera.y)
  config.tppCamera.z = finiteNumber(prof.z, config.tppCamera.z)
  config.fov = mod.profileClampKey("fov", finiteNumber(prof.fov, config.fov or 60))
  config.orbitAngle = mod.profileClampKey("shoulder", finiteNumber(prof.shoulder, 0))
  config.verticalAngle = mod.profileClampKey("vertical", finiteNumber(prof.vertical, 0))
  mod.profileApplyScalars(prof)
end

mod.profileSwitch = function(newIdx, source)
  local cp = config.cameraProfiles
  newIdx = math.max(1, math.min(5, math.floor(tonumber(newIdx) or 1)))
  if newIdx == cp.active then return end
  mod.profileCapture(cp.profiles[cp.active])
  mod.profileBlendStart(cp.profiles[newIdx])
  cp.active = newIdx
  mod.notifyProfileSwitched(newIdx)
  mod.nativeSettingsPushAll()
  mod.nativeSettingsMarkDirty()
end

mod.notifyProfileSwitched = function(idx)
  if config.notify.profileSwitch == false then return end
  mod.callMethod(mod.getNotifySystem(), "NotifyProfileSwitched", "Camera profile " .. tostring(idx))
end

mod.profileLoadoutItems = { "Camera 1-2", "Camera 1-3", "Camera 1-4", "Camera 1-5" }

mod.profileLoadoutSet = function(count, source)
  local cp = config.cameraProfiles
  count = math.max(2, math.min(5, math.floor(tonumber(count) or 5)))
  if count == cp.hotkeyCount then return false end
  cp.hotkeyCount = count
  mod.nativeSettingsPushAll()
  mod.nativeSettingsMarkDirty()
  return true
end

mod.profileStep = function(step, source)
  local cp = config.cameraProfiles
  local s = step or 1
  local now = state.modClock or 0
  if state.profileStepSource ~= nil and state.profileStepSource ~= source and state.profileStepDir == s
      and (now - (state.profileStepAt or -1)) < 0.25 then
    return
  end
  state.profileStepSource, state.profileStepDir, state.profileStepAt = source, s, now
  local n = math.max(2, math.min(5, math.floor(tonumber(cp.hotkeyCount) or 5)))
  local cur = cp.active or 1
  local idx
  if cur > n then
    idx = (s > 0) and 1 or n
  else
    idx = ((cur - 1) + s) % n + 1
  end
  mod.profileSwitch(idx, source)
end

mod.profilesSerialize = function()
  local cp = config.cameraProfiles
  mod.profileCapture(cp.profiles[cp.active])
  local rows = {}
  for i = 1, 5 do
    local pr = cp.profiles[i]
    rows[#rows + 1] = string.format(
      "    { x = %.4f, y = %.4f, z = %.4f, fov = %.1f, shoulder = %.1f, vertical = %.1f, sens = %.2f, speed = %.2f }",
      pr.x or mod.profileDefaults.x, pr.y or mod.profileDefaults.y, pr.z or mod.profileDefaults.z,
      pr.fov or mod.profileDefaults.fov, pr.shoulder or 0, pr.vertical or 0,
      pr.sens or 1.0, pr.speed or 1.0)
  end
  return "  cameraProfiles = { active = " .. (cp.active or 1)
    .. ", hotkeyCount = " .. (cp.hotkeyCount or 5) .. ", profiles = {\n"
    .. table.concat(rows, ",\n") .. "\n  } },\n"
end

mod.motionProfileCapture = function(row)
  for _, key in ipairs(mod.motionProfileKeys) do
    row[key] = config.cameraMotion[key]
  end
end

mod.motionProfileFill = function(target, source)
  for _, key in ipairs(mod.motionProfileKeys) do
    local value = source[key]
    if mod.motionScalars[key] then
      local lowest, highest = mod.motionScalarRange(key)
      target[key] = clamp(finiteNumber(value, target[key]), lowest, highest)
    elseif key == "motionStrength" then
      target[key] = clamp(finiteNumber(value, target[key]), 0.0, 5.0)
    elseif value ~= nil then
      target[key] = value and true or false
    end
  end
end

mod.motionProfileApply = function(row)
  mod.motionProfileFill(config.cameraMotion, row)
end

mod.motionProfileSwitch = function(newIdx, source)
  local mp = config.motionProfiles
  newIdx = math.max(1, math.min(3, math.floor(tonumber(newIdx) or 1)))
  if newIdx == mp.active then return end
  mod.motionProfileCapture(mp.profiles[mp.active])
  mod.motionProfileApply(mp.profiles[newIdx])
  mp.active = newIdx
  state.nativeSettingsGroupsDirty = true
  mod.nativeSettingsPushAll()
  mod.nativeSettingsMarkDirty()
end

mod.motionProfilesSerialize = function()
  local mp = config.motionProfiles
  mod.motionProfileCapture(mp.profiles[mp.active])
  local rows = {}
  for i = 1, 3 do
    local parts = {}
    for _, key in ipairs(mod.motionProfileKeys) do
      local value = mp.profiles[i][key]
      if type(value) == "number" then
        parts[#parts + 1] = key .. " = " .. string.format("%.2f", value)
      else
        parts[#parts + 1] = key .. " = " .. (value and "true" or "false")
      end
    end
    rows[#rows + 1] = "    { " .. table.concat(parts, ", ") .. " }"
  end
  return "  motionProfiles = { active = " .. (mp.active or 1) .. ", profiles = {\n"
    .. table.concat(rows, ",\n") .. "\n  } },\n"
end

mod.nativeSettingsPushAll = function()
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  if not nativeSettings or not nativeSettings.setOption or not O then return end
  local now = mod.nativeSettingsSnapshot()
  for key, value in pairs(now) do
    if O[key] then
      mod.nativeSettingsSuppress = true
      pcall(nativeSettings.setOption, O[key], value)
      mod.nativeSettingsSuppress = false
    end
  end
end

mod.notifySwitched = function(tpp)
  if not config.notify.switchConfirm then return end
  mod.callMethod(mod.getNotifySystem(), "NotifySwitched", tpp and true or false)
end

mod.notifyUnavailable = function(text)
  mod.callMethod(mod.getNotifySystem(), "NotifyUnavailable", tostring(text))
end

mod.notifyBlockedToggle = function(text)
  mod.callMethod(mod.getNotifySystem(), "NotifyBlockedToggle", tostring(text))
end

mod.notifyDeferredToggle = function(situation, wantsTpp)
  if not config.notify.cameraBlocked then
    return
  end
  local system = mod.getNotifySystem()
  mod.callMethod(system, "NotifyDeferredToggle", tostring(situation), wantsTpp and true or false)
  mod.showHiddenNotice(system)
end

mod.notifyGameHoldsCamera = function(wantsTpp)
  local text = "The game holds the camera: third person returns when it lets go."
  if wantsTpp == false then text = "The game holds the camera: first person applies when it lets go." end
  if config.notify.cameraBlocked then
    mod.notifyUnavailable(text)
  end
end

mod.parkFaultNotice = function(text)
  local queue = state.faultQueue
  if queue then
    for index = #queue, 1, -1 do
      if queue[index] == text then table.remove(queue, index) end
    end
  end
  local pending = state.pendingFaultNotice
  if pending and pending ~= text then
    queue = queue or {}
    state.faultQueue = queue
    local queued = false
    for index = 1, #queue do
      if queue[index] == pending then
        queued = true
        break
      end
    end
    if not queued and #queue < 8 then
      queue[#queue + 1] = pending
    end
  end
  state.pendingFaultNotice = text
  state.faultNotifyAttempts = 0
end

mod.pluginMissingNotice = "Immersive Third Person: the mod's RED4ext plugin (ImmersiveThirdPerson.dll) is missing - reinstall the mod; until then V's head can fade when the camera comes close, V can sprint only in the direction the camera faces, and the Pickup range slider does nothing"
mod.notePluginMissing = function()
  if state.pluginMissing then return end
  state.pluginMissing = true
  mod.parkFaultNotice(mod.pluginMissingNotice)
end

mod.pluginStatusNatives = { "ITPHeadGuardIsReady", "ITPMove360Status", "ITPLootRangeStatus" }
mod.pluginAnswers = function()
  for index = 1, #mod.pluginStatusNatives do
    if mod.callGlobal(Game, mod.pluginStatusNatives[index]) then return true end
  end
  return false
end

mod.pluginHeartbeat = function(delta)
  local beat = state.pluginBeatFn
  if beat == nil then
    local wait = (state.pluginBeatWait or 0) - math.max(delta or 0, 0)
    state.pluginBeatWait = wait
    if wait > 0 then return end
    state.pluginBeatWait = 1.0
    local okFn, fn = pcall(mod.fieldOf, Game, "ITPPluginHeartbeat")
    if not okFn or not fn then return end
    beat = fn
    state.pluginBeatFn = fn
  end
  if not pcall(beat) then
    state.pluginBeatFn = nil
    state.pluginBeatWait = 1.0
  end
end

mod.legacyPluginFolders = {
  { bit = 1, folder = "red4ext/plugins/ImmersiveThirdPersonHeadGuard" },
  { bit = 2, folder = "red4ext/plugins/ImmersiveThirdPersonLootRange" },
  { bit = 4, folder = "red4ext/plugins/ImmersiveThirdPersonMove360" },
}
mod.noteLegacyPlugins = function()
  if state.legacyPluginsChecked then return end
  state.legacyPluginsChecked = true
  local ok, mask = mod.callGlobal(Game, "ITPPluginLegacyMask")
  mask = ok and math.floor(tonumber(mask) or 0) or 0
  if mask <= 0 then return end
  local folders = {}
  for _, row in ipairs(mod.legacyPluginFolders) do
    if math.floor(mask / row.bit) % 2 == 1 then folders[#folders + 1] = row.folder end
  end
  if #folders == 0 then return end
  mod.parkFaultNotice("Immersive Third Person: a plugin from an older install is still in the game folder - delete "
    .. table.concat(folders, " and ") .. " (keep red4ext/plugins/ImmersiveThirdPerson); until then those features run"
    .. " without this version's fixes")
end

mod.nextFaultNotice = function()
  local queue = state.faultQueue
  state.pendingFaultNotice = queue and table.remove(queue, 1) or nil
  state.faultNotifyFor = nil
end

mod.sceneRedirectBeat = 0.5

mod.playerFemaleNow = function(player)
  local key = mod.spatialAudioPuppetKey(player)
  if key ~= nil and state.redirectSexKey ~= nil and key ~= state.redirectSexKey then
    state.playerIsMale = nil
  end
  if key ~= nil then state.redirectSexKey = key end
  return not isMalePlayer(player, key)
end

mod.loadSexHold = 5.0
mod.loadSexForget = function()
  state.loadSexFemale, state.loadSexAt, state.loadSexGone, state.loadSexFresh = nil, nil, nil, nil
end

mod.loadSexStep = function(wish)
  local gone = (state.sessionGapTime or 0) > 0
  local now = state.modClock or 0
  local name, ask = state.loadSexName, state.loadSexAsk
  if name ~= nil or ask ~= nil then
    state.loadSexName, state.loadSexAsk = nil, nil
    if wish then
      mod.loadSexForget()
      state.loadSexTier = nil
      if name ~= nil then
        local okSex, sex = mod.callGlobal(Game, "ITPSaveSex", name)
        if okSex and (sex == 1 or sex == 0) then
          ask = sex == 1
        end
      end
      if ask ~= nil then
        state.loadSexFemale, state.loadSexAt = ask, now
      end
    end
  end
  if state.loadSexCancel then
    state.loadSexCancel = nil
    if not state.loadSexGone then
      mod.loadSexForget()
    end
  end
  if not gone then
    state.loadSexTier = nil
  elseif wish and state.loadSexFemale == nil and not state.loadSexTier then
    state.loadSexTier = true
    local okAll, all = mod.callGlobal(Game, "ITPSaveSexAll")
    if okAll and (all == 1 or all == 0) then
      state.loadSexFemale, state.loadSexAt = all == 1, now
    end
  end
  if state.loadSexFemale == nil then
    return
  end
  if gone then
    state.loadSexGone, state.loadSexAt = true, now
  end
  if state.loadSexGone and state.playerIsMale == nil then
    state.loadSexFresh = true
  elseif not gone and not state.loadSexFresh and (now - (state.loadSexAt or now)) >= mod.loadSexHold then
    mod.loadSexForget()
  end
end

mod.sceneRedirectTick = function()
  local clock = state.frameClock or 0
  local wish = state.autoPerspective.userWantsTpp == true and config.customAnimations ~= false
  mod.loadSexStep(wish)
  if not wish then
    state.redirectPuppetHere, state.redirectSexAt = false, nil
  elseif state.redirectSexAt == nil or (clock - state.redirectSexAt) >= mod.sceneRedirectBeat then
    state.redirectSexAt = clock
    local player = getPlayer()
    if player then
      mod.playerFemaleNow(player)
      if state.loadSexFresh and state.playerIsMale ~= nil then
        mod.loadSexForget()
      end
    end
    state.redirectPuppetHere = player ~= nil
  end
  local announced = state.loadSexFemale
  local world = wish and (state.lastSexFemale ~= nil or announced ~= nil)
  local scene = world and config.autoPerspective.sceneTpp == true
  local confirmed = world and announced == nil and state.redirectPuppetHere == true and state.playerIsMale ~= nil
  local female = state.lastSexFemale ~= false
  if announced ~= nil then
    female = announced
  elseif confirmed then
    female = not state.playerIsMale
  end
  local word = (world and 1 or 0) + (scene and 2 or 0) + (female and 4 or 0) + (confirmed and 8 or 0)
  if word == state.redirectWord and (clock - (state.redirectAt or 0)) < mod.sceneRedirectBeat then
    return
  end
  state.redirectWord, state.redirectAt = word, clock
  mod.callGlobal(Game, "ITPSceneRedirectWish", world, scene, female, confirmed)
end

mod.sceneRedirectOff = function()
  state.redirectWord, state.redirectAt = nil, nil
  mod.callGlobal(Game, "ITPSceneRedirectWish", false, false, state.lastSexFemale ~= false, false)
end

mod.liveSwitchEyeRadiusIn = 0.45
mod.liveSwitchEyeRadiusOut = 0.55
mod.liveSwitchNoCameraZ = -1000000
mod.liveSwitchBlindFrames = 3
mod.liveSwitchWords = function()
  local announced = state.loadSexFemale
  local custom = config.customAnimations ~= false
  local view = custom and state.enabled == true and state.verifiedCamera == "TPP" and (state.sessionGapTime or 0) == 0
  local mirror = custom and (state.lastSexFemale ~= nil or announced ~= nil)
  local confirmed = announced == nil and state.redirectPuppetHere == true and state.playerIsMale ~= nil
  local female = state.lastSexFemale ~= false
  if announced ~= nil then female = announced
  elseif confirmed then female = not state.playerIsMale end
  local word = (view and 1 or 0) + (mirror and 2 or 0) + (female and 4 or 0) + (confirmed and 8 or 0)
  return word, view, mirror, female, confirmed
end

mod.liveSwitchPush = function(clock, word, view, mirror, female, confirmed)
  local changed = word ~= state.liveSwitchWord
  if not changed and (clock - (state.liveSwitchAt or 0)) < mod.sceneRedirectBeat then
    return false
  end
  local ok, answer = mod.callGlobal(Game, "ITPLiveSwitchPush", view, mirror, female, confirmed)
  if ok and type(answer) == "number" then
    state.liveSwitchWord, state.liveSwitchAt = word, clock
  end
  return changed
end

mod.liveSwitchWorldAt = function(camera)
  local okT, transform = mod.callMethod(camera, "GetLocalToWorld")
  if not okT or not transform then return nil end
  local okP, translation = mod.callMethod(transform, "GetTranslation")
  if not okP then return nil end
  return translation
end

mod.liveSwitchOwner = function(player)
  if state.photoModeWasActive == true then return "TPP" end
  local fppCamera, tppCamera = getFppCamera(player), getTppCamera(player)
  if not fppCamera or not tppCamera then return nil end
  local okSystem, cameraSystem = mod.callGlobal(Game, "GetCameraSystem")
  if not okSystem or not cameraSystem then return nil end
  local transform, noCamera = state.liveSwitchXform, state.liveSwitchNoCamera
  if transform == nil then
    local okNew, made = mod.callGlobal(Transform, "new")
    if not okNew or not made then okNew, made = mod.callGlobal(WorldTransform, "new") end
    if not okNew or not made then return nil end
    transform = made
    state.liveSwitchXform = transform
  end
  if noCamera == nil then
    local okMark, made = mod.callGlobal(Vector4, "new", 0, 0, mod.liveSwitchNoCameraZ, 1)
    if not okMark or not made then return nil end
    noCamera = made
    state.liveSwitchNoCamera = noCamera
  end
  if not pcall(mod.setField, transform, "position", noCamera) then return nil end
  local okFn, readActive = pcall(mod.fieldOf, cameraSystem, "GetActiveCameraWorldTransform")
  if not okFn or not readActive then return nil end
  local okRead, read, handed = pcall(readActive, cameraSystem, transform)
  if not okRead or not read then return nil end
  local source = transform
  if type(handed) == "userdata" or type(handed) == "table" then source = handed end
  local okPos, active = pcall(mod.fieldOf, source, "position")
  if not okPos or active == nil then okPos, active = mod.callMethod(source, "GetPosition") end
  if not okPos or active == nil then okPos, active = mod.callMethod(source, "GetTranslation") end
  if not okPos or active == nil then
    local okWorld, world = mod.callMethod(source, "GetWorldPosition")
    if okWorld and world then okPos, active = mod.callGlobal(WorldPosition, "ToVector4", world) end
  end
  if not okPos or active == nil then return nil end
  local ax = vectorComponent(active, "x", nil)
  if ax == nil then return nil end
  local ay, az = vectorComponent(active, "y", 0), vectorComponent(active, "z", 0)
  if az == mod.liveSwitchNoCameraZ then return nil end
  local eye = nil
  if state.enabled == true and state.fppEyeTransform ~= nil then
    local okEye, stashed = mod.callMethod(state.fppEyeTransform, "GetTranslation")
    if okEye then eye = stashed end
  end
  if eye == nil then eye = mod.liveSwitchWorldAt(fppCamera) end
  local boom = mod.liveSwitchWorldAt(tppCamera)
  if eye == nil or boom == nil then return nil end
  local ex, bx = vectorComponent(eye, "x", nil), vectorComponent(boom, "x", nil)
  if ex == nil or bx == nil then return nil end
  local dx, dy, dz = ax - ex, ay - vectorComponent(eye, "y", 0), az - vectorComponent(eye, "z", 0)
  local toEye = dx * dx + dy * dy + dz * dz
  dx, dy, dz = ax - bx, ay - vectorComponent(boom, "y", 0), az - vectorComponent(boom, "z", 0)
  local toBoom = dx * dx + dy * dy + dz * dz
  local radius = state.liveSwitchReadFirst == true and mod.liveSwitchEyeRadiusOut or mod.liveSwitchEyeRadiusIn
  if toEye <= toBoom and toEye <= radius * radius then return "FPP" end
  return "TPP"
end

mod.liveSwitchRead = function(player)
  local seq = state.frameSeq or 0
  if state.liveSwitchReadSeq ~= seq then
    local owner = mod.liveSwitchOwner(player)
    state.liveSwitchReadSeq, state.liveSwitchReadOwner = seq, owner
    if owner ~= nil then state.liveSwitchReadFirst = owner == "FPP" end
  end
  return state.liveSwitchReadOwner
end

mod.headCameraBlendSlack = 0.05
mod.headCameraThirdHold = 0.25
mod.sceneCameraLatchAfter = 0.15
mod.headCameraTick = function(clock)
  if state.enabled ~= true then
    state.headCameraFirstHeld, state.headCameraFirst, state.headCameraSince = false, false, nil
    state.headCameraReadable = false
    return
  end
  local player = getPlayer()
  local owner = nil
  if player then owner = mod.liveSwitchRead(player) end
  local transition = state.cameraTransition
  if owner == "TPP" then state.gameCameraLandedAt = clock end
  if owner == "FPP" and transition ~= nil and transition.kind == "enter"
     and (transition.elapsed or 0) < (config.cameraBlendTime or 0.20) + mod.headCameraBlendSlack then
    owner = nil
  end
  local first = state.headCameraFirst == true
  if owner ~= nil then first = owner == "FPP" end
  state.headCameraReadable = owner ~= nil
  if state.headCameraSince == nil or first ~= (state.headCameraFirst == true) then
    state.headCameraFirst, state.headCameraSince = first, clock
  end
  if first then
    state.headCameraFirstHeld = true
  elseif state.headCameraFirstHeld == true and (clock - state.headCameraSince) >= mod.headCameraThirdHold then
    state.headCameraFirstHeld = false
  end
end

mod.liveSwitchCamera = function(clock, now)
  if not now and state.liveSwitchCameraAt ~= nil and (clock - state.liveSwitchCameraAt) < mod.sceneRedirectBeat
     and (clock - (state.liveSwitchCameraToldAt or 0)) < mod.sceneRedirectBeat then
    return
  end
  state.liveSwitchCameraAt = clock
  local player = getPlayer()
  local first, blind = true, 0
  if player then
    local owner = mod.liveSwitchRead(player)
    if owner ~= nil then
      first = owner == "FPP"
    else
      blind = (state.liveSwitchBlind or 0) + 1
      first = blind >= mod.liveSwitchBlindFrames or state.liveSwitchCameraFirst ~= false
    end
  end
  state.liveSwitchBlind = blind
  if first == state.liveSwitchCameraFirst and (clock - (state.liveSwitchCameraToldAt or 0)) < mod.sceneRedirectBeat then
    return
  end
  local ok, answer = mod.callGlobal(Game, "ITPLiveSwitchCamera", first)
  if ok and type(answer) == "number" then
    state.liveSwitchCameraFirst, state.liveSwitchCameraToldAt = first, clock
  else
    state.liveSwitchCameraAt = nil
  end
end

mod.liveSwitchTick = function()
  local clock = state.frameClock or 0
  mod.headCameraTick(clock)
  local mode = state.liveSwitchMode
  if mode == nil then
    if state.liveSwitchAskAt ~= nil and (clock - state.liveSwitchAskAt) < mod.sceneRedirectBeat then
      return
    end
    state.liveSwitchAskAt = clock
    local okStatus, status = mod.callGlobal(Game, "ITPLiveSwitchStatus")
    status = okStatus and math.floor(tonumber(status) or 0) or 0
    if math.floor(status / 64) % 2 ~= 1 then
      return
    end
    mode = (status % 2 == 1) and "live" or "redirect"
    state.liveSwitchMode = mode
  end
  if mode ~= "live" then
    return
  end
  local word, view, mirror, female, confirmed = mod.liveSwitchWords()
  mod.liveSwitchCamera(clock, view or (state.liveSwitchWord or 0) % 2 == 1 or word ~= state.liveSwitchWord)
  mod.liveSwitchPush(clock, word, view, mirror, female, confirmed)
end

mod.liveSwitchEdge = function()
  if state.liveSwitchMode == "live" then
    mod.liveSwitchPush(state.frameClock or 0, mod.liveSwitchWords())
    state.liveSwitchCameraAt = nil
  end
end

mod.liveSwitchOff = function()
  state.liveSwitchWord, state.liveSwitchAt = nil, nil
  mod.callGlobal(Game, "ITPLiveSwitchPush", false, false, state.lastSexFemale ~= false, false)
end

mod.notifyFaultTick = function()
  if not state.pendingFaultNotice then
    return
  end
  if not config.notify.faults then
    return
  end
  if state.faultNotifyFor ~= state.pendingFaultNotice then
    state.faultNotifyFor = state.pendingFaultNotice
    state.faultNotifyAttempts = 0
  end
  if isPlayerInAnyMenu() then
    return
  end
  local system = mod.getNotifySystem()
  if not system then
    return
  end
  state.faultNotifyAttempts = (state.faultNotifyAttempts or 0) + 1
  if state.faultNotifyAttempts > 60 then
    mod.nextFaultNotice()
    return
  end
  local ok, shown = mod.callMethod(system, "NotifyFault", tostring(state.pendingFaultNotice))
  if ok and shown then
    mod.nextFaultNotice()
  end
end

local function parseBridgeLine(line)
  local fields = {}

  for part in string.gmatch(line or "", "([^|]+)") do
    local key, value = string.match(part, "^([^=]+)=(.*)$")
    if key and value then
      fields[key] = value
    else
      fields.kind = part
    end
  end

  return fields
end

local function parseIntegerField(value, fallback)
  local parsed = tonumber(value)
  if parsed == nil then
    return fallback or 0
  end

  return parsed
end

local function inspectLiveBodyOwners(reason)
  local bridge = getVisibleRenderBridge()
  local fppFound = 0
  local nativeTppFullBodyFound = 0
  local nativeTppFullBodyEnabled = 0
  local nativeArmFound = 0
  local nativeArmEnabled = 0

  if not bridge or not bridge.ReadLiveVisualComponents then
    return false
  end

  local okInspect, output = mod.callMethod(bridge, "ReadLiveBodySummary")
  if not okInspect or not output then
    okInspect, output = mod.callMethod(bridge, "ReadLiveVisualComponents")
  end

  if not okInspect or not output then
    return false
  end

  for line in string.gmatch(tostring(output), "([^\r\n]+)") do
    local fields = parseBridgeLine(line)

    if fields.kind == "live_body_summary" then
      fppFound = parseIntegerField(fields.fppFound, fppFound)
      nativeTppFullBodyFound = parseIntegerField(fields.nativeTppFullBodyFound, nativeTppFullBodyFound)
      nativeTppFullBodyEnabled = parseIntegerField(fields.nativeTppFullBodyEnabled, nativeTppFullBodyEnabled)
      nativeArmFound = parseIntegerField(fields.nativeArmFound, nativeArmFound)
      nativeArmEnabled = parseIntegerField(fields.nativeArmEnabled, nativeArmEnabled)
      state.bodyResult = fields.bodyResult or state.bodyResult
    end
  end

  state.liveBodyOwnerFppFoundCount = fppFound
  state.liveBodyOwnerNativeTppFullBodyFoundCount = nativeTppFullBodyFound
  state.liveBodyOwnerNativeTppFullBodyEnabledCount = nativeTppFullBodyEnabled
  state.liveBodyOwnerNativeFullBodyCurrentlyEnabled = nativeTppFullBodyEnabled > 0
  state.liveBodyOwnerNativeArmFoundCount = nativeArmFound
  state.liveBodyOwnerNativeArmEnabledCount = nativeArmEnabled
  refreshBodyReadinessFields(true)
  return true
end

mod.MIRROR_SCREEN_SCENARIO = "MenuScenario_CharacterCustomizationMirror"
mod.MIRROR_SCREEN_EXITS = { "MenuScenario_Idle", "MenuScenario_PauseMenu", "MenuScenario_DeathMenu" }

mod.observeMirrorScreen = function()
  if state.observedMirrorScreen or not Observe then
    return
  end
  state.observedMirrorScreen = true
  local exitWatched = false
  for index, name in ipairs(mod.MIRROR_SCREEN_EXITS) do
    local ok = pcall(Observe, name, "OnEnterScenario", function()
      state.mirrorScreenOpen = false
      state.mirrorChoicePending = false
    end)
    if index == 1 then
      exitWatched = ok and true or false
    end
  end
  if exitWatched then
    pcall(Observe, mod.MIRROR_SCREEN_SCENARIO, "OnEnterScenario", function()
      state.mirrorScreenOpen = true
      state.mirrorChoicePending = false
    end)
  end
end

mod.MIRROR_CHOICE_ICON = "Mirror"
mod.MIRROR_CHOICE_RECORD = "ChoiceCaptionParts.MirrorIcon"
mod.MIRROR_CHOICE_SECONDS = 10.0

mod.mirrorField = function(obj, key)
  if obj == nil then
    return nil
  end
  local ok, value = pcall(mod.fieldOf, obj, key)
  if ok then
    return value
  end
  return nil
end

mod.mirrorBoardRead = function(name)
  local okDefs, defs = pcall(GetAllBlackboardDefs)
  local board = okDefs and mod.mirrorField(defs, "UIInteractions") or nil
  local id = mod.mirrorField(board, name)
  if id == nil then
    return false, nil
  end
  local okSystem, system = mod.callGlobal(Game, "GetBlackboardSystem")
  if not okSystem or system == nil then
    return false, nil
  end
  local okBb, bb = mod.callMethod(system, "Get", board)
  if not okBb or bb == nil then
    return false, nil
  end
  local okVariant, variant = mod.callMethod(bb, "GetVariant", id)
  if not okVariant then
    return false, nil
  end
  if variant == nil then
    return true, nil
  end
  local okData, data = pcall(FromVariant, variant)
  if not okData then
    return false, nil
  end
  return true, data
end

mod.mirrorIconIs = function(record)
  local okEnum, enum = mod.callMethod(record, "EnumName")
  if okEnum and enum ~= nil then
    local okName, name = mod.callGlobal(Game, "NameToString", enum)
    if okName and type(name) == "string" and name ~= "" and name ~= "None" then
      return name == mod.MIRROR_CHOICE_ICON
    end
  end
  local okId, id = mod.callMethod(record, "GetID")
  if not okId or id == nil then
    return false
  end
  local okRecord, recordName = mod.callGlobal(TDBID, "ToStringDEBUG", id)
  return okRecord and recordName == mod.MIRROR_CHOICE_RECORD
end

mod.mirrorCaptionHasIcon = function(captionParts)
  local parts = mod.mirrorField(captionParts, "parts")
  if type(parts) ~= "table" then
    return false
  end
  for index = 1, math.min(#parts, 8) do
    local record = mod.mirrorField(parts[index], "iconRecord")
    if record ~= nil and mod.mirrorIconIs(record) then
      return true
    end
  end
  return false
end

mod.mirrorAttemptRead = function()
  local ok, data = mod.mirrorBoardRead("LastAttemptedChoice")
  if not ok then
    return false, nil, false
  end
  if data == nil then
    return true, "-", false
  end
  local choice = mod.mirrorField(data, "choice")
  local mirror = mod.mirrorCaptionHasIcon(mod.mirrorField(choice, "captionParts"))
  local sig = table.concat({ tostring(mod.mirrorField(choice, "caption")), tostring(mod.mirrorField(data, "choiceIdx")),
    tostring(mod.mirrorField(data, "isSuccess")), tostring(mod.mirrorField(data, "visualizerType")),
    tostring(mirror) }, "|")
  return true, sig, mirror
end

mod.mirrorListOffers = function(choices)
  if type(choices) ~= "table" then
    return false
  end
  for index = 1, math.min(#choices, 8) do
    if mod.mirrorCaptionHasIcon(mod.mirrorField(choices[index], "captionParts")) then
      return true
    end
  end
  return false
end

mod.mirrorOffered = function()
  local okDialog, dialog = mod.mirrorBoardRead("DialogChoiceHubs")
  local hubs = okDialog and mod.mirrorField(dialog, "choiceHubs") or nil
  if type(hubs) == "table" then
    for index = 1, math.min(#hubs, 4) do
      if mod.mirrorListOffers(mod.mirrorField(hubs[index], "choices")) then
        return true
      end
    end
  end
  local okDevice, device = mod.mirrorBoardRead("InteractionChoiceHub")
  return mod.mirrorListOffers(okDevice and mod.mirrorField(device, "choices") or nil)
end

mod.mirrorChoiceStep = function()
  local now = state.modClock or 0
  if state.mirrorChoicePending and now >= (state.mirrorChoiceUntil or 0) then
    state.mirrorChoicePending = false
  end
  if not state.enabled then
    state.mirrorChoiceSig = nil
    state.mirrorOfferSeen = false
    return
  end
  local ok, sig, mirror = mod.mirrorAttemptRead()
  if not ok then
    return
  end
  local fresh = state.mirrorChoiceSig ~= nil and sig ~= state.mirrorChoiceSig
  state.mirrorChoiceSig = sig
  local picked = fresh and mirror
  if fresh then
    state.mirrorRepickSig = nil
  end
  if fresh and not mirror then
    state.mirrorChoicePending = false
  end
  if mirror and not fresh then
    local offered = mod.mirrorOffered()
    if state.mirrorOfferSeen and not offered and not state.mirrorChoicePending and state.mirrorRepickSig ~= sig then
      picked = true
      state.mirrorRepickSig = sig
    end
    state.mirrorOfferSeen = offered
  else
    state.mirrorOfferSeen = false
  end
  if picked then
    state.mirrorChoicePending = true
    state.mirrorChoiceUntil = now + mod.MIRROR_CHOICE_SECONDS
  end
end

mod.isMirrorCreatorActive = function()
  if state.mirrorScreenOpen == true then
    return true
  end
  return state.mirrorChoicePending == true and (state.modClock or 0) < (state.mirrorChoiceUntil or 0)
end

mod.MIRROR_REPLICA_HEADS = {
  ["Character.q110_tpp_female_v"] = "Items.PlayerWaTppHead",
  ["Character.q110_tpp_male_v"] = "Items.PlayerMaTppHead",
}
mod.MIRROR_REPLICA_CHECKS = { 2.0, 4.0 }
mod.MIRROR_REPLICA_MAX = 4

mod.mirrorReplicaHead = function(puppet)
  local okId, id = mod.callMethod(puppet, "GetRecordID")
  if not okId or id == nil then
    return nil
  end
  local keys = state.mirrorReplicaKeys
  if keys ~= nil then
    local okHash, hash = pcall(mod.fieldOf, id, "hash")
    if okHash and hash ~= nil then
      return keys[tostring(hash)]
    end
  end
  local okName, name = mod.callGlobal(TDBID, "ToStringDEBUG", id)
  if okName and type(name) == "string" then
    return mod.MIRROR_REPLICA_HEADS[name]
  end
  return nil
end

mod.onMirrorReplicaAttached = function(puppet)
  local head = mod.mirrorReplicaHead(puppet)
  if head == nil then
    return
  end
  local okId, id = mod.callMethod(puppet, "GetEntityID")
  if not okId or id == nil then
    return
  end
  local okHash, hash = pcall(mod.fieldOf, id, "hash")
  local key = tostring((okHash and hash ~= nil) and hash or id)
  local now = state.autoPerspective.clock or 0
  local watch = state.mirrorReplicas or {}
  for index = 1, #watch do
    if watch[index].key == key then
      watch[index].at, watch[index].check = now, 1
      return
    end
  end
  if #watch < mod.MIRROR_REPLICA_MAX then
    watch[#watch + 1] = { id = id, key = key, head = head, at = now, check = 1, given = false }
    state.mirrorReplicas = watch
  end
end

mod.mirrorReplicaCheck = function(entry)
  local okFind, puppet = pcall(Game.FindEntityByID, entry.id)
  if not okFind or puppet == nil then
    return true
  end
  local okAttached, attached = mod.callMethod(puppet, "IsAttached")
  if okAttached and attached == false then
    return true
  end
  local ts = getTransactionSystem()
  local slot = makeTweakDBID("AttachmentSlots.TppHead")
  local okItem, item = mod.callMethod(ts, "GetItemInSlot", puppet, slot)
  if not okItem then
    return false
  end
  if item ~= nil then
    return true
  end
  local okSpawn, spawning = mod.callMethod(ts, "IsSlotSpawningAnyItem", puppet, slot)
  if okSpawn and spawning == true then
    return false
  end
  local itemId = getGameItemID(entry.head)
  if itemId == nil then
    return true
  end
  if not entry.given then
    local okGive, given = mod.callMethod(ts, "GiveItem", puppet, itemId, 1)
    entry.given = okGive and given ~= false
  end
  local okAdd, added = mod.callMethod(ts, "AddItemToSlot", puppet, slot, itemId)
  return okAdd and added ~= false
end

mod.mirrorReplicaStep = function()
  local watch = state.mirrorReplicas
  local now = state.autoPerspective.clock or 0
  local index = 1
  while index <= #watch do
    local entry = watch[index]
    local due = mod.MIRROR_REPLICA_CHECKS[entry.check]
    if due ~= nil and (now - entry.at) < due then
      index = index + 1
    else
      entry.check = entry.check + 1
      if due == nil or mod.mirrorReplicaCheck(entry) or mod.MIRROR_REPLICA_CHECKS[entry.check] == nil then
        table.remove(watch, index)
      else
        index = index + 1
      end
    end
  end
  if #watch == 0 then
    state.mirrorReplicas = nil
  end
end

mod.observeMirrorReplicas = function()
  if state.observedMirrorReplicas or not Observe then
    return
  end
  state.observedMirrorReplicas = true
  local keys, wanted, count = {}, 0, 0
  for name, head in pairs(mod.MIRROR_REPLICA_HEADS) do
    wanted = wanted + 1
    local okHash, hash = pcall(mod.fieldOf, makeTweakDBID(name), "hash")
    if okHash and hash ~= nil then
      keys[tostring(hash)], count = head, count + 1
    end
  end
  state.mirrorReplicaKeys = (count == wanted) and keys or nil
  pcall(Observe, "NPCPuppet", "OnGameAttached", function(puppet)
    pcall(mod.onMirrorReplicaAttached, puppet)
  end)
end

local function applyLiveBodyOwnerSwitch(enabled, reason)
  local bridge = getVisibleRenderBridge()

  do
    local player = getPlayer()
    if player and isMalePlayer(player) then
      return
    end
  end

  state.liveBodyOwnerFppEnabledAfterCount = 0

  if enabled and blockBodySwitchIfCameraUnverified("live body owner switch " .. tostring(reason or "manual")) then
    return
  end

  if enabled and state.enabled and state.bodyReadiness ~= "ready" then
    refreshBodyReadinessFields(true)
    return
  end

  if not bridge or not bridge.ApplyLiveBodyOwnerSwitch then
    return
  end

  inspectLiveBodyOwners(reason or "before live owner switch")

  local okApply, output = safeCallQuiet(function()
    return bridge:ApplyLiveBodyOwnerSwitch(enabled)
  end)

  if not okApply or not output then
    return
  end

  for line in string.gmatch(tostring(output), "([^\r\n]+)") do
    local fields = parseBridgeLine(line)

    if fields.kind == "live_body_switch_summary" then
      state.liveBodyOwnerFppFoundCount = parseIntegerField(fields.fppFound, state.liveBodyOwnerFppFoundCount)
      state.liveBodyOwnerFppEnabledAfterCount = parseIntegerField(fields.fppEnabledAfter, state.liveBodyOwnerFppEnabledAfterCount)
      state.liveBodyOwnerNativeTppFullBodyFoundCount = parseIntegerField(fields.nativeTppFullBodyFound, state.liveBodyOwnerNativeTppFullBodyFoundCount)
      state.liveBodyOwnerNativeTppFullBodyEnabledCount = parseIntegerField(fields.nativeTppFullBodyEnabled, state.liveBodyOwnerNativeTppFullBodyEnabledCount)
      state.liveBodyOwnerNativeFullBodyCurrentlyEnabled = tostring(fields.nativeFullBodyCurrentlyEnabled) == "true"
      state.bodyResult = fields.bodyResult or state.bodyResult
    end
  end

  refreshBodyReadinessFields(false)

end

local function applyVisibleAppearancePreference(player, perspective, reason)
  local bridge = getVisibleRenderBridge()

  if perspective == "TPP" and blockBodySwitchIfCameraUnverified("visible appearance " .. tostring(reason or "manual")) then
    return
  end

  if not player then
    return
  end

  if not bridge or not bridge.ApplyVisibleRenderPerspective then
    return
  end

  safeCallQuiet(function()
    local report = bridge:ApplyVisibleRenderPerspective(tostring(perspective))
    return report
  end)
end

local function runFullBodyStackApply(trigger)
  local now = state.modClock or 0
  state.bodyStackAppliedAt = now

  local player = getPlayer()
  local visiblePerspective = "TPP"
  applyVisibleAppearancePreference(player, visiblePerspective, trigger)
  local ownerEnabled = true
  applyLiveBodyOwnerSwitch(ownerEnabled, trigger)

  state.pendingFacialMute = { delay = 0.30, attempts = 0 }

  state.lastBodyRebindAt = state.modClock or 0
  if state.pendingTppAnimPoke then
    state.pendingTppAnimPoke.delay = 0.5
    state.pendingTppAnimPoke.elapsed = 0
    state.pendingTppAnimPoke.attempts = 0
  elseif state.enabled then
    state.pendingTppAnimPoke = { delay = 0.60, attempts = 0, maxAttempts = 1, elapsed = 0,
                                 epoch = state.switchEpoch }
  end
end

local function updateNativeBodyReadiness(delta)
  if not state.enabled then
    return false
  end

  if state.visibleRenderAppliedForCurrentTpp then
    return state.bodyResult == "PASS"
  end

  if not isVerifiedTppCamera() then
    state.bodyReadiness = "waiting for TPP camera"
    state.nativeFullBodyReadyConsecutive = 0
    refreshBodyReadinessFields(true)
    return false
  end

  state.bodyReadinessTimer = state.bodyReadinessTimer + (delta or 0)
  state.bodyReadinessElapsed = state.bodyReadinessElapsed + (delta or 0)

  local readinessGate = (state.bodyReadiness == "timeout") and (config.bodyStack.healthCheckInterval or 2.0) or 0.25
  if state.bodyReadinessTimer < readinessGate then
    return false
  end

  state.bodyReadinessTimer = 0

  local genderPlayer = getPlayer()
  if genderPlayer and isMalePlayer(genderPlayer) then
    state.bodyReadiness = "skipped (male V)"
    state.nativeFullBodyReadyConsecutive = 0
    refreshBodyReadinessFields(true)
    return false
  end

  local inspected = inspectLiveBodyOwners("native body readiness")
  local nativeFullReady = inspected
    and state.liveBodyOwnerNativeTppFullBodyFoundCount > 0
    and state.liveBodyOwnerNativeTppFullBodyEnabledCount > 0

  if nativeFullReady then
    state.nativeFullBodyReadyConsecutive = state.nativeFullBodyReadyConsecutive + 1
  else
    state.nativeFullBodyReadyConsecutive = 0
  end

  if state.nativeFullBodyReadyConsecutive >= 2 then
    state.bodyReadiness = "ready"
    state.visibleRenderAppliedForCurrentTpp = true
    refreshBodyReadinessFields(true)

    runFullBodyStackApply("native body readiness")
    refreshBodyReadinessFields(false)
    return state.bodyResult == "PASS"
  end

  if state.bodyReadinessElapsed >= 6 then
    state.bodyReadiness = "timeout"
    refreshBodyReadinessFields(false)
    return false
  end

  state.bodyReadiness = "waiting native full body " .. tostring(state.nativeFullBodyReadyConsecutive) .. "/2"
  refreshBodyReadinessFields(true)
  return false
end

local function queueTppRepresentationEvent(player)
  if not ActivateTPPRepresentationEvent or not ActivateTPPRepresentationEvent.new then
    return false
  end

  local okEvent, event = safeCall("ActivateTPPRepresentationEvent.new", function()
    return ActivateTPPRepresentationEvent.new()
  end)

  if not okEvent or not event then
    return false
  end

  event.playerController = player

  local okQueue = safeCall("Player:QueueEvent(ActivateTPPRepresentationEvent)", function()
    return player:QueueEvent(event)
  end)

  return okQueue
end

local function disableTppRepresentation()
  if state.takeoverFppHandoff then
    return false
  end
  state.lastTppRepDeactivateAt = state.modClock
  local system = getScriptableSystem("TakeOverControlSystem")
  if not system or not system.EnablePlayerTPPRepresenation then
    return false
  end

  local ok = safeCall("TakeOverControlSystem:EnablePlayerTPPRepresenation(false)", function()
    return system:EnablePlayerTPPRepresenation(false)
  end)

  return ok
end

local function setTppCustomAnims(player, enabled, reason, quiet, forceEdge)
  if not player then
    return false
  end
  local offHold = state.customAnimsOffHold
  if config.customAnimations == false and enabled
     and not (offHold and state.enabled and offHold.epoch == state.switchEpoch) then
    enabled = false
  end
  if not enabled then
    state.customAnimsOffHold = nil
  end
  if not AnimWrapperWeightSetter or not AnimWrapperWeightSetter.new then
    return false
  end

  if forceEdge and enabled then
    local okZero, zeroEvent = pcall(AnimWrapperWeightSetter.new)
    if okZero and zeroEvent then
      zeroEvent.key = mod.cname("xtpp_custom")
      zeroEvent.value = 0.0
      mod.callMethod(player, "QueueEvent", zeroEvent)
    end
  end

  local okEvent, event = pcall(AnimWrapperWeightSetter.new)
  if not okEvent or not event then
    return false
  end

  event.key = mod.cname("xtpp_custom")
  event.value = enabled and 1.0 or 0.0
  if enabled then
    state.fppWrapperOwed = true
    state.fppWrapperQueued = 0
  end

  local okQueue = mod.callMethod(player, "QueueEvent", event)
  return okQueue
end

mod.cnames = {}
mod.cname = function(name)
  local cn = mod.cnames[name]
  if cn == nil then
    cn = makeCName(name)
    mod.cnames[name] = cn
  end
  return cn
end

mod.graphFloat = function(player, name, value)
  if not player or not AnimationControllerComponent or not AnimationControllerComponent.SetInputFloat then
    return false
  end
  return (pcall(AnimationControllerComponent.SetInputFloat, player, mod.cname(name), value))
end

mod.setTppJumpLatch = function(player, enabled, reason, quiet)
  local okSet = mod.graphFloat(player, "tpp_jump_latch", enabled and 1.0 or 0.0)
  return okSet
end

mod.setTppVanillaRep = function(player, enabled, reason)
  local okSet = mod.graphFloat(player, "tpp_vanilla_rep", enabled and 1.0 or 0.0)
  return okSet
end

mod.setTppTakeoverWrapper = function(player, enabled, reason)
  if not player then
    return false
  end
  if not AnimWrapperWeightSetter or not AnimWrapperWeightSetter.new then
    return false
  end
  local okEvent, event = pcall(AnimWrapperWeightSetter.new)
  if not okEvent or not event then
    return false
  end
  event.key = mod.cname("xtpp_takeover")
  event.value = enabled and 1.0 or 0.0
  local okQueue = mod.callMethod(player, "QueueEvent", event)
  return okQueue
end

mod.reassertFallCommitFloats = function(player, reason)
  if not player then
    return false
  end
  local now = state.modClock or 0
  if now - (state.fallCommitWriteAt or -1) < 0.5 then
    return false
  end
  local okCommit = mod.graphFloat(player, "tpp_fall_commit", state.fallCommitSet and (state.fallCommitLevel or 1.0) or 0.0)
  local okHold = mod.graphFloat(player, "tpp_step_hold", state.stepHoldSet and 1.0 or 0.0)
  local ok = okCommit and okHold
  if (state.dashAirReleased or 0.0) > 0.0 then
    ok = mod.setTppDashAirRelease(player, state.dashAirReleased) and ok
  end
  if state.vaultSprintUp == true then
    ok = mod.setTppVaultSprint(player, state.vaultSprintLevel or 1.0) and ok
  end
  if ok then
    state.fallCommitWriteAt = now
  end
  return ok
end

mod.fallEntryClass = function(player, vz)
  local d, readable = mod.groundBelow(player)
  state.fallGroundLast = (not readable) and -2 or (d == nil and -1 or d)
  if not readable then
    return 0.5625, nil
  end
  if d == nil then
    return 1.0, nil
  end
  local down = math.max(-(vz or 0), 0)
  local g = 16.0
  local remaining = (-down + math.sqrt((down * down) + (2 * g * d))) / g
  if remaining < 0.3 then
    return 0.0, remaining
  elseif remaining < 0.55 then
    return 0.5625, remaining
  elseif remaining < 0.8 then
    return 0.6875, remaining
  elseif remaining < 1.1 then
    return 0.8125, remaining
  end
  return 1.0, remaining
end

mod.groundBelow = function(player)
  local spatialQueries = state.spatialQueriesSystem
  if spatialQueries == nil then
    local okSq, sq = mod.callGlobal(Game, "GetSpatialQueriesSystem")
    if okSq and sq then
      state.spatialQueriesSystem = sq
      spatialQueries = sq
    end
  end
  if spatialQueries == nil then
    return nil, false
  end
  local okFn, raycast = pcall(mod.fieldOf, spatialQueries, "SyncRaycastByCollisionGroup")
  if not okFn or not raycast then
    state.spatialQueriesSystem = nil
    return nil, false
  end
  local okPos, pos = mod.callMethod(player, "GetWorldPosition")
  if not okPos or not pos then
    return nil, false
  end
  local px, py, pz = vectorComponent(pos, "x", 0), vectorComponent(pos, "y", 0), vectorComponent(pos, "z", 0)
  local from, to = mod.sweepEndpoints(px, py, pz + 0.05, px, py, pz - 20.0)
  local nearest = nil
  local cast = 0
  for _, group in ipairs(mod.groundBelowGroups) do
    local ok, success, trace = pcall(raycast, spatialQueries, from, to, group, false, false)
    if not ok then
      state.spatialQueriesSystem = nil
      return nearest, cast > 0
    end
    cast = cast + 1
    local hit = success and trace and trace.position
    if hit then
      local hz = vectorComponent(hit, "z", nil)
      if hz == nil then
        return nil, false
      end
      local d = math.max(pz - hz, 0)
      if nearest == nil or d < nearest then
        nearest = d
      end
    end
  end
  return nearest, cast > 0
end
mod.groundBelowGroups = { "Static", "Terrain", "Dynamic", "Destructible", "Collider", "PlayerBlocker" }

mod.fallCommitTick = function(delta)
  if not state.enabled then
    if state.fallCommitSet or state.stepHoldSet then
      local player = getPlayer()
      if player then
        local okCommit = mod.graphFloat(player, "tpp_fall_commit", 0.0)
        local okHold = mod.graphFloat(player, "tpp_step_hold", 0.0)
        local easeWasUp = state.fallEaseSet == true
        if state.fallEaseSet and mod.graphFloat(player, "tpp_fall_ease", 0.0) then state.fallEaseSet = false end
        if easeWasUp and not state.fallEaseSet then state.fallRecord.easeLoweredAt = state.modClock or 0 end
        if okCommit and okHold then
          state.fallCommitSet, state.stepHoldSet = false, false
          state.fallCommitLevel = 0.0
          state.fallCommitWriteAt = state.modClock or 0
        end
      end
    end
    state.psmInFall = false
    state.fallFromJump = false
    state.fallCommitTimer, state.stepHoldUntil, state.stepBurst = 0, 0, false
    state.fallRejudgeAt = nil
    return
  end
  local player = getPlayer()
  if not player then
    return
  end
  local dt = math.max(delta or 0, 0)
  local now = state.modClock or 0
  local commitSeconds = 0.12
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  local D = mod.psmDetailed
  local inFall = detailed == D.Fall
  state.psmInFall = inFall
  local inLand = detailed == D.RegularLand or detailed == D.HardLand or detailed == D.VeryHardLand
  if inLand and state.fallRecordLandWait then
    state.fallRecordLandWait = false
    state.fallRecord.landedAt, state.fallRecord.landedState = now, detailed
  end
  if detailed == D.Jump or detailed == D.DoubleJump or detailed == D.ChargeJump or detailed == D.HoverJump then
    state.fallFromJump = true
  elseif not inFall and not inLand then
    state.fallFromJump = false
  end
  if inFall then
    state.fallCommitTimer = (state.fallCommitTimer or 0) + dt
  elseif not (state.fallCommitSet and inLand) then
    state.fallCommitTimer = 0
  end
  local commit = state.fallCommitTimer >= commitSeconds
  local vz = 0
  local velocity = mod.playerFrameRead(player, "GetVelocity")
  if velocity and velocity.z then
    vz = velocity.z
  end
  local burst = math.abs(vz) > 0.5
  if burst and not state.stepBurst then
    state.stepHoldUntil = math.max(state.stepHoldUntil or 0, now + 0.25)
  end
  state.stepBurst = burst
  local raised = commit and (state.fallCommitLevel or 0.0) > 0.0
  if (inFall or inLand) and not raised then
    state.stepHoldUntil = math.max(state.stepHoldUntil or 0, now + 0.12)
  end
  if state.landRunAir and (state.landRunMirror or 0.0) >= 0.5 then
    state.stepHoldUntil = math.max(state.stepHoldUntil or 0, now + 0.12)
    state.landRunHoldUntil = now + 0.12
  end
  local judge = commit ~= (state.fallCommitSet or false)
  local again = commit and inFall and not judge and (state.fallCommitLevel or 0.0) == 0.0
                and state.fallRejudgeAt ~= nil and now >= state.fallRejudgeAt
  if judge or again then
    local level, remaining = 0.0, nil
    if commit then
      level, remaining = mod.fallEntryClass(player, vz)
    end
    local ease = commit and level > 0.0 and level < 1.0 and not state.fallFromJump
    if ease ~= (state.fallEaseSet or false) then
      if mod.graphFloat(player, "tpp_fall_ease", ease and 1.0 or 0.0) then state.fallEaseSet = ease end
    end
    local okSet = true
    if level ~= (state.fallCommitLevel or 0.0) then
      okSet = mod.graphFloat(player, "tpp_fall_commit", level)
    end
    if okSet then
      state.fallCommitSet = commit
      state.fallCommitLevel = level
      state.fallCommitWriteAt = now
      raised = commit and level > 0.0
      if commit and level == 0.0 then
        state.fallRejudgeAt = now + (remaining or 0) + 0.1
      else
        state.fallRejudgeAt = nil
      end
    end
    if commit then
      mod.noteFallCommit(level, remaining, state.fallGroundLast, vz, ease, (state.fallEaseSet or false) == ease, okSet, again,
                         detailed)
    else
      mod.noteFallDrop(not state.fallEaseSet)
    end
  end
  local hold = ((not raised) or (inLand and now < (state.landRunHoldUntil or 0))) and now < (state.stepHoldUntil or 0)
  hold = hold or state.vaultSprintHold == true
  if hold ~= (state.stepHoldSet or false) then
    local okHold = mod.graphFloat(player, "tpp_step_hold", hold and 1.0 or 0.0)
    if okHold then
      state.stepHoldSet = hold
      state.fallCommitWriteAt = now
    end
  end
end

mod.setTppDashAirRelease = function(player, level)
  local okSet = mod.graphFloat(player, "tpp_dash_air_release", level)
  if okSet then
    state.dashAirReleaseMirror = level
  end
  return okSet
end

mod.dashAirReleaseStandDown = function(player)
  state.dashAirArmed = false
  state.dashAirReleased = 0.0
  if (state.dashAirReleaseMirror or 0.0) > 0.0 then
    return mod.setTppDashAirRelease(player, 0.0)
  end
  return true
end

mod.dashAirReleaseTick = function()
  if not state.enabled then
    if (state.dashAirReleaseMirror or 0.0) > 0.0 then
      mod.dashAirReleaseStandDown(getPlayer())
    end
    state.dashAirPrev = nil
    return
  end
  local player = getPlayer()
  if not player then
    return
  end
  local D = mod.psmDetailed
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  if detailed ~= nil then
    local prev = state.dashAirPrev
    state.dashAirPrev = detailed
    if detailed == D.Dodge then
      if prev ~= D.Dodge then
        mod.dashAirReleaseStandDown(player)
      end
    elseif detailed == D.Fall then
      if prev == D.Dodge and config.dashAirHold ~= true then
        state.dashAirArmed = true
      end
    elseif state.dashAirArmed or (state.dashAirReleased or 0.0) > 0.0 then
      mod.dashAirReleaseStandDown(player)
    end
  end
  local armedFall = state.dashAirArmed and detailed == D.Fall and config.dashAirHold ~= true
    and state.fallCommitSet and (state.fallCommitLevel or 0.0) > 0.0
  if armedFall then
    local okF, flown = mod.bridgeCall("DashFlightDone")
    armedFall = okF and flown == true
  end
  if armedFall then
    state.dashAirArmed = false
    local vz = 0
    local velocity = mod.playerFrameRead(player, "GetVelocity")
    if velocity and velocity.z then
      vz = velocity.z
    end
    state.dashAirReleased = mod.fallEntryClass(player, vz)
  end
  if (state.dashAirReleased or 0.0) ~= (state.dashAirReleaseMirror or 0.0) then
    mod.setTppDashAirRelease(player, state.dashAirReleased or 0.0)
  end
end

mod.setTppVaultSprint = function(player, level)
  local okSet = mod.graphFloat(player, "tpp_vault_sprint", level)
  if okSet then
    state.vaultSprintMirror = level
  end
  return okSet
end

mod.vaultSprintStandDown = function(player)
  state.vaultSprintUp = false
  state.vaultSprintHold = false
  state.vaultSprintBack = false
  state.vaultSprintEndedAt = nil
  state.vaultSprintPending = false
  state.vaultSprintOurs = false
  if (state.vaultSprintMirror or 0.0) > 0.0 then
    return mod.setTppVaultSprint(player, 0.0)
  end
  return true
end

mod.vaultClipWord = function()
  local ok, word = mod.bridgeCall("VaultClipWord")
  if ok and type(word) == "number" then
    return word
  end
  return nil
end

mod.vaultClipSeconds = function(k)
  local ok, seconds = mod.bridgeCall("VaultClipSeconds", k)
  if ok and type(seconds) == "number" and seconds > 0 then
    return seconds
  end
  return nil
end

mod.vaultSprintTick = function()
  if not state.enabled or config.customAnimations == false then
    if state.vaultSprintUp or (state.vaultSprintMirror or 0.0) > 0.0 then
      mod.vaultSprintStandDown(getPlayer())
    end
    state.vaultSprintPrev = nil
    state.vaultSprintPending = false
    state.vaultClipSeqBase = nil
    return
  end
  local player = getPlayer()
  if not player then
    return
  end
  local D = mod.psmDetailed
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  local keyHeld = state.movementActive == true
  if detailed ~= nil then
    local prev = state.vaultSprintPrev
    state.vaultSprintPrev = detailed
    local gait = detailed == D.Stand or detailed == D.Sprint
    if gait and keyHeld then
      local seen = mod.vaultClipWord()
      state.vaultClipSeqBase = seen and math.floor(seen / 8) or nil
    end
    if detailed ~= D.Vault then
      state.vaultSprintPending = false
    end
    if detailed == D.Vault then
      local raise = 0.0
      if prev ~= D.Vault then
        if (prev == D.Stand or prev == D.Sprint) and keyHeld then
          if prev == D.Sprint and config.sprintAutoVault == true then
            raise = 1.0
          elseif state.vaultSprintUp then
            mod.vaultSprintStandDown(player)
          end
          state.vaultSprintPending = true
          state.vaultSprintOurs = false
          state.vaultSprintEnteredAt = state.sprintJumpClock or 0
          state.vaultSprintClipLen = nil
        elseif state.vaultSprintUp then
          mod.vaultSprintStandDown(player)
        end
      end
      if state.vaultSprintPending then
        local word = mod.vaultClipWord()
        if word ~= nil and state.vaultClipSeqBase ~= nil and math.floor(word / 8) > state.vaultClipSeqBase then
          local k = word % 8
          state.vaultSprintPending = false
          state.vaultSprintOurs = k >= 3 and k <= 7
          if state.vaultSprintOurs then
            state.vaultSprintClipLen = mod.vaultClipSeconds(k)
            raise = k >= 5 and 1.0 or 0.5
          elseif k >= 1 then
            raise = 0.0
            if state.vaultSprintUp then
              mod.vaultSprintStandDown(player)
            end
          end
        end
      end
      if raise > 0.0 then
        state.vaultSprintUp = true
        state.vaultSprintLevel = raise
        state.vaultSprintHold = raise > 0.75
        state.vaultSprintBack = false
      end
      state.vaultSprintEndedAt = nil
    elseif state.vaultSprintUp then
      if gait then
        local now = state.sprintJumpClock or 0
        if state.vaultSprintEndedAt == nil then
          state.vaultSprintEndedAt = now
        end
        local sprintLevel = (state.vaultSprintLevel or 1.0) > 0.75
        if detailed == D.Sprint and sprintLevel then
          state.vaultSprintBack = true
          state.vaultSprintHold = false
        end
        local after = now - state.vaultSprintEndedAt
        local closed = after > 1.5
        if state.vaultSprintOurs and state.vaultSprintClipLen then
          closed = now - (state.vaultSprintEnteredAt or now) > state.vaultSprintClipLen + 0.3
        end
        if closed or (sprintLevel and after > 0.6 and not state.vaultSprintBack) then
          mod.vaultSprintStandDown(player)
        end
      else
        mod.vaultSprintStandDown(player)
      end
    end
  end
  if state.vaultSprintUp and not keyHeld then
    mod.vaultSprintStandDown(player)
  end
  if state.vaultSprintPending and not keyHeld then
    state.vaultSprintPending = false
  end
  local want = state.vaultSprintUp and (state.vaultSprintLevel or 1.0) or 0.0
  if want ~= (state.vaultSprintMirror or 0.0) then
    mod.setTppVaultSprint(player, want)
  end
end

mod.setTppItemPickupPulse = function(player, on, reason, quiet)
  if not config.itemPickupAnim or config.customAnimations == false then
    return false
  end
  if not player then
    return false
  end
  local okSet = mod.graphFloat(player, "tpp_item_pickup_req", on and 1.0 or 0.0)
  return okSet
end

mod.setTppItemGroundPulse = function(player, on, reason, quiet)
  if not config.itemPickupAnim or config.customAnimations == false then
    return false
  end
  if not player then
    return false
  end
  local okSet = mod.graphFloat(player, "tpp_item_ground_req", on and 1.0 or 0.0)
  return okSet
end

mod.setTppConsumableIdlePulse = function(player, on, reason, quiet)
  if config.customAnimations == false then
    return false
  end
  if not player then
    return false
  end
  local okSet = mod.graphFloat(player, "tpp_consumable_idle_req", on and 1.0 or 0.0)
  return okSet
end

mod.setTppConsumableYield = function(player, on, reason, quiet)
  if config.customAnimations == false then
    return false
  end
  if not player then
    return false
  end
  local okSet = mod.graphFloat(player, "tpp_consumable_yield", on and 1.0 or 0.0)
  return okSet
end

mod.applyTppConsumableFeature = function(player, active, reason, quiet, quickthrowOnly)
  if config.customAnimations == false then
    if not quickthrowOnly then
      return false
    end
  end
  if not player or not AnimationControllerComponent
     or not AnimationControllerComponent.ApplyFeature then
    return false
  end
  local cn = mod.cnTppConsumable
  if cn == nil then
    cn = makeCName("TPPConsumable")
    mod.cnTppConsumable = cn
  end
  local feature = state.consumableFeature
  if feature == nil then
    local okF, made = pcall(NewObject, "gameAnimFeature_TPPRepresentation")
    if not okF or not made then
      return false
    end
    feature = made
    state.consumableFeature = made
  end
  if not pcall(mod.setField, feature, "IsActive", active and true or false) then
    state.consumableFeature = nil
    return false
  end
  local okA = safeCallQuiet(AnimationControllerComponent.ApplyFeature, player, cn, feature)
  if okA then
    local published = active and true or false
    state.consumableGatePublished = published
  else
    state.consumableFeature = nil
  end
  return okA and true or false
end

mod.setTppConsumableActive = function(active, reason)
  local want = active and true or false
  if state.consumableTppMirror == want and not want then
    return true
  end
  if not want and state.consumableTppFalseRetryAt
     and (state.modClock or 0) < state.consumableTppFalseRetryAt then
    return false
  end
  local level = state.consumableGatePublished and true or false
  local grace = (state.consumableGraceUntil ~= nil) and true or false
  local ok, res = mod.bridgeCall("SetTppActive", want, level, grace)
  if ok and res ~= nil then
    state.consumableTppFalseRetryAt = nil
    state.consumableTppMirror = want
    return true
  end
  if not want then
    state.consumableTppFalseRetryAt = (state.modClock or 0) + 1.0
  end
  return false
end

mod.setItemPlaneGate = function(enabled)
  local want = enabled and true or false
  local now = state.modClock or 0
  if state.itemPlaneGateMirror == want and state.itemPlaneGateLandedAt ~= nil
     and (now - state.itemPlaneGateLandedAt) < 1.0 then
    return true
  end
  local ok, landed = mod.bridgeCallLanded("SetItemPlaneGateEnabled", want)
  if ok and landed == true then
    state.itemPlaneGateLandedAt = now
    state.itemPlaneGateMirror = want
    return true
  end
  return false
end

mod.setWeaponDrawStaysTpp = function(tpp, force)
  local stays = false
  local clock = state.modClock or 0
  if not force then
    if state.weaponDrawStaysMirror == stays and state.weaponDrawStaysLandedAt ~= nil
       and (clock - state.weaponDrawStaysLandedAt) < 1.0 then
      return true
    end
    if state.weaponDrawStaysRetryAt ~= nil and clock < state.weaponDrawStaysRetryAt then
      return false
    end
  end
  local okStays, landedStays = mod.bridgeCallLanded("SetWeaponDrawStaysTpp", stays)
  if okStays and landedStays == true then
    state.weaponDrawStaysMirror = stays
    state.weaponDrawStaysLandedAt = clock
    state.weaponDrawStaysRetryAt = nil
    return true
  end
  state.weaponDrawStaysRetryAt = clock + 1.0
  return false
end

mod.setTppDashKind = function(player, kind, quiet)
  if not player then
    return false
  end
  if config.customAnimations == false then
    kind = 0
  end
  if not state.enabled then
    kind = 0
  end
  local now = state.modClock or 0
  if state.dashKindMirror == kind and state.dashKindLandedAt ~= nil
     and (now - state.dashKindLandedAt) < 1.0 then
    return true
  end
  local okSet = mod.graphFloat(player, "tpp_dash_kind", kind)
  if okSet then
    state.dashKindLandedAt = now
    state.dashKindMirror = kind
  end
  return okSet
end

mod.setTppConsumableMoveOk = function(player, ok, quiet)
  if not player then
    return false
  end
  local value = ok and 1 or 0
  local now = state.modClock or 0
  if state.consumableMoveOkMirror == value and state.consumableMoveOkLandedAt ~= nil
     and (now - state.consumableMoveOkLandedAt) < 1.0 then
    return true
  end
  local okSet = mod.graphFloat(player, "tpp_consumable_move_ok", value)
  if okSet then
    state.consumableMoveOkLandedAt = now
    state.consumableMoveOkMirror = value
  end
  return okSet
end

mod.pushConsumableMoveOk = function(player)
  if player then
    mod.setTppConsumableMoveOk(player, not isMalePlayer(player), true)
  end
end

mod.sprintGaitRecent = function()
  local at = state.sprintGaitAt
  if at == nil then
    return false
  end
  return ((state.modClock or 0) - at) <= 0.6
end

mod.sprintStopGaitTick = function(player, detailed)
  if detailed ~= nil and detailed == mod.psmDetailed.Sprint then
    state.sprintGaitAt = state.modClock or 0
  end
  local word = mod.sprintGaitRecent()
  if word ~= (state.sprintGaitWord == true) then
    state.sprintGaitWord = word
    mod.setTppSprintStop(player, true)
  end
end

mod.setTppSprintStop = function(player, quiet)
  if not player then
    return false
  end
  local want = 0.0
  if config.sprintStopAnim ~= false and config.customAnimations ~= false
     and state.enabled and mod.sprintGaitRecent() then
    want = 1.0
  end
  if (config.sprintStopAnim == false and state.sprintStopFollowLanding ~= true and state.sprintStopFollowRun ~= true)
     or config.customAnimations == false or not state.enabled then
    mod.sprintStopFollowEnd("the sprint stop float is down")
  end
  local now = state.modClock or 0
  if state.sprintStopMirror == want and state.sprintStopLandedAt ~= nil
     and (now - state.sprintStopLandedAt) < 0.5 then
    return true
  end
  local okSet = mod.graphFloat(player, "tpp_sprint_stop", want)
  if okSet then
    state.sprintStopLandedAt = now
    state.sprintStopMirror = want
  end
  return okSet
end

mod.setDashFloatsVanilla = function(player, reason)
  local okYield = mod.graphFloat(player, "tpp_dash_yield", 0.0)
  local okRelease = mod.dashAirReleaseStandDown(player)
  mod.vaultSprintStandDown(player)
  local okRest = mod.graphFloat(player, "tpp_dash_grounded", 1.0) and okYield and okRelease
  return okRest
end

mod.setDashBridge = function(kind)
  local now = state.modClock or 0
  local maleLaneLive = config.customAnimations ~= false
  local autoVault = config.sprintAutoVault == true and maleLaneLive and state.enabled and true or false
  if state.dashBridgeKind == kind and state.dashBridgeMaleLaneLive == maleLaneLive and state.dashBridgeAutoVault == autoVault
     and state.dashBridgeLandedAt ~= nil and (now - state.dashBridgeLandedAt) < 1.0 then
    return true
  end
  local okPush, landed = safeCallQuiet(function()
    local bridge = getVisibleRenderBridge()
    if not bridge then return nil end
    if not bridge.SetDashConfig then return true end
    local handoff = config.dashHeldHandoff or 0.50
    local lanesOn = true
    bridge:SetDashConfig(lanesOn, kind,
      handoff, config.dashClipSkill or 2.0833333)
    if bridge.SetDashBackConfig then
      bridge:SetDashBackConfig(config.dashExitBack or 0.875, config.dashClipBack or 2.0833333)
    end
    if bridge.SetDashSideConfig then
      bridge:SetDashSideConfig(
        handoff, config.dashClipSide or 2.0833333)
    end
    if bridge.SetMaleLaneLive then
      bridge:SetMaleLaneLive(maleLaneLive)
    end
    if bridge.SetAutoVault then
      bridge:SetAutoVault(autoVault)
    end
    return true
  end)
  if okPush and landed == true then
    state.dashBridgeKind = kind
    state.dashBridgeMaleLaneLive = maleLaneLive
    state.dashBridgeAutoVault = autoVault
    state.dashBridgeLandedAt = now
    return true
  end
  return false
end

mod.dropTppConsumableGate = function(player, reason)
  state.consumableIdleUntil = nil
  state.consumableGateUntil = nil
  state.consumableGateLatched = false
  state.consumableGateSerial = 0
  state.consumableGraceUntil = nil
  state.consumableGraceSerial = 0
  state.consumableYieldLatched = false
  state.consumableTuneFired = false
  state.consumableMoveBand = false
  state.consumableHealAt = nil
  state.consumableYawLast = 0.0
  state.consumableYawCurrent = 0.0
  state.consumableDirSlot = nil
  state.consumableItemKind = 0
  mod.setTppConsumableDirSlot(player, 0, true)
  mod.setTppConsumableItemKind(player, 0, true)
  mod.setTppConsumableYaw(player, 0.0, true)
  mod.setTppConsumableYield(player, false, reason, true)
  mod.setTppConsumableActive(false, reason)
  safeCallQuiet(function()
    local bridge = getVisibleRenderBridge()
    if not bridge or not bridge.PublishConsumableGate then return nil end
    return bridge:PublishConsumableGate(false, tostring(reason))
  end)
  if player then
    mod.applyTppConsumableFeature(player, false, reason, true)
    mod.setTppConsumableIdlePulse(player, false, reason, true)
  end
end

mod.raiseTppPickupPulse = function(player, isGround, reason)
  if state.pickupPulseGround ~= nil and state.pickupPulseGround ~= isGround then
    if state.pickupPulseGround then
      mod.setTppItemGroundPulse(player, false, "class flip", true)
    else
      mod.setTppItemPickupPulse(player, false, "class flip", true)
    end
  end
  state.pickupPulseGround = isGround and true or false
  if isGround then
    return mod.setTppItemGroundPulse(player, true, reason, true)
  end
  return mod.setTppItemPickupPulse(player, true, reason, true)
end

mod.dropTppPickupPulse = function(player, reason, both)
  if both or state.pickupPulseGround == false then
    mod.setTppItemPickupPulse(player, false, reason, true)
  end
  if both or state.pickupPulseGround == true then
    mod.setTppItemGroundPulse(player, false, reason, true)
  end
  state.pickupPulseGround = nil
end

mod.readPickupClass = function()
  local ok, class = safeCallQuiet(function()
    local bridge = getVisibleRenderBridge()
    if not bridge or not bridge.GetLastPickupClass then
      return 0
    end
    return bridge:GetLastPickupClass() or 0
  end)
  if not ok or not class then
    return 0
  end
  return class
end

mod.pickupGestureSeconds = function(isGround)
  if isMalePlayer(getPlayer()) then
    return 4.7 + 0.25
  end
  return (isGround and 3.75 or 3.2917) + 0.25
end

local function updateItemPickupPulse(delta)
  local bridge = getVisibleRenderBridge()
  if bridge then
    mod.callMethod(bridge, "TickPickupClocks", delta or 0)
  end
  if not config.itemPickupAnim then
    state.pickupPulseUntil = nil
    state.pickupPulseGround = nil
    state.pickupGestureUntil = nil
    state.pickupGestureAwaitStop = false
    return
  end
  local now = state.modClock or 0
  local okPending, pending = false, false
  if state.enabled and bridge then
    okPending, pending = mod.callMethod(bridge, "ConsumePendingPickup")
    pending = pending and true or false
  end
  if okPending and pending then
    local pickupPlayer = getPlayer()
    local class = mod.readPickupClass()
    if not (state.pickupGestureUntil and now < state.pickupGestureUntil) then
      state.pickupPulseUntil = now + (config.itemPickupPulseSeconds or 2.0)
      state.pickupGestureAwaitStop = state.movementActive == true
      state.pickupGestureUntil = now + mod.pickupGestureSeconds(class == 2)
      mod.raiseTppPickupPulse(pickupPlayer, class == 2, "loot pickup")
    end
  end
  if state.pickupGestureAwaitStop then
    if not state.movementActive then
      state.pickupGestureAwaitStop = false
      state.pickupGestureUntil = now + mod.pickupGestureSeconds(state.pickupPulseGround == true)
    elseif not state.pickupPulseUntil or now >= state.pickupPulseUntil then
      state.pickupGestureAwaitStop = false
      state.pickupGestureUntil = nil
    end
  end
  if state.pickupGestureUntil and now >= state.pickupGestureUntil then
    state.pickupGestureUntil = nil
  end
  if state.pickupPulseUntil and now >= state.pickupPulseUntil then
    state.pickupPulseUntil = nil
    mod.dropTppPickupPulse(getPlayer(), "pulse expired", false)
  end
end

local function setIdleTurnSuppression(player, enabled, reason, quiet)
  if not player or not AnimationControllerComponent then
    return false
  end
  local carryLive = autoReadPsmInt and autoReadPsmInt(player, "BodyCarrying") or 0
  if carryLive ~= 0 then
    return false
  end
  local okFeature, feature = pcall(NewObject, "AnimFeature_Carry")
  if not okFeature or not feature then
    return false
  end
  feature.useBothHands = enabled and true or false
  local okApply = safeCallQuiet(AnimationControllerComponent.ApplyFeature, player, mod.cname("Carry"), feature)
  return okApply
end

local function applyTppRepFeatureFalse(player, reason, quiet, force)
  if state.takeoverFppHandoff and not force then
    return false
  end
  if not player or not AnimationControllerComponent or not AnimationControllerComponent.ApplyFeature then
    return false
  end
  local okF, feature = pcall(NewObject, "gameAnimFeature_TPPRepresentation")
  if not okF or not feature then
    return false
  end
  if not pcall(mod.setField, feature, "IsActive", false) then
    pcall(mod.setField, feature, "isActive", false)
  end
  local okA = safeCallQuiet(AnimationControllerComponent.ApplyFeature, player, mod.cname("TPPRepresentation"), feature)
  return okA
end

mod.applyTppRepFeatureFalse = function(player, reason, quiet, force)
  return applyTppRepFeatureFalse(player, reason, quiet, force)
end

mod.applyTppRepFeatureTrue = function(player, reason, quiet)
  if state.takeoverFppHandoff then
    return false
  end
  if not player or not AnimationControllerComponent or not AnimationControllerComponent.ApplyFeature then
    return false
  end
  local okF, feature = pcall(NewObject, "gameAnimFeature_TPPRepresentation")
  if not okF or not feature then
    return false
  end
  if not (pcall(mod.setField, feature, "IsActive", true) or pcall(mod.setField, feature, "isActive", true)) then
    return false
  end
  local okA = safeCallQuiet(AnimationControllerComponent.ApplyFeature, player, mod.cname("TPPRepresentation"), feature)
  return okA
end

local function pushTposeClearEvents(player, reason)
  if not player or not AnimationControllerComponent then
    return false
  end
  local seated = false
  for _, nm in ipairs({"speed_horizontal", "speed_vertical", "sprint", "jump", "fall", "slide"}) do
    if mod.graphFloat(player, nm, 0.0) then
      seated = true
    end
  end
  local pushed = false
  if AnimationControllerComponent.PushEvent then
    pushed = safeCall("PushEvent(StandEnter)", function()
      AnimationControllerComponent.PushEvent(player, CName.new("StandEnter")); return true
    end)
  end
  return seated or pushed
end

local function activateCamera(camera, label)
  if mod.gameDrivesCamera() then
    mod.cameraRefuse(tostring(label) .. ":Activate")
    return false
  end
  if label == "tppCamera" then
    state.pendingTppDeactivate = nil
  end
  if not camera or not camera.Activate then
    return false
  end
  if Game and Game.GetPlayer then
    local liveOk, live = pcall(Game.GetPlayer)
    if not liveOk or not live then
      return false
    end
  end

  local ok = safeCallQuiet(function()
    return camera:Activate(config.cameraBlendTime)
  end)

  if ok then
    state.cameraCallSite, state.cameraCallAt = label, state.frameClock or 0
    return true
  end

  local okTwoArg = safeCallQuiet(function()
    return camera:Activate(config.cameraBlendTime, true)
  end)

  if okTwoArg then
    state.cameraCallSite, state.cameraCallAt = label, state.frameClock or 0
    return true
  end

  local okZeroArg = safeCall(label .. ":Activate()", function()
    return camera:Activate()
  end)
  if okZeroArg then
    state.cameraCallSite, state.cameraCallAt = label, state.frameClock or 0
  end
  return okZeroArg
end

local function setCameraFov(camera)
  if not camera then
    return false
  end
  local okFov, fov = pcall(mod.effectiveFov)
  local now = state.modClock or 0
  if okFov and state.framingOut.fov == fov and (now - (state.fovWroteAt or -9)) < 0.5 and (now - (state.fovWroteAt or -9)) >= 0 then
    return true
  end
  local ok = false
  if okFov then ok = mod.callMethod(camera, "SetFOV", fov) end
  if ok then state.framingOut.fov = fov; state.fovWroteAt = now end

  return ok
end

local function setCameraOrientation(camera)
  if not camera then
    return false
  end
  return (mod.callMethod(camera, "SetLocalOrientation", makeNeutralQuaternion()))
end

local function slotWorldPosition(slotComp, name)
  local ok, found, wt = pcall(function() return slotComp:GetSlotTransform(name) end)
  if not ok then return nil end
  if wt == nil then wt = found end
  if wt == nil then return nil end
  local pos
  local okp = pcall(function()
    local p = wt.Position
    if p == nil then p = wt end
    if type(p) == "userdata" and p.ToVector4 ~= nil then pos = p:ToVector4()
    elseif WorldPosition ~= nil and WorldPosition.ToVector4 ~= nil then pos = WorldPosition.ToVector4(p)
    elseif p ~= nil and p.x ~= nil then pos = p end
  end)
  if not okp or pos == nil or pos.x == nil then return nil end
  return pos
end

local function getHeadLocalXY(player)
  local ok, result = safeCallQuiet(function()
    if not player or not player.GetSlotComponent then
      return nil
    end
    local slotComp = player:GetSlotComponent()
    if not slotComp then
      return nil
    end
    local headWorld = slotWorldPosition(slotComp, "Head")
    if not headWorld then
      return nil
    end
    local playerPos = mod.playerFrameRead(player, "GetWorldPosition")
    local q = mod.playerFrameRead(player, "GetWorldOrientation")
    if not playerPos or not q then
      return nil
    end
    local lx, ly = mod.quatRotate(-(vectorComponent(q, "i", 0)), -(vectorComponent(q, "j", 0)),
      -(vectorComponent(q, "k", 0)), vectorComponent(q, "r", 1),
      (headWorld.x or 0) - vectorComponent(playerPos, "x", 0),
      (headWorld.y or 0) - vectorComponent(playerPos, "y", 0),
      (headWorld.z or 0) - vectorComponent(playerPos, "z", 0))
    return { x = lx, y = ly }
  end)
  if ok and type(result) == "table" and result.x then
    if math.abs(result.x) <= 0.35 and math.abs(result.y) <= 0.35 then
      return result
    end
  end
  return nil
end

local function playerInCyberspace(player)
  if not player then
    return false
  end
  local ok, inside = safeCallQuiet(function()
    local system = Game.GetStatusEffectSystem()
    if not system then
      return false
    end
    local id = player:GetEntityID()
    return system:HasStatusEffectWithTag(id, "CyberspacePresence") == true
      or system:HasStatusEffectWithTag(id, "Cyberspace") == true
  end)
  return ok and inside == true
end

local function resetCameraRenderLayer(player, reason)
  if playerInCyberspace(player) then
    return false
  end
  local ok, done = safeCall("resetCameraRenderLayer", function()
    if type(NewObject) ~= "function" or not Enum or not Enum.new then
      return false
    end
    local quests = Game.GetQuestsSystem()
    if not quests or not quests.ExecuteNode then
      return false
    end
    local node = NewObject("questRenderFxManagerNodeDefinition")
    local layer = NewObject("questSetRenderLayer_NodeType")
    if not node or not layer then
      return false
    end
    layer.renderSceneLayer = Enum.new("RenderSceneLayer", "Default")
    node.type = layer
    quests:ExecuteNode(node)
    return true
  end)
  return ok and done == true
end

local function startCameraTransition(camera, target, duration, label, opts)
  if not camera then
    return false
  end

  opts = opts or {}

  local targetPosition = {
    x = target.x or 0,
    y = target.y or 0,
    z = target.z or 0,
    w = target.w or 1
  }
  local startPosition = targetPosition
  if opts.kind == "enter" and opts.animateFrom and camera.SetLocalPosition then
    safeCallQuiet(function()
      return camera:SetLocalPosition(makeVector4({
        x = opts.animateFrom.x or 0, y = opts.animateFrom.y or 0,
        z = opts.animateFrom.z or 0, w = opts.animateFrom.w or 1 }))
    end)
  end
  resetCameraRenderLayer(getPlayer(), opts.kind or "activate")
  local activated = activateCamera(camera, "tppCamera")
  state.tppActivationFailed = (not activated) or nil

  local animateFrom = nil
  if opts.kind == "enter" and opts.animateFrom then
    animateFrom = {
      x = opts.animateFrom.x or 0,
      y = opts.animateFrom.y or 0,
      z = opts.animateFrom.z or 0,
      w = opts.animateFrom.w or 1
    }
  end

  if camera.SetLocalPosition then
    local okImmediate = safeCall(label .. ":SetLocalPosition(immediate)", function()
      return camera:SetLocalPosition(makeVector4(targetPosition))
    end)

    if okImmediate then

      if animateFrom then
        local okStart = safeCallQuiet(function()
          return camera:SetLocalPosition(makeVector4(animateFrom))
        end)

        if okStart then
          startPosition = animateFrom
        end
      end
    end
  end

  local clearHeight = opts.clearHeight or 0
  local liftHeight = opts.liftHeight or clearHeight
  local liftLead = opts.liftLead or 0
  local bezier = nil
  if clearHeight > 0 then
    bezier = {
      p0 = startPosition,
      p1 = { x = startPosition.x or 0, y = (startPosition.y or 0) + liftLead, z = (startPosition.z or 0) + liftHeight, w = 1 },
      p2 = { x = targetPosition.x or 0, y = targetPosition.y or 0, z = (targetPosition.z or 0) + clearHeight, w = 1 },
      p3 = targetPosition
    }
  end

  state.cameraTransition = {
    camera = camera,
    start = startPosition,
    target = targetPosition,
    duration = duration or config.transitionDuration,
    elapsed = 0,
    label = label or "camera transition",
    kind = opts.kind,
    bezier = bezier,
    clearHeight = clearHeight,
    liftHeight = liftHeight,
    liftLead = liftLead,
    easePower = opts.easePower,
    headGuard = (not opts.measuredEye) and true or nil,
    head = { x = 0, y = 0, z = config.tppCamera.z },
    startYaw = opts.startYaw,
    startPitch = opts.startPitch
  }

  verifyCameraState("after " .. tostring(state.cameraTransition.label) .. " activation")
  return activated
end

local function updateCameraTransition(delta)
  local transition = state.cameraTransition
  if not transition then
    return
  end
  state.lookX, state.lookY = 0, 0
  state.controllerLookX, state.controllerLookY = 0, 0
  state.lookXCamera, state.lookYCamera = 0, 0
  state.controllerLookXCamera, state.controllerLookYCamera = 0, 0

  local dt = math.min(delta or 0, 0.05)

  local inspectOk, hasSetPos = pcall(mod.fieldOf, transition.camera, "SetLocalPosition")
  if not inspectOk or not hasSetPos then
    state.cameraTransition = nil
    if transition.kind == "exit" and finishFppRestore then
      finishFppRestore("exit transition aborted (camera unavailable)")
    end
    return
  end

  transition.elapsed = transition.elapsed + dt

  local progress = 1
  if transition.duration and transition.duration > 0 then
    progress = math.min(transition.elapsed / transition.duration, 1)
  end

  local eased = easeInOutCubic(progress)
  local easedPos = mod.easeTransitionPosition(progress, transition.kind, transition.easePower)
  if transition.kind == "exit" and transition.liveEye and transition.bezier then
    local eye = mod.getEyeLocal(getPlayer())
    if eye then
      local seat = mod.transitionSeat(eye, transition.liftHeight)
      transition.target = seat
      transition.bezier.p3 = seat
      transition.bezier.p2 = { x = seat.x, y = seat.y + (transition.liftLead or 0), z = seat.z + (transition.liftHeight or 0), w = 1 }
    end
  end
  local current
  local bezier = transition.bezier
  if bezier then
    current = cubicBezierVector4(bezier.p0, bezier.p1, bezier.p2, bezier.p3, easedPos)
  else
    current = interpolateVector4(transition.start, transition.target, easedPos)
  end

  local guarded = transition.headGuard and transition.head
  if guarded then
    local nearHeadWindow = (transition.kind == "enter" and progress <= 0.15)
      or (transition.kind == "exit" and progress >= 0.85)

    if nearHeadWindow then
      local head = transition.head
      local dx = (current.x or 0) - (head.x or 0)
      local dy = (current.y or 0) - (head.y or 0)
      local dz = (current.z or 0) - (head.z or 0)

      if ((dx * dx) + (dy * dy) + (dz * dz)) <= (0.25 * 0.25) then
        local minZ = (head.z or 0) + 0.15

        if transition.kind == "enter" then
          local startZ = (transition.start and transition.start.z) or minZ
          if startZ < minZ then
            minZ = startZ
          end
        end

        local landing = transition.kind == "exit" and ((dx * dx) + (dy * dy)) <= (0.10 * 0.10)

        if not landing and (current.z or 0) < minZ then
          current.z = minZ
        end
      end
    end
  end

  if transition.startYaw then
    local remain = 1 - eased
    state.orbitYaw = normalizeDegrees((transition.startYaw or 0) * remain)
    state.orbitPitch = (transition.startPitch or 0) * remain
    local okOri, hasSetOri = pcall(mod.fieldOf, transition.camera, "SetLocalOrientation")
    if okOri and hasSetOri then
      local rigKeep = (transition.kind == "exit") and remain or 1
      mod.callMethod(transition.camera, "SetLocalOrientation", quaternionFromEuler((transition.startRoll or 0) * remain,
        clamp(state.orbitPitch + (config.verticalAngle or 0) * rigKeep, -mod.rigPitchLimit, mod.rigPitchLimit),
        state.orbitYaw + (config.orbitAngle or 0) * rigKeep))
    end
  end

  current = mod.transitionClamp(transition, current, dt)
  local okSet = mod.callMethod(transition.camera, "SetLocalPosition", makeVector4(current))

  if not okSet then
    state.cameraTransition = nil
    if transition.kind == "exit" and finishFppRestore then
      finishFppRestore("exit transition aborted (SetLocalPosition failed)")
    end
    return
  end

  if progress >= 1 then
    local landing = transition.target
    if (transition.collisionZoom or 0) > 0 then
      landing = current
      if transition.kind == "enter" then
        state.collisionZoom = transition.collisionZoom
      end
    end
    mod.callMethod(transition.camera, "SetLocalPosition", makeVector4(landing))
    state.cameraTransition = nil

    if transition.kind == "exit" then
      if finishFppRestore then
        finishFppRestore("after FPP exit transition")
      end
      return
    end

    verifyCameraState("after " .. tostring(transition.label) .. " completion")
    if applyVisibleRenderStackAfterVerifiedCamera then
      applyVisibleRenderStackAfterVerifiedCamera("after TPP camera transition")
    end
  end
end

local function getCameraWorldTranslation(camera, stashKey)
  if not camera then
    return nil
  end

  local okTransform, transform = mod.callMethod(camera, "GetLocalToWorld")

  if not okTransform or not transform then
    if stashKey then
      state[stashKey] = nil
    end
    return nil
  end
  if stashKey then
    state[stashKey] = transform
  end

  local okTranslation, translation = mod.callMethod(transform, "GetTranslation")

  if okTranslation then
    return translation
  end

  return nil
end

mod.eyeLocalRead = function(player)
  if not player then
    return nil
  end
  local fppCamera = getFppCamera(player)
  local world = getCameraWorldTranslation(fppCamera)
  if not world then
    return nil
  end
  local playerPos = mod.playerFrameRead(player, "GetWorldPosition")
  local q = mod.playerFrameRead(player, "GetWorldOrientation")
  if not playerPos or not q then
    return nil
  end
  local dz = vectorComponent(world, "z", 0) - vectorComponent(playerPos, "z", 0)
  local lx, ly = mod.quatRotate(-(vectorComponent(q, "i", 0)), -(vectorComponent(q, "j", 0)),
    -(vectorComponent(q, "k", 0)), vectorComponent(q, "r", 1),
    vectorComponent(world, "x", 0) - vectorComponent(playerPos, "x", 0),
    vectorComponent(world, "y", 0) - vectorComponent(playerPos, "y", 0), dz)
  return { x = lx, y = ly, z = dz, w = 1 }
end

mod.getEyeLocal = function(player)
  local ok, result = safeCallQuiet(mod.eyeLocalRead, player)
  if ok and type(result) == "table" and type(result.z) == "number" then
    if result.z > 0.4 and result.z < 2.2 and math.abs(result.x or 0) <= 0.5 and math.abs(result.y or 0) <= 0.5 then
      return result
    end
  end
  return nil
end

mod.transitionLiftFor = function()
  return config.transitionLiftHeight or 0
end

local function getCameraLocalPosition(camera)
  if not camera then
    return nil
  end

  local okPosition, position = mod.callMethod(camera, "GetLocalPosition")

  if okPosition then
    return copyVector4(position)
  end

  return nil
end

mod.cameraOffsetVerifiable = function(o)
  return math.abs(o.y or 0) >= 0.50 or math.abs(o.z or 0) >= 0.50 or math.abs(o.x or 0) >= 0.25
end

verifyCameraState = function(reason, quiet)
  local player = getPlayer()
  local tppCamera = getTppCamera(player)
  local tppLocal = getCameraLocalPosition(tppCamera)
  local tppOffsetApplied = false

  if tppLocal then
    tppOffsetApplied = mod.cameraOffsetVerifiable(tppLocal)
  end

  if not tppOffsetApplied and state.cameraTransition and state.cameraTransition.kind == "enter" then
    tppOffsetApplied = mod.cameraOffsetVerifiable(state.cameraTransition.target or {})
  end

  if state.requestedMode == "TPP" then
    if state.tppActivationFailed and tppCamera and state.enabled and not mod.gameDrivesCamera()
       and not mod.gameCameraRetryHeld(player) and activateCamera(tppCamera, "tppCamera") then
      state.tppActivationFailed = nil
    end
    if tppCamera and tppOffsetApplied and not state.tppActivationFailed then
      state.cameraVerifyFailStreak = 0
      state.verifiedCamera = "TPP"
      if config.customAnimations ~= false then
        setTppCustomAnims(player, true, "verify reassert", true)
      end
      mod.setTppIdleBreakGate(player)
      mod.setTppJumpLatch(player, true, "verify reassert", true)
      mod.reassertFallCommitFloats(player, "verify reassert")
      mod.setTppSprintStop(player, true)
      setIdleTurnSuppression(player, true, "verify reassert", true)
      if not state.pickupPulseUntil then
        mod.dropTppPickupPulse(player, "verify reassert", true)
      end
    else
      local hysteresis = (config.bodyStack and config.bodyStack.cameraFailHysteresis) or 3
      state.cameraVerifyFailStreak = (state.cameraVerifyFailStreak or 0) + 1

      if state.tppActivationFailed or not (state.verifiedCamera == "TPP" and state.cameraVerifyFailStreak < hysteresis) then
        state.verifiedCamera = "FAILED"
      end
    end
  else
    state.cameraVerifyFailStreak = 0
    state.verifiedCamera = "FPP"
  end

  if quiet and state.verifiedCamera == "TPP" and applyVisibleRenderStackAfterVerifiedCamera then
    applyVisibleRenderStackAfterVerifiedCamera("periodic verified camera")
  end

  return state.verifiedCamera
end

local getCameraMotionSample

mod.sweepBoom = function(spatialQueries, px, py, pz, bx, by, bz, fullLen, castOffsets)
  local cam = config.camera
  local rayCount = (castOffsets == false) and 1 or 5
  local groups = cam.cameraCollisionGroups
  local rx, ry, rz = by, -bx, 0.0
  local rlen = math.sqrt(rx * rx + ry * ry + rz * rz)
  if rlen < 1e-4 then rx, ry, rz, rlen = 1.0, 0.0, 0.0, 1.0 end
  rx, ry, rz = rx / rlen, ry / rlen, rz / rlen
  local ux, uy, uz = ry * bz - rz * by, rz * bx - rx * bz, rx * by - ry * bx
  local R = cam.cameraCollisionRadius or 0.22
  local offsets = mod.sweepOffsets
  if offsets == nil then
    offsets = { { 0, 0, 0 }, { 0, 0, 0 }, { 0, 0, 0 }, { 0, 0, 0 }, { 0, 0, 0 } }
    mod.sweepOffsets = offsets
  end
  offsets[2][1], offsets[2][2], offsets[2][3] = R * rx, R * ry, R * rz
  offsets[3][1], offsets[3][2], offsets[3][3] = -R * rx, -R * ry, -R * rz
  offsets[4][1], offsets[4][2], offsets[4][3] = R * ux, R * uy, R * uz
  offsets[5][1], offsets[5][2], offsets[5][3] = -R * ux, -R * uy, -R * uz
  local nearestHit, hitCount, hitNormal, hitGroup = nil, 0, nil, nil
  local okFn, raycast = pcall(mod.fieldOf, spatialQueries, "SyncRaycastByCollisionGroup")
  if not okFn or not raycast then
    state.spatialQueriesSystem = nil
    return nearestHit, hitCount, hitNormal, hitGroup
  end
  for i = 1, rayCount do
    local o = offsets[i]
    local fx, fy, fz = px + o[1], py + o[2], pz + o[3]
    local from, to = mod.sweepEndpoints(fx, fy, fz, fx + bx * fullLen, fy + by * fullLen, fz + bz * fullLen)
    local rayHit = false
    for _, collisionGroup in ipairs(groups) do
      local ok, success, trace = pcall(raycast, spatialQueries, from, to, collisionGroup, false, false)
      if not ok then
        if rayHit then hitCount = hitCount + 1 end
        state.spatialQueriesSystem = nil
        return nearestHit, hitCount, hitNormal, hitGroup
      end
      local pos = success and trace and trace.position
      if pos then
        rayHit = true
        local along = (vectorComponent(pos, "x", 0) - px) * bx
          + (vectorComponent(pos, "y", 0) - py) * by
          + (vectorComponent(pos, "z", 0) - pz) * bz
        if not nearestHit or along < nearestHit then
          nearestHit, hitGroup = along, collisionGroup
        end
      end
    end
    if rayHit then hitCount = hitCount + 1 end
  end
  return nearestHit, hitCount, hitNormal, hitGroup
end

mod.transitionClamp = function(transition, current, dt)
  local player = getPlayer()
  if not player or not current then
    return current
  end
  local cam = config.camera
  local fppWorld = getCameraWorldTranslation(getFppCamera(player))
  local playerPos = mod.playerFrameRead(player, "GetWorldPosition")
  local q = mod.playerFrameRead(player, "GetWorldOrientation")
  if not fppWorld or not playerPos or not q then
    return current
  end
  local px, py, pz = vectorComponent(fppWorld, "x", 0), vectorComponent(fppWorld, "y", 0), vectorComponent(fppWorld, "z", 0)
  local qi, qj, qk, qr = vectorComponent(q, "i", 0), vectorComponent(q, "j", 0), vectorComponent(q, "k", 0), vectorComponent(q, "r", 1)
  local ex, ey, ez = mod.quatRotate(-qi, -qj, -qk, qr, px - vectorComponent(playerPos, "x", 0),
    py - vectorComponent(playerPos, "y", 0), pz - vectorComponent(playerPos, "z", 0))
  if not (ez > 0.4 and ez < 2.2) then
    return current
  end
  local dx, dy, dz = (current.x or 0) - ex, (current.y or 0) - ey, (current.z or 0) - ez
  local len = math.sqrt((dx * dx) + (dy * dy) + (dz * dz))
  transition.collisionLen = len
  local minLen = cam.cameraCollisionMinLength or 0.45
  if len <= minLen + 1e-3 then
    transition.collisionZoom = 0
    return current
  end
  local spatialQueries = state.spatialQueriesSystem
  if spatialQueries == nil then
    local okSq, sq = mod.callGlobal(Game, "GetSpatialQueriesSystem")
    if okSq and sq then
      state.spatialQueriesSystem = sq
      spatialQueries = sq
    end
  end
  local okCast, canCast = pcall(mod.fieldOf, spatialQueries, "SyncRaycastByCollisionGroup")
  if not okCast then
    state.spatialQueriesSystem = nil
  end
  if not okCast or not canCast then
    return current
  end
  local wx, wy, wz = mod.quatRotate(qi, qj, qk, qr, dx / len, dy / len, dz / len)
  local nearestHit = mod.sweepBoom(spatialQueries, px, py, pz, wx, wy, wz, len, true)
  local targetLen = len
  if nearestHit then
    targetLen = math.min(len, nearestHit - (cam.cameraCollisionGap or 0.14))
  end
  local denom = len - minLen
  local raw = clamp((len - clamp(targetLen, minLen, len)) / denom, 0, 1)
  local zoom = transition.collisionZoom or 0
  if raw > zoom then
    zoom = raw
  elseif (zoom - raw) > ((cam.cameraCollisionDeadband or 0.02) / denom) then
    zoom = clamp(zoom + (raw - zoom) * math.min((dt or 0) * (cam.cameraCollisionOutSpeed or 3.5), 1), 0, 1)
  end
  transition.collisionZoom = zoom
  if zoom <= 0 then
    return current
  end
  local k = (len - (zoom * denom)) / len
  local out = mod.transitionClampOut
  if out == nil then
    out = { x = 0, y = 0, z = 0, w = 1 }
    mod.transitionClampOut = out
  end
  out.x, out.y, out.z, out.w = ex + (dx * k), ey + (dy * k), ez + (dz * k), current.w or 1
  return out
end

mod.headGuardRefusedNotice = "Immersive Third Person: the mod's RED4ext plugin (ImmersiveThirdPerson.dll) cannot turn off the head fade on this game version - V's head can fade when the camera comes close"
mod.updateHeadGuard = function()
  local want = state.enabled and not state.headCameraFirstHeld and true or false
  if state.headGuardMissing then
    if want and state.headGuardNotice then
      if state.headGuardNotice == mod.pluginMissingNotice then
        mod.notePluginMissing()
      else
        mod.parkFaultNotice(state.headGuardNotice)
      end
      state.headGuardNotice = nil
    end
    return
  end
  if want == state.headGuardApplied then return end
  if want and not state.headGuardReadyChecked then
    state.headGuardReadyChecked = true
    local okReady, ready = mod.callGlobal(Game, "ITPHeadGuardIsReady")
    if okReady and ready == false then
      state.headGuardMissing = true
      mod.parkFaultNotice(mod.headGuardRefusedNotice)
      return
    end
  end
  local okSet, setAnswer = mod.callGlobal(Game, "ITPHeadGuardSetEnabled", want)
  local landed = okSet and setAnswer ~= false
  if landed then
    local okRead, readBack = mod.callGlobal(Game, "ITPHeadGuardIsEnabled")
    landed = not (okRead and type(readBack) == "boolean" and readBack ~= want)
  end
  if not landed then
    state.headGuardMissing = true
    if okSet and want then
      state.headGuardNotice = "Immersive Third Person: the mod's RED4ext plugin (ImmersiveThirdPerson.dll) could not turn off the head fade - V's head can fade when the camera comes close"
    elseif okSet then
      state.headGuardNotice = "Immersive Third Person: the mod's RED4ext plugin (ImmersiveThirdPerson.dll) could not turn the head fade back on - the game's near-camera head fade stays off"
    elseif mod.pluginAnswers() then
      state.headGuardNotice = mod.headGuardRefusedNotice
    else
      state.headGuardNotice = mod.pluginMissingNotice
    end
    return
  end
  state.headGuardApplied = want
end

local function updateCameraCollisionZoom(player, delta, pose, eyePivot)
  local cam = config.camera
  local ex, ey, ez = 0, 0, state.collisionPivotLocalZ or 1.60
  local rootWorld = mod.playerFrameRead(player, "GetWorldPosition")
  local q = mod.playerFrameRead(player, "GetWorldOrientation")
  local qi, qj, qk, qr = nil, 0, 0, 1
  if eyePivot and rootWorld and q then
    qi, qj, qk, qr = vectorComponent(q, "i", 0), vectorComponent(q, "j", 0), vectorComponent(q, "k", 0), vectorComponent(q, "r", 1)
    ez = vectorComponent(eyePivot, "z", 0) - vectorComponent(rootWorld, "z", 0)
    ex, ey = mod.quatRotate(-qi, -qj, -qk, qr, vectorComponent(eyePivot, "x", 0) - vectorComponent(rootWorld, "x", 0),
      vectorComponent(eyePivot, "y", 0) - vectorComponent(rootWorld, "y", 0), ez)
  end
  local dx, dy, dz = pose.x - ex, pose.y - ey, pose.z - ez
  local fullLen = math.sqrt((dx * dx) + (dy * dy) + (dz * dz))

  local spatialQueries = state.spatialQueriesSystem
  if spatialQueries == nil then
    local okSq, sq = mod.callGlobal(Game, "GetSpatialQueriesSystem")
    if okSq and sq then
      state.spatialQueriesSystem = sq
      spatialQueries = sq
    end
  end
  local okCast, canCast = pcall(mod.fieldOf, spatialQueries, "SyncRaycastByCollisionGroup")
  if not okCast then
    state.spatialQueriesSystem = nil
  end
  if not okCast or not canCast or qi == nil then
    state.collisionClearedLen = nil
    state.collisionZoom = approachValue(state.collisionZoom or 0, 0, (delta or 0) * (cam.cameraCollisionOutSpeed or 3.5))
    state.collisionScale = 1 - (state.collisionZoom or 0) * (1 - math.min(1, (cam.cameraCollisionMinLength or 0.45) / math.max(0.5, fullLen)))
  elseif fullLen >= 0.05 then
    local bx, by, bz = mod.quatRotate(qi, qj, qk, qr, dx / fullLen, dy / fullLen, dz / fullLen)
    local px, py, pz = vectorComponent(eyePivot, "x", 0), vectorComponent(eyePivot, "y", 0), vectorComponent(eyePivot, "z", 0)
    local sweep = mod.sweepBoom

    local quiet = state.collisionQuietFrames or 0
    local cadence = cam.cameraCollisionOpenSpaceCadence or 2
    local castOffsets = true
    if cadence > 1 and quiet >= (cam.cameraCollisionOpenSpaceQuietFrames or 10) then
      local phase = ((state.collisionSweepPhase or 0) + 1) % cadence
      state.collisionSweepPhase = phase
      castOffsets = phase == 0
    else
      state.collisionSweepPhase = 0
    end
    local nearestHit, hitCount = sweep(spatialQueries, px, py, pz, bx, by, bz, fullLen, castOffsets)
    state.collisionQuietFrames = (hitCount > 0) and 0 or math.min(quiet + 1, 100000)

    local targetLen = fullLen
    if nearestHit then
      targetLen = math.min(fullLen, nearestHit - (cam.cameraCollisionGap or 0.14))
    end
    local minLen = math.min(cam.cameraCollisionMinLength or 0.45, fullLen)
    local clampedLen = clamp(targetLen, minLen, fullLen)
    state.collisionClearedLen = clampedLen
    local denom = fullLen - minLen
    local rawTargetZoom = denom > 1e-3 and clamp((fullLen - clampedLen) / denom, 0, 1) or 0

    local cur = state.collisionZoom or 0
    local rising = rawTargetZoom > cur
    local deadZoom = denom > 1e-3 and ((cam.cameraCollisionDeadband or 0.02) / denom) or 0
    if rising then
      state.collisionZoom = rawTargetZoom
    elseif (cur - rawTargetZoom) > deadZoom then
      state.collisionZoom = clamp(cur + (rawTargetZoom - cur) * math.min((delta or 0) * (cam.cameraCollisionOutSpeed or 3.5), 1), 0, 1)
    end
    state.collisionScale = fullLen > 1e-3 and (1 - (state.collisionZoom or 0) * (1 - minLen / fullLen)) or 1

  end

  local scale = clamp(state.collisionScale or 1, 0.05, 1)
  local cleared = state.collisionClearedLen
  if cleared ~= nil and fullLen > 1e-3 and (fullLen * scale) > cleared then
    scale = math.max(cleared / fullLen, 0.05)
  end
  state.framingOut.applied = fullLen * scale
  if scale >= 1 then
    return pose
  end
  local out = mod.collisionPoseOut
  if out == nil then
    out = {}
    mod.collisionPoseOut = out
  end
  out.x, out.y, out.z, out.w = ex + (dx * scale), ey + (dy * scale), ez + (dz * scale), 1
  return out
end

local function updateMovementState(delta)
  state.analogTimer = math.max(0, state.analogTimer - (delta or 0))
  if state.analogTimer <= 0 then
    state.analogX = 0
    state.analogY = 0
    state.analogLastMag = 0
  end

  local x = state.analogX
  local y = state.analogY

  if state.moveRight then
    x = x + 1
  end
  if state.moveLeft then
    x = x - 1
  end
  if state.moveForward then
    y = y + 1
  end
  if state.moveBack then
    y = y - 1
  end

  x = clamp(x, -1, 1)
  y = clamp(y, -1, 1)

  local magnitude = math.sqrt((x * x) + (y * y))
  local movementActive = magnitude > config.camera.movementDeadzone
  if movementActive then state.stopFacingLastAngle = math.deg(atan2(-x, y)) end

  local prevComputed = state.headLookMoveEdgePrev
  state.headLookMoveEdgePrev = movementActive
  state.movementActive = movementActive
  if movementActive then
    state.moveKeyUpSeen = false
    state.moveReleaseEdge = false
  elseif prevComputed == true and state.moveKeyUpSeen then
    state.moveKeyUpSeen = false
    state.moveReleaseEdge = true
  end
  if movementActive and prevComputed == false and state.headLookActive then
    mod.headLookRelease("movement edge")
  end

  return movementActive
end

mod.idleOrbitTrustSeconds = 1.5

local function updateIdleOrbit(delta)
  local released = state.moveReleaseEdge
  state.moveReleaseEdge = false
  if not config.idleOrbit then
    state.idleTime = 0
    state.idleOrbitTrusted = false
    state.idleOrbitActive = false
    return
  end

  if state.autoPerspective and state.autoPerspective.alertReleased then
    state.idleTime = 0
    state.idleOrbitTrusted = false
    if state.idleOrbitActive then
      state.idleOrbitActive = false
    end
    return
  end

  if config.camera.move360 then
    state.idleOrbitTrusted = false
  elseif released then
    state.idleOrbitTrusted = true
    state.idleOrbitTrustedAt = state.modClock or 0
  end
  local physMoving = mod.physicallyMoving()
  local followHold = (state.sprintStopFollowActive == true or mod.knockdownHoldsOrbit()) and not config.camera.move360
  if state.idleOrbitTrusted and not released and not followHold
     and (physMoving == false
          or ((state.modClock or 0) - (state.idleOrbitTrustedAt or 0)) >= mod.idleOrbitTrustSeconds) then
    state.idleOrbitTrusted = false
  end
  if state.movementActive or (physMoving == true and not state.idleOrbitTrusted and not followHold) then
    state.idleTime = 0
    state.idleOrbitTrusted = false
    state.idleOrbitActive = false
    return
  end

  state.idleTime = state.idleTime + (delta or 0)

  if not state.idleOrbitActive
     and (state.idleOrbitTrusted or state.idleTime >= (config.idleOrbitGrace or 0.3)) then
    state.idleOrbitActive = true
  end
end

local function applyLookInput(delta)
  if state.photoModeWasActive == true then
    state.lookX, state.lookY = 0, 0
    state.controllerLookX, state.controllerLookY = 0, 0
    state.lookXCamera, state.lookYCamera = 0, 0
    state.controllerLookXCamera, state.controllerLookYCamera = 0, 0
    return
  end
  local frameDelta = delta or 0
  local sensScale = config.camera.sensitivityScale or 1.0
  local lookX, lookY = state.lookX, state.lookY
  if lookX == 0 and lookY == 0 then
    lookX, lookY = (state.lookXCamera or 0), (state.lookYCamera or 0)
  end
  local padX, padY = state.controllerLookX, state.controllerLookY
  if padX == 0 and padY == 0 then
    padX, padY = (state.controllerLookXCamera or 0), (state.controllerLookYCamera or 0)
  end
  local horizontal = ((lookX / 4) / (30 / config.camera.horizontalSensitivity)) * sensScale
  local vertical = ((lookY / 4) / (30 / config.camera.verticalSensitivity)) * sensScale
  horizontal = horizontal + (padX * config.camera.controllerSensitivity * sensScale * frameDelta)
  vertical = vertical + (padY * config.camera.controllerSensitivity * sensScale * frameDelta)

  if isFreeLookActive() then
    if state.frontViewYaw ~= nil then
      state.frontViewYaw = normalizeDegrees(state.frontViewYaw - horizontal)
    else
      state.orbitYaw = normalizeDegrees(state.orbitYaw - horizontal)
    end
  else
    state.orbitYaw = approachValue(state.orbitYaw, 0, config.camera.turnSpeed * frameDelta)
  end
  state.orbitPitch = clamp(state.orbitPitch + vertical, config.camera.pitchMin, config.camera.pitchMax)
  state.lookX = 0
  state.lookY = 0
  state.controllerLookX = 0
  state.controllerLookY = 0
  state.lookXCamera = 0
  state.lookYCamera = 0
  state.controllerLookXCamera = 0
  state.controllerLookYCamera = 0
end

mod.getPlayerWorldYaw = function(player)
  local q = mod.playerFrameRead(player, "GetWorldOrientation")
  if not q then return nil end
  local i = vectorComponent(q, "i", 0)
  local j = vectorComponent(q, "j", 0)
  local k = vectorComponent(q, "k", 0)
  local r = vectorComponent(q, "r", 1)
  return math.deg(atan2(2.0 * ((r * k) + (i * j)), 1.0 - 2.0 * ((j * j) + (k * k))))
end

mod.readActiveViewYaw = function()
  local okSystem, cameraSystem = mod.callGlobal(Game, "GetCameraSystem")
  if not okSystem or not cameraSystem then return nil end
  local ok, fwd = mod.callMethod(cameraSystem, "GetActiveCameraForward")
  if not ok or not fwd then return nil end
  local x = vectorComponent(fwd, "x", 0)
  local y = vectorComponent(fwd, "y", 0)
  if x == 0 and y == 0 then return nil end
  return math.deg(atan2(-x, y))
end

mod.readBodyForwardYaw = function(player)
  local ok, fwd = mod.callMethod(player, "GetWorldForward")
  if not ok or not fwd then return nil end
  local x = vectorComponent(fwd, "x", 0)
  local y = vectorComponent(fwd, "y", 0)
  if x == 0 and y == 0 then return nil end
  return math.deg(atan2(-x, y))
end

mod.tppCameraIsRendering = function(player)
  local orbit = mod.rigLocalYaw(1)
  if math.abs(orbit) < 20 then return true end
  local viewYaw = mod.readActiveViewYaw()
  local bodyYaw = mod.readBodyForwardYaw(player)
  if viewYaw == nil or bodyYaw == nil then return true end
  local offBody = math.abs(normalizeDegrees(viewYaw - bodyYaw))
  local offOrbit = math.abs(normalizeDegrees(viewYaw - (bodyYaw + orbit)))
  return offOrbit <= offBody
end

mod.activeCameraOwner = function(player)
  if not player then
    return nil
  end
  local fppCamera = getFppCamera(player)
  local tppCamera = getTppCamera(player)
  if not fppCamera or not tppCamera then
    return nil
  end
  local okActive, active = safeCallQuiet(function()
    if not Game or not Game.GetCameraSystem then return nil end
    local cameraSystem = Game.GetCameraSystem()
    if not cameraSystem or not cameraSystem.GetActiveCameraWorldTransform then return nil end
    local transform = (Transform and Transform.new and Transform.new())
      or (WorldTransform and WorldTransform.new and WorldTransform.new())
    if not transform then return nil end
    if not cameraSystem:GetActiveCameraWorldTransform(transform) then return nil end
    local pos = transform.position
    if pos == nil and transform.GetPosition then pos = transform:GetPosition() end
    if pos == nil and transform.GetTranslation then pos = transform:GetTranslation() end
    if pos == nil and transform.GetWorldPosition and WorldPosition and WorldPosition.ToVector4 then
      pos = WorldPosition.ToVector4(transform:GetWorldPosition())
    end
    return pos
  end)
  if not okActive or not active or active.x == nil then
    return nil
  end
  local fppWorld = getCameraWorldTranslation(fppCamera)
  local tppWorld = getCameraWorldTranslation(tppCamera)
  if not fppWorld or not tppWorld or fppWorld.x == nil or tppWorld.x == nil then
    return nil
  end
  local function distance2(a, b)
    local dx = (a.x or 0) - (b.x or 0)
    local dy = (a.y or 0) - (b.y or 0)
    local dz = (a.z or 0) - (b.z or 0)
    return dx * dx + dy * dy + dz * dz
  end
  if distance2(active, fppWorld) <= distance2(active, tppWorld) then
    return "FPP"
  end
  return "TPP"
end

mod.turnWindowCeiling = function()
  return (config.camera.turnToCameraTurnSeconds or 0.30) + 0.15
end

mod.turnWindowCap = function()
  return 3.0 * (config.camera.turnToCameraTurnSeconds or 0.30) + 0.15
end

mod.turnWindowRateEpsilon = 0.001

mod.turnWindowSet = function(v)
  local ok, landed = mod.bridgeCallLanded("TurnWindowSet", v and true or false)
  state.turnWindowLive = v and true or false
  return ok and landed == true
end

mod.turnWindowTick = function(delta)
  if not state.turnWindowWanted then return end
  if not config.camera.turnInPlace then
    mod.turnWindowRelease()
    return
  end
  local rateNow = state.moveAlignRate or 0
  if rateNow > (state.turnWindowRateSeen or 0) + mod.turnWindowRateEpsilon then
    state.turnWindowRateSeen = rateNow
    state.turnWindowSeconds = 0
  end
  state.turnWindowSeconds = (state.turnWindowSeconds or 0) + (delta or 0)
  state.turnWindowTotal = (state.turnWindowTotal or 0) + (delta or 0)
  if state.turnWindowSeconds >= mod.turnWindowCeiling() then
    mod.turnWindowRelease()
    return
  end
  if state.turnWindowTotal >= mod.turnWindowCap() then
    mod.turnWindowRelease()
    return
  end
  mod.bridgeCallLanded("TurnWindowTick")
end

mod.turnWindowRelease = function()
  state.turnWindowWanted = false
  if not state.turnWindowLive then return end
  return mod.turnWindowSet(false)
end

mod.onLadderNow = function(player)
  local now = state.modClock or 0
  local locod = player and autoReadPsmInt(player, "LocomotionDetailed") or nil
  if locod ~= nil and locod >= mod.psmDetailed.Ladder and locod <= mod.psmDetailed.LadderJump then
    state.ladderSeenAt = now
    return true
  end
  return state.ladderSeenAt ~= nil and (now - state.ladderSeenAt) < 1.3
end

mod.releaseBodyTurn = function()
  mod.turnWindowRelease()
  mod.bridgeCallLanded("WithdrawPendingTurn")
end

mod.knockdownTurnLive = function(bridge)
  local frame = state.frameSeq or 0
  if state.knockdownTurnFrame == frame then return state.knockdownTurnValue end
  local ok, live = mod.callMethod(bridge, "KnockdownTurnLive")
  local value = (ok and live == true) and true or false
  local held = state.knockdownTurnDownFrames
  if value then
    held = 0
  elseif not state.knockdownTurnValue and held < mod.move360Tuning.postHoldFrames then
    held = held + 1
  end
  state.knockdownTurnFrame, state.knockdownTurnValue, state.knockdownTurnDownFrames = frame, value, held
  return value
end

mod.knockdownTurnSettled = function(bridge)
  return not mod.knockdownTurnLive(bridge) and state.knockdownTurnDownFrames >= mod.move360Tuning.postHoldFrames
end

mod.knockdownHoldsOrbit = function()
  return not mod.knockdownTurnSettled(getVisibleRenderBridge())
end

mod.turnInstantSeconds = 0.000001
mod.turnCommandedDoneDeg = 0.25

mod.noteBodyYawWrite = function(kind, yaw, dur)
  local rec = state.bodyYawWrites
  local seq = rec.seq + 1
  local i = ((seq - 1) % rec.size) + 1
  rec.kind[i], rec.frame[i], rec.yaw[i], rec.dur[i], rec.clock[i] = kind, state.frameSeq or 0, yaw, dur, state.modClock or 0
  rec.seq = seq
end

mod.noteFallCommit = function(level, remaining, ground, vz, ease, easeOk, commitOk, again, detailed)
  local rec = state.fallRecord
  if not again then
    rec.seq = rec.seq + 1
    rec.landedAt, rec.landedState, rec.droppedAt, rec.easeLoweredAt = -1, 0, -1, -1
    state.fallRecordLandWait = true
  end
  rec.commitAt, rec.commitFrame, rec.timer = state.modClock or 0, state.frameSeq or 0, state.fallCommitTimer or 0
  rec.level, rec.remaining, rec.ground, rec.vz = level, remaining or -1, ground or -3, vz or 0
  rec.fromJump, rec.ease, rec.easeOk = state.fallFromJump == true, ease == true, easeOk == true
  rec.commitOk, rec.judgedAgain, rec.detailed = commitOk == true, again == true, detailed or 0
end

mod.noteFallDrop = function(easeLowered)
  local rec = state.fallRecord
  if rec.seq == 0 then return end
  rec.droppedAt = state.modClock or 0
  if easeLowered and rec.ease and rec.easeLoweredAt < 0 then rec.easeLoweredAt = rec.droppedAt end
end

mod.commandBodyYaw = function(worldYaw)
  local ok, done = mod.bridgeCall("InjectBodyTurnNow", worldYaw, mod.turnInstantSeconds)
  if ok and done == true then
    mod.noteBodyYawWrite(1, worldYaw, mod.turnInstantSeconds)
    state.bodyCommandSeq = state.frameSeq
    if state.boneResyncAt ~= nil and mod.boneResyncTailLive(nil) then state.boneResyncCmdAt = state.boneResyncAt end
    return true
  end
  return false
end

mod.boneResyncSeconds = 0.30
mod.boneGuardDeg = 3.0
mod.boneGuardHoldSeconds = 0.30
mod.boneGuardCooldownSeconds = 1.0
mod.boneGuardStillDegPerFrame = 0.5

mod.resyncCameraBone = function(bodyYaw, reason)
  if state.bodyCommandSeq ~= nil and state.bodyCommandSeq == state.frameSeq then
    state.boneResyncPending = tostring(reason)
    state.boneResyncPendingSeq = state.frameSeq
    return false
  end
  local ok, done = mod.bridgeCall("InjectBodyTurnNow", bodyYaw, mod.boneResyncSeconds)
  if ok and done == true then
    mod.noteBodyYawWrite(2, bodyYaw, mod.boneResyncSeconds)
    state.boneGuardLastAt = state.modClock or 0
    state.boneResyncAt = state.modClock or 0
    state.boneResyncYaw = bodyYaw
    state.boneResyncCmdAt = nil
    return true
  end
  return false
end

mod.boneResyncTailSeconds = 0.05
mod.boneResyncTailLive = function(delta)
  local at = state.boneResyncAt
  if at == nil then return false end
  local margin = math.max(mod.boneResyncTailSeconds, 2 * (delta or 0))
  return ((state.modClock or 0) - at) <= (mod.boneResyncSeconds + margin)
end

mod.boneResyncKeepDeg = 0.01
mod.keepBoneResync = function(player, delta)
  local heldYaw = state.boneResyncYaw
  if not player or heldYaw == nil or state.cameraTransition or state.bodyCommandSeq == state.frameSeq then return end
  if state.verifiedCamera == "FAILED" or state.headingLockOwned == false then return end
  if state.boneResyncCmdAt == nil or state.boneResyncCmdAt ~= state.boneResyncAt then return end
  if not mod.boneResyncTailLive(delta) then return end
  if state.moveAligning and not state.moveAlignInjected then return end
  local bodyYaw = mod.getPlayerWorldYaw(player)
  if bodyYaw == nil or math.abs(normalizeDegrees(bodyYaw - heldYaw)) <= mod.boneResyncKeepDeg then return end
  if not mod.tppCameraIsRendering(player) then return end
  if not mod.knockdownTurnSettled(getVisibleRenderBridge()) then return end
  if not isFreeLookActive() then
    mod.resyncCameraBone(bodyYaw, "keeper hand-off")
    return
  end
  local m360 = state.move360
  if m360 ~= nil and m360.allowed and m360.hold then return end
  mod.commandBodyYaw(bodyYaw)
end

mod.readCameraBoneLag = function(player, bodyYaw)
  if bodyYaw == nil then return nil end
  local t = state.fppEyeTransform
  if not t then return nil end
  local okAxis, ax = mod.callMethod(t, "GetAxisY")
  if not okAxis or not ax then return nil end
  local x, y = ax.x or 0, ax.y or 0
  if x == 0 and y == 0 then return nil end
  return normalizeDegrees(math.deg(atan2(-x, y)) - bodyYaw)
end

mod.updateBoneGuard = function(player, delta)
  local pending = state.boneResyncPending
  if pending ~= nil and state.boneResyncPendingSeq ~= state.frameSeq then
    local due = state.boneResyncPendingSeq == (state.frameSeq or 0) - 1
    state.boneResyncPending = nil
    state.boneResyncPendingSeq = nil
    if due and player and not state.moveAligning and not state.cameraTransition
       and state.bodyCommandSeq ~= state.frameSeq and mod.knockdownTurnSettled(getVisibleRenderBridge()) then
      local nowYaw = mod.getPlayerWorldYaw(player)
      if nowYaw ~= nil then mod.resyncCameraBone(nowYaw, pending .. " (deferred)") end
    end
  end
  mod.keepBoneResync(player, delta)
  if not mod.knockdownTurnSettled(getVisibleRenderBridge()) then
    state.boneResyncPending = nil
    state.boneResyncPendingSeq = nil
    state.boneGuardStillFrames = 0
    state.boneGuardOverFor = 0
    state.boneGuardPrevBodyYaw = nil
    return
  end
  if not player or state.moveAligning or state.cameraTransition then
    state.boneGuardOverFor = 0
    return
  end
  local bodyYaw = mod.getPlayerWorldYaw(player)
  if bodyYaw == nil then return end
  local prev = state.boneGuardPrevBodyYaw
  state.boneGuardPrevBodyYaw = bodyYaw
  if prev ~= nil and math.abs(normalizeDegrees(bodyYaw - prev)) > mod.boneGuardStillDegPerFrame then
    state.boneGuardStillFrames = 0
    state.boneGuardOverFor = 0
    return
  end
  state.boneGuardStillFrames = (state.boneGuardStillFrames or 0) + 1
  if state.boneGuardStillFrames < 5 then return end
  local lag = mod.readCameraBoneLag(player, bodyYaw)
  if lag == nil or math.abs(lag) < mod.boneGuardDeg then
    state.boneGuardOverFor = 0
    return
  end
  state.boneGuardOverFor = (state.boneGuardOverFor or 0) + (delta or 0)
  if state.boneGuardOverFor < mod.boneGuardHoldSeconds then return end
  if (state.modClock or 0) - (state.boneGuardLastAt or -10) < mod.boneGuardCooldownSeconds then return end
  state.boneGuardOverFor = 0
  mod.resyncCameraBone(bodyYaw, string.format("guard: bone %.1f deg off a standing body", lag))
end

mod.requestBodyTurn = function(player, targetWorldYaw)
  local dur = math.max(config.camera.turnToCameraTurnSeconds or 0.30, 0.000001)
  local ok, landed = mod.bridgeCallLanded("RequestBodyTurnToYaw", targetWorldYaw, dur)
  if ok and landed then
    mod.noteBodyYawWrite(3, targetWorldYaw, dur)
    return "pending"
  end
  return false
end

mod.startBodyTurn = function(player, bodyYaw, delta)
  local dur = math.max(config.camera.turnToCameraTurnSeconds or 0.30, 0.000001)
  local toTarget = normalizeDegrees(state.moveAlignTargetWorldYaw - bodyYaw)
  local dirNow = (toTarget >= 0) and 1 or -1
  local step = math.min((math.abs(state.orbitYaw) / dur) * (delta or 0), math.abs(toTarget))
  local commandYaw = normalizeDegrees(bodyYaw + dirNow * step)
  if step > 0.001 and mod.commandBodyYaw(commandYaw) then
    return "immediate", commandYaw, step, dirNow
  end
  return mod.requestBodyTurn(player, state.moveAlignTargetWorldYaw)
end

mod.bookCommandedStep = function(commandYaw, step, dirNow)
  state.orbitYaw = normalizeDegrees(state.orbitYaw - dirNow * step)
  state.moveAlignCommandedYaw = commandYaw
  state.moveAlignConsumed = (state.moveAlignConsumed or 0) + step
end

mod.wallClock = function()
  local ok, c = pcall(os.clock)
  if ok and type(c) == "number" then return c end
  return nil
end

mod.moveAlignFrameSeconds = function(delta)
  local now = mod.wallClock()
  local prev = state.moveAlignWallPrev
  state.moveAlignWallPrev = now
  if now == nil or prev == nil then return delta or 0 end
  local wall = now - prev
  if wall <= 0 or wall >= 0.1 then return delta or 0 end
  if math.abs(wall - (delta or 0)) > 0.002 then return wall end
  return delta or 0
end

mod.armMoveAlign = function(bodyYaw, how)
  local dur = math.max(config.camera.turnToCameraTurnSeconds or 0.30, 0.000001)
  state.moveAlignStartBodyYaw = bodyYaw
  state.moveAlignStartAbs = math.abs(state.orbitYaw)
  state.moveAlignRate = state.moveAlignStartAbs / dur
  state.moveAlignDir = (normalizeDegrees(state.moveAlignTargetWorldYaw - bodyYaw) >= 0) and 1 or -1
  state.moveAlignConsumed = 0
  state.moveAlignBodyStarted = false
  state.moveAlignInjected = (how == "immediate")
  state.moveAlignCommandedYaw = nil
  state.moveAlignFrame = 0
  state.moveAlignElapsed = 0
  state.moveAlignObeyedFor = 0
  state.moveAlignObeyed = false
end

mod.readMove360 = function()
  local m = state.move360
  if not m.allowed then
    state.move360Present = false
    return nil
  end
  state.move360Present = true
  if not m.active then return false end
  local out = mod.move360Ext
  if out == nil then
    out = {}
    mod.move360Ext = out
  end
  out.angle = m.angle or 0
  out.rate = mod.move360Tuning.snapRate
  out.hold = m.hold and true or false
  return out
end

mod.endMove360Lane = function(why)
  state.moveAligning = false
  state.moveAlignSource = nil
  state.moveAlignInjected = false
  state.moveAlignCommandedYaw = nil
  state.moveAlignConsumed = 0
end

mod.stopFacingSeconds = 0.10
mod.stopFacingWalkStopSpeed = 0.05
mod.stopFacingJogSpeed = 3.4
mod.stopFacingSprintSpeed = 5.5
mod.stopFacingArmCap = 0.60

mod.stopFacingClipYaw = function(angle, speed)
  if angle == nil then return 0 end
  local a = normalizeDegrees(angle)
  local oct = normalizeDegrees(math.floor((a + 22.5) / 45.0) * 45.0)
  local mag = math.abs(oct)
  if mag == 45 then return oct end
  if mag == 90 then
    if (speed or 0) >= mod.stopFacingSprintSpeed then return (oct > 0) and 45 or -45 end
    if (speed or 0) >= mod.stopFacingJogSpeed then return oct end
    return 0
  end
  return 0
end

mod.stopFacingSpeed = function(player)
  local v = mod.playerFrameRead(player, "GetVelocity")
  if not v then return nil end
  local vx, vy = vectorComponent(v, "x", 0), vectorComponent(v, "y", 0)
  return math.sqrt((vx * vx) + (vy * vy))
end

mod.stopFacingEnd = function(player, why, resync)
  local sf = state.stopFacing
  local was = sf.active
  sf.active = false
  sf.armed = false
  sf.commandedYaw = nil
  if was then
    if resync then
      local bodyYaw = mod.getPlayerWorldYaw(player)
      if bodyYaw then mod.resyncCameraBone(bodyYaw, "stop facing " .. tostring(why)) end
    end
  end
end

mod.updateStopFacing = function(player, delta)
  local sf = state.stopFacing
  if not config.camera.stopFacing or not state.enabled or state.cameraTransition or not player then
    if sf.active or sf.armed then mod.stopFacingEnd(player, "off", false) end
    state.stopFacingHold = false
    return
  end
  if state.movementActive then
    local sp = mod.stopFacingSpeed(player)
    if sp then state.stopFacingLastSpeed = sp end
    if sf.active or sf.armed then mod.stopFacingEnd(player, "re-press", false) end
    state.stopFacingHold = false
    return
  end
  if state.onLadder then
    if sf.active or sf.armed then mod.stopFacingEnd(player, "ladder", false) end
    state.stopFacingHold = false
    state.stopFacingRelease = false
    return
  end
  if state.stopFacingRelease then
    state.stopFacingRelease = false
    local under360 = state.move360 ~= nil and state.move360.allowed == true
    if not under360 and not state.freeLookHeld and not state.frontHeld and not state.moveAligning then
      local yaw = mod.stopFacingClipYaw(state.stopFacingLastAngle, state.stopFacingLastSpeed or 0)
      if yaw ~= 0 then
        sf.armed = true
        sf.active = false
        sf.yaw = yaw
        sf.armedSeconds = 0
        sf.waitStop = (state.stopFacingLastSpeed or 0) < mod.stopFacingJogSpeed
      end
    end
  end
  if (sf.armed or sf.active) and not mod.knockdownTurnSettled(getVisibleRenderBridge()) then
    mod.stopFacingEnd(player, "knockdown", false)
    return
  end
  if sf.armed and not sf.active then
    sf.armedSeconds = (sf.armedSeconds or 0) + (delta or 0)
    local go = true
    if sf.waitStop then
      local sp = mod.stopFacingSpeed(player)
      go = (sp ~= nil) and (sp < mod.stopFacingWalkStopSpeed)
    end
    local bodyYaw = go and mod.getPlayerWorldYaw(player) or nil
    if bodyYaw == nil then
      if sf.armedSeconds > mod.stopFacingArmCap then
        sf.armed = false
      end
      return
    end
    sf.armed = false
    sf.active = true
    sf.target = normalizeDegrees(bodyYaw + sf.yaw)
    sf.rate = math.abs(sf.yaw) / math.max(mod.stopFacingSeconds, 0.001)
    sf.commandedYaw = nil
    sf.seconds = 0
    state.stopFacingHold = true
  end
  if not sf.active then return end
  sf.seconds = (sf.seconds or 0) + (delta or 0)
  local bodyYaw = mod.getPlayerWorldYaw(player)
  if not bodyYaw then
    if sf.seconds > mod.stopFacingSeconds * 3 then mod.stopFacingEnd(player, "cap", false) end
    return
  end
  if sf.commandedYaw ~= nil then
    local deviation = normalizeDegrees(bodyYaw - sf.commandedYaw)
    if math.abs(deviation) > 0.01 then
      state.orbitYaw = normalizeDegrees(state.orbitYaw - deviation)
    end
  end
  local toTarget = normalizeDegrees(sf.target - bodyYaw)
  local dirNow = (toTarget >= 0) and 1 or -1
  local step = math.min(sf.rate * (delta or 0), math.abs(toTarget))
  if step > 0.001 then
    local commandYaw = normalizeDegrees(bodyYaw + dirNow * step)
    if mod.commandBodyYaw(commandYaw) then
      state.orbitYaw = normalizeDegrees(state.orbitYaw - dirNow * step)
      sf.commandedYaw = commandYaw
    end
    if sf.seconds > mod.stopFacingSeconds * 3 then mod.stopFacingEnd(player, "cap", true) end
  else
    mod.stopFacingEnd(player, "done", true)
  end
end

mod.sprintStopFollowEnd = function(why)
  state.sprintStopFollowPending = false
  if not state.sprintStopFollowActive then
    return false
  end
  state.sprintStopFollowActive = false
  state.sprintStopFollowSeconds = 0
  if state.sprintStopFollowLanding == true then
    state.sprintJumpHoldUntil = nil
  end
  local ok = mod.bridgeCall("SprintStopFollowEnd")
  return ok and true or false
end

mod.sprintStopFollowBegin = function(why)
  state.sprintStopFollowActive = true
  state.sprintStopFollowLanding = false
  state.sprintStopFollowRun = false
  state.sprintStopFollowSeconds = 0
  mod.bridgeCall("SprintStopFollowBegin")
end

mod.sprintJumpLandFollowBegin = function(why)
  if state.sprintJumpFemale then
    state.sprintJumpHoldUntil = (state.sprintJumpClock or 0) + 3.375 + 0.6
    return
  end
  state.sprintStopFollowActive = true
  state.sprintStopFollowLanding = true
  state.sprintStopFollowRun = false
  state.sprintStopFollowSeconds = 0
  state.sprintJumpHoldUntil = (state.sprintJumpClock or 0) + 1.6667
  mod.bridgeCall("SprintJumpLandFollowBegin")
end

mod.sprintJumpForward = function(player, vx, vy)
  local m = state.move360
  if m ~= nil and m.fwdMirror == 1.0 then
    return true
  end
  local body = mod.readBodyForwardYaw(player)
  if body == nil then
    return true
  end
  local d = (math.deg(atan2(-vx, vy)) - body) % 360
  if d > 180 then
    d = d - 360
  end
  return math.abs(d) <= 45
end

mod.landRunFollowBegin = function(why)
  state.sprintStopFollowActive = true
  state.sprintStopFollowLanding = false
  state.sprintStopFollowRun = true
  state.sprintStopFollowSeconds = 0
  mod.bridgeCall(state.landRunMale and "SprintJumpRunMaleFollowBegin" or "SprintJumpRunFollowBegin")
end

mod.sprintJumpMaleAirClose = 1.15
mod.sprintJumpTick = function(player, detailed, delta)
  local D = mod.psmDetailed
  if not (state.gamePausedSeq == state.frameSeq and state.gamePausedValue == true) then
    state.sprintJumpClock = (state.sprintJumpClock or 0) + math.max(delta or 0, 0)
  end
  local now = state.sprintJumpClock or 0
  local prev = state.sprintJumpPrevDetailed
  state.sprintJumpPrevDetailed = detailed
  local live = config.customAnimations ~= false and state.enabled and true or false
  local level = 0.0
  if detailed ~= nil then
    if detailed == D.Jump and prev ~= nil and prev ~= D.Jump then
      state.sprintJumpAt = nil
      state.sprintJumpLandedAt = nil
      state.sprintJumpHandAt = nil
      state.sprintJumpHoldUntil = nil
      state.sprintJumpBegun = false
      state.sprintJumpClaimed = false
      if live then
        local velocity = mod.playerFrameRead(player, "GetVelocity")
        local vx = velocity and velocity.x or 0
        local vy = velocity and velocity.y or 0
        if math.sqrt((vx * vx) + (vy * vy)) >= 5.41 and mod.sprintJumpForward(player, vx, vy) then
          state.sprintJumpAt = now
          state.sprintJumpFemale = not isMalePlayer(player)
        end
      end
    end
    local at = state.sprintJumpAt
    if at ~= nil then
      local t = now - at
      local hand = state.sprintJumpFemale and 1.65 or 1.20
      if state.sprintJumpHandAt == nil then
        local own = false
        if state.sprintJumpLandedAt == nil and detailed == D.Jump then
          own = t <= (state.sprintJumpFemale and 0.95 or mod.sprintJumpMaleAirClose)
        elseif detailed == D.RegularLand or detailed == D.Stand or detailed == D.Sprint then
          if state.sprintJumpLandedAt == nil then
            state.sprintJumpLandedAt = now
          end
          own = t < hand
          if not state.sprintJumpBegun and detailed ~= D.RegularLand then
            state.sprintJumpBegun = true
            if live and own and (now - state.sprintJumpLandedAt) <= 0.2 and not state.movementActive
               and not state.sprintStopFollowActive then
              state.sprintJumpClaimed = true
              mod.sprintJumpLandFollowBegin("the touchdown, keys up")
            end
          end
        end
        if own then
          level = 1.0
        elseif state.sprintJumpLandedAt ~= nil then
          state.sprintJumpHandAt = now
        else
          state.sprintJumpAt = nil
        end
      end
      if state.sprintJumpHandAt ~= nil then
        if (state.sprintStopFollowActive and state.sprintStopFollowLanding == true)
           or (state.sprintJumpHoldUntil ~= nil and now < state.sprintJumpHoldUntil) then
          state.sprintJumpHandAt = now
        end
        if (now - state.sprintJumpHandAt) <= 0.2 then
          level = 0.5
        else
          state.sprintJumpAt = nil
          state.sprintJumpHandAt = nil
        end
      end
    end
  elseif state.sprintJumpAt ~= nil then
    if (now - state.sprintJumpAt) <= 3.0 then
      level = state.sprintJumpMirror or 0.0
    else
      state.sprintJumpAt = nil
      state.sprintJumpHandAt = nil
    end
  end
  local want = live and level or 0.0
  if state.sprintJumpMirror ~= want and mod.graphFloat(player, "tpp_sprint_jump", want) then
    state.sprintJumpMirror = want
  end
end

mod.sprintJumpLandRelease = function(player, groundGait)
  if state.sprintJumpAt == nil or state.sprintJumpHandAt ~= nil or state.sprintJumpMirror ~= 1.0 then
    return false
  end
  if state.sprintJumpLandedAt == nil then
    return true
  end
  if state.sprintJumpClaimed then
    return false
  end
  if state.landRunAt == nil then
    return false
  end
  state.sprintJumpClaimed = true
  if groundGait and not state.movementActive then
    mod.sprintJumpLandFollowBegin("a release on the run landing")
  end
  return true
end

mod.sprintJumpStandDown = function(player)
  state.sprintJumpAt = nil
  state.sprintJumpLandedAt = nil
  state.sprintJumpHandAt = nil
  state.sprintJumpHoldUntil = nil
  state.sprintJumpBegun = false
  state.sprintJumpClaimed = false
  state.sprintJumpPrevDetailed = nil
  if state.sprintJumpMirror ~= nil and state.sprintJumpMirror ~= 0.0 and player
     and mod.graphFloat(player, "tpp_sprint_jump", 0.0) then
    state.sprintJumpMirror = 0.0
  end
end

mod.landRunLevels = { heavy = 0.8125, sprintOn = 0.5625, handover = 0.1875 }
mod.landRunHandover = { female = { [0.8125] = 0.94 }, male = { [0.8125] = 0.53 } }
mod.landRunHeavyDown = 8.0
mod.landRunTick = function(player, detailed, delta)
  local D = mod.psmDetailed
  local L = mod.landRunLevels
  local now = state.sprintJumpClock or 0
  local live = config.customAnimations ~= false and state.enabled
  local level = 0.0
  local airborne = detailed == D.Jump or detailed == D.DoubleJump or detailed == D.ChargeJump or detailed == D.HoverJump
                   or detailed == D.DodgeAir or detailed == D.Fall
  local landing = detailed == D.RegularLand or detailed == D.Stand or detailed == D.Sprint
  if detailed == nil then
    level = state.landRunMirror or 0.0
  elseif airborne then
    if not state.landRunAir then
      state.landRunAir, state.landRunEntered, state.landRunMaxDown = true, false, 0
      state.landRunGait = state.landRunLastGait
      state.landRunAt, state.landRunOnUntil = nil, nil
    end
    if detailed ~= D.Fall or (state.fallCommitSet == true and (state.fallCommitLevel or 0) > 0) then
      state.landRunEntered = true
    end
    local velocity = mod.playerFrameRead(player, "GetVelocity")
    local vz = velocity and velocity.z or 0
    state.landRunMaxDown = math.max(state.landRunMaxDown or 0, -vz)
    if live and state.landRunEntered and state.landRunGait == "sprint" then
      level = (state.landRunMaxDown >= mod.landRunHeavyDown) and L.heavy or L.sprintOn
    end
  elseif landing and state.landRunAir then
    state.landRunAir = false
    local class = state.landRunMirror or 0.0
    if live and class == L.heavy then
      state.landRunAt, state.landRunLevel, state.landRunReleasedAt, state.landRunBegun = now, class, nil, false
      state.landRunMale = isMalePlayer(player) and true or false
      level = class
    elseif live and class == L.sprintOn then
      state.landRunOnUntil = now + 0.1
      level = class
    end
  elseif state.landRunAt ~= nil and landing then
    level = state.landRunLevel
  elseif landing and state.landRunOnUntil ~= nil and now < state.landRunOnUntil then
    level = L.sprintOn
  else
    state.landRunAir = false
    state.landRunAt = nil
  end
  if not airborne and detailed ~= nil and detailed ~= D.RegularLand then
    state.landRunLastGait = (detailed == D.Sprint) and "sprint" or nil
  end
  if state.landRunAt ~= nil and level > 0.0 then
    local t = now - state.landRunAt
    local hand = mod.landRunHandover[state.landRunMale and "male" or "female"][state.landRunLevel] or 0.9
    if not state.movementActive and state.landRunReleasedAt == nil then
      state.landRunReleasedAt = now
    elseif state.movementActive then
      state.landRunReleasedAt = nil
    end
    if not live or (state.landRunReleasedAt ~= nil and (now - state.landRunReleasedAt) > 0.3) or t >= hand + 0.25 then
      state.landRunAt = nil
      level = 0.0
    elseif t >= hand then
      level = L.handover
    end
    if state.landRunAt ~= nil and not state.landRunBegun and detailed == D.Sprint then
      state.landRunBegun = true
      if t <= 0.2 and state.movementActive and not state.sprintStopFollowActive then
        mod.landRunFollowBegin("a heavy landing into the sprint, the key held")
      end
    end
  end
  local want = live and level or 0.0
  if state.landRunMirror ~= want and mod.graphFloat(player, "tpp_land_run", want) then
    state.landRunMirror = want
  end
end

mod.landRunStandDown = function(player)
  state.landRunAir, state.landRunEntered, state.landRunAt, state.landRunOnUntil = false, false, nil, nil
  if state.landRunMirror ~= nil and state.landRunMirror ~= 0.0 and player and mod.graphFloat(player, "tpp_land_run", 0.0) then
    state.landRunMirror = 0.0
  end
end

mod.updateSprintStopFollow = function(player, delta)
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  local D = mod.psmDetailed
  local groundGait = detailed == D.Stand or detailed == D.Sprint
  mod.sprintJumpTick(player, detailed, delta)
  mod.landRunTick(player, detailed, delta)
  mod.sprintStopGaitTick(player, detailed)
  if state.sprintStopFollowActive then
    state.sprintStopFollowSeconds = (state.sprintStopFollowSeconds or 0) + (delta or 0)
    local okMount, mount = mod.callGlobal(Game, "GetMountedVehicle", player)
    if okMount and mount ~= nil then
      mod.sprintStopFollowEnd("vehicle")
    elseif detailed ~= nil and not groundGait and detailed ~= D.Fall and detailed ~= D.RegularLand then
      mod.sprintStopFollowEnd("the state left the ground gaits")
    else
      local okA, applied = mod.bridgeCall("SprintStopFollowAppliedSeq")
      local okW, want = mod.bridgeCall("SprintStopFollowWantSeq")
      local okL, live = mod.bridgeCall("SprintStopFollowActive")
      if okA and okW and okL and applied ~= nil and applied == want and live == false then
        state.sprintStopFollowActive = false
        state.sprintStopFollowSeconds = 0
      elseif state.sprintStopFollowSeconds > 4.0 then
        state.sprintStopFollowActive = false
        state.sprintStopFollowSeconds = 0
      end
    end
  end
  if state.sprintStopFollowPending then
    if state.movementActive or state.sprintStopMirror ~= 1.0
       or (state.sprintJumpAt ~= nil and state.sprintJumpHandAt == nil and not state.sprintJumpClaimed
           and (state.sprintJumpLandedAt == nil or state.landRunAt ~= nil))
       or ((state.modClock or 0) - (state.sprintStopFollowPendingAt or 0)) > 0.6 then
      state.sprintStopFollowPending = false
    elseif state.stepHoldSet ~= true then
      state.sprintStopFollowPending = false
      if groundGait then
        mod.sprintStopFollowBegin("the step hold dropped")
      end
    end
  end
  if not state.stopFacingRelease or (state.sprintStopFollowActive and state.sprintStopFollowRun ~= true) then
    return
  end
  if mod.sprintJumpLandRelease(player, groundGait) then
    return
  end
  if state.sprintStopMirror ~= 1.0 or state.movementActive then
    return
  end
  if not isMalePlayer(player) then
    return
  end
  if state.stepHoldSet == true then
    state.sprintStopFollowPending = true
    state.sprintStopFollowPendingAt = state.modClock or 0
    return
  end
  if not groundGait then
    return
  end
  mod.sprintStopFollowBegin("release")
end

mod.updateMoveAlign = function(player, delta)
  local db = config.camera.turnToCameraDeadband or 2.0
  local wasActive = state.prevMovementActive
  state.prevMovementActive = state.movementActive
  local commandedThisFrame = false

  local ext = mod.readMove360()
  if ext ~= nil then
    mod.turnWindowRelease()
    state.moveAlignEdgePending = false
    if state.cameraTransition then
      if state.moveAligning and state.moveAlignSource == "move360" then mod.endMove360Lane("transition") end
      return
    end
    if ext == false then
      if state.moveAligning and state.moveAlignSource == "move360" then mod.endMove360Lane("release") end
      return
    end
    local bodyYaw = mod.getPlayerWorldYaw(player)
    if not bodyYaw then return end
    if not state.moveAligning or state.moveAlignSource ~= "move360" then
      if state.moveAligning then mod.releaseBodyTurn() end
      state.moveAligning = true
      state.moveAlignSource = "move360"
      state.moveAlignInjected = true
      state.moveAlignCommandedYaw = nil
      state.moveAlignConsumed = 0
      state.moveAlignRefires = 0
      state.moveAlignStartBodyYaw = bodyYaw
      state.moveAlignElapsed = 0
    end
    if state.moveAlignCommandedYaw ~= nil then
      local deviation = normalizeDegrees(bodyYaw - state.moveAlignCommandedYaw)
      if math.abs(deviation) > 0.01 then
        state.orbitYaw = normalizeDegrees(state.orbitYaw - deviation)
      end
    end
    state.moveAlignElapsed = (state.moveAlignElapsed or 0) + (delta or 0)
    if ext.hold or state.frontHeld then
      state.moveAlignCommandedYaw = bodyYaw
      return
    end
    local target = normalizeDegrees(bodyYaw + state.orbitYaw + ext.angle)
    state.moveAlignTargetWorldYaw = target
    local toTarget = normalizeDegrees(target - bodyYaw)
    local dirNow = (toTarget >= 0) and 1 or -1
    local step = math.min(math.max(ext.rate, 0) * (delta or 0), math.abs(toTarget))
    if step > 0.001 then
      local commandYaw = normalizeDegrees(bodyYaw + dirNow * step)
      if mod.commandBodyYaw(commandYaw) then
        mod.bookCommandedStep(commandYaw, step, dirNow)
      end
    else
      state.moveAlignCommandedYaw = bodyYaw
    end
    return
  elseif state.moveAligning and state.moveAlignSource == "move360" then
    mod.endMove360Lane("gone")
  end
  if not config.camera.turnToCameraOnMove or state.cameraTransition then
    if state.moveAligning then
      mod.releaseBodyTurn()
    end
    state.moveAligning = false
    state.moveAlignEdgePending = false
    return
  end
  local frameSeconds = mod.moveAlignFrameSeconds(delta)

  local ladder = state.onLadder == true
  local rising = state.movementActive and not wasActive
  if not state.movementActive or ladder then
    state.moveAlignEdgePending = false
  elseif rising or state.moveAlignEdgePending then
    local deferred = not mod.knockdownTurnSettled(getVisibleRenderBridge())
    state.moveAlignEdgePending = deferred
    rising = not deferred
  end

  if rising and not state.moveAligning and not ladder
     and not state.freeLookHeld and not state.frontHeld and not state.idleOrbitActive
     and math.abs(state.orbitYaw) > db then
    local bodyYaw = mod.getPlayerWorldYaw(player)
    if bodyYaw then
      state.moveAlignTargetWorldYaw = normalizeDegrees(bodyYaw + state.orbitYaw)
      state.moveAlignRefires = state.moveAlignRefires or 0
      state.moveAligning = true
      state.moveAlignSource = nil
      local how, cmdYaw, cmdStep, cmdDir = mod.startBodyTurn(player, bodyYaw, delta)
      mod.armMoveAlign(bodyYaw, how)
      if how == "immediate" then
        mod.bookCommandedStep(cmdYaw, cmdStep, cmdDir)
        commandedThisFrame = true
      end
      state.turnWindowTotal = 0
      state.turnWindowRateSeen = state.moveAlignRate or 0
      state.turnWindowSeconds = 0
      state.turnWindowWanted = config.camera.turnInPlace and true or false
      if state.turnWindowWanted then mod.turnWindowSet(true) end
    end
  end

  if not state.moveAligning then return end

  if ladder then
    state.moveAligning = false
    state.moveAlignSource = nil
    state.moveAlignRefires = 0
    mod.releaseBodyTurn()
    return
  end

  if not state.movementActive or state.freeLookHeld or state.frontHeld or state.idleOrbitActive
     or mod.knockdownTurnLive(getVisibleRenderBridge()) then
    state.moveAligning = false
    state.moveAlignSource = nil
    state.moveAlignRefires = 0
    mod.releaseBodyTurn()
    if state.movementActive and not state.freeLookHeld and not state.frontHeld and not state.idleOrbitActive then
      state.moveAlignEdgePending = true
    end
    return
  end

  mod.turnWindowTick(delta)

  state.moveAlignElapsed = state.moveAlignElapsed + (delta or 0)

  local bodyYaw = mod.getPlayerWorldYaw(player)
  if not bodyYaw then return end

  local progress = math.abs(normalizeDegrees(bodyYaw - state.moveAlignStartBodyYaw))
  if progress > state.moveAlignStartAbs then progress = state.moveAlignStartAbs end
  if progress >= 5.0 then
    state.moveAlignObeyedFor = (state.moveAlignObeyedFor or 0) + math.min(delta or 0, 0.05)
    if state.moveAlignObeyedFor >= 0.10 then state.moveAlignObeyed = true end
  else
    state.moveAlignObeyedFor = 0
  end
  if not state.moveAlignBodyStarted and progress > 0.5 then
    state.moveAlignBodyStarted = true
    state.moveAlignDir = (normalizeDegrees(bodyYaw - state.moveAlignStartBodyYaw) >= 0) and 1 or -1
  end
  local predicted = 0
  if state.moveAlignInjected and commandedThisFrame then
    predicted = state.moveAlignConsumed or 0
  elseif state.moveAlignInjected then
    if state.moveAlignCommandedYaw ~= nil then
      local deviation = normalizeDegrees(bodyYaw - state.moveAlignCommandedYaw)
      if math.abs(deviation) > 0.01 then
        state.orbitYaw = normalizeDegrees(state.orbitYaw - deviation)
      end
    end
    local toTarget = state.orbitYaw
    state.moveAlignTargetWorldYaw = normalizeDegrees(bodyYaw + state.orbitYaw)
    local dirNow = (toTarget >= 0) and 1 or -1
    local dur = math.max(config.camera.turnToCameraTurnSeconds or 0.30, 0.000001)
    state.moveAlignRate = math.max(state.moveAlignRate or 0, math.abs(toTarget) / dur)
    state.moveAlignStartAbs = math.max(state.moveAlignStartAbs or 0, math.abs(toTarget))
    local step = math.min((state.moveAlignRate or 0) * (delta or 0), math.abs(toTarget))
    if step > 0.001 then
      local commandYaw = normalizeDegrees(bodyYaw + dirNow * step)
      if mod.commandBodyYaw(commandYaw) then
        mod.bookCommandedStep(commandYaw, step, dirNow)
      else
        state.moveAlignInjected = false
        state.moveAlignCommandedYaw = nil
        state.moveAlignConsumed = progress
        mod.requestBodyTurn(player, state.moveAlignTargetWorldYaw)
      end
    end
    if state.moveAlignInjected and not state.moveAlignBodyStarted
       and state.moveAlignFrame >= 3 and (state.moveAlignConsumed or 0) > 1.5 then
      state.orbitYaw = normalizeDegrees(state.moveAlignTargetWorldYaw - bodyYaw)
      state.moveAlignInjected = false
      state.moveAlignCommandedYaw = nil
      state.moveAlignConsumed = 0
      state.moveAlignStartAbs = math.abs(state.orbitYaw)
      state.moveAlignElapsed = 0
      mod.requestBodyTurn(player, state.moveAlignTargetWorldYaw)
      state.moveAlignRate = state.moveAlignStartAbs / math.max(config.camera.turnToCameraTurnSeconds or 0.30, 0.000001)
    end
  else
    if state.moveAlignBodyStarted then
      predicted = math.min((state.moveAlignRate or 0) * frameSeconds, state.moveAlignStartAbs - progress)
      if predicted < 0 then predicted = 0 end
    end
    local desired = progress + predicted
    if desired > state.moveAlignStartAbs then desired = state.moveAlignStartAbs end
    local step = desired - (state.moveAlignConsumed or 0)
    if step ~= 0 then
      state.orbitYaw = normalizeDegrees(state.orbitYaw - (state.moveAlignDir or 1) * step)
      state.moveAlignConsumed = desired
    end
  end
  state.moveAlignFrame = (state.moveAlignFrame or 0) + 1
  local bodyRemaining = normalizeDegrees(state.moveAlignTargetWorldYaw - bodyYaw)

  if state.moveAlignInjected then
    if math.abs(state.orbitYaw) <= mod.turnCommandedDoneDeg then
      state.moveAligning = false
      state.moveAlignSource = nil
      state.moveAlignRefires = 0
      mod.releaseBodyTurn()
      mod.resyncCameraBone(bodyYaw, "lane done")
      return
    end
    if state.moveAlignElapsed > math.max(config.camera.turnToCameraTimeout or 1.0,
         (config.camera.turnToCameraTurnSeconds or 0.30) * 1.5)
       and not state.moveAlignObeyed then
      state.moveAligning = false
      state.moveAlignSource = nil
      state.moveAlignRefires = 0
      mod.releaseBodyTurn()
    end
    return
  end

  if math.abs(bodyRemaining) <= db then
    if math.abs(state.orbitYaw) > 20.0 and state.movementActive
       and (state.moveAlignRefires or 0) < 1 then
      state.moveAlignRefires = (state.moveAlignRefires or 0) + 1
      state.moveAlignTargetWorldYaw = normalizeDegrees(bodyYaw + state.orbitYaw)
      local how, cmdYaw, cmdStep, cmdDir = mod.startBodyTurn(player, bodyYaw, delta)
      mod.armMoveAlign(bodyYaw, how)
      if how == "immediate" then
        mod.bookCommandedStep(cmdYaw, cmdStep, cmdDir)
      end
      return
    end
    state.moveAligning = false
    state.moveAlignSource = nil
    state.moveAlignRefires = 0
    mod.releaseBodyTurn()
    return
  end

  if state.moveAlignElapsed > math.max(config.camera.turnToCameraTimeout or 1.0,
       (config.camera.turnToCameraTurnSeconds or 0.30) * 1.5)
     and math.abs(bodyRemaining) > (state.moveAlignStartAbs - 5.0) then
    state.moveAligning = false
    state.moveAlignSource = nil
    state.moveAlignRefires = 0
    mod.releaseBodyTurn()
  end
end

mod.vec4 = function(x, y, z, w)
  if Vector4 and Vector4.new then
    return Vector4.new(x, y, z, w)
  end
  if ToVector4 then
    return ToVector4({ x = x, y = y, z = z, w = w })
  end
  return { x = x, y = y, z = z, w = w }
end

mod.rigPitchLimit = 85

local function getOrbitLocalPosition(orbitQuat, motionOutput)
  local desiredY = -((motionOutput and motionOutput.distance) or math.abs(config.tppCamera.y))
  local sideBase, heightBase = config.tppCamera.x, config.tppCamera.z
  local framing = state.apiFraming
  if framing.blend > 0 then
    local baseD = math.abs(config.tppCamera.y)
    desiredY = desiredY - (lerpValue(baseD, framing.tDistance, framing.blend * framing.wDistance) - baseD)
    sideBase = lerpValue(sideBase, framing.tSide, framing.blend * framing.wSide)
    heightBase = lerpValue(heightBase, framing.tHeight, framing.blend * framing.wHeight)
  end
  local effectiveY = desiredY
  if (state.lootAssistZoom or 0) > 0 then
    effectiveY = effectiveY * (1 - clamp(config.autoPerspective.lootAssistPull or 0, 0, 1) * state.lootAssistZoom)
  end
  local offX = sideBase + ((motionOutput and motionOutput.motionX) or 0)
  local offY = effectiveY + ((motionOutput and motionOutput.motionY) or 0)
  local camZ = heightBase + ((motionOutput and motionOutput.motionZ) or 0)
    + ((motionOutput and motionOutput.heightOffset) or 0)
  local out = state.framingOut
  out.distance, out.height, out.side = -offY, camZ, offX
  local localOffset = transformVectorByQuaternion(orbitQuat, mod.vec4(offX, offY, 0, 0))
  local pos = mod.orbitLocalOut
  if pos == nil then
    pos = {}
    mod.orbitLocalOut = pos
  end
  pos.x = vectorComponent(localOffset, "x", config.tppCamera.x)
  pos.y = vectorComponent(localOffset, "y", effectiveY)
  pos.z = vectorComponent(localOffset, "z", 0) + camZ
  pos.w = 1
  return pos
end

local function updateLootAssist(delta)
  if not state.enabled or not config.autoPerspective.lootAssist then
    state.lootAssistZoom = 0
    return
  end
  state.lootAssistPollTimer = (state.lootAssistPollTimer or 0) + (delta or 0)
  if state.lootAssistPollTimer >= 0.20 then
    state.lootAssistPollTimer = 0
    local okLoot, nearby = mod.bridgeCall("IsLootInteractionNearby", config.autoPerspective.lootAssistRadius or 1.5)
    if okLoot and nearby then
      state.lootAssistActiveUntil = (state.autoPerspective and state.autoPerspective.clock or 0)
        + (config.autoPerspective.interactionExitDelay or 1.0)
    end
  end
  local active = state.lootAssistActiveUntil
    and ((state.autoPerspective and state.autoPerspective.clock or 0) < state.lootAssistActiveUntil)
  local target = active and 1 or 0
  local speed = active and config.camera.collisionZoomInSpeed or config.camera.collisionZoomOutSpeed
  local current = state.lootAssistZoom or 0
  state.lootAssistZoom = approachValue(current, target, speed * (delta or 0) * 0.5)
end

local function updateThirdPersonCamera(delta)
  if not state.enabled or state.cameraTransition then
    state.shoulderZoom = 0
    state.shoulderBlend = 0
    state.frontViewYaw = nil
    local sf = state.stopFacing
    if sf.active or sf.armed then mod.stopFacingEnd(nil, "perspective", false) end
    state.stopFacingHold = false
    local framing = state.apiFraming
    if framing.zoom ~= 0 or framing.blend ~= 0 then
      mod.apiFramingReset(false)
    end
    local resetSample = mod.cameraMotionResetSample
    if resetSample == nil then
      resetSample = {}
      mod.cameraMotionResetSample = resetSample
    end
    resetSample.baseDistance = math.abs(config.tppCamera.y)
    cameraMotion:reset(resetSample)
    state.cameraMotionReseed = true
    return
  end

  local player = getPlayer()
  local tppCamera = getTppCamera(player)
  if not player or not tppCamera then
    return
  end

  updateMovementState(delta)
  state.stopFacingRelease = (state.moveReleaseEdge == true)
  updateIdleOrbit(delta)
  state.onLadder = mod.onLadderNow(player)
  mod.updateMoveAlign(player, delta)
  mod.updateSprintStopFollow(player, delta)
  mod.updateStopFacing(player, delta)
  mod.updateBoneGuard(player, delta)
  updatePlayerCameraHeadingLock(player, tppCamera)
  mod.updateFrontView()
  applyLookInput(delta)

  local sample = getCameraMotionSample(player, delta)
  if state.cameraMotionReseed then
    state.cameraMotionReseed = false
    local resetSample = mod.cameraMotionResetSample
    if resetSample == nil then
      resetSample = {}
      mod.cameraMotionResetSample = resetSample
    end
    resetSample.baseDistance = math.abs(config.tppCamera.y)
    resetSample.speed = sample.speed
    cameraMotion:reset(resetSample)
    resetSample.speed = nil
  end
  local motionOutput = cameraMotion:step(delta, sample)

  local eyeWorld = getCameraWorldTranslation(getFppCamera(player), "fppEyeTransform")
  local rootWorld = mod.playerFrameRead(player, "GetWorldPosition")
  local sweepPivot = eyeWorld
  if eyeWorld and rootWorld then
    local ez = vectorComponent(eyeWorld, "z", nil)
    local rz = vectorComponent(rootWorld, "z", nil)
    if ez and rz and (ez - rz) > 0.5 and (ez - rz) < 2.5 then
      state.collisionPivotLocalZ = ez - rz
    elseif ez and rz and state.collisionPivotLocalZ then
      local held = mod.sweepPivotHeld
      if held == nil then
        held = {}
        mod.sweepPivotHeld = held
      end
      held.x = vectorComponent(eyeWorld, "x", 0)
      held.y = vectorComponent(eyeWorld, "y", 0)
      held.z = rz + state.collisionPivotLocalZ
      sweepPivot = held
    end
  end

  mod.updateShoulderZoom(delta)
  mod.updateApiFraming(delta)
  local shoulderBlend = state.shoulderBlend or 0
  if mod.frontViewActive() then
    shoulderBlend = 0
  end
  local rigKeep = 1 - shoulderBlend
  local effectiveYaw = mod.rigLocalYaw(rigKeep)
  local rigRoll = (motionOutput.motionRoll or 0) * rigKeep
  local rigPitch = clamp(state.orbitPitch + ((config.verticalAngle or 0) + (motionOutput.motionPitch or 0)) * rigKeep,
    -mod.rigPitchLimit, mod.rigPitchLimit)
  local rigYaw = effectiveYaw + (motionOutput.motionYaw or 0) * rigKeep
  local orbitQuat = quaternionFromEuler(rigRoll, rigPitch, rigYaw)
  local localPosition = getOrbitLocalPosition(orbitQuat, motionOutput)
  if shoulderBlend > 0 then
    localPosition = mod.blendShoulderPose(localPosition, motionOutput, shoulderBlend)
  end
  localPosition = updateCameraCollisionZoom(player, delta, localPosition, sweepPivot)
  local viewQuat = orbitQuat
  local viewRoll = (motionOutput.viewRoll or 0) * rigKeep
  if viewRoll > 1e-4 or viewRoll < -1e-4 then
    viewQuat = quaternionFromEuler(rigRoll + viewRoll, rigPitch, rigYaw)
    mod.viewRollNow = viewRoll
  else
    mod.viewRollNow = nil
  end

  mod.callMethod(tppCamera, "SetLocalOrientation", viewQuat)
  mod.callMethod(tppCamera, "SetLocalPosition", makeVector4(localPosition))
end

local function restoreFppCamera(player)
  local fppCamera = getFppCamera(player)
  if not fppCamera then
    return false
  end
  if mod.gameDrivesCamera() then
    state.cameraDebtRestore = true
    mod.cameraRefuse("restoreFppCamera")
    return "deferred"
  end

  local identityDone = state.fppIdentityResetEpoch == state.switchEpoch
  state.fppIdentityResetEpoch = state.switchEpoch
  local tppCamera = getTppCamera(player)
  if (not identityDone) and tppCamera and tppCamera.SetLocalOrientation then
    safeCallQuiet(function()
      return tppCamera:SetLocalOrientation(makeNeutralQuaternion())
    end)
  end

  state.orbitYaw = 0
  state.orbitPitch = 0

  if (not identityDone) and fppCamera.ResetPitch then
    safeCall("fppCamera:ResetPitch", function()
      return fppCamera:ResetPitch()
    end)
  end

  if (not identityDone) and fppCamera.SetLocalOrientation then
    safeCall("fppCamera:SetLocalOrientation(neutral)", function()
      return fppCamera:SetLocalOrientation(makeNeutralQuaternion())
    end)
  end

  if (not identityDone) and fppCamera.SetLocalPosition then
    safeCall("fppCamera:SetLocalPosition(origin)", function()
      return fppCamera:SetLocalPosition(makeVector4({ x = 0, y = 0, z = 0, w = 1 }))
    end)
  end

  setCameraHeadingLock(fppCamera, false)

  local activated = activateCamera(fppCamera, "fppCamera")
  if activated then
    state.pendingTppDeactivate = { delay = config.tppDeactivateDelay or 0.35, epoch = state.switchEpoch }
  end
  return activated
end

local function completeFppBodyCleanup(reason)
  local player = getPlayer()
  if not player then
    return false
  end
  state.pendingFppCleanup = nil

  if state.enabled then
    return false
  end

  local headSettled = mod.ensureEngineFppHead(player, reason)
  if headSettled then
    state.headForceRemoveRetries = 0
  else
    state.headForceRemoveRetries = (state.headForceRemoveRetries or 0) + 1
    if state.headForceRemoveRetries <= 5 then
      state.pendingFppCleanup = { delay = 0.35, reason = tostring(reason) .. " (head-owner retry)",
                                  epoch = state.switchEpoch }
    end
  end
  applyVisibleAppearancePreference(player, "FPP", reason or "deferred FPP cleanup")
  applyLiveBodyOwnerSwitch(false, reason or "deferred FPP cleanup")
  state.pickupPulseUntil = nil
  state.pickupGestureUntil = nil
  state.pickupGestureAwaitStop = false
  mod.dropTppPickupPulse(player, "FPP cleanup", true)
  disableTppRepresentation()
  applyTppRepFeatureFalse(player, "FPP cleanup (feature-false wall)", true)
  mod.applyHeadLookGate(player, false, "FPP cleanup wall", true)
  state.headGateOn = false
  state.headGateOffAt = nil
  verifyCameraState("after FPP cleanup")
  return true
end

finishFppRestore = function(reason)
  local player = getPlayer()
  if not player then
    return false
  end

  state.pendingFppRestore = false
  state.fppRestoreWatchdog = nil

  if state.enabled then
    return false
  end

  local activated = restoreFppCamera(player)
  state.fppCameraRestored = activated == true
  if not activated then
    state.pendingFppRestore = true
    state.fppRestoreWatchdog = 0.25
    return false
  end
  verifyCameraState(reason or "after FPP restore")
  state.pendingFppCleanup = { delay = config.fppRestoreCleanupDelay or 0.30, reason = reason,
                              epoch = state.switchEpoch }
  return true
end

local function updatePendingFppCleanup(delta)
  local pending = state.pendingFppCleanup
  if not pending then
    return
  end

  if pending.epoch and pending.epoch ~= state.switchEpoch then
    state.pendingFppCleanup = nil
    return
  end

  if state.enabled then
    state.pendingFppCleanup = nil
    return
  end

  pending.delay = (pending.delay or 0) - (delta or 0)
  if pending.delay > 0 then
    return
  end

  verifyCameraState("pending FPP cleanup", true)
  if mod.activeCameraOwner(getPlayer()) == "TPP" then
    pending.retries = (pending.retries or 0) + 1
    if pending.retries <= 20 then
      pending.delay = 0.10
      return
    end
  end

  if not completeFppBodyCleanup(pending.reason or "deferred after FPP camera restore")
      and state.pendingFppCleanup then
    state.pendingFppCleanup.delay = 0.25
  end
end

mod.updateTppDeactivate = function(delta)
  if state.gameCameraPopFirstAt ~= nil and state.gameCameraHold == "scene" and state.cameraDebtPop == true then
    local player = getPlayer()
    if player == nil or mod.liveSwitchRead(player) ~= "FPP" then state.gameCameraPopFirstAt = nil end
  end
  local pending = state.pendingTppDeactivate
  if not pending then
    return
  end
  if pending.epoch and pending.epoch ~= state.switchEpoch then
    state.pendingTppDeactivate = nil
    return
  end
  if state.enabled then
    state.pendingTppDeactivate = nil
    return
  end
  pending.delay = (pending.delay or 0) - (delta or 0)
  if pending.delay > 0 then
    return
  end
  if mod.gameDrivesCamera() then
    if pending.inHold ~= true then
      state.pendingTppDeactivate = nil
      state.cameraDebtPop = true
      mod.cameraRefuse("tppCamera pop")
      return
    end
  end
  verifyCameraState("pending tppCamera pop", true)
  if pending.inHold == true and mod.activeCameraOwner(getPlayer()) == "TPP" then
    state.pendingTppDeactivate = nil
    state.cameraDebtPop = true
    state.gameCameraPopFirstAt = nil
    return
  end
  if mod.activeCameraOwner(getPlayer()) == "TPP" then
    pending.retries = (pending.retries or 0) + 1
    if pending.retries > 20 then
      state.pendingTppDeactivate = nil
    else
      pending.delay = 0.10
    end
    return
  end
  local player = getPlayer()
  local tppCamera = player and getTppCamera(player) or nil
  if (not tppCamera or not tppCamera.Deactivate) and pending.inHold == true then
    state.pendingTppDeactivate = nil
    state.cameraDebtPop = true
    state.gameCameraPopFirstAt = nil
    return
  end
  if not tppCamera or not tppCamera.Deactivate then
    pending.handleRetries = (pending.handleRetries or 0) + 1
    if pending.handleRetries > 20 then
      state.pendingTppDeactivate = nil
    else
      pending.delay = 0.10
    end
    return
  end
  state.pendingTppDeactivate = nil
  if pending.inHold == true then
    state.gameCameraPopFirstAt = nil
  end
  state.cameraCallSite, state.cameraCallAt = "tppCamera pop", state.frameClock or 0
  safeCall("tppCamera:Deactivate(0)", function()
    return tppCamera:Deactivate(0.0)
  end)
end

local function updateTppRepReassert(delta)
  local pending = state.pendingTppRepReassert
  if not pending then
    return
  end
  if pending.epoch ~= state.switchEpoch or not state.enabled then
    state.pendingTppRepReassert = nil
    return
  end
  pending.delay = (pending.delay or 0) - (delta or 0)
  if pending.delay > 0 then
    return
  end
  state.pendingTppRepReassert = nil
  local player = getPlayer()
  if not player then
    return
  end
  mod.setTppVanillaRep(player, false, "tpp_rep_reassert")
  queueTppRepresentationEvent(player)
  setTppCustomAnims(player, true, "tpp_rep_reassert", true, true)
  mod.setTppIdleBreakGate(player)
  mod.setTppSprintStop(player, true)
  mod.applyTppRepFeatureTrue(player, "tpp_rep_reassert", true)
end

local function updateFppRestoreWatchdog(delta)
  if not state.pendingFppRestore or state.enabled then
    return
  end
  if state.fppRestoreWatchdog == nil then
    state.fppRestoreWatchdog = 0.25
  end
  state.fppRestoreWatchdog = state.fppRestoreWatchdog - (delta or 0)
  if state.fppRestoreWatchdog > 0 then
    return
  end
  state.fppRestoreWatchdog = nil
  if state.cameraTransition and state.cameraTransition.kind == "exit" then
    return
  end
  finishFppRestore("fpp restore watchdog")
end

mod.pokeSeatUnsafeDetailed = mod.psmDetailedSet({
  "Slide", "SlideFall", "Dodge", "Climb", "Vault", "Ladder", "LadderSprint", "LadderSlide", "LadderJump", "Fall",
  "Jump", "DoubleJump", "ChargeJump", "HoverJump", "DodgeAir", "Knockdown",
})

local function pokeSeatContextSafe(player)
  local swimming = autoReadPsmInt(player, "Swimming")
  if swimming ~= nil and swimming ~= 0 then
    return false
  end
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  if detailed ~= nil and mod.pokeSeatUnsafeDetailed[detailed] then
    return false
  end
  local velocity = mod.playerFrameRead(player, "GetVelocity")
  local vx, vy = vectorComponent(velocity, "x", 0), vectorComponent(velocity, "y", 0)
  return math.sqrt((vx * vx) + (vy * vy)) < 0.5
end

local function updatePendingTppAnimPoke(delta)
  local pending = state.pendingTppAnimPoke
  if not pending then
    return
  end

  if pending.epoch and pending.epoch ~= state.switchEpoch then
    state.pendingTppAnimPoke = nil
    return
  end

  if not state.enabled then
    state.pendingTppAnimPoke = nil
    return
  end

  pending.elapsed = (pending.elapsed or 0) + (delta or 0)
  if pending.elapsed > 8.0 then
    local lastPlayer = getPlayer()
    if lastPlayer then
      setTppCustomAnims(lastPlayer, true, "wrapper re-edge (poke give-up)", true, true)
    end
    state.pendingTppAnimPoke = nil
    return
  end

  pending.delay = (pending.delay or 0) - (delta or 0)
  if pending.delay > 0 then
    return
  end

  local player = getPlayer()
  if not player then
    pending.delay = 0.10
    return
  end

  if state.bodyReadiness ~= "ready" then
    pending.delay = 0.15
    return
  end
  if not state.lastBodyRebindAt or ((state.modClock or 0) - state.lastBodyRebindAt) < 0.5 then
    pending.delay = 0.15
    return
  end

  pending.attempts = (pending.attempts or 0) + 1
  setTppCustomAnims(player, true, "tpose poke", true,
    pending.attempts == 1 or pending.attempts >= (pending.maxAttempts or 6))
  mod.setTppJumpLatch(player, true, "tpose poke", true)
  setIdleTurnSuppression(player, true, "tpose poke", true)
  if pokeSeatContextSafe(player) then
    pushTposeClearEvents(player, "tpose poke")
  end

  if pending.attempts >= (pending.maxAttempts or 6) then
    state.pendingTppAnimPoke = nil
  else
    pending.delay = 0.15
  end
end

function getTppHeadItemEntity(player)
  local transactionSystem = getTransactionSystem()
  if not player or not transactionSystem or not transactionSystem.GetItemInSlot then
    return nil
  end

  local ok, item = safeCallQuiet(function()
    return transactionSystem:GetItemInSlot(player, makeTweakDBID('AttachmentSlots.TppHead'))
  end)

  if ok then
    return item
  end

  return nil
end

setTppHeadFacialMuted = function(muted, reason)
  local player = getPlayer()
  if not player then
    return false
  end

  local headEntity = getTppHeadItemEntity(player)
  if not headEntity then
    return false
  end

  local okComponents, components = safeCallQuiet(function()
    if headEntity.GetComponents then
      return headEntity:GetComponents()
    end
    return nil
  end)

  if not okComponents or not components or type(components) ~= "table" then
    return false
  end

  local toggled = 0

  for _, component in ipairs(components) do
    local name = "unknown"
    local className = "unknown"

    safeCallQuiet(function()
      name = cnameToNameString(component:GetName())
      return true
    end)
    safeCallQuiet(function()
      className = tostring(component:GetClassName())
      return true
    end)

    local lowerName = string.lower(tostring(name))
    local lowerClass = string.lower(tostring(className))
    local isMesh = string.find(lowerClass, "mesh", 1, true) ~= nil
    local isFacialDriver = (not isMesh) and (
      string.find(lowerClass, "animatedcomponent", 1, true) ~= nil
      or string.find(lowerName, "face", 1, true) ~= nil
      or string.find(lowerName, "facial", 1, true) ~= nil
      or string.find(lowerName, "jali", 1, true) ~= nil
      or string.find(lowerName, "mouth", 1, true) ~= nil)

    if isFacialDriver then
      local okToggle = trySetComponentEnabled(component, not muted)
      if okToggle then
        toggled = toggled + 1
      end
    end
  end

  return toggled > 0
end

local function updateFacialMute(delta)
  local pending = state.pendingFacialMute
  if not pending then
    return
  end

  local muteOff = not state.enabled
  if muteOff then
    state.pendingFacialMute = nil
    return
  end

  pending.delay = (pending.delay or 0) - (delta or 0)
  if pending.delay > 0 then
    return
  end

  pending.attempts = (pending.attempts or 0) + 1

  if setTppHeadFacialMuted(true, "deferred after TPP head equip") then
    state.pendingFacialMute = nil
  elseif pending.attempts >= 8 then
    state.pendingFacialMute = nil
  else
    pending.delay = 0.50
  end
end

applyVisibleRenderStackAfterVerifiedCamera = function(reason)
  if not state.enabled then
    return false
  end

  if not isVerifiedTppCamera() then
    return false
  end

  if state.visibleRenderAppliedForCurrentTpp then
    return true
  end

  if state.bodyReadiness ~= "ready" then
    refreshBodyReadinessFields(true)
    return false
  end

  state.visibleRenderAppliedForCurrentTpp = true

  runFullBodyStackApply(reason or "after verified TPP camera")
  return true
end

local function updateBodyStackWatchdog(delta)
  local cfg = config.bodyStack or {}

  if not state.enabled or not state.visibleRenderAppliedForCurrentTpp or not isVerifiedTppCamera() then
    state.bodyStackWatchdogTimer = 0
    state.armIntegrityStrikes = 0
    return
  end

  if state.cameraTransition then
    return
  end

  state.bodyStackWatchdogTimer = (state.bodyStackWatchdogTimer or 0) + (delta or 0)
  if state.bodyStackWatchdogTimer < (cfg.healthCheckInterval or 2.0) then
    return
  end
  state.bodyStackWatchdogTimer = 0

  mod.bridgeCall("EnsureNativeBodyCalfMask", true)

  if not inspectLiveBodyOwners("body stack watchdog") then
    return
  end

  local armsFound = state.liveBodyOwnerNativeArmFoundCount or 0
  local armsEnabled = state.liveBodyOwnerNativeArmEnabledCount or 0
  if armsFound > 0 and armsEnabled == 0 then
    state.armIntegrityStrikes = (state.armIntegrityStrikes or 0) + 1
  else
    state.armIntegrityStrikes = 0
  end
  if state.armIntegrityStrikes >= 2 then
    state.armIntegrityStrikes = 0
    mod.bridgeCall("ForceEnableNativeArmComponents")
  end

  local nativeBodyDrawing = state.liveBodyOwnerNativeFullBodyCurrentlyEnabled
  if nativeBodyDrawing then
    refreshBodyReadinessFields(false)
    return
  end

  local cause = "native full body not drawing (missing/disabled) in TPP"

  local sinceLast = (state.modClock or 0) - (state.bodyStackAppliedAt or 0)
  local minInterval = cfg.reapplyMinInterval or 5.0
  if sinceLast < minInterval then
    return
  end

  runFullBodyStackApply("watchdog re-heal: " .. cause)
  refreshBodyReadinessFields(false)
end

mod.outsideBody = function()
  if state.outsideBodyFrame == state.frameSeq then
    return state.outsideBodyValue and true or false
  end
  local ok, value = safeCallQuiet(function()
    if not state.outsideBodyBoards then
      local defs = GetAllBlackboardDefs()
      local boards = defs and Game.GetBlackboardSystem() or nil
      if boards then
        if defs.UI_PlayerStats and defs.UI_PlayerStats.isReplacer and state.replacerBb == nil then
          state.replacerBb = boards:Get(defs.UI_PlayerStats)
          state.replacerBbId = defs.UI_PlayerStats.isReplacer
        end
        if defs.Braindance and defs.Braindance.IsActive and state.sequenceBb == nil then
          state.sequenceBb = boards:Get(defs.Braindance)
          state.sequenceBbId = defs.Braindance.IsActive
        end
        state.outsideBodyBoards =
          not ((defs.UI_PlayerStats and defs.UI_PlayerStats.isReplacer and state.replacerBb == nil)
            or (defs.Braindance and defs.Braindance.IsActive and state.sequenceBb == nil))
      end
    end
    if state.replacerBb and state.replacerBb:GetBool(state.replacerBbId) then
      return true
    end
    if state.sequenceBb and state.sequenceBb:GetBool(state.sequenceBbId) then
      return true
    end
    local okReplacer, replacer = mod.callMethod(getPlayer(), "IsReplacer")
    return (okReplacer and replacer == true) and true or false
  end)
  if not ok then
    state.replacerBb = nil
    state.replacerBbId = nil
    state.sequenceBb = nil
    state.sequenceBbId = nil
    state.outsideBodyBoards = false
  end
  local outside = (ok and value) and true or false
  state.outsideBodyFrame = state.frameSeq
  state.outsideBodyValue = outside
  return outside
end

mod.resetMotionState = function(reason)
  state.lookX = 0
  state.lookY = 0
  state.controllerLookX = 0
  state.controllerLookY = 0
  state.lookXCamera, state.lookYCamera = 0, 0
  state.controllerLookXCamera, state.controllerLookYCamera = 0, 0
  mod.clearDigitalMoveLatches(reason)
  state.analogX = 0
  state.analogY = 0
  state.analogTimer = 0
  state.movementActive = false
  state.idleTime = 0
  state.idleOrbitActive = false
  if state.moveAligning then
    mod.releaseBodyTurn()
  end
  state.moveAligning = false
  state.moveAlignSource = nil
  state.moveAlignInjected = false
  state.moveAlignCommandedYaw = nil
  state.move360Present = false
  state.prevMovementActive = false
  state.moveAlignEdgePending = false
  state.boneGuardStillFrames = 0
  state.boneGuardOverFor = 0
  state.boneGuardPrevBodyYaw = nil
  state.fppEyeTransform = nil
end

local function applyTppMode()
  if mod.outsideBody() then
    state.lastTppApplyDeferred = "outside_body"
    return
  end
  local player = getPlayer()
  if not player then
    state.lastTppApplyDeferred = "no_player"
    return
  end

  local sceneTierNow = autoReadPsmInt(player, "SceneTier")
  if sceneTierNow == nil then
    sceneTierNow = (state.autoPerspective and state.autoPerspective.sceneTier) or 0
  end
  local liveTier = math.max(sceneTierNow or 0, state.autoPerspective.sceneLiveTier or 0)
  local sceneHolds = liveTier >= 3
  local mirrorScene = mod.isMirrorCreatorActive() or state.autoPerspective.sceneMirror
  if sceneHolds and mod.sceneKept(liveTier) and not mirrorScene then
    sceneHolds = false
  end
  if state.autoPerspective.sceneCameraFirst == true and not __itpShim.interactionActive() then
    sceneHolds = true
  end
  local gameHolds = false
  if mod.gameDrivesCamera() then
    gameHolds = not sceneHolds and (state.autoPerspective.sceneLiveTier or 0) == 0
    sceneHolds = true
  end
  if sceneHolds then
    state.autoPerspective.userWantsTpp = true
    if gameHolds then
      state.lastTppApplyDeferred = "yield"
      return
    end
    state.lastTppApplyDeferred = "scene"
    return
  end

  local tppCamera = getTppCamera(player)
  if not tppCamera then
    state.lastTppApplyDeferred = "no_camera"
    state.tppUnavailableAt = state.modClock or 0
    if not state.tppUnavailableNotified then
      state.tppUnavailableNotified = true
      safeCallQuiet(function()
        mod.notifyUnavailable("Third person is not available here")
      end)
    end
    return
  end

  if state.takeoverFppHandoff then
    mod.endTakeoverFppHandoff("mod third-person enter")
  end
  state.switchEpoch = (state.switchEpoch or 0) + 1
  state.lastTppApplyDeferred = nil
  state.tppUnavailableAt = nil
  state.tppUnavailableNotified = nil

  state.enabled = true
  state.requestedMode = "TPP"
  state.verifiedCamera = "PENDING"
  mod.applyConsumableTiming("TPP", "TPP enter")
  state.sceneWrapperUp = false
  state.cameraVerifyTimer = 0
  state.visibleRenderAppliedForCurrentTpp = false
  resetBodyReadiness("queued")
  local enterStartYaw = state.orbitYaw
  local enterStartPitch = state.orbitPitch
  state.orbitYaw = 0
  state.orbitPitch = 0
  state.collisionZoom = 0
  state.collisionScale = 1
  state.collisionQuietFrames = 0
  state.collisionSweepPhase = 0
  mod.resetMotionState("TPP enter")
  state.pendingFppCleanup = nil
  state.pendingFppRestore = false
  state.fppRestoreWatchdog = nil
  state.pendingFacialMute = nil

  setTppCustomAnims(player, true, "TPP enter")
  mod.setTppIdleBreakGate(player)
  mod.setTppSprintStop(player, true)
  mod.setTppJumpLatch(player, true, "TPP enter")
  setIdleTurnSuppression(player, true, "TPP enter")
  state.pickupPulseUntil = nil
  state.pickupGestureUntil = nil
  state.pickupGestureAwaitStop = false
  mod.dropTppPickupPulse(player, "TPP enter", true)
  mod.applyTppRepFeatureTrue(player, "TPP enter feature wall")

  state.lastTppEnterAt = state.modClock
  mod.setTppTakeoverWrapper(player, false, "TPP enter")
  mod.setTppVanillaRep(player, false, "TPP enter")
  queueTppRepresentationEvent(player)
  if state.lastTppRepDeactivateAt and (state.modClock - state.lastTppRepDeactivateAt) < 3.0 then
    state.pendingTppRepReassert = { delay = 1.5, epoch = state.switchEpoch }
  end
  equipTppHead(player)
  state.pendingFacialMute = { delay = 0.50, attempts = 0 }
  state.pendingTppAnimPoke = { delay = 0.15, attempts = 0, maxAttempts = 6, elapsed = 0,
                               epoch = state.switchEpoch }
  mod.setVanillaLookAtSuppress(true, "TPP enter")
  mod.setTppConsumableActive(true, "TPP enter")
  mod.setWeaponDrawStaysTpp(true, true)
  setCameraFov(tppCamera)
  setCameraOrientation(tppCamera)
  updatePlayerCameraHeadingLock(player, tppCamera)

  local measuredEye = mod.getEyeLocal(player)
  local headXY = (not measuredEye) and getHeadLocalXY(player) or nil
  local enterLift = mod.transitionLiftFor()
  local enterClear = config.transitionClearHeight
  if measuredEye then
    for _ = 1, 2 do
      local seatGuess = mod.transitionSeat(measuredEye, enterLift)
      enterLift = mod.transitionArchLift(seatGuess, config.tppCamera, measuredEye)
    end
    enterClear = enterLift
  end
  local enterEyeStart = (measuredEye and mod.transitionSeat(measuredEye, enterLift)) or {
    x = headXY and headXY.x or 0,
    y = (headXY and headXY.y or 0) + 0.10,
    z = config.tppCamera.z - 0.10,
    w = 1
  }

  local activated = false
  if mod.switchAnimationOff() then
    local savedBlend = config.cameraBlendTime
    config.cameraBlendTime = config.autoPerspective.combatBlendTime or 0.01
    local okCut, cutActivated = pcall(startCameraTransition, tppCamera, config.tppCamera, 0,
      "TPP camera instant cut", {
        kind = "enter",
        clearHeight = 0,
        animateFrom = config.tppCamera
      })
    config.cameraBlendTime = savedBlend
    activated = okCut and cutActivated == true
  else
    activated = startCameraTransition(tppCamera, config.tppCamera,
      (config.transitionEnterDuration or config.transitionDuration)
        / (config.switchSpeedScale or 1.0), "TPP camera zoom-out", {
      kind = "enter",
      clearHeight = enterClear,
      liftHeight = enterLift,
      liftLead = config.transitionLiftLead,
      easePower = config.transitionLiftPower,
      measuredEye = measuredEye ~= nil,
      animateFrom = enterEyeStart,
      startYaw = enterStartYaw,
      startPitch = enterStartPitch
    })
  end
  if not activated then
    state.tppActivationFailed = true
  end

  verifyCameraState("after TPP camera activation")
  refreshBodyReadinessFields(true)

  applyVisibleRenderStackAfterVerifiedCamera("after TPP toggle")

end

local function restoreFppMode(immediate, headBackImmediate)
  local player = getPlayer()
  if not player then
    return
  end
  state.switchEpoch = (state.switchEpoch or 0) + 1
  state.headForceRemoveRetries = 0

  if headBackImmediate then
    handMirrorHeadToGame(player)
  end

  local wasEnabled = state.enabled
  local tppCamera = getTppCamera(player)
  local gameDrives = mod.gameDrivesCamera()
  if gameDrives then
    immediate = true
  end
  if wasEnabled and tppCamera and not gameDrives and not mod.tppCameraIsRendering(player) then
    setCameraOrientation(tppCamera)
    state.orbitYaw = 0
    state.orbitPitch = 0
    immediate = true
  end
  local exitStartYaw = state.orbitYaw
  local exitStartPitch = state.orbitPitch
  local currentLocal = getCameraLocalPosition(tppCamera)

  state.enabled = false
  state.requestedMode = "FPP"
  mod.liveSwitchEdge()
  mod.setTppSprintStop(player, true)
  mod.sprintJumpStandDown(player)
  mod.landRunStandDown(player)
  state.verifiedCamera = "PENDING"
  state.cameraVerifyTimer = 0
  state.visibleRenderAppliedForCurrentTpp = false
  resetBodyReadiness("FPP restored")
  state.cameraTransition = nil
  state.pendingFppCleanup = nil
  state.pendingFacialMute = nil
  mod.resetMotionState("FPP restore")

  setCameraHeadingLock(getFppCamera(player), false)
  setCameraHeadingLock(tppCamera, false)
  state.headingLockOwned = false
  if state.sceneForcedRestore and state.autoPerspective.userWantsTpp and not state.takeoverFppHandoff then
    state.sceneWrapperUp = true
    state.sceneWrapperTimer = 0.1
  else
    setTppCustomAnims(player, false, "FPP restore")
    if wasEnabled or state.fppWrapperOwed then
      state.fppWrapperOwed = true
      state.fppWrapperQueued = 0
      state.fppWrapperTimer = 0
    end
  end
  mod.setTppJumpLatch(player, false, "FPP restore")
  mod.setDashFloatsVanilla(player, "FPP restore")
  setIdleTurnSuppression(player, false, "FPP restore")
  state.pickupPulseUntil = nil
  state.pickupGestureUntil = nil
  state.pickupGestureAwaitStop = false
  mod.dropTppPickupPulse(player, "FPP restore", true)
  mod.setVanillaLookAtSuppress(false, "FPP restore")
  mod.dropTppConsumableGate(player, "FPP restore")
  mod.setWeaponDrawStaysTpp(false, true)
  applyTppRepFeatureFalse(player, "FPP restore (feature-false wall)")
  mod.applyConsumableTiming("FPP", "FPP restore")
  mod.applyHeadLookGate(player, false, "FPP restore wall", true)
  state.headGateOn = false
  state.headGateOffAt = nil
  mod.headLookStop("FPP restore wall", true)

  local canAnimateExit = wasEnabled
    and not immediate
    and tppCamera ~= nil
    and currentLocal ~= nil
    and (config.transitionDuration or 0) > 0
    and not mod.switchAnimationOff()

  if not canAnimateExit then
    state.pendingFppRestore = false
    state.fppRestoreWatchdog = nil
    local fppActivated = restoreFppCamera(player)
    state.fppCameraRestored = fppActivated == true
    if not fppActivated then
      state.pendingFppRestore = true
      state.fppRestoreWatchdog = 0.25
    end
    completeFppBodyCleanup(immediate and "immediate FPP restore" or "FPP restore without exit transition")
    verifyCameraState("after FPP restore")
    return
  end

  local exitEye = mod.getEyeLocal(player)
  local exitHeadXY = (not exitEye) and getHeadLocalXY(player) or nil
  local exitLiftFor = mod.transitionLiftFor()
  if exitEye and currentLocal then
    for _ = 1, 2 do
      local seatGuess = mod.transitionSeat(exitEye, exitLiftFor)
      exitLiftFor = mod.transitionArchLift(seatGuess, currentLocal, exitEye)
    end
  end
  local exitTarget = (exitEye and mod.transitionSeat(exitEye, exitLiftFor)) or {
    x = exitHeadXY and exitHeadXY.x or 0,
    y = (exitHeadXY and exitHeadXY.y or 0) - 0.30,
    z = config.tppCamera.z + 0.05,
    w = 1
  }
  local exitClear = exitEye and exitLiftFor or (config.transitionClearHeight or 0)
  local exitLift = exitLiftFor
  local exitLead = exitEye and (config.transitionLiftLead or 0) or 0
  local exitBezier = nil
  if exitClear > 0 then
    exitBezier = {
      p0 = currentLocal,
      p1 = { x = currentLocal.x or 0, y = currentLocal.y or 0, z = (currentLocal.z or 0) + exitClear, w = 1 },
      p2 = { x = exitTarget.x, y = exitTarget.y + exitLead, z = exitTarget.z + exitLift, w = 1 },
      p3 = exitTarget
    }
  end
  state.pendingFppRestore = true
  state.fppRestoreWatchdog = ((config.transitionDuration or 1.10) / (config.switchSpeedScale or 1.0)) + 0.50
  state.cameraTransition = {
    camera = tppCamera,
    start = currentLocal,
    target = exitTarget,
    duration = config.transitionDuration / (config.switchSpeedScale or 1.0),
    elapsed = 0,
    label = "FPP camera return",
    kind = "exit",
    bezier = exitBezier,
    clearHeight = exitClear,
    liftHeight = exitLift,
    liftLead = exitLead,
    easePower = config.transitionLiftPower,
    liveEye = exitEye ~= nil,
    headGuard = (not exitEye) and true or nil,
    head = { x = exitHeadXY and exitHeadXY.x or 0, y = exitHeadXY and exitHeadXY.y or 0, z = config.tppCamera.z },
    startYaw = exitStartYaw,
    startPitch = exitStartPitch,
    startRoll = mod.viewRollNow
  }
  mod.viewRollNow = nil
end

local function applyMode(enabled)
  if enabled then
    applyTppMode()
  elseif mod.switchAnimationOff() then
    mod.restoreFppModeCut()
  else
    restoreFppMode()
  end
end

mod.beginTakeoverFppHandoff = function(player)
  if state.takeoverFppHandoff then
    return true
  end
  state.takeoverFppHandoff = { at = state.modClock or 0, age = 0 }
  mod.applyTppRepFeatureFalse(player, "takeover arming", true, true)
  state.pendingTakeoverHandoff = { epoch = state.switchEpoch }
  return true
end

mod.noteTakeoverWindow = function()
  if state.takeoverFppHandoff then
    return
  end
  state.takeoverFppHandoff = { at = state.modClock or 0, age = 0, fpp = true,
    headOwed = (state.autoPerspective.userWantsTpp or state.pendingFppCleanup ~= nil) and true or false }
end

mod.endTakeoverFppHandoff = function(reason)
  local window = state.takeoverFppHandoff
  if not window then
    return false
  end
  state.takeoverFppHandoff = nil
  state.pendingTakeoverHandoff = nil
  if not window.fpp or window.headOwed then
    state.pendingTakeoverHeadCheck = { at = (state.modClock or 0) + 0.50, epoch = state.switchEpoch }
  end
  return true
end

mod.takeoverWindowCap = 300.0
mod.updateTakeoverHandoff = function()
  local window = state.takeoverFppHandoff
  if window then
    local now = state.modClock or 0
    if not (isPlayerInAnyMenu() or state.autoPerspective.photoMode or state.autoPerspective.controllingDevice) then
      window.age = (window.age or 0) + math.max(now - (window.seen or window.at or now), 0)
    end
    window.seen = now
  end
  if window and (window.age or 0) > mod.takeoverWindowCap then
    mod.endTakeoverFppHandoff("window cap - no closing edge was observed")
    return
  end
  if window and not getPlayer() then
    mod.endTakeoverFppHandoff("the player left (a load inside the takeover)")
    return
  end
  local check = state.pendingTakeoverHeadCheck
  if check and (state.modClock or 0) >= (check.at or 0) then
    state.pendingTakeoverHeadCheck = nil
    local player = getPlayer()
    if player and not state.enabled and check.epoch == state.switchEpoch then
      mod.ensureEngineFppHead(player, "takeover end head check")
    end
  end
  local pending = state.pendingTakeoverHandoff
  if not pending then
    return
  end
  state.pendingTakeoverHandoff = nil
  if not state.takeoverFppHandoff or pending.epoch ~= state.switchEpoch then
    return
  end
  if not state.enabled then
    return
  end
  pcall(restoreFppMode, true, false)
end

mod.autoPriority = { "vehicle", "scene", "combat", "interaction" }

local function autoEnumInt(enumName, memberName, fallback)
  local ok, value = safeCallQuiet(function()
    return EnumInt(Enum.new(enumName, memberName))
  end)
  if ok and type(value) == "number" then
    return value
  end
  return fallback
end

mod.autoPerspectiveEnums = { combatInCombat = 1, vehicleDefault = 0 }

local function autoPsmBlackboard(player)
  if state.psmBbFrame == state.frameSeq and state.psmBb then
    return state.psmBb, state.psmDefs
  end
  local defs, boards = state.psmDefs, state.psmBoardSystem
  if defs == nil or boards == nil then
    local all = GetAllBlackboardDefs()
    defs = all and all.PlayerStateMachine
    if not defs then
      return nil, nil
    end
    boards = Game.GetBlackboardSystem()
    if not boards then
      return nil, nil
    end
    state.psmDefs, state.psmBoardSystem = defs, boards
  end
  local bb = boards:GetLocalInstanced(player:GetEntityID(), defs)
  if bb then
    state.psmBbFrame = state.frameSeq
    state.psmBb = bb
  end
  return bb, defs
end

mod.autoPsmForget = function()
  state.psmDefs, state.psmBoardSystem, state.psmDefIds = nil, nil, nil
end

mod.autoPsmFieldId = function(defs, fieldName)
  local ids = state.psmDefIds
  if ids == nil or state.psmDefIdsOf ~= defs then
    ids = {}
    state.psmDefIds, state.psmDefIdsOf = ids, defs
  end
  local id = ids[fieldName]
  if id == nil then
    id = defs[fieldName]
    ids[fieldName] = id
  end
  return id
end

mod.autoPsmValueCache = function()
  local seq = state.frameSeq or 0
  local vals = state.psmValCache
  if not vals then
    vals = {}
    state.psmValCache = vals
  end
  if state.psmValFrame ~= seq then
    for key in pairs(vals) do
      vals[key] = nil
    end
    state.psmValFrame = seq
  end
  return vals
end

function autoReadPsmInt(player, fieldName)
  local vals = mod.autoPsmValueCache()
  local hit = vals[fieldName]
  if hit ~= nil then
    return hit
  end
  local okB, bb, psmDefs = pcall(autoPsmBlackboard, player)
  local ok, value = okB, nil
  if not okB then
    mod.autoPsmForget()
  end
  local def = (okB and bb and psmDefs) and mod.autoPsmFieldId(psmDefs, fieldName) or nil
  if def ~= nil then
    ok, value = mod.callMethod(bb, "GetInt", def)
    if not ok then state.psmDefIds = nil end
  end
  if ok and type(value) == "number" then
    vals[fieldName] = value
    return value
  end
  return nil
end

local function autoReadPsmBool(player, fieldName)
  local vals = mod.autoPsmValueCache()
  local key = "bool:" .. fieldName
  local hit = vals[key]
  if hit ~= nil then
    return hit
  end
  local okB, bb, psmDefs = pcall(autoPsmBlackboard, player)
  local ok, value = okB, nil
  if not okB then
    mod.autoPsmForget()
  end
  local def = (okB and bb and psmDefs) and mod.autoPsmFieldId(psmDefs, fieldName) or nil
  if def ~= nil then
    ok, value = mod.callMethod(bb, "GetBool", def)
    if not ok then state.psmDefIds = nil end
  end
  if ok then
    local flag = value and true or false
    vals[key] = flag
    return flag
  end
  return false
end

local function getCameraMotionEnums()
  local enums = mod.cameraMotionEnums
  if enums then return enums end
  local special = mod.psmDetailedSet({
    "Climb", "Vault", "Ladder", "LadderSprint", "LadderSlide", "LadderJump",
    "Fall", "Jump", "DoubleJump", "ChargeJump", "HoverJump", "Dodge",
    "DodgeAir", "DeathLand", "SuperheroLand",
  })
  local airborne = mod.psmDetailedSet({
    "Fall", "Jump", "DoubleJump", "ChargeJump", "HoverJump", "Dodge",
    "DodgeAir", "DeathLand", "SuperheroLand",
  })
  local D = mod.psmDetailed
  enums = {
    sprint = D.Sprint, crouch = D.Crouch, crouchSprint = D.CrouchSprint, slide = D.Slide, slideFall = D.SlideFall,
    hardLand = D.HardLand, veryHardLand = D.VeryHardLand,
    special = special,
    airborne = airborne,
  }
  mod.cameraMotionEnums = enums
  return enums
end

getCameraMotionSample = function(player, delta)
  local velocity = mod.playerFrameRead(player, "GetVelocity")
  local velocityX = vectorComponent(velocity, "x", 0)
  local velocityY = vectorComponent(velocity, "y", 0)
  local speed = math.sqrt((velocityX * velocityX) + (velocityY * velocityY))
  if speed ~= speed or speed >= math.huge then
    speed = 0.0
  end
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  local outer = autoReadPsmInt(player, "Locomotion")
  local enums = getCameraMotionEnums()
  local detCrouch = detailed ~= nil and (detailed == enums.crouch or detailed == enums.crouchSprint)
  local detSlide = detailed ~= nil and (detailed == enums.slide
    or (enums.slideFall ~= nil and detailed == enums.slideFall))
  local L = mod.psmLocomotion
  local outCrouch = outer == L.Crouch or outer == L.CrouchSprint
  local outSlide = outer == L.Slide or outer == L.SlideFall
  local stance = "stand"
  if (detCrouch and (outCrouch or outer == nil)) or (detailed == nil and outCrouch) then
    stance = "crouch"
  elseif (detSlide and (outSlide or outer == nil)) or (detailed == nil and outSlide) then
    stance = "slide"
  elseif detailed ~= nil and detailed == enums.crouch and outer == L.Default then
    stance = "walk"
  elseif (detailed ~= nil and detailed == enums.sprint) or speed >= 5.8 then
    stance = "sprint"
  elseif speed > 2.2 then
    stance = "jog"
  elseif state.movementActive then
    stance = "walk"
  end

  local hardLanding = detailed ~= nil
    and (detailed == enums.hardLand or detailed == enums.veryHardLand)
  local hardLandingRising = hardLanding and not state.cameraMotionWasHardLanding
  state.cameraMotionWasHardLanding = hardLanding
  local special = detailed ~= nil and enums.special[detailed] == true
  local airborne = detailed ~= nil and enums.airborne ~= nil and enums.airborne[detailed] == true
  local baseEligible = state.enabled and isVerifiedTppCamera() and not state.cameraTransition
    and not isPlayerInAnyMenu() and state.autoPerspective.override == "none"
  local eligible = baseEligible and not special
  local distanceEligible = baseEligible and (not special or airborne)

  local sample = state.cameraMotionSampleBuffer
  if sample == nil then
    sample = {}
    state.cameraMotionSampleBuffer = sample
  end
  sample.enabled = config.cameraMotion.enabled
  sample.eligible = eligible
  sample.distanceEligible = distanceEligible
  sample.baseDistance = math.abs(config.tppCamera.y)
  sample.speed = speed
  sample.stance = stance
  sample.movementActive = state.movementActive
  sample.travelDistance = speed * (delta or 0)
  sample.hardLanding = hardLandingRising
  sample.sprintLean = (config.customAnimations ~= false) and not isMalePlayer(player)
  return sample
end

local function autoReadMountedVehicle(player)
  local seq = state.frameSeq or 0
  if state.mountedFrame == seq and state.mountedCached ~= nil then
    return state.mountedCached
  end
  local ok, value = mod.callGlobal(Game, "GetMountedVehicle", player)
  if ok then
    state.mountedFrame = seq
    state.mountedCached = (value ~= nil)
    return state.mountedCached
  end
  return false
end

local function autoReadWeaponDrawn(player)
  local seq = state.frameSeq or 0
  if state.weaponDrawnFrame == seq and state.weaponDrawnCached ~= nil then
    return state.weaponDrawnCached
  end
  -- CyberRP: never fetch a CyberRP prop out of a hand slot. The props are spawned and destroyed by the
  -- interactions, and the Lua handles to them went with LuaEnvironment.dll crashes (2026-12-13).
  if __itpShim.propHeld() then
    state.weaponDrawnFrame = seq
    state.weaponDrawnCached = false
    return false
  end
  local slotId = state.weaponRightSlotId
  if slotId == nil then
    slotId = makeTweakDBID("AttachmentSlots.WeaponRight")
    state.weaponRightSlotId = slotId
  end
  local ts = state.transactionSystem
  local ok, value = true, nil
  if ts == nil then
    local okTs, fresh = mod.callGlobal(Game, "GetTransactionSystem")
    ok = okTs
    if okTs and fresh then
      state.transactionSystem = fresh
      ts = fresh
    end
  end
  if ts then
    ok, value = mod.callMethod(ts, "GetItemInSlot", player, slotId)
    if not ok then state.transactionSystem = nil end
  end
  if ok then
    state.weaponDrawnFrame = seq
    state.weaponDrawnCached = (value ~= nil) and not __itpShim.propHeld()
    return state.weaponDrawnCached
  end
  state.weaponDrawnFailFrame = seq
  return false
end

mod.autoReadTurretRipOff = function(player)
  local effectId = state.turretRipOffEffectId
  if effectId == nil then
    effectId = makeTweakDBID("BaseStatusEffect.PlayerRippingOffTurretWorkspotInv")
    state.turretRipOffEffectId = effectId
  end
  local okId, entityId = mod.callMethod(player, "GetEntityID")
  if not okId or entityId == nil then
    return false
  end
  local okS, system = mod.callGlobal(Game, "GetStatusEffectSystem")
  if not okS or not system then
    return false
  end
  local ok, value = mod.callMethod(system, "HasStatusEffect", entityId, effectId)
  if not ok then
    return false
  end
  return value == true
end

mod.relicSicknessLevels = { 3, 2, 2, 1 }
mod.autoReadRelicSickness = function(player)
  local ids = state.relicSicknessIds
  if ids == nil then
    ids = {
      makeTweakDBID("BaseStatusEffect.JohnnySicknessHeavy"),
      makeTweakDBID("BaseStatusEffect.JohnnySicknessMedium"),
      makeTweakDBID("BaseStatusEffect.JohnnySicknessMediumQuest"),
      makeTweakDBID("BaseStatusEffect.JohnnySicknessLow")
    }
    state.relicSicknessIds = ids
  end
  local okId, entityId = mod.callMethod(player, "GetEntityID")
  if not okId or entityId == nil then
    return nil
  end
  local okS, system = mod.callGlobal(Game, "GetStatusEffectSystem")
  if not okS or not system then
    return nil
  end
  local ok, value = mod.callMethod(system, "HasStatusEffectWithTag", entityId, "JohnnySickness")
  if not ok then
    return nil
  end
  if value ~= true then
    return 0
  end
  for i = 1, #ids do
    local okVariant, has = mod.callMethod(system, "HasStatusEffect", entityId, ids[i])
    if not okVariant then
      return nil
    end
    if has == true then
      return mod.relicSicknessLevels[i]
    end
  end
  return 2
end

mod.autoReadGuitarGate = function()
  local okQ, quests = mod.callGlobal(Game, "GetQuestsSystem")
  if not okQ or not quests then
    return false
  end
  local okStarted, started = mod.callMethod(quests, "GetFact", "q204_05_store_started")
  if not okStarted or type(started) ~= "number" then
    return false
  end
  local okBought, bought = mod.callMethod(quests, "GetFact", "q204_var_guitar_bought")
  if not okBought or type(bought) ~= "number" then
    return false
  end
  local okActive, active = mod.callMethod(quests, "GetFact", "q204_active")
  if not okActive or type(active) ~= "number" then
    return false
  end
  return started >= 1 and bought == 0 and active >= 1
end

mod.autoReadMontageGate = function()
  local okQ, quests = mod.callGlobal(Game, "GetQuestsSystem")
  if not okQ or not quests then
    return false
  end
  local okEnd, ended = mod.callMethod(quests, "GetFact", "q000_vr_use_replacer")
  if not okEnd or type(ended) ~= "number" then
    return false
  end
  if ended >= 1 then
    state.autoPerspective.montagePast = true
    return false
  end
  local okStart, started = mod.callMethod(quests, "GetFact", "q000_hym_real_time")
  if not okStart or type(started) ~= "number" then
    return false
  end
  return started >= 1
end

mod.aimHandsBack = function(player)
  if autoReadPsmInt(player, "UpperBody") ~= 6 then return false end
  local seq = state.frameSeq or 0
  if state.weaponDrawnFrame == seq or state.weaponDrawnFailFrame ~= seq then
    if autoReadWeaponDrawn(player) then return true end
  end
  if state.weaponDrawnFrame ~= seq then return true end
  if state.weaponLeftFrame == seq and state.weaponLeftCached ~= nil then
    return state.weaponLeftCached
  end
  if __itpShim.propHeld() then
    state.weaponLeftFrame = seq
    state.weaponLeftCached = false
    return false
  end
  local ts = state.transactionSystem
  if ts == nil then return true end
  local slotId = state.weaponLeftSlotId
  if slotId == nil then
    slotId = makeTweakDBID("AttachmentSlots.WeaponLeft")
    state.weaponLeftSlotId = slotId
  end
  local ok, value = mod.callMethod(ts, "GetItemInSlot", player, slotId)
  if not ok then
    state.transactionSystem = nil
    return true
  end
  state.weaponLeftFrame = seq
  state.weaponLeftCached = (value ~= nil)
  return state.weaponLeftCached
end

mod.move360Tuning = {
  deadzone = 0.2,
  snapRate = 100000.0,
  smoothPerTurnSecond = 0.4,
  smoothMin = 0.02,
  smoothMax = 0.80,
  maxTurnSpeed = 1440.0,
  postHoldFrames = 10,
  reassertFrames = 120,
  armTries = 3,
  detectFrames = 600,
  forwardFloat = "itp_move360_forward",
}

state.knockdownTurnDownFrames = mod.move360Tuning.postHoldFrames

mod.move360SmoothTime = function(turnSeconds)
  local T = mod.move360Tuning
  local st = T.smoothPerTurnSecond * (tonumber(turnSeconds) or 0.30)
  if st ~= st then st = T.smoothPerTurnSecond * 0.30 end
  return clamp(st, T.smoothMin, T.smoothMax)
end
mod.move360Smooth = function(current, target, vel, smoothTime, dt)
  if dt == nil or dt <= 0.0 then return current, vel end
  if dt > 0.1 then dt = 0.1 end
  local st = smoothTime
  if st < 0.0001 then st = 0.0001 end
  local omega = 2.0 / st
  local x = omega * dt
  local expo = 1.0 / (1.0 + x + (0.48 * x * x) + (0.2350 * x * x * x))
  local delta = normalizeDegrees(current - target)
  local temp = (vel + omega * delta) * dt
  local newVel = (vel - omega * temp) * expo
  local out = normalizeDegrees((current - delta) + (delta + temp) * expo)
  local want = normalizeDegrees(target - current)
  local got = normalizeDegrees(out - current)
  local top = mod.move360Tuning.maxTurnSpeed
  local capStep = top * dt
  if got > capStep then
    out = normalizeDegrees(current + capStep)
    got = normalizeDegrees(out - current)
  elseif got < -capStep then
    out = normalizeDegrees(current - capStep)
    got = normalizeDegrees(out - current)
  end
  if newVel > top then newVel = top elseif newVel < -top then newVel = -top end
  local passed = (want > 0.0 and got > want) or (want < 0.0 and got < want)
  if passed then
    out, newVel = target, 0.0
  end
  return out, newVel, passed
end

mod.pluginNative = function(handles, name, ...)
  local fn = handles[name]
  if fn == nil then
    local okGet, got = pcall(mod.fieldOf, Game, name)
    fn = (okGet and got) or false
    handles[name] = fn
  end
  if fn == false then return nil end
  local ok, value = pcall(fn, ...)
  if ok and type(value) == "number" then return value end
  return nil
end

mod.move360NativeFns = {}
mod.move360Native = function(name, ...)
  return mod.pluginNative(mod.move360NativeFns, name, ...)
end

mod.move360StandDown = function(reason)
  local m = state.move360
  m.allowed, m.active, m.angle, m.hold = false, false, 0.0, false
  state.move360Present = false
  local bridge = getVisibleRenderBridge()
  mod.callMethod(bridge, "Move360SetAllowed", false)
  mod.callMethod(bridge, "Move360SetRawAngle", 0.0)
  m.redsAllowed, m.redsPushedAt = nil, -9999
  mod.graphFloat(getPlayer(), mod.move360Tuning.forwardFloat, 0.0)
  m.fwdMirror, m.fwdPushedAt = nil, -9999
  if m.natPresent then
    mod.move360Native("ITPMove360SetMode", 0)
    mod.move360Native("ITPMove360Disarm")
  end
  m.natArmed, m.natMode, m.natArmTries = false, -1, 0
  m.pubAngle, m.turnVel, m.graceLeft, m.needReseed, m.prevDodging = nil, 0.0, 0, false, false
  m.landGraceLeft = 0
  m.keyF, m.keyB, m.keyL, m.keyR = 0, 0, 0, 0
  m.wasOn = false
end

mod.move360RefusedNotice = "Immersive Third Person: the mod's RED4ext plugin (ImmersiveThirdPerson.dll) cannot let V sprint in every direction on this game version - 360-degree movement still steers, but V can sprint only in the direction the camera faces"

mod.updateMove360 = function(player, delta)
  local m = state.move360
  if not config.camera.move360 then
    if m.wasOn then mod.move360StandDown("the switch was turned off") end
    state.freeLook360Held = state.freeLookHeld and true or false
    return
  end
  m.wasOn = true
  m.frame = (m.frame or 0) + 1
  if not player then
    m.allowed, m.active, m.hold = false, false, false
    m.keyF, m.keyB, m.keyL, m.keyR = 0, 0, 0, 0
    m.pubAngle, m.turnVel = nil, 0.0
    state.freeLook360Held = state.freeLookHeld and true or false
    if m.natPresent and m.natMode ~= 0 and mod.move360Native("ITPMove360SetMode", 0) ~= nil then m.natMode = 0 end
    return
  end
  local T = mod.move360Tuning

  local x, y = m.rawX or 0.0, m.rawY or 0.0
  if math.abs(x) < T.deadzone and math.abs(y) < T.deadzone then
    x = ((m.keyR == 1) and 1.0 or 0.0) - ((m.keyL == 1) and 1.0 or 0.0)
    y = ((m.keyF == 1) and 1.0 or 0.0) - ((m.keyB == 1) and 1.0 or 0.0)
  end
  local praw = math.deg(atan2(-x, y))
  local moving = (math.abs(x) > T.deadzone or math.abs(y) > T.deadzone)

  local loco = autoReadPsmInt(player, "Locomotion")
  local locod = autoReadPsmInt(player, "LocomotionDetailed")
  local vehicle = autoReadPsmInt(player, "Vehicle")
  local D, L = mod.psmDetailed, mod.psmLocomotion
  local onLadder = (locod ~= nil and locod >= D.Climb and locod <= D.LadderJump)
  local inAir = (locod ~= nil and locod >= D.Fall and locod <= D.DodgeAir)
  local landing = (locod ~= nil and locod >= D.RegularLand and locod <= D.SuperheroLandRecovery)
  local bridge = getVisibleRenderBridge()
  local floored = (locod == D.Knockdown or locod == D.Felled) or mod.knockdownTurnLive(bridge)
  local okDash, dash = mod.callMethod(bridge, "DashIsActive")
  local dashActive = (okDash and dash == true)
  state.dashReadSeq, state.dashReadOk, state.dashReadValue = state.frameSeq, okDash, dash
  local dodging = (loco == L.Vault or loco == L.Dodge or loco == L.CrouchSprint) or dashActive
  local noticeEdge = state.freeLookHeld and not state.freeLook360Held and moving
    and state.freeLook360NoticeAsked ~= true
  local ownable = (noticeEdge or not state.freeLookHeld)
    and state.enabled
    and state.cameraTransition == nil
    and not autoReadWeaponDrawn(player)
    and not mod.aimHandsBack(player)
    and (vehicle == nil or vehicle == 0)
    and not onLadder
  local allowed = ownable
    and not state.freeLookHeld

  if noticeEdge and ownable and config.notify.cameraBlocked then
    local okNotice, shown = safeCallQuiet(function()
      local notify = mod.getNotifySystem()
      if not notify or not notify.NotifyFreeLook360 then
        return false
      end
      return notify:NotifyFreeLook360()
    end)
    if okNotice and shown == true then
      state.freeLook360NoticeAsked = true
    elseif okNotice then
      mod.showHiddenNotice(mod.getNotifySystem())
    end
  end
  state.freeLook360Held = state.freeLookHeld and true or false

  local rawHold = inAir or landing or dodging or floored
  local steer = (moving and not landing and not floored and (dodging or inAir)) and true or false
  local landOwed = false
  if landing or floored then
    m.landGraceLeft = T.postHoldFrames
  elseif (m.landGraceLeft or 0) > 0 then
    landOwed = true
    m.landGraceLeft = m.landGraceLeft - 1
  end
  local grace = false
  if rawHold and not steer then
    m.graceLeft = T.postHoldFrames
  elseif steer and not landOwed then
    m.graceLeft = 0
  elseif (m.graceLeft or 0) > 0 then
    grace = true
    m.graceLeft = m.graceLeft - 1
    if m.graceLeft == 0 then m.needReseed = true end
  end
  local hold = (rawHold and not steer) or grace
  local dodgeEnter = dodging and not m.prevDodging
  if dodgeEnter then hold = false end
  local active = allowed and (moving or hold)
  local frontHold = state.frontHeld and true or false

  local step = (delta ~= nil and delta > 0.0 and delta < 0.25) and delta or (1.0 / 60.0)
  local angle
  if not active then
    m.pubAngle, m.turnVel, m.needReseed = nil, 0.0, false
    angle = praw
  elseif dodgeEnter then
    m.needReseed = false
    m.pubAngle, m.turnVel = praw, 0.0
    angle = praw
  elseif dodging and not steer then
    m.pubAngle, m.turnVel = praw, 0.0
    angle = praw
  elseif m.pubAngle == nil then
    m.pubAngle, m.turnVel = normalizeDegrees(-(state.orbitYaw or 0)), 0.0
    angle = m.pubAngle
  elseif hold or frontHold then
    angle = m.pubAngle
  else
    if m.needReseed then
      m.needReseed = false
      m.pubAngle, m.turnVel = normalizeDegrees(-(state.orbitYaw or 0)), 0.0
    end
    m.pubAngle, m.turnVel = mod.move360Smooth(m.pubAngle, praw, m.turnVel,
      mod.move360SmoothTime(config.camera.turnToCameraTurnSeconds), step)
    angle = m.pubAngle
  end
  if active and (hold or frontHold) then m.needReseed = true end

  m.allowed, m.active, m.angle, m.hold = allowed, active, angle, hold
  m.prevDodging = dodging and true or false

  if bridge then
    local forceReds = (m.frame - (m.redsPushedAt or -9999)) >= T.reassertFrames
    if forceReds then m.redsPushedAt = m.frame end
    if forceReds or m.redsAllowed ~= allowed then
      if mod.callMethod(bridge, "Move360SetAllowed", allowed) then m.redsAllowed = allowed end
    end
    if allowed or m.redsAllowed then
      mod.callMethod(bridge, "Move360SetRawAngle", praw)
    end
  end

  if m.natPresent ~= false then
    local answered = m.natArmed
    if not answered then
      local natStatus = mod.move360Native("ITPMove360Status")
      if natStatus == nil then
        m.natSilent = (m.natSilent or 0) + 1
        if (m.natSilent >= T.detectFrames or state.pluginMissing) and not m.natNoticed then
          m.natNoticed, m.natPresent = true, false
          if state.pluginMissing or not mod.pluginAnswers() then
            mod.notePluginMissing()
          elseif not m.natRefusalNoticed then
            m.natRefusalNoticed = true
            mod.parkFaultNotice(mod.move360RefusedNotice)
          end
        end
      else
        answered = true
        m.natPresent, m.natSilent = true, 0
        m.natArmed = (natStatus >= 10)
        if not m.natArmed and state.enabled and (m.natArmTries or 0) < T.armTries then
          m.natArmTries = (m.natArmTries or 0) + 1
          local code = mod.move360Native("ITPMove360Arm")
          if code ~= nil and code >= 0 then
            m.natArmed = true
          elseif m.natArmTries >= T.armTries and not m.natRefusalNoticed then
            m.natRefusalNoticed = true
            mod.parkFaultNotice(mod.move360RefusedNotice)
          end
        end
      end
    end
    if answered then
      local wantMode = (allowed and moving) and 1 or 0
      if wantMode ~= m.natMode then
        if mod.move360Native("ITPMove360SetMode", wantMode) ~= nil then m.natMode = wantMode end
      end
    end
  end
end

mod.updateMove360Step = function(delta)
  return mod.updateMove360(getPlayer(), delta)
end

mod.updateForwardLock = function(player)
  local m = state.move360
  local wantFloat = (((m.wasOn and m.allowed) or state.turnWindowLive) and 1.0) or 0.0
  if wantFloat == 0.0 and m.fwdMirror == nil then return end
  if not player then return end
  local seq = state.frameSeq or 0
  local forceFloat = (seq - (m.fwdPushedAt or -9999)) >= mod.move360Tuning.reassertFrames
  if forceFloat or m.fwdMirror ~= wantFloat then
    if mod.graphFloat(player, mod.move360Tuning.forwardFloat, wantFloat) then
      if wantFloat == 0.0 and not m.wasOn then
        m.fwdMirror, m.fwdPushedAt = nil, -9999
      else
        m.fwdMirror, m.fwdPushedAt = wantFloat, seq
      end
    end
  end
end

mod.updateForwardLockStep = function()
  return mod.updateForwardLock(getPlayer())
end

mod.pickupRangeTuning = {
  minHalfW = 0.10,
  maxHalfW = 0.5,
  aspect = 1.0,
  armTries = 3,
  armRetryFrames = 60,
  detectFrames = 600,
}

mod.pickupRangeNativeFns = {}
mod.pickupRangeNative = function(name, ...)
  return mod.pluginNative(mod.pickupRangeNativeFns, name, ...)
end

mod.pickupRangeBasis = function(player)
  local camera = getTppCamera(player)
  if not camera then return nil end
  local position = getCameraWorldTranslation(camera)
  if not position or position.x == nil then return nil end
  local okS, system = mod.callGlobal(Game, "GetCameraSystem")
  if not okS or system == nil then return nil end
  local okF, forward = mod.callMethod(system, "GetActiveCameraForward")
  if not okF or not forward then return nil end
  local fx = vectorComponent(forward, "x", 0)
  local fy = vectorComponent(forward, "y", 0)
  local fz = vectorComponent(forward, "z", 0)
  local fl = math.sqrt((fx * fx) + (fy * fy) + (fz * fz))
  if not (fl >= 1e-6 and fl < math.huge) then return nil end
  fx, fy, fz = fx / fl, fy / fl, fz / fl
  local rx, ry = fy, -fx
  local rl = math.sqrt((rx * rx) + (ry * ry))
  if not (rl >= 1e-6 and rl < math.huge) then return nil end
  rx, ry = rx / rl, ry / rl
  local ux = ry * fz
  local uy = -(rx * fz)
  local uz = (rx * fy) - (ry * fx)
  return vectorComponent(position, "x", 0), vectorComponent(position, "y", 0),
         vectorComponent(position, "z", 0), fx, fy, fz, rx, ry, 0.0, ux, uy, uz
end

mod.pickupRangePushOff = function(why)
  local p = state.pickupRange
  if p.offPushed then return end
  p.offPushed = true
  mod.pickupRangeNative("ITPLootRangeFrame", 0.0, 0.0, false, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
                        0.0, 0.0, 0.0, 0.0, 0.0, 0.0)
end

mod.pickupRangeRefusedNotice = "Immersive Third Person: the mod's RED4ext plugin (ImmersiveThirdPerson.dll) cannot widen the pickup range on this game version - the Pickup range slider does nothing"

mod.updatePickupRange = function(player)
  local p = state.pickupRange
  local want = config.camera.pickupRange or 1.0
  if want <= 1.0 then
    if p.wasOn then
      p.wasOn = false
      if p.natPresent then mod.pickupRangePushOff("the slider is back at the game's own range") end
    end
    return
  end
  p.wasOn = true
  p.frame = (p.frame or 0) + 1
  if not player or p.natPresent == false then return end
  if p.natPresent and not state.enabled then
    mod.pickupRangePushOff("first person")
    return
  end
  local T = mod.pickupRangeTuning

  local status = mod.pickupRangeNative("ITPLootRangeStatus")
  if status == nil then
    p.natSilent = (p.natSilent or 0) + 1
    if (p.natSilent >= T.detectFrames or state.pluginMissing) and not p.natNoticed then
      p.natNoticed, p.natPresent = true, false
      if state.pluginMissing or not mod.pluginAnswers() then
        mod.notePluginMissing()
      elseif not p.refusalNoticed then
        p.refusalNoticed = true
        mod.parkFaultNotice(mod.pickupRangeRefusedNotice)
      end
    end
    return
  end
  p.natPresent, p.natSilent = true, 0
  p.natArmed = (status % 2) == 1
  if math.floor(status / 33554432) % 2 == 1 and not p.refusalNoticed then
    p.refusalNoticed = true
    mod.parkFaultNotice(mod.pickupRangeRefusedNotice)
  end

  if not p.natArmed and state.enabled and (p.natArmTries or 0) < T.armTries
     and (p.frame - (p.natArmAt or -9999)) >= T.armRetryFrames then
    p.natArmTries = (p.natArmTries or 0) + 1
    p.natArmAt = p.frame
    local code = mod.pickupRangeNative("ITPLootRangeArm")
    if code ~= nil and code >= 0 then
      p.natArmed = true
    end
  end

  if not state.enabled then
    mod.pickupRangePushOff("first person")
    return
  end
  p.offPushed = false

  mod.pickupRangeNative("ITPLootRangeTick")

  local bridge = getVisibleRenderBridge()
  if bridge and bridge.LootRangeNewestLootId then
    local okId, id = pcall(bridge.LootRangeNewestLootId, bridge)
    if okId and id ~= nil then
      local okHash, hash = pcall(mod.fieldOf, id, "hash")
      local key = tostring((okHash and hash ~= nil) and hash or id)
      if key ~= p.lastLootKey then
        p.lastLootKey = key
        local okEntity, entity = pcall(Game.FindEntityByID, id)
        if okEntity and entity and entity.FindComponentByName then
          local okComp, component = pcall(entity.FindComponentByName, entity, makeCName("interaction"))
          if okComp and component then
            mod.pickupRangeNative("ITPLootRangeRegister", component)
          end
        end
      end
    end
  end

  local halfW = T.minHalfW + ((T.maxHalfW - T.minHalfW) * (want - 1.0) / 3.0)
  local halfH = T.aspect * halfW
  local on = state.cameraTransition == nil
  local px, py, pz, fx, fy, fz, rx, ry, rz, ux, uy, uz = mod.pickupRangeBasis(player)
  if px == nil then
    on = false
    px, py, pz, fx, fy, fz, rx, ry, rz, ux, uy, uz = 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0
  end
  mod.pickupRangeNative("ITPLootRangeFrame", halfW, halfH, on,
                        px, py, pz, fx, fy, fz, rx, ry, rz, ux, uy, uz)
end

mod.updatePickupRangeStep = function()
  return mod.updatePickupRange(getPlayer())
end

mod.updateArmHeal = function()
  local a = state.armHeal
  if a.absent then return end
  local bridge = getVisibleRenderBridge()
  if not bridge then return end
  if not a.present then
    if not bridge.ArmHealSlotText or not bridge.ArmHealAct or not bridge.ArmHealDeactivate then
      a.absent = true
      return
    end
    a.present = true
  end
  local now = state.modClock or 0

  if a.deactivateNext then
    a.deactivateNext = false
    if not state.enabled and state.cameraTransition == nil then
      mod.callMethod(bridge, "ArmHealDeactivate")
      state.lastTppRepDeactivateAt = now
    end
  end

  if not state.enabled or now >= (a.readAt or 0) - 0.0001 then
    local nextAt = (a.readAt or now) + 0.1
    if nextAt <= now or not state.enabled then nextAt = now + 0.1 end
    a.readAt = nextAt
    local ok, read = mod.callMethod(bridge, "ArmHealSlotText")
    a.readOk = (ok and type(read) == "string") and true or false
    if a.readOk then
      if a.slotText == nil then
        a.slotText = read
      elseif read ~= a.slotText then
        a.slotText = read
        a.dueAt = now + 0.35
      end
    end
  end
  if not a.readOk then return end
  local slot = a.slotText

  if a.dueAt == nil or now < a.dueAt then return end
  if not state.enabled and state.cameraTransition == nil
     and mod.armHealHeld() then
    return
  end
  a.dueAt = nil
  if state.enabled or state.cameraTransition ~= nil then return end

  local returning = slot:find("HolsteredFists", 1, true) ~= nil and slot ~= "Items.HolsteredFists"
  local cool = a.cool
  if returning then
    if now - (cool[2] or -9999) < 1.0 or now - (cool[3] or -9999) < 1.0 then return end
  elseif now - (cool[1] or -9999) < 1.0 then
    return
  end

  local okAct, code = mod.callMethod(bridge, "ArmHealAct")
  if not okAct or type(code) ~= "number" or code <= 0 then return end
  cool[code] = now
  if code == 3 then a.deactivateNext = true end
end

mod.updateGroundLevel = function()
  local g = state.groundLevel
  local mm = config.camera.groundLevelEnabled and (config.camera.groundLevelMm or 0) or 0
  local lease = mod.apiGround
  if lease ~= nil and lease.live then mm = clamp(mm + lease.mm, -300, 300) end
  local live = mm ~= 0 and state.enabled and state.cameraTransition == nil
  g.mmInForce = live and mm or 0
  if not live and not g.owed then return end
  local system = getScriptableSystem("TPPCameraGroundLevel")
  if not system then return end
  if live then
    if pcall(system.Apply, system, mm / 1000.0) then g.owed = true end
    return
  end
  pcall(system.Restore, system)
  local okOwed, owed = pcall(system.Owed, system)
  g.owed = okOwed and (tonumber(owed) or 0) > 0
end

mod.HOLOCALL_EYES_COLOURS = { "Red", "Blue", "Gold", "Purple" }
mod.HOLOCALL_EYES_POLL = 0.10

mod.holocallEyesColourOf = function(value)
  for _, name in ipairs(mod.HOLOCALL_EYES_COLOURS) do
    if value == name then return name end
  end
  return mod.HOLOCALL_EYES_COLOURS[1]
end

mod.holocallEyesColourIndex = function(value)
  local name = mod.holocallEyesColourOf(value)
  for i, preset in ipairs(mod.HOLOCALL_EYES_COLOURS) do
    if preset == name then return i end
  end
  return 1
end

mod.setHolocallEyesColor = function(value)
  local name = mod.HOLOCALL_EYES_COLOURS[tonumber(value) or 0] or mod.holocallEyesColourOf(value)
  if config.holocallEyesColor == name then return false end
  config.holocallEyesColor = name
  mod.nativeSettingsMarkDirty()
  return true
end

mod.holocallEnumName = function(v)
  if type(v) == "string" then return v end
  if v == nil or type(v) == "number" then return nil end
  local okName, name = pcall(mod.fieldOf, v, "value")
  if okName and type(name) == "string" and name ~= "" then return name end
  local okText, text = pcall(tostring, v)
  if not okText or type(text) ~= "string" then return nil end
  return text:match(":%s*([%a_][%w_]*)") or text:match("^([%a_][%w_]*)$")
end

mod.holocallEyesBoardRead = function()
  local okDefs, defs = pcall(GetAllBlackboardDefs)
  local board = okDefs and mod.mirrorField(defs, "UI_ComDevice") or nil
  local id = mod.mirrorField(board, "PhoneCallInformation")
  if id == nil then return false, nil end
  local okSystem, system = mod.callGlobal(Game, "GetBlackboardSystem")
  if not okSystem or system == nil then return false, nil end
  local okBb, bb = mod.callMethod(system, "Get", board)
  if not okBb or bb == nil then return false, nil end
  local okVariant, variant = mod.callMethod(bb, "GetVariant", id)
  if not okVariant or variant == nil then return false, nil end
  local okData, data = pcall(FromVariant, variant)
  if not okData or data == nil then return false, nil end
  return true, data
end

mod.holocallEyesActive = function()
  if config.holocallEyes ~= true then return false end
  local h = state.holocallEyes
  local now = state.modClock or 0
  if h.readAt ~= nil and now - h.readAt < mod.HOLOCALL_EYES_POLL - 1e-6 then return h.onCall end
  h.readAt = now
  local ok, info = mod.holocallEyesBoardRead()
  local onCall = false
  if ok then
    local phase = mod.holocallEnumName(mod.mirrorField(info, "callPhase"))
    local callMode = mod.holocallEnumName(mod.mirrorField(info, "callMode"))
    onCall = phase == "StartCall" and (callMode == "Video" or callMode == "Audio")
  end
  h.onCall = onCall
  return onCall
end

mod.updateHolocallEyes = function()
  if config.holocallEyes ~= true and not state.holocallEyes.owed then return end
  local h = state.holocallEyes
  local live = state.enabled and state.cameraTransition == nil and not state.photoModeWasActive
  if not live then h.readAt = nil end
  local wanted = live and mod.holocallEyesActive()
  if not wanted and not h.owed then return end
  local eyes = getScriptableSystem("TPPCameraHolocallEyes")
  if not eyes then return end
  if wanted then
    local colour = mod.holocallEyesColourOf(config.holocallEyesColor)
    if h.owed and h.colour == colour then return end
    if h.owed then mod.callMethod(eyes, "Restore") end
    local okApply, started = mod.callMethod(eyes, "Apply", colour)
    if not okApply or started == true then
      h.owed, h.colour = true, colour
    end
    return
  end
  mod.callMethod(eyes, "Restore")
  local okOwed, owed = mod.callMethod(eyes, "Owed")
  h.owed = okOwed and owed == true
  if not h.owed then h.colour = nil end
end

mod.bodySliderValue = function(slider, value)
  local n = clamp(finiteNumber(value, 0.0), slider.min, slider.max)
  n = math.floor(n / slider.step + 0.5) * slider.step
  return clamp(n, slider.min, slider.max) + 0.0
end

mod.bodySetOf = function(gender)
  if gender == "Female" or gender == "female" then return config.bodySliders.female end
  return config.bodySliders.male
end

mod.bodySlidersWriteAll = function(player, set, force)
  local S = state.bodySliders
  local setFloat = AnimationControllerComponent and AnimationControllerComponent.SetInputFloat
  if not setFloat then return false end
  local names = mod.bodySliderNames
  if not names then
    names = {}
    for _, slider in ipairs(mod.bodySliderFloats) do
      names[slider.key] = makeCName("itp_body_" .. slider.key)
    end
    mod.bodySliderNames = names
  end
  local written, values, allOk = S.written, S.values, true
  local lever = mod.apiBody
  local offsets = (set ~= nil and lever ~= nil and lever.live) and lever.offsets or nil
  for _, slider in ipairs(mod.bodySliderRoster) do
    local key = slider.key
    local want = 0.0
    if set then want = mod.bodySliderValue(slider, set[key]) end
    if offsets then want = clamp(want + (offsets[key] or 0), slider.min, slider.max) + 0.0 end
    values[key] = want
  end
  for _, slider in ipairs(mod.bodySliderFloats) do
    local key = slider.key
    local want = values[key]
    local feeds = slider.feeds
    if feeds then
      for i = 1, #feeds, 2 do want = want + values[feeds[i]] * feeds[i + 1] end
      want = clamp(want, slider.floatMin, slider.floatMax) + 0.0
    end
    if force or written[key] ~= want then
      if pcall(setFloat, player, names[key], want) then
        written[key] = want
      else
        written[key] = nil
        allOk = false
      end
    end
  end
  return allOk
end

mod.bodySliderNeutral = {}
mod.updateBodySliders = function()
  local S = state.bodySliders
  local own = config.bodySliders.enabled
  if not own then
    local lever = mod.apiBody
    if not (lever ~= nil and lever.live) then
      if S.on then
        S.on = false
        local player = getPlayer()
        if player then mod.bodySlidersWriteAll(player, nil, true) end
        S.written, S.values, S.gender, S.live, S.zeroed = {}, {}, nil, false, false
      end
      return
    end
  end
  if not S.on then
    S.on = true
    S.written, S.values, S.gender, S.live, S.zeroed = {}, {}, nil, false, false
  end
  local player = getPlayer()
  if not player then return end
  if not state.enabled then
    if S.live then
      S.live, S.zeroed = false, false
    end
    if not S.zeroed then
      S.zeroed = mod.bodySlidersWriteAll(player, nil, true)
    end
    return
  end
  local gender = isMalePlayer(player) and "male" or "female"
  if S.gender ~= gender then
    S.gender, S.written = gender, {}
  end
  local now = state.modClock or 0
  local force = (not S.live) or (now - S.stamp) >= 1.0
  S.live, S.zeroed = true, false
  local set = own and config.bodySliders[gender] or mod.bodySliderNeutral
  if mod.bodySlidersWriteAll(player, set, force) and force then
    S.stamp = now
  end
end

mod.bodySlidersSetEnabled = function(on)
  on = on and true or false
  if config.bodySliders.enabled == on then return false end
  config.bodySliders.enabled = on
  state.nativeSettingsGroupsDirty = true
  mod.nativeSettingsMarkDirty()
  return true
end

mod.bodySlidersSetEditGender = function(gender)
  gender = (gender == "Female") and "Female" or "Male"
  if config.bodySliders.editGender == gender then return false end
  config.bodySliders.editGender = gender
  mod.bodySlidersReloadRows()
  mod.nativeSettingsMarkDirty()
  return true
end

mod.bodySlidersSetValue = function(gender, key, value)
  local slider = mod.bodySliderByKey[key]
  if not slider then return false end
  local set = mod.bodySetOf(gender)
  value = mod.bodySliderValue(slider, value)
  if set[key] == value then return false end
  set[key] = value
  mod.nativeSettingsMarkDirty()
  return true
end

mod.bodySlidersRestoreBody = function(gender)
  local set = mod.bodySetOf(gender)
  for _, slider in ipairs(mod.bodySliderRoster) do
    set[slider.key] = 0.0
  end
  mod.bodySlidersReloadRows()
  mod.nativeSettingsMarkDirty()
end

mod.bodySlidersReloadRows = function()
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  if not nativeSettings or not nativeSettings.setOption or not O then return end
  local set = mod.bodySetOf(config.bodySliders.editGender)
  for _, slider in ipairs(mod.bodySliderRoster) do
    local row = O[slider.key]
    if row then
      mod.nativeSettingsSuppress = true
      pcall(nativeSettings.setOption, row, (set[slider.key] or 0.0) * (slider.display or 1))
      mod.nativeSettingsSuppress = false
    end
  end
end

mod.bodySlidersSerialize = function()
  local B = config.bodySliders
  local male, female = {}, {}
  for _, slider in ipairs(mod.bodySliderRoster) do
    male[#male + 1] = string.format("%s = %.2f", slider.key, mod.bodySliderValue(slider, B.male[slider.key]))
    female[#female + 1] = string.format("%s = %.2f", slider.key, mod.bodySliderValue(slider, B.female[slider.key]))
  end
  local edit = (B.editGender == "Female") and "Female" or "Male"
  return "  bodySliders = { enabled = " .. (B.enabled and "true" or "false") .. ", editGender = " .. string.format("%q", edit)
    .. ",\n    male = { " .. table.concat(male, ", ") .. " },\n    female = { " .. table.concat(female, ", ") .. " } },\n"
end

mod.vectorXYZ = function(v)
  return v.x, v.y, v.z
end

mod.spatialAudioFinite = function(x, y, z)
  return type(x) == "number" and type(y) == "number" and type(z) == "number" and x == x and y == y and z == z
    and x ~= math.huge and x ~= -math.huge and y ~= math.huge and y ~= -math.huge and z ~= math.huge and z ~= -math.huge
end

mod.quatBasisFromForwardUp = function(fx, fy, fz, ux, uy, uz)
  local fl = math.sqrt((fx * fx) + (fy * fy) + (fz * fz))
  if fl < 1e-6 then return nil end
  fx, fy, fz = fx / fl, fy / fl, fz / fl
  local d = (ux * fx) + (uy * fy) + (uz * fz)
  ux, uy, uz = ux - (d * fx), uy - (d * fy), uz - (d * fz)
  local ul = math.sqrt((ux * ux) + (uy * uy) + (uz * uz))
  if ul < 1e-6 then return nil end
  ux, uy, uz = ux / ul, uy / ul, uz / ul
  return (fy * uz) - (fz * uy), (fz * ux) - (fx * uz), (fx * uy) - (fy * ux), fx, fy, fz, ux, uy, uz
end

mod.quatNormalize = function(i, j, k, r)
  local n = math.sqrt((i * i) + (j * j) + (k * k) + (r * r))
  if n < 1e-12 then return 0.0, 0.0, 0.0, 1.0 end
  i, j, k, r = i / n, j / n, k / n, r / n
  if r < 0 then i, j, k, r = -i, -j, -k, -r end
  return i, j, k, r
end

mod.quatFromBasis = function(xx, xy, xz, yx, yy, yz, zx, zy, zz)
  local tr = xx + yy + zz
  local i, j, k, r
  if tr > 0 then
    local s = math.sqrt(tr + 1.0) * 2.0
    r = 0.25 * s
    i = (yz - zy) / s
    j = (zx - xz) / s
    k = (xy - yx) / s
  elseif xx > yy and xx > zz then
    local s = math.sqrt(1.0 + xx - yy - zz) * 2.0
    r = (yz - zy) / s
    i = 0.25 * s
    j = (yx + xy) / s
    k = (zx + xz) / s
  elseif yy > zz then
    local s = math.sqrt(1.0 + yy - xx - zz) * 2.0
    r = (zx - xz) / s
    i = (yx + xy) / s
    j = 0.25 * s
    k = (zy + yz) / s
  else
    local s = math.sqrt(1.0 + zz - xx - yy) * 2.0
    r = (xy - yx) / s
    i = (zx + xz) / s
    j = (zy + yz) / s
    k = 0.25 * s
  end
  return mod.quatNormalize(i, j, k, r)
end

mod.quatMul = function(ai, aj, ak, ar, bi, bj, bk, br)
  return (ar * bi) + (ai * br) + (aj * bk) - (ak * bj),
         (ar * bj) - (ai * bk) + (aj * br) + (ak * bi),
         (ar * bk) + (ai * bj) - (aj * bi) + (ak * br),
         (ar * br) - (ai * bi) - (aj * bj) - (ak * bk)
end

mod.quatInverse = function(i, j, k, r)
  local n = (i * i) + (j * j) + (k * k) + (r * r)
  if n < 1e-12 then return 0.0, 0.0, 0.0, 1.0 end
  return -i / n, -j / n, -k / n, r / n
end

mod.quatLocalFromWorld = function(hi, hj, hk, hr, ci, cj, ck, cr)
  local ii, ij, ik, ir = mod.quatInverse(hi, hj, hk, hr)
  return mod.quatNormalize(mod.quatMul(ii, ij, ik, ir, ci, cj, ck, cr))
end

mod.spatialAudioAxis = function(m, field, getter)
  local okF, v = pcall(mod.fieldOf, m, field)
  if okF and v ~= nil then
    local okV, x, y, z = pcall(mod.vectorXYZ, v)
    if okV and mod.spatialAudioFinite(x, y, z) then return x, y, z end
  end
  local okS, v2 = mod.callGlobal(Matrix, getter, m)
  if okS and v2 ~= nil then
    local okW, x, y, z = pcall(mod.vectorXYZ, v2)
    if okW and mod.spatialAudioFinite(x, y, z) then return x, y, z end
  end
  return nil
end

mod.spatialAudioMatrixQuat = function(m)
  if m == nil then return nil end
  local fx, fy, fz = mod.spatialAudioAxis(m, "Y", "GetAxisY")
  if fx == nil then return nil end
  local ux, uy, uz = mod.spatialAudioAxis(m, "Z", "GetAxisZ")
  if ux == nil then return nil end
  local xx, xy, xz, yx, yy, yz, zx, zy, zz = mod.quatBasisFromForwardUp(fx, fy, fz, ux, uy, uz)
  if xx == nil then return nil end
  return mod.quatFromBasis(xx, xy, xz, yx, yy, yz, zx, zy, zz)
end

mod.spatialAudioCameraQuat = function(A)
  local system = A.cameraSystem
  if system == nil then
    local okS, got = mod.callGlobal(Game, "GetCameraSystem")
    if not okS or got == nil then return nil end
    system = got
    A.cameraSystem = got
  end
  local okF, forward = mod.callMethod(system, "GetActiveCameraForward")
  if not okF then
    A.cameraSystem = nil
    return nil
  end
  if forward == nil then return nil end
  local okV, fx, fy, fz = pcall(mod.vectorXYZ, forward)
  if not okV or not mod.spatialAudioFinite(fx, fy, fz) then return nil end
  local xx, xy, xz, yx, yy, yz, zx, zy, zz
  local okU, up = mod.callMethod(system, "GetActiveCameraUp")
  if okU and up ~= nil then
    local okW, ux, uy, uz = pcall(mod.vectorXYZ, up)
    if okW and mod.spatialAudioFinite(ux, uy, uz) then
      xx, xy, xz, yx, yy, yz, zx, zy, zz = mod.quatBasisFromForwardUp(fx, fy, fz, ux, uy, uz)
    end
  end
  if xx == nil then
    xx, xy, xz, yx, yy, yz, zx, zy, zz = mod.quatBasisFromForwardUp(fx, fy, fz, 0.0, 0.0, 1.0)
    if xx == nil then return nil end
  end
  return mod.quatFromBasis(xx, xy, xz, yx, yy, yz, zx, zy, zz)
end

mod.spatialAudioNewQuat = function(i, j, k, r)
  if Quaternion and Quaternion.new then return Quaternion.new(i, j, k, r) end
  return { i = i, j = j, k = k, r = r }
end

mod.spatialAudioQuatFill = function(q, i, j, k, r)
  q.i, q.j, q.k, q.r = i, j, k, r
end

mod.quatFields = function(q)
  return q.i, q.j, q.k, q.r
end

mod.spatialAudioQuatReads = function(q, i, j, k, r)
  local ok, a, b, c, d = pcall(mod.quatFields, q)
  return ok and type(a) == "number" and type(b) == "number" and type(c) == "number" and type(d) == "number"
    and math.abs(a - i) < 1e-5 and math.abs(b - j) < 1e-5 and math.abs(c - k) < 1e-5 and math.abs(d - r) < 1e-5
end

mod.spatialAudioQuat = function(A, i, j, k, r)
  if A.quatMutable == false then return mod.spatialAudioNewQuat(i, j, k, r) end
  local q = A.quat
  if q == nil then
    q = mod.spatialAudioNewQuat(0.0, 0.0, 0.0, 1.0)
    local proved = pcall(mod.spatialAudioQuatFill, q, 0.5, -0.5, 0.5, -0.5) and mod.spatialAudioQuatReads(q, 0.5, -0.5, 0.5, -0.5)
      and pcall(mod.spatialAudioQuatFill, q, i, j, k, r) and mod.spatialAudioQuatReads(q, i, j, k, r)
    if proved then
      A.quat, A.quatMutable = q, true
      return q
    end
    A.quatMutable = false
    return mod.spatialAudioNewQuat(i, j, k, r)
  end
  if pcall(mod.spatialAudioQuatFill, q, i, j, k, r) then return q end
  A.quat, A.quatMutable = nil, false
  return mod.spatialAudioNewQuat(i, j, k, r)
end

mod.spatialAudioPuppetKey = function(player)
  local ok, id = mod.callMethod(player, "GetEntityID")
  if not ok or id == nil then return nil end
  local okH, hash = pcall(mod.fieldOf, id, "hash")
  if okH and hash ~= nil then return tostring(hash) end
  return tostring(id)
end

mod.spatialAudioCheckPuppet = function(A, player)
  local now = state.modClock or 0
  if now < A.checkAt then return end
  A.checkAt = now + 1.0
  local key = mod.spatialAudioPuppetKey(player)
  if key ~= A.puppet then
    A.puppet = key
    A.listener, A.head, A.cameraSystem = nil, nil, nil
    A.retryAt = 0
  end
end

mod.spatialAudioFind = function(A, player, name)
  local now = state.modClock or 0
  if now < A.retryAt then return nil end
  local found = getComponent(player, name)
  if found == nil then A.retryAt = now + 1.0 end
  return found
end

mod.spatialAudioListener = function(A, player)
  local listener = A.listener
  if listener == nil then
    listener = mod.spatialAudioFind(A, player, "soundListener")
    A.listener = listener
  end
  return listener
end

mod.spatialAudioWrite = function(A, player, i, j, k, r)
  local listener = mod.spatialAudioListener(A, player)
  if listener == nil then return false end
  if mod.callMethod(listener, "SetLocalOrientation", mod.spatialAudioQuat(A, i, j, k, r)) then return true end
  A.listener = nil
  A.retryAt = (state.modClock or 0) + 1.0
  return false
end

mod.spatialAudioTurn = function(A, player)
  mod.spatialAudioCheckPuppet(A, player)
  if mod.spatialAudioListener(A, player) == nil then return end
  local head = A.head
  if head == nil then
    head = mod.spatialAudioFind(A, player, "camera")
    if head == nil then return end
    A.head = head
  end
  local okM, m = mod.callMethod(head, "GetLocalToWorld")
  if not okM then
    A.head = nil
    A.retryAt = (state.modClock or 0) + 1.0
    return
  end
  local hi, hj, hk, hr = mod.spatialAudioMatrixQuat(m)
  if hi == nil then return end
  local ci, cj, ck, cr
  local lever = mod.apiAudio
  if lever ~= nil and lever.live then
    if lever.mode ~= 1 then ci, cj, ck, cr = mod.spatialAudioLeverQuat(lever, m, hi, hj, hk, hr) end
    if lever.mode == 1 or (ci == nil and not config.camera.spatialAudio) then
      A.facingYaw = mod.quatYaw(hi, hj, hk, hr)
      if A.turned and mod.spatialAudioWrite(A, player, 0.0, 0.0, 0.0, 1.0) then A.turned = false end
      return
    end
  end
  if ci == nil then ci, cj, ck, cr = mod.spatialAudioCameraQuat(A) end
  if ci == nil then return end
  local li, lj, lk, lr = mod.quatLocalFromWorld(hi, hj, hk, hr, ci, cj, ck, cr)
  if mod.spatialAudioWrite(A, player, li, lj, lk, lr) then
    A.turned = true
    A.facingYaw = mod.quatYaw(ci, cj, ck, cr)
  end
end

mod.quatYaw = function(i, j, k, r)
  return math.deg(atan2(-2.0 * ((i * j) - (k * r)), 1.0 - 2.0 * ((i * i) + (k * k))))
end

mod.spatialAudioSeat = 28.7 / 100

mod.spatialAudioLeverQuat = function(lever, m, hi, hj, hk, hr)
  local fx, fy, fz
  if lever.mode == 2 then
    local psi = math.rad(lever.x or 0)
    fx, fy, fz = -math.sin(psi), math.cos(psi), 0.0
  elseif lever.mode == 3 then
    local wx, wy, wz = mod.spatialAudioAxis(m, "W", "GetTranslation")
    if wx == nil then return nil end
    local yx, yy, yz = 2.0 * ((hi * hj) - (hk * hr)), 1.0 - 2.0 * ((hi * hi) + (hk * hk)), 2.0 * ((hj * hk) + (hi * hr))
    local seat = mod.spatialAudioSeat
    fx = (lever.x or 0) - (wx - (seat * yx))
    fy = (lever.y or 0) - (wy - (seat * yy))
    fz = (lever.z or 0) - (wz - (seat * yz))
    if math.sqrt((fx * fx) + (fy * fy) + (fz * fz)) < 1e-3 then return nil end
  else
    return nil
  end
  local xx, xy, xz, yx, yy, yz, zx, zy, zz = mod.quatBasisFromForwardUp(fx, fy, fz, 0.0, 0.0, 1.0)
  if xx == nil then return nil end
  return mod.quatFromBasis(xx, xy, xz, yx, yy, yz, zx, zy, zz)
end

mod.spatialAudioHandBack = function(A)
  local player = getPlayer()
  if not player then return end
  mod.spatialAudioCheckPuppet(A, player)
  if mod.spatialAudioWrite(A, player, 0.0, 0.0, 0.0, 1.0) then A.turned = false end
end

mod.spatialAudioForget = function()
  local A = state.spatialAudio
  A.listener, A.head, A.cameraSystem, A.puppet = nil, nil, nil, nil
  A.retryAt, A.checkAt = 0, 0
end

mod.updateSpatialAudio = function()
  if not config.camera.spatialAudio then
    local lever = mod.apiAudio
    if not (lever ~= nil and lever.live) then
      local A = state.spatialAudio
      if A.on or A.turned then
        A.on = false
        if A.turned then mod.spatialAudioHandBack(A) end
      end
      return
    end
  end
  local A = state.spatialAudio
  if not A.on then
    A.on = true
    mod.spatialAudioForget()
  end
  if state.enabled then
    local player = getPlayer()
    if player then
      mod.spatialAudioTurn(A, player)
      return
    end
  end
  if A.turned then mod.spatialAudioHandBack(A) end
end

mod.consumableStrafeSignedDeg = function(player)
  local vel = mod.playerFrameRead(player, "GetVelocity")
  if not vel then return nil end
  local vx = vectorComponent(vel, "x", 0)
  local vy = vectorComponent(vel, "y", 0)
  local speed = math.sqrt((vx * vx) + (vy * vy))
  if speed <= 0.1 then return nil end
  local faceYaw = mod.getPlayerWorldYaw(player)
  if not faceYaw then return nil end
  local s = ((math.deg(atan2(-vx, vy)) - faceYaw) + 180.0) % 360.0 - 180.0
  return -s, speed
end

mod.CONSUMABLE_DIR_INDEX = {
  walk = { [0] = 0, [45] = 1, [315] = 2 },
  jog = { [0] = 0, [45] = 1, [90] = 2, [270] = 3, [315] = 4 },
  sprint = { [0] = 0, [45] = 1, [315] = 2 },
}

mod.consumableDirInfo = function(player)
  local sd, spd = mod.consumableStrafeSignedDeg(player)
  if sd == nil then return nil end
  local slot = math.floor((sd + 22.5) / 45.0) * 45.0
  local key = slot < 0 and (slot + 360.0) or slot
  local band = "walk"
  if spd > (config.consumableBandSprintSpeed or 6.3) then
    band = "sprint"
  elseif spd > (config.consumableBandJogSpeed or 3.4) then
    band = "jog"
  end
  local covered = (mod.CONSUMABLE_DIR_INDEX[band] or {})[key] ~= nil
  return covered, slot, band
end

mod.consumableItemKind = function(player)
  if __itpShim.propHeld() then return 0 end
  local ts = getTransactionSystem()
  if not ts or not ts.GetItemInSlot then return 0 end
  local okObj, obj = safeCallQuiet(function()
    return ts:GetItemInSlot(player, makeTweakDBID("AttachmentSlots.WeaponLeft"))
  end)
  if not okObj or not obj then return 0 end
  local okName, s = safeCallQuiet(function()
    return TDBID.ToStringDEBUG(ItemID.GetTDBID(obj:GetItemID()))
  end)
  if not okName or not s then return 0 end
  if string.find(tostring(s), "BonesMcCoy", 1, true) then return 1 end
  return 0
end

mod.setConsumableFloat = function(player, name, value)
  return mod.graphFloat(player, name, value)
end

mod.setTppConsumableItemKind = function(player, kind, quiet)
  local okSet = mod.setConsumableFloat(player, "tpp_consumable_itemkind", kind)
  return okSet
end

mod.setTppConsumableDirSlot = function(player, idx, quiet)
  local okSet = mod.setConsumableFloat(player, "tpp_consumable_dirslot", idx)
  return okSet
end

mod.setTppConsumableYaw = function(player, deg, quiet)
  if not state.enabled then
    deg = 0.0
  end
  if config.customAnimations == false then
    deg = 0.0
  end
  local okSet = mod.setConsumableFloat(player, "tpp_consumable_yaw", deg)
  return okSet
end

mod.consumableIdlePredicate = function(player)
  if not player or not state.enabled then
    return false
  end
  if autoReadMountedVehicle(player) then
    return false
  end
  local guardTier = autoReadPsmInt(player, "SceneTier")
  if guardTier == nil then
    guardTier = (state.autoPerspective and state.autoPerspective.sceneTier) or 0
  end
  if guardTier > 2 then
    return false
  end
  local enums = getCameraMotionEnums()
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  if detailed == nil then
    return false
  end
  local outerLoco = autoReadPsmInt(player, "Locomotion")
  local L = mod.psmLocomotion
  if outerLoco == L.Crouch or outerLoco == L.CrouchSprint or outerLoco == L.Slide or outerLoco == L.SlideFall then
    return false
  end
  if outerLoco == nil and enums
      and (detailed == enums.crouch or detailed == enums.crouchSprint
           or detailed == enums.slide or detailed == enums.slideFall) then
    return false
  end
  if enums and (detailed == enums.hardLand or detailed == enums.veryHardLand
      or enums.special[detailed]) then
    return false
  end
  local D = mod.psmDetailed
  if detailed == D.NotInBaseLocomotion or detailed == D.AirThrusters or detailed == D.AirHover
      or detailed == D.SuperheroFall or detailed == D.RegularLand or detailed == D.SuperheroLandRecovery
      or detailed == D.Knockdown or detailed == D.Felled then
    return false
  end
  if autoReadWeaponDrawn(player) then
    return false
  end
  return true
end

mod.consumableMoveReleased = function(_player)
  if not state.consumableMoveBand then
    return false
  end
  if state.movementActive then
    return false
  end
  local at = state.consumableHealAt
  if not at then
    return false
  end
  local floor = config.consumableMoveYieldFloorSeconds or 0.200000003
  return ((state.modClock or 0) - at) >= floor
end

mod.CONSUMABLE_TIMING = {
  records = {
    inhaler = {
      "Items.FirstAidWhiffV0",
      "Items.FirstAidWhiffVCommonPlus",
      "Items.FirstAidWhiffVUncommon",
      "Items.FirstAidWhiffVUncommonPlus",
      "Items.FirstAidWhiffV1",
      "Items.FirstAidWhiffVRarePlus",
      "Items.FirstAidWhiffVEpic",
      "Items.FirstAidWhiffVEpicPlus",
      "Items.FirstAidWhiffV2",
      "Items.FirstAidWhiffVLegendaryPlus",
      "Items.TTReanimatorTutorial",
    },
    injector = {
      "Items.BonesMcCoy70V0",
      "Items.BonesMcCoy70VCommonPlus",
      "Items.BonesMcCoy70VUncommon",
      "Items.BonesMcCoy70VUncommonPlus",
      "Items.BonesMcCoy70V1",
      "Items.BonesMcCoy70VRarePlus",
      "Items.BonesMcCoy70VEpic",
      "Items.BonesMcCoy70VEpicPlus",
      "Items.BonesMcCoy70V2",
      "Items.BonesMcCoy70VLegendaryPlus",
    },
  },
  tpp = {
    inhaler = { cycleDuration = 2.10, removePoint = 1.80 },
    injector = { cycleDuration = 1.35, removePoint = 1.35 },
  },
  vanilla = { cycleDuration = 0.75, removePoint = 0.75 },
  flats = { "cycleDuration", "removePoint" },
  maxAttempts = 10,
}

mod.consumableHealLive = function()
  local okHeal, live = mod.bridgeCall("IsConsumableHealActive")
  return okHeal and live == true
end

mod.captureConsumableTiming = function()
  local T = mod.CONSUMABLE_TIMING
  local fpp, live, total = {}, 0, 0
  local canRead = TweakDB ~= nil and TweakDB.GetFlat ~= nil
  for family, records in pairs(T.records) do
    local tppValues = T.tpp[family]
    for _, record in ipairs(records) do
      local row = {}
      for _, flat in ipairs(T.flats) do
        total = total + 1
        local value = T.vanilla[flat]
        if canRead then
          local okGet, got = safeCallQuiet(function()
            local readFlat = TweakDB:GetFlat(record .. "." .. flat)
            return readFlat
          end)
          if okGet and type(got) == "number" and got == got and got > 0 and got < math.huge
             and math.abs(got - tppValues[flat]) > 0.0001 then
            value = got
            live = live + 1
          end
        end
        row[flat] = value
      end
      fpp[record] = row
    end
  end
  T.fpp = fpp
  return live
end

mod.applyConsumableTiming = function(perspective, reason, force)
  if perspective ~= "TPP" then
    perspective = "FPP"
  end
  if not TweakDB or not TweakDB.SetFlat then
    return false
  end
  local T = mod.CONSUMABLE_TIMING
  if reason ~= "deferred" then
    state.consumableTimingAttempts = 0
  end
  if not force and mod.consumableHealLive() then
    state.consumableTimingPending = perspective
    return false
  end
  if state.consumableTimingApplied == perspective then
    state.consumableTimingPending = nil
    return true
  end
  local noUpdate = TweakDB.SetFlatNoUpdate ~= nil and TweakDB.Update ~= nil
  local landed, total = 0, 0
  for family, records in pairs(T.records) do
    for _, record in ipairs(records) do
      local values = (perspective == "TPP") and T.tpp[family] or (T.fpp and T.fpp[record]) or T.vanilla
      for _, flat in ipairs(T.flats) do
        total = total + 1
        local okSet, res = safeCallQuiet(function()
          if noUpdate then
            local landedFlat = TweakDB:SetFlatNoUpdate(record .. "." .. flat, values[flat])
            return landedFlat
          end
          local landedFlat = TweakDB:SetFlat(record .. "." .. flat, values[flat])
          return landedFlat
        end)
        if okSet and res ~= false then
          landed = landed + 1
        end
      end
      safeCallQuiet(function()
        if TweakDB.Update then
          local updated = TweakDB:Update(record)
          return updated
        end
        return nil
      end)
    end
  end
  if landed == total then
    state.consumableTimingApplied = perspective
    state.consumableTimingPending = nil
    state.consumableTimingAttempts = 0
    return true
  end
  if landed > 0 then
    state.consumableTimingApplied = nil
  end
  state.consumableTimingAttempts = (state.consumableTimingAttempts or 0) + 1
  if state.consumableTimingAttempts >= T.maxAttempts then
    state.consumableTimingPending = nil
    state.consumableTimingRetryAt = nil
    return false
  end
  state.consumableTimingPending = perspective
  state.consumableTimingRetryAt = (state.modClock or 0) + 1.0
  return false
end

mod.parkDashLanes = function(player)
  if state.dashLanesLive == false then
    return
  end
  local kindDown = (player ~= nil) and mod.setTppDashKind(player, 0, true)
  local bridgeDown = mod.setDashBridge(0)
  state.lastDashActive = false
  state.dashGlide = nil
  state.dashGroundedSet = nil
  state.dashGetUpYielded = false
  if kindDown and bridgeDown then
    state.dashKindMirror = 0
    state.dashLanesLive = false
  end
end

mod.updateDashWindow = function(player, delta)
  if not player then
    return
  end
  local v = mod.playerFrameRead(player, "GetVelocity")
  if not v then
    return
  end
  local vx = vectorComponent(v, "x")
  local vy = vectorComponent(v, "y")
  if not vx or not vy then
    return
  end
  local speed = math.sqrt(vx * vx + vy * vy)
  local okD, act
  if state.dashReadSeq ~= nil and state.dashReadSeq == state.frameSeq then
    okD, act = state.dashReadOk, state.dashReadValue
  else
    okD, act = mod.bridgeCall("DashIsActive")
  end
  local nowActive = okD and act and true or false
  local dashEdge = nowActive and not state.lastDashActive
  state.lastDashActive = nowActive
  if dashEdge then
    state.dashGlide = { elapsed = 0, applied = false, pre = state.dashSpeedPrev or 0, last = speed }
  elseif not state.lastDashActive then
    state.dashGlide = nil
  end
  local g = state.dashGlide
  if g and not g.applied then
    g.elapsed = g.elapsed + (delta or 0)
    local glide = (speed < g.last or g.elapsed > 0.08) and speed > 1.0
    if glide then
      local target = math.max(g.pre, config.dashGlideMinSpeed or 3.5)
      local remaining = (config.dashHeldHandoff or 0.50) - g.elapsed
      if remaining > 0.05 and speed > target then
        local decel = (speed - target) / remaining
        local okG, seen = pcall(function()
          local bridge = getVisibleRenderBridge()
          if not bridge or not bridge.DashGlideApply then return -1 end
          return bridge:DashGlideApply(decel)
        end)
        if okG and seen == -2 and g.elapsed < 0.15 then
          g.applied = false
        else
          g.applied = true
        end
      else
        g.applied = true
      end
    end
    g.last = speed
  end
  state.dashSpeedPrev = speed
  local okU, up = mod.bridgeCall("DashGetUpActive")
  if okU and up then
    local groundedNow = not (state.psmInFall == true)
    if state.dashGroundedSet ~= groundedNow
        and mod.graphFloat(player, "tpp_dash_grounded", groundedNow and 1.0 or 0.0) then
      state.dashGroundedSet = groundedNow
    end
    if state.movementActive and not state.dashGetUpYielded then
      state.dashGetUpYielded = mod.graphFloat(player, "tpp_dash_yield", 1.0)
    end
  else
    state.dashGroundedSet = nil
    state.dashGetUpYielded = false
  end
end

mod.pushDashFloats = function(player)
  local kind = 1
  if config.customAnimations == false then
    kind = 0
  elseif player and isMalePlayer(player) then
    kind = 2
  end
  if player then
    mod.setTppDashKind(player, kind, true)
  end
  mod.setDashBridge(kind)
end

mod.updateConsumableIdle = function(delta)
  if state.consumableTimingPending
      and (state.consumableTimingRetryAt == nil or (state.modClock or 0) >= state.consumableTimingRetryAt)
      and not mod.consumableHealLive() then
    state.consumableTimingRetryAt = nil
    mod.applyConsumableTiming(state.consumableTimingPending, "deferred")
  end
  local wanted = config.customAnimations ~= false
  if state.consumableGateEnabledMirror ~= wanted
     or (wanted and state.enabled and (state.modClock or 0) >= (state.consumableGateRepushAt or 0)) then
    local okMirror, res = mod.bridgeCall("SetConsumableGateEnabled", wanted)
    if okMirror and res ~= nil then
      state.consumableGateRepushAt = (state.modClock or 0) + 1.0
      state.consumableGateEnabledMirror = wanted
    end
  end

  local now = state.modClock or 0
  local player = getPlayer()

  mod.setTppConsumableActive(state.enabled and true or false, "tick")

  mod.setItemPlaneGate(true)
  mod.setWeaponDrawStaysTpp(state.enabled)
  if not state.enabled then
    mod.parkDashLanes(player)
  else
    state.dashLanesLive = true
    mod.updateDashWindow(player, delta)
    mod.pushDashFloats(player)
  end
  if state.enabled then
    mod.pushConsumableMoveOk(player)
  end

  local armed = mod.consumableIdlePredicate(player) and true or false
  mod.bridgeCall("SetConsumableGateArmed", armed)

  local okSerial, serial = mod.bridgeCall("GetConsumableHealSerial")
  if okSerial and type(serial) == "number" and serial < (state.consumableHealSerial or 0) then
    state.consumableHealSerial = serial
  elseif okSerial and type(serial) == "number" and serial > (state.consumableHealSerial or 0) then
    state.consumableHealSerial = serial
    state.consumableGateLatched = false
    state.consumableGateSerial = 0
    state.consumableGateUntil = nil
    state.consumableGraceUntil = nil
    state.consumableGraceSerial = 0
    state.consumableYieldLatched = false
    state.consumableTuneFired = false
    mod.setTppConsumableYield(player, false, "heal edge", true)
    local movingBand = state.movementActive and true or false
    if not movingBand then
      local vel = mod.playerFrameRead(player, "GetVelocity")
      if vel then
        local vx = vectorComponent(vel, "x", 0)
        local vy = vectorComponent(vel, "y", 0)
        movingBand = math.sqrt((vx * vx) + (vy * vy)) > 0.1
      end
    end
    local maleMoving = false
    if movingBand and isMalePlayer(player) then
      maleMoving = true
      movingBand = false
    end
    state.consumableMoveBand = movingBand
    state.consumableHealAt = now
    if armed then
      local itemKind = mod.consumableItemKind(player)
      state.consumableItemKind = itemKind
      mod.setTppConsumableItemKind(player, itemKind, true)
    end
    local dirRefused = false
    state.consumableDirSlot = nil
    if armed and movingBand then
      local cov, slot, band = mod.consumableDirInfo(player)
      if cov == false then
        dirRefused = true
      elseif cov == true then
        local key = slot < 0 and (slot + 360.0) or slot
        local idx = ((mod.CONSUMABLE_DIR_INDEX[band] or {})[key]) or 0
        mod.setTppConsumableDirSlot(player, idx, true)
        state.consumableDirSlot = slot
      else
        mod.setTppConsumableDirSlot(player, 0, true)
      end
    elseif armed then
      mod.setTppConsumableDirSlot(player, 0, true)
    end
    if armed and not dirRefused then
      state.consumableIdleUntil = now + (config.consumableIdlePulseSeconds or 0.5)
      state.consumableGateUntil = now + config.consumableIdleMaxSeconds
      state.consumableGateLatched = true
      state.consumableGateSerial = serial
      mod.applyTppConsumableFeature(player, true, "heal start", true)
      if not maleMoving then
        mod.setTppConsumableIdlePulse(player, true, "heal start", true)
      end
    end
  end

  if state.consumableIdleUntil and now >= state.consumableIdleUntil then
    state.consumableIdleUntil = nil
    mod.setTppConsumableIdlePulse(player, false, "pulse expired", false)
  end

  local okHeal, healLive = false, nil
  if state.consumableGateLatched then
    okHeal, healLive = mod.bridgeCall("IsConsumableHealActive")
  end
  local dropArmedBroke = not armed
  local dropEnabledFalse = not state.enabled
  local dropHealEnd = (okHeal and not healLive) and true or false
  local dropWatchdog = (not state.consumableGateUntil) or (now >= state.consumableGateUntil)

  local st = config.seamTune
  local stExit, stCeil
  if (state.consumableItemKind or 0) >= 1 then
    stExit = ((config.seamTuneBuff or {}).exitFrame) or 64.0
    stCeil = 63.5
  else
    stExit = (st and st.exitFrame) or 45.0
    stCeil = 47.5
  end
  if state.consumableGateLatched
     and not state.consumableYieldLatched and not state.consumableTuneFired
     and config.customAnimations ~= false
     and state.consumableMoveBand
     and state.consumableHealAt and stExit < stCeil
     and (now - state.consumableHealAt) >= (stExit / 30.0) then
    state.consumableIdleUntil = nil
    mod.setTppConsumableIdlePulse(player, false, "seam tune", false)
    if mod.setTppConsumableYield(player, true, "seam tune", true) then
      state.consumableTuneFired = true
    end
  end
  local yieldRelease = mod.consumableMoveReleased(player) and true or false
  local yieldOverlay = (state.consumableMoveBand and (dropArmedBroke or dropEnabledFalse))
    and true or false
  local dirCov, dirSlot
  if state.enabled then
    dirCov, dirSlot = mod.consumableDirInfo(player)
  end
  local yieldDirExit = false
  if state.consumableGateLatched and not state.consumableYieldLatched
     and not state.consumableTuneFired and state.consumableMoveBand
     and state.consumableDirSlot ~= nil then
    if dirSlot ~= nil and dirSlot ~= state.consumableDirSlot then
      yieldDirExit = true
    end
  end
  if state.consumableGateLatched and not state.consumableYieldLatched
     and not state.consumableTuneFired
     and config.customAnimations ~= false
     and (yieldRelease or yieldOverlay or yieldDirExit) then
    state.consumableIdleUntil = nil
    mod.setTppConsumableIdlePulse(player, false, "move yield", false)
    local reason
    if yieldOverlay then
      reason = "suppression drop on a moving band"
    else
      reason = yieldRelease and "move release (suppression HELD)"
        or "direction left the covered arc (suppression HELD)"
    end
    if mod.setTppConsumableYield(player, true, reason, true) then
      if yieldOverlay then
        state.consumableYieldLatched = true
      else
        state.consumableTuneFired = true
      end
    end
  end

  do
    local cov, slot = dirCov, dirSlot
    local target = 0.0
    if state.enabled and config.customAnimations ~= false and cov == true and slot then
      target = slot * (config.consumableYawSign or -1.0)
        * (config.consumableYawScale or 1.0)
    end
    local cur = state.consumableYawCurrent or 0.0
    local step = (config.consumableYawRateDegPerSec or 480.0) * (delta or 0)
    if target > cur then
      cur = math.min(cur + step, target)
    elseif target < cur then
      cur = math.max(cur - step, target)
    end
    state.consumableYawCurrent = cur
    if math.abs(cur - (state.consumableYawLast or 0.0)) > 0.25 then
      if mod.setTppConsumableYaw(player, cur, true) then
        state.consumableYawLast = cur
      end
    end
  end

  local dropMoveYield = state.consumableYieldLatched and true or false
  local dropHard = dropArmedBroke or dropEnabledFalse or dropMoveYield
  if state.consumableGateLatched then
    if dropHard or dropHealEnd or dropWatchdog then
      if not dropHard and (dropHealEnd or dropWatchdog) then
        state.consumableGraceUntil = now + config.consumableGateGraceSeconds
        state.consumableGraceSerial = state.consumableGateSerial or 0
      end
      state.consumableGateLatched = false
      state.consumableGateSerial = 0
      state.consumableGateUntil = nil
    end
  end

  if state.consumableGraceUntil then
    if dropHard
       or now >= state.consumableGraceUntil
       or (state.consumableGraceSerial or 0) ~= (state.consumableHealSerial or 0)
       or (state.consumableGraceSerial or 0) <= 0 then
      state.consumableGraceUntil = nil
      state.consumableGraceSerial = 0
    end
  end

  local okQ, quickthrow = mod.bridgeCall("IsCombatGadgetQuickthrow")
  local latchValid = (state.consumableGateLatched and true or false)
    and (state.consumableGateSerial or 0) == (state.consumableHealSerial or 0)
    and (state.consumableGateSerial or 0) > 0
  local graceValid = (state.consumableGraceUntil ~= nil)
    and (state.consumableGraceSerial or 0) == (state.consumableHealSerial or 0)
    and (state.consumableGraceSerial or 0) > 0
  local publish = latchValid or graceValid or (okQ and quickthrow and true or false)
  local quickthrowOnly = config.customAnimations == false
  if quickthrowOnly then
    publish = (okQ and quickthrow) and true or false
  end
  local lastPublished = state.consumableGatePublished and true or false
  if publish ~= lastPublished or publish then
    mod.applyTppConsumableFeature(player, publish, "tick", true, quickthrowOnly)
  end
end

mod.readTerminalInteraction = function()
  local defs = GetAllBlackboardDefs()
  if not defs or not defs.UIGameData or not defs.UIGameData.InteractionData then
    return nil
  end
  local bb = Game.GetBlackboardSystem():Get(defs.UIGameData)
  if not bb then
    return nil
  end
  local variant = bb:GetVariant(defs.UIGameData.InteractionData)
  if variant == nil then
    return nil
  end
  local data = FromVariant(variant)
  if data == nil then
    return nil
  end
  return data.terminalInteractionActive and true or false
end

local function autoReadTerminalInteraction()
  local ok, value = safeCallQuiet(mod.readTerminalInteraction)
  if ok then
    return value and true or false
  end
  return false
end

mod.scanCursorDevices = function(player)
  local bridge = getVisibleRenderBridge()
  if not bridge or not bridge.NearestCursorDeviceInCone then
    error("bridge NearestCursorDeviceInCone unavailable")
  end
  local enterR = config.autoPerspective.interactionEnterRadius
  local exitR = config.autoPerspective.interactionExitRadius
  local queryR = config.autoPerspective.cursorQueryRadius or 4.0
  local arcCos = math.cos(math.rad(config.autoPerspective.frontArcHalfAngleDeg))
  local bandBelow = config.autoPerspective.interactionBandBelowM
  local bandAbove = config.autoPerspective.interactionBandAboveM
  local wasNear = state.autoPerspective.terminalNearbyLatched or false
  local coneDist = bridge:NearestCursorDeviceInCone(queryR, arcCos, bandBelow, bandAbove) or 9999.0
  local nearestDist = (bridge.LastCursorDeviceRawDist and bridge:LastCursorDeviceRawDist()) or 9999.0
  state.autoPerspective.nearestDeviceDist = nearestDist
  local threshold = wasNear and exitR or enterR
  local near = (coneDist <= threshold)
  local maxSpeed = config.autoPerspective.interactionMaxSpeedMps
  if near and not wasNear and maxSpeed then
    local v = mod.playerFrameRead(player, "GetVelocity")
    local vx, vy = vectorComponent(v, "x", 0), vectorComponent(v, "y", 0)
    if math.sqrt((vx * vx) + (vy * vy)) > maxSpeed then
      near = false
    end
  end
  state.autoPerspective.terminalNearbyLatched = near

  return near
end

local function autoScanNearbyTerminal(player)
  local ok, found = pcall(mod.scanCursorDevices, player)
  if ok then
    return found and true or false
  end
  state.autoPerspective.terminalNearbyLatched = false
  state.autoPerspective.nearestDeviceDist = 9999.0
  return false
end

local function autoReadPhotoMode()
  local okS, pm = mod.callGlobal(Game, "GetPhotoModeSystem")
  if not okS or not pm then
    return false
  end
  local ok, value = mod.callMethod(pm, "IsPhotoModeActive")
  return (ok and value) and true or false
end

local function autoReadSignals(player)
  local enums = mod.autoPerspectiveEnums
  local autoPerspective = state.autoPerspective
  autoPerspective.pollClock = (autoPerspective.pollClock or 0) + (autoPerspective.pollStep or 0.10)

  autoPerspective.vehicleState = autoReadPsmInt(player, "Vehicle") or 0
  local mounted = autoReadMountedVehicle(player)
  local vehicle = mounted or (autoPerspective.vehicleState ~= enums.vehicleDefault)

  local tierRead = autoReadPsmInt(player, "SceneTier")
  if tierRead ~= nil then
    autoPerspective.sceneTier = tierRead
    autoPerspective.sceneTierFailSince = nil
  else
    autoPerspective.sceneTierFailSince = autoPerspective.sceneTierFailSince or autoPerspective.pollClock
    if (autoPerspective.pollClock - autoPerspective.sceneTierFailSince) > 10.0 then
      autoPerspective.sceneTier = 0
    end
  end
  local scene = (autoPerspective.sceneTier or 0) >= 3
  autoPerspective.sceneQuickExit = not scene and (autoPerspective.sceneTier or 0) == 2 and state.gameCameraHold == "scene"
    and state.gameCameraAreaWord == true and (autoPerspective.workspotState or 0) == 0
  autoPerspective.sceneQuickSince = autoPerspective.sceneQuickExit and (autoPerspective.sceneQuickSince or autoPerspective.clock) or nil
  if scene then
    autoPerspective.sceneLiveTier, autoPerspective.sceneGoneSince = autoPerspective.sceneTier, nil
  elseif (autoPerspective.sceneLiveTier or 0) > 0 then
    autoPerspective.sceneGoneSince = autoPerspective.sceneGoneSince or autoPerspective.clock
    if (autoPerspective.clock - autoPerspective.sceneGoneSince) >= (config.autoPerspective.sceneExitDelay or 1.50) then
      autoPerspective.sceneLiveTier, autoPerspective.sceneGoneSince = 0, nil
    elseif autoPerspective.sceneQuickExit
       and (autoPerspective.clock - autoPerspective.sceneQuickSince) >= (config.autoPerspective.sceneQuickExitDelay or 0.30) then
      autoPerspective.sceneLiveTier, autoPerspective.sceneGoneSince = 0, nil
    end
  end
  if (autoPerspective.sceneLiveTier or 0) == 0 then
    autoPerspective.sceneCameraFirst = false
  end
  if (autoPerspective.sceneLiveTier or 0) == 0 then
    autoPerspective.sceneMirror = false
  elseif mod.isMirrorCreatorActive() then
    autoPerspective.sceneMirror = true
  end
  autoPerspective.sceneReleased = (autoPerspective.sceneLiveTier or 0) > 0 and mod.sceneKept(autoPerspective.sceneLiveTier)
    and not autoPerspective.sceneMirror
    and not autoPerspective.sceneCameraFirst
    and not autoPerspective.montageLive

  autoPerspective.combatState = autoReadPsmInt(player, "Combat") or 0
  autoPerspective.weaponDrawn = autoReadWeaponDrawn(player)
  autoPerspective.takedownState = autoReadPsmInt(player, "Takedown") or 0
  autoPerspective.bodyCarryState = autoReadPsmInt(player, "BodyCarrying") or 0
  autoPerspective.gadgetState = autoReadPsmInt(player, "CombatGadget") or 0
  autoPerspective.cyberwareState = autoReadPsmInt(player, "LeftHandCyberware") or 0
  autoPerspective.workspotState = autoReadPsmInt(player, "IsInWorkspot") or 0
  autoPerspective.forceOpenState = autoReadPsmBool(player, "IsForceOpeningDoor")
  autoPerspective.personalLinkState = autoReadPsmBool(player, "IsInteractingViaPersonalLink")
  autoPerspective.turretRipOff = mod.autoReadTurretRipOff(player)
  if mod.outsideBody() then
    autoPerspective.relicSickness = nil
  else
    autoPerspective.relicSickness = mod.autoReadRelicSickness(player)
  end
  local relicLevel = autoPerspective.relicSickness
  if relicLevel == nil or autoPerspective.relicPrevious == nil then
    autoPerspective.relicEpisode, autoPerspective.relicSince = 0, nil
  elseif relicLevel > autoPerspective.relicPrevious then
    autoPerspective.relicEpisode, autoPerspective.relicSince = relicLevel, autoPerspective.pollClock
  elseif relicLevel < autoPerspective.relicEpisode then
    autoPerspective.relicEpisode, autoPerspective.relicSince = 0, nil
  end
  autoPerspective.relicPrevious = relicLevel
  local guitarSitting = (autoPerspective.workspotState or 0) ~= 0
  local guitarTier = (autoPerspective.sceneTier or 0) >= 3
  local guitarScene = guitarTier and (not autoPerspective.guitarSitDone or autoPerspective.guitarGate ~= nil)
  local guitarInside = guitarSitting or guitarScene
  if not guitarInside then
    if autoPerspective.guitarGate == true and autoPerspective.guitarSat then
      autoPerspective.guitarSitDone = true
    end
    autoPerspective.guitarGate, autoPerspective.guitarSat = nil, false
    autoPerspective.guitarTierRead, autoPerspective.guitarSitRead = false, false
  else
    if (guitarScene and not autoPerspective.guitarTierRead) or (guitarSitting and not autoPerspective.guitarSitRead) then
      autoPerspective.guitarGate = mod.autoReadGuitarGate() and true or false
      autoPerspective.guitarTierRead = autoPerspective.guitarTierRead or guitarTier
      autoPerspective.guitarSitRead = autoPerspective.guitarSitRead or guitarSitting
    end
    if guitarSitting then
      autoPerspective.guitarSat = true
    end
  end
  local montageTier = (autoPerspective.sceneTier or 0) >= 3
  if autoPerspective.montagePast then
    autoPerspective.montageGate = nil
  elseif autoPerspective.montageGate == true then
    if montageTier then
      autoPerspective.montageLowSince = nil
    else
      autoPerspective.montageLowSince = autoPerspective.montageLowSince or autoPerspective.pollClock
    end
    if (autoPerspective.pollClock - (autoPerspective.montageLowSince or autoPerspective.pollClock)) > mod.montageDipBound then
      autoPerspective.montageGate, autoPerspective.montageLowSince = false, nil
    elseif (autoPerspective.pollClock - (autoPerspective.montageCheckAt or -100)) >= 1.0 then
      autoPerspective.montageCheckAt = autoPerspective.pollClock
      autoPerspective.montageGate = mod.autoReadMontageGate() and true or false
    end
  elseif montageTier and state.enabled then
    autoPerspective.montageRead, autoPerspective.montageCheckAt = true, autoPerspective.pollClock
    autoPerspective.montageGate = mod.autoReadMontageGate() and true or false
  elseif montageTier then
    if not autoPerspective.montageRead or (autoPerspective.pollClock - (autoPerspective.montageCheckAt or -100)) >= 1.0 then
      autoPerspective.montageRead, autoPerspective.montageCheckAt = true, autoPerspective.pollClock
      autoPerspective.montageGate = mod.autoReadMontageGate() and true or false
    end
  else
    autoPerspective.montageGate, autoPerspective.montageRead, autoPerspective.montageLowSince = nil, false, nil
  end
  autoPerspective.montageLive = autoPerspective.montageGate == true and not autoPerspective.montagePast
  if autoPerspective.bodyCarryState ~= 0 then
    if not autoPerspective.carrySince then
      autoPerspective.carrySince = autoPerspective.clock
      autoPerspective.carryRefreshes = 0
      autoPerspective.carryRefreshTries = 0
    end
    local carryDt = autoPerspective.clock - autoPerspective.carrySince
    local refreshDue = (autoPerspective.carryRefreshes == 0 and carryDt >= 0.40)
      or (autoPerspective.carryRefreshes == 1 and carryDt >= 1.60)
    if refreshDue and autoPerspective.userWantsTpp and autoPerspective.latched.combat then
      local slot = autoPerspective.carryRefreshes + 1
      local okRefresh, outcome = safeCallQuiet(function()
        local bridge = getVisibleRenderBridge()
        if not bridge then
          return nil
        end
        if not bridge.RefreshCarriedBody then
          return nil
        end
        return bridge:RefreshCarriedBody(slot)
      end)
      local landed = okRefresh and outcome ~= nil
      autoPerspective.carryRefreshTries = (autoPerspective.carryRefreshTries or 0) + 1
      if landed or autoPerspective.carryRefreshTries >= 3 then
        autoPerspective.carryRefreshes = slot
        autoPerspective.carryRefreshTries = 0
      end
    end
  else
    autoPerspective.carrySince = nil
  end
  local takedown = (autoPerspective.takedownState ~= 0) or (autoPerspective.bodyCarryState ~= 0)
  local vehicleHold = vehicle or (autoPerspective.latched and autoPerspective.latched.vehicle) or false
  if mod.apiCore then mod.apiCore.pollGovernor(autoPerspective, vehicleHold) end
  local sceneRaw = scene
  if mod.apiCore and mod.apiCore.keepMask(3, scene) then scene = false end
  if scene and autoPerspective.sceneReleased then
    scene = false
  end
  if sceneRaw and autoPerspective.montageLive then
    scene = true
  end
  if (autoPerspective.sceneLiveTier or 0) == 0 then
    autoPerspective.sceneForced = false
  elseif sceneRaw then
    local forced = scene
    autoPerspective.sceneForced = forced and true or false
  end
  local workspotRaw = ((autoPerspective.workspotState or 0) ~= 0) and not vehicleHold
  local workspotEpisode = workspotRaw
  if mod.apiCore and mod.apiCore.keepMask(1, workspotRaw) then workspotRaw = false end
  if not workspotEpisode then
    autoPerspective.workspotReleased = nil
  elseif autoPerspective.workspotReleased == nil or autoPerspective.sceneMirror then
    autoPerspective.workspotReleased = autoPerspective.sceneReleased and true or false
  end
  if workspotRaw and autoPerspective.workspotReleased then
    workspotRaw = false
  end
  local doorLinkRaw = (autoPerspective.forceOpenState or autoPerspective.personalLinkState) and not vehicleHold
  local turretRaw = autoPerspective.turretRipOff and not vehicleHold
  local relicRaw = autoPerspective.relicEpisode > 0
  local guitarRaw = (autoPerspective.guitarGate == true) and guitarInside and not vehicleHold
  local leftRaw = ((autoPerspective.gadgetState or 0) ~= 0) or ((autoPerspective.cyberwareState or 0) ~= 0)
  if leftRaw then
    if autoPerspective.leftHandGadget ~= (autoPerspective.gadgetState or 0)
       or autoPerspective.leftHandCyber ~= (autoPerspective.cyberwareState or 0) then
      autoPerspective.leftHandGadget = autoPerspective.gadgetState or 0
      autoPerspective.leftHandCyber = autoPerspective.cyberwareState or 0
      autoPerspective.leftHandSince = autoPerspective.pollClock
    end
  else
    autoPerspective.leftHandGadget, autoPerspective.leftHandCyber = nil, nil
    autoPerspective.leftHandSince = nil
  end
  if workspotRaw then
    if autoPerspective.workspotHeld ~= (autoPerspective.workspotState or 0) then
      autoPerspective.workspotHeld = autoPerspective.workspotState or 0
      autoPerspective.workspotSince = autoPerspective.pollClock
    end
  else
    autoPerspective.workspotHeld = nil
    autoPerspective.workspotSince = nil
  end
  if doorLinkRaw then
    if autoPerspective.doorLinkForce ~= (autoPerspective.forceOpenState and true or false)
       or autoPerspective.doorLinkLink ~= (autoPerspective.personalLinkState and true or false) then
      autoPerspective.doorLinkForce = autoPerspective.forceOpenState and true or false
      autoPerspective.doorLinkLink = autoPerspective.personalLinkState and true or false
      autoPerspective.doorLinkSince = autoPerspective.pollClock
    end
  else
    autoPerspective.doorLinkForce, autoPerspective.doorLinkLink = nil, nil
    autoPerspective.doorLinkSince = nil
  end
  if turretRaw then
    if autoPerspective.turretSince == nil then
      autoPerspective.turretSince = autoPerspective.pollClock
    end
  else
    autoPerspective.turretSince = nil
  end
  if guitarRaw then
    autoPerspective.guitarHeld = (autoPerspective.guitarHeld or 0) + (autoPerspective.pollStep or 0.10)
  else
    autoPerspective.guitarHeld = nil
  end
  local quiet = (autoPerspective.combatState ~= enums.combatInCombat) and not autoPerspective.weaponDrawn
    and not takedown
  local leftStale = leftRaw
    and ((autoPerspective.pollClock - (autoPerspective.leftHandSince or autoPerspective.pollClock)) > 20.0) and quiet
  local workspotStale = workspotRaw
    and ((autoPerspective.pollClock - (autoPerspective.workspotSince or autoPerspective.pollClock)) > 300.0) and quiet
  local doorLinkStale = doorLinkRaw
    and ((autoPerspective.pollClock - (autoPerspective.doorLinkSince or autoPerspective.pollClock)) > 20.0) and quiet
  local turretStale = turretRaw
    and ((autoPerspective.pollClock - (autoPerspective.turretSince or autoPerspective.pollClock)) > 20.0) and quiet
  local relicStale = relicRaw
    and ((autoPerspective.pollClock - (autoPerspective.relicSince or autoPerspective.pollClock)) > 20.0) and quiet
  local guitarStale = guitarRaw and ((autoPerspective.guitarHeld or 0) > 300.0) and quiet
  local leftHand = leftRaw and not leftStale
  local animation = (workspotRaw and not workspotStale) or (doorLinkRaw and not doorLinkStale) or (turretRaw and not turretStale)
    or (relicRaw and not relicStale)
    or (guitarRaw and not guitarStale)
  autoPerspective.relicLive = (relicRaw and not relicStale) and true or false
  autoPerspective.guitarLive = (guitarRaw and not guitarStale) and true or false
  local combat = (autoPerspective.combatState == enums.combatInCombat) or autoPerspective.weaponDrawn or takedown or leftHand or animation
  autoPerspective.animationLive = animation and true or false
  autoPerspective.combatRealLive = ((autoPerspective.combatState == enums.combatInCombat)
    or autoPerspective.weaponDrawn or takedown or leftHand) and true or false
  autoPerspective.alertReleased = false
  if combat and config.autoPerspective.alertTpp == true
     and not (autoPerspective.weaponDrawn or takedown or leftHand or animation) then
    combat = false
    autoPerspective.alertReleased = true
  end
  if combat then
    autoPerspective.combatWeaponOnly = autoPerspective.weaponDrawn
      and not (((autoPerspective.combatState == enums.combatInCombat) and config.autoPerspective.alertTpp ~= true)
               or takedown or leftHand or animation)
  end

  autoPerspective.zoomDevice = autoReadPsmBool(player, "IsUIZoomDevice")
  autoPerspective.controllingDevice = autoReadPsmBool(player, "IsControllingDevice")
  autoPerspective.insideElevator = autoReadPsmBool(player, "IsPlayerInsideElevator")
  local scanWanted = true
  if scanWanted and not (state.enabled or autoPerspective.userWantsTpp) then
    local lastScan = state.autoPerspective.interactionSlowScanAt
    if lastScan ~= nil and ((state.modClock or 0) - lastScan) < 1.0 then
      scanWanted = false
    end
  end
  if scanWanted then
    state.autoPerspective.interactionSlowScanAt = state.modClock or 0
    autoPerspective.terminalNearby = autoScanNearbyTerminal(player)
  end
  local exitR = config.autoPerspective.interactionExitRadius
  local nearestDist = state.autoPerspective.nearestDeviceDist or 9999.0
  autoPerspective.terminalActive = (nearestDist <= exitR) and autoReadTerminalInteraction() or false
  autoPerspective.terminalHold = (autoPerspective.terminalActive and (nearestDist <= exitR)) and true or false
  local interaction = autoPerspective.zoomDevice or autoPerspective.controllingDevice
    or autoPerspective.insideElevator or autoPerspective.terminalNearby
    or autoPerspective.terminalHold
  if mod.apiCore and mod.apiCore.keepMask(2, interaction) then interaction = false end
  if interaction then
    local devices = autoPerspective.zoomDevice or autoPerspective.controllingDevice
      or autoPerspective.terminalNearby or autoPerspective.terminalHold
    interaction = (devices and config.autoPerspective.interactionTpp ~= true)
      or (autoPerspective.insideElevator and config.autoPerspective.elevatorTpp ~= true)
  end

  local out = state.autoSignalsOut
  if out == nil then
    out = {}
    state.autoSignalsOut = out
  end
  out.vehicle, out.scene, out.combat, out.interaction = vehicle, scene, combat, interaction
  return out
end

local function autoUpdateLatches(raw)
  local autoPerspective = state.autoPerspective
  local cfg = config.autoPerspective
  local now = autoPerspective.clock
  local enterDelay = { vehicle = 0, scene = 0, combat = 0, interaction = cfg.interactionEnterDelay or 0.10 }
  local exitDelay = {
    vehicle = cfg.vehicleExitDelay or 0.40,
    scene = cfg.sceneExitDelay or 0.50,
    combat = cfg.combatExitDelay or 1.25,
    interaction = cfg.interactionExitDelay or 1.00
  }
  if autoPerspective.combatWeaponOnly then
    exitDelay.combat = cfg.combatHolsterExitDelay or 0.30
  end
  if autoPerspective.sceneQuickExit then
    exitDelay.scene = cfg.sceneQuickExitDelay or 0.30
  end
  for _, name in ipairs(mod.autoPriority) do
    local active = raw[name]
    if active then
      if not autoPerspective.raw[name] then
        autoPerspective.raw[name] = true
        autoPerspective.rawSince[name] = now
      end
      if not autoPerspective.latched[name] and (now - autoPerspective.rawSince[name]) >= enterDelay[name] then
        autoPerspective.latched[name] = true
      end
    else
      if autoPerspective.raw[name] then
        autoPerspective.raw[name] = false
        autoPerspective.rawClearSince[name] = now
      end
      if autoPerspective.latched[name] and (now - autoPerspective.rawClearSince[name]) >= exitDelay[name] then
        autoPerspective.latched[name] = false
      end
    end
  end
end

local function autoActiveOverride()
  if state.takeoverFppHandoff then
    return "takeover"
  end
  if mod.outsideBody() then
    return "replacer"
  end
  for _, name in ipairs(mod.autoPriority) do
    if state.autoPerspective.latched[name] then
      return name
    end
    if name == "scene" and state.gameCameraHold ~= nil then
      return name
    end
  end
  if mod.apiCore and mod.apiCore.firstLive() then
    return "addon"
  end
  return "none"
end

mod.gameCameraSettle = 0.5
mod.gameCameraBareHold = 2.0
mod.gameCameraWeakTerms = { stage = true, inScene = true, dialogue = true }
mod.gameCameraWeakMoveFresh = 1.0
mod.gameCameraVMoves = function(player)
  local v = player and mod.playerFrameRead(player, "GetVelocity")
  if not v then return false end
  local vx, vy = v.x or 0, v.y or 0
  return ((vx * vx) + (vy * vy)) > 0.10
end
mod.gameCameraSceneBridge = 15.0
mod.gameCameraAreaWordWithin = 3.0
mod.montageDipBound = 120.0
mod.gameCameraOwnActivate = 1.0
mod.gameCameraOwnPresent = 3.0
mod.gameCameraOwnMove = function(player, clock)
  if state.cameraCallSite ~= "tppCamera" then return false end
  local at = state.cameraCallAt or -100
  if (clock - at) < mod.gameCameraOwnActivate then return true end
  if (state.gameCameraLandedAt or -100) >= at then return false end
  if (autoReadPsmInt(player, "SceneTier") or 1) == 0 then state.gameCameraDarkAt = clock end
  return (clock - (state.gameCameraDarkAt or -100)) < mod.gameCameraOwnPresent
end

mod.gameDrivesCamera = function()
  local seq = state.frameSeq or 0
  if state.gameCameraSeq ~= seq then
    state.gameCameraSeq = seq
    state.gameCameraDrives = state.gameCameraHold ~= nil or state.gameCameraDefer == true
  end
  return state.gameCameraDrives
end

mod.gameCameraHoldSet = function(kind, term)
  state.gameCameraHold = kind
  state.gameCameraSeq = nil
  state.gameCameraQuietAt = nil
  state.gameCameraMoveAt = nil
  state.gameCameraHeldKeys, state.gameCameraHeldCount = nil, 0
  state.gameCameraToggleAt = nil
  state.gameCameraHoldAt = state.frameClock or 0
  if (state.gameCameraHoldAt - (state.gameCameraBareEndAt or -1e9)) > mod.gameCameraBackoffReset then
    state.gameCameraBareMin = mod.gameCameraBareHold
  end
  state.gameCameraBare = kind == "yield" and term == nil
  state.gameCameraTerm = term
  state.gameCameraWeak = mod.gameCameraWeakTerms[term or ""] == true
  state.gameCameraAreaWord = kind == "scene" and state.gameCameraAreaSeenAt ~= nil
    and (state.gameCameraHoldAt - state.gameCameraAreaSeenAt) <= mod.gameCameraAreaWordWithin
end

mod.cameraRefuse = function(site)
  local clock = state.frameClock or 0
  if state.cameraRefusedSite == site and (clock - (state.cameraRefusedAt or -100)) < 1.0 then
    return
  end
  state.cameraRefusedSite, state.cameraRefusedAt = site, clock
end

mod.gameCameraSceneWord = function(player, clock)
  if state.gameCameraAreaWord == true then return nil end
  if (clock - (state.gameCameraTierAt or -100)) > mod.gameCameraSceneBridge then return nil end
  local okSystem, system = mod.callGlobal(Game, "GetSceneSystem")
  if not okSystem or not system then return nil end
  local okFace, face = mod.callMethod(system, "GetScriptInterface")
  if not okFace or not face then return nil end
  local okId, id = mod.callMethod(player, "GetEntityID")
  if not okId or id == nil then return nil end
  local okScene, inScene = mod.callMethod(face, "IsEntityInScene", id)
  if okScene and inScene == true then return "inScene" end
  local okTalk, inTalk = mod.callMethod(face, "IsEntityInDialogue", id)
  if okTalk and inTalk == true then return "dialogue" end
  return nil
end

mod.gameCameraTermRead = function(player, fresh)
  if __itpShim.interactionActive() then return nil end
  local ap = state.autoPerspective
  local clock = state.frameClock or 0
  if state.takeoverFppHandoff then return "takeover" end
  if state.photoModeWasActive == true or ap.photoMode == true then return "photo" end
  if ap.latched.vehicle then return "vehicle" end
  if ap.montageLive then state.gameCameraAreaWord = false; return "montage" end
  local tier = ap.sceneTier or 0
  if fresh then
    tier = autoReadPsmInt(player, "SceneTier") or tier
  end
  local live = (ap.sceneLiveTier or 0) > 0 or tier >= 2
  if state.gameCameraHold == "scene" and not fresh then
    if ap.sceneForced then
      state.gameCameraTierAt = clock
      return "scene"
    end
    if (ap.sceneLiveTier or 0) > 0 then return nil end
    if tier >= 2 then
      state.gameCameraTierAt = clock
      if (ap.workspotState or 0) ~= 0 then return "workspot" end
      if mod.gameCameraSceneWord(player, clock) ~= nil then return "stage" end
      return nil
    end
  elseif live then
    state.gameCameraTierAt = clock
    if (ap.sceneLiveTier or 0) > 0 then return "scene" end
    if (ap.workspotState or 0) ~= 0 then return "workspot" end
    return "stage"
  end
  if (ap.workspotState or 0) ~= 0 then return "workspot" end
  return mod.gameCameraSceneWord(player, clock)
end

mod.gameCameraPayDebts = function(player)
  state.gameCameraReturnAt = nil
  if state.enabled then
    state.cameraDebtRestore, state.cameraDebtPop = false, false
    return
  end
  if state.cameraDebtRestore then
    state.cameraDebtRestore, state.cameraDebtPop = false, false
    finishFppRestore("the game let go of the camera")
    return
  end
  if state.cameraDebtPop then
    state.cameraDebtPop = false
    local wait = 0
    if state.cameraCallSite == "fppCamera" then
      wait = (config.tppDeactivateDelay or 0.35) - ((state.frameClock or 0) - (state.cameraCallAt or -100))
    end
    if wait < 0 then wait = 0 end
    state.pendingTppDeactivate = { delay = wait, epoch = state.switchEpoch }
    if wait <= 0 then
      mod.updateTppDeactivate(0)
    end
  end
end

mod.gameCameraRelease = function(player)
  mod.gameCameraHoldSet(nil, nil)
  state.autoPerspective.sceneCameraFirst = false
  if mod.gameCameraReturnWaits(player, state.frameClock or 0, true) then
    return
  end
  mod.gameCameraPayDebts(player)
end

mod.gameCameraReturnWait = 2.0
mod.gameCameraReturnWaits = function(player, clock, starting)
  if starting then state.gameCameraReturnAt = clock end
  if state.gameCameraReturnAt == nil or (clock - state.gameCameraReturnAt) >= mod.gameCameraReturnWait then
    return false
  end
  if state.autoPerspective.userWantsTpp ~= true or state.enabled == true or state.quickFppEngaged
     or state.scannerFppHeld or state.pendingSessionTppRestore ~= nil then
    return false
  end
  return player ~= nil and mod.liveSwitchRead(player) == "FPP"
end

mod.gameCameraBackoffWithin = 5.0
mod.gameCameraBackoffCap = 16.0
mod.gameCameraBackoffReset = 30.0
mod.gameCameraBareBackoff = function(clock)
  local since = clock - (state.gameCameraBareEndAt or -1e9)
  local minimum = state.gameCameraBareMin or mod.gameCameraBareHold
  if since > mod.gameCameraBackoffReset then
    minimum = mod.gameCameraBareHold
  elseif since <= mod.gameCameraBackoffWithin then
    minimum = math.min(minimum * 2, mod.gameCameraBackoffCap)
  end
  state.gameCameraBareMin = minimum
end

mod.gameCameraPopSettle = 0.5
mod.gameCameraPopInScene = function(player, clock)
  if state.gameCameraHold ~= "scene" or state.cameraDebtPop ~= true or state.cameraDebtRestore == true then
    state.gameCameraPopFirstAt = nil
    return
  end
  if mod.liveSwitchRead(player) ~= "FPP" then
    state.gameCameraPopFirstAt = nil
    return
  end
  state.gameCameraPopFirstAt = state.gameCameraPopFirstAt or clock
  if (clock - state.gameCameraPopFirstAt) < mod.gameCameraPopSettle then return end
  state.cameraDebtPop = false
  state.pendingTppDeactivate = { delay = 0, epoch = state.switchEpoch, inHold = true }
  mod.updateTppDeactivate(0)
end

mod.gameCameraCutExit = function()
  local savedBlend = config.cameraBlendTime
  config.cameraBlendTime = config.autoPerspective.combatBlendTime or 0.01
  state.cameraTransition = nil
  pcall(finishFppRestore, "a held scene rose during the exit glide")
  config.cameraBlendTime = savedBlend
end

mod.gameCameraPoll = function(player)
  if __itpShim.interactionActive() then
    if state.gameCameraHold ~= nil then mod.gameCameraHoldSet(nil) end
    state.autoPerspective.sceneCameraFirst = false
    return
  end
  local ap = state.autoPerspective
  local clock = state.frameClock or 0
  local hold = state.gameCameraHold
  if hold == nil and state.enabled == true and state.tppActivationFailed
     and ((ap.sceneLiveTier or 0) > 0 or (ap.sceneTier or 0) >= 2) then
    state.gameCameraTierAt = clock
  end
  if hold == nil and state.enabled == true and not state.tppActivationFailed and (ap.sceneTier or 0) >= 2
     and (ap.sceneLiveTier or 0) == 0 and (clock - (state.gameCameraAreaReadAt or -100)) >= 1.0 then
    local bridgeAt = state.gameCameraTierAt
    state.gameCameraAreaReadAt, state.gameCameraTierAt = clock, clock
    state.gameCameraAreaSeenAt = mod.gameCameraSceneWord(player, clock) ~= nil and clock or nil
    state.gameCameraTierAt = bridgeAt
  end
  if hold == nil and state.enabled == true
     and not state.takeoverFppHandoff
     and not (ap.latched.vehicle or ap.latched.combat or ap.latched.interaction)
     and state.headCameraFirst == true and state.headCameraReadable == true and state.headCameraSince ~= nil
     and ((state.frameClock or 0) - state.headCameraSince) >= mod.sceneCameraLatchAfter
     and ((state.verifiedCamera == "TPP" and not state.tppActivationFailed and not mod.gameCameraOwnMove(player, clock))
          or (state.tppActivationFailed and mod.gameCameraTermRead(player) ~= nil)) then
    local term = mod.gameCameraTermRead(player)
    local weakTerm = mod.gameCameraWeakTerms[term or ""] == true and term or nil
    if weakTerm ~= nil then term = nil end
    if term ~= nil or not mod.knockdownHoldsOrbit() then
      term = term or weakTerm
      if term == nil or mod.gameCameraWeakTerms[term] then
        mod.gameCameraBareBackoff(clock)
      end
      mod.gameCameraHoldSet("yield", term)
      if (ap.sceneLiveTier or 0) > 0 then
        ap.sceneCameraFirst = true
      end
      return
    end
  end
  if hold == nil and state.enabled ~= true and ap.sceneForced == true then
    if state.cameraTransition ~= nil and state.cameraTransition.kind == "exit" then
      mod.gameCameraCutExit()
    end
    mod.gameCameraHoldSet("scene", "scene")
    return
  end
  if hold == nil then
    if (state.cameraDebtRestore or state.cameraDebtPop) and (state.enabled or mod.gameCameraTermRead(player) == nil)
       and (state.enabled or not mod.gameCameraReturnWaits(player, clock)) then
      mod.gameCameraPayDebts(player)
    end
    return
  end
  mod.gameCameraPopInScene(player, clock)
  state.gameCameraTerm = mod.gameCameraTermRead(player)
  state.gameCameraWeak = mod.gameCameraWeakTerms[state.gameCameraTerm or ""] == true
  if state.gameCameraTerm ~= nil and not state.gameCameraWeak then
    state.gameCameraBare = false
    state.gameCameraQuietAt = nil
    return
  end
  if state.gameCameraBare == true or state.gameCameraWeak then
    if state.gameCameraToggleAt == nil or clock < state.gameCameraToggleAt then
      if state.gameCameraWeak and (state.gameCameraHeldCount or 0) > 0 then
        state.gameCameraMoveAt = clock
      end
      local from = (state.gameCameraHoldAt or clock) + (state.gameCameraBareMin or mod.gameCameraBareHold)
      if clock < from or (state.gameCameraMoveAt or -1) < from
         or (state.gameCameraWeak and ((clock - state.gameCameraMoveAt) > mod.gameCameraWeakMoveFresh
                                       or not mod.gameCameraVMoves(player))) then
        state.gameCameraQuietAt = nil
        return
      end
      state.gameCameraBareEndAt = clock
    end
  else
    state.gameCameraQuietAt = state.gameCameraQuietAt or clock
    if (clock - state.gameCameraQuietAt) < mod.gameCameraSettle and ap.sceneQuickExit ~= true then
      return
    end
    if ap.sceneQuickExit == true then state.gameCameraAreaSeenAt = clock end
  end
  mod.gameCameraRelease(player)
end

mod.gameCameraRetryHeld = function(player)
  if player == nil or mod.liveSwitchRead(player) ~= "FPP" then return false end
  return mod.gameCameraTermRead(player) ~= nil
end

mod.armHealHeld = function()
  if (state.autoPerspective.sceneLiveTier or 0) == 0 and not mod.gameDrivesCamera() then return false end
  local player = getPlayer()
  return player ~= nil and mod.liveSwitchRead(player) == "FPP"
end

local function autoTppHandleToggle()
  state.playerReadMemo = nil
  local nowClock = state.modClock or 0
  if state.lastToggleAt and (nowClock - state.lastToggleAt) < 0.25 then
    return
  end
  state.lastToggleAt = nowClock
  if autoReadPhotoMode() then
    mod.photoModeRefuse("toggle")
    return
  end
  if mod.outsideBody() then
    safeCallQuiet(function()
      mod.notifyBlockedToggle("Third person is not available in this sequence")
    end)
    return
  end
  if state.autoPerspective.montageLive then
    safeCallQuiet(function()
      mod.notifyBlockedToggle("Third person is not available in this sequence")
    end)
    return
  end
  if state.takeoverFppHandoff then state.autoPerspective.override = "takeover" end
  if (state.gameCameraBare == true and state.gameCameraHold == "yield")
     or (state.gameCameraHold ~= nil and state.gameCameraWeak == true) then
    state.gameCameraToggleAt = math.max(state.frameClock or 0,
      (state.gameCameraHoldAt or 0) + mod.gameCameraBareHold)
    if state.autoPerspective.userWantsTpp ~= true then
      state.autoPerspective.userWantsTpp = true
      safeCallQuiet(function() mod.requestSettingsSave() end)
    end
    return
  end
  if state.scannerFppHeld and state.autoPerspective.override == "none"
     and state.autoPerspective.userWantsTpp then
    mod.scannerHoldRefuse("toggle")
    return
  end
  local autoPerspective = state.autoPerspective
  if autoPerspective.override == "addon" and mod.apiCore and mod.apiCore.overrule() then
    autoPerspective.userWantsTpp = false
    autoPerspective.override = autoActiveOverride()
  end
  autoPerspective.userWantsTpp = not autoPerspective.userWantsTpp
  state.tppUnavailableNotified = nil
  if not autoPerspective.userWantsTpp then
    state.tppUnavailableAt = nil
  end
  safeCallQuiet(function() mod.requestSettingsSave() end)
  local scanPress = autoPerspective.userWantsTpp and not state.enabled
  if scanPress and not __itpShim.interactionActive() then
    local scanPlayer = getPlayer()
    if scanPlayer then
      state.autoPerspective.interactionSlowScanAt = nowClock
      autoPerspective.terminalNearby = autoScanNearbyTerminal(scanPlayer)
      if autoPerspective.terminalNearby and config.autoPerspective.interactionTpp ~= true then
        autoPerspective.raw.interaction = true
        autoPerspective.rawSince.interaction = nowClock - ((config.autoPerspective.interactionEnterDelay or 0.10) + 0.01)
        autoPerspective.latched.interaction = true
        autoPerspective.override = autoActiveOverride()
      end
    end
  end
  if autoPerspective.userWantsTpp and not state.enabled then
    local uiSettled = state.uiReadyAt ~= nil
      and (nowClock - state.uiReadyAt) >= (config.sessionRestoreDelay or 1.0)
    local pending = state.pendingSessionTppRestore
    local pendingAge = (pending and pending.armedAt)
      and (nowClock - pending.armedAt) or 0
    local hardCap = config.sessionRestoreHardCap or 12.0
    if pending and pending.cleanDone and pendingAge >= hardCap then
      state.pendingSessionTppRestore = nil
      state.uiReadyAt = state.uiReadyAt
        or (nowClock - (config.sessionRestoreDelay or 1.0))
    elseif not uiSettled or pending then
      state.pendingSessionTppRestore = pending
        or { wantedTpp = true, cleanDone = not state.sessionGapActive, settle = 0,
             pollTimer = 0, stablePolls = 0, armedAt = nowClock }
      state.pendingSessionTppRestore.armedAt =
        state.pendingSessionTppRestore.armedAt or nowClock
      safeCallQuiet(function() mod.notifyDeferredToggle("loading", true) end)
      return
    end
  end
  if autoPerspective.userWantsTpp and state.scannerFppHeld and autoPerspective.override == "none" then
    mod.scannerHoldRefuse("toggle-wish")
    return
  end
  local applyNow = autoPerspective.override == "none"
  if applyNow then
    state.lastTppApplyDeferred = nil
    applyMode(autoPerspective.userWantsTpp)
    if not (autoPerspective.userWantsTpp and state.lastTppApplyDeferred) then
      mod.notifySwitched(autoPerspective.userWantsTpp)
    end
    if autoPerspective.userWantsTpp and state.lastTppApplyDeferred == "scene" then
      safeCallQuiet(function() mod.notifyDeferredToggle("sceneStart", true) end)
    elseif autoPerspective.userWantsTpp and state.lastTppApplyDeferred == "yield" then
      mod.notifyGameHoldsCamera(true)
    end
    return
  end
  if autoPerspective.override == "scene" and state.gameCameraHold ~= nil and (autoPerspective.sceneLiveTier or 0) == 0 then
    mod.notifyGameHoldsCamera(autoPerspective.userWantsTpp == true)
    return
  end
  local situation = autoPerspective.override
  if situation == "combat" and autoPerspective.animationOnly then
    situation = "animation"
  elseif situation == "takeover" then
    situation = "interaction"
  end
  mod.notifyDeferredToggle(situation, autoPerspective.userWantsTpp)
end

mod.restoreFppModeCut = function(headBack)
  local savedBlend = config.cameraBlendTime
  config.cameraBlendTime = config.autoPerspective.combatBlendTime or 0.01
  pcall(restoreFppMode, true, headBack)
  config.cameraBlendTime = savedBlend
end

mod.photoModeHoldStep = function(delta)
  local transition, cleanup = state.cameraTransition, state.pendingFppCleanup
  if not (transition or cleanup) or not autoReadPhotoMode() then
    state.photoModeHold = nil
    return
  end
  local hold = state.photoModeHold
  if hold == nil or hold.transition ~= transition or hold.cleanup ~= cleanup then
    hold = { transition = transition, elapsed = transition and transition.elapsed, cleanup = cleanup,
             delay = cleanup and cleanup.delay }
    state.photoModeHold = hold
  end
  if transition and type(hold.elapsed) == "number" then
    transition.elapsed = hold.elapsed - ((state.menuHeld and 0) or math.min(delta or 0, 0.05))
  end
  if cleanup and type(hold.delay) == "number" then
    cleanup.delay = hold.delay + (delta or 0)
  end
end

local function updateAutoPerspective(delta)
  local autoPerspective = state.autoPerspective
  autoPerspective.clock = autoPerspective.clock + (delta or 0)
  if state.cameraTransition or state.pendingFppCleanup or state.photoModeHold then
    mod.photoModeHoldStep(delta)
  end
  if state.customAnimsOffHold then
    mod.customAnimsOffTick()
  end

  local fastCombat = state.enabled
    and not (autoPerspective.latched.vehicle or autoPerspective.latched.scene or autoPerspective.latched.combat)
  if fastCombat then
    local player = getPlayer()
    if player then
      local enums = mod.autoPerspectiveEnums
      local combatNow = ((autoReadPsmInt(player, "Combat") == enums.combatInCombat) and config.autoPerspective.alertTpp ~= true)
        or autoReadWeaponDrawn(player)
        or ((autoReadPsmInt(player, "Takedown") or 0) ~= 0)
        or ((autoReadPsmInt(player, "BodyCarrying") or 0) ~= 0)
      if combatNow then
        autoPerspective.photoMode = autoReadPhotoMode()
      end
      if combatNow and not autoPerspective.photoMode then
        autoPerspective.raw.combat = true
        autoPerspective.rawSince.combat = autoPerspective.clock
        autoPerspective.latched.combat = true
        autoPerspective.override = "combat"
        autoPerspective.lastAutoSwitchAt = autoPerspective.clock
        mod.restoreFppModeCut()
        return
      end
    end
  end

  local scannerWasHeld = state.scannerFppHeld or false
  state.scannerFppHeld = false
  if config.autoPerspective.scannerFpp == true then
    local scannerPlayer = getPlayer()
    state.scannerFppHeld = autoReadPsmInt(scannerPlayer, "Vision") == 1
  end
  if state.scannerFppHeld then
    if not state.quickFppEngaged and state.enabled and autoPerspective.userWantsTpp
       and autoPerspective.override == "none" and not state.cameraTransition
       and not autoReadPhotoMode() then
      mod.updateQuickFppHeld("scanner")
    end
  elseif scannerWasHeld then
    mod.updateQuickFppHeld("scanner")
  end

  autoPerspective.pollTimer = autoPerspective.pollTimer + (delta or 0)
  if autoPerspective.pollTimer < (config.autoPerspective.signalPollInterval or 0.10) - 1e-6 then
    return
  end
  autoPerspective.pollStep = math.max(autoPerspective.pollTimer - (autoPerspective.pollCarry or 0), 0)
  autoPerspective.pollTimer = autoPerspective.pollTimer - (config.autoPerspective.signalPollInterval or 0.10)
  if autoPerspective.pollTimer < 0 or autoPerspective.pollTimer >= (config.autoPerspective.signalPollInterval or 0.10) then
    autoPerspective.pollTimer = 0
  end
  autoPerspective.pollCarry = autoPerspective.pollTimer

  local player = getPlayer()
  if not player then
    for _, name in ipairs(mod.autoPriority) do
      state.autoPerspective.raw[name] = false
      state.autoPerspective.latched[name] = false
    end
    autoPerspective.override = "none"
    autoPerspective.animationOnly = false
    autoPerspective.combatLatchHeld = false
    autoPerspective.sceneLiveTier, autoPerspective.sceneGoneSince = 0, nil
    autoPerspective.sceneMirror, autoPerspective.sceneReleased = false, false
    autoPerspective.workspotReleased = nil
    autoPerspective.sceneCameraFirst = false
    autoPerspective.alertReleased = false
    autoPerspective.combatWeaponOnly = false
    autoPerspective.sceneQuickExit = false
    autoPerspective.relicPrevious, autoPerspective.relicEpisode, autoPerspective.relicSince = nil, 0, nil
    autoPerspective.relicLive = false
    autoPerspective.guitarGate, autoPerspective.guitarHeld, autoPerspective.guitarLive = nil, nil, false
    autoPerspective.guitarTierRead, autoPerspective.guitarSitRead = false, false
    autoPerspective.guitarSat, autoPerspective.guitarSitDone = false, false
    autoPerspective.montageGate, autoPerspective.montageRead, autoPerspective.montageLive = nil, false, false
    autoPerspective.montageLowSince, autoPerspective.montagePast = nil, false
    state.mirrorReplicas = nil
    return
  end
  if state.mirrorReplicas ~= nil then
    pcall(mod.mirrorReplicaStep)
  end

  if state.pendingSessionTppRestore then
    return
  end

  autoPerspective.photoMode = autoReadPhotoMode()
  if autoPerspective.photoMode then
    return
  end
  if isPlayerInAnyMenu() then
    return
  end
  pcall(mod.mirrorChoiceStep)

  local okRead, raw = pcall(autoReadSignals, player)
  if not okRead or type(raw) ~= "table" then
    return
  end
  autoUpdateLatches(raw)
  mod.gameCameraPoll(player)

  if not autoPerspective.latched.combat then
    autoPerspective.animationOnly = false
  elseif not autoPerspective.combatLatchHeld then
    autoPerspective.animationOnly = autoPerspective.animationLive and not autoPerspective.combatRealLive
  elseif autoPerspective.combatRealLive then
    autoPerspective.animationOnly = false
  end
  autoPerspective.combatLatchHeld = autoPerspective.latched.combat and true or false

  local newOverride = autoActiveOverride()
  if newOverride ~= autoPerspective.override then
    autoPerspective.override = newOverride
  end

  local desiredTpp = (autoPerspective.override == "none") and autoPerspective.userWantsTpp
    and not state.quickFppEngaged and not state.scannerFppHeld or false
  if desiredTpp == (state.enabled and true or false) then
    return
  end

  if desiredTpp then
    local sceneStands = (autoPerspective.sceneLiveTier or 0) > 0 and not autoPerspective.sceneReleased
    if sceneStands then
      return
    end
    if (autoPerspective.clock - autoPerspective.lastAutoSwitchAt) < (config.autoPerspective.autoSwitchMinInterval or 0.5) then
      return
    end
    if state.tppUnavailableAt
        and ((state.modClock or 0) - state.tppUnavailableAt)
            < (config.tppUnavailableRetrySeconds or 5.0) then
      return
    end
    if state.lastTppRepDeactivateAt and (state.modClock - state.lastTppRepDeactivateAt) < 1.25 then
      return
    end
    autoPerspective.lastAutoSwitchAt = autoPerspective.clock
    applyTppMode()
    return
  end

  if autoPerspective.override == "none" and autoPerspective.userWantsTpp
     and state.scannerFppHeld and not state.quickFppEngaged then
    return
  end

  autoPerspective.lastAutoSwitchAt = autoPerspective.clock
  if autoPerspective.override == "replacer" then
    restoreFppMode(true, false)
  elseif autoPerspective.override == "takeover" then
    restoreFppMode(true, false)
  elseif autoPerspective.override == "vehicle" then
    restoreFppMode(true)
  elseif autoPerspective.override == "scene" then
    if state.gameCameraHold == "yield" or (state.headCameraFirst == true and state.headCameraReadable == true) then
      if state.gameCameraHold == nil then
        mod.gameCameraHoldSet("scene", "scene")
      end
      mod.restoreFppModeCut(true)
    elseif mod.isMirrorCreatorActive() then
      state.sceneForcedRestore = true
      mod.restoreFppModeCut(true)
    else
      state.sceneForcedRestore = true
      mod.restoreFppModeCut(true)
    end
    if state.gameCameraHold == nil and not state.enabled then
      mod.gameCameraHoldSet("scene", "scene")
    end
    state.sceneForcedRestore = nil
  elseif autoPerspective.override == "combat" then
    mod.restoreFppModeCut()
  elseif autoPerspective.override == "addon" then
    if mod.apiCore and mod.apiCore.firstInstant() then
      mod.restoreFppModeCut()
    else
      pcall(restoreFppMode, false)
    end
  elseif autoPerspective.override == "none" then
    if state.quickFppEngaged then
      mod.restoreFppModeCut()
    else
      pcall(restoreFppMode, false)
    end
  else
    if state.lastTppEnterAt and (state.modClock - state.lastTppEnterAt) < 0.75 then
      return
    end
    restoreFppMode(false)
  end
end

local SETTINGS_FILE = "settings.lua"

local function settingsText(withSession)
  local out = {}
  local sessionAt = nil
  local function line(text) out[#out + 1] = text end
  local function b(v) return v and "true" or "false" end
  local function n(v, digits) return string.format("%." .. tostring(digits or 2) .. "f", v or 0) end
  local function q(v) return string.format("%q", tostring(v or "")) end
  line("-- Immersive Third Person - settings. Edit while the game is closed; delete this file to reset everything.")
  line("return {")
  line("  -- keys (the native settings tab)")
  line("  nativeToggleKey = " .. q(config.nativeToggleKey) .. ",")
  line("  nativeFreelookKey = " .. q(config.nativeFreelookKey) .. ",")
  line("  nativeQuickFppKey = " .. q(config.nativeQuickFppKey) .. ",")
  line("  nativeShoulderKey = " .. q(config.nativeShoulderKey) .. ",")
  line("  nativeFrontKey = " .. q(config.nativeFrontKey) .. ",")
  line("  nativeProfileNextKey = " .. q(config.nativeProfileNextKey) .. ",")
  line("  nativeProfilePrevKey = " .. q(config.nativeProfilePrevKey) .. ",")
  line("  -- the camera: tppCamera, fov and orbitAngle are the active profile's, for reference (edit it under cameraProfiles below; it is applied over them on load); invertX, invertY and spatialAudio apply as written")
  line("  tppCamera = { x = " .. n(mod.profileBlendChosen("x"), 4) .. ", y = " .. n(mod.profileBlendChosen("y"), 4)
    .. ", z = " .. n(mod.profileBlendChosen("z"), 4) .. " },")
  line("  fov = " .. tostring(math.floor((mod.profileBlendChosen("fov") or 60) + 0.5)) .. ",")
  line("  orbitAngle = " .. n(mod.profileBlendChosen("shoulder"), 1) .. ",")
  line("  invertX = " .. b(config.camera.invertX) .. ",")
  line("  invertY = " .. b(config.camera.invertY) .. ",")
  line("  spatialAudio = " .. b(config.camera.spatialAudio) .. ",")
  line("  -- animations")
  line("  customAnimations = " .. b(config.customAnimations ~= false) .. ",")
  line("  itemPickupAnim = " .. b(config.itemPickupAnim ~= false) .. ",")
  line("  idleBreakAnim = " .. b(config.idleBreakAnim ~= false) .. ",")
  line("  idleBreakTalk = " .. b(config.idleBreakTalk == true) .. ",")
  line("  sprintStopAnim = " .. b(config.sprintStopAnim ~= false) .. ",")
  line("  dashAirHold = " .. b(config.dashAirHold == true) .. ",")
  line("  sprintAutoVault = " .. b(config.sprintAutoVault == true) .. ",")
  line("  -- character")
  line("  headLook = " .. b(config.headLook) .. ",")
  line("  headToNpc = " .. b(config.headToNpc == true) .. ",")
  line("  idleOrbit = " .. b(config.idleOrbit) .. ",")
  line("  holocallEyes = " .. b(config.holocallEyes == true) .. ",")
  line("  holocallEyesColor = " .. q(mod.holocallEyesColourOf(config.holocallEyesColor)) .. ",")
  line("  -- the perspective switch")
  line("  switchAnimation = " .. b(config.switchAnimation) .. ",")
  line("  rememberPerspective = " .. b(config.rememberPerspective ~= false) .. ",")
  line("  lastPerspectiveTpp = " .. b(state.autoPerspective and state.autoPerspective.userWantsTpp) .. ",")
  if withSession and state.lastSexFemale ~= nil then
    line("  lastPlayerFemale = " .. b(state.lastSexFemale) .. ",")
    sessionAt = #out
  end
  line("  -- camera motion")
  line("  cameraMotion = { enabled = " .. b(config.cameraMotion.enabled) .. ", motionStrength = " .. n(config.cameraMotion.motionStrength or 1.0)
    .. ", dynamicDistance = " .. b(config.cameraMotion.dynamicDistance) .. ", cinematicMotion = " .. b(config.cameraMotion.cinematicMotion)
    .. ", advanced = " .. b(config.cameraMotion.advanced)
    .. ", idleSway = " .. n(config.cameraMotion.idleSway or 2.0) .. ", walkBob = " .. n(config.cameraMotion.walkBob or 1.0)
    .. ", jogBob = " .. n(config.cameraMotion.jogBob or 1.0) .. ", walkShake = " .. n(config.cameraMotion.walkShake or 0.25)
    .. ", jogShake = " .. n(config.cameraMotion.jogShake or 0.50) .. ", sprintShake = " .. n(config.cameraMotion.sprintShake or 1.5)
    .. ", accelTilt = " .. n(config.cameraMotion.accelTilt or 2.0) .. ", landingShake = " .. n(config.cameraMotion.landingShake or 1.0)
    .. ", slideTilt = " .. n(config.cameraMotion.slideTilt or 20.0) .. ", walkPull = " .. n(config.cameraMotion.walkPull or 0.25)
    .. ", jogPull = " .. n(config.cameraMotion.jogPull or 0.50) .. ", sprintPull = " .. n(config.cameraMotion.sprintPull or 0.75) .. " },")
  line("  -- the automatic perspective")
  local autoParts = { "lootAssist = " .. b(config.autoPerspective.lootAssist), "scannerFpp = " .. b(config.autoPerspective.scannerFpp),
    "sceneTpp = " .. b(config.autoPerspective.sceneTpp == true),
    "sceneTppScope = " .. string.format("%d", (config.autoPerspective.sceneTppScope == 2) and 2 or 1),
    "interactionTpp = " .. b(config.autoPerspective.interactionTpp == true),
    "elevatorTpp = " .. b(config.autoPerspective.elevatorTpp == true),
    "alertTpp = " .. b(config.autoPerspective.alertTpp == true) }
  line("  autoPerspective = { " .. table.concat(autoParts, ", ") .. " },")
  line("  -- notifications")
  line("  notify = { switchConfirm = " .. b(config.notify.switchConfirm) .. ", cameraBlocked = " .. b(config.notify.cameraBlocked)
    .. ", faults = " .. b(config.notify.faults) .. ", profileSwitch = " .. b(config.notify.profileSwitch ~= false) .. " },")
  line("  -- api")
  line("  apiAccess = " .. b(config.apiAccess == true) .. ",")
  local blockParts = {}
  for _, rule in ipairs(config.apiBlocks or {}) do blockParts[#blockParts + 1] = q(rule) end
  line("  apiBlocks = { " .. table.concat(blockParts, ", ") .. " },")
  line("  -- movement, interaction and ground level")
  local tuningParts = { "turnToCameraOnMove = " .. b(config.camera.turnToCameraOnMove),
    "turnToCameraTurnSeconds = " .. n(config.camera.turnToCameraTurnSeconds or 0.30),
    "turnInPlace = " .. b(config.camera.turnInPlace),
    "move360 = " .. b(config.camera.move360),
    "groundLevelEnabled = " .. b(config.camera.groundLevelEnabled),
    "groundLevelMm = " .. string.format("%d", math.floor((config.camera.groundLevelMm or 0) + 0.5)),
    "stopFacing = " .. b(config.camera.stopFacing),
    "pickupRange = " .. n(config.camera.pickupRange or 1.0) }
  line("  tuning = { " .. table.concat(tuningParts, ", ") .. " },")
  line("  defaultsRev = 5,")
  line("  -- the five camera profiles")
  line((mod.profilesSerialize():gsub("\n$", "")))
  line("  -- the three motion profiles")
  line((mod.motionProfilesSerialize():gsub("\n$", "")))
  line("  -- the body sliders")
  line((mod.bodySlidersSerialize():gsub("\n$", "")))
  line("}")
  local text = table.concat(out, "\n") .. "\n"
  if sessionAt == nil then
    return text, text
  end
  table.remove(out, sessionAt)
  return text, table.concat(out, "\n") .. "\n"
end

local function saveSettings()
  local opened = false
  local ok = safeCallQuiet(function()
    local text, userText = settingsText(true)
    if mod.apiCore then mod.apiCore.noteSettings(userText) end
    if state.settingsTextWritten == text then
      return
    end
    local f = io.open(SETTINGS_FILE, "w")
    if not f then
      error("settings file not writable")
    end
    opened = true
    local okW, errW = f:write(text)
    local okC, errC = f:close()
    if (okW == nil and errW ~= nil) or (okC == nil and errC ~= nil) then
      error("settings file write failed")
    end
    state.settingsTextWritten = text
  end)
  if not ok and not state.settingsSaveFailedNotified then
    state.settingsSaveFailedNotified = true
    mod.parkFaultNotice(opened
      and "Immersive Third Person: settings could not be written completely; they are saved again on the next change"
      or "Immersive Third Person: settings could not be saved (the mod folder is not writable, or the settings could not be written out); the previous settings file is kept")
  end
end

mod.requestSettingsSave = saveSettings

local function setAsideSettingsFile(why)
  local text = nil
  safeCallQuiet(function()
    local bad = io.open(SETTINGS_FILE, "r")
    if bad then
      text = bad:read("*a")
      bad:close()
      local backup = io.open(SETTINGS_FILE .. ".bak", "w")
      if backup then
        backup:write(text or "")
        backup:close()
      end
    end
  end)
  if text == nil then
    return false
  end
  mod.parkFaultNotice("Immersive Third Person: the settings file could not be read; it was set aside as settings.lua.bak and the defaults apply")
  return true
end

local function loadSettings()
  safeCallQuiet(function()
    local chunk, loadErr = loadfile(SETTINGS_FILE)
    if not chunk then
      setAsideSettingsFile("syntax: " .. tostring(loadErr))
      return
    end
    local ok, saved = pcall(chunk)
    if not ok or type(saved) ~= "table" then
      setAsideSettingsFile("runtime: " .. (ok and ("returned " .. type(saved)) or tostring(saved)))
      return
    end
    mod.settingsApply(saved)
  end)
end

mod.settingsApply = function(saved)
  do
    if type(saved.tppCamera) == "table" then
      config.tppCamera.x = finiteNumber(saved.tppCamera.x, config.tppCamera.x)
      config.tppCamera.y = finiteNumber(saved.tppCamera.y, config.tppCamera.y)
      config.tppCamera.z = finiteNumber(saved.tppCamera.z, config.tppCamera.z)
    end
    config.fov = finiteNumber(saved.fov, config.fov)
    config.orbitAngle = finiteNumber(saved.orbitAngle, config.orbitAngle)
    if saved.idleOrbit ~= nil then
      config.idleOrbit = saved.idleOrbit and true or false
    end
    local function normaliseKey(raw)
      local parts = {}
      for part in tostring(raw or ""):gmatch("[^+]+") do
        local p = part
        if p ~= "Disabled" and p ~= "IK_None" and p ~= "" then
          if p:sub(1, 3) ~= "IK_" then p = "IK_" .. p end
          parts[#parts + 1] = p
        end
        if #parts == 2 then break end
      end
      return table.concat(parts, "+")
    end
    if type(saved.nativeToggleKey) == "string" then
      config.nativeToggleKey = normaliseKey(saved.nativeToggleKey)
    end
    if type(saved.nativeFreelookKey) == "string" then
      config.nativeFreelookKey = normaliseKey(saved.nativeFreelookKey)
    end
    if type(saved.nativeQuickFppKey) == "string" then
      config.nativeQuickFppKey = normaliseKey(saved.nativeQuickFppKey)
    end
    if type(saved.nativeShoulderKey) == "string" then
      config.nativeShoulderKey = normaliseKey(saved.nativeShoulderKey)
    end
    if type(saved.nativeFrontKey) == "string" then
      config.nativeFrontKey = normaliseKey(saved.nativeFrontKey)
    end
    if type(saved.nativeProfileNextKey) == "string" then
      config.nativeProfileNextKey = normaliseKey(saved.nativeProfileNextKey)
    end
    if type(saved.nativeProfilePrevKey) == "string" then
      config.nativeProfilePrevKey = normaliseKey(saved.nativeProfilePrevKey)
    end
    if saved.invertX ~= nil then
      config.camera.invertX = saved.invertX and true or false
    end
    if saved.invertY ~= nil then
      config.camera.invertY = saved.invertY and true or false
    end
    config.camera.spatialAudio = saved.spatialAudio == true
    local savedMotion = type(saved.cameraMotion) == "table" and saved.cameraMotion or nil
    if savedMotion then
      config.cameraMotion.motionStrength = clamp(
        finiteNumber(savedMotion.motionStrength, config.cameraMotion.motionStrength), 0, 5.0)
      for _, key in ipairs({ "enabled", "dynamicDistance", "cinematicMotion", "advanced" }) do
        if savedMotion[key] ~= nil then
          config.cameraMotion[key] = savedMotion[key] and true or false
        end
      end
      for key in pairs(mod.motionScalars) do
        if savedMotion[key] ~= nil then
          local lowest, highest = mod.motionScalarRange(key)
          config.cameraMotion[key] = clamp(finiteNumber(savedMotion[key], config.cameraMotion[key]), lowest, highest)
        end
      end
      if (tonumber(saved.defaultsRev) or 1) < 4 and mod.motionDefaultsStale(savedMotion) then
        mod.motionDefaultsAdopt(config.cameraMotion)
      end
    end
    if type(saved.autoPerspective) == "table" then
      local autoKeys = { "lootAssist", "scannerFpp", "sceneTpp", "interactionTpp", "elevatorTpp", "alertTpp" }
      for _, key in ipairs(autoKeys) do
        if saved.autoPerspective[key] ~= nil then
          config.autoPerspective[key] = saved.autoPerspective[key] and true or false
        end
      end
      if saved.autoPerspective.sceneTppScope ~= nil then
        config.autoPerspective.sceneTppScope = clamp(math.floor(finiteNumber(saved.autoPerspective.sceneTppScope, 1) + 0.5), 1, 2)
      end
    end
    if saved.headLook ~= nil then
      config.headLook = saved.headLook and true or false
    end
    config.headToNpc = saved.headToNpc == true
    config.apiAccess = saved.apiAccess == true
    config.apiBlocks = mod.apiBlocksRead(saved.apiBlocks)
    config.holocallEyes = saved.holocallEyes == true
    if saved.holocallEyesColor ~= nil then
      config.holocallEyesColor = mod.holocallEyesColourOf(saved.holocallEyesColor)
    end
    if saved.switchAnimation ~= nil then
      config.switchAnimation = saved.switchAnimation and true or false
    end
    if saved.rememberPerspective ~= nil then
      config.rememberPerspective = saved.rememberPerspective and true or false
    end
    if saved.customAnimations ~= nil then
      mod.setCustomAnimations(saved.customAnimations, "settings load")
    end
    if saved.itemPickupAnim ~= nil then
      config.itemPickupAnim = saved.itemPickupAnim and true or false
    end
    if saved.idleBreakAnim ~= nil then
      config.idleBreakAnim = saved.idleBreakAnim and true or false
    end
    if saved.idleBreakTalk ~= nil then
      config.idleBreakTalk = saved.idleBreakTalk and true or false
    end
    if saved.sprintStopAnim ~= nil then
      config.sprintStopAnim = saved.sprintStopAnim and true or false
    end
    if saved.dashAirHold ~= nil then
      config.dashAirHold = saved.dashAirHold and true or false
    end
    if (tonumber(saved.defaultsRev) or 1) < 3 and config.dashAirHold == true then
      config.dashAirHold = false
    end
    if saved.sprintAutoVault ~= nil then
      config.sprintAutoVault = saved.sprintAutoVault and true or false
    end
    if config.rememberPerspective ~= false and saved.lastPerspectiveTpp then
      state.autoPerspective.userWantsTpp = true
    end
    if type(saved.lastPlayerFemale) == "boolean" then
      state.lastSexFemale = saved.lastPlayerFemale
    end
    if type(saved.notify) == "table" then
      for _, key in ipairs({ "switchConfirm", "cameraBlocked", "faults", "profileSwitch" }) do
        if saved.notify[key] ~= nil then
          config.notify[key] = saved.notify[key] and true or false
        end
      end
    end
    if type(saved.tuning) == "table" then
      config.camera.turnToCameraTurnSeconds = clamp(
        finiteNumber(saved.tuning.turnToCameraTurnSeconds, config.camera.turnToCameraTurnSeconds), 0.05, 2.0)
      if (tonumber(saved.defaultsRev) or 1) < 2
          and math.abs((config.camera.turnToCameraTurnSeconds or 0.30) - 0.75) < 0.005 then
        config.camera.turnToCameraTurnSeconds = 0.50
      end
      if (tonumber(saved.defaultsRev) or 1) < 5
          and math.abs((config.camera.turnToCameraTurnSeconds or 0.30) - 0.50) < 0.005 then
        config.camera.turnToCameraTurnSeconds = 0.30
      end
      if saved.tuning.turnToCameraOnMove ~= nil then
        config.camera.turnToCameraOnMove = saved.tuning.turnToCameraOnMove and true or false
      end
      if saved.tuning.turnInPlace ~= nil then
        config.camera.turnInPlace = saved.tuning.turnInPlace and true or false
      end
      if saved.tuning.move360 ~= nil then
        config.camera.move360 = saved.tuning.move360 and true or false
      end
      if saved.tuning.pickupRange ~= nil then
        config.camera.pickupRange = clamp(finiteNumber(saved.tuning.pickupRange, 1.0), 1.0, 4.0)
      end
      if saved.tuning.groundLevelMm ~= nil then
        config.camera.groundLevelMm = clamp(math.floor(finiteNumber(saved.tuning.groundLevelMm, 0) + 0.5), -300, 300)
      end
      if saved.tuning.groundLevelEnabled ~= nil then
        config.camera.groundLevelEnabled = saved.tuning.groundLevelEnabled and true or false
      end
      if saved.tuning.stopFacing ~= nil then config.camera.stopFacing = saved.tuning.stopFacing and true or false end
    end
    if type(saved.cameraProfiles) == "table" then
      config.cameraProfiles.hotkeyCount =
        math.max(2, math.min(5, math.floor(finiteNumber(saved.cameraProfiles.hotkeyCount, 5))))
    end
    if type(saved.cameraProfiles) == "table" and type(saved.cameraProfiles.profiles) == "table" then
      local cp = config.cameraProfiles
      for i = 1, 5 do
        local src = saved.cameraProfiles.profiles[i]
        if type(src) == "table" then
          for _, k in ipairs({ "x", "y", "z", "fov", "shoulder", "vertical", "sens", "speed" }) do
            if src[k] ~= nil then cp.profiles[i][k] = finiteNumber(src[k], cp.profiles[i][k]) end
          end
        end
      end
      cp.active = math.max(1, math.min(5, math.floor(finiteNumber(saved.cameraProfiles.active, 1))))
      mod.profileApply(cp.profiles[cp.active])
    else
      mod.profileCapture(config.cameraProfiles.profiles[1])
      config.cameraProfiles.active = 1
    end
    local savedMotionProfiles = type(saved.motionProfiles) == "table" and saved.motionProfiles or nil
    if savedMotionProfiles and type(savedMotionProfiles.profiles) == "table" then
      local mp = config.motionProfiles
      for i = 1, 3 do
        local src = savedMotionProfiles.profiles[i]
        if type(src) == "table" then
          mod.motionProfileFill(mp.profiles[i], src)
          if (tonumber(saved.defaultsRev) or 1) < 4 and mod.motionDefaultsStale(src) then
            mod.motionDefaultsAdopt(mp.profiles[i])
          end
        end
      end
      mp.active = math.max(1, math.min(3, math.floor(finiteNumber(savedMotionProfiles.active, 1))))
      mod.motionProfileApply(mp.profiles[mp.active])
    else
      mod.motionProfileCapture(config.motionProfiles.profiles[1])
      config.motionProfiles.active = 1
    end
    if type(saved.bodySliders) == "table" then
      config.bodySliders.enabled = saved.bodySliders.enabled == true
      config.bodySliders.editGender = (saved.bodySliders.editGender == "Female") and "Female" or "Male"
      for _, key in ipairs({ "male", "female" }) do
        local savedSet = saved.bodySliders[key]
        if type(savedSet) == "table" then
          for _, slider in ipairs(mod.bodySliderRoster) do
            config.bodySliders[key][slider.key] = mod.bodySliderValue(slider, savedSet[slider.key])
          end
        end
      end
    end
    mod.apiBlocksPush()
    if not mod.cameraOffsetVerifiable(config.tppCamera) then
      mod.parkFaultNotice("Immersive Third Person: the camera distance and height in the settings file are too small for third person - raise Distance or Height in the mod's settings")
    end
  end
end

mod.BACKUP_INDEX = "backups.lua"

mod.backupAvailable = function()
  return io ~= nil and io.open ~= nil and loadfile ~= nil
end

mod.backupSlug = function(name)
  local slug = string.lower(tostring(name or ""))
  slug = string.gsub(slug, "[^%w]+", "_")
  slug = string.gsub(string.gsub(slug, "^_+", ""), "_+$", "")
  if slug == "" then slug = "backup" end
  return string.sub(slug, 1, 32)
end

mod.backupStamp = function()
  local stamp = nil
  safeCallQuiet(function() stamp = os.date("%Y%m%d_%H%M%S") end)
  if type(stamp) == "string" and stamp ~= "" then return stamp end
  return string.format("%010d", math.floor((state.modClock or 0) * 1000))
end

mod.backupDateText = function()
  local text = nil
  safeCallQuiet(function() text = os.date("%Y-%m-%d %H:%M") end)
  if type(text) == "string" then return text end
  return ""
end

mod.backupFileExists = function(file)
  local found = false
  safeCallQuiet(function()
    local f = io.open(file, "r")
    if f then
      found = true
      f:close()
    end
  end)
  return found
end

mod.backupLoadTable = function(file)
  local out = nil
  safeCallQuiet(function()
    local chunk = loadfile(file)
    if chunk then
      local value = chunk()
      if type(value) == "table" then out = value end
    end
  end)
  return out
end

mod.backupWriteText = function(file, text)
  local written = false
  safeCallQuiet(function()
    local f = io.open(file, "w")
    if not f then return end
    local okW, errW = f:write(text)
    local okC, errC = f:close()
    written = not ((okW == nil and errW ~= nil) or (okC == nil and errC ~= nil))
  end)
  return written
end

mod.backupIndexRead = function()
  local rows = mod.backupLoadTable(mod.BACKUP_INDEX)
  if not rows then return {} end
  local out = {}
  for _, row in ipairs(rows) do
    if type(row) == "table" and type(row.file) == "string" and row.file ~= "" then
      out[#out + 1] = { file = row.file, name = tostring(row.name or ""), date = tostring(row.date or "") }
    end
  end
  return out
end

mod.backupIndexWrite = function(rows)
  local out = { "-- Immersive Third Person - the backups index. One row per backup file in this folder.", "return {" }
  for _, row in ipairs(rows) do
    out[#out + 1] = string.format("  { file = %q, name = %q, date = %q },", row.file, row.name, row.date)
  end
  out[#out + 1] = "}"
  return mod.backupWriteText(mod.BACKUP_INDEX, table.concat(out, "\n") .. "\n")
end

mod.backupList = function(refresh)
  if refresh or state.backupRows == nil then
    local rows, kept, dropped = mod.backupIndexRead(), {}, false
    for _, row in ipairs(rows) do
      if mod.backupFileExists(row.file) then
        kept[#kept + 1] = row
      else
        dropped = true
      end
    end
    if dropped then mod.backupIndexWrite(kept) end
    state.backupRows = kept
  end
  return state.backupRows
end

mod.backupCreate = function(name, source)
  if not mod.backupAvailable() then return false end
  local shown = string.gsub(string.gsub(tostring(name or ""), "^%s+", ""), "%s+$", "")
  if shown == "" then shown = "Backup" end
  shown = string.sub(shown, 1, 48)
  local date = mod.backupDateText()
  local file = "backup_" .. mod.backupStamp() .. "_" .. mod.backupSlug(shown) .. ".lua"
  local header = "-- Immersive Third Person - a settings backup: " .. string.gsub(shown, "[\r\n]", " ") .. " (" .. date .. ")\n"
  if not mod.backupWriteText(file, header .. settingsText()) then
    return false
  end
  local rows = mod.backupList(true)
  rows[#rows + 1] = { file = file, name = shown, date = date }
  mod.backupIndexWrite(rows)
  state.backupRows = rows
  return true
end

mod.settingsSnapshot = function()
  return {
    itemPickupAnim = config.itemPickupAnim ~= false, idleBreakAnim = config.idleBreakAnim ~= false, idleBreakTalk = config.idleBreakTalk == true,
    sprintStopAnim = config.sprintStopAnim ~= false, dashAirHold = config.dashAirHold == true, sprintAutoVault = config.sprintAutoVault == true,
    holocallEyes = config.holocallEyes == true, holocallEyesColor = config.holocallEyesColor,
    bodySlidersEnabled = config.bodySliders.enabled == true,
  }
end

mod.settingsRelive = function(before, source)
  local now = mod.settingsSnapshot()
  local function through(key, put, setter)
    if now[key] ~= before[key] then
      put(before[key])
      setter(now[key])
    end
  end
  through("itemPickupAnim", function(v) config.itemPickupAnim = v end, function(v) mod.setItemPickupAnim(v, source) end)
  through("idleBreakAnim", function(v) config.idleBreakAnim = v end, function(v) mod.setIdleBreakAnim(v, source) end)
  through("idleBreakTalk", function(v) config.idleBreakTalk = v end, function(v) mod.setIdleBreakTalk(v, source) end)
  through("sprintStopAnim", function(v) config.sprintStopAnim = v end, function(v) mod.setSprintStopAnim(v, source) end)
  through("dashAirHold", function(v) config.dashAirHold = v end, function(v) mod.setDashAirHold(v, source) end)
  through("sprintAutoVault", function(v) config.sprintAutoVault = v end, function(v) mod.setSprintAutoVault(v, source) end)
  through("holocallEyes", function(v) config.holocallEyes = v end, function(v) mod.setHolocallEyes(v) end)
  through("holocallEyesColor", function(v) config.holocallEyesColor = v end, function(v) mod.setHolocallEyesColor(v) end)
  through("bodySlidersEnabled", function(v) config.bodySliders.enabled = v end, function(v) mod.bodySlidersSetEnabled(v) end)
  mod.apiBlocksPush()
  mod.headLookConversation(config.headToNpc == true)
  state.profileBlend = nil
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  if nativeSettings and nativeSettings.setOption and O then
    for _, row in ipairs({ { "toggleKey", config.nativeToggleKey }, { "freelookKey", config.nativeFreelookKey },
        { "quickFppKey", config.nativeQuickFppKey }, { "shoulderKey", config.nativeShoulderKey }, { "frontKey", config.nativeFrontKey },
        { "profileNextKey", config.nativeProfileNextKey }, { "profilePrevKey", config.nativeProfilePrevKey } }) do
      if O[row[1]] then
        local value = tostring(row[2] or "")
        mod.nativeSettingsSuppress = true
        pcall(nativeSettings.setOption, O[row[1]], (value ~= "" and value) or "IK_None")
        mod.nativeSettingsSuppress = false
      end
    end
    pcall(mod.nativeSettingsRefreshKeyText)
  end
  state.nativeSettingsGroupsDirty = true
  mod.nativeSettingsPushAll()
  mod.nativeSettingsMarkDirty()
end

mod.backupRestore = function(row, source)
  if not mod.backupAvailable() or type(row) ~= "table" then return false end
  local saved = mod.backupLoadTable(row.file)
  if not saved then return false end
  saved.lastPerspectiveTpp = nil
  saved.lastPlayerFemale = nil
  local before = mod.settingsSnapshot()
  local okApply = safeCallQuiet(function() mod.settingsApply(saved) end)
  if not okApply then return false end
  mod.settingsRelive(before, source or "backup")
  mod.requestSettingsSave()
  return true
end

mod.backupDelete = function(row, source)
  if type(row) ~= "table" then return false end
  local removed = false
  if os ~= nil and os.remove ~= nil then
    safeCallQuiet(function() removed = os.remove(row.file) ~= nil end)
  end
  local rows, kept = mod.backupList(true), {}
  for _, r in ipairs(rows) do
    if r.file ~= row.file then kept[#kept + 1] = r end
  end
  mod.backupIndexWrite(kept)
  state.backupRows = kept
  return removed
end

mod.setCustomAnimations = function(value, source)
  local enable = value and true or false
  local changed = enable ~= (config.customAnimations ~= false)
  if not enable and config.customAnimations ~= false then
    local player = getPlayer()
    if state.enabled then
      local now = state.modClock or 0
      state.customAnimsOffHold = { epoch = state.switchEpoch, seen = now, movedFor = 0,
        male = player ~= nil and isMalePlayer(player),
        busyLeft = math.max(math.max(state.pickupGestureUntil or 0, state.pickupPulseUntil or 0,
          state.consumableIdleUntil or 0, state.consumableGateUntil or 0) - now, 0) }
    end
    mod.dropTppPickupPulse(player, "custom animations disabled (master switch)", true)
    mod.dropTppConsumableGate(player, "custom animations disabled (master switch)")
    mod.dashAirReleaseStandDown(player)
    mod.vaultSprintStandDown(player)
  end
  config.customAnimations = enable
  if state.enabled then
    mod.setTppIdleBreakGate(getPlayer())
  end
  if changed and state.enabled then
    if enable then
      state.customAnimsOffHold = nil
      setTppCustomAnims(getPlayer(), true, source, false, true)
    else
      mod.customAnimsOffTick()
    end
  end
  if not enable and state.enabled then
    mod.setTppSprintStop(getPlayer(), true)
  end
end

mod.customAnimsOffMove = 0.25
mod.customAnimsOffTick = function()
  local hold = state.customAnimsOffHold
  if not hold then
    return
  end
  if not state.enabled or hold.epoch ~= state.switchEpoch or config.customAnimations ~= false then
    state.customAnimsOffHold = nil
    return
  end
  local now = state.modClock or 0
  local step = math.max(now - (hold.seen or now), 0)
  hold.seen = now
  if isPlayerInAnyMenu() or state.autoPerspective.photoMode then
    return
  end
  hold.busyLeft = math.max((hold.busyLeft or 0) - step, 0)
  hold.movedFor = state.movementActive and ((hold.movedFor or 0) + step) or 0
  if hold.busyLeft <= 0 and (not hold.male or hold.movedFor >= mod.customAnimsOffMove) then
    state.customAnimsOffHold = nil
    setTppCustomAnims(getPlayer(), false, "custom animations disabled (no mod-only state can be running)")
  end
end

mod.setItemPickupAnim = function(value, source)
  local enable = value and true or false
  if not enable and config.itemPickupAnim and state.enabled then
    mod.dropTppPickupPulse(getPlayer(), "item pickup disabled (kill switch)", true)
  end
  state.pickupPulseUntil = nil
  state.pickupGestureUntil = nil
  state.pickupGestureAwaitStop = false
  state.pickupPulseGround = nil
  config.itemPickupAnim = enable
end

mod.setTppIdleBreakGate = function(player)
  if not player then
    return false
  end
  local male = isMalePlayer(player)
  local value = (config.idleBreakAnim ~= false and (not male or config.customAnimations ~= false)
    and not (config.idleBreakTalk == true and state.idleBreakTalkLive == true)) and 1.0 or 0.0
  local ok = mod.graphFloat(player, "tpp_idle_break_gate", value)
  mod.graphFloat(player, "tpp_idle_break_set", male and 1.0 or 0.0)
  return ok
end

mod.setIdleBreakAnim = function(value, source)
  local enable = value and true or false
  if enable == (config.idleBreakAnim ~= false) then return end
  config.idleBreakAnim = enable
  state.nativeSettingsGroupsDirty = true
  if state.enabled then
    mod.setTppIdleBreakGate(getPlayer())
  end
end

mod.setIdleBreakTalk = function(value, source)
  local enable = value and true or false
  if enable == (config.idleBreakTalk == true) then return end
  config.idleBreakTalk = enable
  if not enable then state.idleBreakTalkLive = false end
  if state.enabled then
    mod.headLookWatch(enable and config.idleBreakAnim ~= false)
    mod.setTppIdleBreakGate(getPlayer())
  end
end

mod.setSprintStopAnim = function(value, source)
  local enable = value and true or false
  if enable == (config.sprintStopAnim ~= false) then return end
  config.sprintStopAnim = enable
  if state.enabled then
    mod.setTppSprintStop(getPlayer(), false)
  end
end

mod.setDashAirHold = function(value, source)
  local enable = value and true or false
  if enable == (config.dashAirHold == true) then return end
  config.dashAirHold = enable
  if enable then
    mod.dashAirReleaseStandDown(getPlayer())
  end
end

mod.setSprintAutoVault = function(value, source)
  local enable = value and true or false
  if enable == (config.sprintAutoVault == true) then return end
  config.sprintAutoVault = enable
  if not enable and not state.vaultSprintOurs then
    mod.vaultSprintStandDown(getPlayer())
  end
end

mod.setHolocallEyes = function(value)
  local on = value == true
  if on == (config.holocallEyes == true) then return false end
  config.holocallEyes = on
  state.nativeSettingsGroupsDirty = true
  return true
end

local TEXT = {
  bindToggle = { "Switch perspective", "Switch between first and third person." },
  photoModeLocked = { "PERSPECTIVE SWITCH DISABLED IN PHOTO MODE" },
  scannerHoldLocked = { "Third person returns when the scanner closes" },
  bindFreeLook = { "Hold free look (360 camera)", "Hold to look around without turning V." },
  bindQuickFpp = { "Hold first person (quick look)", "Hold for first person; release to return." },
  bindShoulder = { "Hold shoulder zoom", "Hold for an over-the-shoulder view; release to return." },
  bindFront = { "Hold front view", "Hold to view V from the front; release to return." },
  bindProfileNext = { "Next camera profile", "The next camera profile in the hotkey loadout." },
  bindProfilePrev = { "Previous camera profile", "The previous camera profile in the hotkey loadout." },
  keyNote = "Press a key or a controller button. For a two-key combo, hold the first and press the second. Backspace or Delete clears the binding.",
  profile = { "Active profile", "Each profile keeps its own camera settings. Switching saves the current camera into the profile you leave." },
  hotkeyCount = { "Hotkey loadout", "How many profiles the next and previous keys cycle through, counted from profile 1." },
  distance = { "Distance", "Distance behind V." },
  height = { "Height", "Height above V." },
  groundLevelEnabled = { "Enable ground level", "Shifts V up or down from the ground by the amount set below." },
  groundLevel = { "Ground level", "Vertical shift from the ground, in millimetres. 0 is the game's own height." },
  side = { "Side offset", "Shifts the camera toward either shoulder." },
  fov = { "Field of view", "Field of view. Higher shows more." },
  shoulderAngle = { "Shoulder angle", "Swings the camera around V toward one shoulder." },
  headAngle = { "Head angle", "Tilts the camera up or down." },
  turnOnMove = { "Turn body to camera on move", "V turns to face the camera direction when you start moving." },
  turnDuration = { "Turn duration", "How long V takes to turn to face the camera. Higher is smoother, lower is snappier. With 360-degree movement on, it sets how quickly V turns to the direction you move." },
  turnInPlace = { "Turn in place", "V turns toward the camera direction from the first step instead of walking an arc." },
  stopFacing = { "Stop facing the way V moved", "V keeps facing the direction of travel when stopping, instead of turning back to the camera line." },
  sprintAutoVault = { "Auto vault while sprinting", "V vaults or climbs obstacles in the way while sprinting, without the jump key." },
  move360 = { "360-degree movement", "V faces and runs the direction you push, all the way round. The camera stays where you leave it. Turn duration sets how fast V turns; the other turning rows are set aside." },
  pickupRange = { "Pickup range", "How far from the crosshair a container or body still shows its prompt. 1 is the game's own." },
  sensitivity = { "Camera sensitivity", "Mouse and controller look speed." },
  invertX = { "Invert camera X axis", "Reverses horizontal camera movement." },
  invertY = { "Invert camera Y axis", "Reverses vertical camera movement." },
  spatialAudio = { "Spatial audio", "Sounds pan with the camera direction instead of with V's heading." },
  customAnims = { "Custom animations", "Plays the mod's animations. Off plays the game's own." },
  pickupAnim = { "Pickup animation", "V plays a pickup gesture when taking loot." },
  idleBreak = { "Idle break animation", "V plays an idle fidget after standing still for a while." },
  idleBreakTalk = { "Pause idle breaks in conversations", "No idle fidget while V talks to an NPC." },
  sprintStop = { "Sprint stop animation", "A sprint stop plays when V stops sprinting, instead of the jog's stop." },
  dashAirHold = { "Air dash hold", "V holds the end of an air dash until landing." },
  headLook = { "Head follows camera", "V looks toward the camera while standing still." },
  headToNpc = { "Look at conversation partner", "V looks at the conversation partner in front of V instead of at the camera." },
  holocallEyes = { "Eyes glow on holocalls", "V's eyes glow on holocalls, with one of the game's own eye-glow effects." },
  holocallEyesColor = { "Eye glow colour", "The glow colour." },
  idleOrbit = { "Idle 360 orbit", "Moving the camera while V stands still orbits around V instead of turning V." },
  switchAnim = { "Switch animation", "Flies the camera between perspectives. Off switches instantly." },
  switchSpeed = { "Switch speed", "How fast the switch animation flies." },
  rememberPersp = { "Remember perspective", "Reopens the game in the perspective you closed it in." },
  sceneTpp = { "Third person in scenes", "Keeps third person through scenes and scripted spots. Scene framing is made for first person and can look wrong; the mirror and other first-person moments still switch." },
  sceneTppScope = { "Scenes kept", "Which scenes stay in third person. Everything includes cinematic cutscenes." },
  motionEnabled = { "Enable camera motion", "Subtle camera movement with V's motion: bob, sway, a speed pull-back, a lower camera in a crouch or slide." },
  motionStrength = { "Motion strength", "The overall strength of the camera movement." },
  dynamicDist = { "Pull back with speed", "The camera eases further out the faster V moves." },
  cinematic = { "Sprint and landing motion", "Extra camera movement on sprints, landings and footfalls." },
  motionAdvanced = { "Advanced camera motion", "One slider per camera effect, and the acceleration tilt in every gait. Off leaves Motion strength as the only control." },
  idleSway = { "Idle sway", "Camera drift while V stands still." },
  walkBob = { "Walk bob", "Footstep bob at a walk, with the walk toggle or a gentle stick. A plain W is the jog." },
  jogBob = { "Jog bob", "Footstep bob at a jog, a plain W without sprint." },
  walkShake = { "Walk shake", "How much of the sprint shake plays at a walk, with the walk toggle or a gentle stick." },
  jogShake = { "Jog shake", "How much of the sprint shake plays at a jog." },
  sprintShake = { "Sprint shake", "Camera shake while sprinting." },
  accelTilt = { "Acceleration tilt", "Camera tilt when V speeds up or slows down, in every gait. With Advanced camera motion off, only while sprinting." },
  landingShake = { "Landing impact", "Camera dip when V lands from a fall." },
  slideTilt = { "Slide tilt", "Camera lean to the left while V slides, in degrees." },
  walkPull = { "Walk pull-back", "Camera pull-back at a walk, in metres." },
  jogPull = { "Jog pull-back", "Camera pull-back at the top of the jog, in metres." },
  sprintPull = { "Sprint pull-back", "Camera pull-back at a full sprint, in metres." },
  subSway = { "Sway and bob" },
  subShake = { "Shake" },
  subTilt = { "Tilt and impact" },
  subPull = { "Pull-back distance" },
  motionProfile = { "Active motion profile", "Each motion profile keeps its own camera motion settings. Switching saves the current settings into the profile you leave." },
  lootAssist = { "Loot camera assist", "A gentle zoom toward items you can pick up." },
  scannerFpp = { "First person in the scanner", "First person while the scanner is open." },
  interactionTpp = { "Third person at terminals", "Keeps third person at terminals, computers and vending machines. Screens can be hard to use from behind V." },
  elevatorTpp = { "Third person in elevators", "Keeps third person in elevators. The floor panel still switches unless Third person at terminals is on." },
  alertTpp = { "Third person in combat alert", "Keeps third person when alerted or fighting with nothing in hand. A weapon drawn still switches, and holstering it switches back." },
  nSwitch = { "Perspective switch messages", "A small message when you switch perspective manually." },
  nBlock = { "Camera-blocked messages", "Messages when combat, a scene, a vehicle, a terminal or an animation delays your perspective choice." },
  nFault = { "Warning messages", "A warning when the settings file cannot be read or saved, or a plugin is missing or outdated." },
  nProfile = { "Camera profile messages", "A small message naming the camera profile when you switch it." },
  apiAccess = { "API Access", "Lets other mods send requests through the API. Off refuses every request; they can still read settings and hear events." },
  addonRequests = { "Active add-on requests", "What add-on mods hold right now: the add-on, the request, its priority, the seconds left and whether it is in force." },
  addonRequestsNone = { "No add-on holds a request" },
  apiBlocks = { "Permissions by add-on", "Untick an add-on to refuse every request it sends, or one request to refuse that kind." },
  apiBlocksNone = "No add-on has sent a request yet.",
  apiBlockAddon = "Ticked, the add-on's requests are allowed. Untick it to refuse every request it sends.",
  apiBlockRequest = "Ticked, this request is allowed. Untick it to refuse this kind of request from this add-on.",
  bodySlidersEnabled = { "Enable body sliders", "Reshapes V's body with the sliders below." },
  bodyEdit = { "Edit body", "Which body the sliders edit." },
  bodyRestore = { "Restore body", "Sets every slider of the selected body back to zero." },
  neck_length = { "Neck length", "How long the neck is." },
  neck_forward = { "Neck forward / back", "Shifts the neck, and the head with it, forward or back on the chest." },
  neck_side = { "Neck left / right", "Shifts the neck, and the head with it, to the left or right." },
  head_forward = { "Head forward / back", "Shifts the head forward or back on the neck." },
  head_side = { "Head left / right", "Shifts the head to the left or right on the neck." },
  chest_length = { "Chest length", "The length of the upper torso (chest)." },
  chest_forward = { "Chest forward / back", "Shifts the chest forward or back." },
  chest_side = { "Chest left / right", "Shifts the chest to the left or right." },
  waist_length = { "Waist length", "The length of the lower torso (waist)." },
  waist_forward = { "Waist forward / back", "Shifts the waist forward or back." },
  waist_side = { "Waist left / right", "Shifts the waist to the left or right." },
  torso_forward = { "Torso forward / back", "Shifts the whole torso forward or back over the pelvis." },
  torso_side = { "Torso left / right", "Shifts the whole torso to the left or right over the pelvis." },
  upper_chest_length = { "Upper chest length", "The length of the upper chest alone." },
  lower_chest_length = { "Lower chest length", "The length of the lower chest alone." },
  upper_waist_length = { "Upper waist length", "The length of the upper waist alone." },
  lower_waist_length = { "Lower waist length", "The length of the lower waist alone." },
  shoulder_width = { "Shoulder width", "How far apart the shoulders sit." },
  shoulder_height = { "Shoulder height", "How high the shoulders sit." },
  shoulder_depth = { "Shoulder forward / back", "Shifts the shoulders forward or back." },
  upper_arm = { "Upper arm length", "The length of the upper arms." },
  elbow_forward = { "Elbow forward / back", "Shifts the elbows toward the front or back of the upper arm - it follows the arm as it swings." },
  elbow_out = { "Elbow in / out", "Shifts the elbows toward the inside or outside of the upper arm - it follows the arm as it swings." },
  forearm = { "Forearm length", "The length of the forearms." },
  wrist_forward = { "Wrist forward / back", "Shifts the wrists toward the front or back of the forearm - it follows the arm as it swings." },
  wrist_out = { "Wrist in / out", "Shifts the wrists toward the inside or outside of the forearm - it follows the arm as it swings." },
  hand_size = { "Hand size (finger length)", "How long the fingers are, and with them the hand." },
  hip_width = { "Hip width", "How far apart the hips sit." },
  hip_height = { "Hips up / down", "How high the leg sockets sit on the pelvis." },
  hip_depth = { "Hips forward / back", "Shifts the leg sockets forward or back on the pelvis." },
  thigh = { "Thigh length", "The length of the thighs." },
  knee_forward = { "Knee forward / back", "Shifts the knees toward the front or back of the thigh - it follows the leg as it moves." },
  knee_out = { "Knee in / out", "Shifts the knees toward the inside or outside of the thigh - it follows the leg as it moves." },
  shin = { "Lower leg length", "The length of the lower legs." },
  ankle_forward = { "Ankle forward / back", "Shifts the ankles toward the front or back of the lower leg - it follows the leg as it moves." },
  ankle_out = { "Ankle in / out", "Shifts the ankles toward the inside or outside of the lower leg - it follows the leg as it moves." },
  foot_length = { "Foot length", "How long the feet are, heel to toe base." },
  arm_carriage = { "Arm carriage", "How far the arms hang out from the body." },
  torso_lean = { "Torso lean", "How far the upper body leans back or forward." },
  pelvis_tilt = { "Pelvis tilt", "How far the pelvis tilts back or forward (the legs mostly keep their stance)." },
  head_tilt = { "Head tilt", "How far the head tilts back or forward." },
  shoulder_roll = { "Shoulder roll", "Rolls the shoulders forward or back around the collarbones." },
  head_turn = { "Head turn", "Turns the head to the left or right." },
  head_roll = { "Head roll", "Tips the head toward the left or right shoulder." },
  spine_twist = { "Spine twist", "Twists the upper body to the left or right over the hips." },
  arm_twist = { "Upper arm twist", "Twists the upper arms so the elbows turn in or out." },
  knee_twist = { "Lower leg twist", "Twists the lower legs so the toes turn in or out." },
  restoreDefaults = { "Restore defaults", "Resets every setting to its default and both bodies' sliders to zero. Key bindings, the other profiles and the Edit body choice are kept." },
  bodyRestoreButton = { "Restore" },
  bodyRestoreArmed = { "Press again to restore" },
  restoreDefaultsArmed = { "Press again to restore every setting" },
  backupName = { "Backup name", "A name for the backup. The date and time are added." },
  backupCreate = { "Create backup", "Saves every setting, the camera and motion profiles, the key bindings and both bodies' sliders as a new backup." },
  backupList = { "Backups on disk", "Restore puts a backup's settings in place of the current ones. Delete removes the backup. Both ask twice." },
  backupWhere = "Backups are kept in the mod's own folder. An update that overwrites the files keeps them; deleting the folder removes them.",
  backupNone = "No backups yet.",
  backupRestore = { "Restore", "Put this backup's settings in place of the current ones. Asks twice." },
  backupDelete = { "Delete", "Remove this backup from disk. Asks twice." },
  backupRestoreArmed = { "Press again to restore" },
  backupDeleteArmed = { "Press again to delete" },
  backupCreated = "Backup saved.",
  backupRestored = "Settings restored from the backup.",
  backupFailed = "The backup could not be written or read.",
  backupUnavailable = "Backups need file access, which this Cyber Engine Tweaks build does not allow.",
  searchHint = { "Search settings", "Shows only the settings matching what you type." },
  searchClear = { "Clear the search" },
  searchNone = { "No setting matches the search" },
  headerPerspective = { "Perspective" },
  headerKey = { "Perspective key" },
  headerKeyNone = { "None in Settings > Mods > Immersive Third Person > Keys - a key set in CET Bindings also works" },
  headerWhenEnds = { "When this ends" },
  switchToFpp = { "Switch to first person" },
  switchToTpp = { "Switch to third person" },
}
local AUTO_REASON_TEXT = {
  vehicle = "driving", scene = "in a scene", combat = "in combat", interaction = "using something",
  animation = "in an animation",
  addon = "an add-on's request",
  takeover = "controlling a device", replacer = "in this sequence",
}
local function keyDisplayName(name)
  if not name or name == "" then return nil end
  local cache = mod.keyDisplayCache
  if cache == nil then
    cache = {}
    mod.keyDisplayCache = cache
  end
  local known = cache[name]
  if known ~= nil then
    return known
  end
  local parts = {}
  for part in tostring(name):gmatch("[^+]+") do
    local shown = part:gsub("^IK_Pad_", "Controller "):gsub("^IK_", ""):gsub("_", " ")
    parts[#parts + 1] = shown
  end
  if #parts == 0 then return nil end
  local shownName = table.concat(parts, " + ")
  cache[name] = shownName
  return shownName
end

mod.photoModeToastSeconds = 3.0
mod.photoModeRefuse = function(source)
  state.photoModeToast = { untilClock = os.clock() + mod.photoModeToastSeconds, text = TEXT.photoModeLocked[1] }
end

mod.showHiddenNotice = function(system)
  local ok, text = mod.callMethod(system, "HiddenNoticeText")
  if not ok or type(text) ~= "string" or text == "" then
    return false
  end
  local okKind, kind = mod.callMethod(system, "HiddenNoticeIsExplainer")
  local explainer = okKind and kind == true
  local current = state.photoModeToast
  if not explainer and current and current.notice == true and current.explainer == true
      and (current.untilClock or 0) > os.clock() then
    return false
  end
  state.photoModeToast = { untilClock = os.clock() + math.min(9.0, 2.5 + #text * 0.06), text = text, notice = true,
    explainer = explainer }
  return true
end

mod.scannerHoldRefuse = function(source)
  safeCallQuiet(function()
    mod.notifyUnavailable(TEXT.scannerHoldLocked[1])
  end)
end

mod.bitOr = function(a, b)
  if bit and bit.bor then
    return bit.bor(a, b)
  end
  local result, place = 0, 1
  while a > 0 or b > 0 do
    local abit, bbit = a % 2, b % 2
    if abit == 1 or bbit == 1 then
      result = result + place
    end
    a, b = (a - abit) / 2, (b - bbit) / 2
    place = place * 2
  end
  return result
end

mod.photoModeToastFlags = function()
  if mod.photoModeToastFlagsCache ~= nil then
    return mod.photoModeToastFlagsCache
  end
  local flags = 0
  if ImGuiWindowFlags then
    for _, name in ipairs({ "NoTitleBar", "NoResize", "NoMove", "NoScrollbar", "NoInputs",
                            "AlwaysAutoResize", "NoSavedSettings", "NoFocusOnAppearing" }) do
      flags = mod.bitOr(flags, tonumber(ImGuiWindowFlags[name]) or 0)
    end
    mod.photoModeToastFlagsCache = flags
  end
  return flags
end

mod.drawPhotoModeToast = function()
  local toast = state.photoModeToast
  if not toast then return end
  local remaining = (toast.untilClock or 0) - os.clock()
  if remaining <= 0 then
    state.photoModeToast = nil
    return
  end
  pcall(function()
    local alpha = math.min(1, remaining / 0.5)
    local w, h = 1920, 1080
    if type(GetDisplayResolution) == "function" then
      local okR, rw, rh = pcall(GetDisplayResolution)
      if okR and tonumber(rw) and tonumber(rh) and rw > 0 and rh > 0 then w, h = rw, rh end
    end
    local flags = mod.photoModeToastFlags()
    local notice = toast.notice == true
    local cond = (ImGuiCond and ImGuiCond.Always) or 0
    local tw, th = toast.w or 640, toast.h or 70
    ImGui.SetNextWindowPos(w * 0.5 - tw * 0.5, notice and (h * 0.18) or (h * 0.5 - th * 0.5), cond)
    local colors, vars = 0, 0
    if ImGui.PushStyleColor and ImGuiCol and notice then
      ImGui.PushStyleColor(ImGuiCol.WindowBg, 0.03, 0.04, 0.05, 0.86 * alpha); colors = colors + 1
      ImGui.PushStyleColor(ImGuiCol.Border, 0.96, 0.80, 0.32, alpha); colors = colors + 1
      ImGui.PushStyleColor(ImGuiCol.Text, 0.96, 0.94, 0.88, alpha); colors = colors + 1
    elseif ImGui.PushStyleColor and ImGuiCol then
      ImGui.PushStyleColor(ImGuiCol.WindowBg, 0.06, 0.02, 0.02, 0.88 * alpha); colors = colors + 1
      ImGui.PushStyleColor(ImGuiCol.Border, 0.94, 0.26, 0.26, alpha); colors = colors + 1
      ImGui.PushStyleColor(ImGuiCol.Text, 0.97, 0.34, 0.34, alpha); colors = colors + 1
    end
    if ImGui.PushStyleVar and ImGuiStyleVar then
      ImGui.PushStyleVar(ImGuiStyleVar.WindowBorderSize, 2.0); vars = vars + 1
      ImGui.PushStyleVar(ImGuiStyleVar.WindowPadding, 28.0, 18.0); vars = vars + 1
    end
    if ImGui.Begin("##itp_photomode_toast", flags) then
      if ImGui.SetWindowFontScale then ImGui.SetWindowFontScale(notice and 1.35 or 1.8) end
      local wrap = notice and ImGui.PushTextWrapPos and ImGui.PopTextWrapPos
      if wrap then ImGui.PushTextWrapPos(math.max(480, w * 0.36)) end
      ImGui.Text(toast.text)
      if wrap then ImGui.PopTextWrapPos() end
      if ImGui.SetWindowFontScale then ImGui.SetWindowFontScale(1.0) end
      if ImGui.GetWindowSize then
        local gw, gh = ImGui.GetWindowSize()
        if tonumber(gw) and tonumber(gh) and gw > 0 and gh > 0 then toast.w, toast.h = gw, gh end
      end
    end
    ImGui.End()
    if vars > 0 and ImGui.PopStyleVar then ImGui.PopStyleVar(vars) end
    if colors > 0 and ImGui.PopStyleColor then ImGui.PopStyleColor(colors) end
  end)
end

registerInput("tpp_camera_toggle", TEXT.bindToggle[1], function(keypress)
  if not keypress then
    return
  end

  pcall(autoTppHandleToggle)
end)

registerInput("tpp_camera_free_look", TEXT.bindFreeLook[1], function(isDown)
  state.cetFreeLookHeld = isDown and true or false
  state.freeLookHeld = (state.cetFreeLookHeld or state.nativeSettingsFreeLookHeld) and true or false
end)

mod.switchAnimationOff = function()
  return config.switchAnimation == false or state.quickSwitchInstant == true
end

mod.updateQuickFppHeld = function(source)
  state.playerReadMemo = nil
  local held = (state.cetQuickFppHeld or state.nativeSettingsQuickFppHeld or state.scannerFppHeld) and true or false
  if held == (state.quickFppHeld or false) then return end
  state.quickFppHeld = held
  local autoPerspective = state.autoPerspective
  if held then
    if autoReadPhotoMode() then
      state.quickFppEngaged = false
      state.quickFppHeld = false
      mod.photoModeRefuse("quick_fpp")
      return
    end
    if not (state.enabled and autoPerspective and autoPerspective.userWantsTpp and autoPerspective.override == "none"
            and not state.cameraTransition) then
      state.quickFppEngaged = false
      state.quickFppHeld = false
      return
    end
    state.quickFppEngaged = true
    state.quickSwitchInstant = true
    mod.restoreFppModeCut()
    state.quickSwitchInstant = false
    return
  end
  if not state.quickFppEngaged then return end
  state.quickFppEngaged = false
  if autoPerspective and autoPerspective.userWantsTpp and autoPerspective.override == "none" and not state.enabled
      and not state.pendingSessionTppRestore and not state.takeoverFppHandoff and not autoReadPhotoMode() then
    state.quickSwitchInstant = true
    guardStep("quick_fpp return", applyTppMode)
    state.quickSwitchInstant = false
  end
end

registerInput("tpp_camera_quick_fpp", TEXT.bindQuickFpp[1], function(isDown)
  state.cetQuickFppHeld = isDown and true or false
  pcall(mod.updateQuickFppHeld, "CET bind")
end)

mod.updateShoulderHeld = function()
  state.shoulderHeld = (state.cetShoulderHeld or state.nativeSettingsShoulderHeld) and true or false
end

mod.updateShoulderZoom = function(delta)
  if state.photoModeWasActive == true then return end
  local target = (state.shoulderHeld and state.enabled and not state.cameraTransition
    and not mod.frontViewActive()) and 1 or 0
  local current = state.shoulderZoom or 0
  local sz = config.shoulderZoom or {}
  local tau = (target > current) and (sz.easeIn or 0.12) or (sz.easeOut or 0.20)
  if tau < 0.001 then tau = 0.001 end
  current = current + (target - current) * (1 - math.exp(-(delta or 0) / tau))
  if math.abs(current - target) < 0.0005 then current = target end
  state.shoulderZoom = current
  state.shoulderBlend = current * current * (3 - 2 * current)
end

mod.updateApiFraming = function(delta)
  local framing = state.apiFraming
  local frame = mod.apiFrame
  local live = frame ~= nil and frame.live == true
  if not live and framing.zoom == 0 then return end
  if live then framing.tau = frame.blend or 0.25 end
  local tau = framing.tau or 0.25
  if tau < 0.001 then tau = 0.001 end
  local k = 1 - math.exp(-(delta or 0) / tau)
  if live then
    local fresh = framing.zoom == 0
    local axes = frame.axes or 0
    local d, h, s, f = axes % 2 == 1, math.floor(axes / 2) % 2 == 1, math.floor(axes / 4) % 2 == 1,
      math.floor(axes / 8) % 2 == 1
    if d then framing.tDistance = (fresh or framing.wDistance == 0) and frame.distance
      or framing.tDistance + (frame.distance - framing.tDistance) * k end
    if h then framing.tHeight = (fresh or framing.wHeight == 0) and frame.height
      or framing.tHeight + (frame.height - framing.tHeight) * k end
    if s then framing.tSide = (fresh or framing.wSide == 0) and frame.side
      or framing.tSide + (frame.side - framing.tSide) * k end
    if f then framing.tFov = (fresh or framing.wFov == 0) and frame.fov or framing.tFov + (frame.fov - framing.tFov) * k end
    local weight = mod.apiFramingWeight
    local rd, rh = weight(framing.rDistance, d, k, fresh), weight(framing.rHeight, h, k, fresh)
    local rs, rf = weight(framing.rSide, s, k, fresh), weight(framing.rFov, f, k, fresh)
    framing.rDistance, framing.rHeight, framing.rSide, framing.rFov = rd, rh, rs, rf
    framing.wDistance, framing.wHeight = rd * rd * (3 - 2 * rd), rh * rh * (3 - 2 * rh)
    framing.wSide, framing.wFov = rs * rs * (3 - 2 * rs), rf * rf * (3 - 2 * rf)
  end
  local target = live and 1 or 0
  local zoom = framing.zoom + (target - framing.zoom) * k
  if math.abs(zoom - target) < 0.0005 then zoom = target end
  framing.zoom = zoom
  framing.blend = zoom * zoom * (3 - 2 * zoom)
end

mod.apiFramingReset = function(publish)
  local framing = state.apiFraming
  framing.zoom, framing.blend = 0, 0
  framing.wDistance, framing.wHeight, framing.wSide, framing.wFov = 0, 0, 0, 0
  framing.rDistance, framing.rHeight, framing.rSide, framing.rFov = 0, 0, 0, 0
  framing.tDistance, framing.tHeight = math.abs(config.tppCamera.y), config.tppCamera.z
  framing.tSide, framing.tFov = config.tppCamera.x, config.fov or 60
  if publish then
    local out = state.framingOut
    out.distance, out.height, out.side, out.fov, out.applied = framing.tDistance, framing.tHeight, framing.tSide,
      framing.tFov, 0
  end
end

mod.apiFramingWeight = function(w, on, k, fresh)
  local goal = on and 1 or 0
  if fresh then return goal end
  w = w + (goal - w) * k
  if math.abs(w - goal) < 0.0005 then w = goal end
  return w
end

mod.blendShoulderPose = function(pos, motionOutput, blend)
  local sz = config.shoulderZoom or {}
  local distance = sz.distance or 0.80
  local sideSign = (config.tppCamera.x < 0) and -1 or 1
  local quat = quaternionFromEuler(0, state.orbitPitch or 0, state.orbitYaw or 0)
  local off = transformVectorByQuaternion(quat, mod.vec4(sideSign * (sz.side or 0.45), -distance, 0, 0))
  local shoulderX = vectorComponent(off, "x", 0)
  local shoulderY = vectorComponent(off, "y", -distance)
  local shoulderZ = vectorComponent(off, "z", 0) + (sz.height or 1.60)
    + ((motionOutput and motionOutput.heightOffset) or 0)
  local out = state.framingOut
  out.distance = lerpValue(out.distance, distance, blend)
  out.height = lerpValue(out.height, (sz.height or 1.60) + ((motionOutput and motionOutput.heightOffset) or 0), blend)
  out.side = lerpValue(out.side, sideSign * (sz.side or 0.45), blend)
  local posed = mod.shoulderPoseOut
  if posed == nil then
    posed = {}
    mod.shoulderPoseOut = posed
  end
  posed.x = lerpValue(pos.x, shoulderX, blend)
  posed.y = lerpValue(pos.y, shoulderY, blend)
  posed.z = lerpValue(pos.z, shoulderZ, blend)
  posed.w = 1
  return posed
end

mod.effectiveFov = function()
  local fov = config.fov
  local framing = state.apiFraming
  if framing and framing.blend > 0 and framing.wFov > 0 then
    fov = lerpValue(config.fov or 60, framing.tFov, framing.blend * framing.wFov)
  end
  local blend = (mod.frontViewActive and mod.frontViewActive() and 0) or (state.shoulderBlend or 0)
  if blend <= 0 then return fov end
  local sz = config.shoulderZoom or {}
  return lerpValue(fov or 60, math.min(config.fov or 60, sz.fov or 42), blend)
end

registerInput("tpp_camera_shoulder_zoom", TEXT.bindShoulder[1], function(isDown)
  state.cetShoulderHeld = isDown and true or false
  pcall(mod.updateShoulderHeld)
end)

mod.frontViewActive = function()
  if state.photoModeWasActive == true then return state.frontViewYaw ~= nil end
  return state.frontHeld == true and state.enabled == true and not state.cameraTransition
end

mod.updateFrontView = function()
  if mod.frontViewActive() then
    if state.frontViewYaw == nil then
      state.frontViewYaw = 180
    end
  elseif state.frontViewYaw ~= nil then
    state.frontViewYaw = nil
  end
end

mod.rigLocalYaw = function(rigKeep)
  if state.frontViewYaw ~= nil and mod.frontViewActive() then
    return normalizeDegrees(state.frontViewYaw)
  end
  return normalizeDegrees((state.orbitYaw or 0) + (config.orbitAngle or 0) * (rigKeep or 1))
end

mod.updateFrontHeld = function()
  state.frontHeld = (state.cetFrontHeld or state.nativeSettingsFrontHeld) and true or false
  mod.updateFrontView()
end

registerInput("tpp_camera_front_view", TEXT.bindFront[1], function(isDown)
  state.cetFrontHeld = isDown and true or false
  pcall(mod.updateFrontHeld)
end)

registerInput("tpp_camera_profile_next", TEXT.bindProfileNext[1], function(keypress)
  if keypress then pcall(mod.profileStep, 1, "CET bind") end
end)

registerInput("tpp_camera_profile_prev", TEXT.bindProfilePrev[1], function(keypress)
  if keypress then pcall(mod.profileStep, -1, "CET bind") end
end)

local function updateSessionGuard(delta)
  local player = getPlayer()
  if not player then
    state.sessionGapTime = (state.sessionGapTime or 0) + (delta or 0)
    state.redirectPuppetHere = false
    if not state.sessionGapActive and state.sessionGapTime >= 0.75 then
      state.sessionGapActive = true
      if state.enabled or state.autoPerspective.userWantsTpp then
        state.pendingSessionTppRestore = {
          wantedTpp = state.autoPerspective.userWantsTpp and true or false,
          cleanDone = false, stablePolls = 0, settle = 0, pollTimer = 0,
          armedAt = state.modClock
        }
      end
      if state.enabled then
        state.enabled = false
        state.requestedMode = "FPP"
        state.verifiedCamera = "PENDING"
        state.visibleRenderAppliedForCurrentTpp = false
        resetBodyReadiness("session gap")
        state.pendingFppCleanup = nil
        state.pendingFppRestore = false
        state.fppRestoreWatchdog = nil
        state.pendingFacialMute = nil
        state.pendingTppAnimPoke = nil
        state.headingLockOwned = false
        mod.resetMotionState("session gap")
      end
      state.cameraTransition = nil
      state.fppEyeTransform = nil
      state.boneGuardStillFrames, state.boneGuardOverFor, state.boneGuardPrevBodyYaw = 0, 0, nil
      state.psmBb = nil
      mod.autoPsmForget()
      state.psmBbFrame = nil
      state.outsideBodyFrame = nil
      state.outsideBodyValue = false
      state.outsideBodyBoards = false
      state.replacerBb = nil
      state.replacerBbId = nil
      state.sequenceBb = nil
      state.sequenceBbId = nil
      state.srHandler = nil
      state.uiBb = nil
      state.uiInMenuId = nil
      state.playerCached = nil
      state.itemPlaneGateLandedAt = nil
      state.weaponDrawStaysLandedAt = nil
      state.weaponDrawStaysRetryAt = nil
      state.fppWrapperOwed = false
      state.sceneWrapperUp = false
      state.fppWrapperQueued = 0
      state.dashBridgeLandedAt = nil
      state.dashKindLandedAt = nil
      state.consumableMoveOkLandedAt = nil
      state.consumableMoveOkMirror = nil
      state.sprintStopLandedAt = nil
      state.sprintStopMirror = nil
      state.sprintGaitAt = nil
      state.sprintGaitWord = false
      state.sprintJumpAt = nil
      state.sprintJumpLandedAt = nil
      state.sprintJumpHandAt = nil
      state.sprintJumpHoldUntil = nil
      state.sprintJumpBegun = false
      state.sprintJumpClaimed = false
      state.sprintJumpPrevDetailed = nil
      state.sprintJumpMirror = nil
      state.landRunMirror = nil
      state.landRunAir, state.landRunEntered, state.landRunAt, state.landRunLastGait = false, false, nil, nil
      state.landRunOnUntil, state.landRunHoldUntil = nil, nil
      state.dashAirArmed, state.dashAirReleased, state.dashAirReleaseMirror = false, 0.0, nil
      state.dashAirPrev = nil
      state.vaultSprintUp, state.vaultSprintMirror, state.vaultSprintPrev, state.vaultSprintEndedAt = false, nil, nil, nil
      state.vaultSprintHold, state.vaultSprintBack = false, false
      state.vaultSprintPending, state.vaultSprintOurs, state.vaultClipSeqBase = false, false, nil
      state.vaultSprintLevel, state.vaultSprintEnteredAt, state.vaultSprintClipLen = nil, nil, nil
      mod.sprintStopFollowEnd("session gap")
      state.sprintStopFollowActive = false
      state.sprintStopFollowSeconds = 0
      state.sprintStopFollowPending = false
      state.playerIsMale = nil
      state.redirectSexKey = nil
      state.bodySliders.written, state.bodySliders.values, state.bodySliders.gender = {}, {}, nil
      state.bodySliders.live, state.bodySliders.zeroed = false, false
      mod.spatialAudioForget()
      state.consumableFeature = nil
      state.headLookFeatureOn = nil
      state.eulerSingleton = nil
      state.quatSingleton = nil
      state.spatialQueriesSystem = nil
      state.transactionSystem = nil
      state.apiSystem, state.apiHeadLook = nil, nil
      mod.apiFramingReset(true)
      state.apiTimeSystem = nil
      state.playerReadMemo = nil
      state.uiReadyAt = nil
      state.freeLook360NoticeAsked = false
      state.freeLook360Held = false
      state.mirrorScreenOpen = false
      state.mirrorChoicePending = false
      state.mirrorChoiceSig = nil
      state.mirrorOfferSeen = false
      state.mirrorRepickSig = nil
      state.quickFppEngaged = false
      mod.gameCameraHoldSet(nil, nil)
      state.cameraDebtRestore, state.cameraDebtPop, state.gameCameraDefer = false, false, false
      state.gameCameraTierAt = nil
      state.gameCameraAreaSeenAt, state.gameCameraAreaReadAt = nil, nil
      state.gameCameraBareMin, state.gameCameraBareEndAt = nil, nil
      state.gameCameraPopFirstAt = nil
    end
    return
  end

  state.sessionGapTime = 0
  local pending = state.pendingSessionTppRestore
  if state.sessionGapActive then
    state.sessionGapActive = false
    state.sessionResumedAt = state.modClock
    if pending then
      pending.armedAt = state.modClock
    end
    if pending and not pending.cleanDone then
      pending.cleanDone = true
      local loadTier = autoReadPsmInt(player, "SceneTier") or 0
      state.gameCameraDefer = mod.gameCameraTermRead(player, true) ~= nil
      local deferred = state.gameCameraDefer
      state.gameCameraSeq = nil
      pcall(restoreFppMode, true)
      state.gameCameraDefer, state.gameCameraSeq = false, nil
      local heldTier = 3
      if deferred and not (loadTier >= heldTier and mod.sceneKept(loadTier)) then
        mod.gameCameraHoldSet("scene", "scene")
      end
    end
  end

  if pending and pending.cleanDone then
    pending.armedAt = pending.armedAt or state.modClock
    local hardCapped = (state.modClock - pending.armedAt)
      >= (config.sessionRestoreHardCap or 12.0)
    pending.settle = (pending.settle or 0) + (delta or 0)
    if pending.settle < 2.0 then
      return
    end
    pending.pollTimer = (pending.pollTimer or 0) + (delta or 0)
    if pending.pollTimer < 0.10 - 1e-6 then
      return
    end
    pending.pollTimer = pending.pollTimer - 0.10
    if pending.pollTimer < 0 or pending.pollTimer >= 0.10 then pending.pollTimer = 0 end
    local clean, ready, raw = false, false, nil
    if getTppCamera(player) and not isPlayerInAnyMenu() and not state.takeoverFppHandoff and not autoReadPhotoMode() then
      ready = true
      local okRead, read = pcall(autoReadSignals, player)
      raw = (okRead and type(read) == "table") and read or nil
      if raw ~= nil then
        mod.gameCameraPoll(player)
      end
      clean = raw ~= nil
        and not (raw.vehicle or raw.scene or raw.combat or raw.interaction)
        and not mod.gameDrivesCamera()
    end
    if clean then
      pending.stablePolls = (pending.stablePolls or 0) + 1
    else
      pending.stablePolls = 0
    end
    if pending.stablePolls >= 10 or (hardCapped and ready) then
      local wanted = state.autoPerspective.userWantsTpp and true or false
      if not wanted then
        state.pendingSessionTppRestore = nil
        return
      end
      local handOff = hardCapped and raw ~= nil
      if handOff then
        local governed = false
        for _, name in ipairs(mod.autoPriority) do
          local held = raw[name]
          if held then
            governed = true
            state.autoPerspective.raw[name] = true
            state.autoPerspective.rawSince[name] = state.autoPerspective.clock
            state.autoPerspective.latched[name] = true
          end
        end
        if governed then
          state.pendingSessionTppRestore = nil
          return
        end
      end
      if state.lastTppRepDeactivateAt and (state.modClock - state.lastTppRepDeactivateAt) < 1.25 then
        state.pendingSessionTppRestore = { wantedTpp = wanted, cleanDone = true,
                                           stablePolls = 8, settle = 2.0, pollTimer = 0,
                                           armedAt = pending.armedAt }
        return
      end
      pending.uiWaitStart = pending.uiWaitStart or state.modClock
      local uiReady = state.uiReadyAt ~= nil
        and (state.modClock - state.uiReadyAt) >= (config.sessionRestoreDelay or 1.0)
      local uiFailOpen = (state.modClock - pending.uiWaitStart)
        >= (config.sessionRestoreUiWaitMax or 6.0)
      if not uiReady and not uiFailOpen and not hardCapped then
        return
      end
      state.pendingSessionTppRestore = nil
      state.uiReadyAt = state.uiReadyAt
        or (state.modClock - (config.sessionRestoreDelay or 1.0))
      if state.enabled then
        return
      end
      if raw ~= nil then
        for _, name in ipairs(mod.autoPriority) do
          if not raw[name] then
            state.autoPerspective.raw[name], state.autoPerspective.latched[name] = false, false
          end
        end
        state.autoPerspective.override = autoActiveOverride()
      end
      applyTppMode()
    end
  end
end

local function updateDependencyGuard(delta)
  local g = state.depGuard
  if not g then
    g = { timer = 0, attempts = 0, done = false }
    state.depGuard = g
  end
  if g.done then
    return
  end
  if not getPlayer() then
    return
  end
  g.timer = g.timer + (delta or 0)
  if g.timer < 3.0 then
    return
  end
  g.timer = 0
  g.attempts = g.attempts + 1
  local okBridge, bridge = pcall(function()
    if not Game or not Game.GetScriptableSystemsContainer then
      error("no scriptable-systems container getter")
    end
    local container = Game.GetScriptableSystemsContainer()
    if not container then
      error("no scriptable-systems container")
    end
    local names = mod.systemCNames
    if not names then
      names = {}
      mod.systemCNames = names
    end
    local cname = names["TPPCameraVisibleRenderBridge"]
    if cname == nil then
      cname = makeCName("TPPCameraVisibleRenderBridge")
      names["TPPCameraVisibleRenderBridge"] = cname
    end
    return container:Get(cname)
  end)
  local scriptsMissing = okBridge and not bridge
  local okTweak, rec = pcall(function()
    return TweakDB:GetRecord("UIIcon.TPPCameraNoticeImage")
  end)
  local tweaksMissing = okTweak and not rec
  if not scriptsMissing and not tweaksMissing then
    if okBridge and okTweak then
      g.done = true
    elseif g.attempts >= 4 then
      g.done = true
    end
    return
  end
  if g.attempts < 4 then
    return
  end
  g.done = true
  local message
  if scriptsMissing and tweaksMissing then
    message = "the mod's scripts did not load. Check that RED4ext, redscript, ArchiveXL, Codeware and TweakXL are installed."
  elseif scriptsMissing then
    message = "the mod's scripts did not load. Check that RED4ext, redscript, ArchiveXL and Codeware are installed."
  else
    message = "the mod's tweak records did not load. Check that TweakXL is installed."
  end
  pcall(function()
    Game.GetPlayer():SetWarningMessage("Immersive Third Person: " .. message)
  end)
end

mod.pushRawKey = function(relay)
  local sig = tostring(config.nativeToggleKey or "") .. "|" .. tostring(config.nativeFreelookKey or "") .. "|"
    .. tostring(config.nativeQuickFppKey or "") .. "|" .. tostring(config.nativeShoulderKey or "") .. "|"
    .. tostring(config.nativeFrontKey or "") .. "|" .. tostring(config.nativeProfileNextKey or "") .. "|"
    .. tostring(config.nativeProfilePrevKey or "")
  local now = state.modClock or 0
  if state.pushedKeySig == sig and state.pushedKeyAt ~= nil and (now - state.pushedKeyAt) < 1.0 then
    return
  end
  state.pushedKeySig = sig
  state.pushedKeyAt = now
  mod.callMethod(relay, "SetRawKeyName", tostring(config.nativeToggleKey or ""))
  mod.callMethod(relay, "SetFreelookKeyName", tostring(config.nativeFreelookKey or ""))
  mod.callMethod(relay, "SetQuickFppKeyName", tostring(config.nativeQuickFppKey or ""))
  mod.callMethod(relay, "SetShoulderKeyName", tostring(config.nativeShoulderKey or ""))
  mod.callMethod(relay, "SetFrontKeyName", tostring(config.nativeFrontKey or ""))
  mod.callMethod(relay, "SetProfileNextKeyName", tostring(config.nativeProfileNextKey or ""))
  mod.callMethod(relay, "SetProfilePrevKeyName", tostring(config.nativeProfilePrevKey or ""))
  if relay.SetPadCaptureLabels then
    local labels = mod.padCaptureLabels
    if labels == nil then
      labels = "|" .. TEXT.bindToggle[1] .. "|" .. TEXT.bindFreeLook[1] .. "|"
        .. TEXT.bindQuickFpp[1] .. "|" .. TEXT.bindShoulder[1] .. "|" .. TEXT.bindFront[1] .. "|"
        .. TEXT.bindProfileNext[1] .. "|" .. TEXT.bindProfilePrev[1] .. "|"
      mod.padCaptureLabels = labels
    end
    mod.callMethod(relay, "SetPadCaptureLabels", labels)
  end
end

mod.nativeSettingsMarkDirty = function()
  mod.nativeSettingsDirty = true
  mod.nativeSettingsSaveTimer = 0
  if mod.apiCore then mod.apiCore.markSettings() end
end

mod.motionScalars = {
  idleSway = { 1, 2.00 }, walkBob = { 2, 1.00 }, jogBob = { 3, 1.00 }, walkShake = { 4, 0.25 },
  jogShake = { 5, 0.50 }, sprintShake = { 6, 1.50 }, accelTilt = { 7, 2.00 }, landingShake = { 8, 1.00 },
  slideTilt = { 9, 20.00, 0.0, 90.0, 0.5, "%.1f deg" },
  walkPull = { 10, 0.25, 0.0, 2.0, 0.05, "%.2f m" }, jogPull = { 11, 0.50, 0.0, 2.0, 0.05, "%.2f m" },
  sprintPull = { 12, 0.75, 0.0, 2.0, 0.05, "%.2f m" },
}
mod.motionScalarOrder = { "idleSway", "walkBob", "jogBob", "walkShake", "jogShake", "sprintShake",
                          "accelTilt", "landingShake", "slideTilt", "walkPull", "jogPull", "sprintPull" }
mod.motionScalarHeads = { idleSway = "subSway", walkShake = "subShake", accelTilt = "subTilt", walkPull = "subPull" }
mod.motionProfileItems = { "Motion 1", "Motion 2", "Motion 3" }
mod.motionScalarRange = function(name)
  local scalar = mod.motionScalars[name]
  return scalar[3] or 0.0, scalar[4] or 10.0, scalar[5] or 0.05, scalar[6] or "%.2f"
end

mod.motionDefaultsOld = { idleSway = 1.00, walkBob = 1.00, jogBob = 0.00, walkShake = 0.00, jogShake = 0.00,
                          sprintShake = 1.00, accelTilt = 1.00, landingShake = 1.00, slideTilt = 0.00,
                          walkPull = 0.12, jogPull = 0.40, sprintPull = 0.70, motionStrength = 0.50 }
mod.motionDefaultsStale = function(row)
  if type(row) ~= "table" then return false end
  for key, old in pairs(mod.motionDefaultsOld) do
    local value = row[key]
    if value ~= nil and (type(value) ~= "number" or value ~= value or math.abs(value - old) > 0.005) then return false end
  end
  return true
end
mod.motionDefaultsAdopt = function(row)
  for key, scalar in pairs(mod.motionScalars) do row[key] = scalar[2] end
  row.motionStrength = 1.0
end

mod.nativeSettingsGroups = {}
mod.nativeSettingsGroupShown = function(groupName, wantShown)
  local group = mod.nativeSettingsGroups[groupName]
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  if not group or not nativeSettings or not O then return false end
  wantShown = wantShown and true or false
  if group.shown == wantShown then return false end
  if not wantShown and not nativeSettings.removeOption then return false end
  if not pcall(mod.nativeSettingsGroupRows, group, wantShown) then
    state.nativeSettingsGroupsDirty = true
    return false
  end
  group.shown = wantShown
  return true
end

mod.nativeSettingsGroupRows = function(group, wantShown)
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  for _, row in ipairs(group.rows) do
    if wantShown then
      local index = row.index
      if row.after then
        index = 1
        for _, key in ipairs(row.after) do
          local standing, readable = nil, false
          if TEXT[key] then standing, readable = mod.nativeSettingsRowStanding(row.path, TEXT[key][1]) end
          if (readable and standing) or (not readable and O[key]) then index = index + 1 end
        end
      end
      mod.nativeSettingsRowEnsure(row.key, row.path, row.label, row.build, index)
    else
      local option = O[row.key]
      O[row.key] = nil
      if option then
        pcall(nativeSettings.removeOption, option)
      end
    end
  end
end

mod.nativeSettingsBody = nil

mod.nativeSettingsSubStands = function(path)
  local nativeSettings = mod.nativeSettings
  if nativeSettings.pathExists then
    local ok, exists = pcall(nativeSettings.pathExists, path)
    if ok then return exists == true end
  end
  return mod.nativeSettingsBody.subs[path] == true
end

mod.nativeSettingsRowStanding = function(path, label)
  local data = mod.nativeSettings.data
  local tabPath, subPath = string.match(path, "^/([^/]+)/(.+)$")
  local tab = (type(data) == "table" and tabPath) and data[tabPath] or nil
  local subs = type(tab) == "table" and tab.subcategories or nil
  if type(subs) ~= "table" then return nil, false end
  local sub = subs[subPath]
  if type(sub) ~= "table" or type(sub.options) ~= "table" then return nil, true end
  for _, row in pairs(sub.options) do
    if type(row) == "table" and row.label == label then return row, true end
  end
  return nil, true
end

mod.nativeSettingsSubEnsure = function(path, title)
  if not mod.nativeSettingsSubStands(path) then
    mod.nativeSettings.addSubcategory(path, title)
  end
  mod.nativeSettingsBody.subs[path] = true
end

mod.nativeSettingsSubDrop = function(path)
  if mod.nativeSettingsSubStands(path) then
    mod.nativeSettings.removeSubcategory(path)
  end
  mod.nativeSettingsBody.subs[path] = false
end

mod.nativeSettingsRowEnsure = function(key, path, label, build, a, b)
  local O = mod.nativeSettingsOpt
  local standing, readable = mod.nativeSettingsRowStanding(path, label)
  if readable then O[key] = standing end
  if not O[key] then O[key] = build(a, b) end
end

mod.nativeSettingsRowDrop = function(key, path, label)
  local O = mod.nativeSettingsOpt
  local standing, readable = mod.nativeSettingsRowStanding(path, label)
  local row = O[key]
  if readable then row = standing end
  if row then mod.nativeSettings.removeOption(row) end
  O[key] = nil
end

mod.nativeSettingsBodyEditRow = function()
  local T = TEXT
  local row = mod.nativeSettings.addSelectorString("/tppCamera/body", T.bodyEdit[1], T.bodyEdit[2], mod.bodyEditItems,
    (config.bodySliders.editGender == "Female") and 2 or 1, 1, function(v) mod.nativeSettingsApply("bodyEdit", v) end, 2)
  if type(row) == "table" then row.defaultValue = nil end
  return row
end

mod.nativeSettingsBodyRestoreRow = function()
  local T = TEXT
  return mod.nativeSettings.addButton("/tppCamera/body", T.bodyRestore[1], T.bodyRestore[2], "Restore", 45,
    function() mod.nativeSettingsApply("bodyRestore", true) end, 3)
end

mod.nativeSettingsBodySliderRow = function(slider, index)
  local T = TEXT
  local key = slider.key
  local scale = slider.display or 1
  return mod.nativeSettings.addRangeFloat("/tppCamera/body_" .. slider.group, T[key][1], T[key][2], slider.min * scale,
    slider.max * scale, slider.step * scale, slider.format, (mod.bodySetOf(config.bodySliders.editGender)[key] or 0.0) * scale,
    0.0, function(v) mod.nativeSettingsApply(key, (tonumber(v) or 0) / scale) end, index)
end

mod.nativeSettingsNotifyRows = {
  { key = "nSwitch", field = "switchConfirm" }, { key = "nBlock", field = "cameraBlocked" },
  { key = "nFault", field = "faults" }, { key = "nProfile", field = "profileSwitch" },
}

mod.nativeSettingsNotifyRow = function(row)
  local T = TEXT
  local key = row.key
  local on = config.notify[row.field] and true or false
  if key == "nProfile" then on = config.notify.profileSwitch ~= false end
  return mod.nativeSettings.addSwitch("/tppCamera/notify", T[key][1], T[key][2], on, true,
    function(v) mod.nativeSettingsApply(key, v) end)
end

mod.nativeSettingsApiRow = function()
  local T = TEXT
  local accessDefault = (mod.configDefaults or {}).apiAccess == true
  return mod.nativeSettings.addSwitch("/tppCamera/api", T.apiAccess[1], T.apiAccess[2],
    config.apiAccess == true, accessDefault, function(v) mod.nativeSettingsApply("apiAccess", v) end)
end

mod.nativeSettingsNotifyBuild = function()
  local T = TEXT
  mod.nativeSettingsSubEnsure("/tppCamera/notify", "Messages")
  for _, row in ipairs(mod.nativeSettingsNotifyRows) do
    mod.nativeSettingsRowEnsure(row.key, "/tppCamera/notify", T[row.key][1], mod.nativeSettingsNotifyRow, row)
  end
  mod.nativeSettingsSubEnsure("/tppCamera/api", "API")
  mod.nativeSettingsRowEnsure("apiAccess", "/tppCamera/api", T.apiAccess[1], mod.nativeSettingsApiRow)
  mod.nativeSettingsBody.notify = true
end

mod.nativeSettingsNotifyDrop = function()
  local O = mod.nativeSettingsOpt
  mod.nativeSettingsBody.notify = false
  mod.nativeSettingsSubDrop("/tppCamera/api")
  O.apiAccess = nil
  mod.nativeSettingsSubDrop("/tppCamera/notify")
  O.nSwitch, O.nBlock, O.nFault, O.nProfile = nil, nil, nil, nil
end

mod.nativeSettingsBodyApply = function(wantShown)
  local nativeSettings, O, T = mod.nativeSettings, mod.nativeSettingsOpt, TEXT
  local groups = mod.bodySliderGroups
  local canDrop = nativeSettings.removeSubcategory ~= nil
  if wantShown then
    mod.nativeSettingsRowEnsure("bodyEdit", "/tppCamera/body", T.bodyEdit[1], mod.nativeSettingsBodyEditRow)
    if type(O.bodyEdit) == "table" then O.bodyEdit.defaultValue = nil end
    if nativeSettings.addButton then
      mod.nativeSettingsRowEnsure("bodyRestore", "/tppCamera/body", T.bodyRestore[1], mod.nativeSettingsBodyRestoreRow)
    end
    local missing = false
    for _, group in ipairs(groups) do
      if not mod.nativeSettingsSubStands("/tppCamera/body_" .. group.id) then missing = true end
    end
    if missing and canDrop then mod.nativeSettingsNotifyDrop() end
    for _, group in ipairs(groups) do
      mod.nativeSettingsSubEnsure("/tppCamera/body_" .. group.id, group.title)
    end
    local index, groupId = 0, nil
    for _, slider in ipairs(mod.bodySliderRoster) do
      if slider.group ~= groupId then index, groupId = 0, slider.group end
      index = index + 1
      mod.nativeSettingsRowEnsure(slider.key, "/tppCamera/body_" .. slider.group, T[slider.key][1],
        mod.nativeSettingsBodySliderRow, slider, index)
    end
  else
    if nativeSettings.removeOption then
      mod.nativeSettingsRowDrop("bodyRestore", "/tppCamera/body", T.bodyRestore[1])
      mod.nativeSettingsRowDrop("bodyEdit", "/tppCamera/body", T.bodyEdit[1])
    end
    if canDrop then
      local standing = false
      for _, group in ipairs(groups) do
        if mod.nativeSettingsSubStands("/tppCamera/body_" .. group.id) then standing = true end
      end
      if standing then mod.nativeSettingsNotifyDrop() end
      for i = #groups, 1, -1 do
        local group = groups[i]
        mod.nativeSettingsSubDrop("/tppCamera/body_" .. group.id)
        for _, slider in ipairs(mod.bodySliderRoster) do
          if slider.group == group.id then O[slider.key] = nil end
        end
      end
    elseif nativeSettings.removeOption then
      for _, slider in ipairs(mod.bodySliderRoster) do
        mod.nativeSettingsRowDrop(slider.key, "/tppCamera/body_" .. slider.group, T[slider.key][1])
      end
    end
  end
  mod.nativeSettingsNotifyBuild()
end

mod.nativeSettingsBodyShown = function(wantShown)
  local nativeSettings, B = mod.nativeSettings, mod.nativeSettingsBody
  if not nativeSettings or not mod.nativeSettingsOpt or not B then return true end
  wantShown = wantShown and true or false
  if B.shown == wantShown and B.notify then return true end
  if not wantShown and B.notify and not (nativeSettings.removeOption or nativeSettings.removeSubcategory) then return true end
  local ok = pcall(mod.nativeSettingsBodyApply, wantShown)
  if ok then B.shown = wantShown end
  return ok
end

mod.nativeSettingsGroupsSync = function()
  if not state.nativeSettingsGroupsDirty then return end
  state.nativeSettingsGroupsDirty = nil
  mod.nativeSettingsGroupShown("motion", config.cameraMotion.advanced)
  mod.nativeSettingsGroupShown("motionTail", config.cameraMotion.enabled)
  mod.nativeSettingsGroupShown("turn", not config.camera.move360)
  mod.nativeSettingsGroupShown("turnDuration", config.camera.move360 or config.camera.turnToCameraOnMove)
  mod.nativeSettingsGroupShown("turnInPlace", not config.camera.move360 and config.camera.turnToCameraOnMove)
  mod.nativeSettingsGroupShown("ground", config.camera.groundLevelEnabled)
  mod.nativeSettingsGroupShown("holocall", config.holocallEyes == true)
  mod.nativeSettingsGroupShown("switchSpeed", config.switchAnimation)
  mod.nativeSettingsGroupShown("sceneScope", config.autoPerspective.sceneTpp == true)
  mod.nativeSettingsGroupShown("idleBreakTalk", config.idleBreakAnim ~= false)
  if not mod.nativeSettingsBodyShown(config.bodySliders.enabled) then
    state.nativeSettingsGroupsDirty = true
  end
end

mod.nativeSettingsKeyValue = function(value)
  local raw = tostring(value or "")
  if raw == "" or raw == "IK_None" or raw == "IK_Backspace" or raw == "IK_Delete" then
    return ""
  end
  return raw
end

mod.nativeSettingsClearRow = function(key, captured)
  local raw = tostring(captured or "")
  if raw == "" or raw == "IK_None" or mod.nativeSettingsKeyValue(raw) ~= "" then return end
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  local row = O and O[key]
  if not nativeSettings or not nativeSettings.setOption or not row then return end
  mod.nativeSettingsSuppress = true
  pcall(function() nativeSettings.setOption(row, "IK_None") end)
  mod.nativeSettingsSuppress = false
end

mod.nativeSettingsApply = function(key, value)
  if mod.nativeSettingsSuppress then return end
  if key == "distance" then config.tppCamera.y = -value
  elseif key == "height" then config.tppCamera.z = value
  elseif key == "stopFacing" then config.camera.stopFacing = value and true or false
  elseif key == "groundLevelEnabled" then
    config.camera.groundLevelEnabled = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif key == "groundLevelMm" then
    config.camera.groundLevelMm = clamp(math.floor((tonumber(value) or 0) + 0.5), -300, 300)
  elseif key == "holocallEyes" then mod.setHolocallEyes(value == true)
  elseif key == "holocallEyesColor" then mod.setHolocallEyesColor(value)
  elseif key == "bodySlidersEnabled" then mod.bodySlidersSetEnabled(value)
  elseif key == "bodyEdit" then mod.bodySlidersSetEditGender((value == 2) and "Female" or "Male")
  elseif key == "bodyRestore" then mod.bodySlidersRestoreBody(config.bodySliders.editGender)
  elseif mod.bodySliderByKey[key] then mod.bodySlidersSetValue(config.bodySliders.editGender, key, value)
  elseif key == "side" then config.tppCamera.x = value
  elseif key == "fov" then config.fov = math.floor(value + 0.5)
  elseif key == "orbitAngle" then config.orbitAngle = clamp(value, -60.0, 60.0)
  elseif key == "profileIdx" then mod.profileSwitch(value, "native tab")
  elseif key == "motionProfileIdx" then mod.motionProfileSwitch(value, "native tab")
  elseif key == "hotkeyCount" then mod.profileLoadoutSet((tonumber(value) or 4) + 1, "native tab")
  elseif key == "vertical" then config.verticalAngle = clamp(value, -30.0, 30.0)
  elseif key == "sens" then config.camera.sensitivityScale = clamp(value, 0.2, 3.0)
  elseif key == "speed" then config.switchSpeedScale = clamp(value, 0.5, 2.5)
  elseif key == "turnOnMove" then
    config.camera.turnToCameraOnMove = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif key == "turnDur" then config.camera.turnToCameraTurnSeconds = clamp(value, 0.05, 2.0)
  elseif key == "turnInPlace" then config.camera.turnInPlace = value and true or false
  elseif key == "move360" then config.camera.move360 = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif key == "pickupRange" then config.camera.pickupRange = clamp(value, 1.0, 4.0)
  elseif key == "headLook" then config.headLook = value and true or false
  elseif key == "headToNpc" then
    config.headToNpc = value and true or false
    mod.headLookConversation(config.headToNpc)
  elseif key == "switchAnim" then
    config.switchAnimation = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif key == "customAnims" then
    local newOn = value and true or false
    if newOn ~= (config.customAnimations ~= false) then
      mod.setCustomAnimations(newOn, "animation switch toggled")
    end
  elseif key == "nSwitch" then config.notify.switchConfirm = value and true or false
  elseif key == "nBlock" then config.notify.cameraBlocked = value and true or false
  elseif key == "nFault" then config.notify.faults = value and true or false
  elseif key == "rememberPersp" then config.rememberPerspective = value and true or false
  elseif key == "invertX" then config.camera.invertX = value and true or false
  elseif key == "invertY" then config.camera.invertY = value and true or false
  elseif key == "spatialAudio" then config.camera.spatialAudio = value and true or false
  elseif key == "apiAccess" then config.apiAccess = value and true or false
  elseif key == "idleOrbit" then
    config.idleOrbit = value and true or false
    if not config.idleOrbit and state.idleOrbitActive then state.idleOrbitActive = false end
  elseif key == "motionEnabled" then
    config.cameraMotion.enabled = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif key == "motionStrength" then config.cameraMotion.motionStrength = clamp(value, 0, 5.0)
  elseif key == "dynamicDist" then config.cameraMotion.dynamicDistance = value and true or false
  elseif key == "cinematic" then config.cameraMotion.cinematicMotion = value and true or false
  elseif key == "motionAdvanced" then
    config.cameraMotion.advanced = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif mod.motionScalars[key] then
    local lowest, highest = mod.motionScalarRange(key)
    config.cameraMotion[key] = clamp(value, lowest, highest)
  elseif key == "lootAssist" then config.autoPerspective.lootAssist = value and true or false
  elseif key == "scannerFpp" then config.autoPerspective.scannerFpp = value and true or false
  elseif key == "sceneTpp" then
    config.autoPerspective.sceneTpp = value and true or false
    state.nativeSettingsGroupsDirty = true
  elseif key == "sceneTppScope" then config.autoPerspective.sceneTppScope = (tonumber(value) == 2) and 2 or 1
  elseif key == "interactionTpp" then config.autoPerspective.interactionTpp = value and true or false
  elseif key == "elevatorTpp" then config.autoPerspective.elevatorTpp = value and true or false
  elseif key == "alertTpp" then config.autoPerspective.alertTpp = value and true or false
  elseif key == "pickupAnim" then mod.setItemPickupAnim(value and true or false, "native tab")
  elseif key == "idleBreak" then mod.setIdleBreakAnim(value and true or false, "native tab")
  elseif key == "idleBreakTalk" then mod.setIdleBreakTalk(value and true or false, "native tab")
  elseif key == "sprintStop" then mod.setSprintStopAnim(value and true or false, "native tab")
  elseif key == "dashAirHold" then mod.setDashAirHold(value and true or false, "native tab")
  elseif key == "sprintAutoVault" then mod.setSprintAutoVault(value and true or false, "native tab")
  elseif key == "quickFppKey" then
    config.nativeQuickFppKey = mod.nativeSettingsKeyValue(value)
  elseif key == "shoulderKey" then
    config.nativeShoulderKey = mod.nativeSettingsKeyValue(value)
  elseif key == "frontKey" then
    config.nativeFrontKey = mod.nativeSettingsKeyValue(value)
  elseif key == "profileNextKey" then
    config.nativeProfileNextKey = mod.nativeSettingsKeyValue(value)
  elseif key == "profilePrevKey" then
    config.nativeProfilePrevKey = mod.nativeSettingsKeyValue(value)
  elseif key == "nProfile" then config.notify.profileSwitch = value and true or false
  elseif key == "toggleKey" then
    config.nativeToggleKey = mod.nativeSettingsKeyValue(value)
  elseif key == "freelookKey" then
    config.nativeFreelookKey = mod.nativeSettingsKeyValue(value)
  end
  if key == "toggleKey" or key == "freelookKey" or key == "quickFppKey" or key == "shoulderKey"
     or key == "frontKey" or key == "profileNextKey" or key == "profilePrevKey" then
    mod.nativeSettingsClearRow(key, value)
    mod.nativeSettingsRefreshKeyText()
  end
  mod.nativeSettingsMarkDirty()
end

mod.nativeSettingsRefreshKeyText = function()
  local O = mod.nativeSettingsOpt
  if not O then return end
  local rows = {
    { O.toggleKey, config.nativeToggleKey }, { O.freelookKey, config.nativeFreelookKey },
    { O.quickFppKey, config.nativeQuickFppKey }, { O.shoulderKey, config.nativeShoulderKey },
    { O.frontKey, config.nativeFrontKey },
    { O.profileNextKey, config.nativeProfileNextKey }, { O.profilePrevKey, config.nativeProfilePrevKey },
  }
  for _, pair in ipairs(rows) do
    local row, value = pair[1], tostring(pair[2] or "")
    local shown = tostring(row and row.widgetName or "") .. "|" .. value
    if row and row.controller and row.controller.text and value:find("+", 1, true) and row.tppShownValue ~= shown then
      local ok = pcall(function()
        local tags = {}
        for part in value:gmatch("[^+]+") do
          tags[#tags + 1] = SettingsSelectorControllerKeyBinding.PrepareInputTag(part, "None", "None")
        end
        row.controller.text:SetText(table.concat(tags, " + "))
      end)
      if ok then row.tppShownValue = shown end
    elseif row and not value:find("+", 1, true) then
      row.tppShownValue = nil
    end
  end
end

mod.nativeSettingsComboTick = function()
  local now = os.clock()
  local last = state.comboTickClock or now
  state.comboTickClock = now
  local wallDelta = math.max(0, math.min(now - last, 1.0))
  mod.callMethod(getScriptableSystem("TPPCameraSettingsRelay"), "CaptureTick", wallDelta)
  mod.nativeSettingsRefreshKeyText()
  mod.nativeSettingsGroupsSync()
end

mod.nativeSettingsBuild = function()
  local nativeSettings = GetMod("nativeSettings")
  if not nativeSettings or not nativeSettings.addTab then
    return
  end
  mod.nativeSettings = nativeSettings
  mod.nativeSettingsOpt = {}
  local O = mod.nativeSettingsOpt
  local T = TEXT
  nativeSettings.addTab("/tppCamera", "Immersive Third Person")

  nativeSettings.addSubcategory("/tppCamera/key", "Keys")
  local function keyRow(id, entry, current, applyKey)
    local row = nativeSettings.addKeyBinding("/tppCamera/key", entry[1], entry[2] .. " " .. T.keyNote,
      (current ~= "" and current) or "IK_None", "IK_None", false,
      function(v) mod.nativeSettingsApply(applyKey, v) end)
    row.defaultValue = nil
    O[id] = row
  end
  keyRow("toggleKey", T.bindToggle, config.nativeToggleKey, "toggleKey")
  keyRow("freelookKey", T.bindFreeLook, config.nativeFreelookKey, "freelookKey")
  keyRow("quickFppKey", T.bindQuickFpp, config.nativeQuickFppKey, "quickFppKey")
  keyRow("shoulderKey", T.bindShoulder, config.nativeShoulderKey, "shoulderKey")
  keyRow("frontKey", T.bindFront, config.nativeFrontKey, "frontKey")
  keyRow("profileNextKey", T.bindProfileNext, config.nativeProfileNextKey, "profileNextKey")
  keyRow("profilePrevKey", T.bindProfilePrev, config.nativeProfilePrevKey, "profilePrevKey")

  nativeSettings.addSubcategory("/tppCamera/profile", "Camera profiles")
  O.profileIdx = nativeSettings.addSelectorString("/tppCamera/profile", T.profile[1], T.profile[2],
    { "Camera 1", "Camera 2", "Camera 3", "Camera 4", "Camera 5" },
    config.cameraProfiles.active or 1, 1, function(v) mod.nativeSettingsApply("profileIdx", v) end)
  O.profileIdx.defaultValue = nil
  O.hotkeyCount = nativeSettings.addSelectorString("/tppCamera/profile", T.hotkeyCount[1], T.hotkeyCount[2],
    mod.profileLoadoutItems, (config.cameraProfiles.hotkeyCount or 5) - 1, 4,
    function(v) mod.nativeSettingsApply("hotkeyCount", v) end)

  nativeSettings.addSubcategory("/tppCamera/cam", "Camera position")
  local PD = mod.profileDefaults
  O.distance = nativeSettings.addRangeFloat("/tppCamera/cam", T.distance[1], T.distance[2], 1.0, 6.0, 0.05, "%.2f m",
    -(config.tppCamera.y or PD.y), -PD.y, function(v) mod.nativeSettingsApply("distance", v) end)
  O.height = nativeSettings.addRangeFloat("/tppCamera/cam", T.height[1], T.height[2], 0.8, 3.0, 0.05, "%.2f m",
    config.tppCamera.z or PD.z, PD.z, function(v) mod.nativeSettingsApply("height", v) end)
  O.side = nativeSettings.addRangeFloat("/tppCamera/cam", T.side[1], T.side[2], -1.5, 1.5, 0.05, "%.2f m",
    config.tppCamera.x or PD.x, PD.x, function(v) mod.nativeSettingsApply("side", v) end)
  O.fov = nativeSettings.addRangeInt("/tppCamera/cam", T.fov[1], T.fov[2], 20, 120, 1,
    math.floor((config.fov or PD.fov) + 0.5), PD.fov, function(v) mod.nativeSettingsApply("fov", v) end)
  O.orbitAngle = nativeSettings.addRangeFloat("/tppCamera/cam", T.shoulderAngle[1], T.shoulderAngle[2], -60.0, 60.0, 1.0, "%.0f deg",
    config.orbitAngle or PD.shoulder, PD.shoulder, function(v) mod.nativeSettingsApply("orbitAngle", v) end)
  O.vertical = nativeSettings.addRangeFloat("/tppCamera/cam", T.headAngle[1], T.headAngle[2], -30.0, 30.0, 1.0, "%.0f deg",
    config.verticalAngle or PD.vertical, PD.vertical, function(v) mod.nativeSettingsApply("vertical", v) end)

  nativeSettings.addSubcategory("/tppCamera/controls", "Controls")
  O.sens = nativeSettings.addRangeFloat("/tppCamera/controls", T.sensitivity[1], T.sensitivity[2], 0.2, 3.0, 0.05, "%.2fx",
    config.camera.sensitivityScale or PD.sens, PD.sens, function(v) mod.nativeSettingsApply("sens", v) end)
  O.invertX = nativeSettings.addSwitch("/tppCamera/controls", T.invertX[1], T.invertX[2],
    config.camera.invertX and true or false, false, function(v) mod.nativeSettingsApply("invertX", v) end)
  O.invertY = nativeSettings.addSwitch("/tppCamera/controls", T.invertY[1], T.invertY[2],
    config.camera.invertY and true or false, false, function(v) mod.nativeSettingsApply("invertY", v) end)

  nativeSettings.addSubcategory("/tppCamera/audio", "Audio")
  O.spatialAudio = nativeSettings.addSwitch("/tppCamera/audio", T.spatialAudio[1], T.spatialAudio[2],
    config.camera.spatialAudio and true or false, false, function(v) mod.nativeSettingsApply("spatialAudio", v) end)

  nativeSettings.addSubcategory("/tppCamera/motionprofile", "Motion profiles")
  O.motionProfileIdx = nativeSettings.addSelectorString("/tppCamera/motionprofile", T.motionProfile[1], T.motionProfile[2],
    mod.motionProfileItems, config.motionProfiles.active or 1, 1,
    function(v) mod.nativeSettingsApply("motionProfileIdx", v) end)
  O.motionProfileIdx.defaultValue = nil

  nativeSettings.addSubcategory("/tppCamera/motion", "Camera motion")
  O.motionEnabled = nativeSettings.addSwitch("/tppCamera/motion", T.motionEnabled[1], T.motionEnabled[2],
    config.cameraMotion.enabled and true or false, true, function(v) mod.nativeSettingsApply("motionEnabled", v) end)
  O.motionStrength = nativeSettings.addRangeFloat("/tppCamera/motion", T.motionStrength[1], T.motionStrength[2], 0.0, 5.0, 0.05, "%.2f",
    config.cameraMotion.motionStrength or 1.0, 1.0, function(v) mod.nativeSettingsApply("motionStrength", v) end)
  mod.nativeSettingsGroups.motionTail = { shown = false, rows = {
    { key = "dynamicDist", index = 3, build = function(optionalIndex)
        return nativeSettings.addSwitch("/tppCamera/motion", T.dynamicDist[1], T.dynamicDist[2],
          config.cameraMotion.dynamicDistance and true or false, true,
          function(v) mod.nativeSettingsApply("dynamicDist", v) end, optionalIndex)
      end, path = "/tppCamera/motion", label = T.dynamicDist[1] },
    { key = "cinematic", index = 4, build = function(optionalIndex)
        return nativeSettings.addSwitch("/tppCamera/motion", T.cinematic[1], T.cinematic[2],
          config.cameraMotion.cinematicMotion and true or false, true,
          function(v) mod.nativeSettingsApply("cinematic", v) end, optionalIndex)
      end, path = "/tppCamera/motion", label = T.cinematic[1] },
  } }
  mod.nativeSettingsGroupShown("motionTail", config.cameraMotion.enabled)

  nativeSettings.addSubcategory("/tppCamera/motionadvanced", "Advanced motion")
  O.motionAdvanced = nativeSettings.addSwitch("/tppCamera/motionadvanced", T.motionAdvanced[1], T.motionAdvanced[2],
    config.cameraMotion.advanced and true or false, false, function(v) mod.nativeSettingsApply("motionAdvanced", v) end)
  mod.nativeSettingsGroups.motion = { shown = false, rows = {} }
  for _, name in ipairs(mod.motionScalarOrder) do
    local scalar = mod.motionScalars[name]
    local lowest, highest, stepSize, format = mod.motionScalarRange(name)
    mod.nativeSettingsGroups.motion.rows[scalar[1]] = {
      key = name,
      index = 1 + scalar[1],
      build = function(optionalIndex)
        return nativeSettings.addRangeFloat("/tppCamera/motionadvanced", T[name][1], T[name][2], lowest, highest, stepSize, format,
          config.cameraMotion[name] or scalar[2], scalar[2],
          function(v) mod.nativeSettingsApply(name, v) end, optionalIndex)
      end,
      path = "/tppCamera/motionadvanced", label = T[name][1],
    }
  end
  mod.nativeSettingsGroupShown("motion", config.cameraMotion.advanced)

  nativeSettings.addSubcategory("/tppCamera/turn", "Movement")
  O.move360 = nativeSettings.addSwitch("/tppCamera/turn", T.move360[1], T.move360[2],
    config.camera.move360 and true or false, false, function(v) mod.nativeSettingsApply("move360", v) end)
  mod.nativeSettingsGroups.turn = { shown = false, rows = {
    { key = "turnOnMove", index = 2, build = function(optionalIndex)
        return nativeSettings.addSwitch("/tppCamera/turn", T.turnOnMove[1], T.turnOnMove[2],
          config.camera.turnToCameraOnMove and true or false, true,
          function(v) mod.nativeSettingsApply("turnOnMove", v) end, optionalIndex)
      end, path = "/tppCamera/turn", label = T.turnOnMove[1] },
  } }
  mod.nativeSettingsGroupShown("turn", not config.camera.move360)
  mod.nativeSettingsGroups.turnDuration = { shown = false, rows = {
    { key = "turnDur", after = { "move360", "turnOnMove" }, build = function(optionalIndex)
        return nativeSettings.addRangeFloat("/tppCamera/turn", T.turnDuration[1], T.turnDuration[2], 0.05, 2.0, 0.05,
          "%.2f s", config.camera.turnToCameraTurnSeconds or 0.30, 0.30,
          function(v) mod.nativeSettingsApply("turnDur", v) end, optionalIndex)
      end, path = "/tppCamera/turn", label = T.turnDuration[1] },
  } }
  mod.nativeSettingsGroupShown("turnDuration", config.camera.move360 or config.camera.turnToCameraOnMove)
  mod.nativeSettingsGroups.turnInPlace = { shown = false, rows = {
    { key = "turnInPlace", index = 4, build = function(optionalIndex)
        return nativeSettings.addSwitch("/tppCamera/turn", T.turnInPlace[1], T.turnInPlace[2],
          config.camera.turnInPlace and true or false, false,
          function(v) mod.nativeSettingsApply("turnInPlace", v) end, optionalIndex)
      end, path = "/tppCamera/turn", label = T.turnInPlace[1] },
  } }
  mod.nativeSettingsGroupShown("turnInPlace", not config.camera.move360 and config.camera.turnToCameraOnMove)
  O.stopFacing = nativeSettings.addSwitch("/tppCamera/turn", T.stopFacing[1], T.stopFacing[2],
    config.camera.stopFacing and true or false, true, function(v) mod.nativeSettingsApply("stopFacing", v) end)
  O.sprintAutoVault = nativeSettings.addSwitch("/tppCamera/turn", T.sprintAutoVault[1], T.sprintAutoVault[2],
    config.sprintAutoVault == true, false, function(v) mod.nativeSettingsApply("sprintAutoVault", v) end)

  nativeSettings.addSubcategory("/tppCamera/interact", "Interaction")
  O.pickupRange = nativeSettings.addRangeFloat("/tppCamera/interact", T.pickupRange[1], T.pickupRange[2], 1.0, 4.0, 0.1, "%.1fx",
    config.camera.pickupRange or 1.0, 1.0, function(v) mod.nativeSettingsApply("pickupRange", v) end)
  O.lootAssist = nativeSettings.addSwitch("/tppCamera/interact", T.lootAssist[1], T.lootAssist[2],
    config.autoPerspective.lootAssist and true or false, true, function(v) mod.nativeSettingsApply("lootAssist", v) end)

  nativeSettings.addSubcategory("/tppCamera/animations", "Animations")
  O.customAnims = nativeSettings.addSwitch("/tppCamera/animations", T.customAnims[1], T.customAnims[2],
    config.customAnimations ~= false, true, function(v) mod.nativeSettingsApply("customAnims", v) end)
  O.pickupAnim = nativeSettings.addSwitch("/tppCamera/animations", T.pickupAnim[1], T.pickupAnim[2],
    config.itemPickupAnim ~= false, true, function(v) mod.nativeSettingsApply("pickupAnim", v) end)
  O.idleBreak = nativeSettings.addSwitch("/tppCamera/animations", T.idleBreak[1], T.idleBreak[2],
    config.idleBreakAnim ~= false, true, function(v) mod.nativeSettingsApply("idleBreak", v) end)
  mod.nativeSettingsGroups.idleBreakTalk = { shown = false, rows = {
    { key = "idleBreakTalk", index = 4, build = function(optionalIndex)
        return nativeSettings.addSwitch("/tppCamera/animations", T.idleBreakTalk[1], T.idleBreakTalk[2],
          config.idleBreakTalk == true, false,
          function(v) mod.nativeSettingsApply("idleBreakTalk", v) end, optionalIndex)
      end, path = "/tppCamera/animations", label = T.idleBreakTalk[1] },
  } }
  mod.nativeSettingsGroupShown("idleBreakTalk", config.idleBreakAnim ~= false)
  O.sprintStop = nativeSettings.addSwitch("/tppCamera/animations", T.sprintStop[1], T.sprintStop[2],
    config.sprintStopAnim ~= false, true, function(v) mod.nativeSettingsApply("sprintStop", v) end)
  O.dashAirHold = nativeSettings.addSwitch("/tppCamera/animations", T.dashAirHold[1], T.dashAirHold[2],
    config.dashAirHold == true, false, function(v) mod.nativeSettingsApply("dashAirHold", v) end)

  nativeSettings.addSubcategory("/tppCamera/character", "Standing still")
  O.headLook = nativeSettings.addSwitch("/tppCamera/character", T.headLook[1], T.headLook[2],
    config.headLook and true or false, true, function(v) mod.nativeSettingsApply("headLook", v) end)
  O.headToNpc = nativeSettings.addSwitch("/tppCamera/character", T.headToNpc[1], T.headToNpc[2],
    config.headToNpc == true, false, function(v) mod.nativeSettingsApply("headToNpc", v) end)
  O.idleOrbit = nativeSettings.addSwitch("/tppCamera/character", T.idleOrbit[1], T.idleOrbit[2],
    config.idleOrbit and true or false, true, function(v) mod.nativeSettingsApply("idleOrbit", v) end)

  nativeSettings.addSubcategory("/tppCamera/ground", "Ground level")
  O.groundLevelEnabled = nativeSettings.addSwitch("/tppCamera/ground", T.groundLevelEnabled[1], T.groundLevelEnabled[2],
    config.camera.groundLevelEnabled and true or false, false,
    function(v) mod.nativeSettingsApply("groundLevelEnabled", v) end)
  mod.nativeSettingsGroups.ground = { shown = false, rows = {
    { key = "groundLevel", index = 2, build = function(optionalIndex)
        return nativeSettings.addRangeInt("/tppCamera/ground", T.groundLevel[1], T.groundLevel[2], -300, 300, 1,
          math.floor((config.camera.groundLevelMm or 0) + 0.5), 0,
          function(v) mod.nativeSettingsApply("groundLevelMm", v) end, optionalIndex)
      end, path = "/tppCamera/ground", label = T.groundLevel[1] },
  } }
  mod.nativeSettingsGroupShown("ground", config.camera.groundLevelEnabled)

  nativeSettings.addSubcategory("/tppCamera/holocall", "Holocall eyes")
  O.holocallEyes = nativeSettings.addSwitch("/tppCamera/holocall", T.holocallEyes[1], T.holocallEyes[2],
    config.holocallEyes == true, false, function(v) mod.nativeSettingsApply("holocallEyes", v) end)
  mod.nativeSettingsGroups.holocall = { shown = false, rows = {
    { key = "holocallEyesColor", index = 2, build = function(optionalIndex)
        return nativeSettings.addSelectorString("/tppCamera/holocall", T.holocallEyesColor[1], T.holocallEyesColor[2],
          mod.HOLOCALL_EYES_COLOURS, mod.holocallEyesColourIndex(config.holocallEyesColor), 1,
          function(v) mod.nativeSettingsApply("holocallEyesColor", v) end, optionalIndex)
      end, path = "/tppCamera/holocall", label = T.holocallEyesColor[1] },
  } }
  mod.nativeSettingsGroupShown("holocall", config.holocallEyes == true)

  nativeSettings.addSubcategory("/tppCamera/switch", "Perspective switch")
  O.switchAnim = nativeSettings.addSwitch("/tppCamera/switch", T.switchAnim[1], T.switchAnim[2],
    config.switchAnimation and true or false, true, function(v) mod.nativeSettingsApply("switchAnim", v) end)
  mod.nativeSettingsGroups.switchSpeed = { shown = false, rows = {
    { key = "speed", index = 2, build = function(optionalIndex)
        return nativeSettings.addRangeFloat("/tppCamera/switch", T.switchSpeed[1], T.switchSpeed[2], 0.5, 2.5, 0.05,
          "%.2fx", config.switchSpeedScale or PD.speed, PD.speed,
          function(v) mod.nativeSettingsApply("speed", v) end, optionalIndex)
      end, path = "/tppCamera/switch", label = T.switchSpeed[1] },
  } }
  mod.nativeSettingsGroupShown("switchSpeed", config.switchAnimation)
  O.rememberPersp = nativeSettings.addSwitch("/tppCamera/switch", T.rememberPersp[1], T.rememberPersp[2],
    config.rememberPerspective ~= false, true, function(v) mod.nativeSettingsApply("rememberPersp", v) end)

  nativeSettings.addSubcategory("/tppCamera/autopersp", "Automatic perspective")
  O.sceneTpp = nativeSettings.addSwitch("/tppCamera/autopersp", T.sceneTpp[1], T.sceneTpp[2],
    config.autoPerspective.sceneTpp == true, false, function(v) mod.nativeSettingsApply("sceneTpp", v) end)
  mod.nativeSettingsGroups.sceneScope = { shown = false, rows = {
    { key = "sceneTppScope", index = 2, build = function(optionalIndex)
        return nativeSettings.addSelectorString("/tppCamera/autopersp", T.sceneTppScope[1], T.sceneTppScope[2],
          mod.sceneTppScopeItems, (config.autoPerspective.sceneTppScope == 2) and 2 or 1, 1,
          function(v) mod.nativeSettingsApply("sceneTppScope", v) end, optionalIndex)
      end, path = "/tppCamera/autopersp", label = T.sceneTppScope[1] },
  } }
  mod.nativeSettingsGroupShown("sceneScope", config.autoPerspective.sceneTpp == true)
  O.interactionTpp = nativeSettings.addSwitch("/tppCamera/autopersp", T.interactionTpp[1], T.interactionTpp[2],
    config.autoPerspective.interactionTpp == true, false, function(v) mod.nativeSettingsApply("interactionTpp", v) end)
  O.elevatorTpp = nativeSettings.addSwitch("/tppCamera/autopersp", T.elevatorTpp[1], T.elevatorTpp[2],
    config.autoPerspective.elevatorTpp == true, false, function(v) mod.nativeSettingsApply("elevatorTpp", v) end)
  O.alertTpp = nativeSettings.addSwitch("/tppCamera/autopersp", T.alertTpp[1], T.alertTpp[2],
    config.autoPerspective.alertTpp == true, false, function(v) mod.nativeSettingsApply("alertTpp", v) end)
  O.scannerFpp = nativeSettings.addSwitch("/tppCamera/autopersp", T.scannerFpp[1], T.scannerFpp[2],
    config.autoPerspective.scannerFpp and true or false, false, function(v) mod.nativeSettingsApply("scannerFpp", v) end)

  nativeSettings.addSubcategory("/tppCamera/body", "Body sliders")
  O.bodySlidersEnabled = nativeSettings.addSwitch("/tppCamera/body", T.bodySlidersEnabled[1], T.bodySlidersEnabled[2],
    config.bodySliders.enabled and true or false, false, function(v) mod.nativeSettingsApply("bodySlidersEnabled", v) end)
  mod.nativeSettingsBody = { shown = false, notify = false, subs = {} }
  if not mod.nativeSettingsBodyShown(config.bodySliders.enabled) then
    state.nativeSettingsGroupsDirty = true
  end

  if nativeSettings.registerRestoreDefaultsCallback then
    pcall(function()
      nativeSettings.registerRestoreDefaultsCallback("/tppCamera", true, function()
        mod.restoreDefaults("native settings")
      end)
    end)
  end

end

mod.nativeSettingsSnapshot = function()
  local snapshot = {
    distance = -(mod.profileBlendChosen("y") or -1.5), height = mod.profileBlendChosen("z"),
    side = mod.profileBlendChosen("x"),
    fov = math.floor((mod.profileBlendChosen("fov") or 60) + 0.5), orbitAngle = mod.profileBlendChosen("shoulder"),
    idleOrbit = config.idleOrbit and true or false,
    invertX = config.camera.invertX and true or false, invertY = config.camera.invertY and true or false,
    spatialAudio = config.camera.spatialAudio and true or false,
    apiAccess = config.apiAccess == true,
    profileIdx = config.cameraProfiles.active or 1,
    hotkeyCount = (config.cameraProfiles.hotkeyCount or 5) - 1,
    vertical = mod.profileBlendChosen("vertical") or 0.0,
    sens = config.camera.sensitivityScale or 1.0,
    speed = config.switchSpeedScale or 1.0,
    headLook = config.headLook and true or false,
    headToNpc = config.headToNpc == true,
    turnOnMove = config.camera.turnToCameraOnMove and true or false,
    turnDur = config.camera.turnToCameraTurnSeconds or 0.30,
    turnInPlace = config.camera.turnInPlace and true or false,
    move360 = config.camera.move360 and true or false,
    stopFacing = config.camera.stopFacing and true or false,
    pickupRange = config.camera.pickupRange or 1.0,
    switchAnim = config.switchAnimation and true or false,
    customAnims = config.customAnimations ~= false,
    pickupAnim = config.itemPickupAnim ~= false,
    idleBreak = config.idleBreakAnim ~= false,
    idleBreakTalk = config.idleBreakTalk == true,
    sprintStop = config.sprintStopAnim ~= false,
    dashAirHold = config.dashAirHold == true,
    sprintAutoVault = config.sprintAutoVault == true,
    rememberPersp = config.rememberPerspective ~= false,
    nSwitch = config.notify.switchConfirm and true or false,
    nBlock = config.notify.cameraBlocked and true or false,
    nFault = config.notify.faults and true or false,
    nProfile = config.notify.profileSwitch ~= false,
    motionEnabled = config.cameraMotion.enabled and true or false,
    motionStrength = config.cameraMotion.motionStrength,
    dynamicDist = config.cameraMotion.dynamicDistance and true or false,
    cinematic = config.cameraMotion.cinematicMotion and true or false,
    motionAdvanced = config.cameraMotion.advanced and true or false,
    groundLevelEnabled = config.camera.groundLevelEnabled and true or false,
    groundLevel = math.floor((config.camera.groundLevelMm or 0) + 0.5),
    holocallEyes = config.holocallEyes == true,
    holocallEyesColor = mod.holocallEyesColourIndex(config.holocallEyesColor),
    idleSway = config.cameraMotion.idleSway, walkBob = config.cameraMotion.walkBob,
    jogBob = config.cameraMotion.jogBob, walkShake = config.cameraMotion.walkShake,
    jogShake = config.cameraMotion.jogShake, sprintShake = config.cameraMotion.sprintShake,
    accelTilt = config.cameraMotion.accelTilt, landingShake = config.cameraMotion.landingShake,
    slideTilt = config.cameraMotion.slideTilt, walkPull = config.cameraMotion.walkPull,
    jogPull = config.cameraMotion.jogPull, sprintPull = config.cameraMotion.sprintPull,
    motionProfileIdx = config.motionProfiles.active or 1,
    lootAssist = config.autoPerspective.lootAssist and true or false,
    scannerFpp = config.autoPerspective.scannerFpp and true or false,
    sceneTpp = config.autoPerspective.sceneTpp == true,
    sceneTppScope = (config.autoPerspective.sceneTppScope == 2) and 2 or 1,
    interactionTpp = config.autoPerspective.interactionTpp == true,
    elevatorTpp = config.autoPerspective.elevatorTpp == true,
    alertTpp = config.autoPerspective.alertTpp == true,
    bodySlidersEnabled = config.bodySliders.enabled and true or false,
    bodyEdit = (config.bodySliders.editGender == "Female") and 2 or 1,
  }
  local edited = mod.bodySetOf(config.bodySliders.editGender)
  for _, slider in ipairs(mod.bodySliderRoster) do
    snapshot[slider.key] = (edited[slider.key] or 0.0) * (slider.display or 1)
  end
  return snapshot
end

mod.nativeSettingsPush = function(prev)
  local nativeSettings, O = mod.nativeSettings, mod.nativeSettingsOpt
  local mirror = nativeSettings and nativeSettings.setOption and O
  local now = mod.nativeSettingsSnapshot()
  for key, value in pairs(now) do
    if prev[key] ~= nil and prev[key] ~= value then
      if mirror and O[key] then
        mod.nativeSettingsSuppress = true
        pcall(function() nativeSettings.setOption(O[key], value) end)
        mod.nativeSettingsSuppress = false
      end
      mod.nativeSettingsMarkDirty()
    end
  end
end

mod.nativeSettingsSaveTick = function(delta)
  if not mod.nativeSettingsDirty then return end
  mod.nativeSettingsSaveTimer = (mod.nativeSettingsSaveTimer or 0) + (delta or 0)
  if mod.nativeSettingsSaveTimer >= 2.5 then
    mod.nativeSettingsDirty = false
    mod.nativeSettingsSaveTimer = 0
    saveSettings()
  end
end

mod.consumeProfileStep = function(relay)
  local ok, step = mod.callMethod(relay, "ConsumePendingProfileStep")
  step = ok and tonumber(step) or nil
  if step and step ~= 0 then
    mod.profileStep(step > 0 and 1 or -1, "native key")
  end
end

mod.pollNativeToggle = function(delta)
  local relay = getScriptableSystem("TPPCameraSettingsRelay")
  if not relay or not relay.ConsumePendingToggle then return end
  if (config.nativeQuickFppKey or "") ~= "" then
    local okQ, heldQ = mod.callMethod(relay, "IsQuickFppHeld")
    if okQ then
      heldQ = heldQ and true or false
      if heldQ ~= (state.nativeSettingsQuickFppHeld or false) then
        state.nativeSettingsQuickFppHeld = heldQ
        mod.updateQuickFppHeld("native key")
      end
    end
  elseif state.nativeSettingsQuickFppHeld then
    state.nativeSettingsQuickFppHeld = false
    mod.updateQuickFppHeld("native key unbound")
  end
  if (config.nativeShoulderKey or "") ~= "" and state.enabled then
    local okS, heldS = mod.callMethod(relay, "IsShoulderHeld")
    if okS then
      heldS = heldS and true or false
      if heldS ~= (state.nativeSettingsShoulderHeld or false) then
        state.nativeSettingsShoulderHeld = heldS
        mod.updateShoulderHeld()
      end
    end
  elseif state.nativeSettingsShoulderHeld then
    state.nativeSettingsShoulderHeld = false
    mod.updateShoulderHeld()
  end
  if (config.nativeFrontKey or "") ~= "" and state.enabled then
    local okF, heldF = mod.callMethod(relay, "IsFrontHeld")
    if okF then
      heldF = heldF and true or false
      if heldF ~= (state.nativeSettingsFrontHeld or false) then
        state.nativeSettingsFrontHeld = heldF
        mod.updateFrontHeld()
      end
    end
  elseif state.nativeSettingsFrontHeld then
    state.nativeSettingsFrontHeld = false
    mod.updateFrontHeld()
  end
  if (config.nativeFreelookKey or "") ~= "" then
    local okHeld, held = mod.callMethod(relay, "IsFreelookHeld")
    if okHeld then
      held = held and true or false
      if held ~= (state.nativeSettingsFreeLookHeld or false) then
        state.nativeSettingsFreeLookHeld = held
        state.freeLookHeld = (state.cetFreeLookHeld or state.nativeSettingsFreeLookHeld) and true or false
      end
    end
  elseif state.nativeSettingsFreeLookHeld then
    state.nativeSettingsFreeLookHeld = false
    state.freeLookHeld = (state.cetFreeLookHeld or false) and true or false
  end
  local profileKeysBound = (config.nativeProfileNextKey or "") ~= "" or (config.nativeProfilePrevKey or "") ~= ""
  if profileKeysBound then
    mod.consumeProfileStep(relay)
  end
  state.nativeSettingsToggleTimer = (state.nativeSettingsToggleTimer or 0) + (delta or 0)
  if state.nativeSettingsToggleTimer < 0.15 then return end
  state.nativeSettingsToggleTimer = 0
  mod.pushRawKey(relay)
  if not profileKeysBound then
    mod.consumeProfileStep(relay)
  end
  local ok, pending = mod.callMethod(relay, "ConsumePendingToggle")
  if not ok or pending ~= true then return end
  autoTppHandleToggle()
end

mod.applyHeadLookGate = function(player, active, reason, quiet)
  if not player or not AnimationControllerComponent
     or not AnimationControllerComponent.ApplyFeature then
    return false
  end
  local on = active and true or false
  local cn = mod.cnTppHeadLook
  if cn == nil then
    cn = makeCName("TPPHeadLook")
    mod.cnTppHeadLook = cn
  end
  local feature = on and state.headLookFeatureOn or nil
  if feature == nil then
    local okF, made = safeCallQuiet(NewObject, "gameAnimFeature_TPPRepresentation")
    if not okF or not made then return false end
    if not pcall(function() made.IsActive = on end) then return false end
    feature = made
    if on then state.headLookFeatureOn = made end
  end
  local okA = safeCallQuiet(AnimationControllerComponent.ApplyFeature, player, cn, feature)
  if not okA and on then
    state.headLookFeatureOn = nil
  end
  return okA and true or false
end

mod.setVanillaLookAtSuppress = function(active, reason)
  local ok, res = safeCallQuiet(function()
    local bridge = getScriptableSystem("TPPCameraVisibleRenderBridge")
    if not bridge or not bridge.SetTppLookAtSuppress then return nil end
    return bridge:SetTppLookAtSuppress(active and true or false)
  end)
  return ok and res or nil
end

mod.headLookActiveStatus = {
  ["HEADLOOK=started"] = true,
  ["HEADLOOK=already_active"] = true,
}

mod.headLookStart = function(reason)
  local system = getScriptableSystem("TPPCameraHeadLook")
  if not system or not system.HeadLookStart then return nil end
  local gatePlayer = getPlayer()
  if gatePlayer then mod.applyHeadLookGate(gatePlayer, true, reason or "engage") end
  local ok, res = pcall(function() return system:HeadLookStart() end)
  local status = (ok and res ~= nil) and tostring(res) or "HEADLOOK=call_failed"
  state.headLookActive = mod.headLookActiveStatus[status] == true
  if state.headLookActive then state.headLookHeld = false end
  return status
end

mod.headLookStop = function(reason, force)
  if not force and not state.headLookActive then return nil end
  local system = getScriptableSystem("TPPCameraHeadLook")
  if not system or not system.HeadLookStop then
    state.headLookActive = false
    state.headLookHeld = false
    return nil
  end
  local ok, res = pcall(function() return system:HeadLookStop() end)
  local status = (ok and res ~= nil) and tostring(res) or "HEADLOOK=call_failed"
  if status == "HEADLOOK=stopped_deferred" then
    return status
  end
  state.headLookActive = false
  state.headLookHeld = false
  state.headLookStallSince = nil
  return status
end

mod.headLookHeldStatus = {
  ["HEADLOOK=released"] = true,
  ["HEADLOOK=held"] = true,
  ["HEADLOOK=hold_started"] = true,
}

mod.headLookRelease = function(reason)
  local system = getScriptableSystem("TPPCameraHeadLook")
  if not system or not system.HeadLookRelease then
    return mod.headLookStop(reason, state.headLookHeld == true)
  end
  local ok, res = pcall(function() return system:HeadLookRelease() end)
  local status = (ok and res ~= nil) and tostring(res) or "HEADLOOK=call_failed"
  if status == "HEADLOOK=release_deferred" then
    return status
  end
  state.headLookActive = false
  state.headLookHeld = mod.headLookHeldStatus[status] == true
  state.headLookStallSince = nil
  return status
end

mod.headLookConversation = function(on)
  local want = on and true or false
  local system = getScriptableSystem("TPPCameraHeadLook")
  if not system then return nil end
  if system.SetConversationLook == nil then
    state.headToNpcSent = want
    return nil
  end
  local ok, res = pcall(system.SetConversationLook, system, want)
  if ok and res ~= nil then state.headToNpcSent = want end
  return ok and res or nil
end

mod.headLookConvLive = function(system)
  local live = false
  if config.headToNpc == true and system ~= nil and system.ConversationLive ~= nil then
    local ok, res = pcall(system.ConversationLive, system)
    live = (ok and res == true) and true or false
  end
  return live
end

mod.headLookWatch = function(on)
  local want = on and true or false
  local system = getScriptableSystem("TPPCameraHeadLook")
  if not system or system.SetConversationWatch == nil then
    state.idleBreakWatchSent = want
    return nil
  end
  local ok, res = pcall(system.SetConversationWatch, system, want)
  if ok and res ~= nil then state.idleBreakWatchSent = want end
  return ok and res or nil
end

mod.headLookTalkLive = function(system)
  local heard = false
  if system ~= nil and system.ConversationHeard ~= nil then
    local ok, res = pcall(system.ConversationHeard, system)
    heard = (ok and res == true) and true or false
  end
  return heard
end

mod.headLookAddon = function(system, open)
  local look = mod.apiLook
  if look == nil then return false end
  if system == nil or system.SetAddonTarget == nil then
    look.aim = nil
    return false
  end
  if look.kind == 0 then
    if state.headLookAddonSent ~= false and look.name ~= nil and getPlayer() ~= nil then
      local okClear = pcall(system.SetAddonTarget, system, 0, 0, 0, 0, 0, 0, look.name)
      if okClear then state.headLookAddonSent = false end
    end
    look.aim = nil
    return false
  end
  if not open then return false end
  local ok, aim = pcall(system.SetAddonTarget, system, look.kind, look.hi, look.lo, look.x, look.y, look.z, look.name)
  if not ok or type(aim) ~= "number" then
    look.aim = nil
    return false
  end
  state.headLookAddonSent = true
  look.aim, look.aimOwner = aim, look.owner
  return aim == 1
end

mod.physicallyMoving = function()
  if not state.physMoveOk then return nil end
  local age = (state.modClock or 0) - (state.physMoveAt or 0)
  if age < 0 or age > 0.75 then return nil end
  return state.physMoveMoving and true or false
end

mod.headLookIdleStates = nil

mod.headLookIdleResolve = function()
  local known = mod.headLookIdleStates
  if known ~= nil then return known end
  local function usable(a, b)
    return type(a) == "number" and type(b) == "number" and a ~= b and a ~= 0 and b ~= 0
  end
  local stand = autoEnumInt("gamePSMDetailedLocomotionStates", "Stand", nil)
  local crouch = autoEnumInt("gamePSMDetailedLocomotionStates", "Crouch", nil)
  if not usable(stand, crouch) then
    stand, crouch = mod.psmDetailed.Stand, mod.psmDetailed.Crouch
  end
  if not usable(stand, crouch) then
    mod.headLookIdleStates = false
    return false
  end
  mod.headLookIdleStates = { stand = stand, crouch = crouch }
  return mod.headLookIdleStates
end

mod.statusEffectStateNames = { "Stunned", "VehicleKnockdown", "Knockdown" }
mod.playerInStatusEffectState = function(player)
  local seq = state.frameSeq or 0
  if state.statusEffectStateSeq == seq then return state.statusEffectStateValue end
  local value = false
  if player ~= nil then
    local names = mod.statusEffectStateNames
    for i = 1, #names do
      local ok, has = mod.callGlobal(StatusEffectSystem, "ObjectHasStatusEffectOfTypeName", player, names[i])
      if ok and has == true then
        value = true
        break
      end
    end
  end
  state.statusEffectStateSeq, state.statusEffectStateValue = seq, value
  return value
end

mod.headLookStanceIdle = function(player, detailed, states)
  if states and detailed ~= nil and detailed ~= states.stand and detailed ~= states.crouch then return false end
  if mod.knockdownHoldsOrbit() then return false end
  return not mod.playerInStatusEffectState(player)
end

mod.updateHeadLookIdleGate = function()
  if not state.enabled then return end
  if config.headLook == false and config.headToNpc ~= true and not (mod.apiLook ~= nil and mod.apiLook.kind ~= 0) then
    if state.headLookIdleGate ~= nil then state.headLookIdleGate = nil end
    return
  end
  local states = mod.headLookIdleResolve()
  if not states then return end
  local player = getPlayer()
  if not player then return end
  local detailed = autoReadPsmInt(player, "LocomotionDetailed")
  local allowed = mod.headLookStanceIdle(player, detailed, states)
  if allowed == (state.headLookIdleGate ~= false) then return end
  state.headLookIdleGate = allowed
  if allowed then return end
  if state.headLookActive and mod.applyHeadLookGate(player, false, "not idle", true) then
    state.headGateOn = false
    state.headGateOffAt = nil
  end
end

mod.headLookTick = function(delta)
  state.headLookTimer = (state.headLookTimer or 0) + (delta or 0)
  if state.headLookTimer < 0.25 then return end
  state.headLookTimer = 0
  local player = getPlayer()
  if state.enabled and player then
    mod.applyTppRepFeatureTrue(player, "plane gate re-assert", true)
  end
  local repairBase = state.enabled and state.autoPerspective.override == "none"
  local system = getScriptableSystem("TPPCameraHeadLook")
  if (config.headToNpc == true or state.headToNpcSent ~= false) and (state.modClock or 0) >= (state.headToNpcAt or 0) then
    state.headToNpcAt = (state.modClock or 0) + 1.0
    mod.headLookConversation(config.headToNpc == true)
  end
  local talkWant = config.idleBreakTalk == true and config.idleBreakAnim ~= false
  if (talkWant or state.idleBreakWatchSent ~= false) and (state.modClock or 0) >= (state.idleBreakWatchAt or 0) then
    state.idleBreakWatchAt = (state.modClock or 0) + 1.0
    mod.headLookWatch(talkWant)
  end
  if talkWant and state.enabled and player then
    local heard = mod.headLookTalkLive(system)
    if heard ~= (state.idleBreakTalkLive == true) then
      state.idleBreakTalkLive = heard
      mod.setTppIdleBreakGate(player)
    end
  elseif state.idleBreakTalkLive then
    state.idleBreakTalkLive = false
    if state.enabled and player then mod.setTppIdleBreakGate(player) end
  end
  local addonLive = mod.headLookAddon(system, repairBase)
  local cameraFollow = config.headLook ~= false and (state.autoPerspective.sceneLiveTier or 0) == 0
  local base = repairBase and (cameraFollow or mod.headLookConvLive(system) or addonLive)
    and state.headLookIdleGate ~= false
  local okVel, moving = false, false
  if repairBase then
    local v = mod.playerFrameRead(player, "GetVelocity")
    if v then
      okVel = true
      local vx, vy = v.x or 0, v.y or 0
      moving = ((vx * vx) + (vy * vy)) > 0.10
    end
  end
  state.physMoveAt = state.modClock or 0
  state.physMoveOk = okVel and true or false
  state.physMoveMoving = (okVel and moving) and true or false
  if okVel and moving then
    state.headLookStillTicks = 0
  elseif okVel then
    state.headLookStillTicks = (state.headLookStillTicks or 0) + 1
    if state.headLookStillTicks >= 3 and state.movementActive then
      state.movementActive = false
      mod.clearDigitalMoveLatches("velocity re-arm")
    end
  else
    state.headLookStillTicks = 0
  end
  local want = base and not state.movementActive and not (okVel and moving)
  local mounted = (player ~= nil) and (autoReadMountedVehicle(player) and true or false) or false
  local driver = (system ~= nil) and (system.HeadLookRetarget ~= nil)
  if driver and system.HeadLookHeartbeat ~= nil then
    pcall(system.HeadLookHeartbeat, system)
  end
  if driver then
    local keep = base and (player ~= nil) and not mounted
    if want and not state.headLookActive then
      mod.headLookStart("engage")
    elseif want and state.headLookActive then
      local ok, res = pcall(system.HeadLookRetarget, system)
      local status = (ok and res ~= nil) and tostring(res) or "HEADLOOK=call_failed"
      if status == "HEADLOOK=inactive" or status == "HEADLOOK=pending_accept" then
        local now = state.modClock or 0
        state.headLookStallSince = state.headLookStallSince or now
        local stalled = now - state.headLookStallSince
        local lastCycle = state.headLookStallCycleAt
        if stalled > 2.0 and (lastCycle == nil or (now - lastCycle) >= 5.0) then
          state.headLookStallCycleAt = now
          mod.headLookStop("stall watchdog")
          mod.headLookStart("stall watchdog")
        end
      else
        state.headLookStallSince = nil
      end
    elseif keep then
      if state.headLookActive or not state.headLookHeld then
        mod.headLookRelease(state.headLookActive and "release" or "hold")
      end
    elseif state.headLookActive or state.headLookHeld then
      mod.headLookStop("release", true)
    end
  end
  if player then
    local desired = (state.headLookActive == true) or mounted
    if desired then
      state.headGateOffAt = nil
      if mod.applyHeadLookGate(player, true, mounted and "mounted" or "engaged", state.headGateOn == true) then
        state.headGateOn = true
      end
    elseif state.headGateOn then
      if not state.headGateOffAt then
        state.headGateOffAt = (state.modClock or 0) + 1.0
      elseif (state.modClock or 0) >= state.headGateOffAt then
        if mod.applyHeadLookGate(player, false, "released (post-blend)") then
          state.headGateOn = false
          state.headGateOffAt = nil
        end
      end
    end
  end
end

registerForEvent("onInit", function()
  mod.captureConsumableTiming()
  loadSettings()
  pcall(mod.noteLegacyPlugins)
  pcall(mod.nativeSettingsBuild)
  observePlayerActions()
  mod.observeUiReady()
  mod.observeTakeOverControl()
  mod.observeLoads()
  mod.observeMirrorScreen()
  pcall(mod.observeMirrorReplicas)
  mod.applyConsumableTiming("FPP", "init")
end)

registerForEvent("onOverlayOpen", function()
  state.overlayOpen = true
  mod.overlayBackupsRead = nil
  local m360 = state.move360
  m360.keyF, m360.keyB, m360.keyL, m360.keyR = 0, 0, 0, 0
  state.gameCameraHeldKeys, state.gameCameraHeldCount = nil, 0
  state.cetFreeLookHeld = false
  state.freeLookHeld = state.nativeSettingsFreeLookHeld and true or false
  state.cetShoulderHeld = false
  pcall(mod.updateShoulderHeld)
  state.cetFrontHeld = false
  pcall(mod.updateFrontHeld)
  state.cetQuickFppHeld = false
  pcall(mod.updateQuickFppHeld, "overlay open")
end)

registerForEvent("onOverlayClose", function()
  state.overlayOpen = false
  mod.overlaySearch, mod.overlayMatch = nil, nil
  saveSettings()
end)

mod.updateTppMaintenance = function(delta)
  local tppCamera = getTppCamera(getPlayer())
  if tppCamera then
    setCameraFov(tppCamera)
  end

  state.cameraVerifyTimer = state.cameraVerifyTimer + (delta or 0)
  if state.cameraVerifyTimer >= 1 then
    state.cameraVerifyTimer = 0
    verifyCameraState("periodic TPP update", true)
  end

  updateNativeBodyReadiness(delta)
  updateBodyStackWatchdog(delta)
end

mod.updateSceneWrapper = function(delta)
  local ap = state.autoPerspective
  if ap.override ~= "scene" then
    state.sceneWrapperTimer = nil
    if state.sceneWrapperUp then
      state.sceneWrapperUp = false
      local player = getPlayer()
      if player and not state.enabled then
        setTppCustomAnims(player, false, "scene rule end", true)
        state.fppWrapperOwed = true
        state.fppWrapperQueued = 0
        state.fppWrapperTimer = 0
      end
    end
    return
  end
  state.sceneWrapperTimer = (state.sceneWrapperTimer or 0) + (delta or 0)
  if state.sceneWrapperTimer < 0.1 then
    return
  end
  state.sceneWrapperTimer = 0
  if state.takeoverFppHandoff then
    return
  end
  local player = getPlayer()
  if not player then
    return
  end
  local up = false
  if ap.userWantsTpp then
    local okRep, rep = mod.bridgeCall("TppRepresentationActive")
    up = okRep and rep == true
    if up then up = mod.liveSwitchRead(player) == "TPP" end
  end
  if ap.montageLive then up = false end
  if up == (state.sceneWrapperUp == true) then
    return
  end
  if setTppCustomAnims(player, up, "scene rule", true) then
    state.sceneWrapperUp = up
  end
end

mod.updateFppWrapperReassert = function(delta)
  if not state.fppWrapperOwed or state.sceneWrapperUp then
    return
  end
  state.fppWrapperTimer = (state.fppWrapperTimer or 0) + (delta or 0)
  if state.fppWrapperTimer < 1 then
    return
  end
  state.fppWrapperTimer = 0
  if state.takeoverFppHandoff or state.sessionGapActive then
    return
  end
  if autoReadPhotoMode() then
    return
  end
  if state.sessionResumedAt ~= nil and ((state.modClock or 0) - state.sessionResumedAt) < 2.0 then
    return
  end
  local player = getPlayer()
  if not player or not setTppCustomAnims(player, false, "fpp re-assert", true) then
    return
  end
  local puppet = mod.spatialAudioPuppetKey(player) or "?"
  if puppet ~= state.fppWrapperPuppet then
    state.fppWrapperPuppet = puppet
    state.fppWrapperQueued = 0
  end
  state.fppWrapperQueued = (state.fppWrapperQueued or 0) + 1
  if state.fppWrapperQueued >= 2 then
    state.fppWrapperOwed = false
  end
end

registerForEvent('onUpdate', function(delta)
  mod.pluginHeartbeat(delta)
  state.frameClock = (state.frameClock or 0) + math.max(delta or 0, 0)
  state.frameSeq = (state.frameSeq or 0) + 1
  local okMenu, inMenuNow = pcall(isPlayerInAnyMenu)
  if not okMenu then inMenuNow = false end
  state.menuHeld = inMenuNow and not state.overlayOpen and not state.photoModeWasActive
  if not state.menuHeld then
    state.modClock = (state.modClock or 0) + math.max(delta or 0, 0)
  end
  if state.menuWasOpen and not inMenuNow then
    guardStep("menuCloseResync", mod.clearDigitalMoveLatches, "menu close")
  end
  state.menuWasOpen = inMenuNow
  guardStep("nativeSettingsSaveTick", mod.nativeSettingsSaveTick, delta)
  guardStep("pollNativeToggle", mod.pollNativeToggle, delta)
  if inMenuNow or state.overlayOpen then
    state.comboTickTail = 0.5
  elseif (state.comboTickTail or 0) > 0 then
    state.comboTickTail = state.comboTickTail - math.max(delta or 0, 0)
  end
  if (state.frameSeq % 6) == 0 and (inMenuNow or state.overlayOpen or (state.comboTickTail or 0) > 0) then
    guardStep("nativeSettingsComboTick", mod.nativeSettingsComboTick)
  end
  if not state.turnWindowStartCleared then
    state.turnWindowStartTries = (state.turnWindowStartTries or 0) + 1
    state.turnWindowStartCleared = (mod.turnWindowSet(false)
      or (state.turnWindowStartTries >= 600)) and true or false
  end
  guardStep("updateHeadLookIdleGate", mod.updateHeadLookIdleGate)
  guardStep("headLookTick", mod.headLookTick, delta)
  guardStep("vaultSprintTick", mod.vaultSprintTick)
  guardStep("fallCommitTick", mod.fallCommitTick, delta)
  guardStep("dashAirReleaseTick", mod.dashAirReleaseTick)
  if state.pendingFaultNotice then
    state.faultNotifyTimer = (state.faultNotifyTimer or 0) + (delta or 0)
    if state.faultNotifyTimer >= 5.0 then
      state.faultNotifyTimer = 0
      guardStep("notifyFaultTick", mod.notifyFaultTick)
    end
  end
  if state.enabled or state.photoModeWasActive then
    state.photoModePollTimer = (state.photoModePollTimer or 0) + (delta or 0)
    if state.photoModePollTimer >= 0.15 then
      state.photoModePollTimer = 0
      local okPhoto, photoModeNow = pcall(autoReadPhotoMode)
      if not okPhoto then photoModeNow = false end
      if state.photoModeWasActive and not photoModeNow and state.enabled then
        state.photoModeHeadRestore = { at = (state.modClock or 0) + 0.10, passes = 0 }
      end
      state.photoModeWasActive = photoModeNow
    end
  end
  guardStep("updatePhotoModeHeadRestore", mod.updatePhotoModeHeadRestore)

  guardStep("updateSessionGuard", updateSessionGuard, delta)
  guardStep("sceneRedirect", mod.sceneRedirectTick)
  guardStep("liveSwitch", mod.liveSwitchTick)
  guardStep("updateTakeoverHandoff", mod.updateTakeoverHandoff, delta)
  guardStep("updateAutoPerspective", updateAutoPerspective, delta)
  if not state.menuHeld then
    guardStep("updateCameraTransition", updateCameraTransition, delta)
  end
  guardStep("updateApi", mod.apiTick, delta)
  if not state.menuHeld then
    guardStep("updateLootAssist", updateLootAssist, delta)
    guardStep("updateProfileBlend", mod.updateProfileBlend, delta)
  end
  guardStep("updateMove360", mod.updateMove360Step, delta)
  guardStep("updatePickupRange", mod.updatePickupRangeStep, delta)
  guardStep("updateArmHeal", mod.updateArmHeal)
  if not state.menuHeld then
    guardStep("updateThirdPersonCamera", updateThirdPersonCamera, delta)
  end
  guardStep("updateForwardLock", mod.updateForwardLockStep)
  guardStep("updateHeadGuard", mod.updateHeadGuard)
  guardStep("updateGroundLevel", mod.updateGroundLevel)
  guardStep("updateBodySliders", mod.updateBodySliders)
  guardStep("updateSpatialAudio", mod.updateSpatialAudio)
  guardStep("updateHolocallEyes", mod.updateHolocallEyes)
  guardStep("updatePendingFppCleanup", updatePendingFppCleanup, delta)
  guardStep("updateTppDeactivate", mod.updateTppDeactivate, delta)
  guardStep("updateFppRestoreWatchdog", updateFppRestoreWatchdog, delta)
  guardStep("updateTppRepReassert", updateTppRepReassert, delta)
  guardStep("updateMirrorHeadVerify", updateMirrorHeadVerify, delta)
  guardStep("updateFacialMute", updateFacialMute, delta)
  guardStep("updatePendingTppAnimPoke", updatePendingTppAnimPoke, delta)
  guardStep("updateItemPickupPulse", updateItemPickupPulse, delta)
  guardStep("updateConsumableIdle", mod.updateConsumableIdle, delta)
  guardStep("updateDependencyGuard", updateDependencyGuard, delta)

  if state.enabled then
    guardStep("tppMaintenance", mod.updateTppMaintenance, delta)
  else
    if state.autoPerspective.override == "scene" or state.sceneWrapperUp then
      guardStep("sceneWrapper", mod.updateSceneWrapper, delta)
    end
    guardStep("fppWrapperReassert", mod.updateFppWrapperReassert, delta)
  end
end)

local UI = {
  LABEL_COLUMN = 210,
  MIN_CONTROL = 120,
  FIRST_WIDTH = 520,
  MIN_WIDTH = 480,
  FIRST_HEIGHT = 680,
  MIN_HEIGHT = 480,
  FOOTER_MARGIN = 48,
  MIN_PAGE = 100,
  INDENT = 10,
  TAB_PAD = 21,
  TAB_GAP = 8,
}

UI.ICONS = {
  Camera = "Camera", Motion = "Motion", Movement = "Run", Character = "Human", Perspective = "Eye",
  Body = "HumanEdit", General = "Cog", Backups = "ContentSave",
  ["Camera profiles"] = "Layers", ["Camera position"] = "AxisArrow", ["Audio"] = "VolumeHigh", ["Controls"] = "Mouse",
  ["Camera motion"] = "Motion", ["Motion profiles"] = "Layers", ["Advanced motion"] = "Tune",
  ["Interaction"] = "GestureTap",
  ["Animations"] = "Animation", ["Standing still"] = "Human", ["Ground level"] = "Stairs", ["Holocall eyes"] = "Eye",
  ["Perspective switch"] = "SwapHorizontal", ["Automatic perspective"] = "CameraSwitch",
  ["Body sliders"] = "HumanEdit", ["Head and neck"] = "Ruler", ["Torso"] = "Ruler", ["Shoulders and arms"] = "Ruler",
  ["Hips and legs"] = "Ruler", ["Posture"] = "Ruler",
  ["Messages"] = "Bell", ["API"] = "Api",
  ["Add-on permissions"] = "FormatListChecks",
  ["Create a backup"] = "ContentSave", ["Saved backups"] = "History",
  swap = "SwapHorizontal", restore = "Restore", search = "Magnify", clear = "Close",
  delete = "DeleteOutline",
}
UI.icon = function(name, bare)
  local glyphs = IconGlyphs
  local glyph = name and type(glyphs) == "table" and glyphs[name] or nil
  if type(glyph) == "string" and glyph ~= "" then return bare and glyph or (glyph .. " ") end
  return ""
end

UI.INDEX = {
  { "Camera", "Camera profiles", "profile hotkeyCount" },
  { "Camera", "Camera position", "distance height side fov shoulderAngle headAngle" },
  { "Camera", "Controls", "sensitivity invertX invertY" },
  { "Camera", "Audio", "spatialAudio" },
  { "Motion", "Motion profiles", "motionProfile" },
  { "Motion", "Camera motion", "motionEnabled motionStrength dynamicDist cinematic" },
  { "Motion", "Advanced motion", "motionAdvanced idleSway walkBob jogBob walkShake jogShake sprintShake accelTilt landingShake slideTilt walkPull jogPull sprintPull" },
  { "Movement", "Movement", "move360 turnOnMove turnDuration turnInPlace stopFacing sprintAutoVault" },
  { "Movement", "Interaction", "pickupRange lootAssist" },
  { "Character", "Animations", "customAnims pickupAnim idleBreak idleBreakTalk sprintStop dashAirHold" },
  { "Character", "Standing still", "headLook headToNpc idleOrbit" },
  { "Character", "Ground level", "groundLevelEnabled groundLevel" },
  { "Character", "Holocall eyes", "holocallEyes holocallEyesColor" },
  { "Perspective", "Perspective switch", "switchAnim switchSpeed rememberPersp" },
  { "Perspective", "Automatic perspective", "sceneTpp sceneTppScope interactionTpp elevatorTpp alertTpp scannerFpp" },
  { "Body", "Body sliders", "bodySlidersEnabled bodyEdit bodyRestore" },
  { "General", "Messages", "nSwitch nBlock nFault nProfile" },
  { "API", "API", "apiAccess addonRequests" },
  { "API", "Add-on permissions", "apiBlocks" },
  { "Backups", "Create a backup", "backupName backupCreate" },
  { "Backups", "Saved backups", "backupList" },
}
UI.PAGES = {}
for _, row in ipairs(UI.INDEX) do
  if UI.PAGES[#UI.PAGES] ~= row[1] then UI.PAGES[#UI.PAGES + 1] = row[1] end
end
UI.GATES = {
  switchSpeed = "switchAnim", sceneTppScope = "sceneTpp", groundLevel = "groundLevelEnabled",
  holocallEyesColor = "holocallEyes", turnDuration = "turnOnMove", turnInPlace = "turnOnMove", turnOnMove = "move360",
  idleBreakTalk = "idleBreak",
  dynamicDist = "motionEnabled", cinematic = "motionEnabled",
  bodyEdit = "bodySlidersEnabled", bodyRestore = "bodySlidersEnabled",
}

UI.tooltip = function(text)
  if not text or not ImGui.IsItemHovered or not ImGui.SetTooltip then return end
  if mod.uiHoverFlag == nil then
    mod.uiHoverFlag = false
    if ImGuiHoveredFlags and ImGuiHoveredFlags.AllowWhenDisabled
       and pcall(ImGui.IsItemHovered, ImGuiHoveredFlags.AllowWhenDisabled) then
      mod.uiHoverFlag = ImGuiHoveredFlags.AllowWhenDisabled
    end
  end
  local hovered
  if mod.uiHoverFlag then
    hovered = ImGui.IsItemHovered(mod.uiHoverFlag)
  else
    hovered = ImGui.IsItemHovered()
  end
  if hovered then ImGui.SetTooltip(text) end
end

UI.pushColor = function(key, r, g, b, a)
  if ImGui.PushStyleColor and ImGuiCol and ImGuiCol[key] ~= nil then
    ImGui.PushStyleColor(ImGuiCol[key], r, g, b, a)
    return 1
  end
  return 0
end

UI.popColor = function(count)
  if count and count > 0 and ImGui.PopStyleColor then
    ImGui.PopStyleColor(count)
  end
end

UI.gap = function(height)
  if ImGui.Dummy then ImGui.Dummy(1, height or 3) end
end

UI.beginDisabled = function(on)
  if not on then return 0 end
  local token
  if ImGui.BeginDisabled and ImGui.EndDisabled then
    ImGui.BeginDisabled(true)
    token = -1
  else
    token = UI.pushColor("Text", 0.42, 0.46, 0.52, 1.00)
  end
  mod.overlayDisabledToken = token
  return token
end

UI.endDisabled = function(token)
  mod.overlayDisabledToken = nil
  if token == nil or token == 0 then return end
  if token < 0 then
    ImGui.EndDisabled()
  else
    UI.popColor(token)
  end
end

UI.pushWindowStyle = function()
  local pushed = 0
  if ImGui.PushStyleVar and ImGuiStyleVar then
    local function push(key, a, b)
      if ImGuiStyleVar[key] == nil then
        return
      end
      if b == nil then
        ImGui.PushStyleVar(ImGuiStyleVar[key], a)
      else
        ImGui.PushStyleVar(ImGuiStyleVar[key], a, b)
      end
      pushed = pushed + 1
    end
    push("WindowPadding", 18.0, 16.0)
    push("FramePadding", 10.0, 6.0)
    push("ItemSpacing", 10.0, 8.0)
    push("ItemInnerSpacing", 8.0, 4.0)
    push("WindowRounding", 6.0)
    push("FrameRounding", 4.0)
    push("GrabRounding", 4.0)
    push("TabRounding", 4.0)
    push("ScrollbarRounding", 4.0)
  end
  return pushed
end

UI.popWindowStyle = function(count)
  if count and count > 0 and ImGui.PopStyleVar then
    ImGui.PopStyleVar(count)
  end
end

UI.pushWindowColors = function()
  local n = 0
  n = n + UI.pushColor("WindowBg", 0.07, 0.08, 0.10, 0.97)
  n = n + UI.pushColor("PopupBg", 0.09, 0.10, 0.13, 0.98)
  n = n + UI.pushColor("Border", 0.17, 0.21, 0.26, 1.00)
  n = n + UI.pushColor("Text", 0.86, 0.89, 0.92, 1.00)
  n = n + UI.pushColor("TextDisabled", 0.45, 0.50, 0.56, 1.00)
  n = n + UI.pushColor("TitleBg", 0.07, 0.09, 0.12, 1.00)
  n = n + UI.pushColor("TitleBgActive", 0.08, 0.20, 0.23, 1.00)
  n = n + UI.pushColor("FrameBg", 0.11, 0.14, 0.17, 1.00)
  n = n + UI.pushColor("FrameBgHovered", 0.14, 0.19, 0.23, 1.00)
  n = n + UI.pushColor("FrameBgActive", 0.15, 0.25, 0.29, 1.00)
  n = n + UI.pushColor("Button", 0.13, 0.17, 0.21, 1.00)
  n = n + UI.pushColor("ButtonHovered", 0.12, 0.33, 0.37, 1.00)
  n = n + UI.pushColor("ButtonActive", 0.11, 0.42, 0.47, 1.00)
  n = n + UI.pushColor("CheckMark", 0.25, 0.82, 0.88, 1.00)
  n = n + UI.pushColor("SliderGrab", 0.16, 0.60, 0.66, 1.00)
  n = n + UI.pushColor("SliderGrabActive", 0.25, 0.82, 0.88, 1.00)
  n = n + UI.pushColor("Separator", 0.17, 0.21, 0.26, 1.00)
  n = n + UI.pushColor("Header", 0.10, 0.30, 0.34, 1.00)
  n = n + UI.pushColor("HeaderHovered", 0.12, 0.38, 0.43, 1.00)
  n = n + UI.pushColor("HeaderActive", 0.12, 0.44, 0.49, 1.00)
  n = n + UI.pushColor("ScrollbarGrab", 0.17, 0.21, 0.26, 1.00)
  n = n + UI.pushColor("ScrollbarGrabHovered", 0.20, 0.27, 0.32, 1.00)
  n = n + UI.pushColor("ScrollbarGrabActive", 0.16, 0.60, 0.66, 1.00)
  n = n + UI.pushColor("Tab", 0.10, 0.12, 0.15, 1.00)
  n = n + UI.pushColor("TabHovered", 0.13, 0.50, 0.55, 1.00)
  n = n + UI.pushColor("TabActive", 0.12, 0.43, 0.48, 1.00)
  n = n + UI.pushColor("TabSelected", 0.12, 0.43, 0.48, 1.00)
  return n
end

UI.rowShown = function(key)
  local match = mod.overlayMatch
  return match == nil or match.rows[key] == true
end

UI.sectionShown = function(title)
  local match = mod.overlayMatch
  return match == nil or match.sections[title] == true
end

UI.pageShown = function(title)
  local match = mod.overlayMatch
  return match == nil or match.pages[title] == true
end

UI.searchRefresh = function()
  local query = string.lower(tostring(mod.overlaySearch or ""))
  query = string.gsub(string.gsub(query, "^%s+", ""), "%s+$", "")
  if query == "" then
    mod.overlayMatch = nil
    return
  end
  local match = { rows = {}, sections = {}, pages = {}, count = 0 }
  local function hit(text)
    return type(text) == "string" and string.find(string.lower(text), query, 1, true) ~= nil
  end
  local places, gates, entries = {}, {}, {}
  local heads, head = {}, nil
  for _, name in ipairs(mod.motionScalarOrder) do
    head = mod.motionScalarHeads[name] or head
    heads[name] = head and TEXT[head] and TEXT[head][1] or nil
  end
  local function file(page, section, keys, gate)
    entries[#entries + 1] = { page, section, keys }
    for _, key in ipairs(keys) do
      places[key] = { page, section }
      gates[key] = gate or UI.GATES[key] or (mod.motionScalars[key] and "motionAdvanced") or nil
    end
  end
  for _, row in ipairs(UI.INDEX) do
    local keys = {}
    for key in string.gmatch(row[3], "%S+") do keys[#keys + 1] = key end
    file(row[1], row[2], keys, nil)
  end
  for _, group in ipairs(mod.bodySliderGroups) do
    local keys = {}
    for _, slider in ipairs(mod.bodySliderRoster) do
      if slider.group == group.id then keys[#keys + 1] = slider.key end
    end
    file("Body", group.title, keys, "bodyEdit")
  end
  local function show(key)
    local place = places[key]
    match.rows[key] = true
    if place then
      match.pages[place[1]] = true
      match.sections[place[2]] = true
    end
  end
  for _, entry in ipairs(entries) do
    local whole = hit(entry[1]) or hit(entry[2])
    for _, key in ipairs(entry[3]) do
      local words = TEXT[key]
      if whole or (words and (hit(words[1]) or hit(words[2]))) or hit(heads[key]) then
        match.count = match.count + 1
        show(key)
        local gate = gates[key]
        while gate and not match.rows[gate] do
          show(gate)
          gate = gates[gate]
        end
      end
    end
  end
  mod.overlayMatch = match
end

UI.searchBox = function()
  if not ImGui.InputTextWithHint then return end
  local T = TEXT
  local query = tostring(mod.overlaySearch or "")
  local clearable = query ~= "" and ImGui.SameLine ~= nil
  local clearWidth = ((ImGui.GetFrameHeight and tonumber((ImGui.GetFrameHeight()))) or 30) + 8
  if ImGui.PushItemWidth then ImGui.PushItemWidth(clearable and -(clearWidth + 10) or -1) end
  local typed, changed = ImGui.InputTextWithHint("##itp_search", UI.icon(UI.ICONS.search) .. T.searchHint[1], query, 64)
  if ImGui.PopItemWidth then ImGui.PopItemWidth() end
  UI.tooltip(T.searchHint[2])
  if clearable then
    ImGui.SameLine()
    local clearText = UI.icon(UI.ICONS.clear, true)
    if clearText == "" then clearText = "x" end
    if ImGui.Button(clearText .. "##itp_search_clear", clearWidth, 0) then
      typed, changed = "", true
    end
    UI.tooltip(T.searchClear[1])
  end
  if changed and type(typed) == "string" and typed ~= query then
    mod.overlaySearch = typed
    UI.searchRefresh()
  end
end

UI.searchEmpty = function()
  local match = mod.overlayMatch
  if not (match and match.count == 0) then return false end
  local region = UI.pageRegion("none")
  UI.gap(6)
  UI.note(TEXT.searchNone[1])
  if region then
    mod.overlayChildOpen = nil
    ImGui.EndChild()
  end
  return true
end

UI.section = function(title)
  if not UI.sectionShown(title) then return end
  UI.gap(8)
  if ImGui.Separator then ImGui.Separator() end
  UI.gap(1)
  local tinted = UI.pushColor("Text", 0.95, 0.85, 0.29, 1.00)
  ImGui.Text(UI.icon(UI.ICONS[title]) .. title)
  UI.popColor(tinted)
  UI.gap(4)
end

UI.note = function(text)
  local quiet = UI.pushColor("Text", 0.56, 0.61, 0.67, 1.00)
  ImGui.Text(text)
  UI.popColor(quiet)
end

UI.indent = function()
  if ImGui.Indent and ImGui.Unindent then ImGui.Indent(UI.INDENT) end
end

UI.unindent = function()
  if ImGui.Indent and ImGui.Unindent then ImGui.Unindent(UI.INDENT) end
end

UI.label = function(text, tip)
  if ImGui.AlignTextToFramePadding then ImGui.AlignTextToFramePadding() end
  local wrap = ImGui.PushTextWrapPos and ImGui.PopTextWrapPos
  if wrap then ImGui.PushTextWrapPos(UI.LABEL_COLUMN - 10) end
  ImGui.Text(text)
  if wrap then ImGui.PopTextWrapPos() end
  UI.tooltip(tip)
  if ImGui.SameLine then ImGui.SameLine(UI.LABEL_COLUMN) end
  if ImGui.PushItemWidth then ImGui.PushItemWidth(-1) end
end

UI.labelEnd = function()
  if ImGui.PopItemWidth then ImGui.PopItemWidth() end
end

UI.slider = function(id, label, tip, value, minValue, maxValue, format)
  if not UI.rowShown(id) then return value, false end
  UI.label(label, tip)
  local newValue, changed = ImGui.SliderFloat("##" .. id, value, minValue, maxValue, format)
  UI.tooltip(tip)
  UI.labelEnd()
  return newValue, changed
end

UI.toggle = function(id, label, tip, value)
  if not UI.rowShown(id) then return value and true or false, false end
  UI.label(label, tip)
  local newValue, changed = ImGui.Checkbox("##" .. id, value and true or false)
  UI.tooltip(tip)
  UI.labelEnd()
  return newValue and true or false, changed and true or false
end

UI.pickRow = function(id, label, tip, count, active)
  if not UI.rowShown(id) then return nil end
  if ImGui.AlignTextToFramePadding then ImGui.AlignTextToFramePadding() end
  ImGui.Text(label)
  UI.tooltip(tip)
  local picked = nil
  for i = 1, count do
    if ImGui.SameLine then
      if i == 1 then ImGui.SameLine(UI.LABEL_COLUMN) else ImGui.SameLine() end
    end
    local lit = 0
    if active == i then
      lit = lit + UI.pushColor("Button", 0.12, 0.43, 0.48, 1.00)
      lit = lit + UI.pushColor("ButtonHovered", 0.13, 0.50, 0.55, 1.00)
      lit = lit + UI.pushColor("ButtonActive", 0.10, 0.36, 0.40, 1.00)
    end
    local clicked = ImGui.Button(tostring(i) .. "##" .. id .. i, 40, 0)
    UI.popColor(lit)
    UI.tooltip(tip)
    if clicked then picked = i end
  end
  return picked
end

UI.subhead = function(text)
  if mod.overlayMatch ~= nil then return end
  UI.gap(2)
  UI.note(text)
end

UI.combo = function(id, label, tip, index, items, count)
  if not UI.rowShown(id) then return index, false end
  UI.label(label, tip)
  local picked, changed = ImGui.Combo("##" .. id, index, items, count)
  UI.tooltip(tip)
  UI.labelEnd()
  return picked, changed
end

UI.tabsBegin = function(id)
  if ImGui.BeginTabBar and ImGui.EndTabBar and ImGui.BeginTabItem and ImGui.EndTabItem then
    mod.overlayTabsCompact = UI.tabsCompact()
    if ImGui.BeginTabBar(id) == true then
      mod.overlayTabsOpen = true
      return true
    end
  end
  return false
end

UI.tabsCompact = function()
  if not (ImGui.CalcTextSize and ImGui.GetContentRegionAvail) or UI.icon(UI.ICONS[UI.PAGES[1]]) == "" then return 0 end
  local avail = tonumber((ImGui.GetContentRegionAvail()))
  if not avail then return 0 end
  local full, compact, count = 0, 0, 0
  for _, title in ipairs(UI.PAGES) do
    if UI.pageShown(title) then
      local glyphText = UI.icon(UI.ICONS[title], true)
      local named = tonumber((ImGui.CalcTextSize(UI.icon(UI.ICONS[title]) .. title)))
      local glyph = tonumber((ImGui.CalcTextSize(glyphText)))
      if not (named and glyph) then return 0 end
      full = full + named + UI.TAB_PAD
      compact = compact + ((mod.overlayTabNow == title) and named or glyph) + UI.TAB_PAD
      count = count + 1
    end
  end
  local gaps = UI.TAB_GAP * math.max(0, count - 1)
  if full + gaps <= avail then return 0 end
  if compact + gaps <= avail then return 1 end
  return 2
end

UI.tabsEnd = function(open)
  mod.overlayTabsOpen = nil
  if open and ImGui.EndTabBar then ImGui.EndTabBar() end
end

UI.unwind = function()
  local token = mod.overlayDisabledToken
  if token then
    mod.overlayDisabledToken = nil
    UI.endDisabled(token)
  end
  if mod.overlayChildOpen then
    mod.overlayChildOpen = nil
    if ImGui.EndChild then ImGui.EndChild() end
  end
  if mod.overlayTabItemOpen then
    mod.overlayTabItemOpen = nil
    if ImGui.EndTabItem then ImGui.EndTabItem() end
  end
  if mod.overlayTabsOpen then
    mod.overlayTabsOpen = nil
    if ImGui.EndTabBar then ImGui.EndTabBar() end
  end
end

UI.pageRegion = function(title)
  if not (ImGui.BeginChild and ImGui.EndChild and ImGui.GetContentRegionAvail) then return false end
  local _availX, availY = ImGui.GetContentRegionAvail()
  availY = tonumber(availY)
  if not availY then return false end
  local frameH = (ImGui.GetFrameHeight and tonumber((ImGui.GetFrameHeight()))) or 30
  local height = availY - (frameH + UI.FOOTER_MARGIN)
  if height < UI.MIN_PAGE then return false end
  ImGui.BeginChild("##itp_page_" .. title, 0, height, false)
  mod.overlayChildOpen = true
  mod.overlayRegionLast = true
  return true
end

UI.page = function(open, title, draw)
  if not UI.pageShown(title) then return end
  if open then
    local tabLabel = title
    local glyph = UI.icon(UI.ICONS[title])
    local face = mod.overlayTabsCompact or 0
    local glyphOnly = glyph ~= "" and (face == 2 or (face == 1 and mod.overlayTabNow ~= title))
    if glyphOnly then
      tabLabel = UI.icon(UI.ICONS[title], true) .. "###" .. title
    elseif glyph ~= "" then
      tabLabel = glyph .. title .. "###" .. title
    end
    local selected = ImGui.BeginTabItem(tabLabel) == true
    if glyphOnly then UI.tooltip(title) end
    if selected then
      mod.overlayTabItemOpen = true
      mod.overlayTabNow = title
      local region = UI.pageRegion(title)
      UI.gap(6)
      draw()
      UI.gap(4)
      if region then
        mod.overlayChildOpen = nil
        ImGui.EndChild()
      end
      mod.overlayTabItemOpen = nil
      ImGui.EndTabItem()
    end
  else
    draw()
  end
end

UI.wideButton = function(label)
  local width = 240
  if ImGui.GetContentRegionAvail then
    local avail = ImGui.GetContentRegionAvail()
    if tonumber(avail) and tonumber(avail) > UI.MIN_CONTROL then
      width = tonumber(avail)
    end
  end
  return ImGui.Button(label, width, 0)
end

mod.copyTable = function(t)
  local out = {}
  for k, v in pairs(t) do
    out[k] = (type(v) == "table") and mod.copyTable(v) or v
  end
  return out
end
mod.configDefaults = mod.copyTable({
  fov = config.fov, orbitAngle = config.orbitAngle, verticalAngle = config.verticalAngle,
  switchSpeedScale = config.switchSpeedScale, switchAnimation = config.switchAnimation,
  rememberPerspective = config.rememberPerspective, headLook = config.headLook, idleOrbit = config.idleOrbit,
  headToNpc = config.headToNpc,
  holocallEyes = config.holocallEyes, holocallEyesColor = config.holocallEyesColor,
  apiAccess = config.apiAccess,
  apiBlocks = config.apiBlocks,
  customAnimations = config.customAnimations, itemPickupAnim = config.itemPickupAnim,
  idleBreakAnim = config.idleBreakAnim, idleBreakTalk = config.idleBreakTalk, tppCamera = config.tppCamera,
  sprintStopAnim = config.sprintStopAnim,
  dashAirHold = config.dashAirHold,
  sprintAutoVault = config.sprintAutoVault,
  camera = { sensitivityScale = config.camera.sensitivityScale, invertX = config.camera.invertX, invertY = config.camera.invertY,
             turnToCameraOnMove = config.camera.turnToCameraOnMove, turnToCameraTurnSeconds = config.camera.turnToCameraTurnSeconds,
             turnInPlace = config.camera.turnInPlace,
             move360 = config.camera.move360,
             stopFacing = config.camera.stopFacing,
             groundLevelEnabled = config.camera.groundLevelEnabled, groundLevelMm = config.camera.groundLevelMm,
             spatialAudio = config.camera.spatialAudio,
             pickupRange = config.camera.pickupRange },
  cameraMotion = { enabled = config.cameraMotion.enabled, motionStrength = config.cameraMotion.motionStrength,
                   dynamicDistance = config.cameraMotion.dynamicDistance, cinematicMotion = config.cameraMotion.cinematicMotion,
                   advanced = config.cameraMotion.advanced,
                   idleSway = config.cameraMotion.idleSway, walkBob = config.cameraMotion.walkBob,
                   jogBob = config.cameraMotion.jogBob, walkShake = config.cameraMotion.walkShake,
                   jogShake = config.cameraMotion.jogShake, sprintShake = config.cameraMotion.sprintShake,
                   accelTilt = config.cameraMotion.accelTilt, landingShake = config.cameraMotion.landingShake,
                   slideTilt = config.cameraMotion.slideTilt, walkPull = config.cameraMotion.walkPull,
                   jogPull = config.cameraMotion.jogPull, sprintPull = config.cameraMotion.sprintPull },
  lootAssist = config.autoPerspective.lootAssist, scannerFpp = config.autoPerspective.scannerFpp, notify = config.notify,
  sceneTpp = config.autoPerspective.sceneTpp, sceneTppScope = config.autoPerspective.sceneTppScope,
  interactionTpp = config.autoPerspective.interactionTpp, elevatorTpp = config.autoPerspective.elevatorTpp,
  alertTpp = config.autoPerspective.alertTpp,
  hotkeyCount = config.cameraProfiles.hotkeyCount,
  bodySliders = config.bodySliders,
})

mod.restoreDefaults = function(source)
  local D = mod.configDefaults
  state.profileBlend = nil
  config.fov, config.orbitAngle, config.verticalAngle = D.fov, D.orbitAngle, D.verticalAngle
  config.switchSpeedScale, config.switchAnimation = D.switchSpeedScale, D.switchAnimation
  config.rememberPerspective, config.headLook, config.idleOrbit = D.rememberPerspective, D.headLook, D.idleOrbit
  config.headToNpc = D.headToNpc == true
  mod.headLookConversation(config.headToNpc)
  config.apiAccess = D.apiAccess == true
  config.apiBlocks = mod.copyTable(D.apiBlocks)
  mod.apiBlocksPush()
  mod.setHolocallEyes(D.holocallEyes == true)
  mod.setHolocallEyesColor(D.holocallEyesColor)
  config.tppCamera.x, config.tppCamera.y, config.tppCamera.z = D.tppCamera.x, D.tppCamera.y, D.tppCamera.z
  for k, v in pairs(D.camera) do config.camera[k] = v end
  for k, v in pairs(D.cameraMotion) do config.cameraMotion[k] = v end
  state.nativeSettingsGroupsDirty = true
  for k, v in pairs(D.notify) do config.notify[k] = v end
  config.autoPerspective.lootAssist = D.lootAssist
  config.autoPerspective.scannerFpp = D.scannerFpp
  config.autoPerspective.sceneTpp = D.sceneTpp == true
  config.autoPerspective.sceneTppScope = (D.sceneTppScope == 2) and 2 or 1
  config.autoPerspective.interactionTpp = D.interactionTpp == true
  config.autoPerspective.elevatorTpp = D.elevatorTpp == true
  config.autoPerspective.alertTpp = D.alertTpp == true
  if (config.customAnimations ~= false) ~= (D.customAnimations ~= false) then
    mod.setCustomAnimations(D.customAnimations ~= false, source or "restore defaults")
  end
  mod.setItemPickupAnim(D.itemPickupAnim ~= false, source or "restore defaults")
  mod.setIdleBreakAnim(D.idleBreakAnim ~= false, source or "restore defaults")
  mod.setIdleBreakTalk(D.idleBreakTalk == true, source or "restore defaults")
  mod.setSprintStopAnim(D.sprintStopAnim ~= false, source or "restore defaults")
  mod.setDashAirHold(D.dashAirHold == true, source or "restore defaults")
  mod.setSprintAutoVault(D.sprintAutoVault == true, source or "restore defaults")
  mod.profileLoadoutSet(D.hotkeyCount or 5, source or "restore defaults")
  mod.bodySlidersSetEnabled(D.bodySliders.enabled)
  for key, value in pairs(D.bodySliders.male) do config.bodySliders.male[key] = value end
  for key, value in pairs(D.bodySliders.female) do config.bodySliders.female[key] = value end
  mod.nativeSettingsPushAll()
  mod.nativeSettingsMarkDirty()
end
mod.overlayPageCamera = function()
  local T = TEXT
  local value, changed
  UI.section("Camera profiles")
  local profilePicked = UI.pickRow("profile", T.profile[1], T.profile[2], 5, config.cameraProfiles.active)
  if profilePicked then
    mod.profileSwitch(profilePicked, "CET window")
  end
  local loadout, loadoutChanged = UI.combo("hotkeyCount", T.hotkeyCount[1], T.hotkeyCount[2],
    (config.cameraProfiles.hotkeyCount or 5) - 2, mod.profileLoadoutItems, 4)
  if loadoutChanged then
    mod.profileLoadoutSet(loadout + 2, "CET window")
  end

  UI.section("Camera position")
  value, changed = UI.slider("distance", T.distance[1], T.distance[2], -(config.tppCamera.y or -1.5), 1.0, 6.0, "%.2f m")
  if changed then
    config.tppCamera.y = -math.max(value, 1.0)
  end
  value, changed = UI.slider("height", T.height[1], T.height[2], config.tppCamera.z or 1.5, 0.8, 3.0, "%.2f m")
  if changed then
    config.tppCamera.z = math.max(value, 0.8)
  end
  value, changed = UI.slider("side", T.side[1], T.side[2], config.tppCamera.x or 0.4, -1.5, 1.5, "%.2f m")
  if changed then
    config.tppCamera.x = value
  end
  value, changed = UI.slider("fov", T.fov[1], T.fov[2], config.fov or 60, 20, 120, "%.0f deg")
  if changed then
    config.fov = clamp(math.floor(value + 0.5), 20, 120)
  end
  value, changed = UI.slider("shoulderAngle", T.shoulderAngle[1], T.shoulderAngle[2], config.orbitAngle or 0.0, -60.0, 60.0, "%.0f deg")
  if changed then
    config.orbitAngle = clamp(value, -60.0, 60.0)
  end
  value, changed = UI.slider("headAngle", T.headAngle[1], T.headAngle[2], config.verticalAngle or 0.0, -30.0, 30.0, "%.0f deg")
  if changed then
    config.verticalAngle = clamp(value, -30.0, 30.0)
  end

  UI.section("Controls")
  value, changed = UI.slider("sensitivity", T.sensitivity[1], T.sensitivity[2], config.camera.sensitivityScale or 1.0, 0.2, 3.0, "%.2fx")
  if changed then
    config.camera.sensitivityScale = clamp(value, 0.2, 3.0)
  end
  config.camera.invertX = UI.toggle("invertX", T.invertX[1], T.invertX[2], config.camera.invertX)
  config.camera.invertY = UI.toggle("invertY", T.invertY[1], T.invertY[2], config.camera.invertY)

  UI.section("Audio")
  local audioOn, audioPressed = UI.toggle("spatialAudio", T.spatialAudio[1], T.spatialAudio[2], config.camera.spatialAudio)
  if audioPressed then
    config.camera.spatialAudio = audioOn and true or false
  end
end

mod.overlayPageMotion = function()
  local T = TEXT
  UI.section("Motion profiles")
  local motionPicked = UI.pickRow("motionProfile", T.motionProfile[1], T.motionProfile[2], 3, config.motionProfiles.active)
  if motionPicked then
    mod.motionProfileSwitch(motionPicked, "CET window")
  end

  UI.section("Camera motion")
  local motionWas = config.cameraMotion.enabled and true or false
  config.cameraMotion.enabled = UI.toggle("motionEnabled", T.motionEnabled[1], T.motionEnabled[2], config.cameraMotion.enabled)
  if config.cameraMotion.enabled ~= motionWas then state.nativeSettingsGroupsDirty = true end
  local motionStrength, motionChanged = UI.slider("motionStrength", T.motionStrength[1], T.motionStrength[2], config.cameraMotion.motionStrength or 1.0, 0.0, 5.0, "%.2f")
  if motionChanged then config.cameraMotion.motionStrength = clamp(motionStrength, 0.0, 5.0) end
  if config.cameraMotion.enabled then
    config.cameraMotion.dynamicDistance = UI.toggle("dynamicDist", T.dynamicDist[1], T.dynamicDist[2], config.cameraMotion.dynamicDistance)
    config.cameraMotion.cinematicMotion = UI.toggle("cinematic", T.cinematic[1], T.cinematic[2], config.cameraMotion.cinematicMotion)
  end

  UI.section("Advanced motion")
  local advancedNow, advancedPressed = UI.toggle("motionAdvanced", T.motionAdvanced[1], T.motionAdvanced[2], config.cameraMotion.advanced)
  if advancedPressed then
    config.cameraMotion.advanced = advancedNow and true or false
    state.nativeSettingsGroupsDirty = true
  end
  if config.cameraMotion.advanced then
    UI.indent()
    for _, name in ipairs(mod.motionScalarOrder) do
      local head = mod.motionScalarHeads[name]
      if head then UI.subhead(T[head][1]) end
      local lowest, highest, _stepSize, format = mod.motionScalarRange(name)
      local scalarValue, scalarChanged = UI.slider(name, T[name][1], T[name][2],
        config.cameraMotion[name] or mod.motionScalars[name][2], lowest, highest, format)
      if scalarChanged then config.cameraMotion[name] = clamp(scalarValue, lowest, highest) end
    end
    UI.unindent()
  end
end

mod.overlayPageMovement = function()
  local T = TEXT
  local value, changed
  UI.section("Movement")
  local turnGated = config.camera.move360 and true or false
  config.camera.move360 = UI.toggle("move360", T.move360[1], T.move360[2], turnGated)
  if (config.camera.move360 and true or false) ~= turnGated then
    state.nativeSettingsGroupsDirty = true
  end
  turnGated = config.camera.move360 and true or false
  local turnToken = UI.beginDisabled(turnGated)
  value, changed = UI.toggle("turnOnMove", T.turnOnMove[1], T.turnOnMove[2], config.camera.turnToCameraOnMove)
  if changed and not turnGated then
    config.camera.turnToCameraOnMove = value and true or false
    state.nativeSettingsGroupsDirty = true
  end
  UI.endDisabled(turnToken)
  UI.indent()
  if turnGated or config.camera.turnToCameraOnMove then
    local tdV, tdC = UI.slider("turnDuration", T.turnDuration[1], T.turnDuration[2], config.camera.turnToCameraTurnSeconds or 0.30, 0.05, 2.00, "%.2f s")
    if tdC then
      config.camera.turnToCameraTurnSeconds = clamp(tdV, 0.05, 2.0)
    end
  end
  if config.camera.turnToCameraOnMove then
    turnToken = UI.beginDisabled(turnGated)
    value, changed = UI.toggle("turnInPlace", T.turnInPlace[1], T.turnInPlace[2], config.camera.turnInPlace)
    if changed and not turnGated then
      config.camera.turnInPlace = value and true or false
    end
    UI.endDisabled(turnToken)
  end
  UI.unindent()
  value, changed = UI.toggle("stopFacing", T.stopFacing[1], T.stopFacing[2], config.camera.stopFacing)
  if changed then config.camera.stopFacing = value and true or false end
  local newAutoVault, pressedAutoVault = UI.toggle("sprintAutoVault", T.sprintAutoVault[1], T.sprintAutoVault[2],
    config.sprintAutoVault == true)
  if pressedAutoVault then
    mod.setSprintAutoVault(newAutoVault and true or false, "window")
    mod.nativeSettingsMarkDirty()
  end

  UI.section("Interaction")
  local prV, prC = UI.slider("pickupRange", T.pickupRange[1], T.pickupRange[2], config.camera.pickupRange or 1.0, 1.0, 4.0, "%.1fx")
  if prC then
    config.camera.pickupRange = clamp(prV, 1.0, 4.0)
  end
  config.autoPerspective.lootAssist = UI.toggle("lootAssist", T.lootAssist[1], T.lootAssist[2], config.autoPerspective.lootAssist)
end

mod.overlayPageCharacter = function()
  local T = TEXT
  UI.section("Animations")
  local newCustom, pressedCustom = UI.toggle("customAnims", T.customAnims[1], T.customAnims[2], config.customAnimations ~= false)
  if pressedCustom then
    mod.setCustomAnimations(newCustom, "animation switch toggled (window)")
    mod.nativeSettingsMarkDirty()
  end
  local newPickup, pressedPickup = UI.toggle("pickupAnim", T.pickupAnim[1], T.pickupAnim[2], config.itemPickupAnim ~= false)
  if pressedPickup then
    mod.setItemPickupAnim(newPickup and true or false, "window")
    mod.nativeSettingsMarkDirty()
  end
  local newBreak, pressedBreak = UI.toggle("idleBreak", T.idleBreak[1], T.idleBreak[2], config.idleBreakAnim ~= false)
  if pressedBreak then
    mod.setIdleBreakAnim(newBreak and true or false, "window")
    mod.nativeSettingsMarkDirty()
  end
  if config.idleBreakAnim ~= false then
    UI.indent()
    local newTalk, pressedTalk = UI.toggle("idleBreakTalk", T.idleBreakTalk[1], T.idleBreakTalk[2], config.idleBreakTalk == true)
    if pressedTalk then
      mod.setIdleBreakTalk(newTalk and true or false, "window")
      mod.nativeSettingsMarkDirty()
    end
    UI.unindent()
  end
  local newSprintStop, pressedSprintStop = UI.toggle("sprintStop", T.sprintStop[1], T.sprintStop[2], config.sprintStopAnim ~= false)
  if pressedSprintStop then
    mod.setSprintStopAnim(newSprintStop and true or false, "window")
    mod.nativeSettingsMarkDirty()
  end
  local newAirHold, pressedAirHold = UI.toggle("dashAirHold", T.dashAirHold[1], T.dashAirHold[2], config.dashAirHold == true)
  if pressedAirHold then
    mod.setDashAirHold(newAirHold and true or false, "window")
    mod.nativeSettingsMarkDirty()
  end

  UI.section("Standing still")
  config.headLook = UI.toggle("headLook", T.headLook[1], T.headLook[2], config.headLook)
  local npcOn, npcPressed = UI.toggle("headToNpc", T.headToNpc[1], T.headToNpc[2], config.headToNpc == true)
  if npcPressed then
    config.headToNpc = npcOn and true or false
    mod.headLookConversation(config.headToNpc)
  end
  config.idleOrbit = UI.toggle("idleOrbit", T.idleOrbit[1], T.idleOrbit[2], config.idleOrbit)

  UI.section("Ground level")
  local groundOn, groundPressed = UI.toggle("groundLevelEnabled", T.groundLevelEnabled[1], T.groundLevelEnabled[2],
    config.camera.groundLevelEnabled)
  if groundPressed then
    config.camera.groundLevelEnabled = groundOn and true or false
    state.nativeSettingsGroupsDirty = true
  end
  if config.camera.groundLevelEnabled then
    UI.indent()
    local groundMm, groundChanged = UI.slider("groundLevel", T.groundLevel[1], T.groundLevel[2],
      config.camera.groundLevelMm or 0, -300, 300, "%.0f mm")
    UI.unindent()
    if groundChanged then
      config.camera.groundLevelMm = clamp(math.floor(groundMm + 0.5), -300, 300)
    end
  end

  UI.section("Holocall eyes")
  local eyesOn, eyesPressed = UI.toggle("holocallEyes", T.holocallEyes[1], T.holocallEyes[2], config.holocallEyes == true)
  if eyesPressed then
    mod.setHolocallEyes(eyesOn)
  end
  if config.holocallEyes == true then
    UI.indent()
    local picked, pickChanged = UI.combo("holocallEyesColor", T.holocallEyesColor[1], T.holocallEyesColor[2],
      mod.holocallEyesColourIndex(config.holocallEyesColor) - 1, mod.HOLOCALL_EYES_COLOURS, #mod.HOLOCALL_EYES_COLOURS)
    UI.unindent()
    if pickChanged then
      mod.setHolocallEyesColor((tonumber(picked) or 0) + 1)
    end
  end
end

mod.overlayPagePerspective = function()
  local T = TEXT
  UI.section("Perspective switch")
  local animWas = config.switchAnimation and true or false
  config.switchAnimation = UI.toggle("switchAnim", T.switchAnim[1], T.switchAnim[2], config.switchAnimation)
  if config.switchAnimation ~= animWas then state.nativeSettingsGroupsDirty = true end
  if config.switchAnimation then
    UI.indent()
    local spdV, spdC = UI.slider("switchSpeed", T.switchSpeed[1], T.switchSpeed[2], config.switchSpeedScale or 1.0, 0.5, 2.5, "%.2fx")
    UI.unindent()
    if spdC then
      config.switchSpeedScale = clamp(spdV, 0.5, 2.5)
    end
  end
  local newRemember, pressedRemember = UI.toggle("rememberPersp", T.rememberPersp[1], T.rememberPersp[2], config.rememberPerspective ~= false)
  if pressedRemember then
    config.rememberPerspective = newRemember and true or false
  end

  UI.section("Automatic perspective")
  local sceneOn, scenePressed = UI.toggle("sceneTpp", T.sceneTpp[1], T.sceneTpp[2], config.autoPerspective.sceneTpp == true)
  if scenePressed then
    config.autoPerspective.sceneTpp = sceneOn and true or false
    state.nativeSettingsGroupsDirty = true
  end
  if config.autoPerspective.sceneTpp == true then
    UI.indent()
    local picked, pickChanged = UI.combo("sceneTppScope", T.sceneTppScope[1], T.sceneTppScope[2],
      (config.autoPerspective.sceneTppScope == 2) and 1 or 0, mod.sceneTppScopeItems, #mod.sceneTppScopeItems)
    UI.unindent()
    if pickChanged then
      config.autoPerspective.sceneTppScope = ((tonumber(picked) or 0) == 1) and 2 or 1
    end
  end
  config.autoPerspective.interactionTpp = UI.toggle("interactionTpp", T.interactionTpp[1], T.interactionTpp[2],
    config.autoPerspective.interactionTpp == true)
  config.autoPerspective.elevatorTpp = UI.toggle("elevatorTpp", T.elevatorTpp[1], T.elevatorTpp[2],
    config.autoPerspective.elevatorTpp == true)
  config.autoPerspective.alertTpp = UI.toggle("alertTpp", T.alertTpp[1], T.alertTpp[2],
    config.autoPerspective.alertTpp == true)
  config.autoPerspective.scannerFpp = UI.toggle("scannerFpp", T.scannerFpp[1], T.scannerFpp[2], config.autoPerspective.scannerFpp)
end

mod.overlayPageBody = function()
  local T = TEXT
  local B = config.bodySliders
  UI.section("Body sliders")
  local bodyOn, bodyPressed = UI.toggle("bodySlidersEnabled", T.bodySlidersEnabled[1], T.bodySlidersEnabled[2], B.enabled)
  if bodyPressed then
    mod.bodySlidersSetEnabled(bodyOn)
  end
  if not B.enabled then return end
  UI.indent()
  local picked, pickChanged = UI.combo("bodyEdit", T.bodyEdit[1], T.bodyEdit[2], (B.editGender == "Female") and 1 or 0,
    mod.bodyEditItems, 2)
  if pickChanged then
    mod.bodyRestoreArmUntil = nil
    mod.bodySlidersSetEditGender((picked == 1) and "Female" or "Male")
  end
  if UI.rowShown("bodyRestore") then
    UI.label(T.bodyRestore[1], T.bodyRestore[2])
    local bodyArmed = (mod.bodyRestoreArmUntil or 0) > (state.modClock or 0)
    if UI.wideButton((bodyArmed and T.bodyRestoreArmed[1] or T.bodyRestoreButton[1]) .. "##bodyRestore") then
      if bodyArmed then
        mod.bodyRestoreArmUntil = nil
        mod.bodySlidersRestoreBody(B.editGender)
      else
        mod.bodyRestoreArmUntil = (state.modClock or 0) + 3
      end
    end
    UI.tooltip(T.bodyRestore[2])
    UI.labelEnd()
  end
  UI.unindent()
  UI.section("Head and neck")
  mod.overlayBodyRows("head")
  UI.section("Torso")
  mod.overlayBodyRows("torso")
  UI.section("Shoulders and arms")
  mod.overlayBodyRows("arms")
  UI.section("Hips and legs")
  mod.overlayBodyRows("legs")
  UI.section("Posture")
  mod.overlayBodyRows("posture")
end

mod.overlayBodyRows = function(group)
  local T = TEXT
  local editGender = config.bodySliders.editGender
  local set = mod.bodySetOf(editGender)
  for _, slider in ipairs(mod.bodySliderRoster) do
    if slider.group == group then
      local key = slider.key
      local scale = slider.display or 1
      local value, changed = UI.slider(key, T[key][1], T[key][2], (set[key] or 0.0) * scale, slider.min * scale,
        slider.max * scale, slider.format)
      if changed then
        mod.bodySlidersSetValue(editGender, key, value / scale)
      end
    end
  end
end

mod.overlayPageGeneral = function()
  local T = TEXT
  UI.section("Messages")
  config.notify.switchConfirm = UI.toggle("nSwitch", T.nSwitch[1], T.nSwitch[2], config.notify.switchConfirm)
  config.notify.cameraBlocked = UI.toggle("nBlock", T.nBlock[1], T.nBlock[2], config.notify.cameraBlocked)
  config.notify.faults = UI.toggle("nFault", T.nFault[1], T.nFault[2], config.notify.faults)
  config.notify.profileSwitch = UI.toggle("nProfile", T.nProfile[1], T.nProfile[2], config.notify.profileSwitch ~= false)

end

mod.apiBlocksRead = function(list)
  local out, seen = {}, {}
  if type(list) ~= "table" then return out end
  for _, rule in ipairs(list) do
    if type(rule) == "string" and #rule <= 80 and not seen[rule]
        and (string.match(rule, "^[%w_%.:%-]+$") ~= nil or string.match(rule, "^[%w_%.:%-]+|[%w_%.:%-]+$") ~= nil) then
      seen[rule] = true
      out[#out + 1] = rule
      if #out >= 64 then break end
    end
  end
  return out
end

mod.apiBlocksPush = function()
  if mod.apiCore and mod.apiCore.setBlocks then mod.apiCore.setBlocks(config.apiBlocks) end
end

mod.apiBlockSet = function(rule, blocked)
  if type(rule) ~= "string" or rule == "" then return end
  local list = config.apiBlocks
  local at = nil
  for i, r in ipairs(list) do
    if r == rule then at = i end
  end
  if blocked and at == nil then
    if #list >= 64 then return end
    list[#list + 1] = rule
  elseif not blocked and at ~= nil then
    table.remove(list, at)
  else
    return
  end
  mod.apiBlocksPush()
  mod.nativeSettingsMarkDirty()
end

mod.overlayPageApi = function()
  local T = TEXT
  UI.section("API")
  local accessOn, accessPressed = UI.toggle("apiAccess", T.apiAccess[1], T.apiAccess[2], config.apiAccess == true)
  if accessPressed then
    config.apiAccess = accessOn and true or false
  end
  if UI.rowShown("addonRequests") then
    if ImGui.AlignTextToFramePadding then ImGui.AlignTextToFramePadding() end
    ImGui.Text(T.addonRequests[1])
    UI.tooltip(T.addonRequests[2])
    local addonRows = mod.apiCore and mod.apiCore.leaseLines() or nil
    if not addonRows or #addonRows == 0 then
      UI.note(T.addonRequestsNone[1])
    else
      for _, row in ipairs(addonRows) do
        UI.note(row)
      end
    end
  end

  UI.section("Add-on permissions")
  if not UI.rowShown("apiBlocks") then return end
  if ImGui.AlignTextToFramePadding then ImGui.AlignTextToFramePadding() end
  ImGui.Text(T.apiBlocks[1])
  UI.tooltip(T.apiBlocks[2])
  local groups = mod.apiCore and mod.apiCore.requestGroups and mod.apiCore.requestGroups() or nil
  if not groups or #groups == 0 then
    UI.note(T.apiBlocksNone)
    return
  end
  for _, group in ipairs(groups) do
    local allowed, pressed = ImGui.Checkbox(group.addon .. "##apiblock_" .. group.addon, not group.blocked)
    if pressed then mod.apiBlockSet(group.addon, not allowed) end
    UI.tooltip(T.apiBlockAddon)
    UI.indent()
    local token = UI.beginDisabled(group.blocked)
    for _, row in ipairs(group.rows) do
      local label = row.words
      if row.owner ~= group.addon then label = label .. " (" .. row.owner .. ")" end
      local rowAllowed, rowPressed = ImGui.Checkbox(label .. "##apiblock_" .. row.rule, not row.blocked)
      if rowPressed and not group.blocked then mod.apiBlockSet(row.rule, not rowAllowed) end
      UI.tooltip(T.apiBlockRequest)
    end
    UI.endDisabled(token)
    UI.unindent()
  end
end

mod.overlayPageBackups = function()
  local T = TEXT
  local now = state.modClock or 0
  UI.section("Create a backup")
  if not mod.backupAvailable() then
    if UI.rowShown("backupCreate") then UI.note(T.backupUnavailable) end
    return
  end
  if UI.rowShown("backupName") and ImGui.InputText then
    UI.label(T.backupName[1], T.backupName[2])
    local typed, changed = ImGui.InputText("##backupName", tostring(mod.backupNameDraft or ""), 48)
    if changed and type(typed) == "string" then mod.backupNameDraft = typed end
    UI.labelEnd()
  end
  if UI.rowShown("backupCreate") then
    if UI.wideButton(UI.icon(UI.ICONS["Create a backup"]) .. T.backupCreate[1] .. "##backupCreate") then
      local ok = mod.backupCreate(mod.backupNameDraft, "CET window")
      mod.backupNotice, mod.backupNoticeUntil = (ok and T.backupCreated or T.backupFailed), now + 4
      if ok then mod.backupNameDraft = "" end
    end
    UI.tooltip(T.backupCreate[2])
    UI.note(T.backupWhere)
  end
  UI.section("Saved backups")
  if not UI.rowShown("backupList") then return end
  if mod.overlayBackupsRead ~= true then
    mod.backupList(true)
    mod.overlayBackupsRead = true
  end
  local rows = mod.backupList()
  if ImGui.AlignTextToFramePadding then ImGui.AlignTextToFramePadding() end
  ImGui.Text(T.backupList[1])
  UI.tooltip(T.backupList[2])
  if #rows == 0 then
    UI.note(T.backupNone)
  end
  local arm = mod.backupArm
  if arm and arm.at <= now then arm, mod.backupArm = nil, nil end
  local frameH = (ImGui.GetFrameHeight and tonumber((ImGui.GetFrameHeight()))) or 30
  local iconW = frameH + 8
  local restoreGlyph = UI.icon(UI.ICONS.restore, true)
  local deleteGlyph = UI.icon(UI.ICONS.delete, true)
  local function buttonWidth(label, glyph)
    if glyph ~= "" and label == glyph then return iconW end
    local measured = ImGui.CalcTextSize and tonumber((ImGui.CalcTextSize(label))) or nil
    return (measured or (#label * 7)) + 12
  end
  for i = #rows, 1, -1 do
    local row = rows[i]
    local hovered, rowW = true, nil
    if ImGui.GetCursorScreenPos and ImGui.IsMouseHoveringRect and ImGui.GetContentRegionAvail then
      local rowX, rowY = ImGui.GetCursorScreenPos()
      rowW = tonumber((ImGui.GetContentRegionAvail()))
      if tonumber(rowX) and tonumber(rowY) and rowW then
        hovered = ImGui.IsMouseHoveringRect(rowX, rowY, rowX + rowW, rowY + frameH) == true
      end
    end
    local armedRestore = arm ~= nil and arm.what == "restore" and arm.file == row.file
    local armedDelete = arm ~= nil and arm.what == "delete" and arm.file == row.file
    if ImGui.AlignTextToFramePadding then ImGui.AlignTextToFramePadding() end
    ImGui.Text(row.name .. "   " .. row.date)
    if hovered or armedRestore or armedDelete then
      local restoreLabel = armedRestore and T.backupRestoreArmed[1] or (restoreGlyph ~= "" and restoreGlyph or T.backupRestore[1])
      local deleteLabel = armedDelete and T.backupDeleteArmed[1] or (deleteGlyph ~= "" and deleteGlyph or T.backupDelete[1])
      local restoreW = buttonWidth(restoreLabel, restoreGlyph)
      local deleteW = buttonWidth(deleteLabel, deleteGlyph)
      if ImGui.SameLine then
        if rowW then ImGui.SameLine(rowW - restoreW - deleteW - 10) else ImGui.SameLine(UI.LABEL_COLUMN) end
      end
      if ImGui.Button(restoreLabel .. "##backup_restore_" .. row.file, restoreW, 0) then
        if armedRestore then
          mod.backupArm = nil
          local ok = mod.backupRestore(row, "CET window")
          mod.backupNotice, mod.backupNoticeUntil = (ok and T.backupRestored or T.backupFailed), now + 4
        else
          mod.backupArm = { what = "restore", file = row.file, at = now + 3 }
        end
      end
      UI.tooltip(T.backupRestore[2])
      if ImGui.SameLine then ImGui.SameLine() end
      if ImGui.Button(deleteLabel .. "##backup_delete_" .. row.file, deleteW, 0) then
        if armedDelete then
          mod.backupArm = nil
          mod.backupDelete(row, "CET window")
        else
          mod.backupArm = { what = "delete", file = row.file, at = now + 3 }
        end
      end
      UI.tooltip(T.backupDelete[2])
    end
  end
  if mod.backupNotice and (mod.backupNoticeUntil or 0) > now then
    UI.note(mod.backupNotice)
  end
end

mod.overlayHeader = function()
  local mode = state.enabled and "Third person" or "First person"
  local autoNote = ""
  if state.autoPerspective.override ~= "none" then
    local reason = state.autoPerspective.override
    if reason == "combat" and state.autoPerspective.animationOnly then
      reason = "animation"
    end
    autoNote = "  (" .. (AUTO_REASON_TEXT[reason] or reason) .. ")"
  end
  local T = TEXT
  local shownKey = keyDisplayName(config.nativeToggleKey)
  UI.note(T.headerPerspective[1] .. ": " .. mode .. autoNote)
  if state.autoPerspective.override ~= "none" then
    UI.note(T.headerWhenEnds[1] .. ": " .. (state.autoPerspective.userWantsTpp and "third person" or "first person"))
  end
  UI.note(T.headerKey[1] .. ": " .. (shownKey or T.headerKeyNone[1]))
  UI.gap(4)
  if UI.wideButton(UI.icon(UI.ICONS.swap) .. (state.autoPerspective.userWantsTpp and T.switchToFpp[1] or T.switchToTpp[1])) then
    autoTppHandleToggle()
  end
end

registerForEvent("onDraw", function()
  if not ImGui then
    return
  end

  mod.drawPhotoModeToast()

  if not state.overlayOpen then
    return
  end

  local flags = 0
  if mod.overlayRegionLast and ImGuiWindowFlags and ImGuiWindowFlags.NoScrollbar then
    flags = ImGuiWindowFlags.NoScrollbar
  end
  mod.overlayRegionLast = nil

  if ImGui.SetNextWindowPos and ImGuiCond and ImGuiCond.FirstUseEver then
    ImGui.SetNextWindowPos(40, 240, ImGuiCond.FirstUseEver)
  end

  if ImGui.SetNextWindowSize and ImGuiCond and ImGuiCond.FirstUseEver then
    ImGui.SetNextWindowSize(UI.FIRST_WIDTH, UI.FIRST_HEIGHT, ImGuiCond.FirstUseEver)
  end
  if ImGui.SetNextWindowSizeConstraints then
    ImGui.SetNextWindowSizeConstraints(UI.MIN_WIDTH, UI.MIN_HEIGHT, 4096, 4096)
  end

  local uiVars = UI.pushWindowStyle()
  local uiCols = UI.pushWindowColors()
  if ImGui.Begin("Immersive Third Person", flags) then
    local okDraw = pcall(function()
      local nativeSettingsPrev = mod.nativeSettingsSnapshot()
      local T = TEXT
      mod.overlayHeader()
      UI.gap(6)
      UI.searchBox()
      if not UI.searchEmpty() then
        UI.gap(6)
        local tabs = UI.tabsBegin("##itp_pages")
        UI.page(tabs, "Camera", mod.overlayPageCamera)
        UI.page(tabs, "Motion", mod.overlayPageMotion)
        UI.page(tabs, "Movement", mod.overlayPageMovement)
        UI.page(tabs, "Character", mod.overlayPageCharacter)
        UI.page(tabs, "Perspective", mod.overlayPagePerspective)
        UI.page(tabs, "Body", mod.overlayPageBody)
        UI.page(tabs, "General", mod.overlayPageGeneral)
        UI.page(tabs, "API", mod.overlayPageApi)
        UI.page(tabs, "Backups", mod.overlayPageBackups)
        UI.tabsEnd(tabs)
      end

      UI.gap(8)
      if ImGui.Separator then ImGui.Separator() end
      UI.gap(4)
      local armed = (mod.restoreArmUntil or 0) > (state.modClock or 0)
      if UI.wideButton(UI.icon(UI.ICONS.restore) .. (armed and T.restoreDefaultsArmed[1] or T.restoreDefaults[1])) then
        if armed then
          mod.restoreArmUntil = nil
          mod.restoreDefaults("CET window")
        else
          mod.restoreArmUntil = (state.modClock or 0) + 3
        end
      end
      UI.tooltip(T.restoreDefaults[2])

      mod.nativeSettingsPush(nativeSettingsPrev)
    end)
    if not okDraw then UI.unwind() end
  end
  ImGui.End()
  UI.popWindowStyle(uiVars)
  UI.popColor(uiCols)

end)

registerForEvent("onShutdown", function()
  state.frameSeq = (state.frameSeq or 0) + 1
  state.playerReadMemo = nil
  state.mirrorScreenOpen = false
  state.mirrorChoicePending = false
  saveSettings()
  if state.groundLevel.owed then
    state.groundLevel.owed = false
    local groundLevel = getScriptableSystem("TPPCameraGroundLevel")
    if groundLevel then pcall(groundLevel.Restore, groundLevel) end
  end
  if state.holocallEyes.owed then
    state.holocallEyes.owed = false
    mod.callMethod(getScriptableSystem("TPPCameraHolocallEyes"), "Restore")
  end
  state.playerCached = nil
  state.playerFrame = nil
  if state.bodySliders.on then
    local bodyPlayer = getPlayer()
    if bodyPlayer then pcall(mod.bodySlidersWriteAll, bodyPlayer, nil, true) end
  end
  state.bodySliders.values = {}
  if state.spatialAudio.turned then
    mod.spatialAudioForget()
    pcall(mod.spatialAudioHandBack, state.spatialAudio)
  end
  pcall(function() mod.headLookStop("shutdown", true) end)
  state.headLookActive = false
  pcall(function()
    local sp = getPlayer()
    if sp then mod.applyHeadLookGate(sp, false, "shutdown", true) end
  end)
  state.headGateOn = false
  state.headGateOffAt = nil
  pcall(function() mod.setVanillaLookAtSuppress(false, "shutdown") end)
  pcall(function() Game.ITPHeadGuardSetEnabled(false) end)
  state.headGuardApplied = false
  pcall(function()
    if state.move360.wasOn then mod.move360StandDown("shutdown") end
  end)
  pcall(function() mod.turnWindowRelease() end)
  pcall(mod.updateForwardLock, getPlayer())
  pcall(function()
    if state.pickupRange.natArmed then mod.pickupRangeNative("ITPLootRangeDisarm") end
  end)
  pcall(function() mod.dropTppConsumableGate(getPlayer(), "shutdown") end)
  if state.enabled then
    pcall(restoreFppMode, true)
  elseif state.pendingFppRestore or state.pendingFppCleanup then
    if state.pendingFppRestore then
      pcall(finishFppRestore, "shutdown")
    end
    if state.pendingFppCleanup then
      pcall(completeFppBodyCleanup, "shutdown")
    end
  end
  if not state.enabled and state.sceneWrapperUp then
    pcall(setTppCustomAnims, getPlayer(), false, "shutdown")
  end
  pcall(mod.sceneRedirectOff)
  pcall(mod.liveSwitchOff)
  pcall(function() mod.applyConsumableTiming("FPP", "shutdown", true) end)
  if not state.enabled and (state.switchEpoch or 0) > 0 and state.fppCameraRestored ~= false then
    pcall(function()
      local sp = getPlayer()
      local cam = sp and getTppCamera(sp) or nil
      if cam and cam.Deactivate and not mod.gameDrivesCamera() then
        cam:Deactivate(0.0)
      end
    end)
  end
end)

mod.apiResolve = function(headLook, name)
  local now = state.frameClock or 0
  local handle, missAt
  if headLook then
    handle, missAt = state.apiHeadLook, state.apiHeadLookMissAt
  else
    handle, missAt = state.apiSystem, state.apiSystemMissAt
  end
  if handle then return handle end
  if missAt ~= nil and (now - missAt) >= 0 and (now - missAt) < 1.0 then return nil end
  handle = getScriptableSystem(name)
  local miss = nil
  if not handle then miss = now end
  if headLook then
    state.apiHeadLook, state.apiHeadLookMissAt = handle, miss
  else
    state.apiSystem, state.apiSystemMissAt = handle, miss
  end
  return handle
end

mod.apiPaused = function()
  if state.apiPausedFrame == state.frameSeq then
    return state.apiPausedValue == true
  end
  local paused = state.gamePausedSeq == state.frameSeq and state.gamePausedValue == true
  local timeSystem = state.apiTimeSystem
  if timeSystem == nil and not state.sessionGapActive and Game and Game.GetTimeSystem then
    local okGet, got = pcall(Game.GetTimeSystem)
    if okGet and got then
      timeSystem = got
      state.apiTimeSystem = got
    end
  end
  if not paused and timeSystem ~= nil then
    local okRead, value = mod.callMethod(timeSystem, "IsPausedState")
    if not okRead then
      state.apiTimeSystem = nil
    elseif value == true then
      paused = true
    end
  end
  state.apiPausedFrame = state.frameSeq
  state.apiPausedValue = paused
  return paused
end

mod.apiBuild = function()
  local Api = mod.loadModule("api")
  if type(Api) ~= "table" or type(Api.new) ~= "function" then
    return nil
  end
  local ok, core = pcall(Api.new, {
    config = config,
    state = state,
    system = function() return mod.apiResolve(false, Api.SYSTEM) end,
    headLook = function() return mod.apiResolve(true, Api.HEADLOOK_SYSTEM) end,
    dropSystems = function(backoff, which)
      local missAt = nil
      if backoff then missAt = state.frameClock or 0 end
      if which ~= "headLook" then state.apiSystem, state.apiSystemMissAt = nil, missAt end
      if which ~= "system" then state.apiHeadLook, state.apiHeadLookMissAt = nil, missAt end
      if which == "headLook" then return end
      state.apiTimeSystem = nil
    end,
    call = mod.callMethod,
    bridgeCall = mod.bridgeCall,
    cname = makeCName,
    cnameAdd = function(value)
      if CName and CName.add then pcall(CName.add, value) end
      return makeCName(value)
    end,
    clock = function() return state.modClock or 0 end,
    paused = function() return mod.apiPaused() end,
    player = getPlayer,
    psmInt = autoReadPsmInt,
    psmDetailed = mod.psmDetailed,
    moving = function() return mod.physicallyMoving() == true end,
    outsideBody = function() return mod.outsideBody() == true end,
    mirror = function() return mod.isMirrorCreatorActive() == true end,
    frontView = function() return mod.frontViewActive() == true end,
    idleStance = function(detailed, stanceOnly)
      local states = mod.headLookIdleStates
      if states == nil then states = mod.headLookIdleResolve() end
      if stanceOnly then
        if states and detailed ~= nil and detailed ~= states.stand and detailed ~= states.crouch then return false end
        return not mod.knockdownHoldsOrbit()
      end
      return mod.headLookStanceIdle(getPlayer(), detailed, states or nil)
    end,
    settingsText = settingsText,
    sliders = mod.bodySliderApiRoster,
    overrideWord = function()
      local ap = state.autoPerspective
      if ap.override == "combat" and ap.animationOnly then return "animation" end
      return ap.override or "none"
    end,
    sceneState = function()
      local ap = state.autoPerspective or {}
      local tr = state.cameraTransition
      local rebind = state.lastBodyRebindAt
      local clock = state.frameClock or 0
      local hold = state.gameCameraHold
      return {
        tier = ap.sceneTier, liveTier = ap.sceneLiveTier, kept = ap.sceneReleased == true,
        mirror = ap.sceneMirror == true, mirrorCreator = mod.isMirrorCreatorActive() == true,
        cameraLatch = ap.sceneCameraFirst == true, cameraFirst = state.headCameraFirst == true,
        cameraFirstHeld = state.headCameraFirstHeld == true, cameraReadable = state.headCameraReadable == true,
        transition = { kind = tr and (tr.kind or "other") or "none", elapsed = tr and tr.elapsed or 0,
                       duration = tr and tr.duration or 0 },
        verifiedCamera = state.verifiedCamera, headOurs = state.tppHeadEquipped == true,
        headGuard = state.headGuardApplied == true,
        poke = { pending = state.pendingTppAnimPoke ~= nil,
                 sinceRebind = rebind and ((state.modClock or 0) - rebind) or -1 },
        hold = hold or "none", holdTerm = state.gameCameraTerm or "none", holdBare = state.gameCameraBare == true,
        holdSince = (hold ~= nil and state.gameCameraHoldAt ~= nil) and (clock - state.gameCameraHoldAt) or -1,
        debts = { restore = state.cameraDebtRestore == true, pop = state.cameraDebtPop == true },
        lastCameraCall = { site = state.cameraCallSite or "none",
                           ago = state.cameraCallAt and (clock - state.cameraCallAt) or -1 },
        lastRefused = { site = state.cameraRefusedSite or "none",
                        ago = state.cameraRefusedAt and (clock - state.cameraRefusedAt) or -1 },
      }
    end,
  })
  if not ok or type(core) ~= "table" then return nil end
  return core
end

mod.apiCore = mod.apiBuild()
mod.api = mod.apiCore and mod.apiCore.public or nil
mod.apiFrame = mod.apiCore and mod.apiCore.frame or nil
mod.apiLook = mod.apiCore and mod.apiCore.look or nil
mod.apiBody = mod.apiCore and mod.apiCore.body or nil
mod.apiAudio = mod.apiCore and mod.apiCore.audio or nil
mod.apiGround = mod.apiCore and mod.apiCore.ground or nil
mod.apiTick = function(delta)
  if mod.apiCore then mod.apiCore.tick(delta) end
end

return mod.api
