// Orchard: the color scenes, in portrait, square and landscape.
//   0 rows in fog, 1 rows from the side, 2 ladder, 3 shed, 4 crate from above, 5 pears, 6 one pear, 7 one tree
// Solid things are ray traced with one bounce of light. The trees are drawn branch by branch, back to
// front, because a bare tree has thousands of twigs.
// Units are meters, y is up. Colors are linear until develop().

static V rgb(double r, double g, double b) { return v(r, g, b); }
static V mixv(V a, V b, double t) { return add(mul(a, 1 - t), mul(b, t)); }
static V tint(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static double len(V a) { return sqrt(dot(a, a)); }

/** Distance to a line from a to b that tapers from ra to rb. */
static double limb(V p, V a, V b, double ra, double rb) {
	V pa = sub(p, a), ba = sub(b, a);
	double h = cl(dot(pa, ba) / dot(ba, ba), 0, 1);
	return len(sub(pa, mul(ba, h))) - mixd(ra, rb, h);
}

// ── A canvas for branches, grass and their shadows ─────────────────────────

typedef struct { int w, h; float *px; } Canvas;

static Canvas canvas(int w, int h) {
	Canvas c = {w, h, calloc((size_t)w * h * 3, sizeof(float))};
	return c;
}

/** A tapered stroke with soft edges. `lit` brightens the left side, which rounds a branch. */
static void stroke(Canvas *c, double x0, double y0, double r0, double x1, double y1, double r1, double soft, V color, double lit) {
	double reach = mx(r0, r1) + soft + 1;
	int xa = cl(floor(mn(x0, x1) - reach), 0, c->w), xb = cl(ceil(mx(x0, x1) + reach), 0, c->w);
	int ya = cl(floor(mn(y0, y1) - reach), 0, c->h), yb = cl(ceil(mx(y0, y1) + reach), 0, c->h);
	double dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy + 1e-9;
	for (int y = ya; y < yb; y++) for (int x = xa; x < xb; x++) {
		double px = x + .5 - x0, py = y + .5 - y0, h = cl((px * dx + py * dy) / l2, 0, 1);
		double ex = px - dx * h, ey = py - dy * h, r = mixd(r0, r1, h), d = sqrt(ex * ex + ey * ey);
		// A stroke thinner than its blur fades instead of getting wider.
		double cover = ss(r + soft, r - soft, d) * mn(1, r / soft);
		if (cover < .002) continue;
		// Measured straight across the stroke, so the round ends don't show as rings.
		double side = r > .8 ? cl((px * dy - py * dx) * -dy / l2 / r, -1, 1) : 0;
		float *q = c->px + ((size_t)y * c->w + x) * 3;
		double k = 1 + lit * side;
		q[0] = mixd(q[0], color.x * k, cover); q[1] = mixd(q[1], color.y * k, cover); q[2] = mixd(q[2], color.z * k, cover);
	}
}

// ── Trees ──────────────────────────────────────────────────────────────────

typedef struct { V a, b; double ra, rb; int level; } Branch;
typedef struct { Branch *list; int n, room; } Tree;

static void put(Tree *t, V a, V b, double ra, double rb, int level) {
	if (t->n == t->room) t->list = realloc(t->list, (t->room = t->room * 2 + 1024) * sizeof(Branch));
	Branch x = {a, b, ra, rb, level};
	t->list[t->n++] = x;
}

static V around(V axis, double lean) {
	V u = norm(cross(axis, fabs(axis.y) < .9 ? v(0, 1, 0) : v(1, 0, 0))), w = cross(axis, u);
	double a = rnd() * 2 * M_PI;
	return norm(add(mul(axis, cos(lean)), mul(add(mul(u, cos(a)), mul(w, sin(a))), sin(lean))));
}

static void grow(Tree *t, V at, V dir, double length, double r, int level, int levels) {
	int steps = level < 2 ? 7 : 4;
	V p = at, d = dir;
	double end = r * (level == levels ? .35 : .62);
	for (int i = 0; i < steps; i++) {
		double bend = level == 0 ? .10 : .24;
		d = norm(add(d, v((rnd() - .5) * bend * 2, (rnd() - .5) * bend + (level > 1 ? .07 : .03), (rnd() - .5) * bend * 2)));
		V q = add(p, mul(d, length / steps));
		// Growers cut off whatever hangs low.
		if (level > 0 && q.y < 1.05) return;
		double ra = mixd(r, end, (double)i / steps), rb = mixd(r, end, (i + 1.) / steps);
		if (level == 0 && i == 0) ra *= 1.3;
		put(t, p, q, ra, rb, level);
		p = q;
		// Side shoots along the way.
		if (level > 0 && level < levels && i > 0 && rnd() < .62) grow(t, p, around(d, .55 + rnd() * .55), length * (.45 + .3 * rnd()), rb * .55, level + 1, levels);
	}
	if (level < levels) {
		int forks = level == 0 ? 5 : 2;
		for (int i = 0; i < forks; i++) {
			V out = around(d, level == 0 ? .62 + rnd() * .3 : .3 + rnd() * .4);
			if (level == 0) { double a = (i + rnd() * .5) / forks * 2 * M_PI, s = .72 + .2 * rnd(); out = norm(v(cos(a) * s, 1 - .28 * rnd(), sin(a) * s)); }
			grow(t, p, out, length * (level == 0 ? .95 : .72 + .15 * rnd()), end * (level == 0 ? .62 : .8), level + 1, levels);
		}
	}
}

/** A pruned orchard tree about 3.6 m tall: short trunk, open crown, thin upright shoots. */
static Tree tree(unsigned seed, int levels) {
	rs = 88172645463325252UL + seed * 7919UL;
	for (int i = 0; i < 30; i++) rnd();
	Tree t = {0};
	grow(&t, v(0, -.05, 0), norm(v((rnd() - .5) * .35, 1, (rnd() - .5) * .35)), 1.18 + .2 * rnd(), .105 + .025 * rnd(), 0, levels);
	return t;
}

// ── The camera ─────────────────────────────────────────────────────────────

static V EYE, FRONT, RIGHT, UP;
static double ZOOM, ASPECT; // ZOOM: 1 sees 45 degrees up and down

static void look(V eye, V at, double zoom, double tilt) {
	EYE = eye; ZOOM = zoom; FRONT = norm(sub(at, eye));
	V up = fabs(FRONT.y) > .95 ? v(sin(tilt), 0, cos(tilt)) : v(sin(tilt), cos(tilt), 0);
	RIGHT = norm(cross(up, FRONT)); UP = cross(FRONT, RIGHT);
}
static V ray(double px, double py) { return norm(add(add(mul(FRONT, ZOOM), mul(RIGHT, (px * 2 - 1) * ASPECT)), mul(UP, 1 - py * 2))); }
/** Where a point lands on a picture w by h, and how many pixels a meter is there. False behind the camera. */
static int land(V p, int w, int h, double *x, double *y, double *scale) {
	V q = sub(p, EYE);
	double z = dot(q, FRONT);
	if (z < .3) return 0;
	*x = (dot(q, RIGHT) / z * ZOOM / ASPECT * .5 + .5) * w;
	*y = (.5 - dot(q, UP) / z * ZOOM * .5) * h;
	*scale = ZOOM / z * h * .5;
	return 1;
}

// ── Fog scenes ─────────────────────────────────────────────────────────────

static double GLOWX, FOGGY;
static V fogcolor(V d) {
	double up = ss(-.05, .75, d.y), glow = exp(-6 * (pow(d.x / d.z - GLOWX, 2) * .8 + pow(d.y - .16, 2) * 3));
	V c = mixv(rgb(.47, .455, .435), rgb(.235, .285, .33), up);
	c = add(c, mul(rgb(.40, .27, .13), glow));
	return mul(c, 1 + .10 * (fbm(d.x * 3 + 4, d.y * 7, F, 4) - .5));
}
static double fogat(double dist, double height) { return 1 - exp(-pow(dist * FOGGY, 2.3) * (.82 + .18 * exp(-height * .5))); }

static V meadow(V p, double dist, double row) {
	double fine = exp(-dist * .10), big = fbm(p.x * .35, p.z * .35, 3, 4), mid = fbm(p.x * 2.3, p.z * 2.3, 7, 4), small = noise(p.x * 26, p.z * 26, 2);
	V straw = rgb(.235, .205, .125), green = rgb(.105, .125, .062), earth = rgb(.085, .066, .048);
	V c = mixv(green, straw, ss(.32, .62, big * .6 + mid * .4 + (row - .5) * .25));
	c = mixv(c, earth, ss(.52, .7, mid) * (1 - row) * .8);
	return mul(c, .8 + .45 * (small - .5) * fine + .4 * (mid - .5));
}

typedef struct { double z; int kind; V at; int which; double size, turn; } Thing;
static int farther(const void *a, const void *b) { double d = ((const Thing *)b)->z - ((const Thing *)a)->z; return d < 0 ? -1 : d > 0; }

/** Trees and grass in fog, drawn at twice the size and scaled down. */
static void fogscene(int W, int H, float *out) {
	Canvas c = canvas(W * 2, H * 2);
	int single = F == 7;
	double spacing = 4.4, half = 2.7;
	if (F == 0) { look(v(.35, 1.55, 0), v(-.05, 1.95, 10), 1.75, 0); GLOWX = -.06; FOGGY = .062; }
	else if (F == 1) { look(v(-1.2, 1.6, 0), v(3.4, 1.75, 10), 2.6, 0); GLOWX = .62; FOGGY = .060; }
	else { look(v(0, 1.5, 0), v(.0, 1.95, 10), 2.9, 0); GLOWX = -.18; FOGGY = .052; }

	for (int y = 0; y < c.h; y++) for (int x = 0; x < c.w; x++) {
		V d = ray((x + .5) / c.w, (y + .5) / c.h), col = fogcolor(d);
		if (d.y < -1e-4) {
			double t = -EYE.y / d.y;
			V p = add(EYE, mul(d, t));
			double off = fabs(fmod(fabs(p.x) + half * 3, half * 2) - half) / half, row = single ? .55 : ss(.1, .8, off);
			col = mixv(tint(meadow(p, t, 1 - row), rgb(1.25, 1.2, 1.12)), col, fogat(t, 0));
		}
		float *q = c.px + ((size_t)y * c.w + x) * 3;
		q[0] = col.x; q[1] = col.y; q[2] = col.z;
	}

	enum { KINDS = 9 };
	Tree trees[KINDS];
	for (int i = 0; i < KINDS; i++) trees[i] = tree(i * 31 + 5 + F * 100, 6);
	int room = 200000, n = 0;
	Thing *things = malloc(room * sizeof(Thing));
	rs = 1234567 + F * 991;
	if (single) {
		Thing t = {11.2, 0, v(-.25, 0, 11.2), 2, 1.12, .4};
		things[n++] = t;
		for (int i = 0; i < 5; i++) { Thing b = {27 + i * 3.5, 0, v(-13 + i * 7.1 + rnd() * 2, 0, 27 + (i * 5 % 4) * 3), i + 3, 1, rnd() * 6}; b.z = b.at.z; things[n++] = b; }
	} else for (int r = -5; r <= 6; r++) for (int i = 0; i < 16; i++) {
		double z = 4.6 + i * spacing + (rnd() - .5) * .5, x = (r - .5) * half * 2 + (rnd() - .5) * .35;
		if (F == 0 && rnd() < .05 && i > 1) continue;
		Thing t = {z, 0, v(x, 0, z), (int)(rnd() * KINDS), .92 + .2 * rnd(), rnd() * 6.28};
		things[n++] = t;
	}
	// How far left and right the grass has to go, per meter of depth. The side view needs more.
	double yaw = atan2(FRONT.x, FRONT.z), wide = atan(ASPECT / ZOOM), from = tan(yaw - wide - .05), to = tan(yaw + wide + .05);
	int blades = 190000;
	for (int i = 0; i < blades && n < room; i++) {
		double z = 2.2 + 26 * pow(rnd(), 1.7), x = EYE.x + mixd(from, to, rnd()) * (z + 1);
		double off = fabs(fmod(fabs(x) + half * 3, half * 2) - half) / half;
		// Grass is longer in the tree rows, where the mower can't reach.
		double tall = single ? .5 : ss(.45, .95, off);
		if (rnd() > .55 + .45 * tall) continue;
		Thing t = {z, 1, v(x, 0, z), i, (.035 + .10 * tall) * (.5 + rnd()), rnd()};
		things[n++] = t;
	}
	qsort(things, n, sizeof(Thing), farther);

	for (int i = 0; i < n; i++) {
		Thing t = things[i];
		double dist = len(sub(t.at, EYE)), x0, y0, s0, x1, y1, s1;
		V air = fogcolor(norm(sub(add(t.at, v(0, 1.6, 0)), EYE)));
		if (t.kind == 1) {
			V a = t.at, b = add(a, v((t.turn - .5) * t.size * 1.1, t.size, 0));
			if (!land(a, c.w, c.h, &x0, &y0, &s0) || !land(b, c.w, c.h, &x1, &y1, &s1)) continue;
			V col = mixv(rgb(.30, .27, .16), rgb(.11, .13, .06), h3(t.which, 1, 1));
			col = mixv(mul(col, .75 + .7 * h3(t.which, 2, 1)), air, fogat(dist, 0));
			stroke(&c, x0, y0, .0022 * s0, x1, y1, .0005 * s1, .6, col, 0);
			continue;
		}
		Tree *w = &trees[t.which % KINDS];
		double ca = cos(t.turn) * t.size, sa = sin(t.turn) * t.size;
		for (int pass = 6; pass >= 0; pass--) for (int k = 0; k < w->n; k++) {
			Branch b = w->list[k];
			if (b.level != pass) continue;
			V a = add(t.at, v(b.a.x * ca - b.a.z * sa, b.a.y * t.size, b.a.x * sa + b.a.z * ca)), e = add(t.at, v(b.b.x * ca - b.b.z * sa, b.b.y * t.size, b.b.x * sa + b.b.z * ca));
			if (!land(a, c.w, c.h, &x0, &y0, &s0) || !land(e, c.w, c.h, &x1, &y1, &s1)) continue;
			double fog = fogat(dist + (a.z - t.at.z), a.y);
			V bark = mixv(rgb(.030, .025, .022), rgb(.070, .058, .047), h3(b.level < 2 ? t.which : k, b.level, 3) * .5 + .3 * (b.level > 3));
			// Lichen on the older wood, in short pieces so it has no hard edges.
			int pieces = b.level == 1 || b.level == 2 ? 10 : 1;
			for (int j = 0; j < pieces; j++) {
				double f = (double)j / pieces, g = (j + 1.) / pieces, ra = mixd(b.ra * s0, b.rb * s1, f), rb = mixd(b.ra * s0, b.rb * s1, g);
				V at = mixv(a, e, (f + g) / 2), c1 = bark;
				if (pieces > 1) c1 = mixv(bark, rgb(.085, .09, .066), ss(.46, .78, fbm(at.x * 9, at.y * 9, at.z * 9, 3)) * .8);
				stroke(&c, mixd(x0, x1, f), mixd(y0, y1, f), ra, mixd(x0, x1, g), mixd(y0, y1, g), rb, .75, mixv(c1, air, fog), (GLOWX < 0 ? .5 : -.5) * (1 - fog));
			}
		}
	}
	for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) for (int k = 0; k < 3; k++) {
		double s = 0;
		for (int j = 0; j < 4; j++) s += c.px[((size_t)(y * 2 + j / 2) * c.w + x * 2 + j % 2) * 3 + k];
		out[((size_t)y * W + x) * 3 + k] = s / 4;
	}
	free(c.px); free(things);
	for (int i = 0; i < KINDS; i++) free(trees[i].list);
}

