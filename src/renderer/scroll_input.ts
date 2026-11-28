/** Avoid treating scroll drags/scrollbar clicks as story advance. No scenario state here. */
export class ScrollInputGuard {
  private pointer: { id: number; x: number; y: number; moved: boolean } | null = null;
  private blockedUntil = -Infinity;

  constructor(private readonly now: () => number = () => performance.now()) {}

  begin(id: number, x: number, y: number, onScrollbar = false): void {
    this.pointer = { id, x, y, moved: onScrollbar };
  }

  move(id: number, x: number, y: number): void {
    if (this.pointer?.id !== id) return;
    if (Math.hypot(x - this.pointer.x, y - this.pointer.y) > 8) this.pointer.moved = true;
  }

  end(id: number): void {
    if (this.pointer?.id !== id) return;
    if (this.pointer.moved) this.scrolled();
    this.pointer = null;
  }

  cancel(): void {
    if (this.pointer?.moved) this.scrolled();
    this.pointer = null;
  }

  scrolled(): void {
    this.blockedUntil = this.now() + 350;
    if (this.pointer) this.pointer.moved = true;
  }

  allowsClick(): boolean {
    return !this.pointer?.moved && this.now() > this.blockedUntil;
  }
}
