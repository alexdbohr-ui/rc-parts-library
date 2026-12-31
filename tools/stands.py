#!/usr/bin/env python3
"""Build catalog rows for the MakerWorld stands read on Dec 31, 2026.
Listing header fields come from stands_raw.txt (id|title|designer|license|seconds|grams|ams|picture path).
Fit notes below were written from the opening lines of each listing's description."""
import json, sys
BASE = 'https://makerworld.bblmw.com/makerworld/model/'
SUF = '?x-oss-process=image/resize,w_600/ignore-error,1'
E8 = ['sledge', 'kraton-6s', 'outcast-6s', 'typhon', 'lmt', 'savage']
C24 = ['24', 'scx24', 'ax24', 'fcx24', 'enduro24', 'mini-z-4x4']
def tm(s):
    s = int(s)
    if s < 3600: return f'{round(s/60)} min'
    h = s / 3600
    return f'{round(h)} h' if h >= 10 else f'{h:.1f} h'
def lic(x): return ('CC ' + x) if x.startswith('BY') else x
def on(slugs, st, why): return {s: [st, why] for s in slugs}
A, C = 'accessory', 'chassis'
# id: (cls, kind, fam, madeFor, [status, why], fitOn, extra)
F = {
 161915: ('10', A, None, '1/10 cars', ['fit', 'A simple stand that keeps the wheels off the ground for display or work. The designer uses it for 1/10 cars and says to scale it for other sizes.'], {}, {}),
 380953: ('10', A, None, '1/10 crawlers', ['fit', 'A simple three-piece crawler stand. Print it in PLA.'], {}, {'hw': '4 or more M3 × 8 or 10 mm screws'}),
 435173: ('10', A, None, 'RC cars, boats and planes', ['adj', 'An adjustable maintenance stand listed as a universal fit. Its size range was not read, so check it against your chassis.'], {}, {'checked': False}),
 725991: ('10', A, None, '1/10 rock crawlers', ['fit', 'An axle stand: it holds a crawler by its solid axle. Two countersunk screws join it.'],
          {**on(['maxx', 'minimaxx'], 'no', 'This stand cradles a solid axle. This truck has independent suspension arms instead.'), 'f100': ['adj', 'Made to cradle a crawler\'s solid axle. Check it against the F100\'s front and rear ends before printing.']}, {}),
 802378: ('10', A, None, '1/10 Team Associated trucks and cars', ['adj', 'Designed for 1/10 Team Associated trucks and cars. On another truck, check the platform against your chassis first.'], {}, {}),
 845431: ('10', A, None, '1/10 trucks', ['fit', 'A display stand that prints with minimal supports. The designer prints it in PETG.'], {}, {}),
 1071407: ('10', A, None, '1/10 buggies and stadium trucks', ['adj', 'Made for 2WD and 4WD 1/10 buggies and stadium trucks. A taller or wider truck may not sit on it, so check the size on the listing.'],
           on(['rustler-2wd', 'rustler-4x4', 'bandit'], 'fit', 'Holds 1/10 buggies and stadium trucks with the tires off the ground.'), {}),
 1196408: ('10', A, None, '1/10 and 1/8 cars and trucks', ['fit', 'The designer uses it for 1/10 and 1/8 cars and trucks and says it should suit most of them, though not all.'],
           on(E8, 'fit', 'The designer uses it for 1/10 and 1/8 cars and trucks and says it should suit most of them, though not all.'), {}),
 1211478: ('10', A, None, '1/10 and 1/8 cars', ['fit', 'A stand for 1/10 and 1/8 cars. The feet are glued in. Its sizes are shown in the listing\'s pictures.'],
           on(E8, 'fit', 'A stand for 1/10 and 1/8 cars. The feet are glued in. Its sizes are shown in the listing\'s pictures.'), {}),
 1262318: ('10', A, None, '1/10 cars', ['fit', 'A display stand with two pins at the side that keep the car in place.'], {}, {}),
 1349643: ('10', A, None, '1/10 off-road buggies', ['adj', 'A folding stand made for 1/10 carpet off-road cars. It is 48 mm high, the platform is 115 mm wide and it is 160 mm deep.'],
           {'f100': ['adj', 'It is 48 mm high and the F100 has 45 mm of ground clearance, so the tires would still touch. Print it taller or add a block on top.'],
            'maxx': ['no', 'It is 48 mm high and the Maxx has 67 mm of ground clearance, so the truck would not rest on it.']}, {'dims': [135, 160, 48]}),
 1565367: ('10', A, None, 'Traxxas and Axial 1/10 trucks', ['fit', 'A screw-post work stand with a cradle top. This remix has a thicker post and is almost twice as tall as the original. It prints without supports.'], {}, {}),
 2117472: ('10', A, None, 'RC cars', ['adj', 'A pit stand with a slot for a logo plate. The listing gives no sizes, so check it against your chassis.'], {}, {'checked': False}),
 2195755: ('10', A, None, '1/10 off-road cars', ['adj', 'A 1/10 off-road car stand with an optional logo. It needs M3 countersunk screws.'], {}, {'hw': 'M3 countersunk screws'}),
 2394683: ('10', A, None, '1/10 cars', ['fit', 'A work stand that holds a 1/10 car for suspension, wheel and drivetrain work.'], {}, {}),
 2423628: ('10', A, None, '1/10 and 1/8 cars', ['fit', 'A work stand that adjusts in width to suit different chassis plates. It is a big print: about 36 hours and 1.25 kg of filament.'],
           on(E8, 'fit', 'A work stand that adjusts in width to suit different chassis plates. It is a big print: about 36 hours and 1.25 kg of filament.'), {}),
 2540529: ('10', A, None, '1/10 to 1/5 vehicles', ['fit', 'A rotating work stand listed for 1/10 up to 1/5 vehicles.'],
           on(E8 + ['x-maxx'], 'fit', 'A rotating work stand listed for 1/10 up to 1/5 vehicles.'), {}),
 3376007: ('10', A, None, 'the MN82 and similar crawlers', ['adj', 'An adjustable lift stand with five work trays, designed around the MN82 and similar crawlers. Check its reach against your truck.'], {}, {}),
 2408057: ('10', A, None, 'any truck, set up for the TRX-4 High Trail', ['adj', 'A parametric stand you size to your own truck, with a logo generator. It comes set up for the TRX-4 High Trail. It is a big print: about 16 hours and 695 g.'],
           on(['trx4'], 'fit', 'A parametric stand that comes set up for the TRX-4 High Trail. It is a big print: about 16 hours and 695 g.'), {}),
 3589319: ('10', A, None, '1/10 cars', ['fit', 'Holds two 1/10 chassis, one above the other. No AMS needed.'], {}, {}),
 2870519: ('10', A, None, 'RC cars', ['adj', 'A rotating work stand, 168 × 154 × 145 mm. The designer had no RC car to test it with.'], {}, {'dims': [168, 154, 145]}),
 3702518: ('10', A, None, '1/10 and 1/8 off-road trucks', ['fit', 'A folding stand for 1/8 and 1/10 off-road buggies, short-course trucks and more.'],
           on(E8, 'fit', 'A folding stand for 1/8 and 1/10 off-road buggies, short-course trucks and more.'), {}),
 3602381: ('10', A, None, 'RC cars', ['adj', 'A raised service platform with a shock station and parts organizer underneath. The listing\'s size was not read, so check it against your chassis.'], {}, {'checked': False}),
 578346: ('10', A, None, '1/10 Traxxas trucks', ['adj', 'Titled for 1/10 Traxxas trucks, but its description is the X-Maxx version\'s. Two end plates joined by four printed tubes. Check the size before printing.'], {}, {'checked': False}),
 813601: ('10', A, None, '1/10 trucks', ['fit', 'A pair of working, print-in-place jack stands. The small one is about 50 mm tall, roughly 1/10 scale. A larger size is included.'], {}, {'cat': 'Scale accessory'}),
 3033154: ('10', A, None, 'RC crawlers', ['adj', 'A modular rack that stacks crawlers vertically and keeps the tires off the shelf. Which sizes it holds was not read, so check the listing.'], {}, {'checked': False}),
 1096940: ('18', A, None, '1/24 to 1/18 cars', ['fit', 'A repair station with compartments in the base for screws and tools.'],
           on(C24, 'fit', 'A repair station for 1/24 to 1/18 cars, with compartments in the base for screws and tools.'), {}),
 1575272: ('18', A, None, '1/18 and 1/24 crawlers', ['fit', 'An adjustable display stand for 1/18 and 1/24 crawlers.'],
           on(C24, 'fit', 'An adjustable display stand for 1/18 and 1/24 crawlers.'), {}),
 2586899: ('24', A, None, 'small crawlers', ['fit', 'A multi-level rock canyon display for small crawlers, including SCX30-size builds. It is a big print: about 23 hours and 682 g.'], {}, {}),
 3492247: ('24', A, None, 'the Axial SCX24 and other 1/24 cars', ['fit', 'A display stand that adjusts in length.'], {}, {}),
 698772: ('x-maxx', C, None, 'the Traxxas X-Maxx and XRT', ['fit', 'A swiveling stand. It is a big print: about 24 hours and 881 g.'], {}, {}),
 2342885: ('x-maxx', C, None, 'the Traxxas X-Maxx and XRT', ['fit', 'A remix of kenkamm\'s X-Maxx stand with M3 nut pockets for a stronger joint between the cradle and the base. About 17 hours and 732 g.'], {}, {'hw': 'M3 nuts and screws'}),
 578345: ('x-maxx', C, None, 'the Traxxas X-Maxx', ['fit', 'A work and display stand: two end plates joined by four 8 in tubes, which can be printed.'], {}, {}),
 2176511: ('maxx', C, None, 'the Traxxas Maxx V2', ['fit', 'A screw-post stand with a tray modeled to sit under the Maxx. About 16 hours and 509 g.'], {}, {}),
 3490772: ('maxx', C, None, 'the Traxxas Maxx with the WideMaxx kit', ['adj', 'Made for the WideMaxx. It comes in two heights: the low one takes the load off the tires, the tall one lifts the truck. On a standard-width Maxx, check the fit.'], {}, {}),
 3894009: ('maxx', C, None, 'the Traxxas WideMaxx and Maxx', ['fit', 'A vertical display stand with a nameplate you can customize.'],
           on(['minimaxx'], 'adj', 'The listing says it also suits the Mini Maxx. Check which file to print.'), {}),
 1842131: ('10', C, 'trx4', 'the Traxxas TRX-4', ['fit', 'For storage or work. It keeps the tires from getting flat spots.'], {}, {}),
 2153594: ('10', C, 'trx4', 'the Traxxas TRX-4', ['fit', 'A simple stand for the TRX-4 chassis. The designer prints it in PETG.'], {}, {'hw': '8 M3 × 10 screws or longer'}),
 2546279: ('10', C, 'trx4', 'the Traxxas TRX-4', ['fit', 'Holds a TRX-4 axle for link work, setup and display.'], {}, {}),
 2431632: ('10', C, 'trx6', 'the Traxxas TRX-6', ['fit', 'Prints in several pieces that screw together.'], {}, {'hw': '8 M3 × 6 mm screws'}),
 2329113: ('10', C, 'scx10', 'the Axial SCX10, SCX10 II and SCX10 III', ['fit', 'The chassis rests on rods. The designer says it is for storage and display, not for working on.'], {}, {}),
 2443639: ('10', A, None, 'Axial crawlers', ['adj', 'A fixed stand printed in several colors. The listing does not say which Axial crawler it fits, so check before printing.'], {}, {'checked': False}),
 1763506: ('18', C, 'trx4m', 'the Traxxas TRX-4M', ['fit', 'Stands the TRX-4M upright to save shelf space. One profile is for stock axles and one for axles extended by 5 mm.'], {}, {}),
 938336: ('18', C, 'trx4m', 'the Traxxas TRX-4M', ['fit', 'A simple stand that keeps the tires off the ground.'], {}, {}),
 2102474: ('18', C, 'trx4m', 'the Traxxas TRX-4M', ['fit', 'A screw-in wall mount with a spot for the radio and room for wider wheel hexes.'], {}, {}),
 670533: ('24', C, 'scx24', 'the Axial SCX24', ['fit', 'A small work stand notched for a brass differential cover. Print it standing up with supports.'], {}, {}),
 1859977: ('24', C, 'scx24', 'the Axial SCX24', ['fit', 'Stands the SCX24 upright with the wheels off the ground.'], {}, {}),
 1996765: ('24', C, 'scx24', 'the Axial SCX24', ['fit', 'A rotating work stand, so you can reach every side.'], {}, {}),
 1349900: ('24', C, 'scx24', 'the Axial SCX24', ['fit', 'A wall mount for small crawlers. The designer says it may need stretching for a longer wheelbase.'], {}, {}),
 2226276: ('slash-2wd', C, None, 'the Traxxas Slash', ['adj', 'It locks into the side bumpers and holds the wheels off the ground. The listing does not say 2WD or 4X4, so check before printing.'],
           on(['slash-4x4'], 'adj', 'It locks into the side bumpers and holds the wheels off the ground. The listing does not say 2WD or 4X4, so check before printing.'), {}),
 502063: ('lmt', C, None, 'the Losi LMT', ['fit', 'A one-piece stand that takes the load off the shocks and tires. No tools needed.'], {}, {}),
 2525175: ('10', C, 'tf2', 'the RC4WD Trail Finder 2', ['fit', 'Supports the center of the chassis so the wheels spin freely.'], {}, {}),
 1349873: ('minimaxx', C, None, 'the Traxxas Mini Maxx', ['fit', 'A simple mount to hang the Mini Maxx on a wall.'], {}, {}),
 2007674: ('minimaxx', C, None, 'the Traxxas Mini Maxx and Mini XRT', ['fit', 'A wall mount the designer tested on the Mini Maxx and Mini XRT.'], {}, {}),
 1844148: ('maxx', C, None, 'the Traxxas X-Maxx, Maxx and Sledge', ['fit', 'A wall mount the designer tested on the Maxx and X-Maxx. Printed in PETG.'],
           {'x-maxx': ['fit', 'A wall mount the designer tested on the X-Maxx and Maxx. Printed in PETG.'], 'sledge': ['adj', 'The designer hung a Sledge on it upside down and called it an OK fit.']}, {}),
 520276: ('maxx', C, None, 'the Traxxas Slash, Maxx, X-Maxx and XRT', ['fit', 'A wall bracket with rails made from 1/2 in PVC conduit, which you supply. It is a big print: about 30 hours and 696 g.'],
          on(['x-maxx', 'slash-2wd', 'slash-4x4'], 'fit', 'A wall bracket with rails made from 1/2 in PVC conduit, which you supply. It is a big print: about 30 hours and 696 g.'), {'hw': '1/2 in PVC conduit, two #8 × 3-1/2 in screws'}),
 97675: ('10', A, None, 'RC cars', ['adj', 'A small shelf that mounts on the wall. The listing does not say what size car it holds, so check first.'], {}, {'hw': '2 countersunk M3 × 10 screws, craft foam', 'checked': False}),
 707967: ('10', A, None, 'RC cars', ['fit', 'The car hangs by its suspension arms, so the tires are not squashed. It comes in three sizes with different distances from the wall.'], {}, {}),
 951061: ('10', A, None, '1/10 and 1/8 trucks', ['fit', 'A wall hanger designed for the Arrma Kraton 6S. The designer says it should suit most 1/10 and 1/8 models and can be scaled.'],
          on(E8, 'fit', 'A wall hanger designed for the Arrma Kraton 6S. The designer says it should suit most 1/10 and 1/8 models and can be scaled.'), {}),
 2874283: ('10', A, None, '1/10 cars', ['fit', 'A one-piece wall mount for 1/10 cars, tested on Traxxas and HPI. About 12 hours and 491 g.'], {}, {}),
 2313047: ('10', A, None, 'RC trucks', ['fit', 'A wall mount that cups the tires. The largest size is for 143 mm tires and three smaller sizes step down by 20 mm each.'],
           {'f100': ['fit', 'It cups the tires. The F100\'s tires are 130 mm, so print the largest size, made for 143 mm tires.']}, {}),
 989650: ('10', A, None, 'crawlers and scalers', ['fit', 'A wall mount the designer tested with the Traxxas TRX-4 and the RC4WD Trail Finder 2.'], {}, {}),
 1787977: ('10', A, None, 'large RC cars', ['fit', 'A pair of wall brackets for wheels up to 145 mm across, with 4 mm screw holes. Both print on one plate.'],
           {'f100': ['fit', 'A pair of wall brackets for wheels up to 145 mm across. The F100\'s 130 mm tires are within that.']}, {}),
 644017: ('10', A, None, '1/10 crawlers', ['fit', 'A wall mount for tires of 4.9 in (about 124 mm) and under. No supports needed.'],
          {'f100': ['adj', 'Made for tires up to about 124 mm. The F100\'s tires are 130 mm, so scale it up about 5%.']}, {}),
 1216908: ('10', A, None, 'RC cars with 100 mm wheels', ['adj', 'A wheel wall mount made for 100 mm (3.93 in) wheels, with left and right pieces. Scale it to your own tire size.'],
           {'f100': ['adj', 'Made for 100 mm wheels. The F100\'s tires are 130 mm, so scale it to about 130%.']}, {}),
}
rows = []; seen = set()
for line in open(sys.argv[1]):
    f = line.rstrip('\n').split('|')
    if len(f) < 8: continue
    # a title may itself contain "|": the last six fields are fixed
    pid = int(f[0]); cover = f[-1]; ams = f[-2] == '1'; grams = int(f[-3]); secs = int(f[-4]); li = f[-5]; by = f[-6]; title = '|'.join(f[1:-6]).strip()
    if pid not in F: print('no fit note for', pid, title); continue
    cls, kind, fam, made, same, fit_on, extra = F[pid]
    d = {'title': ' '.join(title.split()), 'by': by, 'src': 'MakerWorld', 'url': f'https://makerworld.com/models/{pid}', 'cls': cls, 'cat': 'Stand', 'kind': kind,
         'madeFor': made, 'same': same, 'lic': lic(li), 'checked': True, 'added': '2026-12-31',
         'img': cover if cover.startswith('http') else BASE + cover + SUF}
    if fam: d['fam'] = fam
    if fit_on: d['fitOn'] = fit_on
    if secs: d['time'] = tm(secs)
    if grams: d['grams'] = grams
    if ams: d['ams'] = True
    d.update(extra)
    rows.append({'_id': f'mw-{pid}', **d}); seen.add(pid)
missing = set(F) - seen
print('rows', len(rows), 'missing raw for', sorted(missing))
json.dump(rows, open(sys.argv[2], 'w'), ensure_ascii=False)