// ── Solid scenes ───────────────────────────────────────────────────────────

static V LIGHT;            // direction to the sun
static double SPREAD;      // how soft its shadows are
static V SUNCOLOR, SKY, WINDOWAT; // WINDOWAT: middle of the window, for indoor scenes
static int INDOORS;
static Canvas SHADE;       // shadow of a tree outside the picture, on the wall z = 0
static const double SHADESIZE = 9; // meters it covers, from (-4.5, -3.5)

static double apple(V p, double r) {
	double q = sqrt(p.x * p.x + p.z * p.z) * (1 + .10 * cl(-p.y / r, -1, 1));
	double body = sqrt(pow(q - r * .35, 2) + p.y * p.y * 1.10) - r * .67;
	return mn(body * .92, limb(p, v(0, r * .45, 0), v(r * .12, r * .95, .02 * r), r * .035, r * .05));
}
static double pear(V p, double s) {
	// The neck leans a little, as it does on a real one.
	p = mul(p, 1 / s);
	double lean = .10 * p.y * p.y;
	V q = v(p.x - lean, p.y, p.z);
	double body = smin(len(sub(q, v(0, .40, 0))) - .40, limb(q, v(0, .62, 0), v(.02, 1.06, 0), .27, .165), .34);
	body = mx(body, -(len(sub(q, v(.02, 1.27, 0))) - .06));
	double stem = limb(p, v(.10, 1.18, 0), v(.21, 1.47, .03), .018, .026);
	return mn(body, stem) * s * .85;
}
static V turned(V p, double yaw, double roll) {
	V q = v(p.x * cos(yaw) - p.z * sin(yaw), p.y, p.x * sin(yaw) + p.z * cos(yaw));
	return v(q.x * cos(roll) + q.y * sin(roll), -q.x * sin(roll) + q.y * cos(roll), q.z);
}

