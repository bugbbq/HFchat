/** The middle of a grid square such as EM73 as [latitude, longitude], or null. */
export function gridAt(grid) {
  const g = /^([A-R])([A-R])(\d)(\d)/i.exec(grid ?? '')?.slice(1); if (!g) return null;
  const n = c => c.toUpperCase().charCodeAt(0) - 65; return [n(g[1]) * 10 + Number(g[3]) - 90 + .5, n(g[0]) * 20 + Number(g[2]) * 2 - 180 + 1];
}
/** Is the sun up? By the grid square if there is one, or else by the computer's clock, from 6 to 18. Good to a few minutes. */
export function isDay(grid, t = new Date()) {
  const at = gridAt(grid); if (!at) return t.getHours() >= 6 && t.getHours() < 18;
  const rad = Math.PI / 180, d = t / 86400000 - 10957.5, mean = (357.529 + .98560028 * d) * rad, long = (280.459 + .98564736 * d + 1.915 * Math.sin(mean) + .02 * Math.sin(2 * mean)) * rad, tilt = 23.439 * rad;
  const up = Math.asin(Math.sin(tilt) * Math.sin(long)), across = Math.atan2(Math.cos(tilt) * Math.sin(long), Math.cos(long)), turn = ((280.46061837 + 360.98564737 * d + at[1]) * rad) - across;
  return Math.asin(Math.sin(at[0] * rad) * Math.sin(up) + Math.cos(at[0] * rad) * Math.cos(up) * Math.cos(turn)) > -.0145;
}
