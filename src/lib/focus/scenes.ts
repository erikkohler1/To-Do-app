/** The 8 focus backgrounds (the artwork itself is in src/components/scenes). */
export const SCENES = [
  { id: 'mountains', name: 'Misty mountains at sunrise' },
  { id: 'lake', name: 'Lake with pines at dusk' },
  { id: 'ocean', name: 'Ocean sunset' },
  { id: 'city', name: 'City skyline at twilight' },
  { id: 'forest', name: 'Forest in morning light' },
  { id: 'desert', name: 'Desert dunes at golden hour' },
  { id: 'peaks', name: 'Snowy peaks under stars' },
  { id: 'hills', name: 'Rolling green hills' },
] as const

export type SceneId = (typeof SCENES)[number]['id']

export function isSceneId(value: unknown): value is SceneId {
  return SCENES.some((s) => s.id === value)
}
