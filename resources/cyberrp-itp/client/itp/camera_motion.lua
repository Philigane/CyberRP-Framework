local CameraMotion = {}
CameraMotion.__index = CameraMotion

local TAU = math.pi * 2.0
local SPRINT_SPEED = 5.8
local MOVING_SPEED = 0.30
local STRIDE_METERS = 1.40
local LANDING_SECONDS = 0.45
local DEFAULT_DISTANCE = 2.40
local SLIDE_TILT_MAX = 90.0
local DEFAULTS = {
  enabled = true,
  motionStrength = 1.0,
  dynamicDistance = true,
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
  walkPull = 0.25,
  jogPull = 0.50,
  sprintPull = 0.75,
  slideTilt = 20.00,
  slideTiltEase = 0.60,
  distanceResponse = 0.25,
  distanceReturnResponse = 0.70,
  distanceMoveDeadzone = 0.30,
  distanceWalkSpeed = 2.20,
  distanceJogSpeed = 5.80,
  distanceSprintSpeed = 7.20,
  dynamicHeight = true,
  heightStrength = 1.0,
  heightResponse = 0.30,
  crouchDrop = 0.55,
  slideDrop = 0.80,
  sprintDrop = 0.35,
}

local function clamp(value, minimum, maximum)
  if value < minimum then return minimum end
  if value > maximum then return maximum end
  return value
end

local function smoothstep(edge0, edge1, value)
  if edge1 <= edge0 then return value >= edge1 and 1.0 or 0.0 end
  local t = clamp((value - edge0) / (edge1 - edge0), 0.0, 1.0)
  return t * t * (3.0 - 2.0 * t)
end

local function criticalSpring(position, velocity, target, response, dt)
  if dt <= 0.0 then return position, velocity end
  if response <= 0.0001 then return target, 0.0 end
  local omega = 4.0 / response
  local error0 = position - target
  local helper = velocity + omega * error0
  local decay = math.exp(-omega * dt)
  local offset = (error0 + helper * dt) * decay
  local nextVelocity = (velocity - omega * helper * dt) * decay
  return target + offset, nextVelocity
end

local function configValue(config, key)
  local value = config and config[key]
  if value == nil then return DEFAULTS[key] end
  return value
end

local function motionGain(config, key)
  if not configValue(config, "advanced") then return DEFAULTS[key] end
  return configValue(config, key)
end

function CameraMotion.speedDistance(speed, config)
  local value = math.max(0.0, speed or 0.0)
  local dead = configValue(config, "distanceMoveDeadzone")
  local walkSpeed = configValue(config, "distanceWalkSpeed")
  local jogSpeed = configValue(config, "distanceJogSpeed")
  local sprintSpeed = configValue(config, "distanceSprintSpeed")
  local walkPull = math.max(0.0, motionGain(config, "walkPull"))
  local jogPull = math.max(0.0, motionGain(config, "jogPull"))
  local sprintPull = math.max(0.0, motionGain(config, "sprintPull"))
  if value <= dead then return 0.0 end
  if value <= walkSpeed then
    return walkPull * smoothstep(dead, walkSpeed, value)
  end
  if value <= jogSpeed then
    return walkPull + (jogPull - walkPull) * smoothstep(walkSpeed, jogSpeed, value)
  end
  return jogPull + (sprintPull - jogPull) * smoothstep(jogSpeed, sprintSpeed, value)
end

function CameraMotion.new(config)
  local self = setmetatable({}, CameraMotion)
  self.config = config or {}
  self:reset(nil)
  return self
end

function CameraMotion:reset(sample)
  sample = sample or {}
  self.clock = 0.0
  self.walkPhase = 0.0
  self.distance = sample.baseDistance or DEFAULT_DISTANCE
  self.distanceVelocity = 0.0
  self.sprintBlend = 0.0
  self.sprintVelocity = 0.0
  self.shakeBlend = 0.0
  self.shakeVelocity = 0.0
  self.lastSpeed = sample.speed or 0.0
  self.speedSlow = sample.speed or 0.0
  self.accelerationTilt = 0.0
  self.accelerationTiltVelocity = 0.0
  self.landingTime = -1.0
  self.landingCooldown = 0.0
  self.lastHardLanding = false
  self.heightOffset = 0.0
  self.heightVelocity = 0.0
  self.heightSource = nil
  self.slideTilt = 0.0
  self.slideTiltPhase = 0.0
  self.slideTiltAmplitude = 0.0
end

local function zeroOutput(baseDistance)
  return {
    distance = baseDistance,
    motionX = 0.0,
    motionY = 0.0,
    motionZ = 0.0,
    motionYaw = 0.0,
    motionPitch = 0.0,
    motionRoll = 0.0,
    viewRoll = 0.0,
    heightOffset = 0.0,
  }
end

local function holdOutput(self)
  return {
    distance = self.distance,
    motionX = 0.0, motionY = 0.0, motionZ = 0.0,
    motionYaw = 0.0, motionPitch = 0.0, motionRoll = 0.0, viewRoll = self.slideTilt,
    heightOffset = self.heightOffset,
  }
