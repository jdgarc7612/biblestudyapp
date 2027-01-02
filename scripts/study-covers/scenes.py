"""
Cover art for guided studies: one illustrated scene per study, drawn as SVG in code.

Run, from the repo root:
  python3 scripts/study-covers/scenes.py          # one SVG per study in scripts/study-covers/out/
  node scripts/study-covers/render.mjs            # out/*.svg -> out/*.png at 1200x675 (needs @resvg/resvg-js)
  python3 scripts/study-covers/scenes.py --jpg    # out/*.png -> assets/study-covers/<id>.jpg
lib/plan-covers.ts maps study ids to those files.

To add a study: write a function that returns the scene's SVG body (viewBox 0 0 400 225),
add it to SCENES under the study's id, run both scripts, and add the id to lib/plan-covers.ts.
Keep scenes free of faces: people, where shown, are small silhouettes.
"""
import math
import os
import random

W, H = 400, 225
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

GRAIN = (
    '<filter id="grain" x="0" y="0" width="100%" height="100%">'
    '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>'
    '<feColorMatrix type="saturate" values="0"/></filter>'
)


# ---------- helpers ----------

def lin(id_, stops, x2=0, y2=1):
    s = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id_}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def rad(id_, color, inner=0.9, cx=0.5, cy=0.5, r=0.5):
    return (
        f'<radialGradient id="{id_}" cx="{cx}" cy="{cy}" r="{r}">'
        f'<stop offset="0" stop-color="{color}" stop-opacity="{inner}"/>'
        f'<stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient>'
    )


def ridge(base, amp, seed, color, freq=1.0, opacity=1.0, x0=0, x1=W, bottom=H, tilt=0.0):
    """A soft hill line from x0 to x1, filled down to `bottom`."""
    r = random.Random(seed)
    waves = [(r.uniform(0.6, 1.6) * freq, r.uniform(0, 6.28), r.uniform(0.4, 1.0)) for _ in range(3)]
    norm = sum(a for _, _, a in waves)
    pts = []
    x = x0
    while x <= x1:
        t = x / W
        y = base + tilt * (t - 0.5) * 2 + amp * sum(a * math.sin(t * 6.28 * f + p) for f, p, a in waves) / norm
        pts.append(f"{x:.1f} {y:.1f}")
        x += 4
    return f'<path d="M{x0} {bottom} L{" L".join(pts)} L{x1} {bottom}Z" fill="{color}" opacity="{opacity}"/>'


def stars(seed, n, ymax, color="#FFF6E0", xmin=0, xmax=W):
    r = random.Random(seed)
    out = []
    for _ in range(n):
        x, y = r.uniform(xmin, xmax), r.uniform(2, ymax)
        s = r.choice([0.4, 0.5, 0.6, 0.8, 1.1])
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{s}" fill="{color}" opacity="{r.uniform(0.4, 1):.2f}"/>')
    return "".join(out)


def olive(x, y, s, leaf, trunk):
    return (
        f'<g><path d="M{x} {y} q{-1*s} {-6*s} {1*s} {-12*s} q{1.5*s} {-3*s} {-1*s} {-6*s}" stroke="{trunk}" '
        f'stroke-width="{1.8*s:.1f}" fill="none" stroke-linecap="round"/>'
        f'<ellipse cx="{x-6*s:.1f}" cy="{y-17*s:.1f}" rx="{9*s:.1f}" ry="{5*s:.1f}" fill="{leaf}"/>'
        f'<ellipse cx="{x+6*s:.1f}" cy="{y-19*s:.1f}" rx="{8*s:.1f}" ry="{5.5*s:.1f}" fill="{leaf}"/>'
        f'<ellipse cx="{x:.1f}" cy="{y-24*s:.1f}" rx="{7*s:.1f}" ry="{5*s:.1f}" fill="{leaf}"/></g>'
    )


def person(x, y, s, color):
    """A tiny silhouette standing at (x, y)."""
    return (
        f'<g fill="{color}"><circle cx="{x:.1f}" cy="{y-7.5*s:.1f}" r="{1.6*s:.2f}"/>'
        f'<path d="M{x-2.2*s:.1f} {y:.1f} Q{x:.1f} {y-11*s:.1f} {x+2.2*s:.1f} {y:.1f}Z"/></g>'
    )


def shimmer(cx, y0, widths, color, step=6):
    return "".join(
        f'<rect x="{cx-w/2:.0f}" y="{y0+i*step}" width="{w:.0f}" height="1.5" rx="0.75" fill="{color}" '
        f'opacity="{max(0.1, 0.8-i*0.07):.2f}"/>'
        for i, w in enumerate(widths)
    )


