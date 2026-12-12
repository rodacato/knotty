import { z } from 'zod'
import { EdgeProfileId } from '../materials/edgeProfiles'
import { FinishId } from '../materials/finishes'
import { DesignKind, KindSource, MattressSize } from './kind'

// Axes: X = width, Y = height, Z = depth (back → front); origin at the bottom-left-back corner; everything in mm.
// Optional fields are `nullable`, so the same schema works as the models' strict output. Field names are what the expert reads and what is saved; descriptions stay in Spanish until the prompts move to English.

export const AXES = ['x', 'y', 'z'] as const
export const Axis = z.enum(AXES)
export type Axis = z.infer<typeof Axis>

export const FaceRef = z
  .string()
  .regex(/^[a-z0-9-]+\.[xyz][01]$/, 'Formato "<pieza>.<eje><0|1>", por ejemplo "side-left.x1" o "furniture.y0"')
  .describe('A face: 0 = the smaller, 1 = the larger. "furniture" is the outside faces of the furniture')
export type FaceRef = z.infer<typeof FaceRef>

export const Position = z.discriminatedUnion('type', [
  z.object({ type: z.literal('mm'), mm: z.number() }).describe('Absolute position from the origin of the furniture'),
  z.object({ type: z.literal('ref'), ref: FaceRef, offset: z.number() }).describe('A face of another piece or of the furniture, plus an offset'),
  z
    .object({ type: z.literal('between'), a: FaceRef, b: FaceRef, t: z.number().min(0).max(1), offset: z.number() })
    .describe('Proportional between two faces: a + t·(b − a) + offset. A centered divider uses t = 0.5'),
])
export type Position = z.infer<typeof Position>

export const Extent = z
  .object({ from: Position.nullable(), to: Position.nullable(), length: z.number().positive().nullable() })
  .describe('On the axes of the face, two of the three are set; on the normal axis only from or only to, because the length is the thickness')
export type Extent = z.infer<typeof Extent>

const ROLES = [
  'side', 'bottom', 'top', 'shelf', 'divider', 'back', 'kick', 'apron',
  'door', 'drawer-front', 'drawer-side', 'drawer-bottom', 'brace', 'other',
] as const
export const Role = z.enum(ROLES)

/** Pieces made by the drawer macro: they bring their own joints and clearances. */
export const isDrawerPart = (p: { role: string }) => p.role.startsWith('drawer-')
export type Role = z.infer<typeof Role>

export const Grain = z.enum(['length', 'width', 'any']).describe('Grain direction relative to the long side of the face')
export const Load = z.enum(['none', 'light', 'medium', 'heavy']).describe('heavy = books')
export type Load = z.infer<typeof Load>
export const Edge = z.enum(['front', 'back', 'left', 'right', 'top', 'bottom'])
export type Edge = z.infer<typeof Edge>
export const PieceConfidence = z.enum(['high', 'medium', 'low'])

export const PieceId = z
  .string()
  .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
  .refine((id) => id !== 'furniture', '"furniture" está reservado')

/** A stretch of one axis of a piece, measured from its start, its end or its middle, so it follows the piece when it is resized. */
export const Span = z.object({ from: z.enum(['start', 'end', 'center']), offset: z.number(), length: z.number().positive() })
export type Span = z.infer<typeof Span>

/** A box taken out of a piece, drawn as a void: it changes neither the cut list, the purchase nor the checks. Knotty's data, not the expert's. */
export const Cut = z.object({ x: Span, y: Span, z: Span })
export type Cut = z.infer<typeof Cut>

const SlantEnd = z.enum(['start', 'end'])
/** How far a slant runs along an edge from its corner: so many mm, or the whole edge less what is left straight at the other end, so it follows the piece. */
const SlantLeg = z.union([z.object({ from: SlantEnd, length: z.number().positive() }), z.object({ from: SlantEnd, leave: z.number().nonnegative() })])
export type SlantLeg = z.infer<typeof SlantLeg>
/**
 * A corner of a piece's face sawn off straight: a triangle with a leg along each of the face's two axes, from the corner at those ends.
 * Null on the thickness axis. Drawn only, like a cut: the piece is still the whole board to buy. Knotty's data, not the expert's.
 */
export const Slant = z.object({ x: SlantLeg.nullable(), y: SlantLeg.nullable(), z: SlantLeg.nullable() })
export type Slant = z.infer<typeof Slant>
/** A corner of a piece's face rounded to a radius, at those ends of the face's two axes; null on the thickness axis. Drawn only, like a slant. Knotty's data, not the expert's. */
export const Round = z.object({ x: SlantEnd.nullable(), y: SlantEnd.nullable(), z: SlantEnd.nullable(), radius: z.number().positive() })
export type Round = z.infer<typeof Round>
/** A round hole through a piece: its center on the face's two axes, in mm from the start of each; null on the thickness axis. Drawn only, like a cut. Knotty's data, not the expert's. */
export const Hole = z.object({ x: z.number().nullable(), y: z.number().nullable(), z: z.number().nullable(), diameter: z.number().positive() })
export type Hole = z.infer<typeof Hole>

