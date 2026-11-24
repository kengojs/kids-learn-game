/* The 地宫 looks by floor (GDD §5.8): no Phaser here, so tests can read it. dungeonbg.ts draws them. */
/** floors per look */
export const THEME_FLOORS = 50;
export interface DungeonTheme { name: string; wall: number; floor: number; glow: number; cloth: number; flame: number }
export const DUNGEON_THEMES: DungeonTheme[] = [
  { name: '砂岩古道', wall: 0xf0d2a4, floor: 0xdcbc8c, glow: 0xffe08a, cloth: 0xd9534f, flame: 0xffb347 },
  { name: '青苔洞窟', wall: 0xb4d4a2, floor: 0xa2c090, glow: 0x9dff8a, cloth: 0x3f8f5a, flame: 0xffc95a },
  { name: '冰晶迷宫', wall: 0xc4e0f6, floor: 0xaccced, glow: 0x8ae8ff, cloth: 0x3a6fb0, flame: 0x9ae6ff },
  { name: '熔岩深渊', wall: 0xd49884, floor: 0xbb7a66, glow: 0xff8a3a, cloth: 0x8a2a2a, flame: 0xff7a2a },
  { name: '紫晶秘殿', wall: 0xcdb6ea, floor: 0xb19ad2, glow: 0xd08aff, cloth: 0x6a3aa0, flame: 0xe0a0ff },
  { name: '黄金王座', wall: 0xf6e2a2, floor: 0xe6cc84, glow: 0xfff0a0, cloth: 0xc0392b, flame: 0xffd257 },
];
/** the look of a floor */
export const dungeonTheme = (floor: number) => DUNGEON_THEMES[Math.floor((Math.max(1, floor) - 1) / THEME_FLOORS) % DUNGEON_THEMES.length];
/** how much darker the floor is (0..0.35): each full round of themes is a little darker */
export const dungeonGloom = (floor: number) => Math.min(0.35, 0.08 + 0.06 * Math.floor((Math.max(1, floor) - 1) / (THEME_FLOORS * DUNGEON_THEMES.length)));

