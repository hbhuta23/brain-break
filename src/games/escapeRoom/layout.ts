/**
 * Room layouts. A room is data: four walls, the objects on each wall, and
 * which lock, note or item each object holds. The questions behind the
 * locks come from the scheduler (`pickRoomPlan`), so the same room plays
 * differently every time it comes back.
 *
 * Coordinates are in a 1000 × 600 wall; the floor starts at y = 470.
 */
import type { RoomTheme } from '../../content/schema';
import type { LockSlot } from '../../engine/scheduler';

export type ItemIcon = 'key-small' | 'key-gold' | 'key-silver' | 'handle' | 'token' | 'keycard' | 'fuse' | 'gear' | 'crowbar' | 'lever';

export interface Item {
  id: string;
  name: string;
  icon: ItemIcon;
}

export type ObjectRole =
  | { kind: 'lock'; slot: Exclude<LockSlot, 'door'> }
  | { kind: 'door' }
  /** Notes hold the source passage for one lock's question. */
  | { kind: 'note'; forSlot: LockSlot }
  | { kind: 'decor'; text: string };

export interface RoomObject {
  id: string;
  /** Art id, drawn by `ObjectArt`. */
  art: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  role: ObjectRole;
  /** An item from another lock is needed before this one can be tried. */
  needs?: Exclude<LockSlot, 'door'>;
}

export interface Wall {
  name: string;
  objects: RoomObject[];
}

export interface ThemeLayout {
  /** Shown before the room starts. */
  intro: string;
  /** What the door says when it's still locked. */
  doorLocked: string;
  walls: [Wall, Wall, Wall, Wall];
  /** What each lock gives you when it opens. */
  rewards: Record<Exclude<LockSlot, 'door'>, Item>;
  /** Text when a needed item is used on its object. */
  useText: string;
}

const ARCHIVE: ThemeLayout = {
  intro: 'You dozed off in the university archive. The lights are low, the door is locked, and the notes you came to study are scattered around the room.',
  doorLocked: 'The door has a lock for a gold key, a lock for a silver key, and no handle at all.',
  useText: 'The small brass key fits the cabinet lock.',
  rewards: {
    code: { id: 'key-small', name: 'Small brass key', icon: 'key-small' },
    'scenario-a': { id: 'key-gold', name: 'Gold key', icon: 'key-gold' },
    'scenario-b': { id: 'handle', name: 'Door handle', icon: 'handle' },
    order: { id: 'key-silver', name: 'Silver key', icon: 'key-silver' },
  },
  walls: [
    {
      name: 'the door wall',
      objects: [
        { id: 'poster', art: 'poster-curve', label: 'Poster', x: 120, y: 120, w: 170, h: 220, role: { kind: 'note', forSlot: 'scenario-a' } },
        { id: 'clock', art: 'clock', label: 'Clock', x: 360, y: 90, w: 90, h: 90, role: { kind: 'decor', text: "The clock stopped at 3:00. Somebody's been here a while." } },
        { id: 'door', art: 'door', label: 'Door', x: 560, y: 110, w: 220, h: 360, role: { kind: 'door' } },
        { id: 'plant', art: 'plant', label: 'Plant', x: 820, y: 330, w: 110, h: 150, role: { kind: 'decor', text: 'A very thirsty fern. Nothing hidden in the pot.' } },
      ],
    },
    {
      name: 'the desk',
      objects: [
        { id: 'window', art: 'window', label: 'Window', x: 90, y: 90, w: 220, h: 200, role: { kind: 'decor', text: 'Rain on the glass. The window is painted shut.' } },
        { id: 'desk', art: 'desk', label: 'Desk drawer', x: 360, y: 290, w: 420, h: 190, role: { kind: 'lock', slot: 'code' } },
        { id: 'book', art: 'book', label: 'Open notebook', x: 420, y: 250, w: 130, h: 50, role: { kind: 'note', forSlot: 'scenario-b' } },
        { id: 'lamp', art: 'lamp', label: 'Lamp', x: 640, y: 160, w: 100, h: 140, role: { kind: 'decor', text: 'A green banker’s lamp. It flickers but stays on.' } },
      ],
    },
    {
      name: 'the bookshelf',
      objects: [
        { id: 'shelf', art: 'bookshelf', label: 'Bookshelf', x: 90, y: 70, w: 330, h: 400, role: { kind: 'note', forSlot: 'code' } },
        { id: 'safe', art: 'safe', label: 'Wall safe', x: 540, y: 150, w: 220, h: 200, role: { kind: 'lock', slot: 'scenario-a' } },
        { id: 'rug', art: 'rug', label: 'Rug', x: 480, y: 500, w: 360, h: 70, role: { kind: 'decor', text: 'You check under the rug. Just dust.' } },
      ],
    },
    {
      name: 'the filing cabinets',
      objects: [
        { id: 'cabinet', art: 'cabinet', label: 'Filing cabinet', x: 90, y: 170, w: 190, h: 300, role: { kind: 'lock', slot: 'scenario-b' }, needs: 'code' },
        { id: 'cork', art: 'corkboard', label: 'Corkboard', x: 340, y: 100, w: 230, h: 170, role: { kind: 'note', forSlot: 'order' } },
        { id: 'catalog', art: 'catalog', label: 'Card catalog', x: 640, y: 250, w: 260, h: 220, role: { kind: 'lock', slot: 'order' } },
      ],
    },
  ],
};

