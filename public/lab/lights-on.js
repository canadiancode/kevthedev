/* "Lights On" loader for the Lab pages, matching the home page intro.
   A dark room, a rolling percent counter while the 3D bundle loads, then an overhead lamp flickers on
   and its light floods out to reveal the scene.

   This is a plain external file (not inline, not bundled) so the site's Content-Security-Policy
   ('script-src self') allows it, and so it runs before the big module bundle arrives.
   Include it right after the #loader markup:  <script src="/lab/lights-on.js"></script>

   Page contract:
     window.labLoader.set(v, label)   report progress 0..1 (and a step label); set(1) means ready
     window.labLoader.revealed        Promise that resolves when the lights flood on
     <html class="lab-loading">       while loading (hide the HUD with it)
     <html class="lab-enter">         for ~2.6s after the reveal (animate the HUD in with it)
   ?loader=slow fakes a slow connection. */
;(function () {
  var html = document.documentElement
  var root = document.getElementById('loader')
  var resolveReveal
  var revealed = new Promise(function (r) { resolveReveal = r })
  if (!root) {
    window.labLoader = { set: function () {}, revealed: Promise.resolve() }
    return
  }
  html.classList.add('lab-loading')
  var veil = root.querySelector('.loader-veil')
  var glow = root.querySelector('.loader-glow')
  var line = root.querySelector('.loader-line i')
  var count = root.querySelector('.loader-count')
  var step = root.querySelector('.loader-step')
  var slow = /[?&]loader=slow\b/.test(location.search)
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  var MIN_MS = slow ? 6000 : 1400 // never flash by
  var MAX_MS = 20000 // never trap anyone on a bad connection

  // Three odometer columns, 0-9 plus a trailing 0 so the ones column rolls 9 -> 0 without jumping.
  var mk = function (tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e }
  var strips = []
  for (var c = 0; c < 3; c++) {
    var d = mk('span', 'd'), s = mk('span')
    for (var n = 0; n <= 10; n++) { var k = mk('span'); k.textContent = String(n % 10); s.appendChild(k) }
    d.appendChild(s); count.appendChild(d); strips.push(s)
  }
  var sup = mk('sup'); sup.textContent = '%'; count.appendChild(sup)

  var target = 0, reported = false, shown = 0, start = performance.now(), last = start, done = false
  window.labLoader = {
    set: function (v, label) { reported = true; target = Math.max(target, v); if (label && step) step.textContent = label },
    revealed: revealed,
  }

  function render(v) {
    var x = v * 100
    var f = Math.min(1, Math.max(0, ((x % 1) - 0.65) / 0.35))
    var ones = (Math.floor(x) % 10) + f * f * (3 - 2 * f)
    var roll = Math.max(0, ones - 9)
    var tens = (Math.floor(x / 10) % 10) + roll
    var hundreds = Math.floor(x / 100) + (Math.floor(x / 10) % 10 === 9 ? roll : 0)
    ;[hundreds, tens, ones].forEach(function (n, i) { strips[i].style.transform = 'translateY(' + -n * 0.9 + 'em)' })
    count.classList.toggle('full', x >= 99.5)
    line.style.transform = 'scaleX(' + v + ')'
    glow.style.opacity = 0.1 + v * 0.3
    glow.style.scale = 0.3 + v * 0.25
  }

  // rAF stops in background tabs; a timer keeps the counter honest there (it reveals once the tab is seen)
  function frame() {
    if (done) return
    var now = performance.now()
    var t = now - start, dt = Math.min(100, now - last) / 1000
    last = now
    if (!reported || slow) target = Math.max(target, 0.6 * (1 - Math.exp(-t / 2500)))
    var goal = t > MAX_MS ? 1 : Math.min(target, t / MIN_MS)
    shown = Math.min(goal, shown + dt * Math.max(0.35, (goal - shown) * 4))
    render(shown)
    if (shown >= 1) { done = true; reveal() } else requestAnimationFrame(frame)
  }
  var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()
  Promise.race([fonts, new Promise(function (r) { setTimeout(r, 1200) })]).then(function () {
    root.classList.add('ready')
    requestAnimationFrame(frame)
  })

  function tween(ms, ease, fn, then) {
    var t0 = performance.now()
    ;(function tick() {
      var p = Math.min(1, (performance.now() - t0) / ms)
      fn(ease(p))
      if (p < 1) requestAnimationFrame(tick)
      else if (then) then()
    })()
  }
  var inOut3 = function (p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2 }
  var sine = function (p) { return -(Math.cos(Math.PI * p) - 1) / 2 }
  var setIn = function (v) { veil.style.setProperty('--in', v) }

  function enter() {
    html.classList.remove('lab-loading')
    html.classList.add('lab-enter')
    resolveReveal()
    setTimeout(function () { html.classList.remove('lab-enter') }, 2600)
  }
  function finish() { root.remove() }

  function reveal() {
    root.classList.add('out') // counter, label and line leave
    if (reduced) {
      setTimeout(function () { root.classList.add('fade'); enter(); setTimeout(finish, 700) }, 450)
      return
    }
    // The lamp stutters on like a fluorescent tube...
    var flicker = [[150, 0.45, 1], [60, 1, 0.12], [100, 0.45, 1], [50, 1, 0.12], [240, 0.45, 1], [40, 0.7, 0.5], [50, 0.45, 1]]
    var at = 600
    flicker.forEach(function (f) {
      at += f[0]
      setTimeout(function () { setIn(f[1]); glow.style.opacity = f[2]; glow.style.scale = 1 }, at)
    })
    // ...holds on the pool of light, then floods the room.
    setTimeout(function () {
      tween(500, sine, function (p) { setIn(0.45 - 0.13 * p) }, function () {
        enter()
        tween(1800, inOut3, function (p) { veil.style.setProperty('--r', 34 + 266 * p); setIn(0.32 * (1 - p)) }, finish)
        setTimeout(function () {
          tween(1400, sine, function (p) { glow.style.opacity = 1 - p; glow.style.scale = 1 + 0.6 * p })
        }, 600)
      })
    }, at)
  }
})()