static V LOCAL;  // the point in the hit object's own space, for its texture
static int ITEM; // which apple, board or pear it was
#define PUT(d, m, item, local) { double _d = (d); if (_d < D) { D = _d; mat = (m); ITEM = (item); LOCAL = (local); } }
enum { WALL = 1, GROUND, WOOD, APPLE, PEAR, BOARD, DARK, FRAME, GLASS, SHELF, CRATE, STONE };

static double ladder(V p, V foot, V top, double wide, double narrow, int *rung) {
	V axis = sub(top, foot); double L = len(axis); axis = mul(axis, 1 / L);
	V side = norm(cross(axis, v(0, 0, 1))), q = sub(p, foot);
	double u = dot(q, axis), s = dot(q, side), w = dot(q, cross(axis, side));
	double at = cl(u / L, 0, 1), half = mixd(wide, narrow, at);
	double rail = box(v(fabs(s) - half, u - L / 2, w), v(.020, L / 2, .034)) - .006;
	double k = cl(floor(u / .31 + .5), 1, floor(L / .31) - .4), y = floor(k) * .31;
	double hw = mixd(wide, narrow, y / L), r = limb(v(s, u - y, w), v(-hw, 0, 0), v(hw, 0, 0), .017, .017);
	*rung = r < rail ? (int)k : 0;
	return mn(rail, r) * .95;
}

