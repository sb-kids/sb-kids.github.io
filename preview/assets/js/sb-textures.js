/* SB game — procedural textures.
   Everything is drawn on canvases at load time, so the site ships no big image
   files and still gets real albedo / normal / roughness maps. */
(function () {
  "use strict";
  var SB = (window.SB_TEX = window.SB_TEX || {});

  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  SB.rng = rng;

  function canvas(size) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    return c;
  }

  /* ---------- value noise ---------- */
  function hash3(x, y, z) {
    var n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function vnoise(x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = x - xi, yf = y - yi, zf = z - zi;
    function sm(t) { return t * t * (3 - 2 * t); }
    var u = sm(xf), v = sm(yf), w = sm(zf);
    function L(a, b, t) { return a + (b - a) * t; }
    function H(i, j, k) { return hash3(xi + i, yi + j, zi + k); }
    return L(
      L(L(H(0, 0, 0), H(1, 0, 0), u), L(H(0, 1, 0), H(1, 1, 0), u), v),
      L(L(H(0, 0, 1), H(1, 0, 1), u), L(H(0, 1, 1), H(1, 1, 1), u), v),
      w
    );
  }
  function fbm(x, y, z, oct) {
    var a = 0.5, f = 1, s = 0, n = 0;
    for (var i = 0; i < (oct || 4); i++) { s += a * vnoise(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  }
  SB.fbm = fbm;

  /* ---------- Bennu albedo: dark rubble, dust patches, bright veins ---------- */
  SB.bennuAlbedo = function (size) {
    size = size || 1024;
    var c = canvas(size), g = c.getContext("2d"), r = rng(20201020);
    g.fillStyle = "#5a5045"; g.fillRect(0, 0, size, size);
    /* broad dusty regions */
    for (var i = 0; i < 190; i++) {
      var x = r() * size, y = r() * size, rad = size * (0.03 + r() * 0.14);
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      var dark = r() > 0.45;
      gr.addColorStop(0, dark ? "rgba(30,26,22,0.5)" : "rgba(168,155,138,0.34)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill();
    }
    /* fine mottling */
    for (var j = 0; j < 5200; j++) {
      var px = r() * size, py = r() * size, rr = 1 + r() * 4.5;
      g.fillStyle = r() > 0.5 ? "rgba(18,16,14," + (0.10 + r() * 0.22) + ")" : "rgba(150,138,122," + (0.05 + r() * 0.14) + ")";
      g.beginPath(); g.arc(px, py, rr, 0, 6.2832); g.fill();
    }
    /* bright carbonate veins — the real sample is full of them */
    for (var k = 0; k < 90; k++) {
      var vx = r() * size, vy = r() * size, len = 8 + r() * 40, ang = r() * 6.28;
      g.strokeStyle = "rgba(226,214,196," + (0.10 + r() * 0.22) + ")";
      g.lineWidth = 0.7 + r() * 1.9;
      g.beginPath(); g.moveTo(vx, vy);
      for (var s = 0; s < 5; s++) { ang += (r() - 0.5) * 1.2; vx += Math.cos(ang) * len / 5; vy += Math.sin(ang) * len / 5; g.lineTo(vx, vy); }
      g.stroke();
    }
    return c;
  };

  /* ---------- height field → normal map (Sobel) ---------- */
  SB.heightToNormal = function (heightCanvas, strength) {
    var size = heightCanvas.width;
    var src = heightCanvas.getContext("2d").getImageData(0, 0, size, size).data;
    var out = canvas(size), og = out.getContext("2d"), img = og.createImageData(size, size);
    var d = img.data, st = strength === undefined ? 2.2 : strength;
    function h(x, y) {
      x = (x + size) % size; y = (y + size) % size;
      return src[(y * size + x) * 4] / 255;
    }
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var dx = (h(x + 1, y) - h(x - 1, y)) * st;
        var dy = (h(x, y + 1) - h(x, y - 1)) * st;
        var nx = -dx, ny = -dy, nz = 1;
        var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        var i = (y * size + x) * 4;
        d[i] = (nx / len * 0.5 + 0.5) * 255;
        d[i + 1] = (ny / len * 0.5 + 0.5) * 255;
        d[i + 2] = (nz / len * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
    og.putImageData(img, 0, 0);
    return out;
  };

  /* ---------- height field for the rubble surface ---------- */
  SB.bennuHeight = function (size) {
    size = size || 512;
    var c = canvas(size), g = c.getContext("2d"), r = rng(77007);
    g.fillStyle = "#808080"; g.fillRect(0, 0, size, size);
    for (var i = 0; i < 900; i++) {
      var x = r() * size, y = r() * size, rad = 2 + r() * 16;
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      var up = r() > 0.5;
      gr.addColorStop(0, up ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)");
      gr.addColorStop(0.7, up ? "rgba(200,200,200,0.22)" : "rgba(60,60,60,0.2)");
      gr.addColorStop(1, "rgba(128,128,128,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill();
    }
    for (var j = 0; j < 4200; j++) {
      var px = r() * size, py = r() * size, rr = 0.6 + r() * 2.4;
      g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.30)" : "rgba(0,0,0,0.28)";
      g.beginPath(); g.arc(px, py, rr, 0, 6.2832); g.fill();
    }
    return c;
  };

  /* ---------- roughness map: dust is rough, veins are smoother ---------- */
  SB.bennuRoughness = function (albedo) {
    var size = albedo.width;
    var out = canvas(size), og = out.getContext("2d");
    og.drawImage(albedo, 0, 0);
    var img = og.getImageData(0, 0, size, size), d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      var v = 150 + l * 105;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    og.putImageData(img, 0, 0);
    return out;
  };

  /* ---------- cockpit hull: brushed dark metal with panel seams ---------- */
  SB.hull = function (size) {
    size = size || 512;
    var c = canvas(size), g = c.getContext("2d"), r = rng(4242);
    g.fillStyle = "#232a33"; g.fillRect(0, 0, size, size);
    for (var i = 0; i < 2600; i++) {
      g.strokeStyle = "rgba(" + (140 + r() * 60 | 0) + "," + (150 + r() * 60 | 0) + "," + (165 + r() * 60 | 0) + "," + (0.02 + r() * 0.05) + ")";
      g.lineWidth = 0.6;
      var y = r() * size, x = r() * size;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + r() * 120, y); g.stroke();
    }
    g.strokeStyle = "rgba(8,10,14,0.55)"; g.lineWidth = 2;
    for (var p = 1; p < 6; p++) {
      g.beginPath(); g.moveTo(0, p * size / 6); g.lineTo(size, p * size / 6); g.stroke();
      g.beginPath(); g.moveTo(p * size / 6, 0); g.lineTo(p * size / 6, size); g.stroke();
    }
    for (var b = 0; b < 900; b++) {
      g.fillStyle = "rgba(0,0,0," + (0.05 + r() * 0.12) + ")";
      g.beginPath(); g.arc(r() * size, r() * size, 1 + r() * 3, 0, 6.2832); g.fill();
    }
    return c;
  };

  /* ---------- console screen: instrument readouts ---------- */
  SB.screen = function (w, h, accent) {
    var c = document.createElement("canvas");
    c.width = w || 512; c.height = h || 256;
    var g = c.getContext("2d");
    g.fillStyle = "#04121a"; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "rgba(75,227,211,0.18)"; g.lineWidth = 1;
    for (var x = 0; x < c.width; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
    for (var y = 0; y < c.height; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
    g.strokeStyle = accent || "#4be3d3"; g.lineWidth = 3; g.beginPath();
    for (var i = 0; i < c.width; i += 4) {
      var v = Math.sin(i * 0.05) * 0.3 + Math.sin(i * 0.13) * 0.15 + 0.5;
      var py = c.height - v * c.height * 0.75 - 12;
      if (i === 0) g.moveTo(i, py); else g.lineTo(i, py);
    }
    g.stroke();
    g.fillStyle = "rgba(75,227,211,0.55)"; g.font = "bold 13px monospace";
    g.fillText("SYS OK", 14, 22);
    g.fillStyle = "rgba(217,178,106,0.5)"; g.fillText("LINK", 14, 40);
    g.strokeStyle = "rgba(75,227,211,0.35)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(120, 30); g.lineTo(160, 30); g.lineTo(178, 14); g.lineTo(200, 40); g.lineTo(230, 24); g.stroke();
    return c;
  };
})();