def grain():
    return f'<rect width="{W}" height="{H}" filter="url(#grain)" opacity="0.12" style="mix-blend-mode:overlay"/>'


def wave_band(y, amp, color, phase=0):
    d = f"M0 {y}"
    for i in range(9):
        x = i * 50
        d += f" Q{x+12+phase} {y-amp} {x+25} {y} T{x+50} {y}"
    return f'<path d="{d} V{H} H0Z" fill="{color}"/>'


# ---------- scenes ----------

def psalms_of_comfort():
    """Still water at dusk: Psalm 23's quiet waters."""
    r = random.Random(3)
    reeds = "".join(
        f'<path d="M{x:.1f} 225 Q{x+r.uniform(-3,3):.1f} {225-h*0.6:.1f} {x+r.uniform(-6,6):.1f} {225-h:.1f}" '
        f'stroke="#141C2C" stroke-width="{r.uniform(1.2,2.2):.1f}" fill="none" stroke-linecap="round"/>'
        for x, h in [(14 + i * 5 + r.uniform(-2, 2), r.uniform(40, 80)) for i in range(14)]
    )
    return f"""<defs>{lin("sky", [(0,"#1F2B4D"),(0.55,"#B9735E"),(1,"#F4C690")])}
{lin("water", [(0,"#E7B489"),(0.35,"#8F6E78"),(1,"#1D2844")])}{rad("sun","#FFF0CC")}{GRAIN}</defs>
<rect width="400" height="140" fill="url(#sky)"/>
<circle cx="292" cy="126" r="70" fill="url(#sun)"/>
<circle cx="292" cy="128" r="17" fill="#FFEBC2"/>
<path d="M0 118 C50 100 90 104 140 112 C190 120 230 96 280 100 C330 104 370 112 400 106 V140 H0Z" fill="#8C6A78" opacity="0.75"/>
<path d="M0 128 C40 114 80 112 120 122 C150 128 190 118 230 124 C280 132 320 122 360 126 C380 128 392 130 400 128 V140 H0Z" fill="#5D4E6A"/>
<rect y="138" width="400" height="87" fill="url(#water)"/>
{shimmer(292, 142, [46,38,52,30,40,22,30,16,20,10], "#FCE3B4", 7)}
<path d="M240 225 C270 190 320 170 400 160 V225Z" fill="#22392F"/>
<path d="M300 225 C330 200 360 188 400 184 V225Z" fill="#1A2C24"/>
{olive(356, 176, 1.1, "#1A2C24", "#1A2C24")}
{reeds}{grain()}"""


def sermon_on_the_mount():
    """A crowd on a sunlit hillside above the lake, one figure teaching near the top."""
    r = random.Random(7)
    people = []
    for _ in range(46):
        t = r.uniform(0.05, 0.78)
        x = 20 + t * 300 + r.uniform(-8, 8)
        y = 225 - t * 95 - r.uniform(4, 40) * (1 - t)
        people.append(person(x, y, 0.55 + (1 - t) * 0.7, "#2F3D22"))
    return f"""<defs>{lin("sky", [(0,"#F3CF8E"),(1,"#F6E3BE")])}{rad("sun","#FFF6DE",1)}
{lin("hill", [(0,"#8FA55E"),(1,"#4E6634")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<circle cx="96" cy="66" r="78" fill="url(#sun)"/>
<path d="M0 112 C60 100 120 104 170 110 C220 116 260 104 310 108 C350 111 380 116 400 114 V140 H0Z" fill="#D7A47C" opacity="0.7"/>
<path d="M0 124 H400 V140 H0Z" fill="#9DBAC2"/>
<path d="M0 124 C100 122 300 123 400 124" stroke="#E9F0EE" stroke-width="1" opacity="0.7" fill="none"/>
<path d="M0 134 C60 126 110 130 160 134 C200 137 240 130 280 132 V140 H0Z" fill="#B38A62"/>
<path d="M0 225 V176 C90 156 190 118 290 98 C330 90 370 90 400 94 V225Z" fill="url(#hill)"/>
<path d="M0 225 V200 C120 186 220 160 320 150 C360 146 385 148 400 150 V225Z" fill="#4A612F" opacity="0.55"/>
{"".join(people)}
{person(328, 95, 1.15, "#26321A")}
{olive(374, 96, 1.4, "#3A4E27", "#3B2E1E")}
{grain()}"""


