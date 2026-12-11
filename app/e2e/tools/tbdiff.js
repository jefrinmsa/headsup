// TalkBack focus finder: node tbdiff.js <baseline.png (TalkBack off)> <dir of stepNN.png>
// Prints the bounding box of pixels that changed from the baseline, i.e. the TalkBack focus outline.
const fs = require('fs'),
  path = require('path')
const { PNG } = require('pngjs')
const [base, dir] = process.argv.slice(2)
const b = PNG.sync.read(fs.readFileSync(base))
for (const f of fs
  .readdirSync(dir)
  .filter((x) => /^step\d+\.png$/.test(x))
  .sort()) {
  const s = PNG.sync.read(fs.readFileSync(path.join(dir, f)))
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1,
    y1 = -1,
    n = 0
  for (let y = 140; y < s.height - 100; y++)
    for (let x = 0; x < s.width; x++) {
      const i = (y * s.width + x) * 4
      const d =
        Math.abs(s.data[i] - b.data[i]) +
        Math.abs(s.data[i + 1] - b.data[i + 1]) +
        Math.abs(s.data[i + 2] - b.data[i + 2])
      if (d > 90) {
        n++
        if (x < x0) x0 = x
        if (y < y0) y0 = y
        if (x > x1) x1 = x
        if (y > y1) y1 = y
      }
    }
  console.log(f, n ? `[${x0},${y0}][${x1},${y1}] px=${n}` : 'no change')
}
