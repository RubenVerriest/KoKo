"use strict";

const DEFAULT_WIDTH = 900;
let WIDTH = DEFAULT_WIDTH;
const HEIGHT = 620;
const FIELD_TOP = 90;
const FIELD_BOTTOM = HEIGHT - 24;
const PORTAL_LOCATIONS = [
  [0.28, 0.28],
  [0.5, 0.24],
  [0.72, 0.42],
  [0.28, 0.68],
  [0.5, 0.74],
  [0.72, 0.68],
];
const MENU_BUTTON_WIDTH = 460;
const CRYSTAL_GOAL = 8;
const CRYSTALS_ON_MAP = 6;
const PLAYER_SPEED = 245;
const DRONE_SPEED = 82;
const MEMORY_PAIR_OPTIONS = [6, 8, 10];
const MEMORY_OPTION_WIDTH = 108;
const MEMORY_OPTION_GAP = 12;
const MEMORY_OPTION_Y = 370;
const MEMORY_OPTION_HEIGHT = 44;
const ARCADE_LEADERBOARD_KEY = "koko-arcade-leaderboards-v1";
const DASH_DURATION = 0.18;
const DASH_COOLDOWN = 1.1;
const DRONE_SPAWN_INTERVAL = 18;
const DRONE_WARNING_TIME = 3;
const POWERUP_TYPES = ["magnet", "slow", "boost"];
const POWERUP_DURATIONS = Object.freeze({
  magnet: 8,
  slow: 5,
  boost: 6,
});
const SAVE_COUNT = 3;
const LOCAL_LEADERBOARD_KEY = "kosmische-koerier-leaderboard-v2";
const LEGACY_LOCAL_LEADERBOARD_KEY = "kosmische-koerier-leaderboard";
const LOCAL_LEADERBOARD_SIZE = 10;
const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");
const joystick = document.querySelector("#joystick");
const joystickKnob = document.querySelector(".joystick-knob");
const dashButton = document.querySelector(".dash-button");
const pauseButton = document.querySelector("#pause-button");
const saveButton = document.querySelector("#save-button");
const nextLevelButton = document.querySelector("#next-level-button");
const gameHub = document.querySelector("#game-hub");
const gameView = document.querySelector("#game-view");
const touchControls = document.querySelector("#touch-controls");
const gameControls = document.querySelector("#game-controls");
const arcadeLeaderboardButton = document.querySelector("#arcade-leaderboard-button");
const pageTitle = document.querySelector("#page-title");
const pageTagline = document.querySelector("#page-tagline");
const activeGameTitle = document.querySelector("#active-game-title");
const pressedKeys = new Set();
let joystickPointerId = null;
let joystickInput = { x: 0, y: 0 };
let activeGame = null;
let arcade = null;
let arcadeBest = {
  meteor: 0,
  blaster: 0,
  lander: 0,
  memory: 0,
  snake: 0,
};
let arcadeLeaderboards = {
  meteor: [],
  blaster: [],
  lander: [],
  memory: [],
  snake: [],
};
const stars = Array.from({ length: 100 }, () => ({
  x: Math.random() * WIDTH,
  y: FIELD_TOP + Math.random() * (HEIGHT - FIELD_TOP),
  radius: Math.random() < 0.82 ? 1 : 2,
}));
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = WIDTH * pixelRatio;
canvas.height = HEIGHT * pixelRatio;
context.scale(pixelRatio, pixelRatio);

let notice = "";
let saveSlots = Array(SAVE_COUNT).fill(null);
let localScores = [];

function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function isFinitePair(value) {
  return Array.isArray(value)
    && value.length === 2
    && value.every((coordinate) =>
      typeof coordinate === "number" && Number.isFinite(coordinate)
    );
}

class GameState {
  constructor() {
    this.reset();
  }

  reset() {
    this.level = 1;
    this.player = [WIDTH / 2, HEIGHT / 2];
    this.playerDirection = [1, 0];
    this.walls = this.levelWalls();
    this.crystals = [];
    this.drones = [];
    this.collected = 0;
    this.totalCrystals = 0;
    this.health = 3;
    this.shieldCharges = 0;
    this.shieldPickup = null;
    this.powerups = [];
    this.magnetTime = 0;
    this.slowTime = 0;
    this.boostTime = 0;
    this.elapsed = 0;
    this.pendingDroneSpawn = null;
    this.droneArrowSpawn = null;
    this.droneArrowTime = 0;
    this.invulnerable = 0;
    this.dashCooldown = 0;
    this.dashTime = 0;
    this.screen = "playing";
    this.resultRecorded = false;
    this.spawnCrystals(this.crystalSpawnCount);
    this.spawnDrone();
    this.spawnShieldPickup();
    this.spawnPowerups();
  }

  get crystalGoal() {
    return this.level * CRYSTAL_GOAL;
  }

  get crystalSpawnCount() {
    return Math.ceil(CRYSTALS_ON_MAP * 1.1 ** (this.level - 1));
  }

  get portal() {
    const firstLocation = (this.level - 1) % PORTAL_LOCATIONS.length;
    for (let offset = 0; offset < PORTAL_LOCATIONS.length; offset += 1) {
      const location = PORTAL_LOCATIONS[
        (firstLocation + offset) % PORTAL_LOCATIONS.length
      ];
      const position = [
        WIDTH * location[0],
        FIELD_TOP + (FIELD_BOTTOM - FIELD_TOP) * location[1],
      ];
      if (!this.overlapsWall(...position, 28)) {
        return position;
      }
    }
    return [WIDTH * 0.75, FIELD_TOP + 80];
  }

  levelWalls(level = this.level) {
    if (level % 4 !== 0) {
      return [];
    }
    const offset = (WIDTH - DEFAULT_WIDTH) / 2;
    return [
      [280 + offset, 180, 310 + offset, 350],
      [570 + offset, 340, 600 + offset, 510],
    ];
  }

  overlapsWall(x, y, radius, walls = this.walls) {
    return walls.some(([left, top, right, bottom]) =>
      left - radius <= x && x <= right + radius
      && top - radius <= y && y <= bottom + radius
    );
  }

  segmentHitsWall(start, end, radius) {
    for (const [wallLeft, wallTop, wallRight, wallBottom] of this.walls) {
      const left = wallLeft - radius - 1;
      const top = wallTop - radius - 1;
      const right = wallRight + radius + 1;
      const bottom = wallBottom + radius + 1;
      let minimumT = 0;
      let maximumT = 1;
      const axes = [
        [start[0], end[0] - start[0], left, right],
        [start[1], end[1] - start[1], top, bottom],
      ];
      for (const [origin, delta, minimum, maximum] of axes) {
        if (delta === 0) {
          if (origin < minimum || origin > maximum) {
            minimumT = 1;
            maximumT = 0;
            break;
          }
        } else {
          const first = (minimum - origin) / delta;
          const second = (maximum - origin) / delta;
          minimumT = Math.max(minimumT, Math.min(first, second));
          maximumT = Math.min(maximumT, Math.max(first, second));
          if (minimumT > maximumT) {
            break;
          }
        }
      }
      if (minimumT <= maximumT) {
        return true;
      }
    }
    return false;
  }

  droneTarget(index) {
    const count = this.drones.length;
    const cycle = Math.max(2.4, count * 1.25);
    const attackPhase = (this.elapsed - index * cycle / count) % cycle;
    const radius = attackPhase < 0.8 ? 22 : 42;
    const angle = 2 * Math.PI * index / count + this.elapsed * 0.3;
    return [
      Math.min(Math.max(this.player[0] + Math.cos(angle) * radius, 20), WIDTH - 20),
      Math.min(
        Math.max(this.player[1] + Math.sin(angle) * radius, FIELD_TOP - 10),
        FIELD_BOTTOM + 10,
      ),
    ];
  }

  droneWaypoint(drone, target = this.player) {
    if (!this.segmentHitsWall(drone, target, 14)) {
      return target;
    }
    const waypoints = [drone, target];
    const margin = 18;
    for (const [left, top, right, bottom] of this.walls) {
      waypoints.push(
        [left - margin, top - margin],
        [left - margin, bottom + margin],
        [right + margin, top - margin],
        [right + margin, bottom + margin],
      );
    }

    const costs = Array(waypoints.length).fill(Infinity);
    const previous = Array(waypoints.length).fill(null);
    const remaining = new Set(waypoints.map((_, index) => index));
    costs[0] = 0;
    while (remaining.size) {
      let current = null;
      for (const index of remaining) {
        if (current === null || costs[index] < costs[current]) {
          current = index;
        }
      }
      if (current === null || !Number.isFinite(costs[current])) {
        break;
      }
      remaining.delete(current);
      if (current === 1) {
        break;
      }
      for (const neighbor of remaining) {
        if (this.segmentHitsWall(waypoints[current], waypoints[neighbor], 14)) {
          continue;
        }
        const candidate = costs[current] + distance(
          waypoints[current][0], waypoints[current][1],
          waypoints[neighbor][0], waypoints[neighbor][1],
        );
        if (candidate < costs[neighbor]) {
          costs[neighbor] = candidate;
          previous[neighbor] = current;
        }
      }
    }
    if (previous[1] === null) {
      return target;
    }
    const route = [1];
    while (route[route.length - 1] !== 0) {
      route.push(previous[route[route.length - 1]]);
    }
    route.reverse();
    return waypoints[route[1]];
  }