static double boards(V p, double width, int *which) {
	double k = floor(p.x / width), x = p.x - (k + .5) * width;
	*which = (int)k + 50;
	double out = .006 * h3(*which, 3, 1);
	return box(v(x, 0, p.z + out), v(width / 2 - .0035, 9, .012)) - .003;
}

static const double SHELFTOP = 1.0;

static double solids(V p) {
	double D = 1e9; int k = 0;
	if (F == 2) { // ladder on a painted wall
		PUT(-p.z - .012 * fbm(p.x * 1.6, p.y * 1.6, 2, 3), WALL, 0, p);
		PUT(p.y - .03 * fbm(p.x * 2.2, 5, p.z * 2.2, 3) - .012 * noise(p.x * 24, 1, p.z * 24), GROUND, 0, p);
		double d = ladder(p, v(-.28, .0, -1.02), v(.10, 3.55, -.05), .37, .115, &k);
		PUT(d, WOOD, k, p);
		static const double at[5][3] = {{.62, -.55, .3}, {.79, -.72, 1.9}, {.98, -.40, 4.1}, {-.98, -.62, 2.2}, {1.13, -.86, 5.2}};
		for (int i = 0; i < 5; i++) {
			V q = sub(p, v(at[i][0], .052, at[i][1]));
			if (len(q) > .14) { PUT(len(q) - .06, APPLE, i, q); continue; }
			q = turned(q, at[i][2], 1.1 + .3 * i);
			PUT(apple(q, .042), APPLE, i, q);
		}
	} else if (F == 3) { // shed
		double door = box(sub(p, v(.18, 1.04, 0)), v(.45, 1.04, .2));
		double wall = mx(boards(p, .148, &k), -door);
		PUT(wall, BOARD, k, p);
		// The opening, its frame and the dark inside.
		PUT(1.6 - p.z, DARK, 0, p);
		V f = sub(p, v(.18, 1.06, -.015));
		double frame = mx(box(f, v(.535, 1.13, .032)), -box(sub(f, v(0, -.10, 0)), v(.45, 1.135, .3)));
		PUT(frame - .003, FRAME, 0, p);
		// The door, hinged on the left and open a little.
		V h = sub(p, v(-.265, 0, -.03)); double a = .52;
		V q = v(h.x * cos(a) - h.z * sin(a), h.y, h.x * sin(a) + h.z * cos(a));
		double kk = floor(q.x / .148);
		double leaf = mx(box(v(q.x - (kk + .5) * .148, q.y - 1.05, q.z), v(.0705, 1.01, .013)) - .002, mx(-q.x, q.x - .888));
		PUT(leaf, BOARD, (int)kk + 90, v(q.x + 7, q.y, q.z));
		double ledge = mn(box(sub(q, v(.444, 1.72, -.028)), v(.43, .055, .013)), box(sub(q, v(.444, .38, -.028)), v(.43, .055, .013)));
		PUT(ledge - .002, FRAME, 1, q);
		PUT(limb(q, v(.80, 1.12, -.05), v(.80, .98, -.05), .009, .009), DARK, 1, q);
		PUT(p.y + .07 - .03 * fbm(p.x * 2, 5, p.z * 2, 3) - .010 * noise(p.x * 26, 1, p.z * 26), GROUND, 0, p);
		PUT(box(sub(p, v(.2, -.02, -.33)), v(.56, .055, .22)) - .012 - .004 * noise(p.x * 14, p.y * 14, p.z * 14), STONE, 0, p);
		// Two crates by the door, the top one with apples showing.
		for (int i = 0; i < 2; i++) {
			V c = turned(sub(p, v(-.86 + .03 * i, .145 + .30 * i, -.36)), .10 - .19 * i, 0);
			if (box(c, v(.30, .16, .22)) > .12) { PUT(box(c, v(.30, .16, .22)) - .02, CRATE, 0, c); continue; }
			double side = 1e9;
			for (int s = 0; s < 3; s++) { double y = -.095 + s * .098; side = mn(side, box(v(c.x, c.y - y, fabs(c.z) - .205), v(.285, .040, .007))); side = mn(side, box(v(fabs(c.x) - .285, c.y - y, c.z), v(.008, .040, .20))); }
			side = mn(side, box(v(fabs(c.x) - .268, c.y, fabs(c.z) - .19), v(.016, .142, .014)));
			side = mn(side, box(v(c.x, c.y + .138, c.z), v(.28, .006, .2)));
			PUT(side - .0015, CRATE, i * 10 + (int)floor(c.y / .098 + 2), c);
			if (i == 1) for (int n = 0; n < 15; n++) {
				V o = sub(c, v(-.22 + .11 * (n % 5) + .02 * h3(n, 1, 9), .085 + .028 * h3(n, 2, 9), -.12 + .115 * (n / 5) + .02 * h3(n, 3, 9)));
				if (len(o) > .12) { PUT(len(o) - .06, APPLE, n, o); continue; }
				o = turned(o, 6 * h3(n, 4, 9), 1.4 * (h3(n, 5, 9) - .5));
				PUT(apple(o, .043), APPLE, n, o);
			}
		}
	} else if (F == 4) { // crate from above, on a floor
		double w = .19; k = (int)floor(p.x / w) + 40;
		PUT(box(v(p.x - (k - 40 + .5) * w, p.y + .02 + .002 * h3(k, 1, 1), 0), v(w / 2 - .003, .02, 9)) - .002, BOARD, k, v(p.z, p.x, 0));
		V c = turned(sub(p, v(.0, .13, .0)), .30, 0);
		double near = box(c, v(.32, .16, .22));
		if (near > .15) { PUT(near - .02, CRATE, 0, c); }
		else {
		double side = 1e9; int part = 0;
		for (int s = 0; s < 3; s++) {
			double y = -.085 + s * .085, a = box(v(c.x, c.y - y, fabs(c.z) - .200), v(.300, .034, .008)), b = box(v(fabs(c.x) - .300, c.y - y, c.z), v(.009, .034, .21));
			if (a < side) { side = a; part = s + (c.z > 0 ? 3 : 0); }
			if (b < side) { side = b; part = s + (c.x > 0 ? 9 : 6); }
		}
		double post = box(v(fabs(c.x) - .276, c.y - .004, fabs(c.z) - .178), v(.020, .132, .018));
		if (post < side) { side = post; part = 12; }
		PUT(side - .002, CRATE, part, c);
		PUT(box(v(c.x, c.y + .125, c.z), v(.29, .006, .2)), CRATE, 13, c);
		for (int n = 0; n < 48; n++) {
			int layer = n / 24, i = n % 24, col = i % 6, r = i / 6;
			V at = v(-.228 + .0895 * col + (r % 2) * .018 + (layer ? .022 : 0), layer ? .062 + .020 * h3(n, 7, 2) : -.03, -.138 + .092 * r + (layer ? -.006 : 0));
			at.x += .030 * (h3(n, 1, 2) - .5); at.z += .028 * (h3(n, 2, 2) - .5);
			V o = sub(c, at);
			if (len(o) > .10) { PUT(len(o) - .055, APPLE, n, o); continue; }
			double r0 = .0425 + .005 * h3(n, 6, 2);
			o = turned(o, 6.28 * h3(n, 3, 2), (h3(n, 4, 2) - .5) * 4.6);
			PUT(apple(o, r0), APPLE, n, o);
		}
		}
		static const double loose[3][3] = {{.31, .43, 1.0}, {.41, -.42, 2.4}, {-.445, .36, 4.2}};
		for (int i = 0; i < 3; i++) {
			V o = sub(p, v(loose[i][0], .040, loose[i][1]));
			if (len(o) > .10) { PUT(len(o) - .055, APPLE, 60 + i, o); continue; }
			o = turned(o, loose[i][2], .5 + .5 * i);
			PUT(apple(o, .044), APPLE, 60 + i, o);
		}
	} else { // pears on a shelf
		PUT(-p.z + .42 - .004 * fbm(p.x * 5, p.y * 5, 2, 3), WALL, 0, p);
		V s = sub(p, v(0, SHELFTOP - .12, .10));
		PUT(box(s, v(3, .12, .33)) - .004, SHELF, 0, p);
		// x, z, size, yaw, roll
		static const double many[5][5] = {{-.255, .10, .115, .4, 0}, {-.085, .02, .128, 2.6, 0}, {.075, .13, .108, 4.0, 0}, {.262, -.02, .112, 0.35, 1.72}, {0, 0, 0, 0, 0}}, one[1][5] = {{.0, .02, .135, 5.4, 0}};
		int count = F == 5 ? 4 : 1;
		for (int i = 0; i < count; i++) {
			const double *t = F == 5 ? many[i] : one[i];
			V base = v(t[0], SHELFTOP + (t[4] ? t[2] * .385 : -.004), t[1]), q = sub(p, base);
			if (len(sub(q, v(0, t[2] * .6, 0))) > t[2] * 1.7) { PUT(len(sub(q, v(0, t[2] * .6, 0))) - t[2] * 1.45, PEAR, i, q); continue; }
			q = turned(q, t[3], t[4]);
			if (t[4]) q.y += t[2] * .42;
			PUT(pear(q, t[2]), PEAR, i, mul(q, 1 / t[2]));
		}
	}
	return D;
}

