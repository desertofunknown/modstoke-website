// A term's seal: how far each of the eight fields has come, drawn the way banknotes are engraved. The
// dashed circle is the country as it was found; the curve lies outside it where things got better and
// inside where they got worse. Fields that pull against each other lie opposite. Every notch on the
// edge is a year in office. Only numbers go in, so the markup is safe to put on a page.
//
// The build uses this for the seals it draws itself, and puts it in front of assembly.js.
export function sealShapes(values, { years = 0, fine = false } = {}) {
  const TURN = Math.PI * 2, FOUND = 56;
  const radii = values.map(value => 18 + 0.76 * Math.min(100, Math.max(0, value == null ? 50 : Number(value) || 0)));
  const points = fine ? 288 : 72;
  const rim = angle => {
    const at = angle / TURN * radii.length, from = Math.floor(at), part = (1 - Math.cos(Math.PI * (at - from))) / 2;
    return radii[from % radii.length] * (1 - part) + radii[(from + 1) % radii.length] * part;
  };
  const line = (radius, back) => {
    let path = '';
    for (let n = 0; n < points; n++) {
      const angle = TURN * (back ? (points - n) % points : n) / points;
      const r = radius(angle);
      path += `${n ? 'L' : 'M'}${(r * Math.sin(angle)).toFixed(1)} ${(-r * Math.cos(angle)).toFixed(1)}`;
    }
    return path + 'Z';
  };
  const found = line(() => FOUND, true);
  let shapes = `<path class="seal-better" d="${line(angle => Math.max(FOUND, rim(angle)))}${found}"/><path class="seal-worse" d="${line(angle => Math.min(FOUND, rim(angle)))}${found}"/>`;
  // Lines that run from the middle to the rim, each woven through its neighbours.
  const lines = fine ? 14 : 3;
  let weave = '';
  for (let n = 1; n < lines; n++) {
    const part = n / lines, sway = fine ? 3.4 * part : 0, side = n % 2 ? 1 : -1;
    weave += line(angle => 10 + (rim(angle) - 10) * part + side * sway * Math.sin(angle * 24));
  }
  shapes += `<path class="seal-weave" d="${weave}"/><path class="seal-rim" d="${line(rim)}"/><circle class="seal-found" r="${FOUND}"/>`;
  if (fine) shapes += '<circle class="seal-heart" r="5"/>';
  let notches = '';
  for (let n = 0; n < Math.min(years, 60); n++) {
    const angle = TURN * n / Math.max(Math.min(years, 60), 12);
    notches += `M${(97 * Math.sin(angle)).toFixed(1)} ${(-97 * Math.cos(angle)).toFixed(1)}L${(102 * Math.sin(angle)).toFixed(1)} ${(-102 * Math.cos(angle)).toFixed(1)}`;
  }
  return shapes + (notches && `<path class="seal-years" d="${notches}"/>`);
}
