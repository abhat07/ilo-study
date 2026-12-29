#!/usr/bin/env python3
"""Build an .apkg of ILO cards that carry their FSRS memory. Run with Anki's own Python:
build_apkg.py cards.json seed.anki2 output.apkg
The seed collection is permanent: it holds the one ILO note type, so every package has the same type id."""
import json, os, sys, uuid
from anki.collection import Collection, DeckIdLimit, ExportAnkiPackageOptions
from anki.cards import FSRSMemoryState

DECAY, DAY = 0.1542, 86400
FIELDS = ['ID', 'Front', 'Answer', 'Points', 'Why', 'More', 'Image', 'Source', 'Meta', 'Spare1', 'Spare2']
FRONT = '<div class="meta">{{Meta}}</div><div class="front">{{Front}}</div>'
BACK = ('{{FrontSide}}<hr><div class="answer">{{Answer}}</div>{{#Points}}<div class="label">Must say</div>{{Points}}{{/Points}}'
        '{{#Why}}<div class="why">{{Why}}</div>{{/Why}}{{#Image}}<div class="pic">{{Image}}</div>{{/Image}}'
        '{{#More}}<details><summary>More</summary><div>{{More}}</div></details>{{/More}}<div class="source">{{Source}}</div>')
CSS = '''.card{font-family:-apple-system,system-ui,sans-serif;font-size:20px;line-height:1.45;text-align:left;color:#27241f;background:#faf8f3;max-width:640px;margin:0 auto;padding:16px}
.front{font-size:23px;font-weight:600}
.answer{font-size:21px}
.meta,.label,.source{font-size:13px;color:#756e64}
.meta{margin-bottom:10px}.label{margin-top:18px}.source{margin-top:20px}
hr{border:0;border-top:1px solid #ddd6ca;margin:16px 0}
ol{margin:4px 0 0;padding-left:1.4em}li{margin:4px 0}
.why{margin-top:14px;color:#5c554b}
.pic{margin-top:16px}.pic img{width:100%;max-width:560px;height:auto;background:#fff;border-radius:8px}
details{margin-top:14px;font-size:18px}summary{cursor:pointer;color:#756e64}
.nightMode.card,.night_mode .card{color:#f3eee6;background:#242321}
.nightMode .meta,.nightMode .label,.nightMode .source,.nightMode summary,.night_mode .meta,.night_mode .label,.night_mode .source,.night_mode summary{color:#b4aa9c}
.nightMode .why,.night_mode .why{color:#cfc6b9}.nightMode hr,.night_mode hr{border-top-color:#45413b}'''


def model_of(c):
    m = c.models.by_name('ILO')
    if m is None:
        m = c.models.new('ILO')
        for f in FIELDS:
            c.models.add_field(m, c.models.new_field(f))
        t = c.models.new_template('Recall')
        t['qfmt'], t['afmt'], m['css'] = FRONT, BACK, CSS
        c.models.add_template(m, t)
        c.models.add(m)
        m = c.models.by_name('ILO')
    if m['tmpls'][0]['afmt'] != BACK:
        m['tmpls'][0]['afmt'] = BACK
        c.models.update_dict(m)
        m = c.models.by_name('ILO')
    if [f['name'] for f in m['flds']] != FIELDS:
        raise SystemExit('The ILO note type in the seed collection has the wrong fields.')
    return m


def main(cards_path, seed, output):
    cards = json.load(open(cards_path, encoding='utf8'))
    c = Collection(os.path.abspath(seed))
    notes = []
    try:
        model, used = model_of(c), set()
        # anything an interrupted build left behind
        left = c.find_notes('')
        if left:
            c.remove_notes(left)
        c.db.execute('delete from revlog')
        for x in cards:
            n = c.new_note(model)
            n.guid = uuid.uuid5(uuid.NAMESPACE_URL, x['id']).hex
            for f in FIELDS:
                n[f] = x['fields'][f]
            n.tags = x['tags']
            if x.get('svg'):
                c.media.write_data(x['svg']['name'], x['svg']['data'].encode())
            c.add_note(n, c.decks.id(x['deck']))
            notes.append(n.id)
            s = x['state']
            if not s:
                continue
            card, S, D, last = n.cards()[0], float(s['stability']), float(s['difficulty']), int(s['lastReview'])
            card.type = card.queue = 2
            card.ivl = max(1, round(S))  # at 90% retention the interval is the stability
            card.due = c.sched.today + max(0, (last + card.ivl * DAY - (c.sched.day_cutoff - DAY)) // DAY)
            card.reps, card.lapses, card.factor = int(s['reps']), int(s['lapses']), 2500
            card.memory_state = FSRSMemoryState(stability=S, difficulty=D)
            card.last_review_time, card.decay, card.desired_retention = last, DECAY, 0.9
            c.update_card(card)
            # one checkpoint row, so Anki can rebuild the memory if its settings ever change
            row = last * 1000
            while row in used:
                row += 1
            used.add(row)
            c.db.execute('insert into revlog(id,cid,usn,ease,ivl,lastIvl,factor,time,type) values(?,?,-1,3,?,0,?,0,1)',
                         row, card.id, card.ivl, round(((D - 1) / 9 + 0.1) * 1000))
        c.export_anki_package(out_path=os.path.abspath(output), limit=DeckIdLimit(c.decks.id('Year 2 exams')),
                              options=ExportAnkiPackageOptions(with_scheduling=True, with_deck_configs=False, with_media=True, legacy=False))
    finally:
        if notes:
            c.remove_notes(notes)
        c.db.execute('delete from revlog')
        c.close()


if __name__ == '__main__':
    main(*sys.argv[1:])