static double hit(V o, V d, double most) {
	double t = .002;
	for (int i = 0; i < 260; i++) {
		double h = solids(add(o, mul(d, t)));
		if (h < .00025 * (1 + t)) return t;
		t += h * .92;
		if (t > most) return -1;
	}
	return t < most ? t : -1;
}
static V facing(V p) {
	double e = .0007; int m = mat, item = ITEM; V l = LOCAL;
	double d = solids(p);
	V n = v(solids(v(p.x + e, p.y, p.z)) - d, solids(v(p.x, p.y + e, p.z)) - d, solids(v(p.x, p.y, p.z + e)) - d);
	mat = m; ITEM = item; LOCAL = l;
	return norm(n);
}

/** Wood grain along y, for boards, rails and slats. */
static double grained(double along, double across, double deep, int which) {
	double wave = fbm(along * 1.4, across * 9, which * 3.7, 3);
	return fbm(along * 2.2 + which * 9.1, (across + deep) * 95 + wave * 9, which * 1.3, 4);
}

static V paint(V p, V n, int m, double *gloss) {
	V q = LOCAL; int i = ITEM;
	*gloss = 0;
	double a = fbm(p.x * 1.1, p.y * 1.1, p.z * 1.1 + 4, 5), b = fbm(p.x * 9, p.y * 9, p.z * 9, 4), speck = noise(p.x * 170, p.y * 170, p.z * 170);
	if (m == WALL && F == 2) {
		double streak = fbm(p.x * 7, p.y * .55, 9, 4), edge = 1.02 + .012 * (noise(p.x * 9, 3, 3) - .5);
		V top = mixv(rgb(.545, .375, .225), rgb(.62, .475, .325), ss(.3, .7, a));
		top = mixv(top, rgb(.42, .31, .22), ss(.52, .78, streak) * .55);
		V low = mixv(rgb(.175, .235, .225), rgb(.26, .315, .29), ss(.3, .7, a * .6 + b * .4));
		// Paint has come off the lower part here and there.
		low = mixv(low, rgb(.50, .40, .30), ss(.60, .66, fbm(p.x * 2.6 + 3, p.y * 3.4, 1, 5)));
		V c = mixv(low, top, ss(edge - .006, edge + .006, p.y));
		c = mixv(c, rgb(.24, .20, .15), ss(.32, .0, p.y + .25 * (b - .5)) * .6);
		return mul(c, .90 + .22 * (b - .5) + .10 * (speck - .5));
	}
	if (m == WALL) return mul(mixv(rgb(.235, .255, .225), rgb(.30, .315, .275), ss(.3, .7, a)), .96 + .14 * (b - .5) + .05 * (speck - .5));
	if (m == GROUND) return mul(mixv(rgb(.36, .29, .21), rgb(.25, .21, .145), ss(.35, .65, a * .5 + b * .5)), .85 + .4 * (speck - .5) + .3 * (b - .5));
	if (m == STONE) return mul(rgb(.33, .32, .29), .8 + .5 * (b - .5) + .2 * (speck - .5));
	if (m == WOOD) return mul(mixv(rgb(.40, .34, .265), rgb(.27, .235, .195), ss(.35, .65, fbm(p.x * 60, p.y * 5, p.z * 60, 4))), .9 + .15 * (speck - .5));
	if (m == BOARD) {
		double g = grained(q.y, q.x, 0, i), tone = h3(i, 2, 7), worn = ss(.50, .66, fbm(q.x * 3.2 + i * 2.3, q.y * .9, 3, 5));
		if (F == 4) {
			double line = fbm(q.x * 1.3 + i * 9.1, q.y * 85 + 2.5 * fbm(q.x * .9, q.y * 4, i, 2), i * 1.7, 4), scuff = fbm(q.x * 5, q.y * 9, i, 5);
			return mul(mixv(mixv(rgb(.150, .132, .112), rgb(.092, .079, .067), ss(.25, .75, line)), rgb(.20, .18, .155), ss(.55, .75, scuff) * .5), .78 + .5 * tone);
		}
		V green = mul(mixv(rgb(.165, .225, .185), rgb(.215, .27, .215), tone), .85 + .4 * (g - .45));
		V bare = mul(mixv(rgb(.34, .30, .25), rgb(.21, .185, .155), g), 1);
		return mixv(green, bare, mx(worn, ss(.35, -.05, p.y) * ss(.35, .55, g)) * .85);
	}
	if (m == FRAME) return mul(mixv(rgb(.47, .45, .39), rgb(.30, .27, .22), ss(.52, .70, fbm(q.x * 14, q.y * 6, 3, 4))), .95 + .1 * (speck - .5));
	if (m == DARK) return rgb(.012, .011, .010);
	if (m == SHELF) return mul(mixv(rgb(.31, .235, .165), rgb(.165, .118, .078), ss(.28, .72, grained(q.x, q.z, q.y, 2))), .95);
	if (m == CRATE) {
		double along = fabs(n.x) > fabs(n.z) ? q.z : q.x, g = grained(along, q.y, q.z, i + 3);
		return mul(mixv(rgb(.50, .405, .285), rgb(.31, .235, .155), ss(.28, .7, g)), .78 + .34 * h3(i, 4, 4));
	}
	if (m == APPLE) {
		double r = sqrt(q.x * q.x + q.z * q.z), R = .044, turn = atan2(q.z, q.x);
		if (r < .008 && q.y > .015) return rgb(.10, .07, .045);
		*gloss = .42;
		double streak = noise(turn * 9 + i, q.y * 30, i) * .6 + noise(turn * 24 + i, q.y * 14, i * 3) * .4;
		double blush = ss(.12, .74, h3(i, 5, 5) * .35 + .5 * (fbm(q.x * 22 + i, q.y * 22, q.z * 22, 3)) + .30 * streak + .10);
		V yellow = mixv(rgb(.47, .35, .12), rgb(.35, .36, .13), h3(i, 6, 5)), red = mixv(rgb(.31, .055, .038), rgb(.20, .028, .028), h3(i, 7, 5));
		V c = mixv(yellow, red, blush);
		c = mixv(c, rgb(.36, .30, .12), ss(.45, .18, r / R) * .8);
		// Pale dots.
		if (noise(q.x * 520, q.y * 520, q.z * 520) > .86) c = mixv(c, rgb(.62, .46, .28), .35);
		return c;
	}
	if (m == PEAR) {
		if (q.y > 1.19) return rgb(.095, .065, .040);
		*gloss = .22;
		double r1 = fbm(q.x * 3 + i * 5, q.y * 3, q.z * 3, 5), dots = noise(q.x * 42, q.y * 42, q.z * 42 + i);
		V c = mixv(rgb(.415, .375, .095), rgb(.30, .325, .090), ss(.35, .65, r1));
		if (i == 1) c = mixv(c, rgb(.44, .235, .085), ss(-.1, .7, q.x + .3 * (r1 - .5)) * .75);
		if (i == 2) c = mixv(rgb(.33, .205, .095), rgb(.40, .275, .13), r1);
		// Russet around the stem and speckles all over.
		c = mixv(c, rgb(.30, .19, .085), mx(ss(1.02, 1.17, q.y + .12 * (r1 - .5)), ss(.10, .02, q.y)) * .8);
		return mixv(c, rgb(.20, .125, .055), ss(.70, .82, dots) * .5);
	}
	return rgb(.5, .5, .5);
}