  spawnCrystals(amount = 1) {
    for (let count = 0; count < amount; count += 1) {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const x = 48 + Math.floor(Math.random() * (WIDTH - 96));
        const y = FIELD_TOP + 28
          + Math.floor(Math.random() * (FIELD_BOTTOM - FIELD_TOP - 56));
        if (
          distance(x, y, ...this.player) > 105
          && distance(x, y, ...this.portal) > 90
          && !this.overlapsWall(x, y, 12)
        ) {
          this.crystals.push([x, y]);
          break;
        }
      }
    }
  }

  findPickupPosition() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const x = 48 + Math.floor(Math.random() * (WIDTH - 96));
      const y = FIELD_TOP + 28
        + Math.floor(Math.random() * (FIELD_BOTTOM - FIELD_TOP - 56));
      if (
        distance(x, y, ...this.player) > 130
        && distance(x, y, ...this.portal) > 110
        && this.crystals.every((crystal) => distance(x, y, ...crystal) > 40)
        && this.drones.every((drone) => distance(x, y, ...drone) > 48)
        && (!this.shieldPickup || distance(x, y, ...this.shieldPickup) > 44)
        && this.powerups.every((pickup) =>
          distance(x, y, ...pickup.position) > 44
        )
        && !this.overlapsWall(x, y, 12)
      ) {
        return [x, y];
      }
    }
    return null;
  }

  spawnShieldPickup() {
    this.shieldPickup = null;
    this.shieldPickup = this.findPickupPosition();
  }

  spawnPowerups() {
    this.powerups = [];
    for (const type of POWERUP_TYPES) {
      const position = this.findPickupPosition();
      if (position) {
        this.powerups.push({ type, position });
      }
    }
  }

  activatePowerup(type) {
    if (type === "magnet") {
      this.magnetTime = POWERUP_DURATIONS.magnet;
    } else if (type === "slow") {
      this.slowTime = POWERUP_DURATIONS.slow;
    } else if (type === "boost") {
      this.boostTime = POWERUP_DURATIONS.boost;
    }
  }

  randomDroneSpawn() {
    const side = ["left", "right", "top", "bottom"][
      Math.floor(Math.random() * 4)
    ];
    let position;
    if (side === "left") {
      position = [20, FIELD_TOP + Math.random() * (FIELD_BOTTOM - FIELD_TOP)];
    } else if (side === "right") {
      position = [
        WIDTH - 20,
        FIELD_TOP + Math.random() * (FIELD_BOTTOM - FIELD_TOP),
      ];
    } else if (side === "top") {
      position = [20 + Math.random() * (WIDTH - 40), FIELD_TOP - 10];
    } else {
      position = [20 + Math.random() * (WIDTH - 40), FIELD_BOTTOM + 10];
    }
    return { side, position };
  }

  spawnDrone(spawn = this.randomDroneSpawn()) {
    this.drones.push(spawn.position);
  }

  nextLevel() {
    this.level += 1;
    this.player = [WIDTH / 2, HEIGHT / 2];
    this.playerDirection = [1, 0];
    this.walls = this.levelWalls();
    this.crystals = [];
    this.drones = [];
    this.collected = 0;
    this.elapsed = 0;
    this.powerups = [];
    this.magnetTime = 0;
    this.slowTime = 0;
    this.boostTime = 0;
    this.pendingDroneSpawn = null;
    this.droneArrowSpawn = null;
    this.droneArrowTime = 0;
    this.invulnerable = 0;
    this.dashCooldown = 0;
    this.dashTime = 0;
    this.shieldCharges = 0;
    this.screen = "playing";
    this.resultRecorded = false;
    this.spawnCrystals(this.crystalSpawnCount);
    this.spawnDrone();
    this.spawnShieldPickup();
    this.spawnPowerups();
  }

  step(dt, directions, dash, joystickDirection = null) {
    if (this.screen !== "playing") {
      return;
    }
    dt = Math.min(dt, 0.05);
    this.elapsed += dt;
    this.droneArrowTime = Math.max(0, this.droneArrowTime - dt);
    if (this.droneArrowTime === 0) {
      this.droneArrowSpawn = null;
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashTime = Math.max(0, this.dashTime - dt);
    this.magnetTime = Math.max(0, this.magnetTime - dt);
    this.slowTime = Math.max(0, this.slowTime - dt);
    this.boostTime = Math.max(0, this.boostTime - dt);
    if (dash && this.dashCooldown === 0) {
      this.dashTime = DASH_DURATION;
      this.dashCooldown = DASH_COOLDOWN;
    }

    let dx = Number(directions.has("right")) - Number(directions.has("left"));
    let dy = Number(directions.has("down")) - Number(directions.has("up"));
    let movementScale = 1;
    if (joystickDirection) {
      const joystickStrength = Math.hypot(joystickDirection.x, joystickDirection.y);
      if (joystickStrength > 0) {
        dx = joystickDirection.x;
        dy = joystickDirection.y;
        movementScale = Math.min(joystickStrength, 1);
      }
    }
    if (dx || dy) {
      const magnitude = Math.hypot(dx, dy);
      this.playerDirection = [dx / magnitude, dy / magnitude];
      const speedMultiplier = Math.min(
        (this.dashTime ? 2.35 : 1) * (this.boostTime ? 1.4 : 1),
        2.7,
      );
      const speed = PLAYER_SPEED * speedMultiplier * movementScale;
      const moveX = dx / magnitude * speed * dt;
      const moveY = dy / magnitude * speed * dt;
      if (!this.overlapsWall(this.player[0] + moveX, this.player[1], 20)) {
        this.player[0] += moveX;
      }
      if (!this.overlapsWall(this.player[0], this.player[1] + moveY, 20)) {
        this.player[1] += moveY;
      }
    }
    this.player[0] = Math.min(Math.max(22, this.player[0]), WIDTH - 22);
    this.player[1] = Math.min(
      Math.max(FIELD_TOP + 12, this.player[1]),
      FIELD_BOTTOM - 12,
    );

    if (this.magnetTime > 0) {
      for (const crystal of this.crystals) {
        const dx = this.player[0] - crystal[0];
        const dy = this.player[1] - crystal[1];
        const crystalDistance = Math.hypot(dx, dy);
        if (
          crystalDistance > 27
          && crystalDistance < 190
          && !this.segmentHitsWall(crystal, this.player, 12)
        ) {
          const pullDistance = Math.min(280 * dt, crystalDistance - 26);
          crystal[0] += dx / crystalDistance * pullDistance;
          crystal[1] += dy / crystalDistance * pullDistance;
        }
      }
    }
    for (const crystal of [...this.crystals]) {
      if (distance(...this.player, ...crystal) < 27) {
        this.crystals.splice(this.crystals.indexOf(crystal), 1);
        this.collected += 1;
        this.totalCrystals += 1;
        this.spawnCrystals();
      }
    }
    for (const pickup of [...this.powerups]) {
      if (distance(...this.player, ...pickup.position) < 29) {
        this.powerups.splice(this.powerups.indexOf(pickup), 1);
        this.activatePowerup(pickup.type);
      }
    }
    if (
      this.shieldPickup
      && this.shieldCharges === 0
      && distance(...this.player, ...this.shieldPickup) < 27
    ) {
      this.shieldCharges = 1;
      this.shieldPickup = null;
    }

    for (let index = 0; index < this.drones.length; index += 1) {
      const drone = this.drones[index];
      let target = this.droneTarget(index);
      if (this.overlapsWall(...target, 14)) {
        target = this.player;
      }
      const [waypointX, waypointY] = this.droneWaypoint(drone, target);
      let steerX = waypointX - drone[0];
      let steerY = waypointY - drone[1];
      for (let otherIndex = 0; otherIndex < this.drones.length; otherIndex += 1) {
        if (otherIndex === index) {
          continue;
        }
        const other = this.drones[otherIndex];
        let awayX = drone[0] - other[0];
        let awayY = drone[1] - other[1];
        const separation = Math.hypot(awayX, awayY);
        if (separation >= 36) {
          continue;
        }
        if (separation === 0) {
          const angle = 2 * Math.PI * index / this.drones.length;
          awayX = Math.cos(angle);
          awayY = Math.sin(angle);
        } else {
          awayX /= separation;
          awayY /= separation;
        }
        const strength = (36 - separation) * 3;
        steerX += awayX * strength;
        steerY += awayY * strength;
      }
      const steeringLength = Math.max(Math.hypot(steerX, steerY), 1);
      const droneSpeed = DRONE_SPEED * (this.slowTime > 0 ? 0.35 : 1);
      const movement = Math.min(droneSpeed * dt, steeringLength);
      const moveX = steerX / steeringLength * movement;
      const moveY = steerY / steeringLength * movement;
      if (!this.overlapsWall(drone[0] + moveX, drone[1], 14)) {
        drone[0] += moveX;
      }
      if (!this.overlapsWall(drone[0], drone[1] + moveY, 14)) {
        drone[1] += moveY;
      }
      const playerSeparation = Math.max(
        distance(...this.player, ...drone),
        1,
      );
      if (playerSeparation < 26 && this.invulnerable === 0) {
        if (this.shieldCharges) {
          this.shieldCharges = 0;
          this.invulnerable = 0.8;
        } else {
          this.health -= 1;
          this.invulnerable = 1.2;
        }
        const pushX = this.player[0]
          + (this.player[0] - drone[0]) / playerSeparation * 38;
        const pushY = this.player[1]
          + (this.player[1] - drone[1]) / playerSeparation * 38;
        if (!this.overlapsWall(pushX, this.player[1], 20)) {
          this.player[0] = Math.min(Math.max(30, pushX), WIDTH - 30);
        }
        if (!this.overlapsWall(this.player[0], pushY, 20)) {
          this.player[1] = Math.min(
            Math.max(FIELD_TOP + 20, pushY),
            FIELD_BOTTOM - 20,
          );
        }
        if (this.health <= 0) {
          this.screen = "over";
        }
        break;
      }
    }
    if (
      this.elapsed >= DRONE_SPAWN_INTERVAL - DRONE_WARNING_TIME
      && this.drones.length < 5
      && !this.pendingDroneSpawn
    ) {
      this.pendingDroneSpawn = this.randomDroneSpawn();
    }
    if (this.elapsed >= DRONE_SPAWN_INTERVAL && this.drones.length < 5) {
      const incomingDrone = this.pendingDroneSpawn ?? this.randomDroneSpawn();
      this.elapsed = 0;
      this.pendingDroneSpawn = null;
      this.droneArrowSpawn = {
        side: incomingDrone.side,
        position: incomingDrone.position.slice(),
      };
      this.droneArrowTime = DRONE_WARNING_TIME;
      this.spawnDrone(incomingDrone);
    }
    if (
      this.collected >= this.crystalGoal
      && distance(...this.player, ...this.portal) < 42
    ) {
      this.screen = "won";
    }
  }

  toJSON() {
    return {
      level: this.level,
      width: WIDTH,
      player: this.player,
      playerDirection: this.playerDirection,
      crystals: this.crystals,
      drones: this.drones,
      collected: this.collected,
      totalCrystals: this.totalCrystals,
      health: this.health,
      shieldCharges: this.shieldCharges,
      shieldPickup: this.shieldPickup,
      powerups: this.powerups,
      magnetTime: this.magnetTime,
      slowTime: this.slowTime,
      boostTime: this.boostTime,
      elapsed: this.elapsed,
      invulnerable: this.invulnerable,
      dashCooldown: this.dashCooldown,
      dashTime: this.dashTime,
    };
  }

  load(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Ongeldige spelgegevens.");
    }
    if (!Number.isInteger(data.level) || data.level < 1) {
      throw new Error("Het opgeslagen level is ongeldig.");
    }
    if (!Number.isInteger(data.collected) || data.collected < 0) {
      throw new Error("De opgeslagen kristaltelling is ongeldig.");
    }
    const minimumTotalCrystals =
      CRYSTAL_GOAL * data.level * (data.level - 1) / 2 + data.collected;
    const totalCrystals = data.totalCrystals ?? minimumTotalCrystals;
    if (
      !Number.isInteger(totalCrystals)
      || totalCrystals < minimumTotalCrystals
    ) {
      throw new Error("Het totaal aantal opgeslagen kristallen is ongeldig.");
    }
    if (!Number.isInteger(data.health) || data.health < 1 || data.health > 3) {
      throw new Error("Het opgeslagen aantal levens is ongeldig.");
    }
    const savedWidth = data.width ?? DEFAULT_WIDTH;
    if (
      typeof savedWidth !== "number"
      || !Number.isFinite(savedWidth)
      || savedWidth < DEFAULT_WIDTH
      || savedWidth > 10000
    ) {
      throw new Error("De opgeslagen speelveld-breedte is ongeldig.");
    }
    const positionScale = WIDTH / savedWidth;
    const shieldCharges = data.shieldCharges ?? 0;
    if (!Number.isInteger(shieldCharges) || shieldCharges < 0 || shieldCharges > 1) {
      throw new Error("De opgeslagen schildlading is ongeldig.");
    }
    const walls = this.levelWalls(data.level);
    const validatePosition = (value, label, radius = 0) => {
      if (!isFinitePair(value)) {
        throw new Error(`Ongeldige positie voor ${label}.`);
      }
      const point = value.slice();
      point[0] *= positionScale;
      if (this.overlapsWall(point[0], point[1], radius, walls)) {
        throw new Error(`De opgeslagen positie van ${label} ligt in een muur.`);
      }
      return point;
    };
    const player = validatePosition(data.player, "speler", 20);
    const direction = validatePosition(data.playerDirection, "richting");
    const directionLength = Math.hypot(...direction);
    if (directionLength === 0) {
      throw new Error("De opgeslagen richting is ongeldig.");
    }
    const playerDirection = direction.map((value) => value / directionLength);
    if (
      player[0] < 22 || player[0] > WIDTH - 22
      || player[1] < FIELD_TOP + 12 || player[1] > FIELD_BOTTOM - 12
    ) {
      throw new Error("De opgeslagen speler staat buiten het speelveld.");
    }
    if (!Array.isArray(data.crystals) || data.crystals.length > 100) {
      throw new Error("De opgeslagen kristallen zijn ongeldig.");
    }
    if (!Array.isArray(data.drones) || data.drones.length > 5) {
      throw new Error("De opgeslagen drones zijn ongeldig.");
    }
    const savedPowerups = data.powerups ?? [];
    if (
      !Array.isArray(savedPowerups)
      || savedPowerups.length > POWERUP_TYPES.length
    ) {
      throw new Error("De opgeslagen power-ups zijn ongeldig.");
    }
    const crystals = data.crystals.map((point) =>
      validatePosition(point, "kristal", 12)
    );
    const drones = data.drones.map((point) =>
      validatePosition(point, "drone", 14)
    );
    const shieldPickup = data.shieldPickup == null
      ? null
      : validatePosition(data.shieldPickup, "schild", 12);
    const powerups = savedPowerups.map((pickup) => {
      if (
        !pickup
        || typeof pickup !== "object"
        || Array.isArray(pickup)
        || !POWERUP_TYPES.includes(pickup.type)
      ) {
        throw new Error("Een opgeslagen power-up is ongeldig.");
      }
      return {
        type: pickup.type,
        position: validatePosition(pickup.position, `power-up ${pickup.type}`, 12),
      };
    });
    if (new Set(powerups.map((pickup) => pickup.type)).size !== powerups.length) {
      throw new Error("De opgeslagen power-ups bevatten dubbele items.");
    }
    for (const point of [
      ...crystals,
      ...drones,
      ...(shieldPickup ? [shieldPickup] : []),
      ...powerups.map((pickup) => pickup.position),
    ]) {
      if (point[0] < 0 || point[0] > WIDTH || point[1] < 0 || point[1] > HEIGHT) {
        throw new Error("Een opgeslagen object staat buiten het speelveld.");
      }
    }
    const timer = (name, maximum = Infinity, fallback) => {
      const value = data[name] ?? fallback;
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > maximum) {
        throw new Error(`De opgeslagen tijd (${name}) is ongeldig.`);
      }
      return value;
    };
    const elapsed = timer("elapsed");
    const invulnerable = timer("invulnerable", 1.2);
    const dashCooldown = timer("dashCooldown", DASH_COOLDOWN);
    const dashTime = timer("dashTime", DASH_DURATION);
    const magnetTime = timer("magnetTime", POWERUP_DURATIONS.magnet, 0);
    const slowTime = timer("slowTime", POWERUP_DURATIONS.slow, 0);
    const boostTime = timer("boostTime", POWERUP_DURATIONS.boost, 0);

    Object.assign(this, {
      level: data.level,
      walls,
      player,
      playerDirection,
      crystals,
      drones,
      collected: data.collected,
      totalCrystals,
      health: data.health,
      shieldCharges,
      shieldPickup,
      powerups,
      magnetTime,
      slowTime,
      boostTime,
      elapsed,
      pendingDroneSpawn: null,
      droneArrowSpawn: null,
      droneArrowTime: 0,
      invulnerable,
      dashCooldown,
      dashTime,
      resultRecorded: false,
      screen: "playing",
    });
  }
}

