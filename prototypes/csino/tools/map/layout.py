# PROTOTYPE - NOT FOR PRODUCTION
# The map's plan, one source for the 3D model (build.py), the walk grid (nav.py) and the floor's paint (floor.py, ../skin.py).
# Drawn by hand to sizes measured on Dust 2 (lane lengths and widths, floor heights, places of crates and barrels; the person's
# choice, 2026-12-25). Nothing is imported from Valve's files. Written in the measuring frame: metres, x east, z south; the game's
# frame is that plus OX, OZ. Heights are the same in both.
import math
import shapely
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from shapely.affinity import translate, rotate

OX, OZ = 16.0, 79.4                 # measuring frame -> game frame
W, H_ = 66.0, 96.0                  # size of the map's picture and grid, m
PPM = 157.3 / 6                     # floor picture: pixels a metre
WALL_T, WALL_H = 0.53, 4.8
UP, DN = 2.4, -3.2                  # the site and the catwalk; the lower middle and the passage under the catwalk
def G(p): return translate(p, OX, OZ)
def lerp(v, a, ha, b, hb): t = min(1, max(0, (v - a) / (b - a))); return ha + (hb - ha) * t
def pw(v, pts):                     # a line through points (v, height)
    for (a, ha), (b, hb) in zip(pts, pts[1:]):
        if v <= b: return lerp(v, a, ha, b, hb)
    return pts[-1][1]

BRIDGE = (6.7, -65.0, 13.3, -51.5)  # the catwalk passes over the passage here
BLOCK = Polygon([(-9.7, -5.8), (-8.2, -7.3), (1.7, -7.3), (3.2, -5.8), (3.2, 6.4), (2.5, 6.6), (2.5, 10.7), (1, 12.2), (-7.5, 11.6), (-9.2, 10), (-9.2, 5), (-9.7, 5)])
ALONG = [(-78.2, 3.1), (-70.5, 2.7), (-58.5, 0), (-19.9, 0)]    # the rise from Long to the site
def goose(x, z): return lerp(x, 31, lerp(z, -73, 3.2, -70.8, 2.5), 35, pw(z, ALONG))
def flat(h): return lambda x, z: h
# name, shape, height, paint; the first that holds a point wins
AREAS = [
    ('tunnel', unary_union([box(-8.3, -58.5, 0.6, -50.6), box(0.5, -58.6, 13.3, -51.5), Polygon([(-0.7, -58.5), (1.7, -61), (1.7, -65), (13.3, -65), (13.3, -58.4)])]), flat(DN), 'cobble'),
    ('tunnel_exit', unary_union([box(13.2, -61, 22.8, -52), box(22.7, -61, 26, -51.3)]), lambda x, z: lerp(x, 13.5, DN, 24.5, 0), 'cobble'),
    ('mid_top', box(-15, -67, -8.2, -42), lambda x, z: pw(z, [(-67, -2.0), (-60, DN)]), 'cobble'),
    ('mid', unary_union([box(-13.1, -42.1, -8.2, -39), box(-13, -39.1, -6.5, -19.7)]), lambda x, z: pw(z, [(-32.5, DN), (-20, 0)]), 'cobble'),
    ('stairs', box(6.7, -45.2, 10.3, -41.8), lambda x, z: UP - UP / 8 * min(8, max(0, math.ceil((z + 45.2) / 3.4 * 8 - 1e-6))), 'tile'),
    ('site', unary_union([box(6.7, -70.8, 32.3, -61), box(26, -61.2, 32.3, -58.7), box(6.7, -61.2, 13.3, -45.2)]), flat(UP), 'tile'),
    ('goose', box(26, -78.2, 40.1, -70.7), goose, 'sand'),
    ('ramp_long', box(32.2, -70.8, 41.4, -58.5), lambda x, z: pw(z, ALONG), 'cobble'),
    ('pit', box(32.2, -19.9, 40.7, -4.8), lambda x, z: pw(z, [(-19.9, 0), (-18, -0.9), (-10, -3.8), (-5, -4.6)]), 'cobble'),
    ('ledge', box(40.7, -19.9, 45.4, -7.6), lambda x, z: 1.4 / 5 * min(5, max(0, math.ceil((z + 19.6) / 2 * 5))) , 'tile'),
    ('kerbs', unary_union([box(-6.51, -39.0, -5.69, -19.4), box(31.79, -19.7, 32.21, -5.1)]), flat(0.0), 'sand'),           # under the kerbs that part two floors (LOW): no wall there, a man looks over
    ('ground', unary_union([
        box(25.9, -58.8, 41, -51.3), box(31.3, -58.8, 41, -19.7),                                                        # Long and the crossing
        Polygon([(40.9, -58), (45.8, -58), (45.8, -45.6), (42.7, -45.6), (41, -42.5), (40.9, -42.5)]),                     # the car's niche
        box(40.9, -26.3, 47.6, -19.8), box(40.9, -26.3, 49, -24.2),                                                       # the lower niche
        Polygon([(23, -19.8), (31.8, -19.8), (31.8, -5.1), (24, -5.1), (24, -18.2)]),                                     # the side yard over the pit
        box(13, -31, 32, -19.7), box(14.2, -19.8, 18.2, -18.2), box(13, -18.3, 19.5, -8), box(14.2, -8.1, 18.2, -6.5),      # the blue room, the long doors
        Polygon([(-5.7, -39), (-3.3, -39), (-3.3, -40.7), (1.8, -40.7), (1.8, -39), (6.7, -39), (6.7, -45.2), (13, -45.2), (13, -34.2), (7, -34), (-1.7, -33.7), (-3.2, -32.2), (-3.2, -13.8), (-5.7, -13.8)]),  # short
        Polygon([(-13, -19.9), (-6.4, -19.9), (-6.4, -19.4), (-5.8, -19.4), (-5.8, -19.9), (-3.2, -19.9), (-3.2, -13.8), (-1.7, -12.3), (12.3, -12.1), (12.3, -6.6), (19.7, -6.6), (19.7, 10.6), (9.8, 10.6), (9.8, 15.6), (-13, 15.6)]).difference(BLOCK),
    ]), flat(0.0), 'sand'),
]
inner_m = unary_union([a[1] for a in AREAS]).buffer(0.01).buffer(-0.01)   # measuring frame
def h_m(x, z):
    p = shapely.Point(x, z)
    for _, poly, f, _ in AREAS:
        if poly.covers(p): return f(x, z)
    return None
