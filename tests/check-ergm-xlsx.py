"""Independent package and chart check on synthetic XLSX downloads only."""
from io import BytesIO
from sys import stdin
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from posixpath import normpath, join, dirname
import re

payload = stdin.buffer.read()
book = ZipFile(BytesIO(payload))
assert book.testzip() is None
parts = {p: ET.fromstring(book.read(p)) for p in book.namelist()}
assert len(parts) == len(book.namelist())
for p, xml in parts.items():
    if p.endswith('.rels'):
        for link in xml:
            assert not link.get('TargetMode')
            assert normpath(join(dirname(dirname(p)), link.get('Target'))) in parts
sheets = {}
for i, sheet in enumerate(parts['xl/workbook.xml'].findall('.//{*}sheet'), 1):
    page = parts[f'xl/worksheets/sheet{i}.xml']
    assert not page.findall('.//{*}f')
    sheets[sheet.get('name')] = {c.get('r'): c for c in page.findall('.//{*}c')}
assert 'Übersicht' in sheets
charts = [xml for p, xml in parts.items() if p.startswith('xl/charts/')]
assert charts
for chart in charts:
    for ref in chart.findall('.//{*}f'):
        name, col, start, end = re.fullmatch(r"'([^']+)'!\$([A-Z]+)\$(\d+):\$\2\$(\d+)", ref.text).groups()
        assert col+start in sheets[name] and col+end in sheets[name]
    assert chart.findall('.//{*}numCache/{*}pt')
try:
    import openpyxl
except ImportError:
    print('XML and chart relationships verified with Python standard library')
else:
    loaded = openpyxl.load_workbook(BytesIO(payload))
    assert loaded.sheetnames == list(sheets)
    assert len(loaded.active._charts) == len(charts)
    print('Workbook and native charts reopened with openpyxl')