let state = new GameState();
state.screen = "menu";

const GAME_INFO = {
  courier: {
    title: "Kosmische Koerier",
    tagline: "Verzamel sterrenkristallen. Ontwijk drones. Vind de portal.",
    controls: "WASD / pijltjes bewegen • SPATIE dash • P pauze",
  },
  meteor: {
    title: "Meteorenstorm",
    tagline: "Overleef de storm en verzamel sterren.",
    controls: "WASD / pijltjes of joystick bewegen • SPATIE boost • P pauze",
  },
  blaster: {
    title: "Sterrenblaster",
    tagline: "Ruim de drones op voordat ze je bereiken.",
    controls: "← → / A D bewegen • SPATIE schieten • P pauze",
  },
  lander: {
    title: "Maanlander",
    tagline: "Land veilig op de maan met precies genoeg stuwkracht.",
    controls: "← → sturen • ↑ / SPATIE stuwkracht • joystick en STUW op mobiel",
  },
  memory: {
    title: "Sterrengeheugen",
    tagline: "Vind de zes paren en verbeter je eigen record.",
    controls: "Klik of tik op twee sterrenkaarten om een paar te vinden.",
  },
  snake: {
    title: "Kosmische Slang",
    tagline: "Verzamel sterrenstof en groei zonder jezelf te raken.",
    controls: "Pijltjes / WASD of joystick sturen • P pauze",
  },
};

function readArcadeBest() {
  try {
    const saved = JSON.parse(localStorage.getItem("koko-arcade-records") || "{}");
    for (const game of Object.keys(arcadeBest)) {
      if (Number.isInteger(saved[game]) && saved[game] >= 0) {
        arcadeBest[game] = saved[game];
      }
    }
  } catch (error) {
    console.error("Arcade-records konden niet worden gelezen.", error);
  }
}

function readArcadeLeaderboards() {
  try {
    const raw = localStorage.getItem(ARCADE_LEADERBOARD_KEY);
    if (raw === null) {
      const migrated = { meteor: [], blaster: [], lander: [], memory: [], snake: [] };
      for (const game of Object.keys(migrated)) {
        if (arcadeBest[game] > 0) {
          migrated[game].push({
            score: arcadeBest[game],
            detail: "Eerder persoonlijk record",
          });
        }
      }
      arcadeLeaderboards = migrated;
      localStorage.setItem(ARCADE_LEADERBOARD_KEY, JSON.stringify(migrated));
      return;
    }
    const saved = JSON.parse(raw);
    const nextLeaderboards = {};
    for (const game of Object.keys(arcadeLeaderboards)) {
      const entries = saved[game] || [];
      if (
        !Array.isArray(entries)
        || entries.length > LOCAL_LEADERBOARD_SIZE
        || entries.some((entry) =>
          !entry
          || !Number.isInteger(entry.score)
          || entry.score < 0
          || typeof entry.detail !== "string"
        )
      ) {
        throw new Error(`De ranglijst voor ${game} is ongeldig.`);
      }
      nextLeaderboards[game] = [...entries]
        .sort((first, second) => second.score - first.score)
        .slice(0, LOCAL_LEADERBOARD_SIZE);
    }
    arcadeLeaderboards = nextLeaderboards;
  } catch (error) {
    console.error("Arcade-ranglijsten konden niet worden gelezen.", error);
  }
}

function saveArcadeBest() {
  if (!arcade || !["over", "won"].includes(arcade.screen)) {
    return;
  }
  const score = getArcadeScore();
  if (score <= arcadeBest[arcade.type]) {
    return;
  }
  arcadeBest[arcade.type] = score;
  try {
    localStorage.setItem("koko-arcade-records", JSON.stringify(arcadeBest));
  } catch (error) {
    console.error("Arcade-record kon niet worden opgeslagen.", error);
  }
}

function recordArcadeScore() {
  if (
    !arcade
    || arcade.resultRecorded
    || !["over", "won"].includes(arcade.screen)
  ) {
    return;
  }
  arcade.resultRecorded = true;
  const entry = {
    score: getArcadeScore(),
    detail: getArcadeScoreDetail(),
  };
  const scores = [...arcadeLeaderboards[arcade.type], entry]
    .sort((first, second) => second.score - first.score)
    .slice(0, LOCAL_LEADERBOARD_SIZE);
  const nextLeaderboards = { ...arcadeLeaderboards, [arcade.type]: scores };
  try {
    localStorage.setItem(ARCADE_LEADERBOARD_KEY, JSON.stringify(nextLeaderboards));
    arcadeLeaderboards = nextLeaderboards;
  } catch (error) {
    console.error("Arcade-score kon niet aan de ranglijst worden toegevoegd.", error);
  }
}

function getArcadeScoreDetail() {
  if (arcade.type === "memory") {
    return `${arcade.memoryPairs} paren • ${arcade.moves} zetten`;
  }
  if (arcade.type === "snake") {
    return `${arcade.collected} sterren`;
  }
  if (arcade.type === "meteor") {
    return `${arcade.collected} sterren • ${Math.floor(arcade.elapsed)} sec`;
  }
  if (arcade.type === "lander") {
    return arcade.screen === "won" ? "Veilige landing" : "Landing mislukt";
  }
  return `${arcade.lives} levens over`;
}

function getArcadeScore() {
  if (!arcade) {
    return 0;
  }
  if (arcade.type === "meteor") {
    return arcade.collected * 100 + Math.floor(arcade.elapsed * 20);
  }
  return arcade.score;
}

function makeArcadeGame(type, memoryPairs = 6) {
  const game = {
    type,
    screen: "ready",
    elapsed: 0,
    score: 0,
    collected: 0,
    lives: 3,
    player: [WIDTH / 2, type === "meteor" ? HEIGHT - 72 : HEIGHT - 54],
    invulnerable: 0,
    boostTime: 0,
    boostCooldown: 0,
    meteorSpawn: 0.4,
    starSpawn: 1.2,
    enemySpawn: 0.8,
    shotCooldown: 0,
    rocks: [],
    stars: [],
    enemies: [],
    shots: [],
  };
  if (type === "lander") {
    game.player = [WIDTH / 2, FIELD_TOP + 82];
    game.velocity = [0, 0];
    game.fuel = 100;
  } else if (type === "memory") {
    game.memoryPairs = MEMORY_PAIR_OPTIONS.includes(memoryPairs) ? memoryPairs : 6;
    game.cards = createMemoryCards(game.memoryPairs);
    game.flipped = [];
    game.flipTime = 0;
    game.moves = 0;
    game.matchedPairs = 0;
  } else if (type === "snake") {
    game.snake = createSnake();
    game.snakeDirection = [1, 0];
    game.snakeStepTime = 0;
    game.food = spawnSnakeFood(game.snake);
  }
  return game;
}

function createMemoryCards(pairCount) {
  const symbols = ["★", "☾", "✦", "◇", "♧", "☄", "✺", "◉", "♢", "✚"];
  const cards = [...symbols.slice(0, pairCount), ...symbols.slice(0, pairCount)]
    .map((symbol) => ({ symbol, revealed: false, matched: false }));
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [cards[index], cards[swapIndex]] = [cards[swapIndex], cards[index]];
  }
  return cards;
}

function createSnake() {
  const headX = Math.floor(WIDTH / 40) * 20;
  const headY = Math.floor(HEIGHT / 40) * 20;
  return [
    { x: headX, y: headY },
    { x: headX - 20, y: headY },
    { x: headX - 40, y: headY },
  ];
}

function spawnSnakeFood(snake) {
  const minX = Math.ceil(30 / 20) * 20;
  const maxX = Math.floor((WIDTH - 30) / 20) * 20;
  const minY = Math.ceil((FIELD_TOP + 20) / 20) * 20;
  const maxY = Math.floor((HEIGHT - 30) / 20) * 20;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const food = {
      x: minX + Math.floor(Math.random() * ((maxX - minX) / 20 + 1)) * 20,
      y: minY + Math.floor(Math.random() * ((maxY - minY) / 20 + 1)) * 20,
    };
    if (!snake.some((segment) => segment.x === food.x && segment.y === food.y)) {
      return food;
    }
  }
  return { x: WIDTH / 2, y: FIELD_TOP + 40 };
}

function revealMemoryCard(x, y) {
  const layout = memoryBoardLayout();
  const column = Math.floor((x - layout.left) / (layout.cardSize + layout.gap));
  const row = Math.floor((y - layout.top) / (layout.cardSize + layout.gap));
  const cellX = x - layout.left - column * (layout.cardSize + layout.gap);
  const cellY = y - layout.top - row * (layout.cardSize + layout.gap);
  if (
    column < 0 || column >= layout.columns
    || row < 0 || row >= layout.rows
    || cellX > layout.cardSize
    || cellY > layout.cardSize
    || arcade.flipped.length >= 2
  ) {
    return;
  }
  const index = row * layout.columns + column;
  const card = arcade.cards[index];
  if (!card || card.revealed || card.matched) {
    return;
  }
  card.revealed = true;
  arcade.flipped.push(index);
  if (arcade.flipped.length === 2) {
    arcade.moves += 1;
    const [first, second] = arcade.flipped.map((cardIndex) =>
      arcade.cards[cardIndex]
    );
    if (first.symbol === second.symbol) {
      first.matched = true;
      second.matched = true;
      arcade.matchedPairs += 1;
      arcade.flipped = [];
    } else {
      arcade.flipTime = 0.8;
    }
  }
}

function memoryBoardLayout() {
  const columns = 4;
  const rows = Math.ceil(arcade.cards.length / columns);
  const cardSize = rows >= 5 ? 72 : rows === 4 ? 84 : 100;
  const gap = rows >= 5 ? 10 : rows === 4 ? 12 : 14;
  const boardWidth = columns * cardSize + (columns - 1) * gap;
  const boardHeight = rows * cardSize + (rows - 1) * gap;
  return {
    columns,
    rows,
    cardSize,
    gap,
    left: (WIDTH - boardWidth) / 2,
    top: FIELD_TOP + (HEIGHT - FIELD_TOP - boardHeight) / 2,
  };
}

function memoryPairOptionAt(x, y, optionY = MEMORY_OPTION_Y) {
  const left = (WIDTH - MEMORY_OPTION_WIDTH * MEMORY_PAIR_OPTIONS.length
    - MEMORY_OPTION_GAP * (MEMORY_PAIR_OPTIONS.length - 1)) / 2;
  const index = Math.floor((x - left) / (MEMORY_OPTION_WIDTH + MEMORY_OPTION_GAP));
  const optionX = left + index * (MEMORY_OPTION_WIDTH + MEMORY_OPTION_GAP);
  if (
    y < optionY || y > optionY + MEMORY_OPTION_HEIGHT
    || index < 0 || index >= MEMORY_PAIR_OPTIONS.length
    || x < optionX || x > optionX + MEMORY_OPTION_WIDTH
  ) {
    return null;
  }
  return MEMORY_PAIR_OPTIONS[index];
}

