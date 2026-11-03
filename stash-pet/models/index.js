// stash-pet/models/index.js
//
// Stash Bot's new models: the contract in docs/design/stash-bot-animation-plan-2026-11-03.md,
// section 11.2. Every builder returns a THREE.Group in the scene's units (floor y = 0, the bot
// at the origin facing +z). Hand props have their origin at the grip point and set
// userData.grip; floor props have their origin at their base. Animated parts are named
// children; state is set through userData functions that are safe to call every frame.
// No words or numbers on any model. Check page: stash-pet/models-check.html.
//
// Besides the contract's builders, a few placement hints are exported (all optional):
// CHEST_PANEL_AT (body space), WALL_SOCKET_AT, SHELF_AT, SPACESHIP_AT, RACK_AT (scene space).
import * as THREE from 'three';

export { buildBatteryRack, buildSpareBattery, buildChestPanel, buildWallSocket, buildPowerCable, BATTERY, RACK, CHEST_PANEL, CHEST_PANEL_AT, WALL_SOCKET_AT } from './care.js';
export { buildPaperPlane, buildBall, buildBottleCap, buildGoalJar, buildStamp, buildBillSheet, buildPartyPopper, buildConfetti, BALL_RADIUS, JAR } from './props.js';
export { buildShelf, buildSpaceship, SHELF, SHELF_AT, SPACESHIP, SPACESHIP_AT } from './glb.js';

export const RACK_AT = new THREE.Vector3(1.05, 0, -0.3);