end

function CameraMotion:solveSlideTilt(target, dt)
  local ease = math.max(0.05, configValue(self.config, "slideTiltEase"))
  local phaseTarget = 0.0
  if target < -0.0001 then
    phaseTarget = 1.0
    self.slideTiltAmplitude = target
  end
  local rate = math.max(0.0, dt) / ease
  if self.slideTiltPhase < phaseTarget then
    self.slideTiltPhase = math.min(phaseTarget, self.slideTiltPhase + rate)
  elseif self.slideTiltPhase > phaseTarget then
    self.slideTiltPhase = math.max(phaseTarget, self.slideTiltPhase - rate)
  end
  if self.slideTiltPhase <= 0.0 then
    self.slideTiltAmplitude = 0.0
  end
  self.slideTilt = self.slideTiltAmplitude * smoothstep(0.0, 1.0, self.slideTiltPhase)
end

function CameraMotion:solveDistance(speed, baseDistance, dt)
  local distanceTarget = baseDistance
  if configValue(self.config, "dynamicDistance") then
    distanceTarget = distanceTarget + CameraMotion.speedDistance(speed, self.config)
  end
  local response = configValue(self.config, "distanceResponse")
  if distanceTarget < self.distance then
    response = configValue(self.config, "distanceReturnResponse")
  end
  self.distance, self.distanceVelocity = criticalSpring(
    self.distance, self.distanceVelocity, distanceTarget, response, dt)
end

