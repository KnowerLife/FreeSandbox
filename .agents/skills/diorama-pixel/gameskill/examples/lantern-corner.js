/* Lantern corner at dusk: a lamplighter lifts a pole to the lantern on a cobbled
   corner, two moths circle the flame, a cat's tail sways on the bench.
   Our own scene for the GameSkill tests (the Lantern Moth game). */
Pixel.scene({
  name: 'lantern-corner',
  title: 'Lighting the lantern',
  means: 'A lamplighter lifts a pole to a street lantern on a cobbled corner; two moths circle the flame and a cat sways its tail.',
  hint: 'Hover the lamplighter, the lantern or the cat; tap the lamplighter to light the lamp.',
  width: 320, height: 240, duration: 4, still: 1.6, fps: 24,
  camera: { az: 45, el: 30, height: 2.6 },
  sun: { az: -60, el: 40, ambient: .3 },
  ground: {
    rx: 4.1, rz: 3.4, wobble: .4, fade: .5,
    zone: function (x, z, P) {
      var w = (P.noise(x * 2.5, z * 2.5) - .5) * .2;
      if (x + z > 1.2 + w) return 'grass';
      return 'cobble';
    }
  },
  materials: {
    cobble: { ramp: ['#4b4650', '#5d5762', '#716a74', '#878089', '#a39ca3'], tex: 'stone', size: .2, ground: true },
    iron: { ramp: ['#1f2228', '#2b2f37', '#3a3f49', '#4c525e'], tex: 'plain' },
    flame: { ramp: ['#d9481c', '#ff9a30', '#ffd36a', '#fff1c8'], flat: true, glow: 1 },
    glass: { ramp: ['#7a5a2a', '#a7793a', '#d6a24c', '#f2c86a'], tex: 'plain', glow: .6 },
    wing: { ramp: ['#6b5f7a', '#837696', '#9d90ae', '#bcb1c9'], flat: true },
    cat: { ramp: ['#2a2422', '#3b322e', '#4e423c', '#64554d'], tex: 'plain' }
  },
  build: function (P) {
    var parts = {}, i;
    /* the lantern post */
    var post = P.group(.4, 0, -.6); post.name = 'lantern · waiting for a flame';
    P.cyl(.06, .08, 2.1, 'iron', 0, 1.05, 0, post, 8);
    P.box(.5, .05, .05, 'iron', .2, 2.05, 0, post);
    var lamp = P.group(.42, 1.78, 0, post);
    P.box(.26, .34, .26, 'glass', 0, 0, 0, lamp);
    P.wedge(.32, .12, .32, 'iron', 0, .17, 0, lamp);
    parts.flame = P.ball(.07, 'flame', 0, -.02, 0, lamp, 6);
    parts.lamp = lamp; parts.post = post;
    /* the lamplighter with a long pole */
    var ll = P.person(-.25, .25, null, { shirt: '#3e5a7a', pants: '#3a3430', hair: '#2e2420', skin: '#d9a582', hat: '#2b2b33', yaw: -2.0 });
    ll.root.name = 'lamplighter · lifting the pole';
    var pole = P.group(0, 0, 0); /* posed in tick from the hand toward the lamp */
    P.cyl(.015, .015, 1.2, 'darkwood', 0, .6, 0, pole, 5);
    parts.wick = P.ball(.035, 'flame', 0, 1.22, 0, pole, 5);
    parts.pole = pole; parts.ll = ll;
    /* two moths: wings are thin boxes that flap */
    parts.moths = [0, 1].map(function (k) {
      var m = P.group(0, 0, 0); m.name = 'moth · drawn to the light';
      P.box(.04, .04, .1, '#5a4a3a', 0, 0, 0, m);
      var wl = P.group(-.02, 0, 0, m), wr = P.group(.02, 0, 0, m);
      P.box(.14, .01, .1, 'wing', -.07, 0, 0, wl); P.box(.14, .01, .1, 'wing', .07, 0, 0, wr);
      return { g: m, wl: wl, wr: wr, k: k };
    });
    /* a bench with a cat */
    var bench = P.group(1.5, 0, 1.1); bench.rotation.y = .75;
    P.box(1.1, .06, .34, 'wood', 0, .42, 0, bench);
    [-.48, .48].forEach(function (x) { P.box(.06, .42, .3, 'darkwood', x, .21, 0, bench); });
    var cat = P.group(.2, .45, 0, bench); cat.name = 'cat · watching the moths';
    P.box(.3, .14, .14, 'cat', 0, .07, 0, cat); P.box(.13, .13, .13, 'cat', .18, .16, 0, cat);
    P.wedge(.12, .06, .04, 'cat', .18, .23, 0, cat);
    parts.tail = P.group(-.15, .08, 0, cat); P.box(.04, .04, .26, 'cat', 0, 0, .12, parts.tail);
    parts.cat = cat;
    /* corner dressing: a wall, a barrel, bushes, a sapling */
    for (i = 0; i < 5; i++) P.box(.6, .5 + .08 * (i % 2), .18, 'stone', -2.6 + i * .62, .26, -2.2);
    P.cyl(.22, .2, .5, 'wood', -2.4, .25, -1.3, null, 10);
    P.bush(2.6, -.6, null, { r: .34, flowers: '#e9c65a' }); P.bush(-3.1, .8, null, { r: .3, mat: 'leafLight' });
    P.tree(2.4, -1.8, null, { r: .6, h: 1.2 });
    parts.hot = [ll.root, post, cat];
    return parts;
  },
  tick: function (c) {
    var t = c.t, q = c.q, p = c.parts, P = c.P, TAU = P.TAU;
    var lighting = c.pressed === p.ll.root && t - c.pressedAt < 2;
    var lift = lighting ? P.smooth(P.clamp((t - c.pressedAt) / .6, 0, 1)) : .5 + .5 * Math.sin(q * TAU);
    P.pose(p.ll, 'hold');
    p.ll.armR.rotation.set(-1.2 - .9 * lift, 0, .15); p.ll.elbowR.rotation.x = -.2;
    p.ll.head.rotation.x = -.35 - .2 * lift;
    var lit = lighting ? (t - c.pressedAt) > .6 : q > .25;
    p.flame.visible = lit; p.wick.visible = !lit || lighting;
    p.flame.scale.set(1, 1 + .25 * Math.sin(t * 18), 1);
    P.update();
    var L = p.lamp.worldPoint(0, 0, 0), H = p.ll.handR.worldPoint(0, 0, 0);
    var tx = L[0] - H[0], ty = L[1] - .1 - .45 * (1 - lift) - H[1], tz = L[2] - H[2], n = Math.sqrt(tx * tx + ty * ty + tz * tz);
    p.pole.position.set(H[0], H[1], H[2]);
    p.pole.rotation.set(Math.acos(ty / n), Math.atan2(tx, tz), 0);
    p.moths.forEach(function (m) {
      var a = P.phase(t, 2, m.k * .5) * TAU, r = .38 + .06 * Math.sin(a * 3);
      m.g.position.set(L[0] + Math.cos(a) * r, L[1] + .05 * Math.sin(a * 2) + m.k * .12, L[2] + Math.sin(a) * r);
      m.g.rotation.y = -a;
      var f = .7 * Math.sin(t * 30 + m.k);
      m.wl.rotation.z = f; m.wr.rotation.z = -f;
      m.g.visible = lit;
    });
    p.tail.rotation.y = .5 * Math.sin(q * TAU * 2);
    p.cat.rotation.y = .15 * Math.sin(q * TAU);
    c.read = lighting ? 'lamplighter · lighting the lamp' : lit ? 'moths · circling the flame' : 'lamplighter · reaching up';
  }
});