def peace_anxious_hearts():
    """A small boat on a rough sea as light breaks through the clouds."""
    r = random.Random(11)
    clouds = ""
    for cy, col, n in [(18, "#2B3754", 9), (46, "#34425F", 8), (72, "#2A3550", 9)]:
        for _ in range(n):
            clouds += (
                f'<ellipse cx="{r.uniform(-20,330):.0f}" cy="{cy+r.uniform(-6,6):.0f}" '
                f'rx="{r.uniform(30,60):.0f}" ry="{r.uniform(12,20):.0f}" fill="{col}"/>'
            )
    rays = "".join(
        f'<polygon points="340,0 {a},225 {a+w},225" fill="#FBE7BE" opacity="{o}"/>'
        for a, w, o in [(150, 40, 0.10), (205, 30, 0.14), (250, 44, 0.12), (310, 26, 0.16)]
    )
    return f"""<defs>{lin("sky", [(0,"#151C2C"),(0.7,"#3A4A68"),(1,"#C9B08A")], 1, 1)}
{rad("brk","#FFF1D0",0.95,0.85,0.05,0.45)}{rad("spot","#F8E2B6",0.55)}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<rect width="400" height="225" fill="url(#brk)"/>
{clouds}{rays}
{wave_band(150, 10, "#1E3A46")}
<ellipse cx="270" cy="160" rx="90" ry="16" fill="url(#spot)"/>
<g transform="translate(232 136) rotate(-8)"><path d="M0 18 L56 18 L48 28 L8 28Z" fill="#5A3E26"/>
<path d="M2 18 L54 18" stroke="#C19A6B" stroke-width="1.5"/><rect x="27" y="-14" width="2" height="32" fill="#3B2A1A"/>
<path d="M30 -12 L50 14 L30 14Z" fill="#EFE3CC"/></g>
{wave_band(168, 12, "#1A3440", 18)}
<path d="M0 166 Q20 158 40 166 M120 170 Q140 160 160 170 M300 168 Q320 160 340 168" stroke="#7FA2A8" stroke-width="1.2" fill="none" opacity="0.6"/>
{wave_band(190, 14, "#142833", 8)}
{wave_band(208, 12, "#0F1F29", 30)}
{grain()}"""


def meet_jesus_john():
    """Sunrise over the Sea of Galilee, a fire burning on the shore (John 21)."""
    return f"""<defs>{lin("sky", [(0,"#2C4A6E"),(0.5,"#9FB6C4"),(0.85,"#F4D9A8"),(1,"#F8E4BD")])}
{lin("sea", [(0,"#F1D3A1"),(0.3,"#9BB1B9"),(1,"#2D4A5E")])}{rad("sun","#FFF4D8",1)}{rad("fire","#FFC879",0.9)}{GRAIN}</defs>
<rect width="400" height="130" fill="url(#sky)"/>
<circle cx="200" cy="124" r="90" fill="url(#sun)"/>
<circle cx="200" cy="126" r="20" fill="#FFF3D4"/>
{ridge(118, 6, 21, "#8DA3B4", 1.2, 0.8)}
{ridge(124, 4, 22, "#6F879C", 1.6)}
<rect y="128" width="400" height="97" fill="url(#sea)"/>
{shimmer(200, 132, [60,48,70,40,54,30,40,22,26,12], "#FFF1CF", 6)}
<g transform="translate(96 150)"><path d="M0 8 L34 8 L29 14 L5 14Z" fill="#3A3226"/><rect x="16" y="-14" width="1.5" height="22" fill="#3A3226"/></g>
<path d="M0 225 V196 C60 188 120 192 180 200 C220 206 260 214 300 225Z" fill="#C9B08A"/>
<path d="M0 225 V206 C50 200 110 204 160 214 C180 218 196 222 206 225Z" fill="#9C8160"/>
<circle cx="70" cy="200" r="26" fill="url(#fire)"/>
<path d="M62 205 L78 205 M64 207 L76 202" stroke="#4A3524" stroke-width="2" stroke-linecap="round"/>
<path d="M70 203 C64 197 68 192 70 187 C72 192 77 196 70 203Z" fill="#F6A94A"/>
<path d="M70 202 C67 199 69 196 70 193 C71 196 73 199 70 202Z" fill="#FFE3A3"/>
{grain()}"""


