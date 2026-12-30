import data from './story/campaign.json'

export type Speech = { speaker: string; text: string; clip?: string; barrio?:string }
export type Beat = {
  x: number
  z: number
  name: string
  objective: string
  kind: 'foot' | 'drive' | 'use' | 'stop' | 'reach' | 'board'
  radius?: number
  use?: string
  actor?: number | 'cat' | 'dog'
  elevation?: number
  prop?: string
  lines?: Speech[]
  choice?: { title: string; save: string; justice: string }
}
export type Chapter = { title: string; brief: string; reward: number; steps: Beat[] }

type Pair = string[]
type Scene = {
  title: Pair
  brief: Pair
  reward: number
  steps: Array<Pick<Beat, 'x' | 'z' | 'kind' | 'radius' | 'actor' | 'prop'> & {
    name: Pair
    objective: Pair
    use?: Pair
    lines?: { speaker: string; text: Pair; clip: string }[]
    choice?: { title: Pair; save: Pair; justice: Pair }
  }>
}

// Generated from the original script by tools/mobile/story/bake.mjs. Only
// dialogue IDs and subtitles ship in the bundle. Audio is fetched on cue.
const book = data as { chapters: Scene[]; justice: Record<number, Scene> }

export function chapters(es: boolean, justice = false): Chapter[] {
  const lang = es ? 0 : 1
  return book.chapters.map((normal, index) => {
    const scene = (justice && book.justice[index]) || normal
    return {
      title: scene.title[lang],
      brief: scene.brief[lang],
      reward: scene.reward,
      steps: scene.steps.map(({ name, objective, use, lines, choice, ...position }) => ({
        ...position,
        name: name[lang],
        objective: objective[lang],
        use: use?.[lang],
        lines: lines?.map(({ speaker, text, clip }) => ({
          speaker, text: text[lang], clip: 'mobile/story/' + clip + '.mp3',
        })),
        choice: choice && {
          title: choice.title[lang], save: choice.save[lang], justice: choice.justice[lang],
        },
      })),
    }
  })
}
