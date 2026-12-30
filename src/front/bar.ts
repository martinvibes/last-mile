/** Should the menu bar be out of the way? It leaves on the way down, so it never covers a heading, and returns on the way up. */
export const barAway = (away: boolean, from: number, to: number): boolean => (to < 160 ? false : Math.abs(to - from) < 6 ? away : to > from);

export function bar(header: HTMLElement) {
  let away = false, from = scrollY;
  addEventListener('scroll', () => {
    const next = barAway(away, from, scrollY);
    if (scrollY < 160 || Math.abs(scrollY - from) >= 6) from = scrollY;
    if (next !== away && !(next && header.querySelector(':focus-visible'))) header.classList.toggle('away', away = next);
  }, { passive: true });
  header.addEventListener('focusin', () => header.classList.toggle('away', away = false)); // someone using the keyboard sees where they are
}