def first_steps():
    """Stepping stones across a stream, a path rising into morning light."""
    r = random.Random(5)
    stones = "".join(
        f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{w:.0f}" ry="{w*0.38:.1f}" fill="#B9B3A3"/>'
        f'<ellipse cx="{x:.0f}" cy="{y-1:.0f}" rx="{w*0.8:.0f}" ry="{w*0.22:.1f}" fill="#D8D2C2"/>'
        for x, y, w in [(110, 214, 18), (150, 196, 14), (182, 181, 11), (206, 169, 9), (224, 160, 7)]
    )
    flowers = "".join(
        f'<circle cx="{r.uniform(0,400):.0f}" cy="{r.uniform(175,222):.0f}" r="1.2" fill="{r.choice(["#F6E7B8","#F2C6B6","#FFFFFF"])}"/>'
        for _ in range(40)
    )
    return f"""<defs>{lin("sky", [(0,"#BFD8DF"),(0.7,"#F5E6C4"),(1,"#F8EBCB")])}{rad("sun","#FFF8E6",1)}
{lin("stream", [(0,"#C9DEDC"),(1,"#6E9AA1")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<circle cx="268" cy="92" r="80" fill="url(#sun)"/>
{ridge(104, 10, 51, "#A9BFA5", 0.8, 0.8)}
{ridge(118, 8, 52, "#88A47C", 1.1)}
<path d="M240 125 C236 135 228 145 224 160" stroke="#D9CBA6" stroke-width="5" fill="none" stroke-linecap="round"/>
{ridge(140, 10, 53, "#6E8F5A", 1.4)}
<path d="M0 225 V188 C60 176 130 180 200 165 C240 156 260 150 300 146 C340 142 370 148 400 150 V225Z" fill="#5F8049"/>
<path d="M30 225 C90 210 150 200 200 182 C222 174 236 166 246 158 C260 168 250 190 236 206 C226 216 210 222 196 225Z" fill="url(#stream)"/>
<path d="M120 216 C150 206 180 196 210 182 M150 220 C180 210 206 198 226 184" stroke="#E9F3F1" stroke-width="0.8" fill="none" opacity="0.7"/>
{stones}{flowers}
{olive(48, 192, 1.6, "#3F5E36", "#4A3A28")}
{grain()}"""


def romans_7_days():
    """An old Roman road and aqueduct arches at sunset."""
    arches = ""
    for i in range(9):
        x = 150 + i * 30
        arches += f'<path d="M{x} 132 V104 H{x+30} V132 H{x+24} V116 A9 9 0 0 0 {x+6} 116 V132Z" fill="#B8714E"/>'
    return f"""<defs>{lin("sky", [(0,"#3E3A5C"),(0.45,"#C7745A"),(0.85,"#F2B57A"),(1,"#F6CD95")])}{rad("sun","#FFE2B0",1)}
{lin("road", [(0,"#C99A74"),(1,"#7A5240")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<circle cx="96" cy="120" r="80" fill="url(#sun)"/>
<circle cx="96" cy="122" r="16" fill="#FFE6B8"/>
{ridge(124, 6, 71, "#A2675A", 1.0, 0.7)}
<rect x="150" y="98" width="270" height="6" fill="#B8714E"/>
{arches}
{ridge(138, 6, 72, "#7E4E43", 1.3)}
<path d="M0 225 V150 C100 146 260 146 400 152 V225Z" fill="#5E3B33"/>
<path d="M150 225 L196 150 L214 150 L300 225Z" fill="url(#road)"/>
<path d="M175 225 L202 160 M205 160 L262 225 M188 205 L232 205 M196 185 L222 185 M200 170 L216 170" stroke="#5E3B33" stroke-width="0.8" opacity="0.6"/>
{"".join(f'<rect x="{x}" y="{y}" width="3" height="{h}" fill="#2E1E1C"/><ellipse cx="{x+1.5}" cy="{y}" rx="4" ry="{h*0.55:.1f}" fill="#2E1E1C"/>' for x, y, h in [(118, 128, 22), (130, 132, 18), (330, 124, 26), (346, 130, 20)])}
{grain()}"""


def big_story():
    """A winding road from a garden to a city glowing on a far hill, under evening stars."""
    return f"""<defs>{lin("sky", [(0,"#141D33"),(0.55,"#34466B"),(0.85,"#C98F6E"),(1,"#EBB98A")])}{rad("city","#FFE2A8",0.9)}
{lin("road", [(0,"#E8C894"),(1,"#B48A5C")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
{stars(81, 70, 70)}
<circle cx="300" cy="104" r="60" fill="url(#city)"/>
{ridge(112, 8, 82, "#4C4D66", 0.9, 0.9)}
<g fill="#F7D79C">{"".join(f'<rect x="{x}" y="{106-h}" width="{w}" height="{h}"/>' for x, w, h in [(280,6,10),(287,8,16),(296,5,8),(302,7,20),(310,6,12),(317,5,9)])}</g>
<rect x="300" y="78" width="11" height="2" fill="#F7D79C"/>
{ridge(128, 8, 83, "#3B4A55", 1.2)}
{ridge(150, 10, 84, "#2E4038", 1.4)}
<path d="M0 225 V176 C80 166 180 170 260 160 C320 152 370 158 400 160 V225Z" fill="#253629"/>
<path d="M70 225 C120 205 230 200 220 180 C212 166 260 160 290 140 C296 136 300 126 300 118 L304 118 C306 132 300 142 296 146 C276 166 230 168 236 182 C248 206 160 214 130 225Z" fill="url(#road)" opacity="0.9"/>
{olive(40, 214, 2.2, "#1C2A20", "#1C2A20")}
{olive(78, 200, 1.4, "#1C2A20", "#1C2A20")}
{grain()}"""