def height(X, Z, near=0.0):
    """Floor under a point of the game's frame; the lower one under the catwalk. Off the floor: `near`."""
    h = h_m(X - OX, Z - OZ); return near if h is None else h
inner = G(inner_m)
bridge = (BRIDGE[0] + OX, BRIDGE[1] + OZ, BRIDGE[2] + OX, BRIDGE[3] + OZ)

# Crates and barrels, where they stand on Dust 2: kind, x, z, size x, size z, turn (degrees, x towards z), bottom, top.
# painted / wood: the big shipping crates; fruit: small stacked boxes.
CRATES = [
    ('painted', 26.45, -63.55, 1.84, 3.63, 6, UP, 4.3), ('painted', 31.0, -63.77, 1.69, 1.69, 0, UP, 4.33),               # the site
    ('wood', 15.72, -69.8, 1.86, 1.86, 0, UP, 4.3), ('wood', 15.64, -69.69, 1.68, 1.69, 0, 4.3, 5.93),
    ('wood', 17.75, -69.78, 2.1, 2.05, 0, UP, 4.32), ('wood', 17.3, -69.77, 1.2, 1.93, 0, 4.32, 6.18),
    ('wood', 32.95, -60.89, 0.86, 1.88, 0, 0.35, 2.23),                                                                  # foot of the site's wall on Long
    ('wood', 11.81, -50.77, 1.9, 1.86, 0, UP, 3.36),                                                                     # catwalk
    ('painted', 17.2, -60.1, 2.02, 1.86, 0, -2.2, 0.15), ('painted', 15.2, -60.05, 1.88, 1.86, 0, -2.75, -0.58), ('wood', 14.95, -60.0, 1.9, 1.7, 0, -0.58, 0.72), # the pile under the site
    ('wood', 14.93, -60.3, 1.91, 0.97, 8, 0.72, 1.66), ('painted', 18.75, -60.45, 1.05, 0.95, 0, -1.75, 0.66), ('painted', 15.1, -58.6, 2.07, 1.05, 0, -2.75, -1.3), ('painted', 17.3, -58.6, 1.95, 1.05, 0, -2.2, -0.27),
    ('painted', 0.96, -58.38, 2.6, 2.6, 45, DN, -1.45), ('painted', -4.72, -57.0, 1.86, 1.86, 0, DN, -1.41), ('painted', -4.0, -57.5, 1.9, 1.9, 5, -1.41, 0.42), # the passage
    ('painted', -2.85, -51.65, 1.95, 1.95, 0, DN, 0.05), ('painted', -9.05, -62.85, 1.45, 1.49, 8, -2.65, -1.35), ('painted', -9.05, -62.75, 1.4, 1.4, 3, -1.35, -0.44),
    ('wood', -7.75, -36.2, 2.45, 2.65, 0, DN, -1.5), ('wood', -8.55, -35.45, 0.83, 0.81, 2, -1.5, -0.76), ('wood', -7.45, -36.7, 1.6, 1.6, 0, -1.5, -0.74),       # by the middle doors
    ('painted', 11.88, -35.3, 2.06, 1.98, 0, 0, 1.89),                                                                   # short
    ('wood', 23.75, -29.95, 1.86, 1.9, 1, 0, 0.93), ('painted', 19.89, -29.4, 2.01, 2.04, 0, 1.9, 3.82),                    # the blue room; the second stands on the skip
    ('painted', 17.54, -16.2, 2.11, 2.65, 0, 0, 2.85), ('painted', 18.55, -16.5, 1.85, 2.75, 0, 0, 1.92),                   # between the long doors
    ('wood', 44.6, -25.75, 1.65, 0.86, 0, 0, 1.63), ('fruit', 48.3, -25.4, 1.2, 1.25, 3, 0, 1.56),                         # the lower niche
    ('wood', 4.27, 1.17, 1.86, 1.86, 20, 0, 2.02), ('wood', 4.32, 3.23, 1.86, 1.86, 4, 0, 1.13), ('fruit', 18.95, 9.9, 1.15, 1.18, 5, 0, 1.72), # the attack's yard
    ('painted', -12.0, 2.95, 1.86, 2.96, 0, 0, 1.76), ('painted', -12.15, 2.83, 1.12, 1.88, 15, 1.76, 2.72), ('wood', -12.4, 4.95, 1.0, 0.95, 4, 0, 1.75),
]
BARRELS = [(21.02, -20.45), (-5.82, -14.25), (-5.05, -14.25), (5.76, -11.75), (3.75, -1.74)]                              # r 0.39, h 1.15
CARS = [('Car_Long', 42.97, -51.65, 15), ('Car_OutsideLong', 16.89, 1.52, 15)]                                            # turn the other way round (towards north)
SKIP = (20.54, -29.22, 4.6, 3.0, 1.9)                                                                                      # x, z, sizes, height
# low walls: name, x0, z0, x1, z1, bottom, top
LOW = [('SiteCurb_South', 13.0, -61.35, 26.35, -60.95, UP, 3.2), ('SiteCurb_Corner', 25.95, -61.0, 26.35, -58.6, UP, 3.2), ('SiteCurb_Edge', 25.95, -58.95, 32.45, -58.55, UP, 3.2),
       ('SiteCurb_Long', 32.05, -71.2, 32.45, -58.6, UP, 3.2), ('SiteCurb_Catwalk', 13.05, -61.3, 13.45, -51.5, UP, 3.2),
       ('MidKerb', -6.5, -39.0, -5.8, -19.4, -0.3, 0.8),                                          # Short looks over it down into the middle
       ('PitParapet_West', 31.75, -19.7, 32.25, -5.0, -0.3, 0.8), ('PitParapet_East', 40.5, -19.4, 40.9, -7.6, 0, 2.0)]