function selectGame(type) {
  const info = GAME_INFO[type];
  if (!info) {
    return;
  }
  activeGame = type;
  document.body.classList.add("is-game");
  gameHub.hidden = true;
  gameView.hidden = false;
  touchControls.hidden = false;
  gameControls.hidden = false;
  gameControls.textContent = `${info.controls} • L = lokale top 10`;
  pageTitle.textContent = "KoKo";
  pageTagline.textContent = info.tagline;
  activeGameTitle.textContent = info.title;
  document.title = `${info.title} — KoKo`;
  saveButton.hidden = type !== "courier";
  state.screen = "menu";
  clearMovementInput();
  if (type !== "courier") {
    arcade = makeArcadeGame(type);
    joystick.hidden = type === "memory";
    dashButton.hidden = ["memory", "snake"].includes(type);
    dashButton.textContent = ({
      meteor: "BOOST",
      blaster: "VUUR",
      lander: "STUW",
    })[type] || "";
  } else {
    arcade = null;
    joystick.hidden = false;
    dashButton.hidden = false;
    dashButton.textContent = "DASH";
  }
  resizeGameCanvas();
  canvas.focus();
  syncArcadeLeaderboardButton();
}

function returnToHub() {
  const returnTarget = activeGame;
  activeGame = null;
  arcade = null;
  state.screen = "menu";
  document.body.classList.remove("is-game");
  gameHub.hidden = false;
  gameView.hidden = true;
  touchControls.hidden = true;
  joystick.hidden = false;
  gameControls.hidden = true;
  pageTitle.textContent = "KoKo";
  pageTagline.textContent = "Kies een spel en duik meteen in het avontuur.";
  document.title = "KoKo — Spellen voor tussendoor";
  clearMovementInput();
  syncArcadeLeaderboardButton();
  resizeGameCanvas();
  const gameButton = document.querySelector(`[data-game="${returnTarget}"]`);
  if (gameButton) {
    gameButton.focus();
  }
}

function syncArcadeLeaderboardButton() {
  const isArcadeGame = Boolean(activeGame && activeGame !== "courier" && arcade);
  const isLeaderboardOpen = Boolean(arcade && arcade.screen === "leaderboard");
  arcadeLeaderboardButton.hidden = !isArcadeGame;
  arcadeLeaderboardButton.textContent = isLeaderboardOpen ? "TERUG" : "TOP 10";
  arcadeLeaderboardButton.setAttribute("aria-expanded", String(isLeaderboardOpen));
  arcadeLeaderboardButton.setAttribute(
    "aria-label",
    isLeaderboardOpen ? "Terug naar het spel" : "Bekijk de lokale top 10",
  );
}

function toggleArcadeLeaderboard() {
  if (!arcade || activeGame === "courier") {
    return;
  }
  if (arcade.screen === "leaderboard") {
    arcade.screen = arcade.leaderboardReturnScreen || "ready";
  } else {
    arcade.leaderboardReturnScreen = arcade.screen;
    arcade.screen = "leaderboard";
    clearMovementInput();
  }
  syncArcadeLeaderboardButton();
}

function startArcadeGame() {
  if (arcade.type === "meteor") {
    arcade.player = [WIDTH / 2, HEIGHT - 72];
  } else if (arcade.type === "blaster") {
    arcade.player = [WIDTH / 2, HEIGHT - 54];
  } else if (arcade.type === "lander") {
    arcade.player = [WIDTH / 2, FIELD_TOP + 82];
    arcade.velocity = [0, 0];
    arcade.fuel = 100;
  } else if (arcade.type === "memory") {
    arcade.cards = createMemoryCards(arcade.memoryPairs);
    arcade.flipped = [];
    arcade.flipTime = 0;
    arcade.moves = 0;
    arcade.matchedPairs = 0;
    arcade.score = 0;
  } else if (arcade.type === "snake") {
    arcade.snake = createSnake();
    arcade.snakeDirection = [1, 0];
    arcade.snakeStepTime = 0;
    arcade.collected = 0;
    arcade.score = 0;
    arcade.food = spawnSnakeFood(arcade.snake);
  }
  arcade.resultRecorded = false;
  arcade.screen = "playing";
  clearMovementInput();
  syncArcadeLeaderboardButton();
}

function finishArcadeGame(screen) {
  arcade.screen = screen;
  saveArcadeBest();
  recordArcadeScore();
  clearMovementInput();
  syncArcadeLeaderboardButton();
}

function updateArcade(dt) {
  if (!arcade || arcade.screen !== "playing") {
    return;
  }
  arcade.elapsed += dt;
  arcade.invulnerable = Math.max(0, arcade.invulnerable - dt);
  let dx = Number(pressedKeys.has("right")) - Number(pressedKeys.has("left"));
  let dy = Number(pressedKeys.has("down")) - Number(pressedKeys.has("up"));
  if (Math.hypot(joystickInput.x, joystickInput.y) > 0) {
    dx = joystickInput.x;
    dy = joystickInput.y;
  }

  if (arcade.type === "memory") {
    arcade.flipTime = Math.max(0, arcade.flipTime - dt);
    if (arcade.flipTime === 0 && arcade.flipped.length === 2) {
      arcade.flipped.forEach((index) => {
        arcade.cards[index].revealed = false;
      });
      arcade.flipped = [];
    }
    if (arcade.matchedPairs === arcade.memoryPairs) {
      arcade.score = Math.max(
        100,
        arcade.memoryPairs * 200 - arcade.moves * 45 - Math.floor(arcade.elapsed * 5),
      );
      finishArcadeGame("won");
    }
    return;
  }

  if (arcade.type === "lander") {
    const thrusting = pressedKeys.has("up")
      || pressedKeys.has("dash")
      || dy < -0.25;
    arcade.velocity[0] += dx * 115 * dt;
    arcade.velocity[1] += 86 * dt;
    arcade.velocity[0] *= Math.exp(-0.16 * dt);
    if (thrusting && arcade.fuel > 0) {
      arcade.velocity[1] -= 225 * dt;
      arcade.fuel = Math.max(0, arcade.fuel - 24 * dt);
    }
    arcade.player[0] += arcade.velocity[0] * dt;
    arcade.player[1] += arcade.velocity[1] * dt;
    const padY = HEIGHT - 76;
    if (arcade.player[1] < FIELD_TOP + 25) {
      arcade.player[1] = FIELD_TOP + 25;
      arcade.velocity[1] = Math.max(0, arcade.velocity[1]);
    }
    if (arcade.player[0] < 24 || arcade.player[0] > WIDTH - 24) {
      finishArcadeGame("over");
      return;
    }
    if (arcade.player[1] >= padY - 18) {
      const onPad = Math.abs(arcade.player[0] - WIDTH / 2) < 82;
      const landingSpeed = Math.hypot(...arcade.velocity);
      if (onPad && landingSpeed <= 48) {
        arcade.score = Math.max(100, 1200 - Math.floor(arcade.elapsed * 6));
        finishArcadeGame("won");
      } else {
        finishArcadeGame("over");
      }
    }
    return;
  }

  if (arcade.type === "snake") {
    arcade.snakeStepTime -= dt;
    let nextDirection = [0, 0];
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 0.25) {
      nextDirection = [Math.sign(dx), 0];
    } else if (Math.abs(dy) > 0.25) {
      nextDirection = [0, Math.sign(dy)];
    }
    if (
      (nextDirection[0] || nextDirection[1])
      && nextDirection[0] !== -arcade.snakeDirection[0]
      && nextDirection[1] !== -arcade.snakeDirection[1]
    ) {
      arcade.snakeDirection = nextDirection;
    }
    if (arcade.snakeStepTime <= 0) {
      const head = arcade.snake[0];
      const nextHead = {
        x: head.x + arcade.snakeDirection[0] * 20,
        y: head.y + arcade.snakeDirection[1] * 20,
      };
      const growing = nextHead.x === arcade.food.x && nextHead.y === arcade.food.y;
      const bodyToCheck = growing ? arcade.snake : arcade.snake.slice(0, -1);
      if (
        nextHead.x < 20 || nextHead.x > WIDTH - 20
        || nextHead.y < FIELD_TOP + 20 || nextHead.y > HEIGHT - 20
        || bodyToCheck.some((segment) =>
          segment.x === nextHead.x && segment.y === nextHead.y
        )
      ) {
        finishArcadeGame("over");
        return;
      }
      arcade.snake.unshift(nextHead);
      if (growing) {
        arcade.collected += 1;
        arcade.score += 100;
        arcade.food = spawnSnakeFood(arcade.snake);
      } else {
        arcade.snake.pop();
      }
      arcade.snakeStepTime = Math.max(0.075, 0.15 - arcade.elapsed * 0.0006);
    }
    return;
  }

  if (arcade.type === "meteor") {
    arcade.boostTime = Math.max(0, arcade.boostTime - dt);
    arcade.boostCooldown = Math.max(0, arcade.boostCooldown - dt);
    if (pressedKeys.has("dash") && arcade.boostCooldown === 0) {
      arcade.boostTime = 0.8;
      arcade.boostCooldown = 3;
    }
    const magnitude = Math.hypot(dx, dy);
    if (magnitude > 0) {
      const speed = arcade.boostTime > 0 ? 430 : 290;
      arcade.player[0] += dx / magnitude * speed * dt;
      arcade.player[1] += dy / magnitude * speed * dt;
    }
    arcade.player[0] = Math.max(28, Math.min(WIDTH - 28, arcade.player[0]));
    arcade.player[1] = Math.max(FIELD_TOP + 32, Math.min(HEIGHT - 34, arcade.player[1]));
    arcade.meteorSpawn -= dt;
    arcade.starSpawn -= dt;
    if (arcade.meteorSpawn <= 0) {
      arcade.rocks.push({
        x: 25 + Math.random() * (WIDTH - 50),
        y: FIELD_TOP - 24,
        radius: 12 + Math.random() * 13,
        speed: 170 + Math.random() * 120 + arcade.elapsed * 2.2,
        drift: (Math.random() - 0.5) * 55,
      });
      arcade.meteorSpawn = Math.max(0.28, 0.8 - arcade.elapsed * 0.008)
        + Math.random() * 0.3;
    }
    if (arcade.starSpawn <= 0) {
      arcade.stars.push({
        x: 32 + Math.random() * (WIDTH - 64),
        y: FIELD_TOP - 12,
        speed: 125 + Math.random() * 65,
      });
      arcade.starSpawn = 1.15 + Math.random() * 0.65;
    }
    for (const rock of arcade.rocks) {
      rock.x += rock.drift * dt;
      rock.y += rock.speed * dt;
      if (
        arcade.invulnerable === 0
        && distance(arcade.player[0], arcade.player[1], rock.x, rock.y)
          < rock.radius + 17
      ) {
        arcade.lives -= 1;
        arcade.invulnerable = 1;
        rock.y = HEIGHT + 100;
      }
    }
    for (const star of arcade.stars) {
      star.y += star.speed * dt;
      if (distance(...arcade.player, star.x, star.y) < 27) {
        arcade.collected += 1;
        star.y = HEIGHT + 100;
      }
    }
    arcade.rocks = arcade.rocks.filter((rock) => rock.y < HEIGHT + 40);
    arcade.stars = arcade.stars.filter((star) => star.y < HEIGHT + 20);
    if (arcade.lives <= 0) {
      finishArcadeGame("over");
    } else if (arcade.elapsed >= 45) {
      finishArcadeGame("won");
    }
    return;
  }

  arcade.player[0] = Math.max(
    28,
    Math.min(WIDTH - 28, arcade.player[0] + dx * 360 * dt),
  );
  arcade.enemySpawn -= dt;
  arcade.shotCooldown = Math.max(0, arcade.shotCooldown - dt);
  if (pressedKeys.has("dash") && arcade.shotCooldown === 0) {
    arcade.shots.push({ x: arcade.player[0], y: arcade.player[1] - 25 });
    arcade.shotCooldown = 0.22;
  }
  if (arcade.enemySpawn <= 0) {
    arcade.enemies.push({
      x: 32 + Math.random() * (WIDTH - 64),
      y: FIELD_TOP - 24,
      speed: 90 + Math.random() * 55 + arcade.elapsed * 1.4,
      drift: (Math.random() - 0.5) * 36,
    });
    arcade.enemySpawn = Math.max(0.38, 1.1 - arcade.elapsed * 0.009)
      + Math.random() * 0.42;
  }
  arcade.shots.forEach((shot) => {
    shot.y -= 560 * dt;
  });
  arcade.enemies.forEach((enemy) => {
    enemy.y += enemy.speed * dt;
    enemy.x += enemy.drift * dt;
  });
  for (const shot of arcade.shots) {
    for (const enemy of arcade.enemies) {
      if (!enemy.destroyed && distance(shot.x, shot.y, enemy.x, enemy.y) < 23) {
        enemy.destroyed = true;
        shot.y = -100;
        arcade.score += 100;
      }
    }
  }
  for (const enemy of arcade.enemies) {
    if (enemy.y > HEIGHT + 20) {
      enemy.destroyed = true;
      arcade.lives -= 1;
    } else if (
      arcade.invulnerable === 0
      && !enemy.destroyed
      && distance(...arcade.player, enemy.x, enemy.y) < 29
    ) {
      enemy.destroyed = true;
      arcade.lives -= 1;
      arcade.invulnerable = 0.9;
    }
  }
  arcade.shots = arcade.shots.filter((shot) => shot.y > -20);
  arcade.enemies = arcade.enemies.filter((enemy) => !enemy.destroyed);
  if (arcade.lives <= 0) {
    finishArcadeGame("over");
  }
}