def mark_servant_king():
    """A dusty road climbing toward Jerusalem's walls in the midday heat."""
    walls = ""
    for i in range(14):
        x = 210 + i * 10
        walls += f'<rect x="{x}" y="86" width="6" height="5" fill="#E7CFA0"/>'
    return f"""<defs>{lin("sky", [(0,"#7FA6C2"),(0.6,"#D9E2DA"),(1,"#F2E3C3")])}{rad("sun","#FFFBEE",1)}
{lin("road", [(0,"#F0D9AE"),(1,"#C9A272")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<circle cx="70" cy="40" r="70" fill="url(#sun)"/>
{ridge(98, 6, 91, "#CDBB96", 1.0, 0.8)}
<path d="M200 112 V91 H350 V112Z" fill="#D9BE8A"/>{walls}
<rect x="268" y="70" width="26" height="21" fill="#E2C995"/><rect x="264" y="66" width="34" height="5" fill="#E7CFA0"/>
<rect x="232" y="80" width="10" height="11" fill="#D9BE8A"/><rect x="318" y="78" width="10" height="13" fill="#D9BE8A"/>
{ridge(120, 10, 92, "#B79A6C", 1.2)}
{ridge(146, 12, 93, "#A07F55", 1.5)}
<path d="M0 225 V170 C100 160 220 168 400 156 V225Z" fill="#8C6B45"/>
<path d="M60 225 C120 200 260 196 240 170 C230 156 262 140 276 118 L282 118 C272 140 250 154 258 170 C280 200 170 214 140 225Z" fill="url(#road)"/>
{person(232, 170, 1.1, "#4A3624")}{person(242, 172, 1.0, "#4A3624")}{person(250, 168, 0.95, "#4A3624")}{person(224, 168, 1.0, "#4A3624")}
{olive(360, 182, 1.8, "#5E6B3A", "#4A3624")}
{olive(24, 176, 1.3, "#5E6B3A", "#4A3624")}
{grain()}"""


def james_faith_works():
    """A ripe wheat field at harvest under a high, warm sun."""
    r = random.Random(13)
    stalks = ""
    for i in range(120):
        x = r.uniform(-5, 405)
        y = r.uniform(168, 230)
        h = 18 + (y - 168) * 0.5
        c = r.choice(["#C8923C", "#D9A64A", "#B47F31", "#E2B860"])
        stalks += (
            f'<path d="M{x:.1f} {y:.1f} Q{x+2:.1f} {y-h*0.6:.1f} {x+4:.1f} {y-h:.1f}" stroke="{c}" stroke-width="0.9" fill="none"/>'
            f'<ellipse cx="{x+4.5:.1f}" cy="{y-h-2:.1f}" rx="1.6" ry="4" fill="{c}" transform="rotate(18 {x+4.5:.1f} {y-h-2:.1f})"/>'
        )
    rows = "".join(
        f'<path d="M0 {y} C120 {y-4} 280 {y-6} 400 {y-2}" stroke="#C9963F" stroke-width="1" opacity="0.5" fill="none"/>'
        for y in range(132, 170, 6)
    )
    return f"""<defs>{lin("sky", [(0,"#E9A85E"),(0.6,"#F6D49A"),(1,"#FBE7BE")])}{rad("sun","#FFF6DA",1)}
{lin("field", [(0,"#E8B964"),(1,"#B9843A")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<circle cx="300" cy="58" r="84" fill="url(#sun)"/>
<circle cx="300" cy="60" r="18" fill="#FFF5D8"/>
{ridge(118, 6, 31, "#C79A6A", 1.0, 0.7)}
{olive(70, 126, 1.0, "#6E6B3A", "#5A4A2E")}
<path d="M0 225 V128 C120 122 280 120 400 126 V225Z" fill="url(#field)"/>
{rows}{stalks}
{grain()}"""


