// small questions about map tiles, used all over
import { Tile } from './micro/Tile.js';
export const isWater = (v) => v >= Tile.WATER_LOW && v <= Tile.WATER_HIGH;
/** water, or something standing over water */
export const isWet = (v) => isWater(v) || v === Tile.HPOWER || v === Tile.VPOWER || v === Tile.HRAIL || v === Tile.VRAIL || isBridge(v);
export const isBridge = (v) => { if (v < Tile.ROADBASE || v > Tile.LASTROAD) return false; const n = v >= 80 ? (v & 15) + 64 : v; return n === Tile.HBRIDGE || n === Tile.VBRIDGE; };
export const canClear = (v) => (v >= Tile.TREEBASE && v <= Tile.LASTRUBBLE) && !(v >= 40 && v <= 43);
/** nothing here but grass, trees or rubble */
export const isOpen = (v) => v === Tile.DIRT || canClear(v);