function readSaveSlots() {
  for (let index = 0; index < SAVE_COUNT; index += 1) {
    try {
      const raw = localStorage.getItem(`kosmische-koerier-slot-${index + 1}`);
      saveSlots[index] = raw ? JSON.parse(raw) : null;
      if (
        saveSlots[index] !== null
        && (typeof saveSlots[index] !== "object" || Array.isArray(saveSlots[index]))
      ) {
        throw new Error("Ongeldige opslag.");
      }
    } catch (error) {
      saveSlots[index] = null;
      notice = `Slot ${index + 1} kon niet worden gelezen: ${error.message}`;
    }
  }
}

function readLocalScores() {
  try {
    const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
    const legacyRaw = raw === null
      ? localStorage.getItem(LEGACY_LOCAL_LEADERBOARD_KEY)
      : null;
    const isLegacy = raw === null && legacyRaw !== null;
    const storedRaw = raw === null ? legacyRaw : raw;
    if (storedRaw === null) {
      localScores = [];
      return;
    }
    const entries = JSON.parse(storedRaw);
    if (!Array.isArray(entries) || entries.length > LOCAL_LEADERBOARD_SIZE) {
      throw new Error("De lokale ranglijst is ongeldig.");
    }
    let needsMigration = isLegacy;
    localScores = entries.map((entry) => {
      if (
        !entry
        || !Number.isInteger(entry.score)
        || entry.score < 0
        || !Number.isInteger(entry.level)
        || entry.level < 1
        || !Number.isInteger(entry.crystals)
        || entry.crystals < 0
        || typeof entry.completed !== "boolean"
      ) {
        throw new Error("Een score in de lokale ranglijst is ongeldig.");
      }
      const alreadyUsesCrystalScoring = entry.score === entry.crystals * 100;
      const crystals = alreadyUsesCrystalScoring
        ? entry.crystals
        : CRYSTAL_GOAL * entry.level * (entry.level - 1) / 2
          + entry.crystals;
      const score = crystals * 100;
      if (
        entry.duration !== undefined
        || entry.date !== undefined
        || entry.score !== score
        || isLegacy
      ) {
        needsMigration = true;
      }
      return {
        score,
        level: entry.level,
        crystals,
        completed: entry.completed,
      };
    });
    localScores.sort((first, second) =>
      second.score - first.score
      || second.level - first.level
    );
    if (needsMigration) {
      localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(localScores));
      if (isLegacy) {
        localStorage.removeItem(LEGACY_LOCAL_LEADERBOARD_KEY);
      }
    }
  } catch (error) {
    localScores = [];
    notice = `Lokale ranglijst kon niet worden gelezen: ${error.message}`;
  }
}

function recordLocalScore() {
  if (
    state.resultRecorded
    || !["over", "won"].includes(state.screen)
  ) {
    return;
  }
  state.resultRecorded = true;
  const completed = state.screen === "won";
  const crystals = state.totalCrystals;
  const score = crystals * 100;
  const entry = {
    score,
    level: state.level,
    crystals,
    completed,
  };
  const sortedScores = [...localScores, entry].sort((first, second) =>
    second.score - first.score
    || second.level - first.level
  ).slice(0, LOCAL_LEADERBOARD_SIZE);
  try {
    localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(sortedScores));
    localScores = sortedScores;
    notice = "Prestatie opgeslagen in de lokale ranglijst.";
  } catch (error) {
    notice = `Score opslaan is mislukt: ${error.message}`;
  }
}

function startGame() {
  state.reset();
  notice = "";
  clearMovementInput();
}

function loadSlot(index) {
  const data = saveSlots[index];
  if (!data) {
    notice = `Slot ${index + 1} is leeg.`;
    return;
  }
  try {
    state.load(data);
    notice = "";
    clearMovementInput();
  } catch (error) {
    notice = `Slot ${index + 1} kon niet worden geladen: ${error.message}`;
  }
}

function saveSlot(index) {
  try {
    const snapshot = state.toJSON();
    localStorage.setItem(
      `kosmische-koerier-slot-${index + 1}`,
      JSON.stringify(snapshot),
    );
    saveSlots[index] = snapshot;
    notice = `Spel opgeslagen in slot ${index + 1}.`;
    state.screen = "paused";
  } catch (error) {
    notice = `Opslaan is mislukt: ${error.message}`;
    state.screen = "paused";
  }
}

function onKeyDown(event) {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) {
    event.preventDefault();
  }
  if (activeGame && activeGame !== "courier") {
    if (arcade.screen === "leaderboard") {
      if (key === "escape") {
        returnToHub();
      } else if (["enter", "l"].includes(key)) {
        toggleArcadeLeaderboard();
      }
      return;
    }
    if (key === "escape" || key === "m") {
      returnToHub();
    } else if (key === "l") {
      toggleArcadeLeaderboard();
    } else if (
      arcade.type === "memory"
      && ["ready", "won"].includes(arcade.screen)
      && ["6", "8", "0"].includes(key)
    ) {
      arcade = makeArcadeGame("memory", key === "0" ? 10 : Number(key));
    } else if (key === "p" && arcade.screen === "playing") {
      arcade.screen = "paused";
      clearMovementInput();
    } else if (key === "p" && arcade.screen === "paused") {
      arcade.screen = "playing";
      clearMovementInput();
    } else if (key === "enter" || key === "r") {
      if (arcade.screen === "ready") {
        startArcadeGame();
      } else if (arcade.screen === "over" || arcade.screen === "won") {
        arcade = makeArcadeGame(activeGame, arcade.memoryPairs);
        startArcadeGame();
      }
    } else if (arcade.screen === "playing") {
      const directionKeys = {
        arrowleft: "left",
        a: "left",
        arrowright: "right",
        d: "right",
        arrowup: "up",
        w: "up",
        arrowdown: "down",
        s: "down",
      };
      if (directionKeys[key]) {
        pressedKeys.add(directionKeys[key]);
      } else if (key === " ") {
        pressedKeys.add("dash");
      }
    }
    return;
  }
  if (state.screen === "leaderboard") {
    if (["escape", "enter", "l"].includes(key)) {
      state.screen = "menu";
    }
    return;
  }
  if (state.screen === "menu") {
    if (["enter", "n"].includes(key)) {
      startGame();
    } else if (["1", "2", "3"].includes(key)) {
      loadSlot(Number(key) - 1);
    } else if (key === "l") {
      state.screen = "leaderboard";
    }
    return;
  }
  if (state.screen === "saving") {
    if (["1", "2", "3"].includes(key)) {
      saveSlot(Number(key) - 1);
    } else if (key === "escape" || key === "p") {
      state.screen = "paused";
      clearMovementInput();
    }
    return;
  }
  if (state.screen === "paused") {
    if (key === "p" || key === "escape") {
      state.screen = "playing";
      clearMovementInput();
    } else if (key === "s") {
      state.screen = "saving";
      clearMovementInput();
    }
    return;
  }
  if (state.screen === "over" || state.screen === "won") {
    if (state.screen === "over" && ["escape", "m"].includes(key)) {
      state.screen = "menu";
      clearMovementInput();
    } else if (key === "enter") {
      if (state.screen === "over") {
        startGame();
      } else {
        state.nextLevel();
      }
    }
    return;
  }
  const directionKeys = {
    arrowleft: "left",
    a: "left",
    arrowright: "right",
    d: "right",
    arrowup: "up",
    w: "up",
    arrowdown: "down",
    s: "down",
  };
  if (directionKeys[key]) {
    pressedKeys.add(directionKeys[key]);
  } else if (key === " ") {
    pressedKeys.add("dash");
  } else if (key === "p" || key === "escape") {
    state.screen = "paused";
    clearMovementInput();
  }
}

function onKeyUp(event) {
  const key = event.key.toLowerCase();
  const directionKeys = {
    arrowleft: "left",
    a: "left",
    arrowright: "right",
    d: "right",
    arrowup: "up",
    w: "up",
    arrowdown: "down",
    s: "down",
    " ": "dash",
  };
  if (directionKeys[key]) {
    pressedKeys.delete(directionKeys[key]);
  }
}

function canvasPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return [
    (event.clientX - bounds.left) * WIDTH / bounds.width,
    (event.clientY - bounds.top) * HEIGHT / bounds.height,
  ];
}

function onCanvasClick(event) {
  const [x, y] = canvasPoint(event);
  const buttonLeft = (WIDTH - MENU_BUTTON_WIDTH) / 2;
  if (activeGame && activeGame !== "courier") {
    const playButtonClicked = x >= buttonLeft
      && x <= buttonLeft + MENU_BUTTON_WIDTH
      && y >= 430 && y <= 476;
    if (
      arcade.type === "memory"
      && ["ready", "won"].includes(arcade.screen)
    ) {
      const optionY = arcade.screen === "ready" ? MEMORY_OPTION_Y : 500;
      const selectedPairs = memoryPairOptionAt(x, y, optionY);
      if (selectedPairs !== null && selectedPairs !== arcade.memoryPairs) {
        arcade = makeArcadeGame("memory", selectedPairs);
        return;
      }
    }
    if (arcade.type === "memory" && arcade.screen === "playing") {
      revealMemoryCard(x, y);
      return;
    }
    if (playButtonClicked) {
      if (arcade.screen === "ready") {
        startArcadeGame();
      } else if (["over", "won"].includes(arcade.screen)) {
        arcade = makeArcadeGame(activeGame, arcade.memoryPairs);
        startArcadeGame();
      } else if (arcade.screen === "paused") {
        arcade.screen = "playing";
      }
    }
    return;
  }
  if (state.screen === "menu") {
    if (
      x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
      && y >= 310 && y <= 352
    ) {
      startGame();
      return;
    }
    if (
      x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
      && y >= 356 && y <= 398
    ) {
      state.screen = "leaderboard";
      return;
    }
    for (let index = 0; index < SAVE_COUNT; index += 1) {
      const top = 402 + index * 46;
      if (
        x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
        && y >= top && y <= top + 42
      ) {
        loadSlot(index);
        return;
      }
    }
  } else if (
    state.screen === "leaderboard"
    && x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
    && y >= 556 && y <= 598
  ) {
    state.screen = "menu";
  } else if (
    state.screen === "over"
    && x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
    && y >= 390 && y <= 432
  ) {
    state.screen = "menu";
    clearMovementInput();
  } else if (state.screen === "saving") {
    for (let index = 0; index < SAVE_COUNT; index += 1) {
      const top = 365 + index * 47;
      if (
        x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
        && y >= top && y <= top + 40
      ) {
        saveSlot(index);
        return;
      }
    }
    if (
      x >= buttonLeft && x <= buttonLeft + MENU_BUTTON_WIDTH
      && y >= 510 && y <= 550
    ) {
      state.screen = "paused";
    }
  }
}

function clearJoystick() {
  joystickPointerId = null;
  joystickInput = { x: 0, y: 0 };
  joystickKnob.style.left = "50%";
  joystickKnob.style.top = "50%";
}

function clearMovementInput() {
  pressedKeys.clear();
  clearJoystick();
}