def genesis_beginnings():
    """A rainbow over green land and calm water as the storm clears (Genesis 9)."""
    bands = ["#E8907A", "#F0B57A", "#F2D88A", "#A9C98C", "#8DB3CC", "#9A9CC8"]
    bow = "".join(
        f'<path d="M{70+i*4} 160 A{150-i*4} {150-i*4} 0 0 1 {370-i*4} 160" stroke="{c}" stroke-width="4" fill="none" opacity="0.55"/>'
        for i, c in enumerate(bands)
    )
    return f"""<defs>{lin("sky", [(0,"#4A5A72"),(0.45,"#9DB3C0"),(1,"#E9E2CB")])}{rad("lit","#FFF4D6",0.8,0.75,0.35,0.6)}
{lin("sea", [(0,"#B8CBC9"),(1,"#4E7479")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<rect width="400" height="225" fill="url(#lit)"/>
<g fill="#3E4C63" opacity="0.85"><ellipse cx="40" cy="20" rx="70" ry="22"/><ellipse cx="120" cy="8" rx="80" ry="18"/><ellipse cx="10" cy="56" rx="50" ry="16"/></g>
{bow}
{ridge(150, 14, 41, "#7E9A7A", 0.9)}
{ridge(160, 10, 42, "#5F8160", 1.2)}
<rect y="166" width="400" height="59" fill="url(#sea)"/>
{shimmer(300, 170, [50, 40, 56, 30, 36, 20], "#F4F1E4", 7)}
<path d="M0 225 V196 C40 186 90 190 130 202 C150 208 166 216 176 225Z" fill="#34503A"/>
{olive(40, 196, 1.5, "#2A4430", "#2A4430")}
{grain()}"""


def learning_to_pray():
    """A lone olive tree on a hill under the moon, a quiet place before dawn."""
    return f"""<defs>{lin("sky", [(0,"#0F1628"),(0.6,"#23365A"),(1,"#4F6A8C")])}{rad("moon","#E8EEF6",0.7)}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
{stars(61, 90, 130, "#E9EEF8")}
<circle cx="300" cy="56" r="60" fill="url(#moon)"/>
<circle cx="300" cy="56" r="14" fill="#F4F1E6"/>
<circle cx="295" cy="53" r="3" fill="#DCD8CA" opacity="0.6"/>
{ridge(150, 10, 62, "#2A3B58", 0.9)}
{ridge(170, 8, 63, "#1E2B44", 1.2)}
<path d="M0 225 V190 C70 170 150 150 210 150 C270 150 330 178 400 196 V225Z" fill="#141E33"/>
{olive(210, 151, 2.6, "#141E33", "#141E33")}
{person(232, 151, 0.95, "#141E33")}
{grain()}"""


def forgiven_forgiving():
    """A house at dusk with its door open and lit, a path leading home (Luke 15)."""
    return f"""<defs>{lin("sky", [(0,"#26324F"),(0.6,"#6C6F8C"),(1,"#D9A07E")])}{rad("glow","#FFD28C",0.9)}
{lin("path", [(0,"#D9B98C"),(1,"#8A6A4C")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
{stars(91, 30, 60)}
{ridge(128, 8, 92, "#4B4E66", 0.9)}
{ridge(146, 10, 93, "#3A3F55", 1.2)}
<path d="M0 225 V164 C100 150 220 150 400 162 V225Z" fill="#2C3346"/>
<circle cx="270" cy="140" r="60" fill="url(#glow)"/>
<path d="M240 150 V124 L270 106 L300 124 V150Z" fill="#3A3343"/>
<path d="M236 126 L270 104 L304 126" stroke="#2A2432" stroke-width="4" fill="none" stroke-linejoin="round"/>
<rect x="263" y="132" width="13" height="18" fill="#FFD9A0"/>
<rect x="284" y="128" width="8" height="8" fill="#FFCF88"/><rect x="248" y="128" width="8" height="8" fill="#F5BE78" opacity="0.8"/>
<path d="M263 150 L276 150 L330 225 L190 225Z" fill="#FFD9A0" opacity="0.12"/>
<path d="M266 150 C262 170 220 180 200 200 C186 214 190 222 194 225 L236 225 C232 216 236 204 252 192 C270 178 276 166 274 150Z" fill="url(#path)" opacity="0.8"/>
{person(262, 150, 1.0, "#2A2432")}
{olive(80, 170, 1.8, "#1E2434", "#1E2434")}
{grain()}"""


def who_god_says():
    """A sky full of stars over quiet dunes, too many to count (Genesis 15)."""
    return f"""<defs>{lin("sky", [(0,"#0B1222"),(0.6,"#1B2C4C"),(1,"#4A5E80")])}{rad("band","#C7D3EA",0.35,0.5,0.4,0.6)}
{lin("dune1", [(0,"#7A6A64"),(1,"#3F3742")])}{lin("dune2", [(0,"#5A4C50"),(1,"#2A2433")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<ellipse cx="200" cy="80" rx="260" ry="40" fill="url(#band)" transform="rotate(-18 200 80)"/>
{stars(101, 220, 160)}
{stars(102, 40, 150, "#F8E7C4")}
<circle cx="88" cy="38" r="2.2" fill="#FFF8E8"/>
<path d="M0 225 V176 C70 160 140 162 210 174 C270 184 330 172 400 162 V225Z" fill="url(#dune1)"/>
<path d="M0 225 V198 C90 186 180 188 260 200 C320 208 370 204 400 200 V225Z" fill="url(#dune2)"/>
{person(250, 189, 1.0, "#1E1A26")}
{grain()}"""


