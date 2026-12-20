"""Verify form values and appearances in a downloaded copy, or in the blank."""
import sys
from pypdf import PdfReader

file, answers = sys.argv[1:]
reader = PdfReader(file)
assert len(reader.pages) == 1
fields = reader.get_fields()
assert len(fields) == 11 and len(answers) == 8
widgets = [r.get_object() for r in reader.pages[0]['/Annots']]
assert len(widgets) == 19
for i, answer in enumerate(answers):
    value = {'1': '/Yes', '0': '/No', '-': '/Off'}[answer]
    name = f'q{i+1}'
    assert fields[name]['/V'] == value
    pair = [w for w in widgets if '/Parent' in w and w['/Parent']['/T'] == name]
    assert len(pair) == 2
    for w, option in zip(pair, ['/Yes', '/No']):
        state = value if value == option else '/Off'
        assert w['/Parent']['/V'] == value and w['/AS'] == state
        assert w['/AP']['/N'][state].get_data()
for i in range(3):
    key = f'note{i+1}'
    w, = [w for w in widgets if w.get('/T') == key]
    assert fields[key]['/FT'] == '/Tx' and fields[key]['/V'] == w['/V'] == ''
    assert w['/AP']['/N'].get_data() and not (w['/Ff'] & 1)
print('PASS A4 form fields, widget appearances and editable notes')
