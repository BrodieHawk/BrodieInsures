/* Animated homepage hero: dusk lifts, the porch lights and windows warm up,
   a line of gold light traces the roofline, and fireflies drift through the
   trees. Scrolling pushes the camera toward the house and brings evening
   back in. No libraries. Skipped entirely for reduced-motion visitors. */
(function () {
    'use strict';

    var root = document.documentElement;
    if (!root.classList.contains('js-hero')) return;

    var hero = document.querySelector('.landing-page .hero');
    if (!hero) return;
    var photo = hero.querySelector('.hero-photo');
    var night = hero.querySelector('.hero-night');
    var canvas = hero.querySelector('.hero-canvas');
    var content = hero.querySelector('.wrap');
    if (!photo || !night || !canvas || !content || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    hero.classList.add('hero-live');

    // Points below are pixel positions in assets/homeowners-house.jpg (1200 x 800).
    // If that photo is replaced, these need remapping.
    var IMG_W = 1200;
    var IMG_H = 800;
    var GABLES = [
        [[104, 318], [220, 250], [338, 312]],
        [[338, 330], [483, 244], [626, 332]],
        [[530, 252], [643, 202], [757, 252]],
        [[790, 370], [1000, 261], [1198, 376]]
    ];
    var LAMPS = [ // x, y, size
        [479, 346, 1], [850, 406, 0.9], [1150, 408, 0.9],
        [243, 425, 0.55], [576, 624, 0.45], [960, 578, 0.4]
    ];
    var WINDOWS = [ // left, top, right, bottom
        [165, 350, 300, 445], [612, 366, 742, 452], [596, 255, 693, 284],
        [422, 368, 442, 432], [516, 368, 536, 432], [872, 395, 1110, 418]
    ];

    var W = 0, H = 0, dpr = 1, s0 = 1, ox = 0, oy = 0, small = false, textRight = 0;
    var zoom = 1.04, panX = 0, panY = 0;
    var pointer = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, px: -999, py: -999, inside: false };
    var scrollP = 0, scrollS = 0;
    var flies = [];
    var start = 0, last = 0, rafId = 0, running = false, onScreen = true;

    function sprite(radius, stops) {
        var c = document.createElement('canvas');
        c.width = c.height = radius * 2;
        var g = c.getContext('2d');
        var grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
        for (var i = 0; i < stops.length; i++) grad.addColorStop(stops[i][0], stops[i][1]);
        g.fillStyle = grad;
        g.fillRect(0, 0, radius * 2, radius * 2);
        return c;
    }

    var flySprite = sprite(32, [
        [0, 'rgba(255,244,214,1)'], [0.1, 'rgba(255,224,160,0.95)'],
        [0.32, 'rgba(239,197,138,0.3)'], [1, 'rgba(239,197,138,0)']
    ]);
    var lampSprite = sprite(128, [
        [0, 'rgba(255,238,200,1)'], [0.12, 'rgba(255,206,130,0.6)'],
        [0.45, 'rgba(235,160,80,0.16)'], [1, 'rgba(235,160,80,0)']
    ]);

    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function ramp(t, a, b) { return t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a); }
    function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

    function seedFlies() {
        var n = small ? 24 : 60;
        flies = [];
        for (var i = 0; i < n; i++) {
            var z = 0.35 + Math.random() * 0.65;
            flies.push({
                x: Math.random() * W,
                y: H * Math.pow(Math.random(), 1.25),
                z: z,
                heading: Math.random() * Math.PI * 2,
                speed: (7 + Math.random() * 12) * z,
                phase: Math.random() * Math.PI * 2,
                rate: 0.5 + Math.random() * 1.3,
                vx: 0, vy: 0, stir: 0
            });
        }
    }

    function layout() {
        var r = hero.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var resized = Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1;
        W = r.width;
        H = r.height;
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        s0 = Math.max(W / IMG_W, H / IMG_H);
        ox = (W - IMG_W * s0) * 0.5;
        oy = (H - IMG_H * s0) * 0.48;
        small = W < 760;
        textRight = 0;
        // Measure the text itself, not its block boxes (which span the full width).
        var parts = content.querySelectorAll('.hero-copy .eyebrow, .hero-copy .hero-line, .hero-copy p, .hero-copy .actions > *');
        var range = document.createRange();
        for (var i = 0; i < parts.length; i++) {
            range.selectNodeContents(parts[i]);
            textRight = Math.max(textRight, range.getBoundingClientRect().right - r.left);
        }
        if (resized || !flies.length) seedFlies();
    }

    // Photo pixel -> hero pixel, following the photo layer's current zoom and pan.
    function map(ix, iy) {
        var x = ox + ix * s0, y = oy + iy * s0;
        var cx = W * 0.62, cy = H * 0.46;
        return [cx + (x - cx) * zoom + panX, cy + (y - cy) * zoom + panY];
    }

    function readScroll() {
        scrollP = clamp(window.scrollY / Math.max(H * 0.9, 1), 0, 1);
    }

    function glow(x, y, radius, alpha) {
        if (alpha <= 0.003) return;
        ctx.globalAlpha = Math.min(alpha, 1);
        ctx.drawImage(lampSprite, x - radius, y - radius, radius * 2, radius * 2);
    }

    function drawGable(points, progress, strength, t) {
        if (progress <= 0 || strength <= 0.003) return;
        var pts = [], lens = [], total = 0, i;
        for (i = 0; i < points.length; i++) pts.push(map(points[i][0], points[i][1]));
        for (i = 1; i < pts.length; i++) {
            var len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            lens.push(len);
            total += len;
        }
        var target = total * progress, walked = 0;
        var head = pts[0];
        var path = new Path2D();
        path.moveTo(pts[0][0], pts[0][1]);
        for (i = 1; i < pts.length; i++) {
            if (walked + lens[i - 1] >= target) {
                var f = (target - walked) / lens[i - 1];
                head = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f,
                        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
                path.lineTo(head[0], head[1]);
                break;
            }
            walked += lens[i - 1];
            path.lineTo(pts[i][0], pts[i][1]);
            head = pts[i];
        }
        var unit = Math.max(s0 * zoom, 0.5);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.16 * strength;
        ctx.strokeStyle = 'rgb(239,197,138)';
        ctx.lineWidth = 11 * unit;
        ctx.stroke(path);
        ctx.globalAlpha = 0.35 * strength;
        ctx.lineWidth = 4 * unit;
        ctx.stroke(path);
        ctx.globalAlpha = 0.95 * strength;
        ctx.strokeStyle = 'rgb(255,234,196)';
        ctx.lineWidth = 1.4 * unit;
        ctx.stroke(path);
        if (progress < 1) {
            var flicker = 0.85 + 0.15 * Math.sin(t * 40);
            glow(head[0], head[1], 34 * unit, 0.9 * strength * flicker);
            ctx.globalAlpha = strength;
            ctx.drawImage(flySprite, head[0] - 9 * unit, head[1] - 9 * unit, 18 * unit, 18 * unit);
        }
    }

    function frame(now) {
        rafId = 0;
        if (!running) return;
        var dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        var t = (now - start) / 1000;

        // Smooth pointer and scroll so every movement eases.
        var follow = 1 - Math.pow(0.001, dt);
        pointer.sx += (pointer.x - pointer.sx) * follow;
        pointer.sy += (pointer.y - pointer.sy) * follow;
        scrollS += (scrollP - scrollS) * (1 - Math.pow(0.0005, dt));
        if (Math.abs(scrollP - scrollS) < 0.0005) scrollS = scrollP;

        // Camera: slow push toward the house as you scroll, slight drift with the pointer.
        zoom = 1.04 + scrollS * 0.12;
        panX = (pointer.sx - 0.5) * -16;
        panY = (pointer.sy - 0.5) * -10 + scrollS * H * 0.05;
        photo.style.transform = 'translate3d(' + panX.toFixed(2) + 'px,' + panY.toFixed(2) + 'px,0) scale(' + zoom.toFixed(4) + ')';
        content.style.transform = scrollS ? 'translate3d(0,' + (-scrollS * H * 0.12).toFixed(2) + 'px,0)' : '';
        content.style.opacity = scrollS ? (1 - ease(ramp(scrollS, 0.12, 0.8)) * 0.85).toFixed(3) : '';

        // Evening: dusk at load lifts to golden hour, then returns as you scroll.
        var dusk = 0.68 * (1 - ease(ramp(t, 1.1, 3.4)));
        var evening = Math.max(dusk, scrollS * 0.5);
        night.style.opacity = evening.toFixed(3);
        var dark = clamp(evening / 0.68, 0, 1);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';

        var lightScale = small ? 0.6 : 1;
        var unit = s0 * zoom, i, p;

        // Gold line traces each roof gable, then settles to a faint outline.
        // It brightens again as evening returns on scroll.
        for (i = 0; i < GABLES.length; i++) {
            var begin = 1.7 + i * 0.3, length = 1.1;
            var progress = ease(ramp(t, begin, begin + length));
            var settle = 1 - ease(ramp(t, begin + length, begin + length + 1.8));
            var strength2 = (0.2 + 0.8 * settle + scrollS * 0.5) * (small ? 0.45 : 1);
            drawGable(GABLES[i], progress, Math.min(strength2, 1), t);
        }

        // Keep the trace off the headline: fade it out behind the text column.
        if (textRight > 0) {
            var fade = ctx.createLinearGradient(textRight + 10, 0, textRight + 150, 0);
            fade.addColorStop(0, 'rgba(0,0,0,1)');
            fade.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.globalCompositeOperation = 'destination-out';
            ctx.globalAlpha = 1;
            ctx.fillStyle = fade;
            ctx.fillRect(0, 0, textRight + 150, H);
            ctx.globalCompositeOperation = 'lighter';
        }

        // Windows warm up.
        var windowsOn = ease(ramp(t, 0.9, 1.9));
        for (i = 0; i < WINDOWS.length; i++) {
            var w = WINDOWS[i];
            var a = map(w[0], w[1]), b = map(w[2], w[3]);
            var strength = windowsOn * (0.35 + 0.65 * dark) * lightScale;
            if (strength <= 0.003) continue;
            var cxw = (a[0] + b[0]) / 2, cyw = (a[1] + b[1]) / 2;
            var gw = (b[0] - a[0]) * 0.75 + 24 * unit, gh = (b[1] - a[1]) * 0.75 + 24 * unit;
            ctx.globalAlpha = 0.6 * strength;
            ctx.drawImage(lampSprite, cxw - gw, cyw - gh, gw * 2, gh * 2);
        }

        // Lanterns flicker on one by one.
        for (i = 0; i < LAMPS.length; i++) {
            var lamp = LAMPS[i];
            var on = ease(ramp(t, 0.35 + i * 0.16, 0.8 + i * 0.16));
            if (on > 0 && on < 1) on *= Math.sin(t * 55 + i * 7) > -0.3 ? 1 : 0.25;
            var flick = 0.9 + 0.1 * Math.sin(t * 6.3 + i * 2.1) * Math.sin(t * 2.9 + i);
            var level = on * flick * (0.5 + 0.7 * dark) * lightScale;
            p = map(lamp[0], lamp[1]);
            glow(p[0], p[1], 95 * unit * lamp[2], 0.75 * level);
            glow(p[0], p[1], 14 * unit * lamp[2], level);
        }

        // Fireflies.
        var fliesIn = ramp(t, 1.0, 2.8);
        var shiftX = (pointer.sx - 0.5) * -26, shiftY = (pointer.sy - 0.5) * -16;
        var damp = Math.pow(0.05, dt);
        for (i = 0; i < flies.length; i++) {
            var f = flies[i];
            f.heading += Math.sin(t * 0.6 + f.phase) * 1.1 * dt;
            var vx = Math.cos(f.heading) * f.speed;
            var vy = Math.sin(f.heading) * f.speed * 0.6 - 5 * f.z;
            if (pointer.inside) {
                var dx = f.x - pointer.px, dy = f.y - pointer.py;
                var d2 = dx * dx + dy * dy;
                if (d2 < 25600) {
                    var d = Math.sqrt(d2) || 1;
                    var push = (1 - d / 160) * 240 * f.z;
                    f.vx += dx / d * push * dt;
                    f.vy += dy / d * push * dt;
                    f.stir = Math.min(1, f.stir + dt * 4);
                }
            }
            f.vx *= damp;
            f.vy *= damp;
            f.stir = Math.max(0, f.stir - dt * 0.8);
            f.x += (vx + f.vx) * dt;
            f.y += (vy + f.vy) * dt;
            if (f.x < -30) f.x = W + 30;
            if (f.x > W + 30) f.x = -30;
            if (f.y < -30) { f.y = H + 20; f.x = Math.random() * W; }
            if (f.y > H + 30) f.y = -20;

            var pulse = Math.sin(t * f.rate + f.phase);
            var bright = 0.3 + 0.7 * pulse * pulse;
            var alpha = fliesIn * bright * (0.45 + 0.55 * f.z) * (0.75 + 0.5 * dark) + f.stir * 0.5;
            if (alpha <= 0.01) continue;
            var size = (7 + 11 * f.z) * (0.8 + 0.35 * bright) * (small ? 0.85 : 1);
            var fx = f.x + shiftX * f.z;
            var fy = f.y + shiftY * f.z - scrollS * 90 * f.z;
            ctx.globalAlpha = Math.min(alpha, 1);
            ctx.drawImage(flySprite, fx - size, fy - size, size * 2, size * 2);
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        rafId = requestAnimationFrame(frame);
    }

    function play() {
        if (running || !onScreen || document.hidden) return;
        running = true;
        last = performance.now();
        if (!start) start = last;
        rafId = requestAnimationFrame(frame);
    }

    function pause() {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
    }

    hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        pointer.inside = true;
        pointer.px = e.clientX - r.left;
        pointer.py = e.clientY - r.top;
        pointer.x = clamp(pointer.px / r.width, 0, 1);
        pointer.y = clamp(pointer.py / r.height, 0, 1);
    }, { passive: true });

    hero.addEventListener('pointerleave', function () {
        pointer.inside = false;
        pointer.x = 0.5;
        pointer.y = 0.5;
    });

    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', layout);
    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(hero);

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            // Freeze the clock while the tab is hidden so the intro doesn't skip ahead.
            pause();
            start -= performance.now();
        } else {
            start += performance.now();
            play();
        }
    });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            onScreen = entries[0].isIntersecting;
            if (onScreen) play(); else pause();
        }).observe(hero);
    }

    // If reduced motion is switched on mid-visit, stop and restore the static hero.
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (calm && calm.addEventListener) {
        calm.addEventListener('change', function () {
            if (!calm.matches) return;
            pause();
            root.classList.remove('js-hero');
            content.style.transform = '';
            content.style.opacity = '';
        });
    }

    layout();
    readScroll();
    play();
})();