function moveJoystick(event) {
  const bounds = joystick.getBoundingClientRect();
  const maxRadius = bounds.width / 2 - joystickKnob.offsetWidth / 2 - 8;
  let offsetX = event.clientX - (bounds.left + bounds.width / 2);
  let offsetY = event.clientY - (bounds.top + bounds.height / 2);
  const length = Math.hypot(offsetX, offsetY);
  if (length > maxRadius) {
    offsetX = offsetX / length * maxRadius;
    offsetY = offsetY / length * maxRadius;
  }
  joystickKnob.style.left = `calc(50% + ${offsetX}px)`;
  joystickKnob.style.top = `calc(50% + ${offsetY}px)`;
  const strength = Math.hypot(offsetX, offsetY) / maxRadius;
  joystickInput = strength < 0.12
    ? { x: 0, y: 0 }
    : { x: offsetX / maxRadius, y: offsetY / maxRadius };
}

function syncTouchButtons() {
  const isArcadeGame = activeGame && activeGame !== "courier";
  if (isArcadeGame) {
    dashButton.disabled = arcade.screen !== "playing";
    pauseButton.disabled = !["playing", "paused"].includes(arcade.screen);
    saveButton.hidden = true;
    nextLevelButton.hidden = true;
    pauseButton.textContent = arcade.screen === "paused" ? "VERDER" : "PAUZE";
    return;
  }
  const canPlay = state.screen === "playing";
  dashButton.disabled = !canPlay;
  pauseButton.disabled = !["playing", "paused", "saving"].includes(state.screen);
  saveButton.disabled = !["playing", "paused"].includes(state.screen);
  nextLevelButton.hidden = state.screen !== "won";
  nextLevelButton.textContent = `ENTER: LEVEL ${state.level + 1}`;
  pauseButton.textContent = state.screen === "paused"
    ? "VERDER"
    : state.screen === "saving"
      ? "TERUG"
      : "PAUZE";
}

function positionLandscapeControls() {
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) {
    return;
  }
  const scale = bounds.height / HEIGHT;
  document.documentElement.style.setProperty(
    "--landscape-actions-top",
    `${bounds.top + FIELD_TOP * scale - 29}px`,
  );
  document.documentElement.style.setProperty(
    "--landscape-actions-right",
    `${window.innerWidth - bounds.right + 8}px`,
  );
}

function resizeGameCanvas() {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  if (!viewportWidth || !viewportHeight) {
    return;
  }
  const isLandscape = matchMedia("(orientation: landscape)").matches
    && (
      matchMedia("(any-pointer: coarse)").matches
      || viewportWidth <= 1200
    );
  const nextWidth = isLandscape
    ? Math.max(DEFAULT_WIDTH, HEIGHT * viewportWidth / viewportHeight)
    : DEFAULT_WIDTH;
  if (Math.abs(nextWidth - WIDTH) >= 0.1) {
    const scaleX = nextWidth / WIDTH;
    WIDTH = nextWidth;
    for (const star of stars) {
      star.x *= scaleX;
    }

    const scalePosition = (position) => {
      if (position) {
        position[0] *= scaleX;
      }
    };
    if (arcade) {
      scalePosition(arcade.player);
      arcade.rocks.forEach((rock) => {
        rock.x *= scaleX;
        rock.drift *= scaleX;
      });
      arcade.stars.forEach((star) => {
        star.x *= scaleX;
      });
      arcade.enemies.forEach((enemy) => {
        enemy.x *= scaleX;
        enemy.drift *= scaleX;
      });
      arcade.shots.forEach((shot) => {
        shot.x *= scaleX;
      });
    }
    scalePosition(state.player);
    state.playerDirection[0] *= scaleX;
    const directionLength = Math.hypot(...state.playerDirection);
    state.playerDirection = state.playerDirection.map((value) =>
      value / directionLength
    );
    state.crystals.forEach(scalePosition);
    state.drones.forEach(scalePosition);
    scalePosition(state.shieldPickup);
    state.powerups.forEach(({ position }) => scalePosition(position));
    scalePosition(state.pendingDroneSpawn?.position);
    scalePosition(state.droneArrowSpawn?.position);
    state.walls = state.levelWalls();

    canvas.width = Math.round(WIDTH * pixelRatio);
    canvas.height = HEIGHT * pixelRatio;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }
  positionLandscapeControls();
}

function drawText(text, x, y, size, color, weight = "normal", align = "center") {
  context.fillStyle = color;
  context.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  context.textAlign = align;
  context.textBaseline = "middle";
  context.fillText(text, x, y);
}

function roundedRect(x, y, width, height, radius, fill, stroke) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1;
    context.stroke();
  }
}

function drawStars() {
  context.fillStyle = "#080d1b";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  for (const star of stars) {
    context.globalAlpha = star.radius === 1 ? 0.55 : 0.85;
    context.fillStyle = "#8293bd";
    context.beginPath();
    context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawButton(y, label, active = false) {
  const buttonLeft = (WIDTH - MENU_BUTTON_WIDTH) / 2;
  roundedRect(
    buttonLeft, y, MENU_BUTTON_WIDTH, 42, 8,
    active ? "#173c48" : "#151f36",
    active ? "#75e6d1" : "#39445f",
  );
  drawText(label, WIDTH / 2, y + 21, 14, active ? "#75e6d1" : "#edf0fa", "700");
}

function drawMenu() {
  drawStars();
  drawText("KOSMISCHE", WIDTH / 2, 78, 22, "#75e6d1", "700");
  drawText("KOERIER", WIDTH / 2, 128, 46, "#f3f5ff", "700");
  drawText("Een klein avontuur tussen de sterren", WIDTH / 2, 178, 15, "#aab5d0");
  drawText("Verzamel kristallen en bereik de PORTAAL", WIDTH / 2, 218, 16, "#edf0fa", "700");
  drawText("WASD / pijltjes bewegen  •  SPATIE dash  •  P pauze", WIDTH / 2, 248, 12, "#aab5d0");
  drawText("Blauw schild vangt één drone-aanval op", WIDTH / 2, 275, 11, "#63c7ff");
  drawText(
    "Paars = magneet  •  cyaan = tijdveld  •  oranje = boost",
    WIDTH / 2, 291, 10, "#c2cbe0",
  );
  drawButton(310, "NIEUW SPEL  (ENTER / N)", true);
  drawButton(356, "LOKALE TOPSCORES  (L)");
  for (let index = 0; index < SAVE_COUNT; index += 1) {
    const slot = saveSlots[index];
    const label = slot
      ? `LAAD SLOT ${index + 1}  •  LEVEL ${slot.level ?? "?"}  •  ${slot.collected ?? "?"} KRISTALLEN`
      : `LAAD SLOT ${index + 1}  •  LEEG`;
    drawButton(402 + index * 46, label);
  }
  drawText("Klik op een slot of druk op 1, 2 of 3 om te laden.", WIDTH / 2, 560, 11, "#73809d");
  if (notice) {
    drawText(notice, WIDTH / 2, 602, 10, "#ffb5bd");
  }
}

function drawLocalLeaderboard() {
  drawStars();
  drawText("LOKALE TOPSCORES", WIDTH / 2, 106, 28, "#75e6d1", "700");
  drawText("Alleen opgeslagen op dit apparaat", WIDTH / 2, 148, 14, "#aab5d0");
  drawText(
    "100 punten per kristal, ook uit eerder behaalde levels",
    WIDTH / 2, 178, 11, "#73809d",
  );
  const left = (WIDTH - MENU_BUTTON_WIDTH) / 2;
  const right = left + MENU_BUTTON_WIDTH;
  drawText("RANG  •  LEVEL  •  TOTAAL KRISTALLEN", left + 10, 214, 10, "#aab5d0", "700", "left");
  drawText("SCORE", right - 10, 214, 10, "#aab5d0", "700", "right");

  if (localScores.length === 0) {
    drawText("Speel een ronde om je eerste score te zetten.", WIDTH / 2, 330, 14, "#edf0fa");
  } else {
    localScores.forEach((entry, index) => {
      const y = 244 + index * 30;
      roundedRect(left, y - 12, MENU_BUTTON_WIDTH, 25, 5, "#10182b", "#293653");
      drawText(
        `${String(index + 1).padStart(2, "0")}  •  LEVEL ${entry.level}  •  ${entry.crystals} KRISTALLEN${entry.completed ? "  •  GEHAALD" : ""}`,
        left + 10, y, 10, index === 0 ? "#f2d47b" : "#edf0fa", "700", "left",
      );
      drawText(String(entry.score), right - 10, y, 11, "#75e6d1", "700", "right");
    });
  }
  if (notice) {
    drawText(notice, WIDTH / 2, 535, 10, "#ffb5bd");
  }
  drawButton(556, "TERUG  (ESC / ENTER / L)");
  drawText("Deze scores worden niet online gedeeld.", WIDTH / 2, 610, 10, "#73809d");
}

function drawPortal() {
  const [x, y] = state.portal;
  const active = state.collected >= state.crystalGoal;
  context.save();
  context.shadowBlur = active ? 16 : 0;
  context.shadowColor = "#75e6d1";
  context.strokeStyle = active ? "#75e6d1" : "#39445f";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y, 26 + Math.sin(state.elapsed * 3) * 2, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = 1;
  context.beginPath();
  context.arc(x, y, 17, 0, Math.PI * 2);
  context.stroke();
  context.restore();
  drawText("PORTAAL", x, y + 39, 9, active ? "#75e6d1" : "#68728b", "700");
}

function drawCrystal(x, y) {
  context.beginPath();
  context.moveTo(x, y - 10);
  context.lineTo(x + 8, y);
  context.lineTo(x, y + 10);
  context.lineTo(x - 8, y);
  context.closePath();
  context.fillStyle = "#f2d47b";
  context.strokeStyle = "#fff0bd";
  context.fill();
  context.stroke();
  context.fillStyle = "#fff9dd";
  context.beginPath();
  context.arc(x, y, 2, 0, Math.PI * 2);
  context.fill();
}

function drawShieldPickup(x, y) {
  context.strokeStyle = "#63c7ff";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x, y, 15 + Math.sin(state.elapsed * 4) * 2, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.moveTo(x, y - 10);
  context.lineTo(x + 8, y - 4);
  context.lineTo(x + 6, y + 6);
  context.lineTo(x, y + 11);
  context.lineTo(x - 6, y + 6);
  context.lineTo(x - 8, y - 4);
  context.closePath();
  context.fillStyle = "#3ba8e8";
  context.fill();
  context.strokeStyle = "#c4efff";
  context.stroke();
}

function drawPowerup(pickup) {
  const [x, y] = pickup.position;
  const colors = {
    magnet: "#c084fc",
    slow: "#65d9ff",
    boost: "#ffb45c",
  };
  const symbols = { magnet: "M", slow: "T", boost: "+" };
  const color = colors[pickup.type];
  context.save();
  context.shadowColor = color;
  context.shadowBlur = 12;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x, y, 14 + Math.sin(state.elapsed * 5) * 2, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, 9, 0, Math.PI * 2);
  context.fill();
  context.restore();
  drawText(symbols[pickup.type], x, y, 11, "#080d1b", "700");
}

function drawDrone(x, y) {
  context.fillStyle = "#d94f73";
  context.strokeStyle = "#ff96a9";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x, y, 14, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = "#fff0f2";
  context.beginPath();
  context.arc(x - 3, y - 2, 2, 0, Math.PI * 2);
  context.arc(x + 4, y - 2, 2, 0, Math.PI * 2);
  context.fill();
}

function drawPlayer() {
  const [x, y] = state.player;
  if (state.invulnerable > 0 && Math.floor(state.invulnerable * 12) % 2) {
    return;
  }
  context.fillStyle = "#1e4656";
  context.strokeStyle = "#75e6d1";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x, y, 20, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  if (state.shieldCharges) {
    context.strokeStyle = "#63c7ff";
    context.beginPath();
    context.arc(x, y, 25, 0, Math.PI * 2);
    context.stroke();
  }
  const activeEffectColor = state.magnetTime > 0
    ? "#c084fc"
    : state.slowTime > 0
      ? "#65d9ff"
      : state.boostTime > 0
        ? "#ffb45c"
        : null;
  if (activeEffectColor) {
    context.strokeStyle = activeEffectColor;
    context.setLineDash([4, 4]);
    context.beginPath();
    context.arc(x, y, 31, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
  }
  context.save();
  context.translate(x, y);
  context.rotate(Math.atan2(state.playerDirection[1], state.playerDirection[0]));
  if (state.dashTime) {
    context.strokeStyle = "#75e6d1";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-20, 0);
    context.lineTo(-38, 0);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(15, 0);
  context.lineTo(-8, -11);
  context.lineTo(-4, 0);
  context.lineTo(-8, 11);
  context.closePath();
  context.fillStyle = "#f3f5ff";
  context.strokeStyle = "#b6fff1";
  context.fill();
  context.stroke();
  context.restore();
}

function drawDroneArrow(spawn) {
  const [spawnX, spawnY] = spawn.position;
  const positions = {
    left: [spawnX + 18, spawnY, 0],
    right: [spawnX - 18, spawnY, Math.PI],
    top: [spawnX, spawnY + 18, Math.PI / 2],
    bottom: [spawnX, spawnY - 18, -Math.PI / 2],
  };
  const [x, y, angle] = positions[spawn.side];
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.shadowColor = "#ff405b";
  context.shadowBlur = 12;
  context.fillStyle = "#ff405b";
  context.strokeStyle = "#fff0f2";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(24, 0);
  context.lineTo(7, -13);
  context.lineTo(7, -5);
  context.lineTo(-18, -5);
  context.lineTo(-18, 5);
  context.lineTo(7, 5);
  context.lineTo(7, 13);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
}

function drawArena() {
  drawStars();
  context.fillStyle = "#10182b";
  context.fillRect(0, 0, WIDTH, FIELD_TOP);
  context.strokeStyle = "#273553";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, FIELD_TOP);
  context.lineTo(WIDTH, FIELD_TOP);
  context.stroke();

  drawText("KOSMISCHE KOERIER", 25, 30, 14, "#75e6d1", "700", "left");
  drawText(
    `KRISTALLEN   ${Math.min(state.collected, state.crystalGoal)} / ${state.crystalGoal}`,
    WIDTH - 25, 30, 14, "#f2d47b", "700", "right",
  );
  drawText(`LEVEL ${state.level}`, WIDTH / 2, 62, 10, "#aab5d0", "700");
  drawText("LEVENS", 25, 62, 10, "#aab5d0", "700", "left");
  for (let index = 0; index < 3; index += 1) {
    const x = 89 + index * 22;
    context.beginPath();
    context.moveTo(x, 54);
    context.lineTo(x - 8, 63);
    context.lineTo(x, 72);
    context.lineTo(x + 8, 63);
    context.closePath();
    context.fillStyle = index < state.health ? "#ff718f" : "#30374b";
    context.fill();
  }
  drawText("DASH", 165, 63, 9, "#aab5d0", "700");
  const dashProgress = 1 - Math.min(state.dashCooldown / DASH_COOLDOWN, 1);
  roundedRect(190, 56, 80, 13, 3, "#202a40", "#526481");
  if (dashProgress > 0) {
    roundedRect(
      191, 57, 78 * dashProgress, 11, 2,
      dashProgress >= 1 ? "#75e6d1" : "#687da8",
    );
  }
  const shieldColor = state.shieldCharges ? "#75e6d1" : "#39445f";
  context.fillStyle = shieldColor;
  context.strokeStyle = "#aab5d0";
  context.beginPath();
  context.moveTo(288, 54);
  context.lineTo(296, 57);
  context.lineTo(295, 66);
  context.lineTo(288, 71);
  context.lineTo(281, 66);
  context.lineTo(280, 57);
  context.closePath();
  context.fill();
  context.stroke();
  drawText("SCHILD", 304, 63, 9, shieldColor, "700", "left");
  const activePowerups = [
    state.magnetTime > 0 && `MAGNEET ${Math.ceil(state.magnetTime)}s`,
    state.slowTime > 0 && `TIJDVELD ${Math.ceil(state.slowTime)}s`,
    state.boostTime > 0 && `BOOST ${Math.ceil(state.boostTime)}s`,
  ].filter(Boolean);
  if (activePowerups.length) {
    drawText(activePowerups.join("  •  "), WIDTH / 2, 80, 9, "#e5d4ff", "700");
  }

  for (const [left, top, right, bottom] of state.walls) {
    roundedRect(left, top, right - left, bottom - top, 4, "#293654", "#526481");
  }
  drawPortal();
  for (const [x, y] of state.crystals) {
    drawCrystal(x, y);
  }
  if (state.shieldPickup) {
    drawShieldPickup(...state.shieldPickup);
  }
  state.powerups.forEach(drawPowerup);
  for (const [x, y] of state.drones) {
    drawDrone(x, y);
  }
  drawPlayer();

  const droneWarning = state.elapsed >= DRONE_SPAWN_INTERVAL - DRONE_WARNING_TIME
    && state.elapsed < DRONE_SPAWN_INTERVAL
    && state.drones.length < 5;
  if (droneWarning) {
    const secondsLeft = Math.ceil(DRONE_SPAWN_INTERVAL - state.elapsed);
    drawText(
      `DRONE NADERT OVER ${secondsLeft} SECONDEN!`,
      WIDTH / 2, FIELD_TOP + 17, 11, "#ff718f", "700",
    );
  }
  if (state.collected >= state.crystalGoal) {
    drawText(
      "PORTAAL GEACTIVEERD - bereik de cirkel!",
      WIDTH / 2, FIELD_TOP + (droneWarning ? 38 : 17), 11, "#75e6d1", "700",
    );
  }
  const arrowSpawn = state.droneArrowTime > 0
    ? state.droneArrowSpawn
    : state.pendingDroneSpawn;
  if (arrowSpawn) {
    drawDroneArrow(arrowSpawn);
  }
}

function drawOverlay(title, subtitle) {
  context.fillStyle = "#050914aa";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawText(title, WIDTH / 2, HEIGHT / 2 - 25, 34, "#f3f5ff", "700");
  const lines = subtitle.split("\n");
  lines.forEach((line, index) =>
    drawText(line, WIDTH / 2, HEIGHT / 2 + 20 + index * 24, 14, "#aab5d0")
  );
}

function drawSavingMenu() {
  drawOverlay(
    "SPEL OPSLAAN",
    "Kies een slot om op te slaan (bestaande gegevens worden overschreven).",
  );
  for (let index = 0; index < SAVE_COUNT; index += 1) {
    const slot = saveSlots[index];
    const label = slot
      ? `SLOT ${index + 1}  •  HUIDIG LEVEL ${slot.level ?? "?"}`
      : `SLOT ${index + 1}  •  LEEG`;
    drawButton(365 + index * 47, label);
  }
  drawText("Druk op 1, 2 of 3  •  ESC om terug te gaan", WIDTH / 2, 530, 11, "#aab5d0");
}

function drawArcadeShip(x, y, color, angle = 0) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  context.moveTo(0, -23);
  context.lineTo(17, 15);
  context.lineTo(0, 9);
  context.lineTo(-17, 15);
  context.closePath();
  context.fillStyle = color;
  context.strokeStyle = "#eafcff";
  context.lineWidth = 2;
  context.shadowColor = color;
  context.shadowBlur = 12;
  context.fill();
  context.stroke();
  context.restore();
}