def big_questions():
    """A traveler with a lamp where a path divides at dusk: "a lamp to my feet" (Psalm 119:105)."""
    return f"""<defs>{lin("sky", [(0,"#18223D"),(0.45,"#3F5079"),(0.62,"#9A8A9A"),(0.72,"#E3AD80")])}{rad("lamp","#FFD596",0.95)}
{rad("dusk","#FFD9A8",0.6,0.5,0.66,0.55)}{lin("path", [(0,"#B8987A"),(1,"#7A5E48")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<rect width="400" height="225" fill="url(#dusk)"/>
{stars(111, 55, 70, "#F3EEDC")}
<circle cx="318" cy="40" r="2" fill="#FFF6E0"/>
{ridge(134, 9, 112, "#5E5F7C", 0.8)}
{ridge(146, 8, 113, "#454B69", 1.1)}
<path d="M0 225 V154 C110 148 260 146 400 152 V225Z" fill="#2E3449"/>
<path d="M199 160 C176 157 130 156 80 160 C50 163 20 168 0 174 L0 177 C24 171 54 166 84 163 C132 159 178 160 198 164Z" fill="url(#path)" opacity="0.55"/>
<path d="M203 160 C230 156 290 154 340 157 C364 158.5 384 161 400 164 L400 167 C382 164 362 161.5 338 160 C290 157 230 160 204 164Z" fill="url(#path)" opacity="0.55"/>
<path d="M200 159 C200 154 201 150 201.5 147 L202 147 C202 150 202.5 154 203 159Z" fill="url(#path)" opacity="0.45"/>
<circle cx="214" cy="176" r="48" fill="url(#lamp)"/>
<path d="M176 225 C188 200 196 178 199 158 L203 158 C208 178 220 200 236 225Z" fill="url(#path)" opacity="0.9"/>
<g fill="#1F2333"><rect x="230" y="130" width="2.2" height="32" rx="1"/>
<path d="M231 134 L251 134 L255 137.5 L251 141 L231 141Z"/><path d="M231 144 L212 144 L208 147.5 L212 151 L231 151Z"/></g>
{person(208, 182, 1.9, "#1A1E2C")}
<path d="M211 172 L216 172" stroke="#1A1E2C" stroke-width="1.6" stroke-linecap="round"/>
<circle cx="216.5" cy="173.5" r="2.4" fill="#FFE3A8"/>
<path d="M0 225 V196 C40 190 80 194 120 206 C134 211 144 218 150 225Z" fill="#20253A"/>
{olive(60, 200, 1.7, "#1B2033", "#1B2033")}
<path d="M400 225 V200 C360 194 320 198 290 210 C280 214 274 220 272 225Z" fill="#20253A"/>
{grain()}"""

