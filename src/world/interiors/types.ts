import type { P2, Rect } from './geo'; import type { Frame, Win } from './lc';
/** functional part of a room (open kitchen, dining corner, waiting area …), building frame */
export interface Zone { type: string; r: Rect }
/** straight wall face seen from a room (room on the left when walking a → b). wall ≥ 0: interior wall index; < 0: exterior wall -1-i. s0/s1 = position along that wall at a / b */
export interface Face { wall: number; a: P2; b: P2; s0: number; s1: number }
export interface Room { id: number; type: string; unit: number; parent: number; area: number; bb: Rect; /** disjoint rectangles covering the walkable area (may stick out of a slanted façade) */ clear: Rect[]; h: number; zones: Zone[]; wins: Win[]; doors: number[]; faces: Face[]; core: number; tag?: any }
/** ax 0: wall on the line u = pos running along v; ax 1: on v = pos running along u. a = room on the low side, b = high side (-1 = solid) */
export interface IWall { i: number; ax: 0 | 1; pos: number; from: number; to: number; t: number; a: number; b: number; kind: 'part' | 'party' | 'core' | 'glass' | 'low' }
export type DoorKind = 'swing' | 'double' | 'slide' | 'glass' | 'glass2' | 'open' | 'arch' | 'elevator' | 'fire' | 'roll' | 'shutter' | 'entry' | 'steel' | 'saloon' | 'curtain' | 'balcony' | 'auto';
/** c = centre along the wall, hinge = side of the opening (-1 low, 1 high), into = side the leaf swings to (-1 low, 1 high) */
export interface Door { id: number; wall: number; ax: 0 | 1; pos: number; c: number; w: number; h: number; t: number; kind: DoorKind; a: number; b: number; hinge: 1 | -1; into: 1 | -1; /** façade opening */ win?: Win; role: 'main' | 'unit' | 'inner' | 'wet' | 'core' | 'shop' | 'service' | 'garage' | 'balcony'; number?: string; /** start angle share 0..1 */ open: number }
export interface Unit { id: number; kind: 'flat' | 'house' | 'office' | 'shop' | 'hotel' | 'common' | 'public' | 'service' | 'parking'; use: string; number: string; rooms: number[]; entry: number; area: number; seed: number; style: string; beds: number; shop?: number }
export interface Layout { bldg: string; level: number; kind: string; use: string; f: Frame; y: number; h: number; slab: number; clear: number; D: { pts: P2[]; tag: number[] }; rooms: Room[]; walls: IWall[]; doors: Door[]; units: Unit[]; notes: string[]; seed: number; wins: Win[]; low: boolean; high: boolean }