const ARCADE: ThemeLayout = {
  intro: 'The arcade closed while you were on your last life. The shutters are down, and the only way out is the staff door at the back.',
  doorLocked: 'The staff door has a keycard reader, a fuse slot with no fuse, and a star-shaped keyhole.',
  useText: 'You drop the token into the claw machine. It whirs to life.',
  rewards: {
    code: { id: 'token', name: 'Game token', icon: 'token' },
    'scenario-a': { id: 'key-gold', name: 'Star key', icon: 'key-gold' },
    'scenario-b': { id: 'keycard', name: 'Staff keycard', icon: 'keycard' },
    order: { id: 'fuse', name: 'Fuse', icon: 'fuse' },
  },
  walls: [
    {
      name: 'the staff door',
      objects: [
        { id: 'poster', art: 'poster-arcade', label: 'High-score poster', x: 110, y: 110, w: 170, h: 230, role: { kind: 'note', forSlot: 'order' } },
        { id: 'door', art: 'door-metal', label: 'Staff door', x: 400, y: 110, w: 220, h: 360, role: { kind: 'door' } },
        { id: 'neon', art: 'neon', label: 'Neon sign', x: 680, y: 90, w: 240, h: 110, role: { kind: 'decor', text: "The sign says GAME OVER. Hopefully not for you." } },
        { id: 'bin', art: 'bin', label: 'Bin', x: 760, y: 360, w: 90, h: 110, role: { kind: 'decor', text: 'Ticket stubs and a gum wrapper.' } },
      ],
    },
    {
      name: 'the cabinets',
      objects: [
        { id: 'cab1', art: 'arcade-cabinet', label: 'Arcade cabinet', x: 120, y: 120, w: 200, h: 350, role: { kind: 'lock', slot: 'scenario-a' } },
        { id: 'manual', art: 'manual', label: 'Instruction card', x: 380, y: 200, w: 140, h: 110, role: { kind: 'note', forSlot: 'scenario-b' } },
        { id: 'cab2', art: 'arcade-cabinet-2', label: 'Out-of-order cabinet', x: 600, y: 120, w: 200, h: 350, role: { kind: 'decor', text: 'OUT OF ORDER. The screen is dark.' } },
      ],
    },
    {
      name: 'the prize counter',
      objects: [
        { id: 'claw', art: 'claw', label: 'Claw machine', x: 120, y: 110, w: 230, h: 360, role: { kind: 'lock', slot: 'scenario-b' }, needs: 'code' },
        { id: 'trophies', art: 'trophies', label: 'Trophy shelf', x: 430, y: 120, w: 300, h: 170, role: { kind: 'note', forSlot: 'code' } },
        { id: 'counter', art: 'counter', label: 'Prize counter', x: 400, y: 330, w: 380, h: 140, role: { kind: 'decor', text: 'A sign: "1000 tickets = 1 eraser." Classic.' } },
      ],
    },
    {
      name: 'the vending corner',
      objects: [
        { id: 'vending', art: 'vending', label: 'Token machine', x: 110, y: 110, w: 220, h: 360, role: { kind: 'lock', slot: 'code' } },
        { id: 'flyer', art: 'flyer', label: 'Flyer', x: 400, y: 150, w: 140, h: 180, role: { kind: 'note', forSlot: 'scenario-a' } },
        { id: 'fusebox', art: 'fusebox', label: 'Fuse box', x: 620, y: 140, w: 240, h: 230, role: { kind: 'lock', slot: 'order' } },
      ],
    },
  ],
};

