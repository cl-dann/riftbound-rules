"""rule.py and check_notes.py must not depend on the platform encoding, neither for reading nor for printing."""
import json
import os
import subprocess
import sys

SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# An ASCII-only environment: the C locale on Linux, the system code page for files and ASCII for stdout on Windows.
ENV = {**os.environ, 'LC_ALL': 'C', 'PYTHONUTF8': '0', 'PYTHONCOERCECLOCALE': '0', 'PYTHONIOENCODING': 'ascii'}


def run(*args):
    r = subprocess.run([sys.executable, *args], cwd=SRC, env=ENV, capture_output=True)
    return r.returncode, r.stdout.decode('utf-8'), r.stderr.decode('utf-8', 'replace')


def test_rule_prints_non_ascii_text():
    code, out, err = run('rule.py', '103.1')
    assert code == 0, err
    assert 'Cards in a player\u2019s deck' in out
    assert '    EX: Example:' in out


def test_check_notes_accepts_a_batch():
    code, out, err = run('check_notes.py', 'data/notes/batch_03_notes.json')
    assert code == 0, out + err
    assert out.startswith('OK: ')


def test_check_notes_prints_accented_names(tmp_path):
    name = 'Teszt \u0151r\u00fclt'
    notes, cards = tmp_path / 'notes.json', tmp_path / 'cards.json'
    notes.write_text('{}', encoding='utf-8')
    cards.write_text(json.dumps([{'name': name}], ensure_ascii=False), encoding='utf-8')
    code, out, err = run('check_notes.py', str(notes), str(cards))
    assert code == 1, err
    assert f'MISSING card: {name}' in out