# The outer walls stand WALL_H over the floor beside them, but on Dust 2 some are lower, and in two places there is none: there our map
# ends, and a kerb marks it. Box, height of the wall's top.
WALL_TOPS = [((-16, -61.9, -14.9, -53), DN + 0.8), ((-14, -18.2, -12.9, -5), 0.8),                                          # open to the west: the middle and the attack's side of it
             ((-16, -69, -7, -61.9), 2.4), ((25, -80, 41, -78.1), 6.5), ((45.7, -57.4, 47, -46.2), 3.2),                     # north of the middle, the fence behind Goose, the car's niche
             ((47.5, -27, 50, -19), 3.0), ((19.6, -5.9, 21, 10), 3.2), ((11, -26.3, 13.1, -20.4), 3.2), ((13.5, -32, 18, -30.9), 3.2)] # the lower niche, the attack's yard, the blue room west and north
# door pairs: hinge x, hinge x, z
DOORS = [('mid', -13.1, -8.2, -41.6, DN, 3.0), ('long_in', 14.2, 18.2, -18.9, 0, 3.0), ('long_out', 14.2, 18.2, -7.5, 0, 3.0)]
def crate_poly(x, z, w, d, turn, grow=0.0): return G(rotate(box(x - w / 2 - grow, z - d / 2 - grow, x + w / 2 + grow, z + d / 2 + grow), turn, origin=(x, z)))