def jesus_thread():
    """A scarlet cord hanging from a window in Jericho's wall at dawn (Joshua 2), a thread of rescue."""
    r = random.Random(121)
    x0, top = 150, 104
    stones = []
    for row in range(9):
        y = top + 4 + row * 13
        x = x0 - r.uniform(0, 20)
        while x < 400:
            w = r.uniform(18, 32)
            shade = r.choice(["#C29A70", "#B78E65", "#CBA67C", "#AE865E"])
            stones.append(f'<rect x="{max(x, x0):.1f}" y="{y}" width="{max(0, w - 1.6 - max(0, x0 - x)):.1f}" height="11.4" rx="1.4" fill="{shade}"/>')
            x += w
    palm = lambda x, y, s, c: (
        f'<g fill="{c}"><path d="M{x} {y} q{2*s} {-18*s} {-1*s} {-34*s} l{2*s} 0 q{4*s} {16*s} {1.5*s} {34*s}Z"/>'
        + "".join(
            f'<path d="M{x:.1f} {y-34*s:.1f} q{dx*s*0.6:.1f} {dy*s*0.6 - 6*s:.1f} {dx*s:.1f} {dy*s:.1f} '
            f'q{-dx*s*0.35:.1f} {-dy*s*0.2 - 3*s:.1f} {-dx*s:.1f} {-dy*s:.1f}Z"/>'
            for dx, dy in [(-16, 4), (-11, -6), (0, -10), (11, -6), (16, 4), (-6, 8), (7, 8)]
        )
        + "</g>"
    )
    cord = "M276 122 C281 138 271 152 278 168 C284 182 273 196 279 212 C281 220 277 225 277 225"
    return f"""<defs>{lin("sky", [(0,"#2A3556"),(0.3,"#6A6F93"),(0.5,"#D9977A"),(0.62,"#F6C68C")])}{rad("sun","#FFE3A6",0.95)}
{rad("glow","#FFD58A",0.75)}{lin("shade", [(0,"#2A1A10"),(1,"#2A1A10")])}{lin("fall", [(0,"#000000"),(1,"#000000")])}
<linearGradient id="walldark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A1A10" stop-opacity="0"/><stop offset="1" stop-color="#2A1A10" stop-opacity="0.38"/></linearGradient>
{lin("road", [(0,"#D9B88C"),(1,"#A88762")])}{GRAIN}</defs>
<rect width="400" height="225" fill="url(#sky)"/>
<circle cx="70" cy="128" r="78" fill="url(#sun)"/>
<circle cx="70" cy="131" r="12" fill="#FFF3D4"/>
{stars(121, 20, 40, "#F3EEDC")}
{ridge(126, 6, 122, "#8A7684", 0.8, 0.85)}
{ridge(138, 7, 123, "#6B6074", 1.2)}
<path d="M0 225 V150 C50 146 110 150 150 154 V225Z" fill="#4E5044"/>
<path d="M20 225 C50 200 100 178 150 168 L150 175 C110 184 72 204 58 225Z" fill="url(#road)" opacity="0.7"/>
{palm(44, 158, 1.5, "#2F3830")}{palm(112, 160, 1.1, "#2F3830")}
<rect x="{x0}" y="{top}" width="{400-x0}" height="{225-top}" fill="#9E7650"/>
{"".join(stones)}
<g fill="#9E7650">{"".join(f'<rect x="{x}" y="{top-10}" width="16" height="11" rx="1"/>' for x in range(x0, 400, 28))}</g>
<rect x="{x0}" y="{top}" width="{400-x0}" height="{225-top}" fill="url(#walldark)"/>
<rect x="{x0}" y="{top-10}" width="6" height="{235-top}" fill="#6E5034" opacity="0.7"/>
<g transform="translate(0 16)"><circle cx="276" cy="112" r="46" fill="url(#glow)" opacity="0.55"/>
<rect x="254" y="94" width="44" height="30" rx="3" fill="#3A2A22"/>
<rect x="256.5" y="96.5" width="39" height="25" rx="2" fill="#FFD58F"/>
<path d="M256.5 121.5 L256.5 104 Q276 92 295.5 104 L295.5 121.5Z" fill="#F4B868" opacity="0.6"/>
<rect x="252" y="122" width="48" height="4.5" rx="1" fill="#7C5A3E"/>
<path d="{cord}" stroke="#5E1016" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.4" transform="translate(2.5 1)"/>
<path d="{cord}" stroke="#C8262F" stroke-width="3.8" fill="none" stroke-linecap="round"/>
<path d="{cord}" stroke="#F4726A" stroke-width="1" fill="none" stroke-linecap="round" opacity="0.65" transform="translate(-0.9 0)"/>
<circle cx="276" cy="123" r="3.4" fill="#A01E27"/></g>
{grain()}"""


SCENES = {
    "meet-jesus-john": meet_jesus_john,
    "first-steps": first_steps,
    "psalms-of-comfort": psalms_of_comfort,
    "sermon-on-the-mount": sermon_on_the_mount,
    "romans-7-days": romans_7_days,
    "big-story": big_story,
    "mark-servant-king": mark_servant_king,
    "james-faith-works": james_faith_works,
    "genesis-beginnings": genesis_beginnings,
    "learning-to-pray": learning_to_pray,
    "peace-anxious-hearts": peace_anxious_hearts,
    "forgiven-forgiving": forgiven_forgiving,
    "who-god-says": who_god_says,
    "big-questions": big_questions,
    "jesus-thread-2027": jesus_thread,
}

def to_jpg():
    """out/<id>.png -> assets/study-covers/<id>.jpg (needs Pillow)."""
    from PIL import Image
    dest = os.path.join(HERE, "..", "..", "assets", "study-covers")
    os.makedirs(dest, exist_ok=True)
    for sid in SCENES:
        Image.open(os.path.join(OUT, f"{sid}.png")).convert("RGB").save(
            os.path.join(dest, f"{sid}.jpg"), quality=84, optimize=True, progressive=True
        )
    print(f"Saved {len(SCENES)} covers to {dest}")


if __name__ == "__main__":
    import sys
    if "--jpg" in sys.argv:
        to_jpg()
        sys.exit()
    os.makedirs(OUT, exist_ok=True)
    for sid, fn in SCENES.items():
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{fn()}</svg>'
        with open(os.path.join(OUT, f"{sid}.svg"), "w") as f:
            f.write(svg)
    print(f"Wrote {len(SCENES)} scenes to {OUT}")