static double treeshade(V p) {
	if (!SHADE.px) return 1;
	V q = sub(p, mul(LIGHT, p.z / LIGHT.z));
	double x = (q.x + SHADESIZE / 2) / SHADESIZE * SHADE.w, y = (q.y + 3.5) / SHADESIZE * SHADE.h;
	int i = floor(x), j = floor(y);
	if (i < 0 || j < 0 || i >= SHADE.w - 1 || j >= SHADE.h - 1) return 1;
	double f = x - i, g = y - j;
	#define AT(a, b) SHADE.px[((size_t)(b) * SHADE.w + (a)) * 3]
	return 1 - mixd(mixd(AT(i, j), AT(i + 1, j), f), mixd(AT(i, j + 1), AT(i + 1, j + 1), f), g);
}

/** Light arriving straight from the sun or the window. `u` and `w` spread the samples. */
static V direct(V p, V n, double u, double w, V *toward) {
	if (INDOORS) {
		V at = add(WINDOWAT, v(0, (u - .5) * 1.25, (w - .5) * .95)), d = sub(at, p);
		double dist = len(d); d = mul(d, 1 / dist); *toward = d;
		double c = dot(n, d); if (c <= 0) return v(0, 0, 0);
		double open = mx(d.x * -1, 0);
		if (hit(add(p, mul(n, .0015)), d, dist) > 0) return v(0, 0, 0);
		return mul(SUNCOLOR, c * open / (dist * dist));
	}
	V l = norm(add(LIGHT, mul(v(u - .5, rnd() - .5, w - .5), SPREAD))); *toward = l;
	double c = dot(n, l); if (c <= 0) return v(0, 0, 0);
	if (hit(add(p, mul(n, .0015)), l, 12) > 0) return v(0, 0, 0);
	return mul(SUNCOLOR, c * treeshade(p));
}
static V bump(V p, V n, int m) {
	double k = m == WALL ? .10 : m == GROUND ? .35 : m == BOARD ? .10 : m == STONE ? .3 : m == PEAR ? .012 : 0, s = m == PEAR ? 60 : 42;
	if (!k) return n;
	return norm(add(n, mul(v(noise(p.x * s, p.y * s, p.z * s) - .5, noise(p.x * s + 9, p.y * s, p.z * s) - .5, noise(p.x * s, p.y * s + 7, p.z * s) - .5), k)));
}
static V skyward(V d) { return mul(SKY, .55 + .45 * cl(d.y, 0, 1)); }