function drawLanderScene() {
  const padY = HEIGHT - 76;
  const padLeft = WIDTH / 2 - 72;
  const padRight = WIDTH / 2 + 72;
  context.fillStyle = "#29263b";
  context.beginPath();
  context.moveTo(0, padY + 20);
  context.lineTo(padLeft - 16, padY + 20);
  context.lineTo(padLeft, padY);
  context.lineTo(padRight, padY);
  context.lineTo(padRight + 18, padY + 18);
  context.lineTo(WIDTH, padY + 18);
  context.lineTo(WIDTH, HEIGHT);
  context.lineTo(0, HEIGHT);
  context.closePath();
  context.fill();
  context.strokeStyle = "#75e6d1";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(padLeft, padY);
  context.lineTo(padRight, padY);
  context.stroke();
  drawText("LANDINGSZONE", WIDTH / 2, padY + 13, 9, "#a8fff0", "700");

  const thrusting = pressedKeys.has("up")
    || pressedKeys.has("dash")
    || joystickInput.y < -0.25;
  context.save();
  context.translate(arcade.player[0], arcade.player[1]);
  context.rotate(Math.max(-0.45, Math.min(0.45, arcade.velocity[0] / 180)));
  if (thrusting && arcade.fuel > 0 && arcade.screen === "playing") {
    context.beginPath();
    context.moveTo(-7, 16);
    context.lineTo(0, 35 + Math.random() * 7);
    context.lineTo(7, 16);
    context.closePath();
    context.fillStyle = "#ffb45c";
    context.shadowColor = "#ffb45c";
    context.shadowBlur = 12;
    context.fill();
  }
  context.fillStyle = "#d9e8ff";
  context.strokeStyle = "#75e6d1";
  context.lineWidth = 2;
  context.shadowColor = "#75e6d1";
  context.shadowBlur = 10;
  context.beginPath();
  context.moveTo(0, -19);
  context.lineTo(15, 14);
  context.lineTo(8, 11);
  context.lineTo(6, 16);
  context.lineTo(-6, 16);
  context.lineTo(-8, 11);
  context.lineTo(-15, 14);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
}

function drawMemoryBoard() {
  const layout = memoryBoardLayout();
  arcade.cards.forEach((card, index) => {
    const column = index % layout.columns;
    const row = Math.floor(index / layout.columns);
    const x = layout.left + column * (layout.cardSize + layout.gap);
    const y = layout.top + row * (layout.cardSize + layout.gap);
    const revealed = card.revealed || card.matched;
    roundedRect(
      x,
      y,
      layout.cardSize,
      layout.cardSize,
      10,
      card.matched ? "#17463f" : revealed ? "#29264d" : "#172239",
      card.matched ? "#75e6d1" : revealed ? "#c8a9ff" : "#526481",
    );
    drawText(
      revealed ? card.symbol : "✧",
      x + layout.cardSize / 2,
      y + layout.cardSize / 2,
      revealed ? Math.round(layout.cardSize * 0.34) : Math.round(layout.cardSize * 0.29),
      card.matched ? "#a8fff0" : revealed ? "#e5d4ff" : "#8293bd",
      "700",
    );
  });
}

function drawMemoryPairOptions(optionY = MEMORY_OPTION_Y) {
  const left = (WIDTH - MEMORY_OPTION_WIDTH * MEMORY_PAIR_OPTIONS.length
    - MEMORY_OPTION_GAP * (MEMORY_PAIR_OPTIONS.length - 1)) / 2;
  MEMORY_PAIR_OPTIONS.forEach((pairCount, index) => {
    const active = pairCount === arcade.memoryPairs;
    const x = left + index * (MEMORY_OPTION_WIDTH + MEMORY_OPTION_GAP);
    roundedRect(
      x,
      optionY,
      MEMORY_OPTION_WIDTH,
      MEMORY_OPTION_HEIGHT,
      8,
      active ? "#173c48" : "#151f36",
      active ? "#75e6d1" : "#39445f",
    );
    drawText(
      `${pairCount} PAREN`,
      x + MEMORY_OPTION_WIDTH / 2,
      optionY + MEMORY_OPTION_HEIGHT / 2,
      12,
      active ? "#75e6d1" : "#edf0fa",
      "700",
    );
  });
}

function drawSnakeScene() {
  drawCrystal(arcade.food.x, arcade.food.y);
  arcade.snake.forEach((segment, index) => {
    roundedRect(
      segment.x - 9,
      segment.y - 9,
      18,
      18,
      index === 0 ? 7 : 5,
      index === 0 ? "#a8fff0" : "#39a98a",
      "#d4fff7",
    );
    if (index === 0) {
      context.fillStyle = "#10242b";
      context.fillRect(segment.x + 2, segment.y - 4, 2, 2);
      context.fillRect(segment.x + 2, segment.y + 2, 2, 2);
    }
  });
}

function drawArcadeLeaderboard() {
  context.fillStyle = "#050914ef";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawText("LOKALE TOP 10", WIDTH / 2, 94, 28, "#75e6d1", "700");
  drawText(
    `${GAME_INFO[arcade.type].title} • alleen op dit apparaat`,
    WIDTH / 2,
    130,
    13,
    "#aab5d0",
  );
  const entries = arcadeLeaderboards[arcade.type];
  const left = (WIDTH - MENU_BUTTON_WIDTH) / 2;
  const right = left + MENU_BUTTON_WIDTH;
  drawText("RANG  •  RESULTAAT", left + 10, 174, 10, "#aab5d0", "700", "left");
  drawText("SCORE", right - 10, 174, 10, "#aab5d0", "700", "right");
  if (entries.length === 0) {
    drawText("Speel een ronde om je eerste score te zetten.", WIDTH / 2, 330, 14, "#edf0fa");
  } else {
    entries.forEach((entry, index) => {
      const y = 202 + index * 29;
      roundedRect(left, y - 12, MENU_BUTTON_WIDTH, 25, 5, "#10182b", "#293653");
      drawText(
        `${String(index + 1).padStart(2, "0")}  •  ${entry.detail}`,
        left + 10,
        y,
        10,
        index === 0 ? "#f2d47b" : "#edf0fa",
        "700",
        "left",
      );
      drawText(String(entry.score), right - 10, y, 11, "#75e6d1", "700", "right");
    });
  }
  drawText(
    "TOP 10 / TERUG om verder te spelen • ESC naar de spellenhal",
    WIDTH / 2,
    530,
    11,
    "#73809d",
  );
}

