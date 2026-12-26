// Who did which damage with what. Only the survey tools and the tests listen (tools/attack-survey.survey.ts). Not part of the state.
/** 0..8 = the skill slots (abilities/engine.ts), then the rest */
export const FROM = { fist: 10, grab: 11, smash: 12, boom: 13, world: 14, rush: 15, bolt: 16 } as const
export const tally: { on: ((by: number, to: number, from: number, dmg: number) => void) | null; from: number } = { on: null, from: -1 }