static V seen(V o, V d, double u, double w) {
	double t = hit(o, d, 14);
	if (t < 0) return skyward(d);
	int m = mat; V p = add(o, mul(d, t)), n = facing(p);
	double gloss; V color = paint(p, n, m, &gloss); n = bump(p, n, m);
	V l, sun = direct(p, n, u, w, &l), sum = tint(color, sun);
	if (gloss > 0) {
		V h = norm(sub(l, d));
		double f = .04 + .96 * pow(1 - cl(-dot(n, d), 0, 1), 5);
		sum = add(sum, mul(sun, gloss * .30 * pow(mx(dot(n, h), 0), gloss > .4 ? 34 : 18)));
		sum = add(sum, mul(skyward(sub(d, mul(n, 2 * dot(d, n)))), f * gloss * (INDOORS ? .15 : .5)));
	}
	// One bounce, in a direction chosen by how much it would matter.
	double a = 2 * M_PI * rnd(), r = sqrt(rnd());
	V x = norm(cross(fabs(n.y) < .9 ? v(0, 1, 0) : v(1, 0, 0), n)), y = cross(n, x);
	V b = norm(add(add(mul(x, r * cos(a)), mul(y, r * sin(a))), mul(n, sqrt(1 - r * r))));
	V from = add(p, mul(n, .0015));
	double s = hit(from, b, 6);
	V got;
	if (s < 0) got = skyward(b);
	else {
		int m2 = mat; V p2 = add(from, mul(b, s)), n2 = facing(p2), l2; double g2;
		V c2 = paint(p2, n2, m2, &g2);
		got = tint(c2, add(direct(p2, n2, rnd(), rnd(), &l2), mul(SKY, INDOORS ? .5 : .35)));
	}
	return add(sum, tint(color, got));
}

