// The reward shelf, as a list of coloured squares in stage units (390 × 844).
export type Px = [number, number, number, number, string]; // x, y, w, h, colour

// The reward shelf beside the window: a book for every hour listened (up to 20), then a gold block for every further
// ten hours (up to 4). Always there; it simply fills up.
export function shelfPixels(total: number): Px[] {
  const p: Px[] = [];
  const books = Math.min(20, Math.floor(total));
  const colors = ['#B0404A', '#4A72B0', '#5A9A5A', '#D09A40', '#7A5AAA', '#C87A9A'];
  if (books < 1) return p;
  for (const y of [404, 440]) p.push([343, y, 45, 5, '#8A5A34']);
  for (let i = 0; i < books; i++) {
    const h = 18 + ((i * 7) % 5) * 2;
    const y = i < 10 ? 404 : 440;
    p.push([344 + (i % 10) * 4.3, y - h, 3.6, h, colors[(i * 5) % 6]]);
  }
  for (let i = 0; i < Math.min(4, Math.floor((total - 20) / 10)); i++) p.push([345 + i * 11, 370, 8, 8, '#FFCB3D']);
  return p;
}