function CameraMotion:step(dt, sample)
  sample = sample or {}
  dt = clamp(dt or 0.0, 0.0, 0.10)
  local baseDistance = sample.baseDistance or DEFAULT_DISTANCE
  if not configValue(self.config, "enabled") or sample.enabled == false or sample.eligible == false then
    if sample.distanceEligible == true and configValue(self.config, "enabled")
      and sample.enabled ~= false then
      local speed = math.max(0.0, sample.speed or 0.0)
      self:solveDistance(speed, baseDistance, dt)
      self.heightOffset, self.heightVelocity = criticalSpring(
        self.heightOffset, self.heightVelocity, 0.0,
        configValue(self.config, "heightResponse"), dt)
      self:solveSlideTilt(0.0, dt)
      self.lastSpeed = speed
      self.speedSlow = speed
      return holdOutput(self)
    end
    if configValue(self.config, "enabled") and sample.enabled ~= false then
      local distanceTarget = baseDistance
      self.distance, self.distanceVelocity = criticalSpring(
        self.distance, self.distanceVelocity, distanceTarget,
        configValue(self.config, "distanceReturnResponse"), dt)
      self.heightOffset, self.heightVelocity = criticalSpring(
        self.heightOffset, self.heightVelocity, 0.0,
        configValue(self.config, "heightResponse"), dt)
      self:solveSlideTilt(0.0, dt)
      self.lastSpeed = math.max(0.0, sample.speed or 0.0)
      self.speedSlow = math.max(0.0, sample.speed or 0.0)
      return holdOutput(self)
    end
    self:reset(sample)
    return zeroOutput(baseDistance)
  end

  self.clock = self.clock + dt
  local speed = math.max(0.0, sample.speed or 0.0)
  self:solveDistance(speed, baseDistance, dt)

  local heightTarget = 0.0
  if configValue(self.config, "dynamicHeight") then
    local heightStrength = clamp(configValue(self.config, "heightStrength"), 0.0, 1.5)
    if sample.stance == "crouch" then
      heightTarget = -configValue(self.config, "crouchDrop") * heightStrength
    elseif sample.stance == "slide" then
      heightTarget = -configValue(self.config, "slideDrop") * heightStrength
    elseif sample.stance == "sprint" and sample.sprintLean ~= false then
      heightTarget = -configValue(self.config, "sprintDrop") * heightStrength
    end
  end
  if heightTarget < -0.0001 then
    self.heightSource = sample.stance
  end
  local heightResponse = configValue(self.config, "heightResponse")
  if heightTarget >= -0.0001 and self.heightSource == "sprint" then
    heightResponse = configValue(self.config, "distanceReturnResponse")
  end
  self.heightOffset, self.heightVelocity = criticalSpring(
    self.heightOffset, self.heightVelocity, heightTarget, heightResponse, dt)
  if heightTarget >= -0.0001 and self.heightOffset > -0.005 then
    self.heightSource = nil
  end

  local tiltTarget = 0.0
  if sample.stance == "slide" then
    tiltTarget = -clamp(motionGain(self.config, "slideTilt"), 0.0, SLIDE_TILT_MAX)
  end
  self:solveSlideTilt(tiltTarget, dt)

  self.walkPhase = self.walkPhase + math.max(0.0, sample.travelDistance or 0.0) * (TAU / STRIDE_METERS)
  local sprintTarget = (sample.stance == "sprint" or speed >= SPRINT_SPEED) and 1.0 or 0.0
  self.sprintBlend, self.sprintVelocity = criticalSpring(
    self.sprintBlend, self.sprintVelocity, sprintTarget, 0.25, dt)
  local shakeTarget = 0.0
  if sample.stance == "sprint" or speed >= SPRINT_SPEED then
    shakeTarget = motionGain(self.config, "sprintShake")
  elseif sample.stance == "jog" then
    shakeTarget = motionGain(self.config, "jogShake")
  elseif sample.stance == "walk" and (speed >= MOVING_SPEED or sample.movementActive) then
    shakeTarget = motionGain(self.config, "walkShake")
  end
  self.shakeBlend, self.shakeVelocity = criticalSpring(
    self.shakeBlend, self.shakeVelocity, shakeTarget, 0.25, dt)

  local rawAcceleration = (speed - self.lastSpeed) / math.max(dt, 0.001)
  self.lastSpeed = speed
  local advanced = configValue(self.config, "advanced") and true or false
  self.speedSlow = self.speedSlow + (speed - self.speedSlow) * math.min(1.0, dt / 0.30)
  local tiltGate = advanced and 1.0 or self.sprintBlend
  local tiltRate = advanced and ((speed - self.speedSlow) / 0.30) or rawAcceleration
  local accelerationGoal = clamp(-tiltRate * 0.08, -0.70, 0.70) * tiltGate
    * motionGain(self.config, "accelTilt")
  self.accelerationTilt, self.accelerationTiltVelocity = criticalSpring(
    self.accelerationTilt, self.accelerationTiltVelocity, accelerationGoal, 0.12, dt)

  self.landingCooldown = math.max(0.0, self.landingCooldown - dt)
  local hardLanding = sample.hardLanding and true or false
  if hardLanding and not self.lastHardLanding and self.landingCooldown <= 0.0 then
    self.landingTime = 0.0
    self.landingCooldown = 1.0
  end
  self.lastHardLanding = hardLanding
  if self.landingTime >= 0.0 then
    self.landingTime = self.landingTime + dt
    if self.landingTime > LANDING_SECONDS then self.landingTime = -1.0 end
  end

  local motionX, motionY, motionZ = 0.0, 0.0, 0.0
  local motionYaw, motionPitch, motionRoll = 0.0, 0.0, 0.0
  local strength = configValue(self.config, "cinematicMotion")
    and clamp(configValue(self.config, "motionStrength"), 0.0, 5.0)
    or 0.0
  local amplitudeScale = strength / 1.5

  if strength > 0.0 then
    local suppressGait = self.landingCooldown > 0.0
    if not suppressGait and speed < MOVING_SPEED and (sample.stance == "stand" or sample.stance == "walk") then
      local idleSway = motionGain(self.config, "idleSway")
      motionZ = motionZ + 0.006 * idleSway * math.sin(self.clock * TAU * 0.25)
      motionPitch = motionPitch + 0.12 * idleSway * math.sin(self.clock * TAU * 0.25 + math.pi * 0.5)
    elseif not suppressGait and sample.stance == "walk" then
      local walkBob = motionGain(self.config, "walkBob")
      motionZ = motionZ + 0.012 * walkBob * math.sin(self.walkPhase * 2.0)
      motionPitch = motionPitch + 0.20 * walkBob * math.sin(self.walkPhase)
    elseif not suppressGait and sample.movementActive and sample.stance == "jog" then
      local jogBob = motionGain(self.config, "jogBob")
      motionZ = motionZ + 0.012 * jogBob * math.sin(self.walkPhase * 2.0)
      motionPitch = motionPitch + 0.20 * jogBob * math.sin(self.walkPhase)
    end

    motionX = motionX + 0.010 * self.shakeBlend * math.sin(self.clock * TAU * 7.1)
    motionY = motionY + 0.006 * self.shakeBlend * math.sin(self.clock * TAU * 5.3 + 0.7)
    motionYaw = motionYaw + 0.35 * self.shakeBlend * math.sin(self.clock * TAU * 4.1)
    motionRoll = motionRoll + 0.20 * self.shakeBlend * math.sin(self.clock * TAU * 1.6)
    motionPitch = motionPitch + self.accelerationTilt

    if self.landingTime >= 0.0 then
      local u = self.landingTime / LANDING_SECONDS
      local envelope = math.sin(math.pi * u) * (1.0 - 0.35 * u)
      local landingShake = motionGain(self.config, "landingShake")
      motionZ = motionZ - 0.07 * landingShake * envelope
      motionPitch = motionPitch + 1.0 * landingShake * envelope
    end

    motionX, motionY, motionZ = motionX * amplitudeScale, motionY * amplitudeScale, motionZ * amplitudeScale
    motionYaw, motionPitch, motionRoll = motionYaw * amplitudeScale,
      motionPitch * amplitudeScale, motionRoll * amplitudeScale
  end

  return {
    distance = self.distance,
    heightOffset = self.heightOffset,
    motionX = motionX,
    motionY = motionY,
    motionZ = motionZ,
    motionYaw = motionYaw,
    motionPitch = motionPitch,
    motionRoll = motionRoll,
    viewRoll = self.slideTilt,
  }
end

return CameraMotion