/** The shadow of a tree that stands between the sun and the wall. */
static void shadow(V at, double size, unsigned seed, double leaves) {
	if (!SHADE.px) SHADE = canvas(2250, 2250);
	Tree t = tree(seed, 6);
	double k = SHADE.w / SHADESIZE;
	for (int i = 0; i < t.n; i++) {
		Branch b = t.list[i];
		V a = add(at, mul(b.a, size)), e = add(at, mul(b.b, size));
		double far = a.z / LIGHT.z, soft = mx(1.2, far * .0075 * k);
		a = sub(a, mul(LIGHT, a.z / LIGHT.z)); e = sub(e, mul(LIGHT, e.z / LIGHT.z));
		#define TO(q) (q.x + SHADESIZE / 2) * k, (q.y + 3.5) * k
		stroke(&SHADE, TO(a), b.ra * size * k, TO(e), b.rb * size * k, soft, v(1, 1, 1), 0);
		if (b.level > 3 && rnd() < leaves) {
			double turn = rnd() * 6.28, r = .017 + .014 * rnd();
			V tip = add(e, v(cos(turn) * .06, sin(turn) * .06, 0));
			stroke(&SHADE, TO(e), r * k, TO(tip), r * .5 * k, soft, v(1, 1, 1), 0);
		}
	}
	free(t.list);
}

/** Linear light to a print: a soft shoulder, muted color, and the same grain as the other series. */
static void develop(const float *in, int W, int H, double exposure) {
	printf("P6\n%d %d\n255\n", W, H);
	int longest = W > H ? W : H;
	for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
		const float *q = in + ((size_t)y * W + x) * 3;
		double dx = (x - W / 2.) / longest, dy = (y - H / 2.) / longest, fall = 1 - .55 * (dx * dx + dy * dy), c[3];
		for (int k = 0; k < 3; k++) { double z = mx(q[k], 0) * exposure * fall; z = z * (2.51 * z + .03) / (z * (2.43 * z + .59) + .14); c[k] = pow(cl(z, 0, 1), 1 / 2.2); }
		double grey = c[0] * .3 + c[1] * .59 + c[2] * .11, g = grain(x, y, longest / 1200.) * .05 * (1 - fabs(grey - .45));
		for (int k = 0; k < 3; k++) {
			double z = mixd(grey, c[k], .80);
			// Warm paper: blacks aren't quite black and whites aren't quite white.
			z = .030 + z * (k == 2 ? .915 : k == 1 ? .930 : .940);
			putchar((int)(cl(z + g, .02, .975) * 255 + .5));
		}
	}
}

static int orchard(int W, int H, int AA) {
	float *im = calloc((size_t)W * H * 3, sizeof(float));
	ASPECT = (double)W / H;
	if (F == 0 || F == 1 || F == 7) { fogscene(W, H, im); develop(im, W, H, .95); return 0; }
	double exposure = 1;
	INDOORS = F == 5 || F == 6;
	if (F == 2) {
		look(v(.10, 1.55, -6.2), v(.10, 1.74, 0), 2.92, 0);
		LIGHT = norm(v(-.62, .66, -.58)); SPREAD = .016; SUNCOLOR = rgb(3.3, 2.75, 2.05); SKY = rgb(.42, .52, .66);
		shadow(v(-3.0, .4, -3.2), 1.25, 77, .55); shadow(v(-4.4, .9, -4.3), 1.2, 41, .5);
		exposure = .62;
	} else if (F == 3) {
		look(v(-.12, 1.22, -5.6), v(-.12, 1.16, 0), 3.9, 0);
		LIGHT = norm(v(.66, .72, -.50)); SPREAD = .016; SUNCOLOR = rgb(3.4, 2.9, 2.25); SKY = rgb(.42, .52, .66);
		shadow(v(3.3, .5, -2.7), 1.3, 23, .30);
		exposure = .72;
	} else if (F == 4) {
		look(v(.0, 2.3, .0), v(.0, 0, .0), 3.9, .0);
		LIGHT = norm(v(-.72, .60, .42)); SPREAD = .05; SUNCOLOR = rgb(2.7, 2.35, 1.85); SKY = rgb(.34, .40, .48);
		exposure = .80;
	} else {
		if (F == 5) look(v(.02, 1.24, -1.75), v(.02, 1.178, .1), 4.75, 0); else look(v(.03, 1.20, -1.35), v(.03, 1.142, .1), 5.3, 0);
		WINDOWAT = v(-1.75, 1.75, -.55); SUNCOLOR = rgb(8.2, 8.0, 7.4); SKY = rgb(.030, .034, .038);
		exposure = F == 5 ? .92 : .80;
	}
	for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
		V sum = v(0, 0, 0); double turn = h3(x, y, 1), slide = h3(x, y, 2);
		for (int j = 0; j < AA; j++) for (int i = 0; i < AA; i++) {
			V d = ray((x + (i + rnd()) / AA) / W, (y + (j + rnd()) / AA) / H);
			double u = (i + rnd()) / AA + turn, w = (j + rnd()) / AA + slide;
			V c = seen(EYE, d, u - floor(u), w - floor(w));
			sum = add(sum, v(mn(c.x, 4), mn(c.y, 4), mn(c.z, 4)));
		}
		float *q = im + ((size_t)y * W + x) * 3;
		q[0] = sum.x / (AA * AA); q[1] = sum.y / (AA * AA); q[2] = sum.z / (AA * AA);
	}
	develop(im, W, H, exposure);
	return 0;
}
