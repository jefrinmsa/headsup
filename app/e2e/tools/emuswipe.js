// Fast swipe through the emulator console: node emuswipe.js x0 y0 x1 y1 [ms]
const net = require('net'),
  fs = require('fs'),
  os = require('os'),
  path = require('path')
const [x0, y0, x1, y1, ms = 150] = process.argv.slice(2).map(Number)
const token = fs.readFileSync(path.join(os.homedir(), '.emulator_console_auth_token'), 'utf8').trim()
const sock = net.connect(5554, '127.0.0.1')
const sleep = (t) => new Promise((r) => setTimeout(r, t))
sock.once('data', async () => {
  sock.write(`auth ${token}\n`)
  await sleep(100)
  const steps = 8
  sock.write(`event mouse ${x0} ${y0} 0 1\n`)
  for (let i = 1; i <= steps; i++) {
    await sleep(ms / steps)
    sock.write(
      `event mouse ${Math.round(x0 + ((x1 - x0) * i) / steps)} ${Math.round(y0 + ((y1 - y0) * i) / steps)} 0 1\n`,
    )
  }
  sock.write(`event mouse ${x1} ${y1} 0 0\n`)
  await sleep(100)
  sock.end('quit\n')
})