function drawArcadeGame() {
  drawStars();
  if (!arcade) {
    return;
  }
  if (arcade.screen === "leaderboard") {
    drawArcadeLeaderboard();
    return;
  }
  const isMeteor = arcade.type === "meteor";
  const isBlaster = arcade.type === "blaster";
  const isLander = arcade.type === "lander";
  const isMemory = arcade.type === "memory";
  const isSnake = arcade.type === "snake";
  const accents = {
    meteor: "#ffb45c",
    blaster: "#c084fc",
    lander: "#ffb5bd",
    memory: "#c8a9ff",
    snake: "#75e6d1",
  };
  const accent = accents[arcade.type];
  context.fillStyle = "#10182b";
  context.fillRect(0, 0, WIDTH, FIELD_TOP);
  context.strokeStyle = "#273553";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, FIELD_TOP);
  context.lineTo(WIDTH, FIELD_TOP);
  context.stroke();
  drawText(GAME_INFO[arcade.type].title.toUpperCase(), 25, 30, 14, accent, "700", "left");
  drawText(`SCORE  ${getArcadeScore()}`, WIDTH - 25, 30, 14, "#f3f5ff", "700", "right");
  if (isMeteor) {
    drawText(
      `TIJD  ${Math.max(0, Math.ceil(45 - arcade.elapsed))}s`,
      WIDTH / 2, 30, 13, "#f2d47b", "700",
    );
    drawText(`STERREN  ${arcade.collected}`, WIDTH / 2, 62, 10, "#aab5d0", "700");
    drawText(`LEVENS ${arcade.lives}`, 25, 62, 10, "#ff718f", "700", "left");
  } else if (isBlaster) {
    drawText(`BEST  ${arcadeBest.blaster}`, WIDTH / 2, 30, 11, "#aab5d0", "700");
    drawText("LEVENS", 25, 62, 10, "#aab5d0", "700", "left");
    for (let index = 0; index < arcade.lives; index += 1) {
      drawText("♥", 88 + index * 22, 62, 15, "#ff718f", "700");
    }
  } else if (isLander) {
    drawText(`BEST  ${arcadeBest.lander}`, WIDTH - 25, 62, 10, "#aab5d0", "700", "right");
    drawText("BRANDSTOF", 25, 62, 9, "#aab5d0", "700", "left");
    roundedRect(96, 56, 106, 12, 4, "#202a40", "#526481");
    roundedRect(
      97, 57, 104 * arcade.fuel / 100, 10, 3,
      arcade.fuel > 25 ? "#75e6d1" : "#ff718f",
    );
  } else if (isMemory) {
    drawText(`ZETTEN  ${arcade.moves}`, WIDTH / 2, 30, 12, "#f3f5ff", "700");
    drawText(
      `PAREN  ${arcade.matchedPairs} / ${arcade.memoryPairs}`,
      WIDTH / 2,
      62,
      10,
      accent,
      "700",
    );
    drawText(`BEST  ${arcadeBest.memory}`, WIDTH - 25, 62, 10, "#aab5d0", "700", "right");
  } else if (isSnake) {
    drawText(`STOF  ${arcade.collected}`, WIDTH / 2, 30, 12, "#f2d47b", "700");
    drawText(`BEST  ${arcadeBest.snake}`, WIDTH / 2, 62, 10, "#aab5d0", "700");
  }

  if (isMeteor) {
    for (const rock of arcade.rocks) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.y * 0.015);
      context.beginPath();
      for (let point = 0; point < 9; point += 1) {
        const angle = point * Math.PI * 2 / 9;
        const radius = rock.radius * (point % 2 ? 0.78 : 1);
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (point === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fillStyle = "#9c594c";
      context.strokeStyle = "#ffc18c";
      context.lineWidth = 2;
      context.fill();
      context.stroke();
      context.restore();
    }
    for (const star of arcade.stars) {
      drawCrystal(star.x, star.y);
    }
  } else if (isBlaster) {
    for (const shot of arcade.shots) {
      context.shadowColor = "#75e6d1";
      context.shadowBlur = 10;
      roundedRect(shot.x - 2, shot.y - 9, 4, 17, 2, "#a8fff0");
      context.shadowBlur = 0;
    }
    for (const enemy of arcade.enemies) {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.beginPath();
      context.moveTo(-17, -4);
      context.lineTo(-10, -13);
      context.lineTo(10, -13);
      context.lineTo(17, -4);
      context.lineTo(13, 9);
      context.lineTo(-13, 9);
      context.closePath();
      context.fillStyle = "#d94f73";
      context.strokeStyle = "#ff96a9";
      context.lineWidth = 2;
      context.shadowColor = "#ff718f";
      context.shadowBlur = 10;
      context.fill();
      context.stroke();
      context.restore();
      context.fillStyle = "#fff0f2";
      context.fillRect(enemy.x - 6, enemy.y - 2, 3, 3);
      context.fillRect(enemy.x + 3, enemy.y - 2, 3, 3);
    }
  } else if (isLander) {
    drawLanderScene();
  } else if (isMemory) {
    drawMemoryBoard();
  } else if (isSnake) {
    drawSnakeScene();
  }
  if (
    (isMeteor || isBlaster)
    && !(arcade.invulnerable > 0 && Math.floor(arcade.invulnerable * 14) % 2)
  ) {
    drawArcadeShip(
      arcade.player[0],
      arcade.player[1],
      isMeteor ? "#75e6d1" : "#c084fc",
      0,
    );
  }

  if (arcade.screen === "ready") {
    const instructions = {
      meteor: `Ontwijk 45 seconden • pak sterren voor extra punten\nWASD / pijltjes bewegen • SPATIE geeft een korte boost\nPersoonlijk record: ${arcadeBest.meteor}`,
      blaster: `Beweeg met ← → of A / D • houd SPATIE ingedrukt om te vuren\nRaak drones voor 100 punten • laat er geen drie ontsnappen\nPersoonlijk record: ${arcadeBest.blaster}`,
      lander: `← → sturen • houd ↑ of SPATIE vast voor stuwkracht\nLand zacht en recht op het verlichte platform\nPersoonlijk record: ${arcadeBest.lander}`,
      memory: `Kies 6, 8 of 10 paren • toetsen 6 / 8 / 0\nMinder zetten leveren meer punten op • L opent de top 10`,
      snake: `Verzamel sterren zolang je kunt\nRaak de rand of je staart niet • L opent de top 10`,
    };
    drawOverlay(GAME_INFO[arcade.type].title.toUpperCase(), instructions[arcade.type]);
    if (isMemory) {
      drawMemoryPairOptions();
    }
    drawButton(430, "START SPEL  (ENTER)");
  } else if (arcade.screen === "paused") {
    drawOverlay("PAUZE", "P • verder spelen\nESC • terug naar alle spellen");
  } else if (arcade.screen === "over" || arcade.screen === "won") {
    const results = {
      meteor: ["STORM OVERLEEFD!", "STORM VOORBIJ"],
      blaster: ["DRONES VERSLAGEN!", "EINDE SPEL"],
      lander: ["VEILIG GELAND!", "LANDER NEERGESTORT"],
      memory: ["ALLE PAREN GEVONDEN!", "RUIMTEKAART COMPLEET"],
    };
    const didWin = arcade.screen === "won";
    drawOverlay(
      isSnake ? "SLANG BOTST" : results[arcade.type][didWin ? 0 : 1],
      isMemory
        ? `Zetten ${arcade.moves} • Score ${getArcadeScore()} • Record ${arcadeBest.memory}\nKies 6, 8 of 10 paren voor je volgende ronde`
        : `Score ${getArcadeScore()} • Record ${arcadeBest[arcade.type]}\nENTER • opnieuw spelen`,
    );
    drawButton(430, "OPNIEUW SPELEN  (ENTER)");
    if (isMemory) {
      drawMemoryPairOptions(500);
    }
  }
}

function draw() {
  if (activeGame && activeGame !== "courier") {
    drawArcadeGame();
    return;
  }
  if (state.screen === "menu") {
    drawMenu();
    return;
  }
  if (state.screen === "leaderboard") {
    drawLocalLeaderboard();
    return;
  }
  drawArena();
  if (state.screen === "saving") {
    drawSavingMenu();
  } else if (state.screen === "paused") {
    drawOverlay(
      "PAUZE",
      `${notice ? `${notice}\n` : ""}S • opslaan   P / ESC • verder spelen`,
    );
  } else if (state.screen === "won") {
    drawOverlay(
      `LEVEL ${state.level} VOLTOOID!`,
      `Druk op ENTER voor level ${state.level + 1}`,
    );
  } else if (state.screen === "over") {
    drawOverlay(
      "GAME OVER",
      "ENTER • opnieuw proberen\nESC / M • hoofdmenu",
    );
    drawButton(390, "HOOFDMENU  (KLIK / ESC / M)");
  }
}

function frame(timestamp) {
  const dt = frame.lastTime === undefined
    ? 0
    : Math.min((timestamp - frame.lastTime) / 1000, 0.05);
  frame.lastTime = timestamp;
  if (activeGame && activeGame !== "courier") {
    updateArcade(dt);
  } else {
    state.step(dt, pressedKeys, pressedKeys.has("dash"), joystickInput);
    recordLocalScore();
  }
  syncTouchButtons();
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", onKeyDown);
window.addEventListener("keyup", onKeyUp);
window.addEventListener("blur", clearMovementInput);
window.addEventListener("resize", resizeGameCanvas);
window.addEventListener("orientationchange", resizeGameCanvas);
window.addEventListener("pageshow", resizeGameCanvas);
window.addEventListener("load", resizeGameCanvas);
canvas.addEventListener("click", onCanvasClick);
joystick.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  joystickPointerId = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  moveJoystick(event);
});
joystick.addEventListener("pointermove", (event) => {
  if (event.pointerId === joystickPointerId) {
    event.preventDefault();
    moveJoystick(event);
  }
});
const releaseJoystick = (event) => {
  if (event.pointerId === joystickPointerId) {
    clearJoystick();
  }
};
joystick.addEventListener("pointerup", releaseJoystick);
joystick.addEventListener("pointercancel", releaseJoystick);
joystick.addEventListener("lostpointercapture", releaseJoystick);
document.querySelectorAll(".touch-controls [data-key]").forEach((button) => {
  const key = button.dataset.key;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    pressedKeys.add(key);
    button.setPointerCapture(event.pointerId);
  });
  const release = (event) => {
    event.preventDefault();
    pressedKeys.delete(key);
  };
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
});
pauseButton.addEventListener("click", () => {
  if (activeGame && activeGame !== "courier") {
    if (arcade.screen === "playing") {
      arcade.screen = "paused";
      clearMovementInput();
    } else if (arcade.screen === "paused") {
      arcade.screen = "playing";
    }
  } else if (state.screen === "playing") {
    state.screen = "paused";
    clearMovementInput();
  } else if (state.screen === "paused") {
    state.screen = "playing";
    notice = "";
  } else if (state.screen === "saving") {
    state.screen = "paused";
  }
});
saveButton.addEventListener("click", () => {
  if (state.screen === "playing" || state.screen === "paused") {
    state.screen = "saving";
    clearMovementInput();
  }
});
nextLevelButton.addEventListener("click", () => {
  if (state.screen === "won") {
    state.nextLevel();
    clearMovementInput();
  }
});
readSaveSlots();
readLocalScores();
readArcadeBest();
readArcadeLeaderboards();
resizeGameCanvas();
requestAnimationFrame(frame);

document.querySelectorAll("[data-game]").forEach((button) => {
  button.addEventListener("click", () => selectGame(button.dataset.game));
});
document.querySelector("#back-to-hub").addEventListener("click", returnToHub);
arcadeLeaderboardButton.addEventListener("click", toggleArcadeLeaderboard);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("De offlinecache kon niet worden gestart.", error);
    });
  });
}
