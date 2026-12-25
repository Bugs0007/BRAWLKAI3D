// The time between two pictures. A browser reports it with small errors (16.1, 17.4, 16.4 ms ...), although the screen shows its
// pictures in an even beat. Motion that follows the errors trembles. This clock follows the beat and lets the error go slowly.
export class Beat {
  private readonly last: number[] = []
  private owed = 0

  /** ms: what the browser says. Returns seconds for the motion. */
  next(ms: number): number {
    const l = this.last
    l.push(ms)
    if (l.length > 11) l.shift()
    const m = [...l].sort((a, b) => a - b)[l.length >> 1]!
    // a real stall, a new beat, or no beat at all: the plain truth
    if (l.length < 5 || m > 45 || Math.abs(ms - m) > m * 0.45) {
      this.owed = 0
      return Math.min(0.25, ms / 1000)
    }
    this.owed += ms - m
    const pay = Math.max(-m * 0.06, Math.min(m * 0.06, this.owed * 0.1))
    this.owed -= pay
    return (m + pay) / 1000
  }
}
