/* Sitewide motion: scroll reveals, portrait parallax, card glow and icon
   drawing, fireflies in dark panels, button shine, and reading progress.
   The homepage hero has its own script (hero-motion.js). */
(function () {
    'use strict';

    var root = document.documentElement;
    window.siteMotionReady = true;
    if (!root.classList.contains('js-motion') || root.classList.contains('motion-off')) return;

    // Keep in sync with the selector lists in site-motion.css.
    var SKIP = '.hero *, .coverage-viewer *, form *, .panel *, .card *, blockquote *, .guide-callout *, ' +
        '.blog-post-card, .blog-post-card *, .blog-photo-stack, .blog-photo-stack *';
    var SKIP_BLOCKS = '.hero *, .coverage-viewer *, form *, .blog-post-card, .blog-post-card *, .blog-photo-stack, .blog-photo-stack *';
    var GROUPS = [
        ['main h1, main h2', SKIP],
        ['main p, main li, main .eyebrow, main .actions, main .about-breadcrumb, main figure, main blockquote, ' +
            'main .guide-callout, main table, main .blog-read, main hr', SKIP],
        ['main .card, main .panel, main .contact-topic-grid > *, main .contact-methods > *, main .blog-guide-link, .strip span', SKIP_BLOCKS],
        ['main .hero-portrait, main .profile-portrait, main .contact-portrait', '']
    ];

    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    // 1. Scroll reveals, staggered in reading order.
    function collect(scope, into) {
        GROUPS.forEach(function (group) {
            var found = Array.prototype.slice.call(scope.querySelectorAll(group[0]));
            if (scope !== document && scope.matches(group[0])) found.unshift(scope);
            found.forEach(function (el) {
                if (group[1] && el.matches(group[1])) return;
                if (into.indexOf(el) === -1) into.push(el);
            });
        });
        return into;
    }
    var targets = collect(document, []);

    function reveal(list) {
        list.sort(function (a, b) {
            return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
        });
        list.forEach(function (el, i) {
            el.style.setProperty('--m-d', (Math.min(i, 7) * 0.08).toFixed(2) + 's');
        });
        requestAnimationFrame(function () {
            list.forEach(function (el) { el.classList.add('m-in'); });
        });
    }

    // Checked by position (not IntersectionObserver), because the hidden
    // states use clip-path, which some browsers count as "not visible".
    var pending = targets.slice();
    var checking = false;
    function checkReveals() {
        if (checking || !pending.length) return;
        checking = true;
        requestAnimationFrame(function () {
            checking = false;
            var vh = window.innerHeight, batch = [], passed = [];
            pending = pending.filter(function (el) {
                var r = el.getBoundingClientRect();
                if (!r.width && !r.height) return true;
                if (r.bottom < 0) { passed.push(el); return false; }
                if (r.top < vh * 0.92) { batch.push(el); return false; }
                return true;
            });
            passed.forEach(function (el) { el.classList.add('m-in'); });
            if (batch.length) reveal(batch);
        });
    }
    // Content added after load (database reviews, loaded guides) gets the same reveal.
    if (window.MutationObserver && document.querySelector('main')) {
        var added = new MutationObserver(function (records) {
            records.forEach(function (rec) {
                rec.addedNodes.forEach(function (node) {
                    if (node.nodeType !== 1 || node.classList.contains('m-in')) return;
                    collect(node, []).forEach(function (el) {
                        if (pending.indexOf(el) === -1 && !el.classList.contains('m-in')) pending.push(el);
                    });
                });
            });
            checkReveals();
        });
        added.observe(document.querySelector('main'), { childList: true, subtree: true });
    }
    // Elements that were hidden at load (e.g. [hidden] lists) are rechecked once shown.
    setTimeout(checkReveals, 1500);
    window.addEventListener('scroll', checkReveals, { passive: true });
    window.addEventListener('resize', checkReveals);
    window.addEventListener('load', checkReveals);
    checkReveals();

    // 2. Coverage cards: icon line drawing and a glow that follows the pointer.
    document.querySelectorAll('.card svg path').forEach(function (path) {
        path.setAttribute('pathLength', '1');
    });
    document.querySelectorAll('.card').forEach(function (card) {
        card.addEventListener('animationend', function (e) {
            if (e.animationName === 'm-draw') card.classList.add('m-drawn');
        });
        card.addEventListener('pointermove', function (e) {
            var r = card.getBoundingClientRect();
            card.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
            card.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
        }, { passive: true });
    });

    // 3. Portraits drift slightly as the page scrolls.
    var drifters = Array.prototype.slice.call(document.querySelectorAll('main .hero-portrait, main .profile-portrait'));

    // 4. Reading progress on long articles.
    var article = document.querySelector('main article');
    var bar = null;
    if (article && article.offsetHeight > window.innerHeight * 1.4) {
        bar = document.createElement('div');
        bar.className = 'read-progress';
        bar.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bar);
    }

    var ticking = false;
    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
            ticking = false;
            var vh = window.innerHeight;
            drifters.forEach(function (el) {
                var r = el.getBoundingClientRect();
                if (r.bottom < -100 || r.top > vh + 100) return;
                var offset = (r.top + r.height / 2 - vh / 2) * -0.06;
                el.style.translate = '0 ' + clamp(offset, -22, 22).toFixed(1) + 'px';
            });
            if (bar) {
                var a = article.getBoundingClientRect();
                var p = clamp((vh * 0.35 - a.top) / Math.max(a.height - vh * 0.5, 1), 0, 1);
                bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
            }
        });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();

    // 5. One shine across the header's quote button shortly after the page loads.
    var headerCta = document.querySelector('header .btn');
    if (headerCta) {
        setTimeout(function () {
            headerCta.classList.add('m-shine');
            setTimeout(function () { headerCta.classList.remove('m-shine'); }, 900);
        }, 3800);
    }

    // 6. Fireflies in dark panels.
    function isDark(el) {
        var c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
        if (!c || (c[3] !== undefined && +c[3] < 0.5)) return false;
        return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 < 0.3;
    }

    var panels = [];
    document.querySelectorAll('main section, main aside, main div').forEach(function (el) {
        if (el.closest('.hero, .coverage-viewer, template')) return;
        if (el.offsetHeight < 120 || el.offsetWidth < 240) return;
        if (!isDark(el)) return;
        for (var i = 0; i < panels.length; i++) if (panels[i].contains(el)) return;
        panels.push(el);
    });

    var flySprite = (function () {
        var c = document.createElement('canvas');
        c.width = c.height = 64;
        var g = c.getContext('2d');
        var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,244,214,1)');
        grad.addColorStop(0.1, 'rgba(255,224,160,0.95)');
        grad.addColorStop(0.32, 'rgba(239,197,138,0.3)');
        grad.addColorStop(1, 'rgba(239,197,138,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return c;
    })();

    panels.forEach(function (panel) {
        var canvas = document.createElement('canvas');
        canvas.className = 'fireflies';
        canvas.setAttribute('aria-hidden', 'true');
        panel.classList.add('has-fireflies');
        panel.insertBefore(canvas, panel.firstChild);
        var ctx = canvas.getContext('2d');
        if (!ctx) return;

        var W = 0, H = 0, dpr = 1, flies = [], running = false, raf = 0, last = 0, start = 0;
        var pointer = { x: -999, y: -999, inside: false };

        function size() {
            W = panel.clientWidth;
            H = panel.clientHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
            var n = Math.round(clamp(W * H / 9000, 10, 40));
            flies = [];
            for (var i = 0; i < n; i++) {
                var z = 0.4 + Math.random() * 0.6;
                flies.push({
                    x: Math.random() * W, y: Math.random() * H, z: z,
                    heading: Math.random() * 6.283, speed: (6 + Math.random() * 10) * z,
                    phase: Math.random() * 6.283, rate: 0.5 + Math.random() * 1.2, vx: 0, vy: 0
                });
            }
        }

        function frame(now) {
            raf = 0;
            if (!running) return;
            var dt = Math.min((now - last) / 1000, 0.05);
            last = now;
            var t = (now - start) / 1000;
            var fadeIn = clamp(t / 1.5, 0, 1);
            var damp = Math.pow(0.05, dt);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
            ctx.globalCompositeOperation = 'lighter';
            flies.forEach(function (f) {
                f.heading += Math.sin(t * 0.6 + f.phase) * 1.1 * dt;
                var vx = Math.cos(f.heading) * f.speed;
                var vy = Math.sin(f.heading) * f.speed * 0.6 - 4 * f.z;
                if (pointer.inside) {
                    var dx = f.x - pointer.x, dy = f.y - pointer.y, d2 = dx * dx + dy * dy;
                    if (d2 < 14400) {
                        var d = Math.sqrt(d2) || 1, push = (1 - d / 120) * 220 * f.z;
                        f.vx += dx / d * push * dt;
                        f.vy += dy / d * push * dt;
                    }
                }
                f.vx *= damp;
                f.vy *= damp;
                f.x += (vx + f.vx) * dt;
                f.y += (vy + f.vy) * dt;
                if (f.x < -20) f.x = W + 20;
                if (f.x > W + 20) f.x = -20;
                if (f.y < -20) { f.y = H + 15; f.x = Math.random() * W; }
                if (f.y > H + 20) f.y = -15;
                var pulse = Math.sin(t * f.rate + f.phase);
                var bright = 0.3 + 0.7 * pulse * pulse;
                var s = (6 + 9 * f.z) * (0.8 + 0.35 * bright);
                ctx.globalAlpha = fadeIn * bright * (0.5 + 0.5 * f.z);
                ctx.drawImage(flySprite, f.x - s, f.y - s, s * 2, s * 2);
            });
            ctx.globalAlpha = 1;
            raf = requestAnimationFrame(frame);
        }

        function play() {
            if (running || document.hidden) return;
            running = true;
            last = performance.now();
            if (!start) start = last;
            raf = requestAnimationFrame(frame);
        }

        function pause() {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
        }

        panel.addEventListener('pointermove', function (e) {
            var r = panel.getBoundingClientRect();
            pointer.inside = true;
            pointer.x = e.clientX - r.left;
            pointer.y = e.clientY - r.top;
        }, { passive: true });
        panel.addEventListener('pointerleave', function () { pointer.inside = false; });

        size();
        if ('ResizeObserver' in window) new ResizeObserver(function () {
            if (Math.abs(panel.clientWidth - W) > 1 || Math.abs(panel.clientHeight - H) > 1) size();
        }).observe(panel);

        var visible = false;
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                visible = entries[0].isIntersecting;
                if (visible) play(); else pause();
            }).observe(panel);
        } else {
            visible = true;
            play();
        }
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) pause(); else if (visible) play();
        });
    });

    // If reduced motion is switched on mid-visit, show everything and stop.
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (calm && calm.addEventListener) {
        calm.addEventListener('change', function () {
            if (calm.matches) root.classList.add('motion-off');
        });
    }
})();