const WORKSHOP: ThemeLayout = {
  intro: "You stayed late in the maker workshop to finish a build. The roller door came down and the exit's lock is a machine you'll have to fix.",
  doorLocked: 'The exit is a machine: an empty gear socket, a missing lever handle, and an empty fuse slot.',
  useText: 'You pry the crate open with the crowbar.',
  rewards: {
    code: { id: 'crowbar', name: 'Crowbar', icon: 'crowbar' },
    'scenario-a': { id: 'gear', name: 'Brass gear', icon: 'gear' },
    'scenario-b': { id: 'lever', name: 'Lever handle', icon: 'lever' },
    order: { id: 'fuse', name: 'Fuse', icon: 'fuse' },
  },
  walls: [
    {
      name: 'the exit',
      objects: [
        { id: 'chalk', art: 'chalkboard', label: 'Chalkboard', x: 80, y: 90, w: 300, h: 210, role: { kind: 'note', forSlot: 'scenario-b' } },
        { id: 'door', art: 'door-machine', label: 'Exit', x: 470, y: 100, w: 260, h: 370, role: { kind: 'door' } },
        { id: 'cone', art: 'cone', label: 'Traffic cone', x: 800, y: 380, w: 80, h: 100, role: { kind: 'decor', text: 'A traffic cone. Every workshop has one.' } },
      ],
    },
    {
      name: 'the workbench',
      objects: [
        { id: 'pegboard', art: 'pegboard', label: 'Pegboard', x: 140, y: 80, w: 360, h: 190, role: { kind: 'note', forSlot: 'order' } },
        { id: 'bench', art: 'workbench', label: 'Workbench', x: 100, y: 300, w: 460, h: 175, role: { kind: 'decor', text: 'Sawdust, a pencil stub, and half a birdhouse.' } },
        { id: 'toolbox', art: 'toolbox', label: 'Toolbox', x: 610, y: 330, w: 200, h: 140, role: { kind: 'lock', slot: 'code' } },
      ],
    },
    {
      name: 'the storage',
      objects: [
        { id: 'scaffold', art: 'scaffold', label: 'Scaffolding', x: 80, y: 60, w: 300, h: 410, role: { kind: 'note', forSlot: 'scenario-a' } },
        { id: 'crate', art: 'crate', label: 'Crate', x: 460, y: 290, w: 220, h: 185, role: { kind: 'lock', slot: 'scenario-b' }, needs: 'code' },
        { id: 'lightbulb', art: 'bulb', label: 'Light', x: 720, y: 40, w: 80, h: 120, role: { kind: 'decor', text: 'One bare bulb. It hums.' } },
      ],
    },
    {
      name: 'the lockers',
      objects: [
        { id: 'locker', art: 'locker', label: 'Locker', x: 100, y: 120, w: 200, h: 350, role: { kind: 'lock', slot: 'scenario-a' } },
        { id: 'blueprint', art: 'blueprint', label: 'Blueprint', x: 350, y: 110, w: 220, h: 160, role: { kind: 'note', forSlot: 'code' } },
        { id: 'panel', art: 'circuit', label: 'Circuit panel', x: 640, y: 130, w: 240, h: 230, role: { kind: 'lock', slot: 'order' } },
      ],
    },
  ],
};

export const LAYOUTS: Record<RoomTheme, ThemeLayout> = { archive: ARCHIVE, arcade: ARCADE, workshop: WORKSHOP };

export const LOCK_NAMES: Record<LockSlot, string> = {
  code: 'Code lock',
  'scenario-a': 'Scenario lock',
  'scenario-b': 'Scenario lock',
  order: 'Ordering lock',
  door: 'Final door',
};

/** Where a lock or note lives, for hint 1 ("look at the poster on the door wall"). */
export function findObject(layout: ThemeLayout, match: (o: RoomObject) => boolean): { wall: number; obj: RoomObject } | null {
  for (let w = 0; w < layout.walls.length; w++) {
    const obj = layout.walls[w].objects.find(match);
    if (obj) return { wall: w, obj };
  }
  return null;
}
