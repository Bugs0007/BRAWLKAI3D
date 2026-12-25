// The element of a fighter as the eye and the ear see it. The sim knows four elements that change the Shift move (fire, water, earth, air).
// VOLT and UMBRA have an element of their own too, but their Shift is a step that needs no element: `f.element` is 'none' for them.
const OWN: Record<string, string> = { volt: 'lightning', umbra: 'shadow' }
export const elemOf = (f: { hero: string; element: string }): string => (f.element !== 'none' ? f.element : OWN[f.hero] ?? 'none')
export const elemOfHero = (hero: string): string | undefined => OWN[hero]