export const Piece = z.object({
  id: PieceId,
  name: z.string().min(1),
  role: Role,
  material: z.string().describe('Material catalog id, for example "T18"'),
  normal: Axis.describe('Thickness axis'),
  x: Extent,
  y: Extent,
  z: Extent,
  grain: Grain,
  load: Load,
  support: z.enum(['fixed', 'movable']),
  edges: z.array(Edge).describe('Edges with edge banding'),
  group: z.string().nullable(),
  confidence: PieceConfidence,
  cuts: z.array(Cut).optional(),
  slants: z.array(Slant).optional(),
  rounds: z.array(Round).optional(),
  holes: z.array(Hole).optional(),
})
export type Piece = z.infer<typeof Piece>

const JOINT_TYPES = [
  'butt-screw', 'pocket-screw', 'dowel', 'plugged-dowel', 'cam-lock', 'connector-bolt', 'dado', 'rabbet', 'bracket',
  'glue-nail', 'shelf-pin', 'cup-hinge', 'lid-hinge', 'drawer-slide', 'finger',
] as const
/** How the doors and drawer fronts are opened: nothing, a notch in the edge, or a handle bought for each. */
const PULLS = ['none', 'notch', 'handle'] as const
export const Pulls = z.enum(PULLS)
export type Pulls = z.infer<typeof Pulls>

export const JointType = z.enum(JOINT_TYPES)
export type JointType = z.infer<typeof JointType>

export const Joint = z.object({
  id: z.string().min(1),
  a: PieceId.describe('The piece being fastened; in butt-screw, the screw goes through it'),
  b: PieceId.describe('The piece that receives; in butt-screw, the screw goes into its edge'),
  type: JointType,
  glue: z.boolean(),
  depth: z.number().nonnegative().nullable().describe('Dado or rabbet: how many mm a goes into b'),
  // A count of 0 is a piece that only rests there: said outright, or the joint would be inferred from the contact with its usual screws.
  hardware: z.array(z.object({ hardwareId: z.string(), count: z.number().int().nonnegative().nullable() })),
})
export type Joint = z.infer<typeof Joint>

/** The profile the person chose for one edge of one piece; an edge without one is left straight. */
export const EdgeProfileChoice = z.object({ piece: PieceId, edge: Edge, profile: EdgeProfileId })
export type EdgeProfileChoice = z.infer<typeof EdgeProfileChoice>

/** A closet rod, under the board `under`, from the right face of the upright `from` to the next upright. It joins nothing, so it is not a joint. Knotty's data, not the expert's. */
export const Rod = z.object({ id: z.string().min(1), under: PieceId, from: PieceId })
export type Rod = z.infer<typeof Rod>

/** What the wall an anchored piece goes on is made of; `unknown` is not said. */
export const WALLS = ['concrete', 'brick', 'block', 'drywall', 'unknown'] as const
export const Wall = z.enum(WALLS)
export type Wall = z.infer<typeof Wall>
export const wallOf = (design: { wall?: Wall }): Wall => design.wall ?? 'unknown'

export const Dimensions = z.object({ width: z.number().positive(), height: z.number().positive(), depth: z.number().positive() })
export type Dimensions = z.infer<typeof Dimensions>

export const Design = z.object({
  schema: z.literal(1),
  name: z.string(),
  dimensions: Dimensions,
  wallAnchored: z.boolean(),
  pieces: z.array(Piece),
  joints: z.array(Joint),
  notes: z.string().max(1200).describe('What was seen in the photos and does not fit in the model, in Spanish'),
  /** What the furniture is, when known: set by the module that built it, not guessed from the name. Knotty's data, not the expert's: its schemas leave it out. */
  kind: DesignKind.optional(),
  /** Who said what it is; absent with a kind is the module or example that built it. */
  kindSource: KindSource.optional(),
  /** How the fronts are opened, from the plan; absent is none. Knotty's data, not the expert's: its schemas leave it out. */
  pulls: Pulls.optional(),
  /** Fronts opened otherwise than `pulls`, by their id: a cell that chose its own. Knotty's data, like `pulls`. */
  pullsOf: z.record(z.string(), Pulls).optional(),
  /** A bed's mattress, from its plan. */
  mattress: MattressSize.optional(),
  /** The finish the person chose in Materiales; absent is none. The person's, not the expert's: its schemas leave it out. */
  finish: FinishId.optional(),
  /** The wall the person said in Materiales it is anchored to; absent is not said. The person's, like the finish. */
  wall: Wall.optional(),
  /** Edge profiles the person chose in the piece sheet; absent is none. The person's, like the finish. */
  edgeProfiles: z.array(EdgeProfileChoice).optional(),
  /** Rods to hang clothes from, from the plan; absent is none. */
  rods: z.array(Rod).optional(),
})
export type Design = z.infer<typeof Design>

export const DIMENSION_OF_AXIS: Record<Axis, keyof Dimensions> = { x: 'width', y: 'height', z: 'depth' }
/** Each dimension as the person names it, for messages. */
export const DIMENSION_LABEL: Record<keyof Dimensions, string> = { width: 'ancho', height: 'alto', depth: 'fondo' }

/** Overall dimensions follow the catalog and the space form. Cut lists use their own length and width. */
export const overallSize = ({ width, depth, height }: Dimensions) => `${width} × ${depth} × ${height} mm`
